'use strict';
/* 플리: 산 노래 파일(FLAC, ALAC, MP3)을 이 기기 안에만 넣어 두고 듣는 앱.
   노래와 플리는 전부 이 기기의 IndexedDB에 저장되고, 어디로도 보내지 않음. */

const $ = s => document.querySelector(s);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter(k => k !== null && k !== undefined));
  return n;
};
const icon = (id, cls = '') => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('class', 'ic ' + cls); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  u.setAttribute('href', '#i-' + id); s.append(u); return s;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const longTime = s => { const m = Math.round(s / 60); return m >= 60 ? Math.floor(m / 60) + '시간 ' + (m % 60 ? m % 60 + '분' : '') : Math.max(1, m) + '분'; };
const sizeText = b => b > 1e9 ? (b / 1e9).toFixed(1) + 'GB' : Math.max(1, Math.round(b / 1e6)) + 'MB';

/* ───────── 저장소 ───────── */
const DB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((ok, no) => {
    const r = indexedDB.open('pli', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('tracks', { keyPath: 'id' });
      d.createObjectStore('audio');
      d.createObjectStore('covers');
      d.createObjectStore('lists', { keyPath: 'id' });
      d.createObjectStore('kv');
    };
    r.onsuccess = () => { r.result.onclose = () => { p = null; }; ok(r.result); };
    r.onerror = () => { p = null; no(r.error); };
  }));
  const run = async (stores, mode, fn) => {
    const d = await open();
    return new Promise((ok, no) => {
      const t = d.transaction(stores, mode);
      let req;
      t.oncomplete = () => ok(req ? req.result : undefined);
      t.onabort = t.onerror = () => no(t.error || new Error('저장 실패'));
      req = fn(t);
    });
  };
  return {
    all: s => run([s], 'readonly', t => t.objectStore(s).getAll()),
    get: (s, k) => run([s], 'readonly', t => t.objectStore(s).get(k)),
    put: (s, v, k) => run([s], 'readwrite', t => { t.objectStore(s).put(v, k); }),
    del: (s, k) => run([s], 'readwrite', t => { t.objectStore(s).delete(k); }),
    keys: s => run([s], 'readonly', t => t.objectStore(s).getAllKeys()),
    addTrack: (tr, buf, cover) => run(['tracks', 'audio', 'covers'], 'readwrite', t => {
      t.objectStore('tracks').put(tr); t.objectStore('audio').put(buf, tr.id);
      if (cover) t.objectStore('covers').put(cover, tr.id);
    }),
    delTrack: id => run(['tracks', 'audio', 'covers'], 'readwrite', t => {
      for (const s of ['tracks', 'audio', 'covers']) t.objectStore(s).delete(id);
    }),
  };
})();

