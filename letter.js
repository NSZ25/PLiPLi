'use strict';
/* EVE: 해마다 이브에 나에게 보내는 편지를 꽂아 두는 서랍.
   편지 하나가 플리 하나. 이름 = 그해의 단어, desc = 편지 글, env = 봉투와 편지지 꾸밈.
   직접 넣은 겉감 사진은 재킷처럼 이 기기의 IndexedDB(covers 칸, cloth-<id>)에만 저장함. */

const TRIMS = [['lace', '레이스'], ['bow', '리본'], ['none', '없음']];
const CLOTHS = [['a', '별 체크'], ['b', '분홍 체크'], ['c', '초록 체크'], ['d', '아이보리 린넨']];
const WAXES = ['#a80c28', '#f7ecd9', '#1c4632', '#1b2c5c', '#b98533'];
const RIBBONS = ['#861022', '#f2a3b1', '#f6ead6', '#1f4434', '#2a3763'];
const PAPERS = ['#fdf4e5', '#fffdf8', '#fbe6e4', '#e9efe2', '#f0e0c4'];
const envOf = l => ({ cloth: ['a', 'c', 'b', 'd'][(((2026 - (l.eve || 2026)) % 4) + 4) % 4], zoom: 1, trim: 'lace', wax: WAXES[0], ribbon: RIBBONS[0], paper: PAPERS[0], ...l.env });

/* ───────── 그림 꺼내 쓰기 ───────── */
const eveImgs = new Map();
const eveImg = n => { if (!eveImgs.has(n)) eveImgs.set(n, imageFrom(`img/eve-${n}.webp`).catch(e => { eveImgs.delete(n); throw e; })); return eveImgs.get(n); };
const ownCloths = new Map(); // 직접 넣은 겉감
async function clothOf(id) {
  if (CLOTHS.some(c => c[0] === id)) return { im: await eveImg('cloth-' + id), src: `img/eve-cloth-${id}.webp`, w: 1 / 3 };
  if (!ownCloths.has(id)) { const c = await DB.get('covers', 'cloth-' + id).catch(() => null); if (!c) return clothOf('a'); ownCloths.set(id, { ...c, im: await imageFrom(c.src) }); }
  const c = ownCloths.get(id); return { ...c, w: 340 / c.wide };
}
const lin3 = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const TONE = Uint8Array.from({ length: 4097 }, (_, i) => { let x = i / 1024; if (x > .6) x = .6 + .4 * (1 - Math.exp((.6 - x) / .4)); return Math.round(255 * (x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055)); });
const shown = x => TONE[x <= 0 ? 0 : x >= 4 ? 4096 : x * 1024 | 0];

