// public/sw.js — Marriage Garden Pro ka service worker (Phase 6 PWA).
// Rule: pages NETWORK-FIRST (booking ka data hamesha taaza), offline ho to pichhla
// cached page ya ek chhota offline message. Static files (_next/static, icons) CACHE-FIRST.
// Login/data kabhi stale na dikhaye isliye koi page forcefully cache nahi karte.
// Naye cache naam (v1 -> utsavghar): purane MGP cache activate par delete ho jaate hain, taaki
// purane cached MG icons sabke phone se hat jaayein.
const STATIC_CACHE = 'utsavghar-static-v1';
const PAGE_CACHE = 'utsavghar-pages-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(['/icons/ug-icon-192.png'])));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => ![STATIC_CACHE, PAGE_CACHE].includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Private financial downloads must never enter the offline page cache.
  if (/^\/g\/[^/]+\/bookings\/[^/]+\/pdf\/?$/.test(url.pathname)) return;

  // _next/static: hashed immutable files, cache-first theek hai
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
        return res;
      }))
    );
    return;
  }

  // Icons: stale-while-revalidate — cached dikhao, par background mein taaza fetch karke
  // cache badal do. Agli launch par naya icon. (Purana MG icon isi cache-first se phansa tha.)
  if (url.pathname.startsWith('/icons/')) {
    event.respondWith((async () => {
      const cache = await caches.open(STATIC_CACHE);
      const hit = await cache.match(req);
      const fresh = fetch(req).then((res) => { cache.put(req, res.clone()); return res; }).catch(() => null);
      return hit || (await fresh) || fetch(req);
    })());
    return;
  }

  // Pages: pehle network; offline ho to pichhla cached page, warna offline message
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const copy = res.clone();
        caches.open(PAGE_CACHE).then((c) => c.put(req, copy));
        return res;
      } catch (e) {
        const hit = await caches.match(req);
        if (hit) return hit;
        return new Response(
          '<!doctype html><html lang="hi"><body style="font-family:sans-serif;padding:2rem;text-align:center">' +
          '<h1>Internet nahi hai</h1><p>Connection aate hi page khul jayega. Peeche jaakar dobara koshish karein.</p></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    })());
  }
});
