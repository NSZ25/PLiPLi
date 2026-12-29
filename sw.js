// 인터넷이 없을 때도 앱이 열리게 앱 파일만 저장해 둠.
// 아래 목록에 있는 파일만 다루고, 노래나 플리는 여기를 지나가지 않음.
const NAME = 'pli-lp-14';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'jacket.js', 'letter.js', 'liner.js', 'look.js', 'motion.js', 'turntable.js', 'av-regular.woff', 'av-bold.woff', 'img/board.webp', 'img/paper-black.webp', 'img/paper-white.webp', 'img/desk-a.webp', 'img/desk-b.webp', 'img/desk-c.webp', 'img/eve-bow.webp', 'img/eve-cloth-a.webp', 'img/eve-cloth-b.webp', 'img/eve-cloth-c.webp', 'img/eve-cloth-d.webp', 'img/eve-drawer-day.webp', 'img/eve-drawer-night.webp', 'img/eve-flap.webp', 'img/eve-frame.webp', 'img/eve-in.webp', 'img/eve-paper.webp', 'img/eve-pocket.webp', 'img/eve-seal.webp', 'img/eve-under-bare.webp', 'img/eve-under-lace.webp', 'img/eve-up-bare.webp', 'img/eve-up-lace.webp', 'fonts/en-fell.woff2', 'fonts/ko-memo.woff2', 'img/arm.png', 'img/arm-shape.png', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
// 고른 글꼴만 처음 쓸 때 받아 둠
const LAZY = ['fonts/ko-gowunbatang.woff2', 'fonts/ko-songmyung.woff2', 'fonts/en-garamond.woff2', 'fonts/ko-gowundodum.woff2', 'fonts/ko-diphylleia.woff2', 'fonts/ko-coding.woff2', 'fonts/en-quicksand.woff2', 'fonts/en-cormorant.woff2', 'fonts/en-elite.woff2', 'fonts/en-amor.woff2', 'fonts/en-vultum.woff2', 'fonts/en-vultum-bold.woff2', 'fonts/ko-memo-more.woff2'];
const OURS = new Set([...FILES, ...LAZY].map(f => new URL(f, self.location).href));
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
