// Loaded by the generated service worker (importScripts). Plain JS: it is not bundled.
// The payload is made by src/server/notification.ts: { kind, title, body, tag, url }.
self.addEventListener('push', (event) => {
  event.waitUntil(showReminder(event));
});

async function showReminder(event) {
  let note;
  try {
    note = event.data ? event.data.json() : null;
  } catch {
    note = null;
  }
  if (!note || typeof note.title !== 'string') return;
  // The app is in front of the person: no reminder is shown on this device (P2-ReminderNotification 04).
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (open.some((c) => c.visibilityState === 'visible')) return;
  await self.registration.showNotification(note.title, {
    body: typeof note.body === 'string' ? note.body : '',
    tag: typeof note.tag === 'string' ? note.tag : undefined,
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    data: { url: typeof note.url === 'string' && note.url.startsWith('/') ? note.url : '/' },
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(openApp(url));
});

async function openApp(url) {
  const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const mine = open.find((c) => new URL(c.url).origin === self.location.origin);
  if (mine) {
    mine.postMessage({ type: 'gh-open', url });
    if ('focus' in mine) await mine.focus();
    return;
  }
  await self.clients.openWindow(url);
}
