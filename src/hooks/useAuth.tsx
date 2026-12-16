import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { ADMIN_EMAIL, DEFAULT_APP_SETTINGS } from '../config/constants';
import { auth, db, requestFcmToken, subscribeForegroundMessages } from '../firebase.js';
import {
  ensureUserAccountAndDeviceLock,
  logoutUser,
  saveUserFcmToken,
} from '../services/authService';
import {
  isBroadcastRead,
  subscribeAppSettings,
  subscribeNotices,
  subscribeUserNotifications,
} from '../services/communityService';
import { subscribeMatches } from '../services/matchService';
import type { AppNotification, AppSettings, Notice, TournamentMatch, UserProfile } from '../types';
import { handleFirestoreError, OperationType } from '../utils/firestoreError';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  authBlockMessage: string | null;
  clearAuthBlockMessage: () => void;
  setAuthBlockMessage: (msg: string | null) => void;
  settings: AppSettings;
  notices: Notice[];
  notifications: AppNotification[];
  unreadCount: number;
  matches: TournamentMatch[];
  matchesLoading: boolean;
  foregroundToast: { title: string; body: string } | null;
  dismissForegroundToast: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authBlockMessage, setAuthBlockMessage] = useState<string | null>(null);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [foregroundToast, setForegroundToast] = useState<{ title: string; body: string } | null>(
    null
  );

  // 1. Auth readiness & One-Device-One-Account / Ban Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setNotifications([]);
        setMatches([]);
        setNotices([]);
        setMatchesLoading(false);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      try {
        const check = await ensureUserAccountAndDeviceLock(user);
        if (check.status === 'banned' || check.status === 'device_conflict') {
          setAuthBlockMessage(check.message || 'Access denied.');
          await logoutUser();
          setFirebaseUser(null);
          setUserProfile(null);
          setAuthReady(true);
          return;
        }
        setAuthBlockMessage(null);
        setFirebaseUser(user);
        setAuthReady(true);
      } catch (err) {
        console.error('Auth verification error:', err);
        setAuthBlockMessage(err instanceof Error ? err.message : 'Unable to verify account.');
        await logoutUser();
        setFirebaseUser(null);
        setUserProfile(null);
        setAuthReady(true);
      }
    });

    return unsub;
  }, []);

  // 2. Real-time user profile listener (enforces instant ban logout)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      async (snap) => {
        if (!snap.exists()) {
          setUserProfile(null);
          return;
        }
        const profile = snap.data() as UserProfile;
        if (profile.banned) {
          setAuthBlockMessage('Your account has been banned. Contact support.');
          await logoutUser();
          return;
        }
        setUserProfile(profile);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }
    );
    return unsub;
  }, [authReady, firebaseUser]);

  // 3. Request FCM permission & listen to foreground messages
  useEffect(() => {
    if (!authReady || !firebaseUser || !userProfile) return;
    let active = true;
    let unsubMsg: () => void = () => {};

    requestFcmToken().then((token) => {
      if (active && token && !userProfile.fcmTokens?.includes(token)) {
        saveUserFcmToken(firebaseUser.uid, token);
      }
    });

    subscribeForegroundMessages((payload: { notification?: { title?: string; body?: string } }) => {
      if (!active) return;
      if (payload?.notification?.title) {
        setForegroundToast({
          title: payload.notification.title,
          body: payload.notification.body || '',
        });
      }
    }).then((fn) => {
      unsubMsg = fn;
    });

    return () => {
      active = false;
      unsubMsg();
    };
  }, [authReady, firebaseUser?.uid, userProfile?.uid]);

  // 4. Real-time global app settings, notices, notifications, and matches (only when signed in)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    setMatchesLoading(true);
    const unsubSettings = subscribeAppSettings(setSettings);
    const unsubNotices = subscribeNotices(setNotices);
    const unsubNotifs = subscribeUserNotifications(firebaseUser.uid, setNotifications);
    const unsubMatches = subscribeMatches(
      (list) => {
        setMatches(list);
        setMatchesLoading(false);
      },
      () => setMatchesLoading(false)
    );

    return () => {
      unsubSettings();
      unsubNotices();
      unsubNotifs();
      unsubMatches();
    };
  }, [authReady, firebaseUser]);

  const isAdmin = useMemo(() => {
    return (
      Boolean(firebaseUser?.email) &&
      firebaseUser?.email === ADMIN_EMAIL &&
      firebaseUser?.emailVerified === true
    );
  }, [firebaseUser]);

  const unreadCount = useMemo(() => {
    if (!firebaseUser) return 0;
    return notifications.filter((n) =>
      n.uid === 'ALL' ? !isBroadcastRead(n.id, firebaseUser.uid) : !n.read
    ).length;
  }, [notifications, firebaseUser]);

  const value: AuthContextValue = {
    authReady,
    firebaseUser,
    userProfile,
    isAdmin,
    authBlockMessage,
    clearAuthBlockMessage: () => setAuthBlockMessage(null),
    setAuthBlockMessage,
    settings,
    notices,
    notifications,
    unreadCount,
    matches,
    matchesLoading,
    foregroundToast,
    dismissForegroundToast: () => setForegroundToast(null),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