/* ───────── 노래 파일에서 제목, 가수, 표지 읽기 ───────── */
const Tags = (() => {
  const str = (b, a, n) => String.fromCharCode(...b.subarray(a, a + n));
  const utf8 = b => new TextDecoder('utf-8').decode(b);
  const guess = b => { // 옛날 한국 MP3는 글자 표시가 달라서 순서대로 맞춰 봄
    if (!b.some(x => x > 127)) return utf8(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { /* 다음 */ }
    try { return new TextDecoder('euc-kr', { fatal: true }).decode(b); } catch { /* 다음 */ }
    return new TextDecoder('windows-1252').decode(b);
  };
  const clean = s => (s || '').replace(/\0+$/g, '').split('\0')[0].trim();
  const u32 = (v, o) => v.getUint32(o);

  function flac(b, v, at) {
    const out = { fmt: 'FLAC', mime: 'audio/flac' };
    let p = at + 4, last = false;
    while (!last && p + 4 <= b.length) {
      const h = b[p]; last = !!(h & 128);
      const type = h & 127, len = (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3], d = p + 4;
      if (d + len > b.length) break;
      if (type === 0) {
        out.rate = (b[d + 10] << 12) | (b[d + 11] << 4) | (b[d + 12] >> 4);
        out.bits = (((b[d + 12] & 1) << 4) | (b[d + 13] >> 4)) + 1;
        const total = (b[d + 13] & 15) * 4294967296 + u32(v, d + 14);
        if (out.rate && total) out.dur = total / out.rate;
      } else if (type === 4) {
        let q = d + 4 + v.getUint32(d, true); let n = v.getUint32(q, true); q += 4;
        while (n-- > 0 && q < d + len) {
          const l = v.getUint32(q, true), s = utf8(b.subarray(q + 4, q + 4 + l)); q += 4 + l;
          const i = s.indexOf('='), k = s.slice(0, i).toUpperCase(), val = s.slice(i + 1).trim();
          if (k === 'TITLE') out.title ||= val;
          if (k === 'ARTIST') out.artist = out.artist ? out.artist + ', ' + val : val;
          if (k === 'ALBUM') out.album ||= val;
        }
      } else if (type === 6 && !(out.pic && u32(v, d) !== 3)) {
        let q = d + 4; const ml = u32(v, q); const mime = str(b, q + 4, ml); q += 4 + ml;
        q += 4 + u32(v, q) + 16; const pl = u32(v, q);
        out.pic = { mime, data: b.slice(q + 4, q + 4 + pl) };
      }
      p = d + len;
    }
    return out;
  }

  const sync = (b, o) => (b[o] & 127) << 21 | (b[o + 1] & 127) << 14 | (b[o + 2] & 127) << 7 | (b[o + 3] & 127);
  function id3(src) {
    const out = { fmt: 'MP3', mime: 'audio/mpeg' };
    if (str(src, 0, 3) !== 'ID3') return { out, end: 0 };
    const ver = src[3], flags = src[5], size = sync(src, 6), end = 10 + size;
    let b = src.subarray(10, Math.min(end, src.length));
    if ((flags & 128) && ver < 4) { const a = []; for (let i = 0; i < b.length; i++) { a.push(b[i]); if (b[i] === 255 && b[i + 1] === 0) i++; } b = Uint8Array.from(a); }
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const text = d => {
      const e = d[0], t = d.subarray(1);
      if (e === 1) { const le = t[0] === 255; return new TextDecoder(le || t[0] !== 254 ? 'utf-16le' : 'utf-16be').decode(t); }
      if (e === 2) return new TextDecoder('utf-16be').decode(t);
      return e === 3 ? utf8(t) : guess(t);
    };
    let p = 0;
    if ((flags & 64) && b.length > 4) p = ver === 4 ? sync(b, 0) : u32(v, 0) + 4;
    const idl = ver === 2 ? 3 : 4, hl = ver === 2 ? 6 : 10;
    while (p + hl < b.length && b[p]) {
      const id = str(b, p, idl);
      const n = ver === 2 ? (b[p + 3] << 16 | b[p + 4] << 8 | b[p + 5]) : ver === 4 ? sync(b, p + 4) : u32(v, p + 4);
      if (n <= 0 || p + hl + n > b.length) break;
      const d = b.subarray(p + hl, p + hl + n);
      if (id === 'TIT2' || id === 'TT2') out.title = clean(text(d));
      else if (id === 'TPE1' || id === 'TP1') out.artist = clean(text(d));
      else if (id === 'TALB' || id === 'TAL') out.album = clean(text(d));
      else if (id === 'TLEN') { const ms = +clean(text(d)); if (ms) out.dur = ms / 1000; }
      else if (id === 'APIC' || id === 'PIC') {
        let q = 1, mime = 'image/jpeg';
        if (id === 'PIC') { mime = str(d, 1, 3) === 'PNG' ? 'image/png' : mime; q = 4; }
        else { while (d[q]) q++; mime = str(d, 1, q - 1) || mime; q++; }
        q++; // 그림 종류
        if (d[0] === 1 || d[0] === 2) { while (q + 1 < d.length && (d[q] || d[q + 1])) q += 2; q += 2; } else { while (d[q]) q++; q++; }
        if (!out.pic) out.pic = { mime, data: d.slice(q) };
      }
      p += hl + n;
    }
    return { out, end };
  }

  function mp4(b, v) {
    const out = { fmt: 'AAC', mime: 'audio/mp4' };
    const walk = (a, z, path) => {
      let p = a;
      while (p + 8 <= z) {
        let n = u32(v, p), h = 8; const t = str(b, p + 4, 4);
        if (n === 1) { n = u32(v, p + 8) * 4294967296 + u32(v, p + 12); h = 16; }
        if (n === 0) n = z - p;
        if (n < h || p + n > z) break;
        const s = p + h, e = p + n;
        if (['moov', 'trak', 'mdia', 'minf', 'stbl', 'udta', 'ilst'].includes(t)) walk(s, e, path + '/' + t);
        else if (t === 'meta') walk(str(b, s + 4, 4) === 'hdlr' ? s : s + 4, e, path + '/meta');
        else if (t === 'mvhd') { const o = b[s] === 1 ? 20 : 12, ts = u32(v, s + o); const du = b[s] === 1 ? u32(v, s + 24) * 4294967296 + u32(v, s + 28) : u32(v, s + 16); if (ts && du) out.dur = du / ts; }
        else if (t === 'stsd') {
          const c = str(b, s + 12, 4);
          if (c === 'alac') { const k = s + 8 + 36 + 12; out.fmt = 'ALAC'; out.bits = b[k + 5]; out.rate = u32(v, k + 20); }
        } else if (path.endsWith('/ilst')) {
          const dl = u32(v, s), ty = u32(v, s + 8), d = b.subarray(s + 16, s + dl);
          if (t === '\u00a9nam') out.title = clean(utf8(d));
          else if (t === '\u00a9ART') out.artist = clean(utf8(d));
          else if (t === '\u00a9alb') out.album = clean(utf8(d));
          else if (t === 'covr') out.pic = { mime: ty === 14 ? 'image/png' : 'image/jpeg', data: d.slice() };
        }
        p = e;
      }
    };
    walk(0, b.length, '');
    return out;
  }

  function wav(b, v) {
    const out = { fmt: 'WAV', mime: 'audio/wav' };
    let p = 12, br = 0;
    while (p + 8 <= b.length) {
      const t = str(b, p, 4), n = v.getUint32(p + 4, true);
      if (t === 'fmt ') { out.rate = v.getUint32(p + 12, true); br = v.getUint32(p + 16, true); out.bits = v.getUint16(p + 22, true); }
      if (t === 'data') { if (br) out.dur = Math.min(n, b.length - p - 8) / br; break; }
      p += 8 + n + (n & 1);
    }
    return out;
  }

  const fromName = name => {
    let s = name.normalize('NFC').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').trim();
    s = s.replace(/^\d{1,3}\s*[-.)]\s*/, '').trim() || s;
    const m = s.split(/\s+-\s+/);
    return m.length >= 2 ? { artist: m[0], title: m.slice(1).join(' - ') } : { title: s };
  };

  return {
    read(buf, name) {
      const b = new Uint8Array(buf), v = new DataView(buf);
      let out = null;
      try {
        if (str(b, 0, 4) === 'fLaC') out = flac(b, v, 0);
        else if (str(b, 0, 4) === 'RIFF' && str(b, 8, 4) === 'WAVE') out = wav(b, v);
        else if (str(b, 4, 4) === 'ftyp') out = mp4(b, v);
        else if (str(b, 0, 4) === 'OggS') out = { fmt: 'OGG', mime: 'audio/ogg' };
        else {
          const r = id3(b);
          if (r.end && str(b, r.end, 4) === 'fLaC') out = { ...r.out, ...flac(b, v, r.end) };
          else if (r.end || (b[0] === 255 && (b[1] & 224) === 224)) {
            out = r.out;
            if (!r.end && (b[1] & 6) === 0) { out.fmt = 'AAC'; out.mime = 'audio/aac'; }
          }
        }
      } catch (e) { console.warn('노래 정보를 다 못 읽음', name, e); }
      if (!out) return null;
      const f = fromName(name);
      out.title ||= f.title; out.artist ||= f.artist || '';
      return out;
    },
  };
})();

