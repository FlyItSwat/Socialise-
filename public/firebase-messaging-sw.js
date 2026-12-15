importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyDtsbMhBR9XGgtl_ogwEE8dh4CGB37Ucgs",
  authDomain: "vertical-ceiling-6hh41.firebaseapp.com",
  projectId: "vertical-ceiling-6hh41",
  storageBucket: "vertical-ceiling-6hh41.firebasestorage.app",
  messagingSenderId: "645471665135",
  appId: "1:645471665135:web:4c48e12aa2165e2ed3d41a"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notificationTitle = payload.notification?.title || 'SOCIALISE';
  const notificationOptions = {
    body: payload.notification?.body || 'New campus activity or message.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    data: payload.data
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
