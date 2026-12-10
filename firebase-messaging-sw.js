importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: "AIzaSyCQQdEQPqHebt9QCDzWIvZdRUk0g-2dCLs",
    authDomain: "kerala-timetable-db.firebaseapp.com",
    databaseURL: "https://kerala-timetable-db-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "kerala-timetable-db",
    storageBucket: "kerala-timetable-db.firebasestorage.app",
    messagingSenderId: "527439836518",
    appId: "1:527439836518:web:af7725a5bf07d6a4f584a7"
});

const messaging = firebase.messaging();

// Runs when the browser/tab is closed or in the background
messaging.onBackgroundMessage((payload) => {
    // Standard FCM `notification` payloads are auto-displayed by the browser;
    // only call showNotification manually for `data`-only pushes.
    if (payload.notification) return;

    const title = payload.data?.title || 'Kerala Timetable Update';
    const options = {
        body: payload.data?.body || 'Tap to check the latest KTU update.',
        icon: '/favicon.png',
        badge: '/favicon.png',
        data: {
            url: payload.data?.url || 'https://keralatimetable.in/timetable.html'
        }
    };

    self.registration.showNotification(title, options);
});

// Opens the target page when a student taps the mobile notification
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const targetUrl =
        event.notification.data?.url ||
        event.notification.data?.FCM_MSG?.fcmOptions?.link ||
        event.notification.data?.FCM_MSG?.notification?.click_action ||
        'https://keralatimetable.in/timetable.html';

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
                if (client.url === targetUrl && 'focus' in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow(targetUrl);
            }
        })
    );
});