/* 표지는 작게 줄여서 저장 */
async function shrinkCover(pic) {
  if (!pic || !pic.data.length) return null;
  const url = URL.createObjectURL(new Blob([pic.data], { type: pic.mime }));
  try {
    const im = new Image(); im.src = url; await im.decode();
    const k = Math.min(1, 640 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = el('canvas', { width: Math.round(im.naturalWidth * k), height: Math.round(im.naturalHeight * k) });
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return { src: c.toDataURL('image/jpeg', .86) };
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

/* 표지가 없으면 70년대 재킷처럼 무늬를 그려 줌. 같은 앨범이면 같은 무늬 */
const INKS = [['#e9dcc0', '#c8452b', '#e39a2d', '#2f5d62'], ['#20393f', '#e8c37a', '#d9693b', '#efe3cc'], ['#d99b2b', '#7a2f1d', '#f0dfb8', '#c2542c'], ['#efe2cd', '#3d4a3a', '#a9a05a', '#c96f3a'],
  ['#7a2e26', '#efc9a0', '#e07b45', '#f3e4cb'], ['#f0dfc4', '#23304a', '#c9503a', '#7fa3a1'], ['#4a5a3c', '#ecdcb6', '#d98e32', '#22261c'], ['#e4c9b4', '#8c3b3b', '#2d4346', '#d88a4a']];
const seedOf = x => { let h = 2166136261; for (const c of x) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return (h ^ (h >>> 13)) >>> 0; };
function pattern(seed) {
  const N = 640, c = el('canvas', { width: N, height: N }), x = c.getContext('2d'), [bg, a, b, d] = INKS[seed % INKS.length], k = (seed >>> 5) % 5;
  x.fillStyle = bg; x.fillRect(0, 0, N, N); const arc = (X, Y, R, w, col, s = 0, e = 7) => { x.beginPath(); x.arc(X, Y, R, s, e); x.lineWidth = w; x.strokeStyle = col; x.stroke(); }, cols = [a, b, d];
  if (k === 0) for (let i = 0; i < 9; i++) arc(N * .5, N, N * .98 - i * 66, 44, cols[i % 3]);
  else if (k === 1) { for (let i = 0; i < 3; i++) { x.beginPath(); x.lineWidth = 58; x.strokeStyle = cols[i]; const o = 190 + i * 72; x.moveTo(-40, o); x.lineTo(250 - i * 20, o); x.arc(250 - i * 20, o + 300 - i * 72 + 0, 300 - i * 72, -Math.PI / 2, 0); x.lineTo(550 - i * 92, N + 40); x.stroke(); } }
  else if (k === 2) { x.beginPath(); x.arc(N / 2, N * .46, 205, 0, 7); x.fillStyle = a; x.fill(); x.fillStyle = bg; for (let i = 0; i < 8; i++) x.fillRect(0, N * .44 + i * 32, N, 4 + i * 3.4); x.fillStyle = b; x.fillRect(0, N * .84, N, 16); x.fillStyle = d; x.fillRect(0, N * .84 + 34, N, 16); }
  else if (k === 3) { const q = N / 2; for (let i = 0; i < 4; i++) { const X = (i % 2) * q, Y = (i >> 1) * q, cx = i % 2 ? X : X + q, cy = i > 1 ? Y : Y + q; x.save(); x.beginPath(); x.rect(X, Y, q, q); x.clip(); for (let j = 0; j < 4; j++) arc(cx, cy, 285 - j * 72, 46, [a, b, d, a][(j + i) % 4]); x.restore(); } }
  else for (let i = 0; i < 6; i++) { x.fillStyle = [a, bg, b, bg, d, bg][i]; x.beginPath(); x.arc(N * .5 + i * 14, N * .5 - i * 14, 300 - i * 48, 0, 7); x.fill(); }
  return c;
}
const patUrl = new Map();
const patternOf = t => { const s = seedOf(t.album || t.artist || t.title); if (!patUrl.has(s)) { const c = pattern(s); patUrl.set(s, { c, src: c.toDataURL('image/jpeg', .86) }); } return patUrl.get(s); };
const artOf = t => covers.get(t.id)?.src || patternOf(t).src;

/* ───────── 상태 ───────── */
const S = { tracks: new Map(), lists: [], view: 'all', from: 'all', cur: null, shuffle: false, repeat: 'all', mix: [], ordering: false, look: 0, light: 'auto', theme: 'base', rays: 'glass', dusk: 'lamp', font: 'base', rate: 1, flipped: 0 };
const covers = new Map();
const au = new Audio();
au.preload = 'auto';
au.setAttribute('playsinline', '');
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* 없는 기기 */ }

/* 빠르기. LP처럼 느리게 돌리면 음도 같이 낮아짐. 음을 억지로 되돌리는 계산을 안 거치니까 소리가 상하지 않음 */
const SPAN = .3;
function setRate(r) {
  S.rate = r; for (const k of ['preservesPitch', 'webkitPreservesPitch', 'mozPreservesPitch']) if (k in au) au[k] = false;
  au.defaultPlaybackRate = r; if (au.playbackRate !== r) au.playbackRate = r; Deck.pitch((r - 1) / SPAN, r);
}
const rateText = r => r.toFixed(2).replace(/0$/, '') + '배';
const allIds = () => [...S.tracks.values()].sort((a, b) => b.added - a.added || a.seq - b.seq).map(t => t.id);
const idsOf = l => l === 'all' ? allIds() : (S.lists.find(x => x.id === l)?.ids || []).filter(i => S.tracks.has(i));
const nameOf = l => l === 'all' ? '모든 노래' : S.lists.find(x => x.id === l)?.name || '플리';
const saveState = () => DB.put('kv', { view: S.view, from: S.from, cur: S.cur, t: au.currentTime || 0, shuffle: S.shuffle, repeat: S.repeat, look: S.look, light: S.light, theme: S.theme, rays: S.rays, dusk: S.dusk, font: S.font, rate: S.rate, flipped: S.flipped }, 'state').catch(() => {});
const saveList = l => DB.put('lists', { ...l }).catch(() => toast('플리를 저장하지 못했어. 저장 공간을 확인해 줘.'));

let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3600); }

/* ───────── 재생 ───────── */
const urls = new Map(); // 지금 곡과 다음 곡만 메모리에 올려 둠
let want = null, badRun = 0;

async function urlFor(id) {
  if (urls.has(id)) return urls.get(id);
  const buf = await DB.get('audio', id);
  if (!buf) throw new Error('파일 없음');
  if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([buf], { type: S.tracks.get(id)?.mime || 'audio/mpeg' })));
  return urls.get(id);
}
function trimUrls(keep) { for (const [k, u] of urls) if (!keep.includes(k)) { URL.revokeObjectURL(u); urls.delete(k); } }

function queue() {
  const ids = idsOf(S.from);
  if (!S.shuffle) return ids;
  const has = new Set(ids);
  S.mix = S.mix.filter(i => has.has(i));
  const inMix = new Set(S.mix);
  for (const i of ids) if (!inMix.has(i)) S.mix.splice(Math.floor(Math.random() * (S.mix.length + 1)), 0, i);
  return S.mix;
}
function remix(first) {
  const a = idsOf(S.from).filter(i => i !== first);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  S.mix = first && S.tracks.has(first) ? [first, ...a] : a;
}
function neighbor(step) {
  const q = queue(); if (!q.length) return null;
  const i = q.indexOf(S.cur);
  if (i < 0) return q[0];
  return q[(i + step + q.length) % q.length];
}
const isLast = () => { const q = queue(); return q.indexOf(S.cur) === q.length - 1; };

