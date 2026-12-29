'use strict';
/* 꾸미기: 테마, 낮에 드는 빛, 밤 분위기, 글꼴.
   테마를 더할 때는 THEMES에 한 줄, style.css에 [data-skin=이름] 색을 더함.
   직접 넣은 글꼴은 이 기기의 IndexedDB(covers 칸 font-<id>, 이름은 kv 칸 fonts)에만 저장함.
   글꼴을 더할 때는 FONTS에 한 줄, style.css에 @font-face, index.html의 CSP와 sw.js의 LAZY에 그 파일만 더함. */
const THEMES = [{ id: 'base', name: '기본', floors: [[225, 222, 215], [28, 25, 22]], bar: ['#e1ded7', '#1c1916'] }];
const RAYS = [['glass', '프리즘'], ['leaf', '나뭇잎'], ['beam', '한 줄기']];
const RAY = { leaf: 0, beam: 1, glass: 2 };
const DUSKS = [['lamp', '램프'], ['moon', '달빛'], ['candle', '촛불'], ['stars', '별빛'], ['rain', '비 오는 창']]; // 순서는 turntable.js의 NIGHTS와 같음
const duskNow = () => Math.max(0, DUSKS.findIndex(d => d[0] === S.dusk));
const FONTS = [
  { id: 'base', name: '기본', fam: 'Av,"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR"' },
  { id: 'dodum', name: '고운돋움', fam: 'Quick,Dodum', load: ['Quick', 'Dodum'] },
  { id: 'batang', name: '고운바탕', fam: 'Garam,Batang', load: ['Garam', 'Batang'] },
  { id: 'song', name: '송명', fam: 'Fell,Song', load: ['Fell', 'Song'] },
  { id: 'diph', name: '산하엽', fam: 'Corm,Diph', load: ['Corm', 'Diph'] },
  { id: 'type', name: '타자기', fam: 'Elite,Coding', load: ['Elite', 'Coding'] },
  { id: 'amor', name: 'STIX Two Monospace', fam: 'Amor,Memo', load: ['Amor', 'Memo'] },
  { id: 'vultum', name: 'STIX Two Fraktur', fam: 'Vultum,Memo', load: ['Vultum', 'Memo'] },
];
const SAMPLE = ['Amor mirus est; in tenebris reviviscit.', '사랑은 기이하다. 어둠 속에서 되살아난다.'];
const themeNow = () => THEMES.find(t => t.id === S.theme) || THEMES[0];
let ownFonts = [];
const fontNow = () => [...FONTS, ...ownFonts].find(f => f.id === S.font) || FONTS[0];
const fontReady = f => f.own ? wake(f) : Promise.all((f.load || ['Av']).flatMap(n => [400, 700].map(w => document.fonts.load(`${w} 20px ${n}`, 'A가').catch(() => {}))));

