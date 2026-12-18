import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../firebase.js';
import type {
  AddMoneyRequest,
  UserProfile,
  WalletTransaction,
  WithdrawRequest,
} from '../types';
import { generateId, sanitizeUtr } from '../utils/device';
import {
  handleFirestoreError,
  logAndFormatFirestoreError,
  OperationType,
} from '../utils/firestoreError';

export function subscribeUserAddMoneyRequests(
  uid: string,
  onData: (reqs: AddMoneyRequest[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'addMoneyRequests';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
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

export function subscribeUserWithdrawRequests(
  uid: string,
  onData: (reqs: WithdrawRequest[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'withdrawRequests';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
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

export function subscribeUserTransactions(
  uid: string,
  onData: (txs: WalletTransaction[]) => void,
  onError?: (formattedError: string) => void
): Unsubscribe {
  const path = 'transactions';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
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

export async function submitAddMoneyRequest(params: {
  user: UserProfile;
  amount: number;
  utrRaw: string;
  screenshotFile: File | null;
  minAmount: number;
  maxAmount: number;
}): Promise<void> {
  const { user, amount, utrRaw, screenshotFile, minAmount, maxAmount } = params;

  if (!Number.isFinite(amount) || amount < minAmount || amount > maxAmount) {
    throw new Error(`Amount must be between ₹${minAmount} and ₹${maxAmount}.`);
  }

  const utr = sanitizeUtr(utrRaw);
  if (utr.length < 6 || utr.length > 48) {
    throw new Error('Enter a valid UTR / Transaction ID (6 to 48 characters).');
  }

  const reqId = generateId('add');
  let screenshotUrl = '';

  if (screenshotFile) {
    if (!screenshotFile.type.startsWith('image/')) {
      throw new Error('Payment screenshot must be an image file.');
    }
    if (screenshotFile.size > 5 * 1024 * 1024) {
      throw new Error('Screenshot image must be under 5 MB.');
    }
    if (!storage) {
      throw new Error('Firebase Storage is not available for screenshot uploads. You can submit with your UTR without a screenshot.');
    }
    try {
      const safeName = screenshotFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(storage, `payment_screenshots/${user.uid}/${reqId}_${safeName}`);
      await uploadBytes(storageRef, screenshotFile);
      screenshotUrl = await getDownloadURL(storageRef);
    } catch (uploadError) {
      handleFirestoreError(
        uploadError,
        OperationType.WRITE,
        `payment_screenshots/${user.uid}/${reqId}`
      );
    }
  }

  const utrRef = doc(db, 'utrs', utr);
  const reqRef = doc(db, 'addMoneyRequests', reqId);

  try {
    await runTransaction(db, async (tx) => {
      const utrSnap = await tx.get(utrRef);
      if (utrSnap.exists()) {
        throw new Error('This UTR / Transaction ID has already been submitted.');
      }
      const now = serverTimestamp();

      tx.set(utrRef, {
        utr,
        uid: user.uid,
        requestId: reqId,
        createdAt: now,
      });

      tx.set(reqRef, {
        id: reqId,
        uid: user.uid,
        gameName: user.gameName || user.name,
        amount: Number(amount),
        utr,
        screenshotUrl,
        status: 'pending',
        adminNote: '',
        credited: false,
        createdAt: now,
        updatedAt: now,
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already been submitted')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `addMoneyRequests/${reqId}`);
  }
}

export async function submitWithdrawRequest(params: {
  user: UserProfile;
  amount: number;
  upiId: string;
  minAmount: number;
  maxAmount: number;
}): Promise<void> {
  const { user, amount, upiId, minAmount, maxAmount } = params;
  const cleanUpi = upiId.trim();

  if (!Number.isFinite(amount) || amount < minAmount || amount > maxAmount) {
    throw new Error(`Withdrawal amount must be between ₹${minAmount} and ₹${maxAmount}.`);
  }
  if (cleanUpi.length < 3 || !cleanUpi.includes('@')) {
    throw new Error('Enter a valid UPI ID (example: player@upi).');
  }

  const reqId = generateId('wdr');
  const txId = generateId('tx');
  const notifId = generateId('notif');
  const userRef = doc(db, 'users', user.uid);
  const reqRef = doc(db, 'withdrawRequests', reqId);

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found.');
      }
      const liveUser = userSnap.data() as UserProfile;
      if (liveUser.banned) {
        throw new Error('Your account has been banned. Contact support.');
      }
      if (liveUser.winningBalance < amount) {
        throw new Error('Insufficient Winning Wallet balance. Only Winning Wallet coins can be withdrawn.');
      }

      const newWinning = liveUser.winningBalance - amount;
      const now = serverTimestamp();

      tx.set(reqRef, {
        id: reqId,
        uid: user.uid,
        gameName: liveUser.gameName || liveUser.name,
        amount: Number(amount),
        upiId: cleanUpi,
        status: 'pending',
        adminNote: '',
        settled: false,
        createdAt: now,
        updatedAt: now,
      });

      tx.update(userRef, {
        winningBalance: newWinning,
        lastActionType: 'withdraw',
        lastActionRef: reqId,
        updatedAt: now,
      });

      tx.set(doc(db, 'transactions', txId), {
        id: txId,
        uid: user.uid,
        gameName: liveUser.gameName || liveUser.name,
        type: 'withdraw',
        amount: Number(amount),
        wallet: 'winning',
        balanceAfter: liveUser.depositBalance + newWinning,
        depositBalanceAfter: liveUser.depositBalance,
        winningBalanceAfter: newWinning,
        note: `Withdrawal requested to ${cleanUpi} (Pending approval)`,
        referenceId: reqId,
        createdAt: now,
      });

      tx.set(doc(db, 'notifications', notifId), {
        id: notifId,
        uid: user.uid,
        title: 'Withdraw Request Placed',
        body: `₹${amount} is held from your Winning Wallet for payout to ${cleanUpi}.`,
        category: 'wallet',
        read: false,
        createdAt: now,
      });
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient') || error.message.includes('banned'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `withdrawRequests/${reqId}`);
  }
}
