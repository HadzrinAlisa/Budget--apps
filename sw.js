/* Hanya untuk hosting sendiri. Rangkaian dahulu, cache bila luar talian. */
const C = 'hadzrin-budget-v8', F = ['./', 'css/app.css', 'js/engine.js', 'js/store.js', 'js/export.js', 'js/views.js', 'js/app.js', 'js/vendor/jspdf.umd.min.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
/* Versi hingga v4 tidak tahu memuat semula sendiri, jadi buka semula sekali. Versi seterusnya diurus oleh app.js. */
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => { const old = k.some(x => /^hadzrin-budget-v[1-4]$/.test(x)); return Promise.all(k.filter(x => x !== C && x.startsWith('hadzrin-budget-')).map(x => caches.delete(x))).then(() => self.clients.claim()).then(() => { if (old) self.clients.matchAll({ type: 'window' }).then(L => L.forEach(w => { const u = new URL(w.url); u.search = '?v=5'; w.navigate(u.href).catch(() => {}); /* alamat berbeza, kerana # sahaja tidak memuat semula */ })); }); })));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});