/* 직접 넣은 글꼴 */
const asOwn = ({ id, name, adj = 100 }) => ({ id: 'own-' + id, own: id, name, adj, fam: `"Own ${id}",${FONTS[0].fam}` });
const readOwnFonts = async () => { ownFonts = (await DB.get('kv', 'fonts').catch(() => null) || []).map(asOwn); };
const face = async (id, buf, adj) => { const f = await new FontFace('Own ' + id, buf, { sizeAdjust: adj + '%' }).load(); document.fonts.add(f); return f; };
/* 글꼴마다 글자 크기가 달라서, 기본 글꼴과 비슷한 크기로 보이게 맞춤 */
function sizeOf(id) {
  const x = el('canvas').getContext('2d'), box = (fam, t) => { x.font = `100px ${fam}`; const m = x.measureText(t); return [m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, m.width]; }, own = `"Own ${id}",sans-serif`;
  const a = box(own, '한글마'), b = box('sans-serif', '한글마'), ko = a.some((v, i) => Math.abs(v - b[i]) > .5), h = ko ? a[0] : box(own, 'x')[0];
  return h > 5 ? Math.round(Math.min(150, Math.max(80, (ko ? 88 : 48) / h * 100))) : 100;
}
async function wake(f) { if (f.face) return; const x = await DB.get('covers', 'font-' + f.own).catch(() => null); if (x) f.face = await face(f.own, x.buf, f.adj).catch(() => null); }
const keepOwnFonts = () => DB.put('kv', ownFonts.map(f => ({ id: f.own, name: f.name, adj: f.adj })), 'fonts');
/* 글꼴 파일 안에 적힌 이름. 한글 이름이 있으면 그걸 씀 */
function nameIn(buf) {
  try {
    const d = new DataView(buf), n = d.getUint16(4); let at = 0; for (let i = 0; i < n; i++) if (d.getUint32(12 + i * 16) === 0x6e616d65) at = d.getUint32(12 + i * 16 + 8); if (!at) return '';
    let best = '', rank = 0; const cnt = d.getUint16(at + 2), text = at + d.getUint16(at + 4);
    for (let i = 0; i < cnt; i++) {
      const r = at + 6 + i * 12, [pf, , lang, id, len, off] = [0, 2, 4, 6, 8, 10].map(k => d.getUint16(r + k)); if (pf !== 3 || (id !== 1 && id !== 16)) continue;
      const k = (lang === 0x412 ? 4 : lang === 0x409 ? 2 : 1) + (id === 16 ? .5 : 0); if (k <= rank) continue; let s = ''; for (let j = 0; j < len; j += 2) s += String.fromCharCode(d.getUint16(text + off + j)); if (s.trim()) { best = s.trim(); rank = k; }
    }
    return best;
  } catch { return ''; }
}
async function addFont(file) {
  const id = uid(), buf = await file.arrayBuffer(); let f, adj;
  try { f = await face(id, buf, 100); adj = sizeOf(id); document.fonts.delete(f); f = await face(id, buf, adj); } catch { toast(/\.(zip|7z|rar|egg)$/i.test(file.name) ? '압축을 풀고 안에 든 글꼴 파일을 넣어 줘.' : '이 파일은 글꼴로 못 읽었어. ttf나 otf 파일로 해 봐.'); return null; }
  const o = asOwn({ id, adj, name: (nameIn(buf) || file.name.replace(/\.[^.]+$/, '')).slice(0, 40) }); o.face = f;
  try { await DB.put('covers', { buf }, 'font-' + id); ownFonts.push(o); await keepOwnFonts(); } catch { ownFonts = ownFonts.filter(x => x !== o); document.fonts.delete(f); toast('글꼴을 저장하지 못했어. 저장 공간을 확인해 줘.'); return null; }
  return o;
}
async function dropFont(o) { ownFonts = ownFonts.filter(x => x !== o); await keepOwnFonts().catch(() => {}); await DB.del('covers', 'font-' + o.own).catch(() => {}); if (o.face) document.fonts.delete(o.face); }

