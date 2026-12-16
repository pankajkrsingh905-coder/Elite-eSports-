import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_APP_SETTINGS } from '../config/constants';
import { db } from '../firebase.js';
import type {
  AppNotification,
  AppSettings,
  LeaderboardEntry,
  Notice,
  ProfileChangeRequest,
  ReelSubmission,
  UserProfile,
} from '../types';
import { generateId } from '../utils/device';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';

export function subscribeLeaderboard(onData: (entries: LeaderboardEntry[]) => void): Unsubscribe {
  const path = 'leaderboard';
  const q = query(collection(db, path), orderBy('totalKills', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as LeaderboardEntry)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAppSettings(onData: (settings: AppSettings) => void): Unsubscribe {
  const path = 'settings/app';
  return onSnapshot(
    doc(db, 'settings', 'app'),
    (snap) => {
      if (snap.exists()) {
        onData({ ...DEFAULT_APP_SETTINGS, ...(snap.data() as AppSettings) });
      } else {
        onData({ ...DEFAULT_APP_SETTINGS });
      }
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeNotices(onData: (notices: Notice[]) => void): Unsubscribe {
  const path = 'notices';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as Notice)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeUserNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void
): Unsubscribe {
  const path = 'notifications';
  const q = query(
    collection(db, path),
    where('uid', 'in', [uid, 'ALL']),
    orderBy('createdAt', 'desc'),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as AppNotification)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function markNotificationRead(notif: AppNotification, currentUid: string): Promise<void> {
  if (notif.uid === 'ALL') {
    // Store broadcast read state locally per user so shared doc isn't mutated by every reader
    try {
      const key = `ee_read_broadcasts_${currentUid}`;
      const existing = JSON.parse(localStorage.getItem(key) || '[]') as string[];
      if (!existing.includes(notif.id)) {
        localStorage.setItem(key, JSON.stringify([...existing.slice(-100), notif.id]));
      }
    } catch {
      // ignore storage errors
    }
    return;
  }
  if (notif.read) return;
  try {
    await updateDoc(doc(db, 'notifications', notif.id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notif.id}`);
  }
}

export function isBroadcastRead(notifId: string, uid: string): boolean {
  try {
    const key = `ee_read_broadcasts_${uid}`;
    const existing = JSON.parse(localStorage.getItem(key) || '[]') as string[];
    return existing.includes(notifId);
  } catch {
    return false;
  }
}

export function subscribeUserReelSubmissions(
  uid: string,
  onData: (items: ReelSubmission[]) => void
): Unsubscribe {
  const path = 'reelSubmissions';
  const q = query(
    collection(db, path),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ReelSubmission)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function submitReelLink(params: {
  user: UserProfile;
  platform: 'YouTube' | 'Instagram';
  reelUrl: string;
}): Promise<void> {
  const cleanUrl = params.reelUrl.trim();
  if (!/^https?:\/\/.+/i.test(cleanUrl)) {
    throw new Error('Please enter a valid http/https reel link.');
  }
  if (
    params.platform === 'YouTube' &&
    !cleanUrl.includes('youtube.com') &&
    !cleanUrl.includes('youtu.be')
  ) {
    throw new Error('Enter a valid YouTube Shorts or video link.');
  }
  if (params.platform === 'Instagram' && !cleanUrl.includes('instagram.com')) {
    throw new Error('Enter a valid Instagram Reel link.');
  }

  const id = generateId('reel');
  try {
    await setDoc(doc(db, 'reelSubmissions', id), {
      id,
      uid: params.user.uid,
      gameName: params.user.gameName || params.user.name,
      platform: params.platform,
      reelUrl: cleanUrl,
      status: 'pending',
      rewardCoins: 0,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reelSubmissions/${id}`);
  }
}

export function subscribeUserProfileChangeRequests(
  uid: string,
  onData: (items: ProfileChangeRequest[]) => void
): Unsubscribe {
  const path = 'profileChangeRequests';
  const q = query(
    collection(db, path),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ProfileChangeRequest)),
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function submitProfileChangeRequest(params: {
  user: UserProfile;
  requestedGameName: string;
  requestedGameUID: string;
  reason: string;
}): Promise<void> {
  const cleanName = params.requestedGameName.trim();
  const cleanUid = params.requestedGameUID.trim();
  if (cleanName.length < 2 || cleanName.length > 40) {
    throw new Error('Game Name must be 2 to 40 characters.');
  }
  if (cleanUid.length < 2 || cleanUid.length > 40) {
    throw new Error('Game UID must be 2 to 40 characters.');
  }

  const id = generateId('pcr');
  try {
    await setDoc(doc(db, 'profileChangeRequests', id), {
      id,
      uid: params.user.uid,
      currentGameName: params.user.gameName,
      currentGameUID: params.user.gameUID,
      requestedGameName: cleanName,
      requestedGameUID: cleanUid,
      reason: params.reason.trim().slice(0, 300),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `profileChangeRequests/${id}`);
  }
}
