import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_APP_SETTINGS } from '../config/constants';
import { db } from '../firebase.js';
import type {
  AddMoneyRequest,
  AppSettings,
  MatchMap,
  MatchMode,
  MatchParticipant,
  MatchStatus,
  Notice,
  PaymentSettings,
  PrizeTier,
  ProfileChangeRequest,
  ReelSubmission,
  TournamentMatch,
  UserProfile,
  WalletTransaction,
  WithdrawRequest,
} from '../types';
import { generateId, getCurrentWeekKey } from '../utils/device';
import {
  handleFirestoreError,
  logAndFormatFirestoreError,
  OperationType,
} from '../utils/firestoreError';

// ---------------------------------------------------------------------------
// Admin Real-Time Subscriptions
// ---------------------------------------------------------------------------
export function subscribeAllUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'users';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    return onSnapshot(
      q,
      (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id }))),
      (error) => onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path))
    );
  } catch (error) {
    onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path));
    return () => {};
  }
}

export function subscribeAllAddMoneyRequests(
  onData: (items: AddMoneyRequest[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'addMoneyRequests';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(150));
    return onSnapshot(
      q,
      (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as AddMoneyRequest), id: d.id }))),
      (error) => onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path))
    );
  } catch (error) {
    onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path));
    return () => {};
  }
}

export function subscribeAllWithdrawRequests(
  onData: (items: WithdrawRequest[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'withdrawRequests';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(150));
    return onSnapshot(
      q,
      (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as WithdrawRequest), id: d.id }))),
      (error) => onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path))
    );
  } catch (error) {
    onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path));
    return () => {};
  }
}

export function subscribeAllTransactions(
  onData: (items: WalletTransaction[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'transactions';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(300));
    return onSnapshot(
      q,
      (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as WalletTransaction), id: d.id }))),
      (error) => onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path))
    );
  } catch (error) {
    onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path));
    return () => {};
  }
}

export function subscribeAllReelSubmissions(
  onData: (items: ReelSubmission[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'reelSubmissions';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as ReelSubmission), id: d.id }))),
      (error) => onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path))
    );
  } catch (error) {
    onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path));
    return () => {};
  }
}

export function subscribeAllProfileChangeRequests(
  onData: (items: ProfileChangeRequest[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'profileChangeRequests';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as ProfileChangeRequest), id: d.id }))),
      (error) => onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path))
    );
  } catch (error) {
    onError?.(logAndFormatFirestoreError(error, OperationType.LIST, path));
    return () => {};
  }
}

// ---------------------------------------------------------------------------
// Match CRUD, Room Credentials, Status, Auto-Refund, and Results Payout
// ---------------------------------------------------------------------------
export async function createOrUpdateMatch(params: {
  matchId?: string;
  title: string;
  map: MatchMap;
  mode: MatchMode;
  entryFee: number;
  prizePool: number;
  perKillPrize: number;
  prizeDistribution: PrizeTier[];
  rules: string;
  startTime: Date;
  joinCutoffMinutes: number;
  maxPlayers: number;
  roomId?: string;
  roomPassword?: string;
}): Promise<string> {
  if (!(params.startTime instanceof Date) || Number.isNaN(params.startTime.getTime())) {
    throw new Error('Please choose a valid match start date and time.');
  }
  const id = params.matchId || generateId('match');
  const matchRef = doc(db, 'matches', id);
  const secretRef = doc(db, 'matches', id, 'secrets', 'room');
  const now = serverTimestamp();

  try {
    if (params.matchId) {
      await updateDoc(matchRef, {
        title: params.title.trim(),
        map: params.map,
        mode: params.mode,
        entryFee: Number(params.entryFee),
        prizePool: Number(params.prizePool),
        perKillPrize: Number(params.perKillPrize || 0),
        prizeDistribution: params.prizeDistribution,
        rules: params.rules.trim(),
        startTime: Timestamp.fromDate(params.startTime),
        joinCutoffMinutes: Math.max(0, Math.round(Number(params.joinCutoffMinutes))),
        maxPlayers: Math.max(2, Math.round(Number(params.maxPlayers))),
        updatedAt: now,
      });
    } else {
      await setDoc(matchRef, {
        id,
        title: params.title.trim(),
        map: params.map,
        mode: params.mode,
        entryFee: Number(params.entryFee),
        prizePool: Number(params.prizePool),
        perKillPrize: Number(params.perKillPrize || 0),
        prizeDistribution: params.prizeDistribution,
        rules: params.rules.trim(),
        startTime: Timestamp.fromDate(params.startTime),
        joinCutoffMinutes: Math.max(0, Math.round(Number(params.joinCutoffMinutes))),
        maxPlayers: Math.max(2, Math.round(Number(params.maxPlayers))),
        slotsFilled: 0,
        status: 'upcoming',
        reminderSent: false,
        resultsPosted: false,
        joinedUids: [],
        createdAt: now,
        updatedAt: now,
      });
    }

    if (params.roomId !== undefined || params.roomPassword !== undefined) {
      await setDoc(secretRef, {
        roomId: (params.roomId || '').trim(),
        roomPassword: (params.roomPassword || '').trim(),
        updatedAt: now,
      });
    }

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${id}`);
  }
}

export async function saveMatchRoomCredentials(
  matchId: string,
  roomId: string,
  roomPassword: string
): Promise<void> {
  const secretRef = doc(db, 'matches', matchId, 'secrets', 'room');
  try {
    await setDoc(secretRef, {
      roomId: roomId.trim(),
      roomPassword: roomPassword.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${matchId}/secrets/room`);
  }
}

export async function updateMatchStatus(matchId: string, status: MatchStatus): Promise<void> {
  if (status === 'cancelled') {
    await cancelMatchAndRefund(matchId);
    return;
  }
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `matches/${matchId}`);
  }
}

function shortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Deterministic Firestore document ID for a match refund transaction.
 * Guarantees the same (matchId, uid) pair can never receive two refund transactions.
 */
function buildRefundTxId(matchId: string, uid: string): string {
  const cleanMatch = matchId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const cleanUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const raw = `refund_${cleanMatch}_${cleanUid}`;
  if (raw.length <= 120 && cleanMatch === matchId && cleanUid === uid) {
    return raw;
  }
  return `refund_${cleanMatch.slice(0, 36)}_${cleanUid.slice(0, 36)}_${shortHash(`${matchId}:${uid}`)}`;
}

async function listMatchParticipantUids(matchId: string): Promise<string[]> {
  // Include where('matchId', '==', matchId) so strict Firestore list rules allow the query
  const q = query(
    collection(db, 'matches', matchId, 'participants'),
    where('matchId', '==', matchId)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.id);
}

async function refundParticipantBatch(params: {
  matchId: string;
  partUids: string[];
  reason: 'cancelled' | 'deleted';
  alsoSetCancelled?: boolean;
}): Promise<number> {
  const { matchId, partUids, reason, alsoSetCancelled = false } = params;
  const CHUNK_SIZE = 75; // 4 writes per participant = 300 writes + 1 match update (well under 500 limit)
  let totalRefunded = 0;

  if (partUids.length === 0) {
    if (alsoSetCancelled) {
      await updateDoc(doc(db, 'matches', matchId), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    }
    return 0;
  }

  for (let start = 0; start < partUids.length; start += CHUNK_SIZE) {
    const chunk = partUids.slice(start, start + CHUNK_SIZE);
    const isLastChunk = start + CHUNK_SIZE >= partUids.length;

    const batchRefunded = await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'matches', matchId);
      const matchSnap = await tx.get(matchRef);
      if (!matchSnap.exists()) {
        throw new Error('Match document not found in Firestore.');
      }
      const match = matchSnap.data() as TournamentMatch;

      const partRefs = chunk.map((uid) => doc(db, 'matches', matchId, 'participants', uid));
      const userRefs = chunk.map((uid) => doc(db, 'users', uid));
      const refundTxRefs = chunk.map((uid) => doc(db, 'transactions', buildRefundTxId(matchId, uid)));

      const [partSnaps, userSnaps, refundTxSnaps] = await Promise.all([
        Promise.all(partRefs.map((r) => tx.get(r))),
        Promise.all(userRefs.map((r) => tx.get(r))),
        Promise.all(refundTxRefs.map((r) => tx.get(r))),
      ]);

      const now = serverTimestamp();
      let count = 0;

      for (let i = 0; i < chunk.length; i++) {
        const uid = chunk[i];
        const pSnap = partSnaps[i];
        const uSnap = userSnaps[i];
        const existingRefundTx = refundTxSnaps[i];
        if (!pSnap.exists() || !uSnap.exists()) continue;

        const p = pSnap.data() as MatchParticipant;
        const u = uSnap.data() as UserProfile;

        // Idempotency guard: skip if already refunded OR deterministic refund tx already exists
        if (p.refunded === true || existingRefundTx.exists()) {
          if (p.refunded !== true) {
            tx.update(partRefs[i], { refunded: true });
          }
          continue;
        }

        const fee = Number(p.entryFee ?? match.entryFee ?? 0);
        if (!Number.isFinite(fee) || fee <= 0) {
          tx.update(partRefs[i], { refunded: true });
          continue;
        }

        const rawDep = Number(p.depositDeducted || 0);
        const rawWin = Number(p.winningDeducted || 0);
        const depRefund = rawDep + rawWin > 0 ? rawDep : fee;
        const winRefund = rawDep + rawWin > 0 ? rawWin : 0;

        const curDep = Number(u.depositBalance || 0);
        const curWin = Number(u.winningBalance || 0);
        const newDep = curDep + depRefund;
        const newWin = curWin + winRefund;
        const walletUsed =
          depRefund > 0 && winRefund > 0 ? 'both' : winRefund > 0 ? 'winning' : 'deposit';

        tx.update(userRefs[i], {
          depositBalance: newDep,
          winningBalance: newWin,
          updatedAt: now,
        });

        tx.update(partRefs[i], {
          refunded: true,
        });

        const txId = buildRefundTxId(matchId, uid);
        tx.set(refundTxRefs[i], {
          id: txId,
          uid,
          gameName: (u.gameName || u.name || '').slice(0, 40),
          type: 'refund',
          amount: depRefund + winRefund,
          wallet: walletUsed,
          balanceAfter: newDep + newWin,
          depositBalanceAfter: newDep,
          winningBalanceAfter: newWin,
          note: `Refund for ${reason} match: ${match.title || matchId}`.slice(0, 300),
          referenceId: matchId,
          createdAt: now,
        });

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid,
          title: 'Match Cancelled & Refunded',
          body: `${match.title || 'Match'} was ${reason}. ₹${depRefund + winRefund} has been refunded to your wallet.`.slice(
            0,
            600
          ),
          category: 'match',
          read: false,
          createdAt: now,
        });

        count++;
      }

      // Mark cancelled atomically with the final refund batch so Cloud Functions see refunded: true
      if (alsoSetCancelled && isLastChunk && match.status !== 'cancelled') {
        tx.update(matchRef, {
          status: 'cancelled',
          updatedAt: now,
        });
      }

      return count;
    });

    totalRefunded += batchRefunded;
  }

  return totalRefunded;
}

