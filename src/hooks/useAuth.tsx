import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
import { fetchMatchesOnce, subscribeMatches } from '../services/matchService';
import type { AppNotification, AppSettings, Notice, TournamentMatch, UserProfile } from '../types';
import {
  extractFriendlyError,
  logAndFormatFirestoreError,
  OperationType,
} from '../utils/firestoreError';

type GlobalErrorKey = 'profile' | 'settings' | 'notices' | 'notifications' | 'matches';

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
  matchesError: string | null;
  refreshMatches: () => Promise<void>;
  profileError: string | null;
  settingsError: string | null;
  noticesError: string | null;
  notificationsError: string | null;
  clearGlobalError: (key: GlobalErrorKey) => void;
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

  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [noticesError, setNoticesError] = useState<string | null>(null);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  const [foregroundToast, setForegroundToast] = useState<{ title: string; body: string } | null>(
    null
  );

  const clearGlobalError = useCallback((key: GlobalErrorKey) => {
    if (key === 'profile') setProfileError(null);
    else if (key === 'settings') setSettingsError(null);
    else if (key === 'notices') setNoticesError(null);
    else if (key === 'notifications') setNotificationsError(null);
    else if (key === 'matches') setMatchesError(null);
  }, []);

  const refreshMatches = useCallback(async () => {
    try {
      const list = await fetchMatchesOnce();
      setMatches(list);
      setMatchesError(null);
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('Refresh matches failed:', err);
      setMatchesError(msg);
    }
  }, []);

  // 1. Auth readiness & One-Device-One-Account / Ban Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setNotifications([]);
        setNotices([]);
        setMatches([]);
        setSettings(DEFAULT_APP_SETTINGS);
        setProfileError(null);
        setSettingsError(null);
        setNoticesError(null);
        setNotificationsError(null);
        setMatchesError(null);
        setMatchesLoading(false);
        setAuthReady(true);
        return;
      }

      setAuthReady(false);
      setProfileError(null);
      try {
        const check = await ensureUserAccountAndDeviceLock(user);
        if (check.status === 'banned' || check.status === 'device_conflict') {
          setAuthBlockMessage(check.message || 'Access denied.');
          try {
            await logoutUser();
          } catch (logoutErr) {
            console.log('Logout after block failed:', logoutErr);
          }
          setFirebaseUser(null);
          setUserProfile(null);
          setAuthReady(true);
          return;
        }
        setAuthBlockMessage(null);
        setFirebaseUser(user);
        setAuthReady(true);
      } catch (err) {
        console.log('Auth verification error:', err);
        console.error('Auth verification error:', err);
        setAuthBlockMessage(extractFriendlyError(err));
        try {
          await logoutUser();
        } catch (logoutErr) {
          console.log('Logout after auth error failed:', logoutErr);
        }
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
    const path = `users/${uid}`;
    setProfileError(null);

    try {
      const unsub = onSnapshot(
        doc(db, 'users', uid),
        async (snap) => {
          setProfileError(null);
          if (!snap.exists()) {
            setUserProfile(null);
            return;
          }
          const profile = { ...(snap.data() as UserProfile), uid: snap.id };
          if (profile.banned) {
            setAuthBlockMessage('Your account has been banned. Contact support.');
            try {
              await logoutUser();
            } catch (logoutErr) {
              console.log('Logout after ban failed:', logoutErr);
            }
            return;
          }
          setUserProfile(profile);
        },
        (error) => {
          const msg = logAndFormatFirestoreError(error, OperationType.GET, path);
          setProfileError(msg);
        }
      );
      return unsub;
    } catch (error) {
      const msg = logAndFormatFirestoreError(error, OperationType.GET, path);
      setProfileError(msg);
      return undefined;
    }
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

  // 4. Real-time listeners for signed-in user (settings, matches, notices, notifications)
  // Gated on authReady + firebaseUser so listeners always attach with a fresh auth token
  // and never fail with permission-denied on the unauthenticated Login screen.
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;
    setMatchesLoading(true);
    setMatchesError(null);
    setSettingsError(null);
    setNoticesError(null);
    setNotificationsError(null);

    const unsubSettings = subscribeAppSettings(
      (data) => {
        setSettings(data);
        setSettingsError(null);
      },
      (errMsg) => {
        setSettingsError(`Settings: ${errMsg}`);
      }
    );

    const unsubMatches = subscribeMatches(
      (list) => {
        setMatches(list);
        setMatchesError(null);
        setMatchesLoading(false);
      },
      (errMsg) => {
        setMatchesError(errMsg);
        setMatchesLoading(false);
      }
    );

    const unsubNotices = subscribeNotices(
      (list) => {
        setNotices(list);
        setNoticesError(null);
      },
      (errMsg) => {
        setNoticesError(`Notices: ${errMsg}`);
      }
    );

    const unsubNotifs = subscribeUserNotifications(
      uid,
      (list) => {
        setNotifications(list);
        setNotificationsError(null);
      },
      (errMsg) => {
        setNotificationsError(`Notifications: ${errMsg}`);
      }
    );

    return () => {
      unsubSettings();
      unsubMatches();
      unsubNotices();
      unsubNotifs();
    };
  }, [authReady, firebaseUser?.uid]);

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
    matchesError,
    refreshMatches,
    profileError,
    settingsError,
    noticesError,
    notificationsError,
    clearGlobalError,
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
