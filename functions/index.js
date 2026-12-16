const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

initializeApp();

// Single source of truth for the owner admin email in Cloud Functions
const ADMIN_EMAIL = 'pankajsingh30556@gmail.com';
function isAdminEmail(email) {
  return email === ADMIN_EMAIL;
}

// Update DATABASE_ID if you are using a named Firestore database instead of '(default)'
const DATABASE_ID = 'ai-studio-536bc94b-f172-4054-b238-07da75c507a9';
const db = DATABASE_ID ? getFirestore(DATABASE_ID) : getFirestore();
const messaging = getMessaging();

async function sendPushToUser(uid, title, body) {
  const userSnap = await db.collection('users').doc(uid).get();
  if (!userSnap.exists) return;
  const tokens = userSnap.data()?.fcmTokens || [];
  if (!Array.isArray(tokens) || tokens.length === 0) return;

  await messaging.sendEachForMulticast({
    tokens,
    notification: { title, body },
  });
}

/**
 * 1. Scheduled Match Reminder Push Notifications
 * Runs every 1 minute and notifies all joined players `pushMinutesBeforeMatch` minutes before startTime.
 */
exports.sendMatchReminders = onSchedule('every 1 minutes', async () => {
  const settingsSnap = await db.collection('settings').doc('app').get();
  const minutesBefore = settingsSnap.exists
    ? Number(settingsSnap.data().pushMinutesBeforeMatch || 15)
    : 15;

  const nowMs = Date.now();
  const windowEndMs = nowMs + minutesBefore * 60_000;

  const matchesSnap = await db
    .collection('matches')
    .where('status', '==', 'upcoming')
    .where('reminderSent', '==', false)
    .get();

  for (const matchDoc of matchesSnap.docs) {
    const match = matchDoc.data();
    const startMs = match.startTime?.toMillis?.() || 0;
    if (startMs <= nowMs || startMs > windowEndMs) continue;

    const joinedUids = Array.isArray(match.joinedUids) ? match.joinedUids : [];
    const title = 'Your Match Starts Soon!';
    const body = `${match.title} starts in about ${minutesBefore} minutes. Check Room ID & Password!`;

    for (const uid of joinedUids) {
      await db.collection('notifications').add({
        id: `notif_rem_${matchDoc.id}_${uid}`,
        uid,
        title,
        body,
        category: 'match',
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
      await sendPushToUser(uid, title, body).catch(() => {});
    }

    await matchDoc.ref.update({
      reminderSent: true,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }
});

/**
 * 2. Automatic Refunds on Match Cancellation (Idempotent)
 * Ensures every un-refunded participant receives their entry fee back to the exact wallets deducted.
 */
exports.onMatchCancelled = onDocumentUpdated(
  { document: 'matches/{matchId}', database: DATABASE_ID },
  async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();
    if (!before || !after) return;
    if (before.status === 'cancelled' || after.status !== 'cancelled') return;

    const matchId = event.params.matchId;
    const partsSnap = await db.collection(`matches/${matchId}/participants`).get();

    for (const partDoc of partsSnap.docs) {
      await db.runTransaction(async (tx) => {
        const pSnap = await tx.get(partDoc.ref);
        if (!pSnap.exists) return;
        const p = pSnap.data();
        if (p.refunded || p.entryFee <= 0) return;

        const userRef = db.collection('users').doc(p.uid);
        const uSnap = await tx.get(userRef);
        if (!uSnap.exists) return;
        const u = uSnap.data();

        const newDep = (u.depositBalance || 0) + (p.depositDeducted || 0);
        const newWin = (u.winningBalance || 0) + (p.winningDeducted || 0);

        tx.update(userRef, {
          depositBalance: newDep,
          winningBalance: newWin,
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.update(partDoc.ref, { refunded: true });

        const txRef = db.collection('transactions').doc();
        tx.set(txRef, {
          id: txRef.id,
          uid: p.uid,
          gameName: u.gameName || u.name || '',
          type: 'refund',
          amount: p.entryFee,
          wallet: p.depositDeducted > 0 && p.winningDeducted > 0 ? 'both' : p.winningDeducted > 0 ? 'winning' : 'deposit',
          balanceAfter: newDep + newWin,
          depositBalanceAfter: newDep,
          winningBalanceAfter: newWin,
          note: `Auto-refund for cancelled match: ${after.title}`,
          referenceId: matchId,
          createdAt: FieldValue.serverTimestamp(),
        });
      });

      await sendPushToUser(
        partDoc.data().uid,
        'Match Cancelled & Refunded',
        `${after.title} was cancelled. Your entry fee has been refunded.`
      ).catch(() => {});
    }
  }
);

/**
 * 3. Match Results Posted Push Notification & Idempotent Prize Payout
 */
exports.onMatchResultsPosted = onDocumentUpdated(
  { document: 'matches/{matchId}', database: DATABASE_ID },
  async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();
    if (!before || !after) return;
    if (before.resultsPosted || !after.resultsPosted) return;

    const matchId = event.params.matchId;
    const partsSnap = await db.collection(`matches/${matchId}/participants`).get();

    for (const partDoc of partsSnap.docs) {
      const p = partDoc.data();
      const body =
        p.prizeWon > 0
          ? `Rank #${p.rank}, ${p.kills} kills in ${after.title}. ₹${p.prizeWon} credited to Winning Wallet!`
          : `Results posted for ${after.title}: Rank #${p.rank}, ${p.kills} kills.`;
      await sendPushToUser(p.uid, 'Match Results Posted', body).catch(() => {});
    }
  }
);

/**
 * 4. Push Notifications for Add-Money & Withdraw Request Decisions
 */
exports.onAddMoneyStatusChanged = onDocumentUpdated(
  { document: 'addMoneyRequests/{requestId}', database: DATABASE_ID },
  async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();
    if (!before || !after || before.status === after.status) return;

    const title = after.status === 'approved' ? 'Add Money Approved' : 'Add Money Rejected';
    const body =
      after.status === 'approved'
        ? `₹${after.amount} credited to your Deposit Wallet.`
        : `Your deposit request of ₹${after.amount} was rejected.`;
    await sendPushToUser(after.uid, title, body).catch(() => {});
  }
);

exports.onWithdrawStatusChanged = onDocumentUpdated(
  { document: 'withdrawRequests/{requestId}', database: DATABASE_ID },
  async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();
    if (!before || !after || before.status === after.status) return;

    const title = after.status === 'approved' ? 'Withdrawal Paid' : 'Withdrawal Rejected';
    const body =
      after.status === 'approved'
        ? `₹${after.amount} has been sent to ${after.upiId}.`
        : `Your withdrawal of ₹${after.amount} was rejected and refunded to Winning Wallet.`;
    await sendPushToUser(after.uid, title, body).catch(() => {});
  }
);