export async function cancelMatchAndRefund(
  matchId: string
): Promise<{ refundedCount: number; alreadyCancelled: boolean }> {
  const cleanId = (matchId || '').trim();
  if (!cleanId) {
    throw new Error('Invalid match ID.');
  }

  try {
    const matchRef = doc(db, 'matches', cleanId);
    const matchSnap = await getDoc(matchRef);
    if (!matchSnap.exists()) {
      throw new Error(`Match (${cleanId}) was not found in Firestore.`);
    }
    const match = matchSnap.data() as TournamentMatch;
    const alreadyCancelled = match.status === 'cancelled';

    if (match.status === 'completed') {
      throw new Error('Completed matches cannot be cancelled.');
    }

    let partUids: string[] = [];
    const expectedPlayers = Math.max(
      Number(match.slotsFilled || 0),
      Array.isArray(match.joinedUids) ? match.joinedUids.length : 0
    );
    try {
      partUids = await listMatchParticipantUids(cleanId);
    } catch (subErr) {
      if (expectedPlayers > 0) {
        throw subErr;
      }
      console.log('Could not read empty participants subcollection during cancel:', subErr);
      partUids = [];
    }

    if (alreadyCancelled && partUids.length === 0) {
      return { refundedCount: 0, alreadyCancelled: true };
    }

    const refundedCount = await refundParticipantBatch({
      matchId: cleanId,
      partUids,
      reason: 'cancelled',
      alsoSetCancelled: true,
    });

    return { refundedCount, alreadyCancelled };
  } catch (error) {
    const hasFirebaseCode = Boolean(error && typeof error === 'object' && 'code' in error);
    if (error instanceof Error && !hasFirebaseCode && !error.message.includes('FirebaseError')) {
      console.log('Cancel match aborted:', error.message);
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `matches/${cleanId}`);
  }
}

export async function deleteMatchWithAutoRefund(
  matchId: string
): Promise<{ refundedCount: number }> {
  const cleanId = (matchId || '').trim();
  if (!cleanId) {
    throw new Error('Invalid match ID.');
  }

  try {
    const matchRef = doc(db, 'matches', cleanId);
    const matchSnap = await getDoc(matchRef);
    let refundedCount = 0;

    if (matchSnap.exists()) {
      const match = matchSnap.data() as TournamentMatch;
      const expectedPlayers = Math.max(
        Number(match.slotsFilled || 0),
        Array.isArray(match.joinedUids) ? match.joinedUids.length : 0
      );

      let partUids: string[] = [];
      try {
        partUids = await listMatchParticipantUids(cleanId);
      } catch (subErr) {
        if (match.status === 'upcoming' && expectedPlayers > 0) {
          throw subErr;
        }
        console.log('Skipping participants read during match delete:', subErr);
      }

      // Refund any un-refunded players if the match has not started yet
      if (match.status === 'upcoming' && partUids.length > 0) {
        refundedCount = await refundParticipantBatch({
          matchId: cleanId,
          partUids,
          reason: 'deleted',
          alsoSetCancelled: false,
        });
      }

      // Best-effort cleanup of subcollection documents before deleting the match doc
      try {
        for (const uid of partUids) {
          await deleteDoc(doc(db, 'matches', cleanId, 'participants', uid));
        }
      } catch (cleanupErr) {
        console.log('Participant subcollection cleanup skipped:', cleanupErr);
      }

      try {
        const slotsSnap = await getDocs(
          query(collection(db, 'matches', cleanId, 'slots'), where('slotNumber', '>=', 1))
        );
        for (const slotDoc of slotsSnap.docs) {
          await deleteDoc(doc(db, 'matches', cleanId, 'slots', slotDoc.id));
        }
      } catch (cleanupErr) {
        console.log('Slots subcollection cleanup skipped:', cleanupErr);
      }

      try {
        await deleteDoc(doc(db, 'matches', cleanId, 'secrets', 'room'));
      } catch (cleanupErr) {
        console.log('Room secret cleanup skipped:', cleanupErr);
      }
    }

    // Delete the actual match document using its exact Firestore document ID
    await deleteDoc(matchRef);
    return { refundedCount };
  } catch (error) {
    const hasFirebaseCode = Boolean(error && typeof error === 'object' && 'code' in error);
    if (error instanceof Error && !hasFirebaseCode && !error.message.includes('FirebaseError')) {
      console.log('Delete match aborted:', error.message);
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `matches/${cleanId}`);
  }
}

