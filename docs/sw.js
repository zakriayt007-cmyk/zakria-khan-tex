// Internet ke baghair bhi app khule. Pehle net se (hamesha naya version), warna cache se.
const CACHE = 'khantex-v5';
const FILES = ['./', 'index.html', 'css/style.css', 'js/storage.js', 'js/logic.js', 'js/daybook.js', 'js/online.js', 'js/orders.js', 'js/app.js', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return; // GitHub / orders ka data cache na ho
  // 'no-cache': browser ki purani copy par bharosa nahi, server se poochh kar naya laata hai
  // (page kholne wali request mein option nahi dete, kuch browsers us par error dete hain)
  const opts = e.request.mode === 'navigate' ? undefined : { cache: 'no-cache' };
  e.respondWith(fetch(e.request, opts).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