/* 봉인과 리본은 빛의 밝기만 담긴 회색 그림이라 어떤 색이든 입힐 수 있음 */
const lights = new Map(), painted = new Map();
const keep = (key, c) => { painted.set(key, c); if (painted.size > 26) painted.delete(painted.keys().next().value); return c; };
async function lightOf(name, w, h, cols, max) {
  if (!lights.has(name)) {
    const im = await eveImg(name), c = el('canvas', { width: im.width, height: im.height }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    lights.set(name, max.map((m, k) => { const p = x.getImageData((k % cols) * w, (k / cols | 0) * h, w, h).data, o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) { const v = p[i * 4] / 255; o[i] = v * v * m; } return o; }));
  }
  return lights.get(name);
}
function coat(w, h, cover, shade, k, fn) {
  const c = el('canvas', { width: w, height: h }), x = c.getContext('2d'), D = x.createImageData(w, h), p = D.data, o = [0, 0, 0];
  for (let i = 0; i < w * h; i++) {
    const t = Math.min(1, cover[i]), s = Math.min(1, shade[i] * k) * (1 - t), a = t + s; if (a < .004) continue; if (t > .01) fn(i, o); else o[0] = o[1] = o[2] = 0;
    p[i * 4] = (shown(o[0]) * t + 30 * s) / a; p[i * 4 + 1] = (shown(o[1]) * t + 15 * s) / a; p[i * 4 + 2] = (shown(o[2]) * t + 10 * s) / a; p[i * 4 + 3] = a * 255;
  }
  x.putImageData(D, 0, 0); return c;
}
const hueOf = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), m = Math.max(r, g, b), d = m - Math.min(r, g, b); return !d ? 0 : m === r ? (((g - b) / d) % 6 + 6) % 6 * 60 : m === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60; };
/* 별 둘레로 번지는 그늘 */
let rimmed = null;
function rimOf(M) {
  if (rimmed) return rimmed; const n = 300, a = Float32Array.from(M), b = new Float32Array(n * n);
  for (let p = 0; p < 2; p++) for (const [src, dst, d] of [[a, b, 1], [b, a, n]]) for (let i = 0; i < n * n; i++) { let v = 0; for (let k = -2; k <= 2; k++) v += src[i + k * d] || 0; dst[i] = v / 5; }
  return rimmed = a.map((v, i) => Math.min(1, v * 2.4) * (1 - M[i]));
}
async function sealOf(color) {
  const key = 'seal' + color; if (painted.has(key)) return painted.get(key);
  const [T, S0, E2, E3, SP, G, M] = await lightOf('seal', 300, 300, 4, [1, 1, 1.6, 1, 1.2, 6, 1]), a = lin3(color), top = Math.max(...a), L = a[0] * .21 + a[1] * .72 + a[2] * .07, ex = 1.44 + .5 * L, hue = hueOf(color);
  /* 별은 언제나 금이나 은. 밝은 밀랍이나 금빛 밀랍에서는 별이 묻히니까 더 깊은 금, 은으로 하고 둘레에 눌린 그늘을 줌 */
  const cool = hue > 190 && hue < 292 && top > Math.min(...a) * 1.12, near = !cool && top > Math.min(...a) * 2 ? Math.max(0, 1 - Math.abs(hue - 42) / 22) * Math.min(1, Math.max(0, (L - .27) / .12)) : 0, x = Math.min(1, Math.max(0, (L - .20) / .34)), deep = Math.max(x * x * (3 - 2 * x), near * .9);
  const [m0, m1] = (cool ? ['#e8eaf0', '#97a0bf'] : ['#ffc872', '#cd8c2a']).map(h => lin3(h).map(v => v ** .85 * 1.15)), star = m0.map((v, k) => v + (m1[k] - v) * deep), glint = (cool ? [.80, .86, 1] : [1, .80, .46]).map(v => v * .95 * deep), haze = .016 * (1 - top), rim = rimOf(M);
  const c = coat(300, 300, T, S0, .95, (i, o) => {
    const e = Math.pow(Math.max(0, E2[i] * .8 + E3[i] * .9 * top), 1.22) * 1.18, sp = Math.max(0, SP[i] - haze), m = M[i], g = m > .01 ? Math.pow(G[i], .85 + .30 * deep) * (1 + .12 * deep) : 0, hi = m > .01 ? Math.max(0, G[i] - .42) : 0, sink = 1 - (.10 + .50 * deep) * rim[i];
    for (let k = 0; k < 3; k++) { const w = (a[k] * e + sp) * sink, s = star[k] * g + glint[k] * hi; o[k] = (w * (1 - m) + s * m) * ex; }
  });
  return keep(key, c);
}
const velvet = color => {
  const a = lin3(color), top = Math.max(...a), t = a.map((v, k) => v ** .8 * .86 + top * [.10, .042, .042][k]), L = a[0] * .21 + a[1] * .72 + a[2] * .07, dif = .56 + .5 * L, sh = 6.2 - 3.4 * L, ex = 1.15 + .42 * L;
  return (o, e2, e3, sp, n) => { const d = Math.pow(Math.max(0, e2), 1.5) * dif * (1 + n * .8), q = sp * sh * (1 + n * 1.25); for (let k = 0; k < 3; k++) o[k] = (a[k] * d + a[k] * a[k] * e3 * 1.6 + t[k] * q) * ex; };
};
async function bowOf(color) {
  const key = 'bow' + color; if (painted.has(key)) return painted.get(key);
  const [A, S0, E2, E3, SP, I2, I3, IS] = await lightOf('bow', 504, 360, 4, [1, 1, 1.2, .8, .45, 1.2, .8, 2]), a = lin3(color), v = velvet(color), q = [0, 0, 0];
  const c = coat(504, 360, A, S0, .74, (i, o) => {
    v(q, E2[i], E3[i], SP[i], (hashOf(i) - .5) * .30);
    for (let k = 0; k < 3; k++) { const b = Math.min(1, a[k] + .003); o[k] = q[k] + (b * I2[i] * .62 + b * b * I3[i] * 1.8 + [1, .8, .78][k] * IS[i] * .14) * 1.15; }
  });
  return keep(key, c);
}
const hashOf = i => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