export async function postMatchResults(params: {
  matchId: string;
  results: Array<{ uid: string; rank: number; kills: number; prizeWon: number }>;
}): Promise<void> {
  const { matchId, results } = params;
  const uids = results.map((r) => r.uid);
  const currentWeek = getCurrentWeekKey();

  try {
    await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'matches', matchId);
      const settingsRef = doc(db, 'settings', 'app');

      const [matchSnap, settingsSnap] = await Promise.all([tx.get(matchRef), tx.get(settingsRef)]);
      if (!matchSnap.exists()) throw new Error('Match not found.');
      const match = matchSnap.data() as TournamentMatch;
      const settings = settingsSnap.exists()
        ? ({ ...DEFAULT_APP_SETTINGS, ...settingsSnap.data() } as AppSettings)
        : DEFAULT_APP_SETTINGS;

      const partRefs = uids.map((uid) => doc(db, 'matches', matchId, 'participants', uid));
      const userRefs = uids.map((uid) => doc(db, 'users', uid));
      const lbRefs = uids.map((uid) => doc(db, 'leaderboard', uid));

      const [partSnaps, userSnaps, lbSnaps] = await Promise.all([
        Promise.all(partRefs.map((r) => tx.get(r))),
        Promise.all(userRefs.map((r) => tx.get(r))),
        Promise.all(lbRefs.map((r) => tx.get(r))),
      ]);

      // Collect any eligible referrers to read BEFORE writes
      const referrerUidSet = new Set<string>();
      for (let i = 0; i < uids.length; i++) {
        if (!userSnaps[i].exists()) continue;
        const u = userSnaps[i].data() as UserProfile;
        if (u.referredBy && !u.referralRewarded && settings.referralBonus > 0 && !uids.includes(u.referredBy)) {
          referrerUidSet.add(u.referredBy);
        }
      }
      const extraRefUids = Array.from(referrerUidSet);
      const extraRefSnaps = await Promise.all(
        extraRefUids.map((rUid) => tx.get(doc(db, 'users', rUid)))
      );
      const userMap = new Map<string, UserProfile>();
      for (let i = 0; i < uids.length; i++) {
        if (userSnaps[i].exists()) {
          userMap.set(uids[i], { ...(userSnaps[i].data() as UserProfile) });
        }
      }
      for (let i = 0; i < extraRefUids.length; i++) {
        if (extraRefSnaps[i].exists()) {
          userMap.set(extraRefUids[i], { ...(extraRefSnaps[i].data() as UserProfile) });
        }
      }

      const now = serverTimestamp();

      for (let i = 0; i < results.length; i++) {
        const entry = results[i];
        const pSnap = partSnaps[i];
        const u = userMap.get(entry.uid);
        if (!pSnap.exists() || !u) continue;
        const p = pSnap.data() as MatchParticipant;
        if (p.prizePaid) continue;

        const kills = Math.max(0, Math.round(entry.kills || 0));
        const rank = Math.max(0, Math.round(entry.rank || 0));
        const prizeWon = Math.max(0, Number(entry.prizeWon || 0));
        const isWin = rank === 1 ? 1 : 0;

        u.winningBalance += prizeWon;
        u.totalKills += kills;
        u.totalWins += isWin;
        u.totalPrizeEarned += prizeWon;

        tx.update(partRefs[i], {
          rank,
          kills,
          prizeWon,
          prizePaid: true,
        });

        if (lbSnaps[i].exists()) {
          const lb = lbSnaps[i].data();
          if (lb) {
            const sameWeek = lb.weekKey === currentWeek;
            tx.update(lbRefs[i], {
              totalKills: (lb.totalKills || 0) + kills,
              totalWins: (lb.totalWins || 0) + isWin,
              totalPrizeEarned: (lb.totalPrizeEarned || 0) + prizeWon,
              weeklyKills: (sameWeek ? lb.weeklyKills || 0 : 0) + kills,
              weeklyWins: (sameWeek ? lb.weeklyWins || 0 : 0) + isWin,
              weeklyPrizeEarned: (sameWeek ? lb.weeklyPrizeEarned || 0 : 0) + prizeWon,
              weekKey: currentWeek,
              updatedAt: now,
            });
          }
        }

        if (prizeWon > 0) {
          const txId = generateId('tx');
          tx.set(doc(db, 'transactions', txId), {
            id: txId,
            uid: u.uid,
            gameName: u.gameName || u.name,
            type: 'prize',
            amount: prizeWon,
            wallet: 'winning',
            balanceAfter: u.depositBalance + u.winningBalance,
            depositBalanceAfter: u.depositBalance,
            winningBalanceAfter: u.winningBalance,
            note: `Prize for ${match.title} (Rank #${rank || '-'}, ${kills} kills)`,
            referenceId: matchId,
            createdAt: now,
          });
        }

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Match Results Posted',
          body:
            prizeWon > 0
              ? `Congrats! Rank #${rank} with ${kills} kills in ${match.title}. ₹${prizeWon} added to Winning Wallet.`
              : `Results are live for ${match.title}: Rank #${rank || '-'}, ${kills} kills.`,
          category: 'match',
          read: false,
          createdAt: now,
        });

        // First-match referral bonus trigger
        if (u.referredBy && !u.referralRewarded && settings.referralBonus > 0) {
          const referrer = userMap.get(u.referredBy);
          if (referrer) {
            const bonus = Number(settings.referralBonus);
            referrer.depositBalance += bonus;
            referrer.referralCount += 1;
            referrer.referralEarnings += bonus;
            u.referralRewarded = true;

            const refTxId = generateId('tx');
            tx.set(doc(db, 'transactions', refTxId), {
              id: refTxId,
              uid: referrer.uid,
              gameName: referrer.gameName || referrer.name,
              type: 'referral bonus',
              amount: bonus,
              wallet: 'deposit',
              balanceAfter: referrer.depositBalance + referrer.winningBalance,
              depositBalanceAfter: referrer.depositBalance,
              winningBalanceAfter: referrer.winningBalance,
              note: `Referral bonus: ${u.gameName || u.name} completed first match`,
              referenceId: u.uid,
              createdAt: now,
            });

            const refNotifId = generateId('notif');
            tx.set(doc(db, 'notifications', refNotifId), {
              id: refNotifId,
              uid: referrer.uid,
              title: 'Referral Bonus Credited',
              body: `You earned ₹${bonus} referral bonus because ${u.gameName || u.name} completed a match!`,
              category: 'referral',
              read: false,
              createdAt: now,
            });
          }
        }
      }

      // Persist all mutated user balances/stats
      for (const [targetUid, updatedUser] of userMap.entries()) {
        tx.update(doc(db, 'users', targetUid), {
          depositBalance: updatedUser.depositBalance,
          winningBalance: updatedUser.winningBalance,
          totalKills: updatedUser.totalKills,
          totalWins: updatedUser.totalWins,
          totalPrizeEarned: updatedUser.totalPrizeEarned,
          referralRewarded: updatedUser.referralRewarded,
          referralCount: updatedUser.referralCount,
          referralEarnings: updatedUser.referralEarnings,
          updatedAt: now,
        });
      }

      tx.update(matchRef, {
        status: 'completed',
        resultsPosted: true,
        updatedAt: now,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${matchId}`);
  }
}

// ---------------------------------------------------------------------------
// Players Management, Banning, Manual Coins, Profile Change Requests
// ---------------------------------------------------------------------------
export async function togglePlayerBan(uid: string, banned: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      banned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function manualAdjustPlayerWallet(params: {
  uid: string;
  wallet: 'deposit' | 'winning';
  action: 'add' | 'deduct';
  amount: number;
  note: string;
}): Promise<void> {
  const { uid, wallet, action, amount, note } = params;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Amount must be greater than zero.');
  }
  if (!note.trim()) {
    throw new Error('A reason/note is required for manual coin adjustments.');
  }

  const userRef = doc(db, 'users', uid);
  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('Player not found.');
      const u = userSnap.data() as UserProfile;

      let newDep = u.depositBalance;
      let newWin = u.winningBalance;

      if (wallet === 'deposit') {
        newDep = action === 'add' ? newDep + amount : newDep - amount;
        if (newDep < 0) throw new Error('Deposit balance cannot go below zero.');
      } else {
        newWin = action === 'add' ? newWin + amount : newWin - amount;
        if (newWin < 0) throw new Error('Winning balance cannot go below zero.');
      }

      const now = serverTimestamp();
      const txId = generateId('tx');
      const notifId = generateId('notif');
      const txType = action === 'add' ? 'manual add' : 'manual deduct';

      tx.update(userRef, {
        depositBalance: newDep,
        winningBalance: newWin,
        updatedAt: now,
      });

      tx.set(doc(db, 'transactions', txId), {
        id: txId,
        uid,
        gameName: u.gameName || u.name,
        type: txType,
        amount: Number(amount),
        wallet,
        balanceAfter: newDep + newWin,
        depositBalanceAfter: newDep,
        winningBalanceAfter: newWin,
        note: note.trim().slice(0, 300),
        referenceId: 'admin_manual',
        createdAt: now,
      });

      tx.set(doc(db, 'notifications', notifId), {
        id: notifId,
        uid,
        title: action === 'add' ? 'Coins Added by Admin' : 'Coins Deducted by Admin',
        body: `₹${amount} ${action === 'add' ? 'added to' : 'deducted from'} your ${wallet} wallet. Note: ${note.trim()}`,
        category: 'wallet',
        read: false,
        createdAt: now,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('below zero')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function reviewProfileChangeRequest(
  requestId: string,
  approve: boolean
): Promise<void> {
  const reqRef = doc(db, 'profileChangeRequests', requestId);
  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Request not found.');
      const reqData = reqSnap.data() as ProfileChangeRequest;
      if (reqData.status !== 'pending') throw new Error('Request already processed.');

      const userRef = doc(db, 'users', reqData.uid);
      const lbRef = doc(db, 'leaderboard', reqData.uid);
      const [userSnap, lbSnap] = await Promise.all([tx.get(userRef), tx.get(lbRef)]);
      const now = serverTimestamp();

      tx.update(reqRef, {
        status: approve ? 'approved' : 'rejected',
        updatedAt: now,
      });

      if (approve && userSnap.exists()) {
        tx.update(userRef, {
          gameName: reqData.requestedGameName,
          gameUID: reqData.requestedGameUID,
          updatedAt: now,
        });
        if (lbSnap.exists()) {
          tx.update(lbRef, {
            gameName: reqData.requestedGameName,
            updatedAt: now,
          });
        }
      }

      const notifId = generateId('notif');
      tx.set(doc(db, 'notifications', notifId), {
        id: notifId,
        uid: reqData.uid,
        title: approve ? 'Profile Change Approved' : 'Profile Change Rejected',
        body: approve
          ? `Your Game Name (${reqData.requestedGameName}) and UID (${reqData.requestedGameUID}) have been updated.`
          : 'Your request to change Game Name / Game UID was declined by admin.',
        category: 'profile',
        read: false,
        createdAt: now,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `profileChangeRequests/${requestId}`);
  }
}

// ---------------------------------------------------------------------------
// Add Money & Withdraw Approval / Rejection
// ---------------------------------------------------------------------------
export async function processAddMoneyRequest(params: {
  requestId: string;
  approve: boolean;
  adminNote?: string;
}): Promise<void> {
  const { requestId, approve, adminNote = '' } = params;
  const reqRef = doc(db, 'addMoneyRequests', requestId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Add-money request not found.');
      const req = reqSnap.data() as AddMoneyRequest;
      if (req.status !== 'pending' || req.credited) {
        throw new Error('This request has already been processed.');
      }

      const userRef = doc(db, 'users', req.uid);
      const settingsRef = doc(db, 'settings', 'app');
      const [userSnap, settingsSnap] = await Promise.all([tx.get(userRef), tx.get(settingsRef)]);
      if (!userSnap.exists()) throw new Error('User not found.');
      const u = userSnap.data() as UserProfile;
      const settings = settingsSnap.exists()
        ? ({ ...DEFAULT_APP_SETTINGS, ...settingsSnap.data() } as AppSettings)
        : DEFAULT_APP_SETTINGS;

      let referrerSnap = null;
      if (approve && u.referredBy && !u.referralRewarded && settings.referralBonus > 0) {
        referrerSnap = await tx.get(doc(db, 'users', u.referredBy));
      }

      const now = serverTimestamp();

      if (approve) {
        const newDep = u.depositBalance + req.amount;
        tx.update(reqRef, {
          status: 'approved',
          credited: true,
          adminNote: adminNote.trim().slice(0, 300),
          updatedAt: now,
        });

        const userUpdate: Record<string, unknown> = {
          depositBalance: newDep,
          updatedAt: now,
        };

        // First deposit referral bonus
        if (referrerSnap && referrerSnap.exists()) {
          const refUser = referrerSnap.data() as UserProfile;
          const bonus = Number(settings.referralBonus);
          const refNewDep = refUser.depositBalance + bonus;
          userUpdate.referralRewarded = true;

          tx.update(doc(db, 'users', refUser.uid), {
            depositBalance: refNewDep,
            referralCount: refUser.referralCount + 1,
            referralEarnings: refUser.referralEarnings + bonus,
            updatedAt: now,
          });

          const refTxId = generateId('tx');
          tx.set(doc(db, 'transactions', refTxId), {
            id: refTxId,
            uid: refUser.uid,
            gameName: refUser.gameName || refUser.name,
            type: 'referral bonus',
            amount: bonus,
            wallet: 'deposit',
            balanceAfter: refNewDep + refUser.winningBalance,
            depositBalanceAfter: refNewDep,
            winningBalanceAfter: refUser.winningBalance,
            note: `Referral bonus: ${u.gameName || u.name} completed first deposit`,
            referenceId: u.uid,
            createdAt: now,
          });

          const refNotifId = generateId('notif');
          tx.set(doc(db, 'notifications', refNotifId), {
            id: refNotifId,
            uid: refUser.uid,
            title: 'Referral Bonus Credited',
            body: `You received ₹${bonus} referral bonus from ${u.gameName || u.name}'s first deposit!`,
            category: 'referral',
            read: false,
            createdAt: now,
          });
        }

        tx.update(userRef, userUpdate);

        const txId = generateId('tx');
        tx.set(doc(db, 'transactions', txId), {
          id: txId,
          uid: u.uid,
          gameName: u.gameName || u.name,
          type: 'add money',
          amount: req.amount,
          wallet: 'deposit',
          balanceAfter: newDep + u.winningBalance,
          depositBalanceAfter: newDep,
          winningBalanceAfter: u.winningBalance,
          note: `Deposit approved (UTR: ${req.utr})`,
          referenceId: req.id,
          createdAt: now,
        });

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Add Money Approved',
          body: `₹${req.amount} has been credited to your Deposit Wallet (UTR: ${req.utr}).`,
          category: 'wallet',
          read: false,
          createdAt: now,
        });
      } else {
        tx.update(reqRef, {
          status: 'rejected',
          credited: false,
          adminNote: adminNote.trim().slice(0, 300),
          updatedAt: now,
        });

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Add Money Rejected',
          body: `Your deposit request of ₹${req.amount} (UTR: ${req.utr}) was rejected.${adminNote ? ` Note: ${adminNote}` : ''}`,
          category: 'wallet',
          read: false,
          createdAt: now,
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `addMoneyRequests/${requestId}`);
  }
}

