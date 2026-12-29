'use strict';
/* 꾸미기: 테마, 낮에 드는 빛, 밤 분위기, 글꼴.
   테마를 더할 때는 THEMES에 한 줄, style.css에 [data-skin=이름] 색을 더함.
   글꼴을 더할 때는 FONTS에 한 줄, style.css에 @font-face, index.html의 CSP와 sw.js의 LAZY에 그 파일만 더함. */
const THEMES = [{ id: 'base', name: '기본', floors: [[225, 222, 215], [28, 25, 22]], bar: ['#e1ded7', '#1c1916'] }];
const RAYS = [['glass', '프리즘'], ['leaf', '나뭇잎'], ['beam', '한 줄기']];
const RAY = { leaf: 0, beam: 1, glass: 2 };
const DUSKS = [['lamp', '램프'], ['moon', '달빛'], ['candle', '촛불'], ['stars', '별빛'], ['rain', '비 오는 창'], ['snow', '눈 오는 밤']]; // 순서는 turntable.js의 NIGHTS와 같음
const duskNow = () => Math.max(0, DUSKS.findIndex(d => d[0] === S.dusk));
const FONTS = [
  { id: 'base', name: '기본', fam: 'Av,"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR"' },
  { id: 'dodum', name: '고운돋움', fam: 'Quick,Dodum', load: ['Quick', 'Dodum'] },
  { id: 'batang', name: '고운바탕', fam: 'Garam,Batang', load: ['Garam', 'Batang'] },
  { id: 'song', name: '송명', fam: 'Fell,Song', load: ['Fell', 'Song'] },
  { id: 'diph', name: '산하엽', fam: 'Corm,Diph', load: ['Corm', 'Diph'] },
  { id: 'type', name: '타자기', fam: 'Elite,Coding', load: ['Elite', 'Coding'] },
];
const themeNow = () => THEMES.find(t => t.id === S.theme) || THEMES[0];
const fontNow = () => FONTS.find(f => f.id === S.font) || FONTS[0];
const fontReady = f => Promise.all((f.load || ['Av']).map(n => document.fonts.load(`20px ${n}`, 'A가').catch(() => {})));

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

function lookSheet() {
  const press = e => { for (const b of e.currentTarget.parentNode.querySelectorAll('button')) b.setAttribute('aria-pressed', b === e.currentTarget); };
  const theme = t => el('button', { class: 'skin', 'data-skin': t.id, 'aria-pressed': String(themeNow() === t), onclick: e => { S.theme = t.id; press(e); drawLook(); saveState(); } },
    el('span', { class: 'mini-deck' }, el('i'), el('u')), el('b', {}, t.name));
  const ray = ([id, name]) => el('button', { class: 'ray ' + id, 'aria-pressed': String(S.rays === id), onclick: e => { S.rays = id; press(e); drawLook(); saveState(); } }, el('span', {}, el('img', { alt: '', src: Deck.sample(RAY[id]).toDataURL('image/jpeg', .9) })), el('b', {}, name));
  const dusk = ([id, name], i) => el('button', { class: 'ray', 'aria-pressed': String(duskNow() === i), onclick: e => { S.dusk = id; press(e); drawLook(); saveState(); } }, el('span', {}, el('img', { alt: '', src: Deck.sample(i, true).toDataURL('image/jpeg', .9) })), el('b', {}, name));
  const mode = ([k, n]) => el('button', { 'aria-pressed': String(S.light === k), onclick: e => { S.light = k; press(e); drawLight(); saveState(); } }, n);
  const font = f => el('button', { class: 'face', 'aria-pressed': String(fontNow() === f), style: `font-family:${f.fam},sans-serif`, onclick: async e => {
    press(e); await fontReady(f); S.font = f.id; drawLook(); labelUrl.clear(); picFor = null; const t = S.tracks.get(S.cur); if (t) showPicture(t); saveState();
  } }, el('span', {}, f.name), el('small', {}, 'The Godfather'), icon('check', 's'));
  openSheet(topbar('꾸미기', listSheet),
    el('h3', {}, '테마'), el('div', { class: 'skins', role: 'group', 'aria-label': '테마' }, ...THEMES.map(theme)),
    el('h3', {}, '화면'), el('div', { class: 'seg bare3', role: 'group', 'aria-label': '낮과 밤' }, ...[['auto', '자동'], ['day', '낮'], ['night', '밤']].map(mode)),
    el('h3', {}, '낮에 드는 빛'), el('div', { class: 'rays', role: 'group', 'aria-label': '낮에 드는 빛' }, ...RAYS.map(ray)),
    el('h3', {}, '밤 분위기'), el('div', { class: 'rays dusks', role: 'group', 'aria-label': '밤 분위기' }, ...DUSKS.map(dusk)),
    el('h3', {}, '글꼴'), el('div', { class: 'faces', role: 'group', 'aria-label': '글꼴' }, ...FONTS.map(font)));
}