/* ───────── 봉투 그리기. 봉투는 318x214, 둘레에 그림자 자리 26 ───────── */
const EW = 318, EH = 214, PD = 26, FOLD = .6;
const tri = (x, a, b, tip, r) => { x.beginPath(); x.moveTo(...a); x.arcTo(...tip, ...b, r); x.lineTo(...b); x.closePath(); };
const REGIONS = {
  left: [[EW * .53, EH * .55], 0, 4, 190, 300], right: [[EW * .47, EH * .55], EW, 4, 420, 300],
};
function weave(x, cl, zoom, ox, oy) { const p = x.createPattern(cl.im, 'repeat'), k = cl.w * zoom; p.setTransform(new DOMMatrix().translate(PD - ox / 3, PD - oy / 3).scale(k)); x.fillStyle = p; }
const inBody = x => { x.beginPath(); x.roundRect(PD, PD, EW, EH, 5); x.clip(); };
/* 안감: 겉감의 평균 색을 종이 색 쪽으로 밝게 */
function lining(cl, paper) {
  const c = el('canvas', { width: 1, height: 1 }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const t = el('canvas', { width: 32, height: 32 }), y = t.getContext('2d'); y.drawImage(cl.im, 0, 0, 32, 32); const d = y.getImageData(0, 0, 32, 32).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 1024;
  const m = Math.max(...s, 1), g = (s[0] + s[1] + s[2]) / 3, p = [1, 3, 5].map(i => parseInt(paper.slice(i, i + 2), 16)); return `rgb(${s.map((v, k) => Math.round(p[k] * .66 + (v * .62 + g * .38) / m * 232 * .34)).join(',')})`;
}
async function drawEnvelope(cv, e, parts = ['in', 'pocket', 'flap']) {
  const lace = e.trim === 'lace', [cl, ...im] = await Promise.all([clothOf(e.cloth), ...['in', 'pocket', lace ? 'under-lace' : 'under-bare', 'flap'].map(eveImg)]), seal = parts.includes('flap') ? e.trim === 'bow' ? await bowOf(e.ribbon) : await sealOf(e.wax) : null;
  const x = cv.getContext('2d'), k = cv.width / 370, put = i => x.drawImage(im[i], 0, 0, 370, 266); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); x.setTransform(k, 0, 0, k, 0, 0); x.imageSmoothingQuality = 'high';
  if (parts.includes('in')) { x.save(); inBody(x); x.fillStyle = lining(cl, e.paper); x.fillRect(PD, PD, EW, EH); x.restore(); put(0); }
  if (parts.includes('pocket')) {
    x.save(); inBody(x);
    for (const [tip, sx, r, ox, oy] of Object.values(REGIONS)) { const f = (X, Y) => [PD + tip[0] + (X - tip[0]) * 2, PD + tip[1] + (Y - tip[1]) * 2]; tri(x, f(sx, 0), f(sx, EH), [PD + tip[0], PD + tip[1]], r); weave(x, cl, e.zoom, ox, oy); x.fill(); }
    tri(x, [PD - EW * .5, PD + EH * 1.53], [PD + EW * 1.5, PD + EH * 1.53], [PD + EW * .5, PD + EH * .47], 7); weave(x, cl, e.zoom, 150, 470); x.fill(); x.restore(); put(1);
  }
  if (parts.includes('flap')) {
    put(2); x.save(); inBody(x); tri(x, [PD - EW * .5, PD - EH * FOLD], [PD + EW * 1.5, PD - EH * FOLD], [PD + EW / 2, PD + EH * FOLD], 8); weave(x, cl, e.zoom, 0, 0); x.fill(); x.restore(); put(3);
    if (e.trim === 'bow') { band(x, e.ribbon); const u = 62; x.drawImage(seal, PD + EW / 2 - 1.3 * u, PD + EH * .55 - .5 * u, 2.52 * u, 1.8 * u); }
    else x.drawImage(seal, PD + EW / 2 - 45.5, PD + EH * FOLD - 3 - 45.5, 91, 91);
  }
}
/* 봉투를 가로로 두른 벨벳 띠 */
function band(x, color) {
  const v = velvet(color), y = PD + EH * .55 - 14, h = 28, g = x.createLinearGradient(0, y, 0, y + h), o = [0, 0, 0]; for (const [t, a, s] of [[0, .30, .11], [.05, .46, .09], [.18, .42, .055], [.55, .37, .045], [.88, .30, .05], [.96, .24, .085], [1, .14, .05]]) { v(o, a, .03, s, 0); g.addColorStop(t, `rgb(${o.map(shown).join(',')})`); }
  x.save(); inBody(x); x.shadowColor = 'rgba(30,14,8,.55)'; x.shadowBlur = 5 * x.getTransform().a; x.shadowOffsetY = 2.4 * x.getTransform().a; x.fillStyle = g; x.fillRect(PD - 8, y, EW + 16, h); x.shadowColor = 'transparent'; x.fillStyle = x.createPattern(nap(), 'repeat'); x.fillStyle.setTransform?.(new DOMMatrix().scale(1 / 3)); x.fillRect(PD, y, EW, h); x.restore();
}
let napC; const nap = () => { if (napC) return napC; napC = el('canvas', { width: 128, height: 128 }); const x = napC.getContext('2d'), D = x.createImageData(128, 128); for (let i = 0; i < 16384; i++) { const n = hashOf(i + 7) - .5; D.data[i * 4] = D.data[i * 4 + 1] = D.data[i * 4 + 2] = n > 0 ? 255 : 0; D.data[i * 4 + 3] = Math.abs(n) * 46; } x.putImageData(D, 0, 0); return napC; };
/* 열려서 위로 선 뚜껑 안쪽 */
async function drawUp(cv, e) {
  const [cl, im] = await Promise.all([clothOf(e.cloth), eveImg(e.trim === 'lace' ? 'up-lace' : 'up-bare')]), x = cv.getContext('2d'), k = cv.width / 370; x.setTransform(k, 0, 0, k, 0, 0); x.imageSmoothingQuality = 'high';
  x.save(); x.beginPath(); x.rect(PD + 1, 0, EW - 2, 152); x.clip(); tri(x, [PD - EW * .5, 152 + EH * FOLD], [PD + EW * 1.5, 152 + EH * FOLD], [PD + EW / 2, 152 - EH * FOLD], 7); x.fillStyle = lining(cl, e.paper); x.fill(); x.restore(); x.drawImage(im, 0, 0, 370, 178);
}
const sharp = () => Math.min(3, Math.max(2, devicePixelRatio || 2));
const envelopeCanvas = (l, k = sharp()) => { const c = el('canvas', { width: 370 * k, height: 266 * k, class: 'envcv' }); drawEnvelope(c, envOf(l)).catch(() => {}); return c; };

