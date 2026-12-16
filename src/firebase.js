/**
 * Elite E-Sports — Single Firebase Configuration & Initialization File
 *
 * By default this loads from ../firebase-applet-config.json (provisioned for elite-esports-cbaf9).
 * To override with your own Firebase Web App credentials, replace the empty strings
 * in MANUAL_FIREBASE_OVERRIDE below with your keys from Firebase Console -> Project Settings.
 */
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { getStorage } from 'firebase/storage';
import appletConfig from '../firebase-applet-config.json';

// ============================================================================
// PASTE YOUR OWN FIREBASE KEYS HERE IF OVERRIDING DEFAULT PROVISIONED CONFIG
// ============================================================================
const MANUAL_FIREBASE_OVERRIDE = {
  apiKey: '', // Paste your apiKey here
  authDomain: '', // Paste your authDomain here (e.g. elite-esports-cbaf9.firebaseapp.com)
  projectId: '', // Paste your projectId here (e.g. elite-esports-cbaf9)
  storageBucket: '', // Paste your storageBucket here (e.g. elite-esports-cbaf9.firebasestorage.app)
  messagingSenderId: '', // Paste your messagingSenderId here
  appId: '', // Paste your appId here
  firestoreDatabaseId: '', // Optional named Firestore database ID (leave empty for provisioned default)
};

// Paste your Firebase Cloud Messaging Web Push certificate key pair (VAPID key)
// from Firebase Console -> Project Settings -> Cloud Messaging -> Web Push certificates
export const FCM_VAPID_KEY = '';

export const firebaseConfig = {
  apiKey: MANUAL_FIREBASE_OVERRIDE.apiKey || appletConfig.apiKey,
  authDomain: MANUAL_FIREBASE_OVERRIDE.authDomain || appletConfig.authDomain,
  projectId: MANUAL_FIREBASE_OVERRIDE.projectId || appletConfig.projectId,
  storageBucket: MANUAL_FIREBASE_OVERRIDE.storageBucket || appletConfig.storageBucket,
  messagingSenderId: MANUAL_FIREBASE_OVERRIDE.messagingSenderId || appletConfig.messagingSenderId,
  appId: MANUAL_FIREBASE_OVERRIDE.appId || appletConfig.appId,
  firestoreDatabaseId:
    MANUAL_FIREBASE_OVERRIDE.firestoreDatabaseId || appletConfig.firestoreDatabaseId,
};

export const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Always pass firestoreDatabaseId when provisioned for named Enterprise databases
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const storage = getStorage(app);

/**
 * Startup Firestore connectivity check (catches offline / misconfigured project early)
 */
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection failed: the client is offline. Check firebase.js config.');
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
    console.warn('FCM token setup skipped:', err);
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