export async function processWithdrawRequest(params: {
  requestId: string;
  approve: boolean;
  adminNote?: string;
}): Promise<void> {
  const { requestId, approve, adminNote = '' } = params;
  const reqRef = doc(db, 'withdrawRequests', requestId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Withdraw request not found.');
      const req = reqSnap.data() as WithdrawRequest;
      if (req.status !== 'pending' || req.settled) {
        throw new Error('This withdrawal request has already been processed.');
      }

      const userRef = doc(db, 'users', req.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User not found.');
      const u = userSnap.data() as UserProfile;
      const now = serverTimestamp();

      if (approve) {
        tx.update(reqRef, {
          status: 'approved',
          settled: true,
          adminNote: adminNote.trim().slice(0, 300),
          updatedAt: now,
        });

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Withdrawal Paid',
          body: `Your withdrawal of ₹${req.amount} to ${req.upiId} has been marked as paid.`,
          category: 'wallet',
          read: false,
          createdAt: now,
        });
      } else {
        const newWin = u.winningBalance + req.amount;
        tx.update(reqRef, {
          status: 'rejected',
          settled: true,
          adminNote: adminNote.trim().slice(0, 300),
          updatedAt: now,
        });

        tx.update(userRef, {
          winningBalance: newWin,
          updatedAt: now,
        });

        const txId = generateId('tx');
        tx.set(doc(db, 'transactions', txId), {
          id: txId,
          uid: u.uid,
          gameName: u.gameName || u.name,
          type: 'refund',
          amount: req.amount,
          wallet: 'winning',
          balanceAfter: u.depositBalance + newWin,
          depositBalanceAfter: u.depositBalance,
          winningBalanceAfter: newWin,
          note: `Withdrawal rejected — ₹${req.amount} returned to Winning Wallet`,
          referenceId: req.id,
          createdAt: now,
        });

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Withdrawal Rejected & Refunded',
          body: `Your withdrawal of ₹${req.amount} was rejected and returned to your Winning Wallet.${adminNote ? ` Reason: ${adminNote}` : ''}`,
          category: 'wallet',
          read: false,
          createdAt: now,
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawRequests/${requestId}`);
  }
}

// ---------------------------------------------------------------------------
// Settings, QR Upload, Notices, and Reel Submissions
// ---------------------------------------------------------------------------
const MAX_QR_DIMENSION_PX = 400;
const MAX_QR_DATA_URL_LENGTH = 900_000; // Strictly under 900,000 chars (Firestore rule allows up to 950,000)
const IMAGE_EXTENSION_RE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif|bmp|avif);base64,/i;

/**
 * Normalizes a saved QR image value into a safe base64 data URL for an <img> tag.
 * Rejects remote/Firebase Storage URLs because Firebase Storage is not enabled.
 */
export function normalizeQrImageSrc(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed;
  }
  // Support raw base64 strings pasted directly in Firestore without a data URL header
  const compact = trimmed.replace(/\s+/g, '');
  if (compact.length >= 64 && /^[A-Za-z0-9+/=]+$/.test(compact)) {
    return `data:image/jpeg;base64,${compact}`;
  }
  return '';
}

export function describeQrImageSource(src: string): string {
  const trimmed = src.trim();
  if (trimmed.startsWith('data:image/')) {
    const mimeMatch = trimmed.match(/^data:(image\/[a-z0-9.+-]+);base64,/i);
    const mime = mimeMatch ? mimeMatch[1] : 'image';
    const kb = Math.max(1, Math.round(trimmed.length / 1024));
    return `data URL (${mime}, ${kb} KB)`;
  }
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return 'external URL (must be a base64 data URL)';
  }
  return trimmed ? `unrecognized format (${trimmed.slice(0, 32)})` : 'empty value';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read selected QR image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected QR image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          'Could not decode the selected QR image. Please choose a PNG, JPG, or WebP image file.'
        )
      );
    img.src = src;
  });
}

function renderCompressedJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number
): string {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (naturalW <= 0 || naturalH <= 0) {
    throw new Error('Selected QR image has invalid dimensions (0x0).');
  }

  const maxSide = Math.max(naturalW, naturalH);
  const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
  const targetWidth = Math.max(1, Math.min(maxDimension, Math.round(naturalW * scale)));
  const targetHeight = Math.max(1, Math.min(maxDimension, Math.round(naturalH * scale)));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas compression is unavailable.');
  }

  // Paint white background so transparent PNG QR codes stay scannable as JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const output = canvas.toDataURL('image/jpeg', quality);
  if (!SAFE_DATA_IMAGE_RE.test(output) || output.length < 64) {
    throw new Error('Browser failed to encode the QR image as JPEG. Please try another image.');
  }
  return output;
}

async function decodeImageFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(objectUrl);
      if (typeof img.decode === 'function') {
        await img.decode().catch(() => {});
      }
      return { img, cleanup: () => URL.revokeObjectURL(objectUrl) };
    } catch {
      URL.revokeObjectURL(objectUrl);
      // Fall back to FileReader if the WebView cannot decode blob URLs directly
    }
  }
  const dataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(dataUrl);
  return { img, cleanup: () => {} };
}

export async function compressPaymentQrImage(file: File): Promise<string> {
  const { img, cleanup } = await decodeImageFile(file);
  try {
    const maxDimensions = [MAX_QR_DIMENSION_PX, 340, 280, 240, 200];
    const qualities = [0.82, 0.72, 0.62, 0.52, 0.42, 0.32];

    for (const maxDimension of maxDimensions) {
      for (const quality of qualities) {
        const candidate = renderCompressedJpeg(img, maxDimension, quality);
        const byteSize = new Blob([candidate]).size;
        if (candidate.length < MAX_QR_DATA_URL_LENGTH && byteSize < MAX_QR_DATA_URL_LENGTH) {
          return candidate;
        }
      }
    }
  } finally {
    cleanup();
  }

  throw new Error(
    `Unable to compress the QR image under ${MAX_QR_DATA_URL_LENGTH.toLocaleString()} characters. Please crop tightly around the QR code and try again.`
  );
}

/**
 * Resizes the selected QR image in the browser so its longest side is at most 400 px,
 * compresses it, and returns a base64 data URL strictly under 900,000 characters
 * for storage inside Firestore settings/payment.
 */
export async function uploadPaymentQrImage(
  file: File
): Promise<{ qrImage: string; sizeBytes: number; charLength: number }> {
  const mime = (file.type || '').toLowerCase();
  const isAllowedMime =
    mime === '' ||
    mime.startsWith('image/') ||
    (mime === 'application/octet-stream' && IMAGE_EXTENSION_RE.test(file.name || ''));
  if (!isAllowedMime) {
    throw new Error(`QR code must be an image file (received "${file.type}").`);
  }
  if (file.size === 0) {
    throw new Error('Selected QR image file is empty.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Selected image must be under 15 MB.');
  }

  const base64 = await compressPaymentQrImage(file);
  return { qrImage: base64, sizeBytes: new Blob([base64]).size, charLength: base64.length };
}

function parsePaymentSettingsDoc(raw: Partial<PaymentSettings>): PaymentSettings {
  return {
    qrImage: typeof raw.qrImage === 'string' ? raw.qrImage.trim() : '',
    upiId: typeof raw.upiId === 'string' ? raw.upiId.trim() : '',
    updatedAt: raw.updatedAt ?? null,
  };
}

export async function fetchPaymentSettings(options?: { fromServer?: boolean }): Promise<{
  exists: boolean;
  data: PaymentSettings;
}> {
  const path = 'settings/payment';
  try {
    const docRef = doc(db, 'settings', 'payment');
    const snap = options?.fromServer ? await getDocFromServer(docRef) : await getDoc(docRef);
    if (!snap.exists()) {
      return { exists: false, data: { qrImage: '', upiId: '', updatedAt: null } };
    }
    return {
      exists: true,
      data: parsePaymentSettingsDoc(snap.data() as Partial<PaymentSettings>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePaymentSettings(
  onData: (result: { exists: boolean; data: PaymentSettings }) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'settings/payment';
  try {
    return onSnapshot(
      doc(db, 'settings', 'payment'),
      (snap) => {
        if (!snap.exists()) {
          onData({ exists: false, data: { qrImage: '', upiId: '', updatedAt: null } });
          return;
        }
        onData({
          exists: true,
          data: parsePaymentSettingsDoc(snap.data() as Partial<PaymentSettings>),
        });
      },
      (error) => {
        const msg = logAndFormatFirestoreError(error, OperationType.GET, path);
        onError?.(msg);
      }
    );
  } catch (error) {
    const msg = logAndFormatFirestoreError(error, OperationType.GET, path);
    onError?.(msg);
    return () => {};
  }
}

/**
 * Saves payment settings into Firestore document settings/payment using ONLY the
 * allowed fields: qrImage (base64 data URL string), upiId (string), and updatedAt
 * (server timestamp). Uses setDoc(..., { merge: true }) so updating one field
 * never overwrites the other with an empty string.
 */
export async function savePaymentSettings(params: {
  upiId?: string;
  qrImage?: string;
}): Promise<void> {
  const path = 'settings/payment';
  try {
    const payload: {
      updatedAt: ReturnType<typeof serverTimestamp>;
      upiId?: string;
      qrImage?: string;
    } = {
      updatedAt: serverTimestamp(),
    };
    if (params.upiId !== undefined) {
      const trimmedUpi = params.upiId.trim();
      if (trimmedUpi.length > 120) {
        throw new Error('UPI ID must be 120 characters or fewer.');
      }
      payload.upiId = trimmedUpi;
    }
    if (params.qrImage !== undefined && params.qrImage.trim().length > 0) {
      const trimmedQr = params.qrImage.trim();
      if (!SAFE_DATA_IMAGE_RE.test(trimmedQr)) {
        throw new Error('QR image must be a base64 data URL image.');
      }
      if (
        trimmedQr.length >= MAX_QR_DATA_URL_LENGTH ||
        new Blob([trimmedQr]).size >= MAX_QR_DATA_URL_LENGTH
      ) {
        throw new Error(
          `QR image is too large (${trimmedQr.length.toLocaleString()} characters; must be under ${MAX_QR_DATA_URL_LENGTH.toLocaleString()}). Please upload a smaller image.`
        );
      }
      payload.qrImage = trimmedQr;
    }
    await setDoc(doc(db, 'settings', 'payment'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      upiId: (settings.upiId || '').trim(),
      qrCodeUrl: (settings.qrCodeUrl || '').trim(),
      minAddMoney: Number(settings.minAddMoney),
      maxAddMoney: Number(settings.maxAddMoney),
      minWithdraw: Number(settings.minWithdraw),
      maxWithdraw: Number(settings.maxWithdraw),
      referralBonus: Number(settings.referralBonus),
      helplineNumber: (settings.helplineNumber || '').trim(),
      youtubeUrl: (settings.youtubeUrl || '').trim(),
      pushMinutesBeforeMatch: Math.max(1, Math.round(Number(settings.pushMinutesBeforeMatch))),
      rulesText: settings.rulesText || '',
      updatedAt: serverTimestamp(),
    };
    if (settings.qrImage && settings.qrImage.trim().length > 0) {
      payload.qrImage = settings.qrImage.trim();
    }
    await setDoc(doc(db, 'settings', 'app'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/app');
  }
}

export async function saveNotice(params: {
  noticeId?: string;
  title: string;
  message: string;
  badgeText: string;
  isOffer: boolean;
}): Promise<void> {
  const id = params.noticeId || generateId('notice');
  const now = serverTimestamp();

  try {
    if (params.noticeId) {
      await updateDoc(doc(db, 'notices', id), {
        title: params.title.trim(),
        message: params.message.trim(),
        badgeText: params.badgeText.trim(),
        isOffer: params.isOffer,
        updatedAt: now,
      });
    } else {
      await setDoc(doc(db, 'notices', id), {
        id,
        title: params.title.trim(),
        message: params.message.trim(),
        badgeText: params.badgeText.trim(),
        isOffer: params.isOffer,
        createdAt: now,
        updatedAt: now,
      });

      // Broadcast notification to all users
      const notifId = generateId('notif');
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        uid: 'ALL',
        title: params.title.trim().slice(0, 120),
        body: params.message.trim().slice(0, 600),
        category: 'notice',
        read: false,
        createdAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notices/${id}`);
  }
}

