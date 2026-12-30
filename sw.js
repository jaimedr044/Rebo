'use strict';
// Lets Rebo open without internet. Books and notes are not here: they stay in the page's own storage.
const SHELL = 'rebo-shell-v1';
const COVERS = 'rebo-covers-v1';
const FONTS = 'rebo-fonts-v1';
const MAX_COVERS = 600;
const FILES = ['./', 'styles.css', 'app.js', 'books.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'];
const HOME = new URL('./', self.location).href;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (/^(rebo|dogear)-/.test(k) && ![SHELL, COVERS, FONTS].includes(k)) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate' && url.origin === self.location.origin) {
    if (url.href.split(/[?#]/)[0].replace(/index\.html$/, '') === HOME) e.respondWith(fresh(e, HOME));
  } else if (url.origin === self.location.origin) e.respondWith(fresh(e, request.url));
  else if (url.hostname === 'covers.openlibrary.org') e.respondWith(keep(e, COVERS));
  else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') e.respondWith(keep(e, FONTS));
});

// App files: the newest version when online, the saved copy when offline or after 3 slow seconds.
async function fresh(e, key) {
  const cache = await caches.open(SHELL);
  const network = fetch(key, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok && !res.redirected) await cache.put(key, res.clone()).catch(() => {});
    return res;
  });
  e.waitUntil(network.catch(() => {}));
  const saved = await cache.match(key);
  if (!saved) return network;
  const slow = new Promise((done) => setTimeout(done, 3000, saved));
  return Promise.race([network.then((res) => (res.ok ? res : saved), () => saved), slow]);
}

// Covers and fonts never change, so the saved copy is always good.
async function keep(e, name) {
  const cache = await caches.open(name);
  const key = e.request.url;
  const saved = await cache.match(key);
  if (saved) return saved;
  let res;
  try {
    res = await fetch(key, { mode: 'cors', credentials: 'omit' });
  } catch {
    return fetch(e.request);
  }
  if (res.ok) {
    const copy = res.clone();
    e.waitUntil((async () => {
      await cache.put(key, copy);
      if (name !== COVERS) return;
      const all = await cache.keys();
      await Promise.all(all.slice(0, Math.max(0, all.length - MAX_COVERS)).map((k) => cache.delete(k)));
    })().catch(() => {}));
  }
  return res;
}
