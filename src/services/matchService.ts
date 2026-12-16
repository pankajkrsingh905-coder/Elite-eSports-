import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase.js';
import type {
  MatchParticipant,
  MatchSecret,
  MatchSlot,
  TeammateInfo,
  TournamentMatch,
  UserProfile,
} from '../types';
import { generateId, getCurrentWeekKey } from '../utils/device';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';

export function subscribeMatches(
  onData: (matches: TournamentMatch[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'matches';
  const q = query(collection(db, path), orderBy('startTime', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as TournamentMatch));
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMatchById(
  matchId: string,
  onData: (match: TournamentMatch | null) => void
): Unsubscribe {
  const path = `matches/${matchId}`;
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as TournamentMatch) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeMatchParticipants(
  matchId: string,
  onData: (participants: MatchParticipant[]) => void
): Unsubscribe {
  const path = `matches/${matchId}/participants`;
  const q = query(collection(db, path), orderBy('slotNumber', 'asc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as MatchParticipant));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMatchSlots(
  matchId: string,
  onData: (slots: MatchSlot[]) => void
): Unsubscribe {
  const path = `matches/${matchId}/slots`;
  const q = query(collection(db, path), orderBy('slotNumber', 'asc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as MatchSlot));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMatchSecret(
  matchId: string,
  onData: (secret: MatchSecret | null) => void
): Unsubscribe {
  const path = `matches/${matchId}/secrets/room`;
  return onSnapshot(
    doc(db, 'matches', matchId, 'secrets', 'room'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as MatchSecret) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function isMatchCutoffPassed(match: TournamentMatch): boolean {
  const startMs = match.startTime?.toMillis?.() ?? 0;
  const cutoffMs = startMs - (match.joinCutoffMinutes || 0) * 60_000;
  return Date.now() >= cutoffMs;
}

/**
 * Joins a match inside a single atomic Firestore transaction:
 * - Prevents duplicate joins & slot race conditions
 * - Enforces cutoff time and maxPlayers
 * - Charges Deposit Wallet first, then Winning Wallet for the remainder
 * - Writes participant, slot lock, user balance deduction, leaderboard counter, transaction, and notification
 */
export async function joinMatchTransaction(params: {
  matchId: string;
  user: UserProfile;
  preferredSlot: number | null;
  takenSlotNumbers: number[];
  teammates: TeammateInfo[];
}): Promise<{ slotNumber: number }> {
  const { matchId, user, preferredSlot, takenSlotNumbers, teammates } = params;
  const uid = user.uid;

  const matchRef = doc(db, 'matches', matchId);
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);
  const participantRef = doc(db, 'matches', matchId, 'participants', uid);

  try {
    const slotBooked = await runTransaction(db, async (tx) => {
      const [matchSnap, userSnap, lbSnap, partSnap] = await Promise.all([
        tx.get(matchRef),
        tx.get(userRef),
        tx.get(lbRef),
        tx.get(participantRef),
      ]);

      if (!matchSnap.exists()) {
        throw new Error('Match no longer exists.');
      }
      if (!userSnap.exists()) {
        throw new Error('User profile not found.');
      }

      const match = matchSnap.data() as TournamentMatch;
      const liveUser = userSnap.data() as UserProfile;

      if (liveUser.banned) {
        throw new Error('Your account has been banned. Contact support.');
      }
      if (partSnap.exists()) {
        throw new Error('You have already joined this match.');
      }
      if (match.status !== 'upcoming') {
        throw new Error('Registration is only open for upcoming matches.');
      }
      if (isMatchCutoffPassed(match)) {
        throw new Error('Registration closed for this match.');
      }
      if (match.slotsFilled >= match.maxPlayers) {
        throw new Error('This match is already full.');
      }

      // Determine slot number
      let chosenSlot = preferredSlot;
      if (!chosenSlot) {
        const takenSet = new Set(takenSlotNumbers);
        for (let i = 1; i <= match.maxPlayers; i++) {
          if (!takenSet.has(i)) {
            chosenSlot = i;
            break;
          }
        }
      }
      if (!chosenSlot || chosenSlot < 1 || chosenSlot > match.maxPlayers) {
        throw new Error('No free slot available.');
      }

      const slotRef = doc(db, 'matches', matchId, 'slots', String(chosenSlot));
      const slotSnap = await tx.get(slotRef);
      if (slotSnap.exists()) {
        throw new Error(`Slot #${chosenSlot} was just taken by another player. Please pick another slot.`);
      }

      // Balance & Deposit-First wallet deduction
      const totalBalance = liveUser.depositBalance + liveUser.winningBalance;
      if (totalBalance < match.entryFee) {
        throw new Error('Insufficient wallet balance. Please add money to join.');
      }

      const depositDeducted = Math.min(liveUser.depositBalance, match.entryFee);
      const winningDeducted = match.entryFee - depositDeducted;
      const newDeposit = liveUser.depositBalance - depositDeducted;
      const newWinning = liveUser.winningBalance - winningDeducted;

      const walletUsed =
        depositDeducted > 0 && winningDeducted > 0
          ? 'both'
          : winningDeducted > 0
            ? 'winning'
            : 'deposit';

      const now = serverTimestamp();
      const txId = generateId('tx');
      const notifId = generateId('notif');
      const currentWeek = getCurrentWeekKey();

      tx.set(slotRef, {
        slotNumber: chosenSlot,
        uid,
        gameName: liveUser.gameName,
        createdAt: now,
      });

      tx.set(participantRef, {
        uid,
        matchId,
        gameName: liveUser.gameName,
        gameUID: liveUser.gameUID,
        photo: liveUser.photo || '',
        slotNumber: chosenSlot,
        teammates: teammates.map((t) => ({
          gameName: t.gameName.trim().slice(0, 40),
          gameUID: t.gameUID.trim().slice(0, 40),
        })),
        entryFee: match.entryFee,
        depositDeducted,
        winningDeducted,
        rank: 0,
        kills: 0,
        prizeWon: 0,
        refunded: false,
        prizePaid: false,
        joinedAt: now,
      });

      tx.update(matchRef, {
        slotsFilled: match.slotsFilled + 1,
        joinedUids: [...(match.joinedUids || []), uid],
        updatedAt: now,
      });

      tx.update(userRef, {
        depositBalance: newDeposit,
        winningBalance: newWinning,
        totalMatches: liveUser.totalMatches + 1,
        lastActionType: 'join',
        lastActionRef: matchId,
        updatedAt: now,
      });

      if (lbSnap.exists()) {
        const lbData = lbSnap.data();
        const sameWeek = lbData.weekKey === currentWeek;
        tx.update(lbRef, {
          totalMatches: (lbData.totalMatches || 0) + 1,
          weeklyMatches: sameWeek ? (lbData.weeklyMatches || 0) + 1 : 1,
          weekKey: currentWeek,
          updatedAt: now,
        });
      }

      tx.set(doc(db, 'transactions', txId), {
        id: txId,
        uid,
        gameName: liveUser.gameName,
        type: 'entry fee',
        amount: match.entryFee,
        wallet: walletUsed,
        balanceAfter: newDeposit + newWinning,
        depositBalanceAfter: newDeposit,
        winningBalanceAfter: newWinning,
        note: `Joined ${match.title} (Slot #${chosenSlot})`,
        referenceId: matchId,
        createdAt: now,
      });

      tx.set(doc(db, 'notifications', notifId), {
        id: notifId,
        uid,
        title: 'Slot Confirmed',
        body: `You joined ${match.title} in Slot #${chosenSlot}. Check Match Details for Room ID & Password.`,
        category: 'match',
        read: false,
        createdAt: now,
      });

      return chosenSlot;
    });

    return { slotNumber: slotBooked };
  } catch (error) {
    if (
      error instanceof Error &&
      !error.message.includes('Missing or insufficient permissions') &&
      !error.message.includes('FirebaseError')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `matches/${matchId}/participants/${uid}`);
  }
}