export async function deleteNotice(noticeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notices', noticeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notices/${noticeId}`);
  }
}

export async function reviewReelSubmission(params: {
  submissionId: string;
  approve: boolean;
  rewardCoins: number;
  adminNote?: string;
}): Promise<void> {
  const { submissionId, approve, rewardCoins, adminNote = '' } = params;
  const subRef = doc(db, 'reelSubmissions', submissionId);

  try {
    await runTransaction(db, async (tx) => {
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) throw new Error('Reel submission not found.');
      const sub = subSnap.data() as ReelSubmission;
      if (sub.status !== 'pending') {
        throw new Error('This reel submission has already been reviewed.');
      }

      const userRef = doc(db, 'users', sub.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('User not found.');
      const u = userSnap.data() as UserProfile;
      const now = serverTimestamp();

      if (approve) {
        const coins = Math.max(0, Number(rewardCoins));
        const newDep = u.depositBalance + coins;

        tx.update(subRef, {
          status: 'approved',
          rewardCoins: coins,
          adminNote: adminNote.trim().slice(0, 300),
          updatedAt: now,
        });

        if (coins > 0) {
          tx.update(userRef, {
            depositBalance: newDep,
            updatedAt: now,
          });

          const txId = generateId('tx');
          tx.set(doc(db, 'transactions', txId), {
            id: txId,
            uid: u.uid,
            gameName: u.gameName || u.name,
            type: 'reel reward',
            amount: coins,
            wallet: 'deposit',
            balanceAfter: newDep + u.winningBalance,
            depositBalanceAfter: newDep,
            winningBalanceAfter: u.winningBalance,
            note: `${sub.platform} Reel approved`,
            referenceId: sub.id,
            createdAt: now,
          });
        }

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Reel Reward Credited',
          body: `Your ${sub.platform} reel was approved! ₹${coins} added to your Deposit Wallet.`,
          category: 'reel',
          read: false,
          createdAt: now,
        });
      } else {
        tx.update(subRef, {
          status: 'rejected',
          rewardCoins: 0,
          adminNote: adminNote.trim().slice(0, 300),
          updatedAt: now,
        });

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Reel Submission Rejected',
          body: `Your ${sub.platform} reel submission was rejected.${adminNote ? ` Note: ${adminNote}` : ''}`,
          category: 'reel',
          read: false,
          createdAt: now,
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reelSubmissions/${submissionId}`);
  }
}
