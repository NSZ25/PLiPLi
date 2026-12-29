'use strict';
/* 속지: 플리 재킷 뒷면, 그리고 재킷 안에 든 책. 노래를 들으면서 쓴 글이 한 장씩 꽂힘. EVE에는 없음(편지는 letter.js).
   글 하나 = kv 칸 note-<id>. 지운 글은 gone에 지운 때가 적힌 채 한 달 남아 있음. 직접 넣은 종이 사진 = covers 칸 paper-<id>, 목록은 kv 칸 papers. 전부 이 기기 안에만 있음 */

const notes = new Map();
let pen = { paper: 'black', tf: 'memo', bf: 'memo', size: 1, align: 'center', count: 0 }, ownPapers = [];
const paperPics = new Map(); // 직접 넣은 종이: { src, dark }
const SIZES = [16, 17, 18.5, 20.5, 23, 26];
const MEMO = { id: 'memo', name: 'KoPub바탕', fam: 'Memo,MemoMore,AppleMyungjo,serif', load: ['Memo'] };
const penFonts = () => [MEMO, ...FONTS, ...ownFonts], penFont = id => penFonts().find(f => f.id === id) || MEMO;
/* 재킷 뒷면과 책 차례의 글꼴: 기본일 때는 바탕, 글꼴을 고르면 그 글꼴 */
const bookFam = () => (S.font === 'base' ? MEMO : fontNow()).fam;

async function loadNotes() {
  const keys = (await DB.keys('kv').catch(() => [])).filter(k => String(k).startsWith('note-'));
  await Promise.all(keys.map(async k => { const n = await DB.get('kv', k).catch(() => null); if (n) notes.set(n.id, n); }));
  for (const n of gonePages()) if (Date.now() - n.gone > KEEP) dropNote(n);
  Object.assign(pen, await DB.get('kv', 'pen').catch(() => null)); ownPapers = await DB.get('kv', 'papers').catch(() => null) || [];
  await Promise.all(ownPapers.map(async id => { const p = await DB.get('covers', 'paper-' + id).catch(() => null); if (p) paperPics.set(id, p); })); ownPapers = ownPapers.filter(id => paperPics.has(id));
}
const blank = n => !(n.title + n.text + n.src).trim();
const byAge = (a, b) => a.at - b.at;
const KEEP = 30 * 864e5, live = () => [...notes.values()].filter(n => !n.gone), gonePages = () => [...notes.values()].filter(n => n.gone).sort((a, b) => b.gone - a.gone);
const pagesOf = l => live().filter(n => n.list === l.id).sort(byAge);
/* 모든 글: 플리 순서대로, 플리 없이 쓴 글은 맨 뒤 */
const homeOf = n => S.lists.find(l => l.id === n.list) || null;
const allPages = () => { const at = n => { const i = S.lists.findIndex(l => l.id === n.list); return i < 0 ? 1e9 : i; }; return live().sort((a, b) => at(a) - at(b) || byAge(a, b)); };
const saveNote = n => blank(n) ? Promise.resolve() : DB.put('kv', { ...n }, 'note-' + n.id).catch(() => toast('글을 저장하지 못했어. 폰 저장 공간을 확인해 줘.'));
const dropNote = n => { notes.delete(n.id); return DB.del('kv', 'note-' + n.id).catch(() => {}); };
const keepPen = () => DB.put('kv', { ...pen }, 'pen').catch(() => {});
/* 플리를 지워도 글은 남음 */
const freeNotes = l => { for (const n of [...notes.values()]) if (n.list === l.id) { n.list = null; saveNote(n); } };
const dayText = t => { const d = new Date(t), h = d.getHours(), y = d.getFullYear(); return `${y === new Date().getFullYear() ? '' : y + '년 '}${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`; };
const headOf = n => n.title.trim() || n.text.trim().split('\n')[0].slice(0, 24) || n.src.trim() || '빈 종이';

/* ───────── 재킷 뒷면 ───────── */
/* 앞면 그림에서 어울리는 색을 뽑음 */
const tones = new Map();
async function tonesOf(src) {
  if (tones.has(src)) return tones.get(src);
  const N = 56, c = el('canvas', { width: N, height: N }), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(await imageFrom(src), 0, 0, N, N); const D = x.getImageData(0, 0, N, N).data, bins = new Map();
  for (let i = 0; i < D.length; i += 4) { const k = (D[i] >> 4) << 8 | (D[i + 1] >> 4) << 4 | D[i + 2] >> 4, b = bins.get(k) || [0, 0, 0, 0]; b[0] += D[i]; b[1] += D[i + 1]; b[2] += D[i + 2]; b[3]++; bins.set(k, b); }
  // 많이 쓰인 색부터, 이미 고른 색과 충분히 다른 것만. 또렷한 색은 조금 더 쳐 줌
  const all = [...bins.values()].map(b => { const k = [0, 1, 2].map(i => b[i] / b[3]); return { k, n: b[3], w: b[3] * (.45 + (Math.max(...k) - Math.min(...k)) / 150) }; }).sort((a, b) => b.w - a.w), got = [];
  for (const far of [78, 54, 36, 24]) for (const o of all) { if (got.length === 5) break; if (o.n > 2 && got.every(p => Math.hypot(...p.k.map((v, i) => v - o.k[i])) > far)) got.push(o); }
  for (const g of got) g.c = '#' + g.k.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const deepOnes = got.filter(o => lum(o.c) < .62), main = (deepOnes[0] || got[0]).c, r = { cols: got.sort((a, b) => lum(a.c) - lum(b.c)).map(o => o.c), main }; tones.set(src, r); return r;
}
const inkOn = c => lum(c) > .55 ? '#2a2620' : '#f3ede2';

