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
  // Always shown, visible tab or not: the subscription is userVisibleOnly and Safari revokes it after silent pushes (#156).
  await self.registration.showNotification(note.title, {
    body: typeof note.body === 'string' ? note.body : '',
    tag: typeof note.tag === 'string' ? note.tag : undefined,
    icon: '/icon-192.png',
    badge: '/badge-96.png',
    data: { url: appUrl(note.url) },
  });
}

// Resolved against our own origin, so tabs, newlines and backslashes can't smuggle in another one.
function appUrl(value) {
  if (typeof value !== 'string') return '/';
  try {
    const u = new URL(value, self.location.origin);
    if (u.origin === self.location.origin)
      return (u.pathname + u.search + u.hash).replace(/^\/{2,}/, '/');
  } catch {
    // not a URL: the app's start page
  }
  return '/';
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