/* ───────── 서랍 ───────── */
const eves = () => S.lists.filter(l => l.eve).sort((a, b) => a.eve - b.eve || a.made - b.made);
const drawerFront = () => el('span', { class: 'front' }, el('span', { class: 'plate' }, 'EVE'));
const filed = (l, i, n) => el('span', { class: 'filed t' + (n - 1 - i) % 3, style: `--k:${n - 1 - i}` }, yearTab(l.eve), envelopeCanvas(l));
function drawerButton() {
  const e = eves().slice(-3);
  return el('button', { class: 'drawer', 'aria-label': `EVE 서랍, ${e.length ? eves().length + '통 꽂혀 있음' : '비어 있음'}`, onclick: eveSheet }, el('span', { class: 'well' }, ...e.map((l, i) => filed(l, i, e.length))), drawerFront());
}
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const firstLine = l => (l.desc || '').split('\n').find(s => s.trim()) || '';
/* 서랍에서 봉투를 살짝 들어 올렸다가 앞으로 꺼냄 */
let pulling = false;
const slotOf = l => sheetIn.querySelector(`.slot[data-id="${l.id}"]`);
function pull(l) { const b = slotOf(l); if (!b || still()) return envelopeSheet(l); if (pulling) return; pulling = true; b.classList.add('up'); setTimeout(() => { pulling = false; if (b.isConnected && sheet.open) withTurn({ way: 'zoom', from: b.querySelector('.envcv'), to: () => sheetIn.querySelector('.stage>.envcv') }, () => envelopeSheet(l)); }, 130); }
function eveSheet() {
  const e = eves();
  const well = el('div', { class: 'well open', style: `--gap:${e.length > 4 ? Math.max(38, 264 / e.length) : 66}px` }, ...e.map((l, i) => {
    const b = el('button', { class: 'slot', 'aria-label': `${l.eve} ${l.name} 꺼내기`, 'data-id': l.id, onclick: () => pull(l) }, filed(l, i, e.length)); return b;
  }));
  openSheet(topbar('', listSheet), el('div', { class: 'chest' + (e.length ? '' : ' none') }, well, drawerFront()),
    e.length ? el('ol', { class: 'index' }, ...[...e].reverse().map(l => el('li', {}, el('button', { onclick: () => pull(l) }, el('strong', {}, l.name), el('i'), el('b', {}, String(l.eve)), firstLine(l) ? el('span', {}, firstLine(l)) : null))))
      : el('p', { class: 'sub mid' }, '매년 이브에 고른 플리를 편지로 접어서 꽂아 두는 서랍이야.'),
    el('button', { class: 'slim', onclick: chooseForEve }, icon('plus', 's'), '플리 꽂기'));
  sheet.classList.add('eve');
}
function chooseForEve() {
  const ls = S.lists.filter(l => !l.eve);
  openSheet(topbar('어느 플리를 꽂을까?', eveSheet), el('div', { class: 'opts' }, ...ls.map(l => opt(l.name, () => slotSheet(l, chooseForEve), { right: `${idsOf(l.id).length}곡` }))),
    buttons(el('button', { class: 'ghost', onclick: () => newList(l => { show(l.id); slotSheet(l, eveSheet); }) }, '새 플리')));
}
const nameBox = (l, cls) => { const n = el('input', { class: cls, type: 'text', value: l.name, maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', 'aria-label': '올해의 단어', onkeydown: e => { if (e.key === 'Enter') n.blur(); }, onblur: () => { const v = n.value.trim(); if (!v) { n.value = l.name; return; } if (v !== l.name) { l.name = v; saveList(l); refreshList(l); } } }); return n; };
/* 연도는 라디오 돌리듯 맞추고, 봉투를 서랍에 넣음 */
function slotSheet(l, back) {
  const now = new Date(), hi = now.getFullYear() + 1, lo = Math.min(1990, l.eve || 1990), STEP = 64; let y = l.eve || now.getFullYear() - (now.getMonth() < 11 ? 1 : 0);
  const tab = yearTab(y), dial = el('div', { class: 'dial', tabIndex: 0, role: 'slider', 'aria-label': '연도', 'aria-valuemin': lo, 'aria-valuemax': hi }), fresh = !l.env, cv = envelopeCanvas({ ...l, eve: y });
  const set = v => { v = Math.max(lo, Math.min(hi, v)); if (v !== y && fresh) drawEnvelope(cv, envOf({ ...l, eve: v })).catch(() => {}); y = v; tab.textContent = y; dial.setAttribute('aria-valuenow', y); for (const n of dial.children) n.classList.toggle('on', +n.dataset.y === y); };
  const turn = v => dial.scrollTo({ left: (v - lo) * STEP, behavior: 'smooth' });
  for (let v = lo; v <= hi; v++) dial.append(el('span', { 'data-y': v, onclick: () => turn(v) }, String(v)));
  for (let i = 0; i < 4; i++) dial.append(el('span', { class: 'pad' }));
  dial.addEventListener('scroll', () => { const v = lo + Math.round(dial.scrollLeft / STEP); set(v); if (v > hi) dial.scrollTo({ left: (hi - lo) * STEP }); }, { passive: true });
  dial.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); turn(y + d); } });
  let done = false; const card = el('span', { class: 'filed' }, tab, cv);
  const put = () => { if (done) return; done = true; l.eve = y; saveList(l); refreshList(l); box.classList.add('in'); setTimeout(() => withTurn({ way: 'fade' }, eveSheet), still() ? 0 : 520); };
  const box = el('button', { class: 'putin', 'aria-label': `「${l.name}」 EVE에 꽂기`, onclick: put }, el('span', { class: 'well' }, card), drawerFront(), el('span', { class: 'go' }, l.eve ? '눌러서 다시 꽂기' : '눌러서 꽂기'));
  openSheet(topbar('', back), el('div', { class: 'dialbox' }, dial), nameBox(l, 'word'), box); sheet.classList.add('eve');
  set(y); dial.scrollLeft = (y - lo) * STEP;
}

