import { signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  updateDoc,
  arrayUnion,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase.js';
import type { UserProfile } from '../types';
import { generateReferralCode, getCurrentWeekKey, getOrCreateDeviceId } from '../utils/device';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';

export async function signInWithGoogleAccount() {
  return signInWithPopup(auth, googleProvider);
}

export async function logoutUser() {
  await signOut(auth);
}

/**
 * Enforces One-Device-One-Account and Banned check, creating initial user + device + referral docs atomically.
 */
export async function ensureUserAccountAndDeviceLock(
  firebaseUser: User
): Promise<{ status: 'ok' | 'banned' | 'device_conflict'; message?: string }> {
  const deviceId = getOrCreateDeviceId();
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const deviceRef = doc(db, 'devices', deviceId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const [userSnap, deviceSnap] = await Promise.all([tx.get(userRef), tx.get(deviceRef)]);

      if (deviceSnap.exists()) {
        const lockedUid = deviceSnap.data()?.uid as string;
        if (lockedUid && lockedUid !== uid) {
          return {
            status: 'device_conflict' as const,
            message:
              'This device is already registered to another Google account. Only one account per device is allowed.',
          };
        }
      }

      if (userSnap.exists()) {
        const userData = userSnap.data() as UserProfile;
        if (userData.banned) {
          return {
            status: 'banned' as const,
            message: 'Your account has been banned. Contact support.',
          };
        }
        return { status: 'ok' as const };
      }

      // First login: create user, device lock, referral code lookup, and public leaderboard entry atomically
      const referralCode = generateReferralCode(uid);
      const refCodeRef = doc(db, 'referralCodes', referralCode);
      const refCodeSnap = await tx.get(refCodeRef);
      const finalCode = refCodeSnap.exists()
        ? `${referralCode.slice(0, 6)}${Math.floor(10 + Math.random() * 89)}`
        : referralCode;
      const finalRefCodeRef = doc(db, 'referralCodes', finalCode);
      const leaderboardRef = doc(db, 'leaderboard', uid);

      const now = serverTimestamp();
      const displayName = (firebaseUser.displayName || 'Scarfall Player').slice(0, 100);
      const email = firebaseUser.email || '';
      const photo = firebaseUser.photoURL || '';

      if (!deviceSnap.exists()) {
        tx.set(deviceRef, {
          deviceId,
          uid,
          createdAt: now,
        });
      }

      tx.set(finalRefCodeRef, {
        code: finalCode,
        ownerUid: uid,
        createdAt: now,
      });

      tx.set(userRef, {
        uid,
        name: displayName,
        email,
        photo,
        gameName: '',
        gameUID: '',
        referralCode: finalCode,
        referredBy: '',
        referralRewarded: false,
        referralCount: 0,
        referralEarnings: 0,
        depositBalance: 0,
        winningBalance: 0,
        totalMatches: 0,
        totalKills: 0,
        totalWins: 0,
        totalPrizeEarned: 0,
        banned: false,
        termsAgreed: false,
        profileCompleted: false,
        deviceId,
        fcmTokens: [],
        createdAt: now,
        updatedAt: now,
      });

      tx.set(leaderboardRef, {
        uid,
        gameName: displayName.slice(0, 32),
        photo,
        totalMatches: 0,
        totalKills: 0,
        totalWins: 0,
        totalPrizeEarned: 0,
        weeklyMatches: 0,
        weeklyKills: 0,
        weeklyWins: 0,
        weeklyPrizeEarned: 0,
        weekKey: getCurrentWeekKey(),
        updatedAt: now,
      });

      return { status: 'ok' as const };
    });

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

/**
 * Validates optional referral code and saves Game Name + Game UID on first onboarding.
 */
export async function completeUserOnboarding(params: {
  uid: string;
  photo: string;
  gameName: string;
  gameUID: string;
  referralCode?: string;
}): Promise<void> {
  const cleanGameName = params.gameName.trim();
  const cleanGameUID = params.gameUID.trim();
  const cleanReferral = (params.referralCode || '').trim().toUpperCase();

  if (cleanGameName.length < 2 || cleanGameName.length > 40) {
    throw new Error('Game Name must be between 2 and 40 characters.');
  }
  if (cleanGameUID.length < 2 || cleanGameUID.length > 40) {
    throw new Error('Game UID must be between 2 and 40 characters.');
  }

  let referrerUid = '';
  if (cleanReferral) {
    try {
      const codeSnap = await getDoc(doc(db, 'referralCodes', cleanReferral));
      if (!codeSnap.exists()) {
        throw new Error('Referral code does not exist. Leave it blank or enter a valid code.');
      }
      const ownerUid = codeSnap.data()?.ownerUid as string;
      if (ownerUid === params.uid) {
        throw new Error('You cannot use your own referral code.');
      }
      referrerUid = ownerUid;
    } catch (err) {
      if (err instanceof Error && (err.message.includes('Referral code') || err.message.includes('own referral'))) {
        throw err;
      }
      handleFirestoreError(err, OperationType.GET, `referralCodes/${cleanReferral}`);
    }
  }

  try {
    await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', params.uid);
      const lbRef = doc(db, 'leaderboard', params.uid);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('User profile not found.');
      }
      tx.update(userRef, {
        gameName: cleanGameName,
        gameUID: cleanGameUID,
        referredBy: referrerUid,
        profileCompleted: true,
        updatedAt: serverTimestamp(),
      });
      tx.update(lbRef, {
        gameName: cleanGameName,
        photo: params.photo || '',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}`);
  }
}

export async function acceptRulesAndTerms(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      termsAgreed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveUserFcmToken(uid: string, token: string): Promise<void> {
  if (!token) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      fcmTokens: arrayUnion(token),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.log('FCM token save skipped:', error);
  }
}
