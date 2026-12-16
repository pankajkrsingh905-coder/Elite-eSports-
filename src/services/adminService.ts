import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { DEFAULT_APP_SETTINGS } from '../config/constants';
import { db, storage } from '../firebase.js';
import type {
  AddMoneyRequest,
  AppSettings,
  MatchMap,
  MatchMode,
  MatchParticipant,
  MatchStatus,
  Notice,
  PrizeTier,
  ProfileChangeRequest,
  ReelSubmission,
  TournamentMatch,
  UserProfile,
  WalletTransaction,
  WithdrawRequest,
} from '../types';
import { generateId, getCurrentWeekKey } from '../utils/device';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';

// ---------------------------------------------------------------------------
// Admin Real-Time Subscriptions
// ---------------------------------------------------------------------------
export function subscribeAllUsers(onData: (users: UserProfile[]) => void): Unsubscribe {
  const path = 'users';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as UserProfile)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllAddMoneyRequests(onData: (items: AddMoneyRequest[]) => void): Unsubscribe {
  const path = 'addMoneyRequests';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as AddMoneyRequest)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllWithdrawRequests(onData: (items: WithdrawRequest[]) => void): Unsubscribe {
  const path = 'withdrawRequests';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as WithdrawRequest)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllTransactions(onData: (items: WalletTransaction[]) => void): Unsubscribe {
  const path = 'transactions';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(300));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as WalletTransaction)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllReelSubmissions(onData: (items: ReelSubmission[]) => void): Unsubscribe {
  const path = 'reelSubmissions';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ReelSubmission)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllProfileChangeRequests(
  onData: (items: ProfileChangeRequest[]) => void
): Unsubscribe {
  const path = 'profileChangeRequests';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ProfileChangeRequest)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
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