/* 앞면 버튼과 뒷면을 한 자리에 겹쳐 두고, 누르면 뒤집음 */
function turner(l, side, open) {
  const src = jacketSrc(l.id), count = pagesOf(l).length;
  const front = el('button', { class: 'fr', 'aria-label': '재킷 뒤집기', onclick: () => flip(1) }, sleeve(src));
  const name = el('input', { class: 'bt', type: 'text', value: l.name, maxLength: 60, autocomplete: 'off', enterKeyHint: 'done', 'aria-label': '플리 이름', onkeydown: e => { if (e.key === 'Enter') name.blur(); }, onblur: () => { const v = name.value.trim(); if (!v) { name.value = l.name; return; } if (v !== l.name) { l.name = v; saveList(l); refreshList(l); const big = sheetIn.querySelector('.bigname'); if (big) big.value = v; } } });
  let tm; const fit = () => { text.style.height = 'auto'; text.style.height = text.scrollHeight + 'px'; };
  const text = el('textarea', { class: 'bd', value: l.desc || '', maxLength: 600, rows: 1, placeholder: '한마디 적어 두기', 'aria-label': '플리 설명', oninput: () => { l.desc = text.value.replace(/\s+$/, ''); fit(); clearTimeout(tm); tm = setTimeout(() => saveList(l), 400); }, onblur: () => refreshList(l) });
  let typing = false; const bk = el('div', { class: 'bk', onpointerdown: () => { typing = bk.contains(document.activeElement); }, onclick: e => { if (!e.target.closest('input,textarea') && !typing) flip(0); } }, name, text);
  const leaves = count ? [el('i', { class: 'lf' }), el('i', { class: 'lf' })] : [], box = el('div', { class: 'turner' }, ...leaves, front, bk); box.style.setProperty('--book', bookFam());

  /* 색: 앞면에서 뽑은 색들 + 직접 고르기 */
  let tm2, board = null; const dots = el('div', { class: 'tones', role: 'group', 'aria-label': '뒷면 색' });
  const paint = c => { bk.style.setProperty('--c', c); bk.style.setProperty('--t', inkOn(c)); };
  const put = c => { l.back = c; paint(c); clearTimeout(tm2); tm2 = setTimeout(() => saveList(l), 300); for (const d of dots.children) d.setAttribute('aria-pressed', String(d.dataset.c === c || (!d.dataset.c && ![...dots.children].some(o => o.dataset.c === c)))); };
  const strips = () => {
    if (board) { const b = board; board = null; wheel.setAttribute('aria-expanded', 'false'); return foldAway(b); }
    let [h, s, v] = toHsl(l.back || bk.style.getPropertyValue('--c').trim());
    const mk = (label, max, val, on) => el('input', { type: 'range', min: 0, max, value: val, 'aria-label': label, oninput: e => { on(+e.target.value); go2(); } });
    const a = mk('색', 359, h, x => { h = x; if (s < .06) { s = .4; c.value = 40; } }), b = mk('밝기', 100, v * 100, x => { v = Math.min(.97, Math.max(.03, x / 100)); }), c = mk('선명도', 100, s * 100, x => { s = x / 100; });
    const tint = () => { const S2 = Math.max(.3, s), V = Math.min(.62, Math.max(.36, v)); a.style.setProperty('--tr', `linear-gradient(90deg,${[0, 60, 120, 180, 240, 300, 359].map(x => fromHsl(x, S2, V)).join(',')})`); b.style.setProperty('--tr', `linear-gradient(90deg,${[.03, .5, .97].map(x => fromHsl(h, s, x)).join(',')})`); c.style.setProperty('--tr', `linear-gradient(90deg,${fromHsl(h, 0, v)},${fromHsl(h, 1, v)})`); board?.style.setProperty('--now', fromHsl(h, s, v)); };
    const go2 = () => { put(fromHsl(h, s, v)); tint(); };
    board = el('div', { class: 'strips' }, a, b, c); dots.after(board); tint(); unfoldIn(board); wheel.setAttribute('aria-expanded', 'true');
  };
  const wheel = el('button', { class: 'tone wheel', 'aria-label': '색 직접 고르기', 'aria-expanded': 'false', 'aria-pressed': 'false', onclick: strips }); dots.append(wheel);
  paint(l.back || l.label || '#3a3631');
  tonesOf(src).then(({ cols, main }) => { dots.prepend(...cols.map(c => { const b = el('button', { class: 'tone', 'data-c': c, 'aria-label': '색 ' + c, onclick: () => put(c) }); b.style.setProperty('--c', c); return b; })); const c = l.back || main; paint(c); for (const d of dots.children) d.setAttribute('aria-pressed', String(d.dataset.c === c || (!d.dataset.c && !cols.includes(c)))); }).catch(() => {});
  const under = el('div', { class: 'backside' }, dots, el('button', { class: 'pull', onclick: () => open(bk) }, '속지 꺼내기', count ? el('small', {}, count + '장') : null));

  let busy = false, now = side; const P = 'perspective(1500px) ';
  const rest = () => { box.classList.toggle('is-back', !!now); front.inert = !!now; bk.inert = under.inert = !now; box.parentNode?.querySelector('.frontside')?.toggleAttribute('inert', !!now); under.classList.toggle('on', !!now); box.parentNode?.querySelector('.frontside')?.classList.toggle('on', !now); if (now) requestAnimationFrame(fit); };
  async function flip(to) {
    if (busy || to === now) return; busy = true; if (bk.contains(document.activeElement)) document.activeElement.blur(); if (!S.flipped) { S.flipped = 1; saveState(); }
    if (!to && board) strips(); now = to; box.classList.add('turning'); rest(); const o = { duration: 780, easing: 'cubic-bezier(.5,.05,.15,1)', fill: 'both' }, s = to ? 1 : -1;
    const run = [glide(front, [{ transform: P + `rotateY(${to ? 0 : -180}deg)` }, { transform: P + `rotateY(${to ? -180 : 0}deg)` }], o), glide(bk, [{ transform: P + `rotateY(${to ? 180 : 0}deg)` }, { transform: P + `rotateY(${to ? 0 : 180}deg)` }], o)].filter(Boolean);
    await Promise.allSettled(run.map(a => a.finished)); box.classList.remove('turning'); for (const a of run) a.cancel(); busy = false;
  }
  box.classList.toggle('is-back', !!now); under.classList.toggle('on', !!now);
  requestAnimationFrame(() => { rest(); if (!now && !S.flipped) setTimeout(() => { if (box.isConnected && !busy && !now) glide(front, [{ transform: P + 'rotateY(0deg)' }, { transform: P + 'rotateY(-24deg)', offset: .4 }, { transform: P + 'rotateY(0deg)' }], { duration: 1100, easing: 'cubic-bezier(.4,0,.3,1)' }); }, 650); }); // 처음 한 번은 살짝 들썩여서 뒤집히는 걸 알려 줌
  return { box, under, isBack: () => !!now, flip };
}

