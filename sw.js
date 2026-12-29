// 인터넷이 없을 때도 앱이 열리게 앱 파일만 저장해 둠.
// 아래 목록에 있는 파일만 다루고, 노래나 플리는 여기를 지나가지 않음.
const NAME = 'pli-lp-2';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'jacket.js', 'turntable.js', 'av-regular.woff', 'av-bold.woff', 'img/deck-a.webp', 'img/deck-b.webp', 'img/deck-c.webp', 'img/arm.png', 'img/arm-shape.png', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
const OURS = new Set(FILES.map(f => new URL(f, self.location).href));
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pli-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); u.search = u.hash = '';
  if (e.request.method !== 'GET' || !OURS.has(u.href)) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME), old = await c.match(u.href);
    const net = fetch(u.href, { cache: 'no-cache', credentials: 'omit' }).then(r => { if (r.ok) c.put(u.href, r.clone()); return r.ok || !old ? r : old; });
    if (!old) return net;
    // 지하철처럼 인터넷이 느리면 2.5초만 기다리고 저장해 둔 걸로 엶
    return Promise.race([net.catch(() => old), new Promise(ok => setTimeout(ok, 2500, old))]);
  })());
});