function setSource(id, url, at) {
  S.cur = id;
  au.src = url;
  if (at) au.addEventListener('loadedmetadata', () => { if (S.cur === id) au.currentTime = Math.min(at, (au.duration || at) - 1); }, { once: true });
  drawStage(); markNow(); mediaInfo();
}
function go() {
  const p = au.play();
  if (p) p.catch(e => { if (e.name === 'NotAllowedError') toast('재생 버튼을 한 번 더 눌러 줘.'); });
}
function playTrack(id, at = 0, auto = true) {
  if (!id || !S.tracks.has(id)) return;
  want = id;
  const ready = url => { if (want !== id) return; setSource(id, url, at); if (auto) go(); saveState(); warmNext(); };
  if (urls.has(id)) ready(urls.get(id)); // 화면이 꺼져 있어도 바로 이어지게
  else urlFor(id).then(ready).catch(() => toast('이 노래 파일을 못 찾았어. 지우고 다시 넣어 줘.'));
}
function warmNext() {
  const n = neighbor(1);
  trimUrls([S.cur, n]);
  if (n && n !== S.cur) urlFor(n).then(() => trimUrls([S.cur, neighbor(1)])).catch(() => {});
}
function step(d, auto) {
  heading = d < 0 ? -1 : 1;
  if (!S.cur) { const q = queue(); return playTrack(q[0]); }
  if (d < 0 && au.currentTime > 4) { au.currentTime = 0; return; }
  if (d > 0 && isLast()) {
    if (auto && S.repeat === 'off') { au.currentTime = 0; au.pause(); return; }
  }
  const n = neighbor(d);
  if (n === S.cur) { au.currentTime = 0; go(); } else playTrack(n);
}
function toggle() {
  if (!S.cur) { S.from = S.view; const q = queue(); if (q.length) playTrack(q[0]); else pick(); return; }
  if (!au.src) { playTrack(S.cur); return; }
  if (au.paused) go(); else au.pause();
}

au.addEventListener('ended', () => { if (S.repeat === 'one') { au.currentTime = 0; go(); } else step(1, true); });
au.addEventListener('playing', () => { badRun = 0; if (au.playbackRate !== S.rate) setRate(S.rate); });
au.addEventListener('error', () => {
  const t = S.tracks.get(S.cur); if (!t || !au.getAttribute('src')) return;
  toast(`이 기기에서 못 트는 파일이야: 「${t.title}」. ${t.fmt === 'FLAC' ? 'ALAC나 MP3' : 'FLAC이나 MP3'}로 받아서 다시 넣어 줘.`);
  if (++badRun < 3 && queue().length > 1) setTimeout(() => step(1, true), 1200);
});
for (const e of ['play', 'pause']) au.addEventListener(e, () => { drawPlay(); saveState(); });
let lastSave = 0;
au.addEventListener('timeupdate', () => { drawTime(); if (Date.now() - lastSave > 5000) { lastSave = Date.now(); saveState(); } });
au.addEventListener('loadedmetadata', () => {
  const t = S.tracks.get(S.cur);
  if (t && isFinite(au.duration) && Math.abs((t.dur || 0) - au.duration) > 1) { t.dur = au.duration; DB.put('tracks', t).catch(() => {}); drawRows(); }
  if (au.playbackRate !== S.rate) setRate(S.rate);
  drawTime();
});
addEventListener('pagehide', saveState);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveState(); });

function mediaInfo() {
  const ms = navigator.mediaSession, t = S.tracks.get(S.cur);
  if (!ms || !t || !window.MediaMetadata) return;
  ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album || nameOf(S.from), artwork: [{ src: covers.has(t.id) || !jackets.has(S.from) ? artOf(t) : jackets.get(S.from).src, sizes: '512x512', type: 'image/jpeg' }] });
}
if (navigator.mediaSession) {
  const on = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch { /* 없는 기기 */ } };
  on('play', go); on('pause', () => au.pause());
  on('nexttrack', () => step(1)); on('previoustrack', () => step(-1));
  on('seekto', d => { au.currentTime = d.seekTime; });
}

/* ───────── 화면 ───────── */
let picFor = null;
async function showPicture(t) {
  const src = discPic(t), key = src; if (picFor === key) return; picFor = key;
  const pic = new Image(); pic.src = src; try { await pic.decode(); } catch { return; }
  if (picFor !== key) return;
  Deck.cover(pic); $('#miniDisc').style.setProperty('--pic', `url(${src})`);
}
let miniOn = false, onDial = null, heading = 1; // 지금 적힌 곡, 넘어가는 방향
function drawStage() {
  const t = S.tracks.get(S.cur);
  $('#panel').hidden = !t; $('#empty').hidden = !!t || S.tracks.size > 0; $('#keys').hidden = !t && !S.tracks.size; $('#head').hidden = $('#fader').hidden = !t;
  Deck.mood({ song: !!t }); drawBands();
  if (!t) { miniShow(false); onDial = null; picFor = null; document.title = '플리'; Deck.needle(null); layout(); return; }
  const words = () => { $('#title').textContent = t.title; $('#artist').textContent = t.artist || t.album || ''; }, was = $('#needle').style.left, hop = onDial && onDial !== t.id;
  if (hop) carry($('.words'), heading, words); else words(); onDial = t.id; heading = 1;
  drawQuality(t);
  $('#miniT').textContent = t.title; $('#miniA').textContent = t.artist || t.album || '';
  showPicture(t);
  document.title = t.title;
  drawTime(); layout(); if (hop && was) glide($('#needle'), [{ left: was }, { left: $('#needle').style.left || '0%' }], { duration: 480 });
}
function drawQuality(t) {
  const q = [t.fmt];
  if (t.bits && t.fmt !== 'MP3') q.push(t.bits + '비트');
  if (t.rate && t.fmt !== 'MP3') q.push(+(t.rate / 1000).toFixed(1) + 'kHz');
  $('#quality').textContent = q.join(' ') + (S.rate === 1 ? '' : ', ' + rateText(S.rate));
}
function drawPlay() {
  const on = !au.paused, ic = '#i-' + (on ? 'pause' : 'play'), lb = on ? '멈춤' : '재생';
  if ($('#playIc').getAttribute('href') !== ic) { $('#playIc').setAttribute('href', ic); $('#miniIc').setAttribute('href', ic); for (const n of ['#playIc', '#miniIc']) pop($(n).parentNode); }
  $('#play').setAttribute('aria-label', lb); $('#miniPlay').setAttribute('aria-label', lb);
  $('#mini').classList.toggle('spin', on);
  if (navigator.mediaSession) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
  Deck.mood({ playing: on });
}

/* 플리 하나가 LP 한 장. 곡 길이대로 판에 자리를 나눠 줌 */
let cuts = [];
function drawBands() {
  const ids = idsOf(S.from), len = ids.map(i => S.tracks.get(i).dur || 180), sum = len.reduce((a, b) => a + b, 0) || 1; let at = 0;
  cuts = ids.map((id, i) => { const c = { id, a: at / sum, b: (at + len[i]) / sum, dur: len[i] }; at += len[i]; return c; });
  Deck.bands(cuts.slice(1).map(c => c.a));
}
function setNeedle(p) { const c = cuts.find(x => x.id === S.cur); Deck.needle(c ? c.a + (c.b - c.a) * p : S.cur ? 0 : null); }