/* ───────── 종이 ───────── */
function dressPaper(n, id) {
  const p = paperPics.get(id); n.classList.remove('white', 'black', 'photo'); n.style.backgroundImage = '';
  if (p) { n.classList.add('photo', p.dark ? 'black' : 'white'); n.style.backgroundImage = `url("${p.src}")`; } else n.classList.add(id === 'white' ? 'white' : 'black');
}
async function addPaper(file) {
  const u = URL.createObjectURL(file);
  try { // 캔버스에 다시 그려서 저장하니까 사진에 붙은 위치 정보는 여기서 사라짐
    const i = await imageFrom(u), k = Math.min(1, 2200 / Math.max(i.naturalWidth, i.naturalHeight)), c = el('canvas', { width: Math.round(i.naturalWidth * k), height: Math.round(i.naturalHeight * k) }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    const t = el('canvas', { width: 24, height: 24 }), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 24, 24); const D = x.getImageData(0, 0, 24, 24).data; let v = 0; for (let j = 0; j < D.length; j += 4) v += D[j] * .299 + D[j + 1] * .587 + D[j + 2] * .114;
    const id = uid(), av = [0, 1, 2].map(q => { let s = 0; for (let j = q; j < D.length; j += 4) s += D[j]; return Math.round(s / 576).toString(16).padStart(2, '0'); }), p = { src: c.toDataURL('image/jpeg', .9), dark: v / 576 < 132, tone: '#' + av.join('') }; await DB.put('covers', p, 'paper-' + id); ownPapers = [id, ...ownPapers]; await DB.put('kv', ownPapers, 'papers'); paperPics.set(id, p); return id;
  } catch { toast('이 사진은 종이로 못 넣었어. 다른 사진으로 해 봐.'); return null; } finally { URL.revokeObjectURL(u); }
}
async function dropPaper(id) { ownPapers = ownPapers.filter(x => x !== id); paperPics.delete(id); if (pen.paper === id) { pen.paper = 'black'; keepPen(); } await DB.put('kv', ownPapers, 'papers').catch(() => {}); await DB.del('covers', 'paper-' + id).catch(() => {}); }

/* ───────── 책 ─────────
   폰: 차례와 글이 한 장씩. 옆으로 밀면 넘어감. 아이패드 가로: 왼쪽은 차례, 오른쪽은 글 */
let book = null;
const wideBook = () => innerWidth >= 900 && innerWidth > innerHeight;
/* src: 플리 하나, 또는 null(모든 글). at: 바로 펼칠 글 */
function openBook(src, at, back, o = {}) {
  endBook(); const seq = () => src ? pagesOf(src) : allPages();
  const b = book = { src, back, seq, at: at || null, spread: wideBook(), desk: el('div', { class: 'desk' }), pane: el('div', { class: 'pane' }), cur: null, index: null, turning: false, writing: null, busy: false, fresh: !!o.fresh, y: scrollY };
  b.desk.style.setProperty('--book', bookFam()); openSheet(b.desk); sheet.classList.add('book'); layBook(); fitDesk();
  if (o.fresh) b.cur?.start?.();
}
function layBook() {
  const b = book, list = b.seq(), n = notes.get(b.at); b.desk.classList.toggle('spread', b.spread); b.index = b.spread ? indexLeaf(b) : null;
  if (b.spread && !n && list.length) b.at = list[0].id;
  b.cur = pageAt(b, b.at); b.pane.replaceChildren(b.cur); b.desk.replaceChildren(...(b.index ? [b.index] : []), b.pane, ...(b.spread ? [el('i', { class: 'gutter' })] : [])); mark(b);
}
const pageAt = (b, id) => { const n = notes.get(id); return n ? noteLeaf(b, n) : b.spread ? emptyLeaf() : indexLeaf(b); };
const emptyLeaf = () => el('section', { class: 'bpage ' + (nightNow() ? 'black' : 'white') });
const mark = b => { if (b.index) for (const r of b.index.querySelectorAll('.row')) r.classList.toggle('now', r.dataset.id === b.at); tintBar(); };
/* 폰 맨 위 시계 칸도 종이 색으로 */
const tintBar = () => { if (!book) return; const p = paperPics.get(notes.get(book.at)?.paper), dk = book.cur.classList.contains('black'); const c = p ? p.tone : dk ? '#0d0c0c' : '#f6f4ef'; $('meta[name=theme-color]').content = c; sheet.style.backgroundColor = c; };
/* 책을 덮을 때: 저장하고, 아무것도 안 쓴 종이는 버림 */
function endBook() {
  const b = book; if (!b) return; book = null; sheet.style.backgroundColor = ''; if (Math.abs(scrollY - b.y) > 1) scrollTo(0, b.y); flushNote(); for (const n of [...notes.values()]) if (blank(n)) dropNote(n); drawLight();
}
let dueNote = null, dueT = 0;
const flushNote = () => { clearTimeout(dueT); if (dueNote) saveNote(dueNote); dueNote = null; };
const touchNote = n => { if (dueNote && dueNote !== n) flushNote(); n.edit = Date.now(); dueNote = n; clearTimeout(dueT); dueT = setTimeout(flushNote, 350); };
addEventListener('pagehide', flushNote); document.addEventListener('visibilitychange', () => { if (document.hidden) flushNote(); });
new MutationObserver(() => { if (book && (!sheet.open || !book.desk.isConnected)) endBook(); }).observe(sheet, { attributes: true, attributeFilter: ['open', 'class'] });
const leaveBook = () => { const b = book; endBook(); b.back(b); };

/* 키보드가 올라오면 책상도 그만큼 줄어서, 한 줄 도구가 늘 키보드 바로 위에 있음 */
function fitDesk() {
  const v = window.visualViewport; if (!book) return; const small = v && innerHeight - v.height > 90 && Math.abs(v.scale - 1) < .02;
  book.desk.style.height = small ? v.height + 'px' : ''; book.desk.style.top = small ? v.offsetTop + 'px' : ''; book.desk.classList.toggle('typing', !!small);
}
if (window.visualViewport) for (const e of ['resize', 'scroll']) visualViewport.addEventListener(e, fitDesk);
addEventListener('resize', () => { if (book && !book.writing && book.spread !== wideBook()) { book.spread = wideBook(); layBook(); } });