export async function cancelMatchAndRefund(matchId: string): Promise<number> {
  const partsSnap = await getDocs(collection(db, 'matches', matchId, 'participants'));
  const partUids = partsSnap.docs.map((d) => d.id);

  try {
    const refundedCount = await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'matches', matchId);
      const matchSnap = await tx.get(matchRef);
      if (!matchSnap.exists()) throw new Error('Match not found.');
      const match = matchSnap.data() as TournamentMatch;

      const partRefs = partUids.map((uid) => doc(db, 'matches', matchId, 'participants', uid));
      const userRefs = partUids.map((uid) => doc(db, 'users', uid));

      const partSnaps = await Promise.all(partRefs.map((r) => tx.get(r)));
      const userSnaps = await Promise.all(userRefs.map((r) => tx.get(r)));

      const now = serverTimestamp();
      let count = 0;

      for (let i = 0; i < partUids.length; i++) {
        const pSnap = partSnaps[i];
        const uSnap = userSnaps[i];
        if (!pSnap.exists() || !uSnap.exists()) continue;

        const p = pSnap.data() as MatchParticipant;
        const u = uSnap.data() as UserProfile;
        if (p.refunded || p.entryFee <= 0) continue;

        const depRefund = p.depositDeducted || 0;
        const winRefund = p.winningDeducted || 0;
        const newDep = u.depositBalance + depRefund;
        const newWin = u.winningBalance + winRefund;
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

        const txId = generateId('tx');
        tx.set(doc(db, 'transactions', txId), {
          id: txId,
          uid: u.uid,
          gameName: u.gameName || u.name,
          type: 'refund',
          amount: p.entryFee,
          wallet: walletUsed,
          balanceAfter: newDep + newWin,
          depositBalanceAfter: newDep,
          winningBalanceAfter: newWin,
          note: `Auto-refund for cancelled match: ${match.title}`,
          referenceId: matchId,
          createdAt: now,
        });

        const notifId = generateId('notif');
        tx.set(doc(db, 'notifications', notifId), {
          id: notifId,
          uid: u.uid,
          title: 'Match Cancelled & Refunded',
          body: `${match.title} was cancelled. ₹${p.entryFee} has been refunded to your wallet.`,
          category: 'match',
          read: false,
          createdAt: now,
        });

        count++;
      }

      tx.update(matchRef, {
        status: 'cancelled',
        updatedAt: now,
      });

      return count;
    });

    return refundedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${matchId}`);
  }
}

export async function deleteMatchWithAutoRefund(matchId: string): Promise<void> {
  const [partsSnap, slotsSnap] = await Promise.all([
    getDocs(collection(db, 'matches', matchId, 'participants')),
    getDocs(collection(db, 'matches', matchId, 'slots')),
  ]);
  const partUids = partsSnap.docs.map((d) => d.id);
  const slotIds = slotsSnap.docs.map((d) => d.id);

  try {
    await runTransaction(db, async (tx) => {
      const matchRef = doc(db, 'matches', matchId);
      const secretRef = doc(db, 'matches', matchId, 'secrets', 'room');
      const [matchSnap, secretSnap] = await Promise.all([tx.get(matchRef), tx.get(secretRef)]);
      if (!matchSnap.exists()) return;
      const match = matchSnap.data() as TournamentMatch;

      const partRefs = partUids.map((uid) => doc(db, 'matches', matchId, 'participants', uid));
      const userRefs = partUids.map((uid) => doc(db, 'users', uid));
      const partSnaps = await Promise.all(partRefs.map((r) => tx.get(r)));
      const userSnaps = await Promise.all(userRefs.map((r) => tx.get(r)));

      const now = serverTimestamp();

      // Refund players if match has not started (upcoming)
      if (match.status === 'upcoming') {
        for (let i = 0; i < partUids.length; i++) {
          const pSnap = partSnaps[i];
          const uSnap = userSnaps[i];
          if (!pSnap.exists() || !uSnap.exists()) continue;
          const p = pSnap.data() as MatchParticipant;
          const u = uSnap.data() as UserProfile;
          if (!p.refunded && p.entryFee > 0) {
            const depRefund = p.depositDeducted || 0;
            const winRefund = p.winningDeducted || 0;
            const newDep = u.depositBalance + depRefund;
            const newWin = u.winningBalance + winRefund;
            const walletUsed =
              depRefund > 0 && winRefund > 0 ? 'both' : winRefund > 0 ? 'winning' : 'deposit';

            tx.update(userRefs[i], {
              depositBalance: newDep,
              winningBalance: newWin,
              updatedAt: now,
            });

            const txId = generateId('tx');
            tx.set(doc(db, 'transactions', txId), {
              id: txId,
              uid: u.uid,
              gameName: u.gameName || u.name,
              type: 'refund',
              amount: p.entryFee,
              wallet: walletUsed,
              balanceAfter: newDep + newWin,
              depositBalanceAfter: newDep,
              winningBalanceAfter: newWin,
              note: `Auto-refund for deleted match: ${match.title}`,
              referenceId: matchId,
              createdAt: now,
            });

            const notifId = generateId('notif');
            tx.set(doc(db, 'notifications', notifId), {
              id: notifId,
              uid: u.uid,
              title: 'Match Cancelled & Refunded',
              body: `${match.title} was removed. ₹${p.entryFee} has been refunded to your wallet.`,
              category: 'match',
              read: false,
              createdAt: now,
            });
          }
        }
      }

      for (const r of partRefs) tx.delete(r);
      for (const sId of slotIds) tx.delete(doc(db, 'matches', matchId, 'slots', sId));
      if (secretSnap.exists()) tx.delete(secretRef);
      tx.delete(matchRef);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `matches/${matchId}`);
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
export async function uploadPaymentQrImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('QR code must be an image file.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('QR code image must be under 5 MB.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `qr_codes/payment_qr_${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'app'), {
      upiId: settings.upiId.trim(),
      qrCodeUrl: settings.qrCodeUrl.trim(),
      minAddMoney: Number(settings.minAddMoney),
      maxAddMoney: Number(settings.maxAddMoney),
      minWithdraw: Number(settings.minWithdraw),
      maxWithdraw: Number(settings.maxWithdraw),
      referralBonus: Number(settings.referralBonus),
      helplineNumber: settings.helplineNumber.trim(),
      youtubeUrl: settings.youtubeUrl.trim(),
      pushMinutesBeforeMatch: Math.max(1, Math.round(Number(settings.pushMinutesBeforeMatch))),
      rulesText: settings.rulesText,
      updatedAt: serverTimestamp(),
    });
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