let seeking = false;
function drawTime() {
  const t = S.tracks.get(S.cur), d = isFinite(au.duration) && au.duration ? au.duration : t?.dur || 0, n = au.currentTime || 0;
  if (seeking) return;
  const p = d ? Math.min(1, n / d) : 0;
  setNeedle(p); dial(p);
  $('#seek').value = Math.round(p * 1000); $('#seek').setAttribute('aria-valuetext', mmss(n));
  $('#tNow').textContent = mmss(n); $('#tEnd').textContent = mmss(d);
}
/* 주파수판 눈금 */
const TICKS = 60;
{
  let on = ''; for (let i = 0; i <= TICKS; i++) on += `M${i * 10} ${i % 10 ? (i % 5 ? 10 : 6) : 0}V20`;
  const ns = 'http://www.w3.org/2000/svg', sv = $('#ticks'); sv.setAttribute('viewBox', `0 0 ${TICKS * 10} 20`);
  const mk = (n, a) => { const e = document.createElementNS(ns, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const cp = mk('clipPath', { id: 'past' }); cp.append(mk('rect', { id: 'pastR', x: -2, y: -2, width: 0, height: 24 }));
  sv.append(cp, mk('path', { d: on, class: 'off' }), mk('path', { d: on, 'clip-path': 'url(#past)' }));
}
function dial(p) { $('#needle').style.left = p * 100 + '%'; $('#pastR').setAttribute('width', Math.max(0, p * TICKS * 10 + 2)); }

function drawModes() {
  $('#shuf').setAttribute('aria-pressed', S.shuffle);
  $('#rep').classList.toggle('on', S.repeat !== 'off');
  $('#rep').setAttribute('aria-label', { off: '반복 꺼짐', all: '플리 반복', one: '한 곡 반복' }[S.repeat]);
  $('#repOne').hidden = S.repeat !== 'one';
}
function drawRows() {
  const ids = idsOf(S.view), box = $('#rows');
  $('#listName').textContent = nameOf(S.view); $('#bigName').textContent = nameOf(S.view);
  const vl = S.lists.find(x => x.id === S.view); $('#moreBtn').hidden = !vl; $('#desc').textContent = vl?.desc || ''; $('#desc').hidden = !vl?.desc;
  box.className = S.ordering ? 'ordering' : '';
  box.replaceChildren(...ids.map(id => {
    const t = S.tracks.get(id);
    return el('li', { 'data-id': id, class: id === S.cur ? 'now' : '' },
      el('button', { class: 'hit', onclick: () => { if (S.ordering) return; tapRow(id); } }, el('span', {}, el('b', {}, t.title), t.artist || t.album ? el('i', {}, t.artist || t.album) : null), el('time', {}, mmss(t.dur))),
      S.ordering
        ? el('button', { class: 'side', 'aria-label': `${t.title} 옮기기`, onpointerdown: startDrag, onkeydown: keyMove }, icon('grip'))
        : el('button', { class: 'side', 'aria-label': `${t.title} 메뉴`, onclick: () => trackMenu(id) }, icon('more')));
  }));
  const dur = ids.reduce((a, i) => a + (S.tracks.get(i).dur || 0), 0);
  $('#sum').textContent = ids.length ? `${ids.length}곡, ${longTime(dur)}` : '';
  $('#orderBtn').hidden = S.view === 'all' || ids.length < 2;
  $('#orderBtn').textContent = S.ordering ? '완료' : '순서';
  $('#orderBtn').setAttribute('aria-pressed', S.ordering);
  $('#shelf').hidden = !S.tracks.size;
  $('#bare').hidden = !!ids.length;
  if (!S.cur) { $('#empty').hidden = S.tracks.size > 0; $('#keys').hidden = !S.tracks.size; }
  drawBands();
}
function markNow() { for (const li of $('#rows').children) li.classList.toggle('now', li.dataset.id === S.cur); }
function tapRow(id) {
  if (id === S.cur && S.from === S.view) return toggle();
  S.from = S.view; if (S.shuffle) remix(id);
  drawBands(); playTrack(id);
}

/* 책상은 화면 끝까지 깔고, 턴테이블은 제자리에 */
function layout() {
  const h = $('#hero').getBoundingClientRect(), d = $('#disc').getBoundingClientRect(), k = $('#keys').getBoundingClientRect(); if (!h.width) return;
  const all = document.documentElement.clientWidth, c = $('#scene'); c.style.left = -h.left + 'px'; c.style.width = all + 'px';
  $('#hero').style.setProperty('--hl', h.left + 'px'); $('#hero').style.setProperty('--hr', Math.max(0, all - h.right) + 'px');
  Deck.size(d.top - h.top - h.width * .236, k.height ? k.top - h.top : h.height * 3, h.width, h.left, all - h.right > h.width * .5 ? .84 : 0);
}

/* 피치 막대: 잡은 자리에서 움직인 만큼만 따라감. 가운데(원래 빠르기)에서는 살짝 걸리고, 두 번 톡톡 치면 가운데로 */
{
  const fd = $('#fader'), tag = $('#tag'); let from = 0, y0 = 0, half = 1, moved = false, tapped = 0;
  const show = () => { const t = S.tracks.get(S.cur), d = au.duration || t?.dur || 0, r = S.rate; tag.hidden = false; $('.top').classList.add('off'); tag.children[0].textContent = r === 1 ? '원래 빠르기' : r < 1 ? '느리게' : '빠르게'; tag.children[1].textContent = r === 1 ? '' : rateText(r); tag.children[2].textContent = mmss(d / r); };
  const put = r => { r = Math.round(Math.min(1 + SPAN, Math.max(1 - SPAN, r)) * 100) / 100; if (Math.abs(r - 1) < .025) r = 1; fd.setAttribute('aria-valuenow', r); fd.setAttribute('aria-valuetext', r === 1 ? '원래 빠르기' : rateText(r)); if (r !== S.rate) setRate(r); };
  const done = () => { tag.hidden = true; $('.top').classList.remove('off'); const t = S.tracks.get(S.cur); if (t) drawQuality(t); saveState(); };
  fd.addEventListener('pointerdown', e => { e.preventDefault(); fd.setPointerCapture(e.pointerId); from = S.rate; y0 = e.clientY; half = $('#hero').clientWidth * .147; moved = false; });
  fd.addEventListener('pointermove', e => { if (!fd.hasPointerCapture(e.pointerId)) return; const dy = e.clientY - y0; if (!moved && Math.abs(dy) < 4) return; moved = true; put(from - dy / half * SPAN); show(); });
  fd.addEventListener('pointerup', () => { if (moved) { tapped = 0; return done(); } const n = Date.now(); if (n - tapped < 380) { tapped = 0; put(1); done(); toast('원래 빠르기로 돌아왔어.'); } else tapped = n; });
  fd.addEventListener('pointercancel', done);
  fd.addEventListener('keydown', e => { const d = { ArrowUp: .01, ArrowRight: .01, ArrowDown: -.01, ArrowLeft: -.01 }[e.key]; if (!d && e.key !== 'Home') return; e.preventDefault(); let r = d ? S.rate + d : 1; if (d && Math.abs(r - 1) < .025 && S.rate === 1) r = 1 + d * 3; put(r); done(); });
}

/* 톤암을 잡고 다른 곡에 올려놓기 */
{
  const hd = $('#head'), tag = $('#tag'); let at = null, off = [0, 0], moved = false;
  Deck.onMove(() => { const [x, y, a] = Deck.tip(); hd.style.transform = `translate(${x}px,${y}px) rotate(${a}rad)`; });
  const spot = e => { const h = $('#hero').getBoundingClientRect(), d = $('#disc').getBoundingClientRect(); return [(e.clientX - h.left) / h.width, (e.clientY - d.top) / h.width + .236]; };
  const show = p => {
    at = p; const c = p === null ? null : cuts.find(x => p < x.b) || cuts.at(-1); tag.hidden = false; $('.top').classList.add('off');
    tag.children[0].textContent = c ? '놓으면' : '놓으면 멈춰'; tag.children[1].textContent = c ? S.tracks.get(c.id).title : ''; tag.children[2].textContent = c ? mmss((p - c.a) / (c.b - c.a || 1) * c.dur) + '부터' : '';
  };
  hd.addEventListener('pointerdown', e => { e.preventDefault(); hd.setPointerCapture(e.pointerId); const [x, y] = spot(e), [tx, ty] = Deck.tip(), h = $('#hero').getBoundingClientRect(), d = $('#disc').getBoundingClientRect(); off = [tx / h.width - x, (ty - (d.top - h.top)) / h.width + .236 - y]; moved = false; Deck.grab(true); });
  hd.addEventListener('pointermove', e => { if (!hd.hasPointerCapture(e.pointerId)) return; const [x, y] = spot(e); moved = true; show(Deck.drag(x + off[0], y + off[1])); });
  const drop = ok => {
    tag.hidden = true; $('.top').classList.remove('off'); Deck.grab(false); if (!moved || !ok) return drawTime(); moved = false;
    if (at === null) { au.pause(); return drawTime(); }
    const c = cuts.find(x => at < x.b) || cuts.at(-1), t = (at - c.a) / (c.b - c.a || 1) * c.dur;
    if (c.id === S.cur && au.src) { au.currentTime = t; go(); drawTime(); } else { if (S.shuffle) remix(c.id); playTrack(c.id, t); }
  };
  hd.addEventListener('pointerup', () => drop(true)); hd.addEventListener('pointercancel', () => drop(false));
  hd.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); step(1); } if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); step(-1); } });
}