/* 차례 */
function indexLeaf(b) {
  const list = b.seq(), rows = [], num = new Map(); let group;
  for (const n of list) {
    const h = homeOf(n), g = h ? h.id : ''; num.set(g, (num.get(g) || 0) + 1); if (!b.src && g !== group) { group = g; rows.push(el('li', { class: 'part' }, h ? h.name : '플리 없이 쓴 글')); }
    const t = el('b', {}, headOf(n)); t.style.fontFamily = penFont(n.title.trim() ? n.tf : n.bf).fam; if (!n.title.trim()) t.classList.add('dim'); fontReady(penFont(n.tf)).catch(() => {});
    rows.push(el('li', {}, el('button', { class: 'row', 'data-id': n.id, onclick: () => goTo(n.id) }, t, el('i', {}, String(num.get(g))), n.song ? el('small', {}, n.song) : el('small', {}, dayText(n.at)))));
  }
  return el('section', { class: 'bpage index-leaf ' + (nightNow() ? 'black' : 'white') }, el('button', { class: 'lb back', 'aria-label': '뒤로', onclick: leaveBook }, icon('down')),
    el('button', { class: 'lb more', 'aria-label': '더 보기', onclick: () => indexMore(b) }, icon('more')),
    el('div', { class: 'roll' }, el('h1', {}, b.src ? b.src.name : '글'), list.length ? el('ol', { class: 'toc' }, ...rows) : el('p', { class: 'noyet' }, '아직 쓴 글이 없어.\n깃펜을 누르면 첫 장이 생겨.')),
    el('button', { class: 'lb quill', 'aria-label': '새 글 쓰기', onclick: () => { const n = newNote(b.src); b.at = n.id; turnTo(n.id, 1); b.cur.start(); } }, icon('quill')));
}
function goTo(id) { const b = book; if (!b || b.turning || id === b.at) return; const o = b.seq().map(n => n.id); turnTo(id, o.indexOf(id) > o.indexOf(b.at) ? 1 : -1); }
function newNote(l) {
  const t = S.tracks.get(S.cur), n = { id: uid(), list: l ? l.id : null, track: t ? t.id : null, song: t ? t.title : '', title: '', text: '', src: '', at: Date.now(), edit: Date.now(), ...pen }; if (!penFonts().some(f => f.id === n.tf)) n.tf = 'memo'; if (!penFonts().some(f => f.id === n.bf)) n.bf = 'memo'; if (!['black', 'white'].includes(n.paper) && !paperPics.has(n.paper)) n.paper = 'black'; notes.set(n.id, n); return n;
}
/* 턴테이블 화면의 깃펜: 듣던 플리 속지에 새 종이 */
function takePen() { const l = listOf(S.from), home = l && !l.eve ? l : null, n = newNote(home); openBook(home, n.id, () => closeSheet(), { fresh: true }); }

/* 글 한 장 */
function noteLeaf(b, n) {
  const area = (cls, key, label, hint, max) => el('textarea', { class: cls, value: n[key], rows: 1, maxLength: max, placeholder: hint, 'aria-label': label, autocapitalize: 'off', oninput: e => { n[key] = e.target.value; past.wrote(key); fit(e.target); touchNote(n); follow(e.target); page.line?.tally?.(); } });
  const fit = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
  const title = area('n-title', 'title', '제목', '제목', 80), text = area('n-text', 'text', '글', '여기에 써 봐.', 40000), from = area('n-src', 'src', '작가와 작품', '', 120);
  title.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.focus(); } }); from.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); from.blur(); } });
  from.addEventListener('blur', () => { if (/^[『』\s]*$/.test(from.value)) { from.value = n.src = ''; touchNote(n); } from.classList.toggle('off', !from.value); }); from.classList.toggle('off', !n.src);
  /* 되돌리기, 다시 하기: 바뀐 칸의 바뀐 자리로 커서를 옮겨 줌 */
  const areas = { title, text, src: from }, past = steps(n, to => {
    const k = Object.keys(areas).find(k => n[k] !== to[k]), a = areas[k], [, tail] = apart(n[k], to[k]); if (composing) { b.busy = true; a.blur(); composing = false; }
    for (const j in areas) if (n[j] !== to[j]) { n[j] = areas[j].value = to[j]; fit(areas[j]); } from.classList.toggle('off', !n.src && a !== from); a.focus({ preventScroll: true }); b.busy = false; const c = a.value.length - tail; a.setSelectionRange(c, c); touchNote(n); follow(a);
  });
  let composing = false;
  const roll = el('div', { class: 'roll', onclick: e => { if (e.target === roll && !b.turning) { text.focus(); text.setSelectionRange(text.value.length, text.value.length); } } }, title, el('time', {}, dayText(n.at)), text, from), foot = el('div', { class: 'foot-line' });
  const t = S.tracks.get(n.track), order = b.src ? b.seq() : b.seq().filter(x => (homeOf(x)?.id || '') === (homeOf(n)?.id || ''));
  const song = !n.song ? el('span') : el(t ? 'button' : 'span', { class: 'heard', 'aria-label': t ? `「${n.song}」 듣기` : n.song, onclick: () => { if (t) hearAgain(n); } }, el('i', { class: 'spot' }), n.song);
  foot.append(song, el('b', {}, String(Math.max(1, order.indexOf(n) + 1))));
  const page = el('section', { class: 'bpage note-leaf', 'data-id': n.id }, b.spread ? null : el('button', { class: 'lb back', 'aria-label': '차례로', onclick: () => { if (b.writing) document.activeElement.blur(); if (b.fresh) return leaveBook(); turnTo(null, -1); } }, icon('down')),
    el('button', { class: 'lb more', 'aria-label': '더 보기', onclick: () => noteMore(b, n) }, icon('more')), roll, foot);
  const look = () => {
    dressPaper(page, n.paper); const f = penFont(n.tf), g = penFont(n.bf), s = (SIZES[n.size] || SIZES[1]) * (innerWidth >= 700 ? 1.14 : 1); page.classList.toggle('to-left', n.align === 'left'); page.classList.toggle('to-right', n.align === 'right');
    title.style.fontFamily = f.fam; title.style.fontSize = s * 1.32 + 'px'; text.style.fontFamily = from.style.fontFamily = g.fam; text.style.fontSize = s + 'px';
    Promise.all([fontReady(f), fontReady(g)]).then(() => { for (const x of [title, text, from]) fit(x); }).catch(() => {}); for (const x of [title, text, from]) fit(x);
  };
  /* 쓰는 줄이 도구 줄에 가리지 않게 */
  const follow = a => { const v = a.value, end = a.selectionEnd; if (v.indexOf('\n', end) >= 0 || !roll.clientHeight) return; const r = a.getBoundingClientRect(), z = roll.getBoundingClientRect(), over = r.bottom + 14 - z.bottom; if (over > 0) roll.scrollTop += over; };
  let off = 0; const line = () => { if (page.line) return; const w = penLine(b, n, { page, look, title, text, from, foot, past }); page.line = w; foot.replaceWith(w); glide(w, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); };
  const calmDown = () => { if (!page.line || b.busy) return; page.line.replaceWith(foot); page.line = null; b.writing = null; b.desk.classList.remove('writing'); glide(foot, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); flushNote(); if (b.index) { const i = indexLeaf(b); b.index.replaceWith(i); b.index = i; mark(b); } };
  page.addEventListener('focusin', e => { clearTimeout(off); if (!e.target.matches('textarea')) return; page.last = e.target; b.writing = n; b.desk.classList.add('writing'); line(); page.line.sync?.(); });
  page.addEventListener('focusout', () => { clearTimeout(off); off = setTimeout(() => { if (!page.contains(document.activeElement) || !document.activeElement.matches('textarea')) calmDown(); }, 160); });
  page.addEventListener('compositionstart', () => { composing = true; }); page.addEventListener('compositionend', () => { composing = false; });
  page.addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); past[e.inputType === 'historyUndo' ? 'undo' : 'redo'](); page.line?.tally?.(); } });
  page.addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (!(e.metaKey || e.ctrlKey) || (k !== 'z' && k !== 'y')) return; e.preventDefault(); past[k === 'y' || e.shiftKey ? 'redo' : 'undo'](); page.line?.tally?.(); });
  page.start = () => { title.focus({ preventScroll: true }); }; page.note = n; look(); requestAnimationFrame(look); return page;
}
function hearAgain(n) { const l = homeOf(n), id = n.track; if (S.cur === id && au.src) { if (au.paused) go(); toast(`「${n.song}」 나오는 중이야.`); return; } S.from = l && l.ids.includes(id) ? l.id : 'all'; if (S.shuffle) remix(id); drawBands(); playTrack(id); toast(`「${n.song}」 틀었어.`); }

