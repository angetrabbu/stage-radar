/* Stage Radar — service worker: uso offline e notifiche push. */
const CACHE = 'stage-radar-v2';
// Solo il guscio con nomi fissi: i file dell'app hanno nomi con hash e vengono messi in cache al primo uso.
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/badge-96.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Rete prima di tutto (dati e app sempre aggiornati), cache solo se offline.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const key = url.origin + url.pathname;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(() => caches.match(key).then((hit) => hit || caches.match(req, { ignoreSearch: true }))),
  );
});

// Ogni push mostra sempre una notifica (iOS revoca le sottoscrizioni "silenziose").
// Se il messaggio porta "count", il numero compare anche sull'icona dell'app.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  const tasks = [
    self.registration.showNotification(d.title || '🎯 Stage Radar', {
      body: d.body || 'Nuovo aggiornamento disponibile.',
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: d.tag || 'stage-radar',
      renotify: true,
      data: { url: self.registration.scope },
    }),
  ];
  const nav = self.navigator;
  if (typeof d.count === 'number' && nav && nav.setAppBadge) {
    tasks.push((d.count > 0 ? nav.setAppBadge(d.count) : nav.clearAppBadge()).catch(() => {}));
  }
  event.waitUntil(Promise.all(tasks));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(target) && 'focus' in c) return c.focus();
      }
      return self.clients.openWindow(target);
    }),
  );
});