/* 순서 바꾸기: 손잡이를 잡고 끌기 (키보드는 위아래 화살표) */
function commitOrder() {
  const l = S.lists.find(x => x.id === S.view); if (!l) return;
  l.ids = [...$('#rows').children].map(li => li.dataset.id); saveList(l); drawBands(); if (S.cur) { warmNext(); drawTime(); }
}
const slip = (n, change) => { const a = n.offsetTop; change(); glide(n, [{ transform: `translateY(${a - n.offsetTop}px)` }, { transform: 'none' }], { duration: 260 }); };
function startDrag(e) {
  const li = e.currentTarget.closest('li'), box = li.parentNode, h = e.currentTarget;
  e.preventDefault(); h.setPointerCapture(e.pointerId); li.classList.add('lifted');
  const move = ev => {
    const y = ev.clientY, up = li.previousElementSibling, dn = li.nextElementSibling;
    if (up) { const r = up.getBoundingClientRect(); if (y < r.top + r.height / 2) { slip(up, () => box.insertBefore(li, up)); return; } }
    if (dn) { const r = dn.getBoundingClientRect(); if (y > r.top + r.height / 2) slip(dn, () => box.insertBefore(dn, li)); }
    if (y < 90) scrollBy(0, -8); else if (y > innerHeight - 110) scrollBy(0, 8);
  };
  const end = () => { li.classList.remove('lifted'); h.removeEventListener('pointermove', move); commitOrder(); };
  h.addEventListener('pointermove', move);
  h.addEventListener('lostpointercapture', end, { once: true });
}
function keyMove(e) {
  const li = e.currentTarget.closest('li'), h = e.currentTarget;
  if (e.key === 'ArrowUp' && li.previousElementSibling) li.parentNode.insertBefore(li, li.previousElementSibling);
  else if (e.key === 'ArrowDown' && li.nextElementSibling) li.parentNode.insertBefore(li.nextElementSibling, li);
  else return;
  e.preventDefault(); h.focus(); commitOrder();
}

/* ───────── 아래에서 올라오는 창. 여닫는 건 motion.js ───────── */
const opt = (label, fn, extra = {}) => el('button', { class: 'opt ' + (extra.cls || ''), onclick: fn }, el('span', {}, label), extra.right ? el('small', {}, extra.right) : extra.check !== undefined ? icon('check', 's') : null);
const buttons = (...b) => el('div', { class: 'btns' }, ...b);
const cancel = () => el('button', { class: 'ghost', type: 'button', onclick: () => closeSheet() }, '취소');

function askName(head, value, okText, done) {
  const input = el('input', { type: 'text', value, maxLength: 60, autocomplete: 'off', enterKeyHint: 'done' });
  const f = el('form', { onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (!v) { input.focus(); return; } closeSheet(); done(v); } },
    el('h2', {}, head), el('label', {}, '이름', input), buttons(cancel(), el('button', { class: 'ink' }, okText)));
  openSheet(f); input.focus(); input.select();
}
function confirmSheet(head, text, okText, done) {
  openSheet(el('h2', {}, head), el('p', { class: 'sub' }, text), buttons(cancel(), el('button', { class: 'red', onclick: () => { closeSheet(); done(); } }, okText)));
}

function newList(then) {
  askName('새 플리', '', '만들기', name => {
    const l = { id: uid(), name, ids: [], made: Date.now() };
    S.lists.push(l); saveList(l); then(l);
  });
}
function show(id) { const same = S.view === id; S.view = id; S.ordering = false; drawRows(); saveState(); if (!same) for (const n of [$('.shelfhead'), $('#rows')]) glide(n, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 460 }); }