/* 두 글이 앞뒤로 몇 글자씩 같은지 */
function apart(a, b) { let i = 0, j = 0; const m = Math.min(a.length, b.length); while (i < m && a[i] === b[i]) i++; while (j < m - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return [i, j]; }
/* 되돌리기 한 걸음 = 낱말 하나, 이어서 지운 덩어리 하나, 붙여 넣은 덩어리 하나.
   아이폰 한글 자판은 글자를 합칠 때마다 지웠다 다시 쓰니까, 지우자마자 바로 쓰면 지운 걸로 안 침 */
function steps(n, apply) {
  const past = [], next = [], keys = ['title', 'text', 'src'], snap = () => ({ title: n.title, text: n.text, src: n.src }), same = (a, b) => keys.every(k => a[k] === b[k]);
  let prev = snap(), held = null, tm = 0, kind = '', last = '';
  const push = s => { if (!past.length || !same(past.at(-1), s)) { past.push(s); if (past.length > 300) past.shift(); } }, letGo = () => { clearTimeout(tm); if (held) push(held); held = null; };
  const go = (out, into) => { letGo(); const now = snap(); let to = out.pop(); while (to && same(to, now)) to = out.pop(); if (!to) return; into.push(now); apply(to); prev = snap(); kind = ''; };
  return {
    wrote(key) {
      const now = snap(), a = prev[key], b = now[key]; if (a === b) return; next.length = 0; const [i, j] = apart(a, b), cut = a.length - i - j, put = b.slice(i, b.length - j);
      if (key !== last) { letGo(); push(prev); }
      if (!put) { if (kind !== 'cut') { held = prev; clearTimeout(tm); tm = setTimeout(letGo, 90); } kind = 'cut'; }
      else if (held) { clearTimeout(tm); held = null; kind = 'put'; }
      else { if (cut ? cut > 2 || put.length > 2 : put.length > 2 || kind === 'cut' || kind === 'paste' || put[0] === '\n' || (!/\s/.test(put[0]) && (!i || /\s/.test(b[i - 1])))) push(prev); kind = put.length > 2 ? 'paste' : 'put'; }
      last = key; prev = now;
    },
    undo: () => go(past, next), redo: () => go(next, past), can: () => { const now = snap(); return [!!held || past.some(s => !same(s, now)), next.length > 0]; },
  };
}
/* 얼마나 썼는지. 누를 때마다 세는 법이 바뀜 */
const COUNTS = [t => `${[...t.replace(/\n/g, '')].length.toLocaleString()}자`, t => `공백 빼고 ${[...t.replace(/\s/g, '')].length.toLocaleString()}자`, t => `원고지 ${Math.ceil([...t.replace(/\n/g, '')].length / 200).toLocaleString()}장`];
const ALIGNS = [['center', '가운데로 맞추기'], ['left', '왼쪽으로 맞추기'], ['right', '오른쪽으로 맞추기']];

/* 키보드 바로 위 한 줄. 되돌리기, 글자 수 / 종이, 글꼴, 크기, 맞춤 / 글꼴 고르기가 같은 줄에서 바뀜 */
function penLine(b, n, p) {
  const bar = el('div', { class: 'penline', onmousedown: e => { if (!e.target.closest('input')) e.preventDefault(); } }); let mode = '';
  const keep = k => { pen[k] = n[k]; keepPen(); touchNote(n); p.look(); };
  const inTitle = () => p.page.last === p.title;
  const views = {
    '': () => [el('button', { class: 'undo', 'aria-label': '되돌리기', onclick: () => { p.past.undo(); bar.tally(); } }, icon('undo')), el('button', { class: 'redo', 'aria-label': '다시 하기', onclick: () => { p.past.redo(); bar.tally(); } }, icon('redo')),
      el('button', { class: 'tally', onclick: () => { pen.count = ((pen.count || 0) + 1) % COUNTS.length; keepPen(); bar.tally(); glide(bar.querySelector('.tally'), [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); } }), el('button', { 'aria-label': '작가와 작품 적기', onclick: () => { if (!p.from.value) p.from.value = '『』'; p.from.classList.remove('off'); n.src = p.from.value; p.look(); p.from.focus(); const i = p.from.value.lastIndexOf('』'); p.from.setSelectionRange(i, i); } }, icon('quote')),
      el('button', { class: 'aa2', 'aria-label': '종이와 글꼴', onclick: () => show('tools') }, 'Aa')],
    tools: () => {
      const own = paperPics.has(n.paper), dots = el('div', { class: 'pps', role: 'group', 'aria-label': '종이' }, ...['black', 'white', ...ownPapers].map(id => { const d = el('button', { class: 'pp ' + (id === 'black' || id === 'white' ? id : 'own-pp'), 'data-id': id, 'aria-label': id === 'black' ? '검은 종이' : id === 'white' ? '흰 종이' : '넣은 종이', 'aria-pressed': String(n.paper === id), onclick: () => { n.paper = id; keep('paper'); tintBar(); show('tools'); } }); if (paperPics.has(id)) d.style.setProperty('--pic', `url("${paperPics.get(id).src}")`); return d; }),
        el('button', { class: 'pp put', 'aria-label': '내 종이 넣기', onclick: () => pickPaper() }, icon('plus', 's')));
      if (own) dots.querySelector('[aria-pressed=true]').after(el('button', { class: 'word-btn', onclick: async () => { const id = n.paper; if ([...notes.values()].some(x => x !== n && x.paper === id)) return toast('다른 글이 쓰고 있는 종이야.'); n.paper = 'black'; const gone = dropPaper(id); keep('paper'); tintBar(); show('tools'); await gone; } }, '빼기'));
      return [dots, el('button', { class: 'word-btn fnt', onclick: () => show('fonts') }, '글꼴'), el('div', { class: 'sizes' }, el('button', { 'aria-label': '글씨 작게', onclick: () => size(-1) }, '가'), el('button', { class: 'bigger', 'aria-label': '글씨 크게', onclick: () => size(1) }, '가')),
        aligner(), el('button', { class: 'x', 'aria-label': '닫기', onclick: () => show('') }, icon('x', 's'))];
    },
    fonts: () => {
      const k = inTitle() ? 'tf' : 'bf', word = ((inTitle() ? n.title : n.text).trim().split(/\s+/)[0] || (inTitle() ? '제목' : '밤의 글')), cut = word.slice(0, /[ㄱ-힣]/.test(word) ? 4 : 8), all = penFonts(), sel = penFont(n[k]);
      const row = el('div', { class: 'fonts', role: 'group', 'aria-label': inTitle() ? '제목 글꼴' : '글 글꼴' }, ...[sel, ...all.filter(f => f !== sel)].map(f => { const x = el('button', { 'aria-label': f.name, 'aria-pressed': String(penFont(n[k]) === f), onclick: () => { n[k] = f.id; keep(k); for (const y of row.children) y.setAttribute('aria-pressed', String(y === x)); } }, cut); x.style.fontFamily = f.fam; fontReady(f).catch(() => {}); return x; }));
      return [row, el('button', { class: 'x', 'aria-label': '돌아가기', onclick: () => show('tools') }, icon('x', 's'))];
    },
  };
  /* 좁으면 하나를 눌러 가운데, 왼쪽, 오른쪽으로 돌리고, 넓으면 셋을 다 보여 줌 */
  const aligner = () => {
    const at = Math.max(0, ALIGNS.findIndex(a => a[0] === n.align)), set = i => { n.align = ALIGNS[i][0]; keep('align'); show('tools'); };
    if (innerWidth >= 700) return el('div', { class: 'aligns', role: 'group', 'aria-label': '맞춤' }, ...[1, 0, 2].map(i => [i, ...ALIGNS[i]]).map(([i, k, name]) => el('button', { 'aria-label': name, 'aria-pressed': String(i === at), onclick: () => set(i) }, icon(k))));
    const to = (at + 1) % 3; return el('button', { class: 'one-align', 'aria-label': ALIGNS[to][1], onclick: () => { set(to); pop(bar.querySelector('.one-align svg')); } }, icon(ALIGNS[at][0]));
  };
  bar.tally = () => { const c = bar.querySelector('.tally'); if (!c) return; const t = COUNTS[pen.count || 0](n.text), [u, r] = p.past.can(); c.textContent = t; c.setAttribute('aria-label', t + ', 눌러서 세는 법 바꾸기'); bar.querySelector('.undo').setAttribute('aria-disabled', String(!u)); bar.querySelector('.redo').setAttribute('aria-disabled', String(!r)); };
  const size = d => { n.size = Math.min(SIZES.length - 1, Math.max(0, (n.size ?? 1) + d)); keep('size'); };
  const pickPaper = () => { const f = $('#pic'); f.value = ''; b.busy = true; const done = () => { b.busy = false; p.page.last?.focus({ preventScroll: true }); }; f.onchange = async () => { const id = f.files[0] && await addPaper(f.files[0]); if (id) { n.paper = id; keep('paper'); tintBar(); show('tools'); } done(); }; f.addEventListener('cancel', done, { once: true }); f.click(); };
  const show = m => { const moved = m !== mode; mode = m; const at = bar.querySelector('.pps')?.scrollLeft || 0; bar.replaceChildren(...views[m]().filter(Boolean)); bar.tally(); bar.className = 'penline ' + (m ? 'in-' + m : ''); const q = bar.querySelector('.pps'); if (q) { q.scrollLeft = at; const z = q.querySelector('[aria-pressed=true]'), end = z.nextElementSibling?.matches('.word-btn') ? z.nextElementSibling : z, l0 = z.offsetLeft - q.offsetLeft, r0 = end.offsetLeft + end.offsetWidth - q.offsetLeft; if (l0 < q.scrollLeft + 8) q.scrollLeft = l0 - 14; else if (r0 > q.scrollLeft + q.clientWidth - 12) q.scrollLeft = r0 - q.clientWidth + 16; } if (moved) for (const [i, c] of [...bar.children].entries()) glide(c, [{ opacity: 0, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: i * 22, fill: 'backwards' }); };
  bar.sync = () => { if (mode === 'fonts') show('fonts'); }; bar.replaceChildren(...views['']().filter(Boolean)); bar.tally(); return bar;
}

/* ───────── 넘기기 ─────────
   앞장이 늘 위에 있음. 다음으로 갈 때는 지금 장이 왼쪽으로 빠지고, 돌아올 때는 앞장이 왼쪽에서 덮음 */
const SHIFT = 74;
function lineUp(b, id, dir) { const next = pageAt(b, id); next.inert = true; if (dir > 0) b.pane.prepend(next); else b.pane.append(next); (dir > 0 ? b.cur : next).classList.add('over'); return next; }
const place = (b, next, dir, x) => { const W = b.pane.clientWidth, top = dir > 0 ? b.cur : next, low = dir > 0 ? next : b.cur, p = dir > 0 ? -x / W : 1 - x / W; top.style.transform = `translateX(${dir > 0 ? x : x - W}px)`; low.style.setProperty('--slide', Math.max(0, 1 - Math.max(0, p)) * SHIFT + 'px'); };
async function slideOn(b, next, dir, id, x, ok) {
  const W = b.pane.clientWidth, old = b.cur, top = dir > 0 ? old : next, low = dir > 0 ? next : old, T = v => `translateX(${v}px)`, from = dir > 0 ? x : x - W, to = dir > 0 ? (ok ? -W : 0) : ok ? 0 : -W, done = Math.min(1, Math.abs(x) / W), s0 = (dir > 0 ? 1 - done : done) * SHIFT, s1 = (dir > 0) === ok ? 0 : SHIFT, roll = low.querySelector('.roll');
  b.turning = true; if (ok) { b.cur = next; b.at = id; next.inert = false; old.inert = true; mark(b); }
  low.style.setProperty('--slide', '0px'); const o = { duration: Math.max(240, 520 * (ok ? 1 - done * .6 : .7)), fill: 'both' }, run = [glide(top, [{ transform: T(from) }, { transform: T(to) }], o), glide(roll, [{ transform: T(s0) }, { transform: T(s1) }], o)].filter(Boolean);
  if (!run.length) top.style.transform = T(to);
  await Promise.allSettled(run.map(a => a.finished)); (ok ? old : next).remove(); for (const a of run) a.cancel(); for (const n of [old, next]) { n.style.transform = ''; n.style.removeProperty('--slide'); n.classList.remove('over'); }
  if (ok && old.note && blank(old.note) && old.note !== b.writing) dropNote(old.note); else flushNote(); b.turning = false;
  if (ok && b.index) { const i = indexLeaf(b); i.querySelector('.roll').scrollTop = 0; b.index.replaceWith(i); b.index = i; mark(b); }
}
function turnTo(id, dir) { const b = book; if (!b || b.turning) return; const next = lineUp(b, id, dir); return slideOn(b, next, dir, id, 0, true); }
const beside = (b, dir) => { const o = b.seq().filter(n => !blank(n) || n.id === b.at).map(n => n.id), all = b.spread ? o : [null, ...o], i = all.indexOf(b.at); return i < 0 ? undefined : all[i + dir]; };
{
  let d = null; const el0 = sheet;
  el0.addEventListener('touchstart', e => { d = null; const b = book; if (!b || b.turning || b.writing || e.touches.length > 1 || !b.pane.contains(e.target)) return; d = { b, x: e.touches[0].clientX, y: e.touches[0].clientY, on: 0, dx: 0, v: 0, px: e.touches[0].clientX, pt: e.timeStamp }; }, { passive: true });
  el0.addEventListener('touchmove', e => {
    if (!d) return; const { clientX: x, clientY: y } = e.touches[0], b = d.b; if (e.touches.length > 1) return;
    if (!d.on) { const ax = Math.abs(x - d.x), ay = Math.abs(y - d.y); if (ax < 7 && ay < 7) return; if (ay > ax) { d = null; return; } d.on = x < d.x ? 1 : -1; d.x = x; const id = beside(b, d.on); d.id = id; d.next = id === undefined ? null : lineUp(b, id, d.on); }
    if (e.cancelable) e.preventDefault(); const W = b.pane.clientWidth; let dx = x - d.x; dx = d.on > 0 ? Math.max(-W, Math.min(0, dx)) : Math.min(W, Math.max(0, dx)); if (e.timeStamp > d.pt) d.v = d.v * .4 + (x - d.px) / (e.timeStamp - d.pt) * .6; d.px = x; d.pt = e.timeStamp; d.dx = dx;
    if (d.next) place(b, d.next, d.on, dx); else b.cur.style.transform = `translateX(${dx * .22}px)`;
  }, { passive: false });
  const end = () => { const t = d; d = null; if (!t?.on) return; const b = t.b, W = b.pane.clientWidth; if (!t.next) { const at = t.dx * .22; b.cur.style.transform = ''; glide(b.cur, [{ transform: `translateX(${at}px)` }, { transform: 'none' }], { duration: 380 }); return; } const f = -t.v * t.on; slideOn(b, t.next, t.on, t.id, t.dx, Math.abs(t.dx) > W * .3 && f > -.15 || f > .35 && Math.abs(t.dx) > 16); };
  el0.addEventListener('touchend', end); el0.addEventListener('touchcancel', end);
  document.addEventListener('keydown', e => { if (!book || e.target.closest('textarea,input')) return; const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!dir) return; const id = beside(book, dir); if (id !== undefined) { e.preventDefault(); turnTo(id, dir); } });
}

/* ───────── 더 보기, 파일로 꺼내기 ───────── */
const plain = n => [n.title.trim(), dayText(n.at) + (n.song ? `, ${n.song}` : ''), '', n.text.replace(/\s+$/, ''), n.src.trim() ? '\n' + n.src.trim() : ''].filter((s, i) => i !== 0 || s).join('\n').replace(/\n+$/, '');
const fileName = (name, ext) => (name.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60) || '글') + ext;
/* 공유 창으로 꺼내고, 공유 창이 없으면 내려받기 */
async function handOut(file) {
  try { if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file] }); const u = URL.createObjectURL(file), a = el('a', { href: u, download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 9000); }
  catch (e) { if (e.name === 'NotAllowedError') openSheet(el('h2', {}, '다 됐어'), el('p', { class: 'sub' }, file.name), buttons(cancel(), el('button', { class: 'ink', onclick: () => { closeSheet(); handOut(file); } }, '파일로 꺼내기'))); else if (e.name !== 'AbortError') toast('파일로 꺼내지 못했어. 한 번 더 해 봐.'); }
}
const takeOut = (list, name) => handOut(new File([list.map(plain).join('\n\n\n') + '\n'], fileName(name, '.txt'), { type: 'text/plain' }));

