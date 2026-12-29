'use strict';
/* 플리 재킷, 설명, EVE 서랍.
   재킷 사진도 노래처럼 이 기기의 IndexedDB(covers 칸)에만 저장함.
   list-<플리 id>: 완성된 재킷, raw-<플리 id>: 다시 꾸밀 때 쓰는 원본과 자리 */

const jackets = new Map();
const LABELS = ['#d8400f', '#e39a2d', '#2f5d62', '#23304a', '#7a2e26', '#4a5a3c', '#e9dcc0', '#1b1a18'];
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); return (r * .299 + g * .587 + b * .114) / 255; };
const listOf = id => S.lists.find(x => x.id === id);

async function loadJackets() {
  await Promise.all(S.lists.map(async l => { const j = await DB.get('covers', 'list-' + l.id).catch(() => null); if (j) jackets.set(l.id, j); }));
}
function jacketSrc(id) {
  if (jackets.has(id)) return jackets.get(id).src;
  const first = S.tracks.get(idsOf(id)[0]);
  return first && covers.has(first.id) ? covers.get(first.id).src : patternOf({ title: nameOf(id) }).src;
}
/* 판 위에 올릴 그림: 플리에 라벨 색이나 재킷이 있으면 그걸, 없으면 노래 표지 */
const labelUrl = new Map();
function discPic(t) {
  const l = listOf(S.from);
  if (l?.label && !S.look) return labelPic(l);
  return l && jackets.has(l.id) ? jackets.get(l.id).src : artOf(t);
}
function labelPic(l) {
  const key = [l.label, l.name, l.eve, fontNow().id].join('|'); if (labelUrl.has(key)) return labelUrl.get(key);
  const N = 640, c = el('canvas', { width: N, height: N }), x = c.getContext('2d'), ink = lum(l.label) > .55 ? '#1b1a18' : '#f3ead8';
  x.fillStyle = l.label; x.fillRect(0, 0, N, N); x.strokeStyle = x.fillStyle = ink; x.globalAlpha = .85;
  x.lineWidth = 4; for (const r of [296, 92]) { x.beginPath(); x.arc(N / 2, N / 2, r, 0, 7); x.stroke(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  let px = 62; const f = () => { x.font = `700 ${px}px ${fontNow().fam},sans-serif`; }; f(); while (px > 26 && x.measureText(l.name).width > 430) { px -= 2; f(); }
  x.fillText(l.name, N / 2, 172, 430); x.font = `700 58px ${fontNow().fam},sans-serif`; x.fillText(String(l.eve || new Date(l.made).getFullYear()), N / 2, 476);
  const src = c.toDataURL('image/jpeg', .9); labelUrl.set(key, src); return src;
}

/* ───────── 플리 하나를 꺼내 보는 창. 이름과 설명은 그 자리에서 바로 고침 ───────── */
const topbar = (title, back, more) => el('div', { class: 'bar' }, back ? el('button', { class: 'round back', 'aria-label': '뒤로', onclick: back }, icon('down')) : null, el('h2', {}, title), more ? el('button', { class: 'round more', 'aria-label': '더 보기', onclick: more }, icon('more')) : null);
const sleeve = (src, cls = '', ...kids) => el('span', { class: 'jacket ' + cls }, el('img', { alt: '', src }), ...kids);
const yearTab = y => el('span', { class: 'year' }, String(y));

/* 줄 노트처럼 바로 쓰는 칸. 쓰는 대로 저장됨 */
function noteBox(l, rows, label) {
  let tm; const fit = () => { d.style.height = 'auto'; d.style.height = Math.max(rows * 34, d.scrollHeight) + 'px'; };
  const d = el('textarea', { class: 'lines', value: l.desc || '', maxLength: 600, rows, placeholder: '한마디 적어 두기', 'aria-label': label, oninput: () => { l.desc = d.value.replace(/\s+$/, ''); fit(); clearTimeout(tm); tm = setTimeout(() => saveList(l), 400); }, onblur: () => refreshList(l) });
  requestAnimationFrame(fit); return d;
}
function jacketSheet(l, back = listSheet) {
  const ids = idsOf(l.id), dur = ids.reduce((a, i) => a + (S.tracks.get(i).dur || 0), 0), again = () => jacketSheet(l, back);
  const name = el('input', { class: 'bigname', type: 'text', value: l.name, maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', 'aria-label': '플리 이름', onkeydown: e => { if (e.key === 'Enter') name.blur(); }, onblur: () => { const v = name.value.trim(); if (!v) { name.value = l.name; return; } if (v !== l.name) { l.name = v; saveList(l); refreshList(l); } } });
  const act = (ic, text, fn) => el('button', { class: 'act', onclick: fn }, el('span', {}, icon(ic)), text);
  openSheet(topbar('', back, () => listMore(l, again)),
    el('button', { class: 'big' + (l.eve ? ' filedup' : ''), 'aria-label': '재킷 꾸미기', onclick: () => dressSheet(l, again) }, sleeve(jacketSrc(l.id), '', l.eve ? yearTab(l.eve) : null)),
    name, el('p', { class: 'meta' }, ids.length ? `${ids.length}곡, ${longTime(dur)}` : '아직 담은 곡이 없어'), noteBox(l, 1, '플리 설명'),
    el('div', { class: 'acts' }, el('button', { class: 'ink', onclick: () => {
      closeSheet(); show(l.id); if (!ids.length) return toast('이 플리에 노래를 먼저 담아 줘.');
      S.from = l.id; if (S.shuffle) remix(); drawBands(); playTrack(queue()[0]); scrollTo({ top: 0, behavior: 'smooth' });
    } }, icon('play'), '이 판 듣기'), act('picture', '재킷', () => dressSheet(l, again)), act('drawer', 'EVE', () => slotSheet(l, again))));
}
function listMore(l, back) {
  openSheet(topbar(l.name, back), el('div', { class: 'opts' },
    l.eve ? opt('EVE에서 빼기', () => { delete l.eve; saveList(l); refreshList(l); toast(`「${l.name}」, 플리 칸으로 돌려놨어.`); jacketSheet(l); }) : null,
    opt('플리 지우기', () => confirmSheet(`「${l.name}」 플리를 지울까?`, '재킷과 설명은 지워지고 되돌릴 수 없어. 노래 파일은 모든 노래에 남아 있어.', '지우기', () => dropList(l)), { cls: 'bad' })));
}
async function dropList(l) {
  S.lists = S.lists.filter(x => x !== l); jackets.delete(l.id);
  for (const [s, k] of [['lists', l.id], ['covers', 'list-' + l.id], ['covers', 'raw-' + l.id]]) await DB.del(s, k).catch(() => {});
  if (S.from === l.id) S.from = 'all'; if (S.view === l.id) S.view = 'all';
  drawRows(); if (S.cur) drawStage(); saveState();
}
/* 이름, 재킷, 라벨이 바뀌면 판에도 바로 */
function refreshList(l) { drawRows(); const t = S.tracks.get(S.cur); if (t && S.from === l.id) { showPicture(t); mediaInfo(); } }

/* ───────── EVE: 해마다 이브에 고른 플리를 꽂아 두는 서랍 ───────── */
const eves = () => S.lists.filter(l => l.eve).sort((a, b) => a.eve - b.eve || a.made - b.made);
const drawerFront = () => el('span', { class: 'front' }, el('span', { class: 'plate' }, 'EVE'), el('span', { class: 'pull' }));
function drawerButton() {
  const e = eves().slice(-3);
  return el('button', { class: 'drawer', 'aria-label': `EVE 서랍, ${e.length ? eves().length + '장 꽂혀 있음' : '비어 있음'}`, onclick: eveSheet },
    el('span', { class: 'well' }, ...e.map((l, i) => filed(l, i, e.length))), drawerFront());
}
const filed = (l, i, n) => el('span', { class: 'filed t' + (n - 1 - i) % 3, style: `--k:${n - 1 - i}` }, yearTab(l.eve), el('img', { alt: '', src: jacketSrc(l.id) }));
function eveSheet() {
  const e = eves();
  const well = el('div', { class: 'well open' }, ...e.map((l, i) => {
    const b = el('button', { class: 'slot', 'aria-label': `${l.eve} ${l.name} 꺼내기`, onclick: () => { b.classList.add('up'); setTimeout(() => jacketSheet(l, eveSheet), matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 230); } }, filed(l, i, e.length));
    return b;
  }));
  openSheet(topbar('EVE', listSheet), el('div', { class: 'chest' + (e.length ? '' : ' none') }, well, drawerFront()),
    e.length ? el('ol', { class: 'years' }, ...[...e].reverse().map(l => el('li', {}, el('button', { onclick: () => jacketSheet(l, eveSheet) }, el('b', {}, String(l.eve)), el('span', {}, el('strong', {}, l.name), l.desc ? el('i', {}, l.desc) : null)))))
      : el('p', { class: 'sub mid' }, '매년 이브에 고른 플리를 그해 연도를 붙여서 꽂아 두는 서랍이야.'),
    buttons(el('button', { class: e.length ? 'ghost' : 'ink', onclick: chooseForEve }, '플리 꽂기')));
}
function chooseForEve() {
  const ls = S.lists.filter(l => !l.eve);
  openSheet(topbar('어느 플리를 꽂을까?', eveSheet), el('div', { class: 'opts' }, ...ls.map(l => opt(l.name, () => slotSheet(l, chooseForEve), { right: `${idsOf(l.id).length}곡` }))),
    buttons(el('button', { class: 'ghost', onclick: () => newList(l => { show(l.id); slotSheet(l, eveSheet); }) }, '새 플리')));
}
/* 연도는 라디오 돌리듯 맞추고, 재킷을 서랍에 넣음 */
function slotSheet(l, back) {
  const now = new Date(), hi = now.getFullYear() + 1, lo = Math.min(1990, l.eve || 1990), STEP = 64; let y = l.eve || now.getFullYear() - (now.getMonth() < 11 ? 1 : 0);
  const tab = yearTab(y), dial = el('div', { class: 'dial', tabIndex: 0, role: 'slider', 'aria-label': '연도', 'aria-valuemin': lo, 'aria-valuemax': hi });
  const set = v => { y = Math.max(lo, Math.min(hi, v)); tab.textContent = y; dial.setAttribute('aria-valuenow', y); if (v > hi) dial.scrollTo({ left: (hi - lo) * STEP }); for (const n of dial.children) n.classList.toggle('on', +n.dataset.y === y); };
  const turn = v => dial.scrollTo({ left: (v - lo) * STEP, behavior: 'smooth' });
  for (let v = lo; v <= hi; v++) dial.append(el('span', { 'data-y': v, onclick: () => turn(v) }, String(v)));
  for (let i = 0; i < 4; i++) dial.append(el('span', { class: 'pad' }));
  dial.addEventListener('scroll', () => set(lo + Math.round(dial.scrollLeft / STEP)), { passive: true });
  dial.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (d) { e.preventDefault(); turn(y + d); } });
  let done = false; const card = el('span', { class: 'filed' }, tab, el('img', { alt: '', src: jacketSrc(l.id) }));
  const put = () => {
    if (done) return; done = true; l.eve = y; saveList(l); refreshList(l); box.classList.add('in');
    setTimeout(eveSheet, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 520);
  };
  const box = el('button', { class: 'putin', 'aria-label': `「${l.name}」 EVE에 꽂기`, onclick: put }, el('span', { class: 'well' }, card), el('span', { class: 'front' }, el('span', { class: 'plate' }, 'EVE'), el('span', { class: 'go' }, l.eve ? '눌러서 다시 꽂기' : '눌러서 꽂기')));
  openSheet(topbar(l.name, back), el('div', { class: 'dialbox' }, dial), noteBox(l, 2, '플리 설명'), box);
  set(y); dial.scrollLeft = (y - lo) * STEP;
}

/* ───────── 재킷 꾸미기 ───────── */
const TONES = [['none', '그대로'], ['fade', '빛바램'], ['mono', '흑백'], ['duo', '두 색']], WORDS = [['none', '없음'], ['top', '위'], ['bottom', '아래']];
function paintJacket(c, st, im) {
  const N = c.width, x = c.getContext('2d', { willReadFrequently: true }), k = N / Math.min(im.width, im.height) * st.z, w = im.width * k, h = im.height * k;
  st.x = Math.min(Math.max(st.x, .5 - (w / N - 1) / 2), .5 + (w / N - 1) / 2); st.y = Math.min(Math.max(st.y, .5 - (h / N - 1) / 2), .5 + (h / N - 1) / 2);
  x.imageSmoothingQuality = 'high'; x.drawImage(im, st.x * N - w / 2, st.y * N - h / 2, w, h);
  if (st.tone !== 'none') {
    const D = x.getImageData(0, 0, N, N), p = D.data, hex = v => [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)), lo = hex(st.label && lum(st.label) < .5 ? st.label : '#23304a').map(v => v * .72), hi = [243, 228, 201];
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], g = p[i + 1], b = p[i + 2], v = r * .299 + g * .587 + b * .114;
      if (st.tone === 'mono') { const q = v / 255, t = q * q * (3 - 2 * q) * .55 + q * .45; p[i] = 18 + t * 230; p[i + 1] = 17 + t * 226; p[i + 2] = 16 + t * 216; }
      else if (st.tone === 'duo') { const q = Math.min(1, Math.max(0, (v / 255 - .06) * 1.14)); p[i] = lo[0] + (hi[0] - lo[0]) * q; p[i + 1] = lo[1] + (hi[1] - lo[1]) * q; p[i + 2] = lo[2] + (hi[2] - lo[2]) * q; }
      else { p[i] = 40 + (r * .74 + v * .26) * .815; p[i + 1] = 33 + (g * .74 + v * .26) * .80; p[i + 2] = 34 + (b * .74 + v * .26) * .66; }
    }
    x.putImageData(D, 0, 0);
    if (st.tone === 'fade') { // 오래 꽂아 둔 재킷에 생기는 판 자국
      x.save(); x.globalCompositeOperation = 'soft-light'; for (const [r, w, a] of [[.468, .012, .5], [.455, .03, .22], [.17, .008, .28]]) { x.beginPath(); x.arc(N / 2, N / 2, r * N, 0, 7); x.lineWidth = w * N; x.strokeStyle = `rgba(255,250,235,${a})`; x.stroke(); } x.restore();
    }
  }
  if (st.words !== 'none' && st.name) {
    // 사진이 복잡하거나 어두우면 글씨 뒤를 살짝 어둡게 눌러 줌
    const m = N * .062, up = st.words === 'top', y0 = up ? 0 : Math.round(N * .74), a = x.getImageData(0, y0, N, Math.round(N * .26)).data; let v = 0, w2 = 0, n = 0; for (let i = 0; i < a.length; i += 64) { const q = a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114; v += q; w2 += q * q; n++; }
    v /= n; const calm = v > 160 && Math.sqrt(w2 / n - v * v) < 30;
    if (!calm) { const g = x.createLinearGradient(0, up ? 0 : N, 0, up ? N * .42 : N * .58); for (const [t, o] of [[0, .62], [.35, .46], [.7, .16], [1, 0]]) g.addColorStop(t, `rgba(20,17,14,${o})`); x.fillStyle = g; x.fillRect(0, up ? 0 : N * .58, N, N * .42); }
    x.fillStyle = calm ? '#1b1a18' : '#f6efe0'; x.textAlign = 'left'; let px = N * .118; const f = () => { x.font = `700 ${px}px ${fontNow().fam},sans-serif`; }; f(); while (px > N * .05 && x.measureText(st.name).width > N - m * 2) { px *= .96; f(); }
    x.textBaseline = st.words === 'top' ? 'top' : 'alphabetic'; x.fillText(st.name, m - px * .04, st.words === 'top' ? m : N - m, N - m * 2);
  }
}
const imageFrom = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
async function dressSheet(l, back) {
  const raw = await DB.get('covers', 'raw-' + l.id).catch(() => null), first = S.tracks.get(idsOf(l.id)[0]);
  const st = { x: .5, y: .5, z: 1, tone: 'none', words: 'none', ...raw, name: l.name, label: l.label || null };
  let im, src = raw?.src || null, seed = raw?.seed ?? (first && covers.has(first.id) ? null : seedOf(nameOf(l.id)));
  try { im = src ? await imageFrom(src) : seed !== null ? pattern(seed) : await imageFrom(covers.get(first.id).src); } catch { im = pattern(seed = seedOf(l.name)); src = null; }
  await fontReady(fontNow());
  const cv = el('canvas', { width: 720, height: 720, 'aria-label': '재킷 미리 보기. 끌어서 자리 옮기기' }), disc = el('span', { class: 'jacket' }, cv);
  let due = 0; const draw = () => { if (!due) due = requestAnimationFrame(() => { due = 0; paintJacket(cv, st, im); zoom.value = Math.round(Math.log2(st.z) * 100); disc.style.setProperty('--label', st.label || '#2b2926'); }); };
  const zoom = el('input', { type: 'range', min: 0, max: 230, value: 0, 'aria-label': '사진 크기', oninput: () => { st.z = 2 ** (zoom.value / 100); draw(); } });
  /* 한 손가락은 옮기기, 두 손가락은 키우기 */
  const on = new Map(); let gap = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
  cv.addEventListener('pointermove', e => {
    const o = on.get(e.pointerId); if (!o) return; const W = cv.clientWidth; st.x += (e.clientX - o[0]) / W / on.size; st.y += (e.clientY - o[1]) / W / on.size; on.set(e.pointerId, [e.clientX, e.clientY]);
    if (on.size === 2) { const [a, b] = [...on.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) st.z = Math.min(4.9, Math.max(1, st.z * g / gap)); gap = g; }
    draw();
  });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, e => { on.delete(e.pointerId); gap = 0; });
  const fresh = (i, s, sd) => { im = i; src = s; seed = sd; st.x = st.y = .5; st.z = 1; draw(); };
  const choose = () => {
    const f = $('#pic'); f.value = ''; f.onchange = async () => {
      const file = f.files[0]; if (!file) return; const u = URL.createObjectURL(file);
      try { // 줄여서 다시 그리니까 사진에 붙은 위치 정보 같은 건 여기서 사라짐
        const i = await imageFrom(u), k = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)), c = el('canvas', { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) });
        c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const s = c.toDataURL('image/jpeg', .9); fresh(await imageFrom(s), s, null);
      } catch { toast('이 사진은 못 열었어. 다른 사진으로 해 봐.'); } finally { URL.revokeObjectURL(u); }
    }; f.click();
  };
  const seg = (name, key, items) => el('div', { class: 'seg', role: 'group', 'aria-label': name, style: `--n:${items.length}` }, el('span', {}, name), ...items.map(([k, n]) => el('button', { type: 'button', 'aria-pressed': String(st[key] === k), onclick: e => { st[key] = k; for (const b of e.currentTarget.parentNode.querySelectorAll('button')) b.setAttribute('aria-pressed', b === e.currentTarget); draw(); } }, n)));
  const dot = c => el('button', { type: 'button', class: 'dot' + (c ? '' : ' pic'), style: c ? `--c:${c}` : `--c:#b9b2a4`, 'aria-label': c ? '라벨 색 ' + c : '라벨에 표지 그대로', 'aria-pressed': String(st.label === c), onclick: e => { st.label = c; for (const b of e.currentTarget.parentNode.querySelectorAll('button')) b.setAttribute('aria-pressed', b === e.currentTarget); draw(); } });
  const save = async () => {
    cancelAnimationFrame(due); const c = el('canvas', { width: 900, height: 900 }); paintJacket(c, st, im); const j = { src: c.toDataURL('image/jpeg', .88) }, keep = { x: st.x, y: st.y, z: st.z, tone: st.tone, words: st.words, src, seed };
    if (!src && seed === null) keep.src = covers.get(first.id).src;
    try { await DB.put('covers', j, 'list-' + l.id); await DB.put('covers', keep, 'raw-' + l.id); } catch { return toast('재킷을 저장하지 못했어. 폰 저장 공간을 확인해 줘.'); }
    jackets.set(l.id, j); if (st.label) l.label = st.label; else delete l.label; await saveList(l); refreshList(l); back(); toast('재킷 저장했어.');
  };
  openSheet(topbar('재킷 꾸미기', back), el('div', { class: 'dress' }, disc), el('div', { class: 'zoom' }, icon('minus', 's'), zoom, icon('plus', 's')),
    el('div', { class: 'btns two' }, el('button', { class: 'ghost', onclick: choose }, '사진 고르기'), el('button', { class: 'ghost', onclick: () => { const s = seedOf(uid()); fresh(pattern(s), null, s); } }, '무늬 넣기')),
    seg('색감', 'tone', TONES), seg('이름', 'words', WORDS), el('div', { class: 'dots', role: 'group', 'aria-label': '판 라벨 색' }, el('span', {}, '라벨'), dot(null), ...LABELS.map(dot)),
    el('div', { class: 'btns stick' }, ...[jackets.has(l.id) || l.label ? el('button', { class: 'ghost', onclick: async () => { for (const k of ['list-', 'raw-']) await DB.del('covers', k + l.id).catch(() => {}); jackets.delete(l.id); delete l.label; saveList(l); refreshList(l); back(); toast('원래 재킷으로 돌려놨어.'); } }, '처음으로') : null, el('button', { class: 'ink', onclick: save }, '저장')].filter(Boolean)));
  draw();
}