function listSheet() {
  const total = [...S.tracks.values()].reduce((a, t) => a + (t.size || 0), 0);
  const lp = (id, name, l) => {
    const ids = idsOf(id);
    return el('div', { class: 'cell' },
      el('button', { class: 'lp' + (S.view === id ? ' sel' : ''), onclick: () => { closeSheet(); show(id); if (S.cur && S.from !== id) scrollTo({ top: $('#shelf').offsetTop - 8, behavior: 'smooth' }); } },
        sleeve(jacketSrc(id)), el('b', {}, name), el('small', {}, `${ids.length}곡`)),
      l ? el('button', { class: 'round', 'aria-label': `${name} 꺼내 보기`, onclick: () => jacketSheet(l) }, icon('more')) : null);
  };
  openSheet(el('h2', {}, '플리'), drawerButton(), el('div', { class: 'crate' }, lp('all', '모든 노래'), ...S.lists.filter(l => !l.eve).map(l => lp(l.id, l.name, l))),
    buttons(el('button', { class: 'ghost', onclick: () => newList(l => show(l.id)) }, '새 플리')), el('div', { class: 'opts' }, opt('글', () => openBook(null, null, () => goBack(listSheet)), { right: live().length ? `${live().length}장` : '' }), opt('꾸미기', lookSheet, { right: '테마, 화면, 글꼴' })),
    S.tracks.size ? el('p', { class: 'foot' }, `이 기기에 ${S.tracks.size}곡, ${sizeText(total)}가 저장돼 있어. 원본 파일은 따로 보관해 줘.`) : '');
}
function trackMenu(id) {
  const t = S.tracks.get(id), l = S.lists.find(x => x.id === S.view);
  openSheet(el('h2', {}, t.title), el('p', { class: 'sub' }, [t.artist, t.album].filter(Boolean).join(', ')),
    opt('플리에 담기', () => putIn(id)),
    opt('제목, 가수 고치기', () => editTrack(id)),
    navigator.canShare && navigator.canShare({ files: [new File(['a'], 'a.mp3', { type: 'audio/mpeg' })] }) ? opt('파일로 꺼내기', () => shareTrack(id)) : '',
    l ? opt('이 플리에서 빼기', () => { l.ids = l.ids.filter(i => i !== id); saveList(l); closeSheet(); drawRows(); }) : '',
    opt('기기에서 지우기', () => confirmSheet(`「${t.title}」 지울까?`, '이 기기에 넣어 둔 파일이 지워지고, 되돌릴 수 없어. 원본 파일이 있으면 다시 넣을 수 있어.', '지우기', () => removeTrack(id)), { cls: 'bad' }));
}
function putIn(id) {
  openSheet(el('h2', {}, '어느 플리에 담을까?'),
    ...S.lists.map(l => { const b = opt(l.name, () => {
      const on = !l.ids.includes(id); if (on) l.ids.push(id); else l.ids = l.ids.filter(i => i !== id);
      b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); if (on) pop(b.lastChild); saveList(l); drawRows();
    }, { check: true, cls: l.ids.includes(id) ? 'pickone sel' : 'pickone' }); b.setAttribute('aria-pressed', l.ids.includes(id)); return b; }),
    buttons(el('button', { class: 'ghost', onclick: () => newList(l => { l.ids.push(id); saveList(l); drawRows(); toast(`「${l.name}」에 담았어.`); }) }, '새 플리'),
      el('button', { class: 'ink', onclick: () => closeSheet() }, '완료')));
}
function editTrack(id) {
  const t = S.tracks.get(id);
  const a = el('input', { type: 'text', value: t.title, autocomplete: 'off' }), b = el('input', { type: 'text', value: t.artist || '', autocomplete: 'off' });
  openSheet(el('form', { onsubmit: e => {
    e.preventDefault(); if (!a.value.trim()) { a.focus(); return; }
    t.title = a.value.trim(); t.artist = b.value.trim(); DB.put('tracks', t).catch(() => {}); closeSheet(); drawRows(); if (S.cur === id) { drawStage(); mediaInfo(); }
  } }, el('h2', {}, '제목, 가수 고치기'), el('label', {}, '제목', a), el('label', {}, '가수', b), buttons(cancel(), el('button', { class: 'ink' }, '저장'))));
}
async function shareTrack(id) {
  const t = S.tracks.get(id); closeSheet();
  try {
    const buf = await DB.get('audio', id);
    await navigator.share({ files: [new File([buf], t.file || t.title, { type: t.mime })] });
  } catch (e) { if (e.name !== 'AbortError') toast('파일을 꺼내지 못했어. 한 번 더 해 봐.'); }
}
async function removeTrack(id) {
  const was = S.cur === id, n = was ? neighbor(1) : null, on = !au.paused;
  await DB.delTrack(id).catch(() => {});
  S.tracks.delete(id); covers.delete(id);
  for (const l of S.lists) if (l.ids.includes(id)) { l.ids = l.ids.filter(i => i !== id); saveList(l); }
  if (was) {
    au.pause(); au.removeAttribute('src'); au.load(); S.cur = null; want = null;
    if (n && n !== id) playTrack(n, 0, on); else drawStage();
  }
  trimUrls([S.cur]); drawRows(); saveState();
}