/* ───────── 꺼낸 봉투, 그리고 여는 순간 ───────── */
const songsText = l => { const ids = idsOf(l.id); return ids.length ? `${ids.length}곡, ${longTime(ids.reduce((a, i) => a + (S.tracks.get(i).dur || 0), 0))}` : '아직 담은 곡이 없어'; };
function envelopeSheet(l, back = eveSheet) {
  const again = () => envelopeSheet(l, back), cv = envelopeCanvas(l), stage = el('div', { class: 'stage' }, yearTab(l.eve), cv); let busy = false;
  const act = (ic, text, fn) => el('button', { class: 'act', onclick: fn }, el('span', {}, icon(ic)), text);
  const open = async () => { if (busy) return; busy = true; if (!still()) await unseal(l, stage, cv).catch(() => {}); if (sheet.open && stage.isConnected) letterSheet(l, again); };
  const away = () => back === eveSheet ? withTurn({ way: 'zoomback', from: cv, to: () => slotOf(l)?.querySelector('.envcv') }, eveSheet) : back();
  openSheet(topbar('', away, () => letterMore(l, again)), el('button', { class: 'touch', 'aria-label': '편지 열기', onclick: open }, stage), el('div', { class: 'under' }, nameBox(l, 'word'), el('p', { class: 'meta' }, songsText(l)),
    el('div', { class: 'acts' }, el('button', { class: 'ink', onclick: open }, '편지 열기'), act('envelope', '봉투', () => envelopeDress(l, again)), act('drawer', '연도', () => slotSheet(l, again)))));
  sheet.classList.add('eve');
}
function letterMore(l, back) {
  openSheet(topbar(l.name, back), el('div', { class: 'opts' }, opt('봉투와 편지지 꾸미기', () => envelopeDress(l, back)), opt('재킷과 판 라벨 꾸미기', () => dressSheet(l, back)),
    opt('EVE에서 빼기', () => { delete l.eve; saveList(l); refreshList(l); toast(`「${l.name}」, 플리 칸으로 돌려놨어.`); jacketSheet(l); }),
    opt('플리 지우기', () => confirmSheet(`「${l.name}」 플리를 지울까?`, '편지와 재킷은 지워지고 되돌릴 수 없어. 노래 파일은 모든 노래에 남아 있어.', '지우기', () => dropList(l)), { cls: 'bad' })));
}
const EASE = 'cubic-bezier(.3,.7,.25,1)';
async function unseal(l, stage, closed) {
  const e = envOf(l), k = sharp(), mk = (cls, h = 266) => el('canvas', { width: 370 * k, height: h * k, class: 'envcv ' + cls }), inn = mk('l0'), up = mk('l1', 178), pocket = mk('l3'), flap = mk('l4');
  await Promise.all([drawEnvelope(inn, e, ['in']), drawUp(up, e), drawEnvelope(pocket, e, ['pocket']), drawEnvelope(flap, e, ['flap'])]);
  const note = el('span', { class: 'l2' }, paperTop(l)), run = (n, f, o) => n.animate(f, { fill: 'both', easing: EASE, ...o }).finished;
  stage.append(inn, up, note, pocket, flap); closed.style.visibility = 'hidden'; stage.closest('#sheetIn').classList.add('opening');
  run(stage, [{ transform: 'none' }, { transform: 'translateY(84px)' }], { duration: 520 });
  run(stage.querySelector('.year'), [{ opacity: 1 }, { opacity: 0 }], { duration: 160 });
  const P = 'perspective(1100px) ';
  await run(flap, [{ transform: P + 'rotateX(0deg)' }, { transform: P + 'rotateX(90deg)' }], { duration: 260, easing: 'cubic-bezier(.5,0,.9,.6)' }); flap.style.visibility = 'hidden';
  run(up, [{ transform: P + 'rotateX(-90deg)', visibility: 'visible' }, { transform: P + 'rotateX(0deg)', visibility: 'visible' }], { duration: 320, easing: 'cubic-bezier(.1,.5,.3,1)' });
  await run(note.firstChild, [{ transform: 'translateY(26%)' }, { transform: 'translateY(-52%)' }], { duration: 620, delay: 120 });
  await run(stage, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, delay: 60, composite: 'add' });
}