/* 낮과 밤: 기기 설정을 따라가거나 직접 고름 */
const dark = matchMedia('(prefers-color-scheme:dark)');
function drawLight() {
  const root = document.documentElement, th = root.dataset.theme, n = S.light === 'auto' ? (th ? th === 'dark' : dark.matches) : S.light === 'night', t = themeNow();
  root.classList.toggle('night', n); $('meta[name=theme-color]').content = t.bar[n ? 1 : 0]; Deck.mood({ night: n });
}
function drawLook() {
  const root = document.documentElement, t = themeNow(), f = fontNow();
  root.dataset.skin = t.id; root.dataset.font = f.id; root.style.setProperty('--f', f.fam + ',system-ui,sans-serif');
  Deck.dress({ floors: t.floors, rays: RAY[S.rays] ?? 2, nights: duskNow() }); drawLight();
}
dark.addEventListener('change', drawLight);
new MutationObserver(drawLight).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* 꾸미기는 아이폰 설정처럼 칸마다 들어가는 메뉴. 기능이 늘면 lookSheet에 칸을 하나 더함 */
const pressOne = b => { for (const n of b.parentNode.querySelectorAll('button')) n.setAttribute('aria-pressed', n === b); };
const nightNow = () => document.documentElement.classList.contains('night');
const rayName = () => (RAYS.find(r => r[0] === S.rays) || RAYS[0])[1], duskName = () => DUSKS[duskNow()][1];
/* 빛 견본은 한 번만 그려 두고 다시 씀. 앱이 켜지고 한가할 때 하나씩 미리 그려 둠 */
const litPics = new Map();
function litPic(i, dark) { const k = i + (dark ? 'n' : 'd'); if (litPics.has(k)) return litPics.get(k); const c = Deck.sample(i, dark), src = c.toDataURL('image/jpeg', .9); if (c.getContext('2d').getImageData(0, 0, 1, 1).data[3]) litPics.set(k, src); return src; }
const lightPic = (i, dark) => el('img', { alt: '', decoding: 'sync', src: litPic(i, dark) });
function warmPics() { const todo = [...RAYS.map(r => [RAY[r[0]], false]), ...DUSKS.map((d, i) => [i, true])]; const one = () => { const t = todo.shift(); if (!t) return; if (!document.hidden) litPic(...t); setTimeout(one, 350); }; setTimeout(one, 2500); }
function lookSheet() {
  const row = (pic, name, now, fn) => el('button', { class: 'room', onclick: fn }, el('span', { class: 'pic', 'aria-hidden': 'true' }, pic), el('b', {}, name), el('small', {}, now), icon('down', 's'));
  const aa = el('i', { class: 'aa' }, 'Aa가'); aa.style.fontFamily = fontNow().fam + ',sans-serif';
  openSheet(topbar('꾸미기', listSheet), el('div', { class: 'rooms' },
    row(el('i', { class: 'mini-deck' }, el('i'), el('u')), '테마', themeNow().name, themeSheet),
    row(nightNow() ? lightPic(duskNow(), true) : lightPic(RAY[S.rays] ?? 2), '화면', S.light === 'auto' ? '자동' : S.light === 'day' ? `낮, ${rayName()}` : `밤, ${duskName()}`, lightSheet),
    row(aa, '글꼴', fontNow().name, fontSheet)));
}
function themeSheet() {
  const theme = t => el('button', { class: 'skin', 'data-skin': t.id, 'aria-pressed': String(themeNow() === t), onclick: e => { S.theme = t.id; pressOne(e.currentTarget); drawLook(); saveState(); } },
    el('span', { class: 'mini-deck' }, el('i'), el('u')), el('b', {}, t.name));
  openSheet(topbar('테마', lookSheet), el('div', { class: 'skins', role: 'group', 'aria-label': '테마' }, ...THEMES.map(theme)));
}
function lightSheet() {
  const ray = ([id, name]) => el('button', { class: 'ray ' + id, 'aria-pressed': String(S.rays === id), onclick: e => { S.rays = id; pressOne(e.currentTarget); drawLook(); saveState(); } }, el('span', {}, lightPic(RAY[id])), el('b', {}, name));
  const dusk = ([id, name], i) => el('button', { class: 'ray', 'aria-pressed': String(duskNow() === i), onclick: e => { S.dusk = id; pressOne(e.currentTarget); drawLook(); saveState(); } }, el('span', {}, lightPic(i, true)), el('b', {}, name));
  /* 낮을 누르면 낮에 드는 빛, 밤을 누르면 밤 분위기가 그 밑에서 열림. 자동은 둘 다 줄로 접어 둠 */
  let open = S.light === 'auto' ? '' : S.light;
  const bins = [['day', '낮에 드는 빛', 'rays', RAYS.map(ray), rayName], ['night', '밤 분위기', 'rays dusks', DUSKS.map(dusk), duskName]].map(([k, name, cls, kids, now]) => {
    const said = el('small', {}), row = el('button', { class: 'bin', onclick: () => { open = open === k ? '' : k; sync(); } }, el('span', {}, name), said, icon('down', 's'));
    const body = el('div', { class: 'fold' }, el('div', {}, el('div', { class: cls, role: 'group', 'aria-label': name, onclick: () => { said.textContent = now(); } }, ...kids)));
    return { k, row, body, said, now };
  });
  const modes = [['auto', '자동'], ['day', '낮'], ['night', '밤']].map(([k, n]) => el('button', { 'data-k': k, onclick: () => { if (S.light === k) open = k === 'auto' ? '' : open === k ? '' : k; else { S.light = k; open = k === 'auto' ? '' : k; drawLight(); saveState(); } sync(); } }, n, k === 'auto' ? null : icon('down', 's')));
  const sync = () => {
    for (const b of modes) { const k = b.dataset.k; b.setAttribute('aria-pressed', S.light === k); if (k !== 'auto') b.setAttribute('aria-expanded', S.light === k && open === k); }
    for (const b of bins) { b.row.hidden = S.light !== 'auto'; b.row.setAttribute('aria-expanded', open === b.k); b.said.textContent = b.now(); b.body.classList.toggle('open', open === b.k); b.body.inert = open !== b.k; }
  };
  sync(); openSheet(topbar('화면', lookSheet), el('div', { class: 'seg bare3 light', role: 'group', 'aria-label': '낮과 밤' }, ...modes), ...bins.flatMap(b => [b.row, b.body]));
}
function fontSheet() {
  const useFont = async f => { await fontReady(f); S.font = f.id; await dissolve([$('.top'), $('.panel'), $('#shelf'), sheetIn.querySelector('.bar h2'), put], drawLook); labelUrl.clear(); picFor = null; const t = S.tracks.get(S.cur); if (t) showPicture(t); saveState(); };
  const mark = () => { for (const n of faces.querySelectorAll('.face')) n.setAttribute('aria-pressed', String(n.dataset.id === fontNow().id)); };
  const font = f => {
    const b = el('button', { class: 'face', 'data-id': f.id, 'aria-pressed': String(fontNow() === f), onclick: () => { for (const n of faces.querySelectorAll('.face')) n.setAttribute('aria-pressed', n === b); pop(b.querySelector('svg')); return useFont(f); } }, el('b', { class: /^[ -~]+$/.test(f.name) ? 'plain' : '' }, f.name), icon('check', 's'), el('span', { lang: 'la' }, SAMPLE[0]), el('span', { class: 'ko' }, SAMPLE[1])); b.style.fontFamily = f.fam + ',sans-serif';
    if (!f.own) return b; wake(f);
    return el('div', { class: 'own' }, b, el('button', { class: 'txt', 'aria-label': f.name + ' 빼기', onclick: async e => { const box = e.currentTarget.parentNode; if (fontNow() === f) await useFont(FONTS[0]); await dropFont(f); foldAway(box); mark(); toast('글꼴 뺐어.'); } }, '빼기'));
  };
  const put = el('button', { class: 'putfont', onclick: () => { const i = $('#ttf'); i.value = ''; i.onchange = async () => { if (!i.files[0]) return; const o = await addFont(i.files[0]); if (!o) return; const n = font(o); put.before(n); unfoldIn(n); await useFont(o); mark(); toast(`「${o.name}」 넣었어.`); }; i.click(); } }, icon('plus', 's'), '내 글꼴 넣기');
  const faces = el('div', { class: 'faces', role: 'group', 'aria-label': '글꼴' }, ...FONTS.map(font), ...ownFonts.map(font), put);
  openSheet(topbar('글꼴', lookSheet), faces);
}
