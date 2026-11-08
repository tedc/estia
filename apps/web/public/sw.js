// The service worker of the registro (NOT-3): it only shows push notifications. It keeps no
// cache and reads no data: the message says the kind of news at most, the rest is behind the
// login. Registered by the page «Notifiche» when a person turns push on for this browser.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = {};
  }
  const title = typeof message.title === 'string' ? message.title : 'Registro';
  const body =
    typeof message.body === 'string' ? message.body : 'C’è una novità per te sul registro';
  let url = '/';
  try {
    const target = new URL(message.url, self.location.origin);
    if (target.origin === self.location.origin) url = target.pathname;
  } catch {
    url = '/';
  }
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      lang: 'it',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      // Only a path of this site is opened, whatever the message says.
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const client of windows)
        if (client.url.startsWith(self.location.origin) && 'focus' in client) return client.focus();
      return self.clients.openWindow(url);
    }),
  );
});