/* 리본 색을 글씨와 버튼에도 씀. 밝은 색은 글씨가 읽히게 진하게 */
const toHsl = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), a = Math.max(r, g, b), z = Math.min(r, g, b), l = (a + z) / 2; return [hueOf(h), a === z ? 0 : (a - z) / (1 - Math.abs(2 * l - 1)), l]; };
const fromHsl = (h, s, l) => { const f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
const deep = c => { let [h, s, l] = toHsl(c); while (lum(fromHsl(h, s, l)) > .36 && l > .1) l -= .02; return fromHsl(h, Math.min(s, .82), l); };

/* ───────── 편지 ───────── */
const evening = l => `${l.eve}. 12. 24`;
const paperBox = (e, cls, ...kids) => { const p = el('article', { class: `paper ${e.trim} ${cls}` }, ...kids); p.style.setProperty('--paper', e.paper); return p; };
function bowTag(e) { if (e.trim === 'none') return null; const c = el('canvas', { class: 'bow', width: 504, height: 360, 'aria-hidden': 'true' }); bowOf(e.ribbon).then(b => c.getContext('2d').drawImage(b, 0, 0)).catch(() => {}); return c; }
const paperTop = l => { const e = envOf(l); return paperBox(e, 'folded', bowTag(e), el('p', { class: 'date' }, evening(l)), el('p', { class: 'word' }, l.name)); };
/* 받는 이와 보내는 이는 한 번 고치면 다음 편지에도 그대로 */
const lastOf = k => [...eves()].reverse().find(x => x[k]);
const toOf = l => l.to ?? lastOf('to')?.to ?? '내년의 나에게', fromOf = l => { if (l.from !== undefined) return l.from; const x = lastOf('from'); return x ? x.from.replace(x.eve, l.eve) : `${l.eve}년의 내가`; };
function letterSheet(l, back = eveSheet) {
  const e = envOf(l), again = () => letterSheet(l, back), tint = deep(e.ribbon);
  const line = (cls, val, label, save) => { const n = el('input', { class: 'hand ' + cls, type: 'text', value: val, maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', 'aria-label': label, onkeydown: k => { if (k.key === 'Enter') n.blur(); }, onblur: () => { const v = n.value.trim(); if (v !== val) { val = v; save(v); saveList(l); } } }); return n; };
  let tm; const fit = () => { text.style.height = 'auto'; text.style.height = text.scrollHeight + 'px'; };
  const text = el('textarea', { class: 'hand text', value: l.desc || '', maxLength: 4000, rows: 1, placeholder: '여기를 눌러서 편지를 써 봐.', 'aria-label': '편지 글', oninput: () => { l.desc = text.value.replace(/\s+$/, ''); fit(); clearTimeout(tm); tm = setTimeout(() => saveList(l), 400); }, onblur: () => refreshList(l) });
  const ids = idsOf(l.id), play = (id = null) => { if (!ids.length) { closeSheet(); show(l.id); return toast('이 플리에 노래를 먼저 담아 줘.'); } closeSheet(); show(l.id); S.from = l.id; if (S.shuffle) remix(id || undefined); drawBands(); playTrack(id || queue()[0]); scrollTo({ top: 0, behavior: 'smooth' }); };
  const songs = ids.map(id => { const t = S.tracks.get(id); return el('li', {}, el('button', { onclick: () => play(id) }, el('span', {}, t.title), t.artist ? el('i', { class: t.artist.length < 13 ? 'short' : '' }, t.artist) : null)); });
  const word = nameBox(l, 'word'), chip = (ic, label, fn, cls) => el('button', { class: 'chip ' + cls, 'aria-label': label, onclick: fn }, icon(ic));
  const page = paperBox(e, 'page', bowTag(e), el('p', { class: 'date' }, evening(l)), word, line('to', toOf(l), '받는 이', v => { l.to = v; }), text, line('from', fromOf(l), '보내는 이', v => { l.from = v; }),
    el('div', { class: 'orn', 'aria-hidden': 'true' }, icon('star')), songs.length ? el('ol', { class: 'songs' }, ...songs) : null, el('button', { class: 'listen', onclick: () => play() }, icon('play', 's'), '이 판 듣기'));
  page.style.setProperty('--tint', tint);
  openSheet(chip('down', '뒤로', () => goBack(back), 'back'), chip('more', '더 보기', () => letterMore(l, again), 'more'), page); sheet.classList.add('letter');
  clothOf(e.cloth).then(c => { if (page.isConnected) { sheet.style.setProperty('--cloth', `url("${c.src}")`); sheet.style.setProperty('--cs', c.im.width * c.w * e.zoom + 'px'); } }).catch(() => {});
  requestAnimationFrame(fit); document.fonts.ready.then(fit);
}

/* ───────── 봉투와 편지지 꾸미기 ───────── */
/* 사진 무늬가 이어지게: 처음과 가장 비슷한 자리에서 자르고, 그림을 피해 구불구불하게 이어 붙임 */
function joinSides(full) {
  const w = full.width, h = full.height, q = Math.min(1, 320 / Math.max(w, h)), sw = Math.max(32, Math.round(w * q)), sh = Math.max(32, Math.round(h * q)), b = Math.max(8, Math.round(sw * .15));
  const s = el('canvas', { width: sw, height: sh }), y = s.getContext('2d', { willReadFrequently: true }); y.imageSmoothingQuality = 'high'; y.drawImage(full, 0, 0, sw, sh); const p = y.getImageData(0, 0, sw, sh).data;
  const gap = (d, i, j) => { const A = (j * sw + i) * 4, B = A + d * 4; return Math.abs(p[A] - p[B]) + Math.abs(p[A + 1] - p[B + 1]) + Math.abs(p[A + 2] - p[B + 2]); };
  let D = sw - b, best = Infinity;
  for (let d = Math.round(sw * .45); d <= sw - b; d++) { let e = 0; for (let j = 0; j < sh; j += 2) for (let i = 0; i < b; i++) e += Math.min(150, gap(d, i, j)); e *= 1 + .6 * (1 - d / sw); if (e < best) { best = e; D = d; } }
  // 두 조각이 가장 비슷한 곳만 골라 내려가는 길. 두 바퀴 돌려서 위아래 끝도 맞춤
  const R = sh * 2, cost = new Float32Array(R * b), from = new Int8Array(R * b);
  for (let j = 0; j < R; j++) for (let i = 0; i < b; i++) {
    let m = j ? Infinity : 0; if (j) for (const t of [0, -1, 1]) if (i + t >= 0 && i + t < b && cost[(j - 1) * b + i + t] < m) { m = cost[(j - 1) * b + i + t]; from[j * b + i] = t; }
    const g = gap(D, i, j % sh); cost[j * b + i] = m + g * g / 60 + (i < 2 || i > b - 3 ? 400 : 0);
  }
  const path = new Float32Array(R); let at = 0; for (let i = 1; i < b; i++) if (cost[(R - 1) * b + i] < cost[(R - 1) * b + at]) at = i; for (let j = R - 1; j >= 0; j--) { path[j] = at; at += from[j * b + at]; }
  const TW = Math.round(D / sw * w), o = el('canvas', { width: TW, height: h }), z = o.getContext('2d'), lay = el('canvas', { width: TW, height: h }), v = lay.getContext('2d'), half = sh >> 1, slip = path[half + sh - 1] - path[half];
  for (let Y = 0; Y < h; Y++) {
    const J = Math.min(sh - 1, Y / h * sh), k = J < half ? J + sh : J, j0 = Math.min(R - 1, Math.floor(k)), a = path[j0] - slip * ((k - half) / sh - .5), X = Math.min(w - TW - 3, (a + .5) / sw * w), g = v.createLinearGradient(X - 3, 0, X + 3, 0);
    g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); v.fillStyle = g; v.fillRect(0, Y, X + 3, 1);
  }
  v.globalCompositeOperation = 'source-in'; v.drawImage(full, -TW, 0); z.drawImage(full, 0, 0); z.drawImage(lay, 0, 0); return o;
}
const lay = c => { const o = el('canvas', { width: c.height, height: c.width }), x = o.getContext('2d'); x.setTransform(0, 1, 1, 0, 0, 0); x.drawImage(c, 0, 0); return o; };
function seamless(im) {
  const k = Math.min(1, 1100 / Math.max(im.width, im.height)), c = el('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  return { tile: lay(joinSides(lay(joinSides(c)))), wide: c.width };
}
async function envelopeDress(l, back) {
  const e = envOf(l), own = await DB.get('kv', 'cloths').catch(() => null) || [], cv = el('canvas', { width: 370 * sharp(), height: 266 * sharp(), class: 'envcv' }), preview = el('div', { class: 'preview' }, cv); let due = 0;
  const draw = () => { if (!due) due = requestAnimationFrame(() => { due = 0; drawEnvelope(cv, e).catch(() => {}); }); };
  const press = (b, live) => { for (const n of b.parentNode.querySelectorAll('button')) n.setAttribute('aria-pressed', n === b); if (!live) melt(cv); };
  const row = (name, ...k) => el('div', { class: 'line', role: 'group', 'aria-label': name }, el('span', {}, name), ...k);
  const swatch = (id, name, src) => { const b = el('button', { class: 'swatch', 'aria-label': name, 'aria-pressed': String(e.cloth === id), onclick: () => { e.cloth = id; press(b); draw(); tidy(); } }); b.style.backgroundImage = `url("${src}")`; return b; };
  const swatches = el('div', { class: 'swatches' }, el('button', { class: 'add', onclick: () => { const f = $('#pic'); f.value = ''; f.onchange = async () => {
    const file = f.files[0]; if (!file) return; const u = URL.createObjectURL(file);
    try { // 캔버스에 다시 그려서 저장하니까 사진에 붙은 위치 정보는 여기서 사라짐
      const { tile, wide } = seamless(await imageFrom(u)), src = tile.toDataURL('image/jpeg', .9), id = uid(); await DB.put('covers', { src, wide }, 'cloth-' + id); own.unshift(id); await DB.put('kv', own, 'cloths');
      ownCloths.set(id, { im: await imageFrom(src), src, wide }); const b = swatch(id, '넣은 사진', src); swatches.children[0].after(b); e.zoom = 1; size.value = 0; home(); b.click(); b.scrollIntoView({ block: 'nearest', inline: 'center' });
    } catch { toast('이 사진은 못 넣었어. 다른 사진으로 해 봐.'); } finally { URL.revokeObjectURL(u); }
  }; f.click(); } }, icon('picture'), el('small', {}, '사진')));
  for (const id of own) { const c = await clothOf(id); if (ownCloths.has(id)) swatches.append(swatch(id, '넣은 사진', c.src)); }
  for (const [id, n] of CLOTHS) swatches.append(swatch(id, n, `img/eve-cloth-${id}.webp`));
  const size = el('input', { type: 'range', min: -130, max: 130, value: Math.round(Math.log2(e.zoom) * 100), 'aria-label': '무늬 크기', oninput: () => { if (Math.abs(size.value) < 10) size.value = 0; e.zoom = 2 ** (size.value / 100); home(); draw(); } }), home = () => size.classList.toggle('home', +size.value === 0); home(); // 처음 크기 가까이 가면 딱 붙음
  const drop = el('button', { class: 'txt', onclick: async () => {
    const id = e.cloth; if (S.lists.some(x => x !== l && x.env?.cloth === id)) return toast('다른 편지가 쓰고 있는 사진이야.');
    own.splice(own.indexOf(id), 1); await DB.put('kv', own, 'cloths').catch(() => {}); await DB.del('covers', 'cloth-' + id).catch(() => {}); ownCloths.delete(id); const c = envOf({ eve: l.eve }).cloth; if (l.env?.cloth === id) { l.env = { ...l.env, cloth: c }; saveList(l); }
    swatches.querySelector('[aria-pressed=true]')?.remove(); swatches.querySelector(`[aria-label="${CLOTHS.find(x => x[0] === c)[1]}"]`).click();
  } }, '사진 빼기');
  const dots = (key, cols, make) => cols.map(c => { const b = el('button', { class: 'pick', 'aria-label': '색 ' + c, 'aria-pressed': String(e[key] === c), onclick: () => { e[key] = c; press(b); draw(); if (board?.key === key) shut(); } }, make(c)); return b; }).concat(free(key, cols, make));
  /* 스펙트럼에서 고르기: 가로는 색, 세로는 밝기, 아래 막대는 선명도 */
  let board = null; const shut = next => { if (!next && sheetIn.classList.contains('mixing')) flip(cv, () => sheetIn.classList.remove('mixing')); if (board) foldAway(board.el); board?.own.setAttribute('aria-expanded', 'false'); board = null; };
  const mixer = (key, line, own, make) => {
    if (board?.key === key) return shut(); shut(true);
    let [h, s, l] = toHsl(e[key]), due2 = 0; const knob = el('i'), field = el('div', { class: 'field', tabIndex: 0, role: 'slider', 'aria-label': '색과 밝기' }, knob), sat = el('input', { type: 'range', min: 0, max: 100, value: Math.round(s * 100), 'aria-label': '선명도', oninput: () => { s = sat.value / 100; put(); } });
    const lo = .07, hi = .95, put = () => {
      const c = fromHsl(h, s, l); e[key] = c; knob.style.left = h / 3.6 + '%'; knob.style.top = (1 - l) * 100 + '%'; knob.style.background = c; field.style.setProperty('--s', Math.round(s * 100) + '%'); sat.style.setProperty('--a', fromHsl(h, 0, l)); sat.style.setProperty('--b', fromHsl(h, 1, l)); field.setAttribute('aria-valuetext', c);
      press(own, true); draw(); if (!due2) due2 = requestAnimationFrame(() => { due2 = 0; own.classList.add('mine'); own.replaceChildren(make(e[key])); });
    };
    const at = ev => { const b = field.getBoundingClientRect(); h = Math.min(359.9, Math.max(0, (ev.clientX - b.left) / b.width * 360)); l = Math.min(hi, Math.max(lo, 1 - (ev.clientY - b.top) / b.height)); put(); };
    field.addEventListener('pointerdown', ev => { field.setPointerCapture(ev.pointerId); if (s < .06) { s = .7; sat.value = 70; } at(ev); }); field.addEventListener('pointermove', ev => { if (field.hasPointerCapture(ev.pointerId)) at(ev); });
    field.addEventListener('keydown', ev => { const d = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, .02], ArrowDown: [0, -.02] }[ev.key]; if (!d) return; ev.preventDefault(); h = (h + d[0] + 360) % 360; l = Math.min(hi, Math.max(lo, l + d[1])); put(); });
    const box = el('div', { class: 'mixer' }, field, el('label', {}, el('span', {}, '선명도'), sat)); line.after(box); board = { key, el: box, own }; own.setAttribute('aria-expanded', 'true'); if (!sheetIn.classList.contains('mixing')) flip(cv, () => sheetIn.classList.add('mixing')); put(); unfoldIn(box); requestAnimationFrame(() => line.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' }));
  };
  const free = (key, cols, make) => { const mine = !cols.includes(e[key]), b = el('button', { class: 'pick free' + (mine ? ' mine' : ''), 'aria-label': '색 직접 고르기', 'aria-expanded': 'false', 'aria-pressed': String(mine), onclick: () => mixer(key, b.parentNode, b, make) }, mine ? make(e[key]) : null); return b; };
  const thumb = (fn, w, h, sx, sy, sw, sh) => c => { const t = el('canvas', { width: w, height: h }); fn(c).then(i => { const x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, sx, sy, sw, sh, 0, 0, w, h); }).catch(() => {}); return t; };
  const trim = el('div', { class: 'line trio', role: 'group', 'aria-label': '장식' }, el('span', {}, '장식'), ...TRIMS.map(([k, n]) => { const b = el('button', { 'aria-pressed': String(e.trim === k), onclick: () => { e.trim = k; press(b); draw(); tidy(); } }, n); return b; }));
  const wax = row('봉인', ...dots('wax', WAXES, thumb(sealOf, 144, 144, 20, 20, 260, 260))), rib = row('리본', ...dots('ribbon', RIBBONS, thumb(bowOf, 164, 118, 8, 6, 494, 355))), pap = row('편지지', ...dots('paper', PAPERS, c => { const i = el('i'); i.style.background = c; return i; }));
  const tidy = () => { shut(); wax.hidden = e.trim === 'bow'; rib.hidden = e.trim === 'none'; drop.hidden = !own.includes(e.cloth); };
  openSheet(topbar('봉투 꾸미기', back), preview, el('div', { class: 'line wide' }, el('span', {}, '겉감'), swatches), el('div', { class: 'line zoomer' }, el('span', {}, '무늬'), icon('minus', 's'), size, icon('plus', 's'), drop), trim, wax, rib, pap,
    el('div', { class: 'btns stick' }, el('button', { class: 'ink', onclick: () => { l.env = e; saveList(l); goBack(back); toast('봉투 저장했어.'); } }, '저장')));
  sheet.classList.add('eve'); tidy(); draw();
}
