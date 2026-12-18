/**
 * Elite E-Sports — Single Firebase Configuration & Initialization File
 *
 * Connected to project "elite-esports" (projectId: elite-esports-cbaf9).
 * All app pages, admin pages, hooks, and services import Firebase instances
 * exclusively from this file.
 *
 * To use a different Web App config or the "(default)" Firestore database,
 * paste your keys into MANUAL_FIREBASE_OVERRIDE below.
 */
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { getStorage } from 'firebase/storage';
import projectConfig from '../firebase-applet-config.json';

// ============================================================================
// OPTIONAL: PASTE YOUR OWN FIREBASE WEB APP KEYS HERE TO OVERRIDE CONFIG
// ============================================================================
const MANUAL_FIREBASE_OVERRIDE = {
  apiKey: '', // e.g. AIzaSy...
  authDomain: '', // e.g. elite-esports-cbaf9.firebaseapp.com
  projectId: '', // e.g. elite-esports-cbaf9
  storageBucket: '', // e.g. elite-esports-cbaf9.firebasestorage.app
  messagingSenderId: '',
  appId: '',
  firestoreDatabaseId: '', // Leave empty when overriding to use "(default)" database
};

// Paste your Firebase Cloud Messaging Web Push certificate key pair (VAPID key)
// from Firebase Console -> Project Settings -> Cloud Messaging -> Web Push certificates
export const FCM_VAPID_KEY = '';

const useManualOverride = Boolean(MANUAL_FIREBASE_OVERRIDE.apiKey.trim());

export const firebaseConfig = useManualOverride
  ? {
      apiKey: MANUAL_FIREBASE_OVERRIDE.apiKey.trim(),
      authDomain: MANUAL_FIREBASE_OVERRIDE.authDomain.trim(),
      projectId: MANUAL_FIREBASE_OVERRIDE.projectId.trim() || 'elite-esports-cbaf9',
      storageBucket: MANUAL_FIREBASE_OVERRIDE.storageBucket.trim(),
      messagingSenderId: MANUAL_FIREBASE_OVERRIDE.messagingSenderId.trim(),
      appId: MANUAL_FIREBASE_OVERRIDE.appId.trim(),
      firestoreDatabaseId: MANUAL_FIREBASE_OVERRIDE.firestoreDatabaseId.trim(),
    }
  : {
      apiKey: projectConfig.apiKey,
      authDomain: projectConfig.authDomain,
      projectId: projectConfig.projectId,
      storageBucket: projectConfig.storageBucket,
      messagingSenderId: projectConfig.messagingSenderId,
      appId: projectConfig.appId,
      firestoreDatabaseId: projectConfig.firestoreDatabaseId || '',
    };

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId || '(default)';

export const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

let storageInstance = null;
try {
  if (firebaseConfig.storageBucket) {
    storageInstance = getStorage(app);
  }
} catch (err) {
  console.log('Firebase Storage unavailable, will use Firestore fallback:', err);
  storageInstance = null;
}
export const storage = storageInstance;

/**
 * Startup Firestore connectivity check (catches offline / misconfigured project early)
 */
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      console.log('Firestore connection check:', { code, message });
      console.error('Firestore connection failed: the client is offline. Check src/firebase.js.');
    }
  }
}

testConnection();

/**
 * Request FCM push notification permission & return device token if supported.
 */
export async function requestFcmToken() {
  try {
    const supported = await isSupported();
    if (!supported || typeof Notification === 'undefined') {
      return null;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return null;
    }
    const messaging = getMessaging(app);
    let swReg = undefined;
    if ('serviceWorker' in navigator) {
      swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    }
    const tokenOptions = { serviceWorkerRegistration: swReg };
    if (FCM_VAPID_KEY) {
      tokenOptions.vapidKey = FCM_VAPID_KEY;
    }
    const token = await getToken(messaging, tokenOptions);
    return token || null;
  } catch (err) {
    console.log('FCM token setup skipped:', err);
    return null;
  }
}

/**
 * Subscribe to foreground push messages
 */
export async function subscribeForegroundMessages(callback) {
  try {
    const supported = await isSupported();
    if (!supported) return () => {};
    const messaging = getMessaging(app);
    return onMessage(messaging, callback);
  } catch {
    return () => {};
  }
}