/* 책으로 꺼내기: 글과 함께 직접 넣은 종이, 글꼴, 플리 이름까지. 이 파일은 그대로 다시 넣을 수 있음 */
const toB64 = buf => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(new Blob([buf])); });
async function takeBook(list, name) {
  const papers = {}, fonts = {}, lists = {};
  for (const n of list) {
    if (paperPics.has(n.paper)) papers[n.paper] = paperPics.get(n.paper); const h = homeOf(n); if (h) lists[h.id] = h.name;
    for (const f of [n.tf, n.bf]) { const o = ownFonts.find(x => x.id === f); if (!o || fonts[o.own]) continue; const x = await DB.get('covers', 'font-' + o.own).catch(() => null); if (x) fonts[o.own] = { name: o.name, adj: o.adj, data: await toB64(x.buf) }; }
  }
  const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(v => String(v).padStart(2, '0')).join('-');
  return handOut(new File([JSON.stringify({ app: 'PLiPLi', kind: 'book', v: 1, made: Date.now(), notes: list, papers, fonts, lists })], fileName(`${name} ${day}`, '.json'), { type: 'application/json' }));
}
/* 꺼낸 책 넣기. 같은 글이 있으면 나중에 고친 쪽을 남기고, 밀려난 글도 버리지 않고 지운 글에 둠 */
async function putBook(file) {
  let d; try { d = JSON.parse(await file.text()); if (d?.app !== 'PLiPLi' || d.kind !== 'book' || !Array.isArray(d.notes)) throw 0; } catch { toast('「책으로 꺼내기」로 만든 파일이 아니야.'); return false; }
  const str = (v, m) => typeof v === 'string' ? v.slice(0, m) : '', okId = v => typeof v === 'string' && /^[\w-]{4,40}$/.test(v), num = (v, o) => Number.isFinite(v) ? v : o, names = d.lists || {}; let added = 0, had = 0, lost = 0;
  try {
    for (const [id, p] of Object.entries(d.papers || {})) { if (!okId(id) || paperPics.has(id) || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p?.src)) continue; try { await imageFrom(p.src); } catch { continue; } const q = { src: p.src, dark: !!p.dark, tone: /^#[0-9a-f]{6}$/i.test(p.tone) ? p.tone : p.dark ? '#141210' : '#efeae0' }; await DB.put('covers', q, 'paper-' + id); paperPics.set(id, q); ownPapers = [...ownPapers, id]; await DB.put('kv', ownPapers, 'papers'); }
    for (const [id, f] of Object.entries(d.fonts || {})) { if (!okId(id) || ownFonts.some(o => o.own === id)) continue; try { const buf = Uint8Array.from(atob(str(f?.data, 6e7)), c => c.charCodeAt(0)).buffer, adj = Math.min(150, Math.max(80, num(f.adj, 100))), o = asOwn({ id, adj, name: str(f.name, 40) || '내 글꼴' }); o.face = await face(id, buf, adj); await DB.put('covers', { buf }, 'font-' + id); ownFonts.push(o); await keepOwnFonts(); } catch { /* 못 읽는 글꼴이면 바탕으로 보임 */ } }
  } catch { toast('저장 공간이 모자라서 못 넣었어. 공간을 비우고 다시 해 줘.'); return false; }
  const fontOk = v => penFonts().some(f => f.id === v) ? v : 'memo';
  for (const r of d.notes) {
    if (!r || !okId(r.id)) continue; const home = S.lists.find(l => l.id === r.list) || S.lists.find(l => !l.eve && l.name === names[r.list]), song = str(r.song, 300), t = S.tracks.get(r.track) || (song && [...S.tracks.values()].find(x => x.title === song)), at = num(r.at, Date.now());
    const n = { id: r.id, list: home ? home.id : null, track: t ? t.id : null, song, title: str(r.title, 80), text: str(r.text, 40000), src: str(r.src, 120), at, edit: num(r.edit, at), paper: r.paper === 'white' || paperPics.has(r.paper) ? r.paper : 'black', tf: fontOk(r.tf), bf: fontOk(r.bf), size: Math.min(SIZES.length - 1, Math.max(0, num(r.size, 1) | 0)), align: ALIGNS.some(a => a[0] === r.align) ? r.align : 'center' }; if (blank(n)) continue;
    const old = notes.get(n.id), diff = old && ['title', 'text', 'src'].some(k => old[k] !== n[k]); if (old && !old.gone && (!diff || old.edit >= n.edit)) { had++; continue; }
    try { if (diff) { const c = { ...old, id: uid(), gone: Date.now() }; await DB.put('kv', c, 'note-' + c.id); notes.set(c.id, c); } await DB.put('kv', n, 'note-' + n.id); notes.set(n.id, n); added++; } catch { lost++; }
  }
  toast(lost ? `저장 공간이 모자라서 ${lost}장은 못 넣었어.` : added ? `글 ${added}장 넣었어.${had ? ` ${had}장은 이미 있었어.` : ''}` : had ? '이미 다 있는 글이야.' : '이 파일에는 글이 없어.'); return true;
}
function indexMore(b) {
  const { src, back } = b, list = b.seq(), at = b.spread ? b.at : null, again = () => openBook(src, at, back), here = () => indexMore(b), name = src ? src.name : '글', gone = gonePages().length;
  openSheet(topbar(name, again), el('div', { class: 'opts' }, list.length ? opt('책으로 꺼내기', () => takeBook(list, name), { right: '다시 넣을 수 있어' }) : null, list.length ? opt('글자만 꺼내기', () => takeOut(list, name), { right: 'txt' }) : null,
    opt('꺼낸 책 넣기', () => { const f = $('#ttf'); f.value = ''; f.onchange = async () => { if (f.files[0] && await putBook(f.files[0])) goBack(() => openBook(src, null, back)); }; f.click(); }), gone ? opt('지운 글', () => goneSheet(here), { right: `${gone}장` }) : null));
}
/* 지운 글: 한 달 동안 그대로 두고, 여기서 되살림 */
function goneSheet(back) {
  const list = gonePages(); if (!list.length) return back();
  openSheet(topbar('지운 글', back), el('div', { class: 'opts' }, ...list.map(n => opt(headOf(n), () => goneOne(n, back), { right: `${Math.max(1, Math.ceil((n.gone + KEEP - Date.now()) / 864e5))}일 남음` }))));
}
function goneOne(n, back) {
  const list = () => goneSheet(back), p = el('p', { class: 'peek' }, [n.text.trim(), n.src.trim()].filter(Boolean).join('\n\n').slice(0, 600)); p.style.fontFamily = penFont(n.bf).fam;
  openSheet(topbar(headOf(n), list), p, buttons(el('button', { class: 'ghost', onclick: () => confirmSheet(`「${headOf(n)}」 지금 없앨까?`, '이건 되돌릴 수 없어.', '없애기', () => { dropNote(n); toast('없앴어.'); }) }, '지금 없애기'),
    el('button', { class: 'ink', onclick: () => { delete n.gone; if (!homeOf(n)) n.list = null; saveNote(n); toast(homeOf(n) ? `「${homeOf(n).name}」 속지로 되살렸어.` : '되살렸어. 「글」에 있어.'); goBack(list); } }, '되살리기')));
}
function noteMore(b, n) {
  if (b.writing) document.activeElement?.blur?.(); const { src, back } = b, again = () => openBook(src, n.id, back), lists = S.lists.filter(l => !l.eve && l.id !== n.list);
  openSheet(topbar(headOf(n), again), el('div', { class: 'opts' },
    opt('글 복사하기', () => { navigator.clipboard?.writeText([n.title.trim(), n.text.trim(), n.src.trim()].filter(Boolean).join('\n\n')).then(() => { toast('복사했어.'); goBack(again); }, () => toast('복사하지 못했어. 글을 길게 눌러서 복사해 줘.')); }),
    opt('파일로 꺼내기', () => takeOut([n], headOf(n))),
    lists.length ? opt('다른 플리 속지로 옮기기', () => openSheet(topbar('어느 속지에 꽂을까?', () => noteMore(b, n)), el('div', { class: 'opts' }, ...lists.map(l => opt(l.name, () => { n.list = l.id; saveNote(n); toast(`「${l.name}」 속지로 옮겼어.`); goBack(() => openBook(src, src ? null : n.id, back)); }))))) : null,
    opt('글 지우기', () => { n.gone = Date.now(); saveNote(n); goBack(() => openBook(src, null, back)); toast('지웠어. 한 달 동안 「지운 글」에서 되살릴 수 있어.'); }, { cls: 'bad' })));
}