/* ───────── 노래 넣기 ───────── */
const pick = () => $('#file').click();
const probe = (buf, mime) => new Promise(ok => {
  const a = new Audio(), u = URL.createObjectURL(new Blob([buf], { type: mime }));
  const done = d => { clearTimeout(tm); a.removeAttribute('src'); URL.revokeObjectURL(u); ok(d); };
  const tm = setTimeout(() => done(0), 4000);
  a.preload = 'metadata'; a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : 0); a.onerror = () => done(0); a.src = u; a.load();
});
async function addFiles(files) {
  files = [...files]; if (!files.length) return;
  let list = S.lists.find(l => l.id === S.view);
  if (!list && !S.lists.length) { list = { id: uid(), name: '첫 플리', ids: [], made: Date.now() }; S.lists.push(list); S.view = list.id; }
  let ok = 0, dup = 0; const bad = []; let full = false;
  files.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  const added = Date.now();
  for (const [n, f] of files.entries()) {
    toast(files.length > 1 ? `넣는 중… ${n + 1}/${files.length}` : '넣는 중…');
    const same = [...S.tracks.values()].find(t => t.file === f.name && t.size === f.size);
    if (same) { dup++; if (list && !list.ids.includes(same.id)) list.ids.push(same.id); continue; }
    try {
      const buf = await f.arrayBuffer(), m = Tags.read(buf, f.name);
      if (!m) { bad.push(f.name); continue; }
      const cover = await shrinkCover(m.pic);
      const t = { id: uid(), title: m.title, artist: m.artist, album: m.album || '', dur: m.dur || await probe(buf, m.mime), fmt: m.fmt, mime: m.mime, bits: m.bits, rate: m.rate, size: f.size, file: f.name, added, seq: n };
      await DB.addTrack(t, buf, cover);
      S.tracks.set(t.id, t); if (cover) covers.set(t.id, cover);
      if (list) list.ids.push(t.id);
      ok++; drawRows();
    } catch (e) {
      console.error(e);
      if (e && e.name === 'QuotaExceededError') { full = true; break; }
      bad.push(f.name);
    }
  }
  if (list) await saveList(list);
  drawRows();
  if (S.cur) warmNext(); else if (ok) { S.from = S.view; playTrack(idsOf(S.view)[0], 0, false); }
  if (ok && navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if (full) toast(`저장 공간이 모자라서 ${ok}곡까지만 넣었어. 공간을 비우고 나머지를 다시 넣어 줘.`);
  else if (bad.length) toast(`노래 파일이 아니라서 못 넣었어: ${bad.length === 1 ? bad[0] : bad.length + '개'}.${/\.zip$/i.test(bad[0]) ? ' 압축을 풀고 안에 든 노래를 넣어 줘.' : ''}`);
  else toast(ok ? `${ok}곡 넣었어.` : dup ? '이미 있는 노래야.' : '넣은 노래가 없어.');
  saveState();
}

/* ───────── 버튼 연결 ───────── */
$('#listBtn').onclick = listSheet;
$('#addBtn').onclick = pick; $('#emptyBtn').onclick = pick;
$('#file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f); };
$('#play').onclick = toggle; $('#miniPlay').onclick = toggle;
$('#next').onclick = () => step(1); $('#miniNext').onclick = () => step(1); $('#prev').onclick = () => step(-1);
$('#shuf').onclick = () => { S.shuffle = !S.shuffle; if (S.shuffle) remix(S.cur); drawModes(); if (S.cur) warmNext(); saveState(); toast(S.shuffle ? '섞어 듣기 켰어.' : '섞어 듣기 껐어.'); };
$('#rep').onclick = () => { S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat]; drawModes(); saveState(); toast({ off: '반복 껐어.', all: '플리 전체를 반복해.', one: '이 곡만 반복해.' }[S.repeat]); };
const sk = $('#seek');
const durNow = () => isFinite(au.duration) && au.duration ? au.duration : 0;
sk.oninput = () => { seeking = true; const p = sk.value / 1000; dial(p); setNeedle(p); $('#tNow').textContent = mmss(p * durNow()); };
sk.onchange = () => { seeking = false; if (durNow()) au.currentTime = sk.value / 1000 * durNow(); drawTime(); };
$('#pen').onclick = takePen;
$('#moreBtn').onclick = () => { const l = S.lists.find(x => x.id === S.view); if (l) jacketSheet(l); };
$('#orderBtn').onclick = () => { S.ordering = !S.ordering; drawRows(); for (const n of document.querySelectorAll('#rows .side svg')) pop(n); };
$('#disc').onclick = () => { if (!S.cur) return pick(); S.look = S.look ? 0 : 1; showPicture(S.tracks.get(S.cur)); Deck.mood({ look: S.look }); saveState(); };
[['#prev', 0], ['#play', 1], ['#next', 2]].forEach(([q, i]) => { const b = $(q); b.addEventListener('pointerdown', () => Deck.press(i, true)); for (const e of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e, () => Deck.press(i, false)); });
$('#miniGo').onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
addEventListener('keydown', e => {
  if (e.key === ' ' && !e.target.closest('button,input,textarea,dialog')) { e.preventDefault(); toggle(); }
});
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer?.files.length) addFiles(e.dataTransfer.files); });
function miniShow(on) {
  const m = $('#mini'); if (on === miniOn) return; miniOn = on;
  if (on) { m.hidden = false; glide(m, [{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 460 }); return; }
  const a = glide(m, [{ transform: 'none' }, { transform: 'translateY(110%)' }], { duration: 260, easing: 'cubic-bezier(.4,0,.7,.4)' }); if (!a) { m.hidden = true; return; } a.finished.then(() => { if (!miniOn) m.hidden = true; }, () => {});
}
new IntersectionObserver(([e]) => miniShow(!e.isIntersecting && !!S.cur)).observe($('#keys'));
new ResizeObserver(layout).observe($('#hero')); addEventListener('resize', layout);

/* ───────── 시작 ───────── */
(async () => {
  try {
    const [tracks, lists, st] = await Promise.all([DB.all('tracks'), DB.all('lists'), DB.get('kv', 'state')]);
    for (const t of tracks) S.tracks.set(t.id, t);
    S.lists = lists.sort((a, b) => a.made - b.made);
    await Promise.all(tracks.map(async t => { const c = await DB.get('covers', t.id).catch(() => null); if (c) covers.set(t.id, c); }));
    await loadJackets(); await readOwnFonts(); await loadNotes();
    if (st) {
      const okList = l => l === 'all' || S.lists.some(x => x.id === l);
      S.view = okList(st.view) ? st.view : 'all'; S.from = okList(st.from) ? st.from : 'all';
      S.shuffle = !!st.shuffle; S.repeat = st.repeat || 'all'; S.look = st.look ? 1 : 0; S.light = st.light || 'auto'; S.theme = st.theme || 'base'; S.rays = st.rays || 'glass'; S.dusk = st.dusk || 'lamp'; S.font = st.font || 'base'; S.rate = st.rate || 1; S.flipped = st.flipped ? 1 : 0;
      if (S.shuffle) remix(st.cur);
      drawModes(); drawRows();
      if (S.tracks.has(st.cur)) playTrack(st.cur, st.t, false);
    }
  } catch (e) { console.error(e); toast('저장된 노래를 못 읽었어. 앱을 껐다 켜 봐.'); }
  drawModes(); drawRows(); if (!S.cur) drawStage(); drawPlay();
  drawLook(); fontReady(fontNow()).then(() => { if (S.font !== 'base' && S.cur) { labelUrl.clear(); picFor = null; showPicture(S.tracks.get(S.cur)); } }); Deck.mood({ look: S.look }); setRate(S.rate); $('#fader').setAttribute('aria-valuenow', S.rate); Deck.now('pit'); Deck.now('night'); Deck.now('look');
  Deck.start($('#scene')).then(() => { layout(); warmPics(); }).catch(e => { console.error(e); $('#hero').classList.add('plain'); });
  if ('serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
