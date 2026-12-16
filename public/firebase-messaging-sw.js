/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.0.0/firebase-messaging-compat.js');

// Replace with your Firebase Web Config if using background FCM push outside default hosting
firebase.initializeApp({
  apiKey: 'AIzaSyDY7Y-CgpwLbb2Gouh83jIVrqLQ5yILLLg',
  authDomain: 'elite-esports-cbaf9.firebaseapp.com',
  projectId: 'elite-esports-cbaf9',
  storageBucket: 'elite-esports-cbaf9.firebasestorage.app',
  messagingSenderId: '68014138855',
  appId: '1:68014138855:web:e479da1299699ddb82c942',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || 'Elite E-Sports';
  const options = {
    body: payload.notification?.body || 'New tournament update!',
    icon: '/favicon.ico',
  };
  self.registration.showNotification(title, options);
});
