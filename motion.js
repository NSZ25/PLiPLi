'use strict';
/* 움직임. 누르는 느낌, 창이 올라오고 넘어가는 것, 고른 표시가 미끄러지는 것은 전부 여기서 함.
   아이폰 창과 같은 곡선(IOS)을 쓰고, 기기에서 '동작 줄이기'를 켜면 움직이지 않음. */
const IOS = 'cubic-bezier(.32,.72,0,1)';
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const glide = (n, frames, o = {}) => { if (!n || calm() || !n.isConnected) return null; const a = n.animate(frames, { duration: 380, easing: IOS, ...o }); a.finished.catch(() => {}); return a; };

/* ───────── 누르는 느낌 ─────────
   사파리는 손가락으로 누를 때 :active를 잘 안 켜 주니까 직접 .down을 붙임. 짧게 톡 쳐도 눌린 게 보임 */
{
  let held = null, x0 = 0, y0 = 0, tm = 0;
  const drop = tap => { if (!held) return; const b = held; held = null; clearTimeout(tm); if (tap) b.classList.add('down'); setTimeout(() => b.classList.remove('down'), tap ? 90 : 0); };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest?.('button'); drop(false); if (!b || b.disabled || e.button) return;
    held = b; x0 = e.clientX; y0 = e.clientY; tm = setTimeout(() => { if (held === b) b.classList.add('down'); }, e.pointerType === 'touch' ? 45 : 0); // 화면을 밀 때는 안 눌리게 조금 기다림
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', e => { if (held && Math.hypot(e.clientX - x0, e.clientY - y0) > 12) drop(false); }, { capture: true, passive: true });
  document.addEventListener('pointerup', () => drop(true), { capture: true, passive: true });
  document.addEventListener('pointercancel', () => drop(false), { capture: true, passive: true });
}

/* ───────── 고른 표시가 옆으로 미끄러짐 ───────── */
new MutationObserver(rs => {
  const boxes = new Map();
  for (const r of rs) {
    const n = r.target, on = n.getAttribute('aria-pressed'), box = n.parentNode; if (on === r.oldValue || !box?.matches?.('.seg,.trio')) continue;
    const p = boxes.get(box) || {}; if (on === 'true') p.to = n; else if (r.oldValue === 'true') p.from = n; boxes.set(box, p);
  }
  for (const { from, to } of boxes.values()) if (from && to && from !== to) { const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (a.width && b.width) glide(to, [{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scaleX(${a.width / b.width})` }, { transform: 'none' }], { pseudoElement: '::before', duration: 400 }); }
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'], attributeOldValue: true });

/* ───────── 창 ─────────
   openSheet로 내용을 바꾸면 앞으로 갈 때는 오른쪽에서 밀려 들어오고, goBack으로 부르면 되돌아 나감 */
const sheet = document.getElementById('sheet'), sheetIn = document.getElementById('sheetIn'), veil = document.getElementById('veil');
sheet.tabIndex = -1;
let turn = { way: 'push' }, running = [], ghosts = [], closing = null;
const withTurn = (t, fn) => { const was = turn; turn = t; try { return fn(); } finally { turn = was; } };
const isFull = () => sheet.matches('.letter,.book'); // 편지와 책은 화면 전체
const goBack = fn => withTurn({ way: 'pop' }, fn);
const inSheet = n => { const a = n.getBoundingClientRect(), b = sheet.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width }; };
function settle() { for (const a of running) a.cancel(); running = []; for (const g of ghosts) g.remove(); ghosts = []; sheet.classList.remove('moving'); sheetIn.classList.remove('sliding'); }
function openSheet(...kids) {
  const t = turn, fresh = !sheet.open, full = isFull(); settle();
  if (closing) { closing.cancel(); closing = null; sheet.classList.remove('leaving'); }
  if (sheetIn.contains(document.activeElement)) document.activeElement.blur();
  const live = !fresh && !calm() && t.way !== 'none', box = sheet.getBoundingClientRect(), start = live && t.from ? inSheet(t.from) : null, hole = live && t.way === 'unfold' ? t.from.getBoundingClientRect() : null; let g = null;
  if (live) { // 지나가는 화면을 그대로 옮겨 담아 뒀다가 밀어냄
    const at = sheet.scrollTop, inner = document.createElement('div'); g = document.createElement('div'); g.inert = true; g.setAttribute('aria-hidden', 'true'); g.className = `passing ${sheet.className} ${sheetIn.className}`; g.style.height = box.height + 'px'; inner.className = 'was'; inner.append(...sheetIn.childNodes); g.append(inner);
    if (full) { const c = getComputedStyle(sheet); g.classList.add('ps-full'); g.style.backgroundImage = c.backgroundImage; g.style.backgroundSize = c.backgroundSize; g.style.backgroundPosition = c.backgroundPosition; g.style.backgroundColor = c.backgroundColor; document.body.append(g); } else sheet.append(g);
    g.scrollTop = at; ghosts.push(g);
  }
  sheet.className = ''; sheetIn.className = ''; sheetIn.replaceChildren(...kids.filter(Boolean)); if (fresh) { sheet.showModal(); sheet.focus({ preventScroll: true }); } sheet.scrollTop = 0; veil.classList.add('on');
  queueMicrotask(() => { if (!sheet.open || closing) return; arrive(t, g, box, fresh, full, start, hole); });
}
const arise = () => glide(sheet, innerWidth >= 700 ? [{ opacity: 0, transform: 'translateY(34px) scale(.955)' }, { opacity: 1, transform: 'none' }] : [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: innerWidth >= 700 ? 440 : 520 });
/* 안에서 펼쳐지는 것이 있어도 다 펼쳐진 뒤의 높이를 잼 */
const tall = () => { sheet.classList.add('measuring'); const h = sheet.offsetHeight; sheet.classList.remove('measuring'); return h; };
/* 재킷 자리만큼만 보이게 오려 둠 */
const holeOf = r => `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 3px)`;
function arrive(t, g, box, fresh, full, start, hole) {
  const letter = isFull(), isBook = sheet.classList.contains('book'), run = (...a) => { const x = glide(...a); if (x) running.push(x); };
  if (fresh || !g) { const a = fresh && !letter ? arise() : fresh && isBook ? glide(sheet, [{ opacity: 0, transform: 'translateY(46px)' }, { opacity: 1, transform: 'none' }], { duration: 420 }) : null; if (a) { running.push(a); a.finished.then(() => { running = running.filter(x => x !== a); }, () => {}); } return; }
  if (full || letter) { // 편지는 화면 전체라서 겹쳐서 바뀜
    if (!full) { g.classList.add('ps-card'); g.style.cssText += `;left:${box.left}px;top:${box.top}px;width:${box.width}px`; const at = g.scrollTop; document.body.append(g); g.scrollTop = at; }
    if (hole && isBook) { // 속지가 재킷에서 펼쳐짐
      run(g, [{ opacity: 1 }, { opacity: 1 }], { duration: 620 }); run(sheet, [{ clipPath: holeOf(hole) }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }], { duration: 620 }); run(sheetIn, [{ opacity: 0 }, { opacity: 1 }], { duration: 340, delay: 150, fill: 'backwards' });
    } else if (t.way === 'foldin' && full && !letter && t.to?.()) { // 다시 재킷 안으로
      sheet.append(g); const to = t.to().getBoundingClientRect(); run(g, [{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: holeOf(to) }], { duration: 480, fill: 'forwards' }); run(g, [{ opacity: 1 }, { opacity: 0 }], { duration: 170, delay: 330, fill: 'forwards' }); run(g.firstChild, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
    } else if (isBook) { run(g, [{ opacity: 1 }, { opacity: 1 }], { duration: 280 }); run(sheet, [{ opacity: 0 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' }); } else { run(g, [{ opacity: 1 }, { opacity: letter ? 1 : 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' }); if (!letter) { const a = arise(); if (a) running.push(a); } }
  } else {
    const W = sheet.clientWidth, h0 = box.height, h1 = tall(), d = { duration: 460 }, goal = t.to?.(), end = goal ? inSheet(goal) : null; sheet.classList.add('moving');
    if (start && end) { // 고른 봉투가 제자리로 날아옴
      const s = start.w / end.w, fly = `translate(${start.x - end.x}px,${start.y - end.y}px) scale(${s})`;
      if (t.way === 'zoom') { t.from.style.visibility = 'hidden'; goal.style.transformOrigin = '0 0'; run(goal, [{ transform: fly }, { transform: 'none' }], { duration: 560 }); for (const n of goal.parentNode.children) if (n !== goal) run(n, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 240, fill: 'backwards' }); for (const n of sheetIn.children) if (!n.contains(goal)) run(n, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 160, fill: 'backwards' }); run(g, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); }
      else { t.from.style.transformOrigin = '0 0'; for (const n of t.from.parentNode.children) if (n !== t.from) run(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }); g.classList.add('ps-front', 'ps-clear'); goal.style.visibility = 'hidden'; for (const n of g.firstChild.children) if (!n.contains(t.from)) run(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }); run(t.from, [{ transform: 'none' }, { transform: `translate(${end.x - start.x}px,${end.y - start.y}px) scale(${end.w / start.w})` }], { duration: 500, fill: 'forwards' }); run(sheetIn, [{ opacity: 0 }, { opacity: 1 }], { duration: 320 }); setTimeout(() => { goal.style.visibility = ''; glide(goal, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); }, 380); run(g, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 380, fill: 'forwards' }); }
    } else if (t.way === 'fade') { run(g, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }); run(sheetIn, [{ opacity: 0 }, { opacity: 1 }], { duration: 320 }); }
    else {
      const back = t.way === 'pop'; sheetIn.classList.add('sliding'); g.classList.add(back ? 'ps-front' : 'ps-behind');
      run(sheetIn, back ? [{ transform: `translateX(${-W * .28}px)`, opacity: .35 }, { transform: 'none', opacity: 1 }] : [{ transform: `translateX(${W}px)` }, { transform: 'none' }], d);
      run(g, back ? [{ transform: 'none' }, { transform: `translateX(${W}px)` }] : [{ transform: 'none', opacity: 1 }, { transform: `translateX(${-W * .28}px)`, opacity: .35 }], { ...d, fill: 'forwards' });
    }
    if (Math.abs(h0 - h1) > 1) run(sheet, [{ height: h0 + 'px' }, { height: h1 + 'px' }], d);
  }
  const mine = running; Promise.allSettled(mine.map(a => a.finished)).then(() => { if (running === mine) settle(); });
}
function closeSheet(y = 0, fast = false) {
  if (!sheet.open || closing) return; settle(); if (sheetIn.contains(document.activeElement)) document.activeElement.blur(); veil.style.opacity = ''; veil.classList.remove('on');
  const letter = isFull(), wide = innerWidth >= 700;
  const a = glide(sheet, letter ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: sheet.classList.contains('book') ? 'translateY(40px)' : 'none' }] : wide ? [{ opacity: 1, transform: `translateY(${y}px)` }, { opacity: 0, transform: `translateY(${y + (y ? 160 : 26)}px) scale(.97)` }] : [{ transform: `translateY(${y}px)` }, { transform: 'translateY(100%)' }], { duration: letter ? 260 : wide ? 230 : fast ? 260 : 340, easing: wide || letter ? 'ease-out' : IOS, fill: 'forwards' });
  sheet.style.transform = ''; if (!a) return sheet.close();
  closing = a; sheet.classList.add('leaving'); a.finished.then(() => { if (closing !== a) return; sheet.close(); closing = null; sheet.classList.remove('leaving'); a.cancel(); }, () => {});
}
sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
sheet.addEventListener('click', e => { if (e.target !== sheet || isFull()) return; const r = sheet.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeSheet(); });

/* 창을 아래로 끌어서 닫기 */
{
  let on = 0, x0 = 0, y0 = 0, dy = 0, py = 0, pt = 0, v = 0;
  sheet.addEventListener('touchstart', e => {
    on = 0; if (e.touches.length > 1 || closing || running.length || calm() || isFull()) return;
    if (e.target === sheet && e.touches[0].clientY < sheet.getBoundingClientRect().top || e.target.closest('input[type=range],textarea,.field,.dial,.swatches,.dress canvas')) return;
    if (sheet.scrollTop > 0) return; on = 1; x0 = e.touches[0].clientX; y0 = py = e.touches[0].clientY; pt = e.timeStamp; dy = v = 0;
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (!on) return; const { clientX: x, clientY: y } = e.touches[0];
    if (on === 1) { if (y < y0 || Math.abs(x - x0) > y - y0 || sheet.scrollTop > 0) { on = 0; return; } if (e.cancelable) e.preventDefault(); if (y - y0 < 6) return; on = 2; y0 = y; }
    if (e.cancelable) e.preventDefault(); dy = Math.max(0, y - y0); if (e.timeStamp > pt) v = v * .4 + (y - py) / (e.timeStamp - pt) * .6; py = y; pt = e.timeStamp;
    sheet.style.transform = `translateY(${dy}px)`; veil.style.opacity = 1 - Math.min(1, dy / sheet.offsetHeight) * .85;
  }, { passive: false });
  const end = () => { if (on !== 2) { on = 0; return; } on = 0; if (v > .55 && dy > 12 || dy > sheet.offsetHeight * .32) return closeSheet(dy, v > .9); sheet.style.transform = ''; veil.style.opacity = ''; glide(sheet, [{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420 }); };
  sheet.addEventListener('touchend', end); sheet.addEventListener('touchcancel', end);
}

/* ───────── 작은 움직임 ───────── */
/* 글자 묶음을 옆으로 넘기듯 바꿈: 옛 글자는 나가고 새 글자가 들어옴 */
function carry(box, dir, change) {
  if (calm() || !box.offsetWidth) return change(); const old = box.cloneNode(true); for (const n of [old, ...old.querySelectorAll('[id]')]) { if (n.id) n.classList.add('as-' + n.id); n.removeAttribute('id'); }
  old.inert = true; old.setAttribute('aria-hidden', 'true'); old.style.cssText = `position:absolute;left:${box.offsetLeft}px;top:${box.offsetTop}px;width:${box.offsetWidth}px;height:${box.offsetHeight}px;margin:0;pointer-events:none`;
  for (const n of box.parentNode.querySelectorAll(':scope>.gone')) n.remove(); old.classList.add('gone'); box.after(old); change();
  const a = glide(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-22 * dir}px)` }], { duration: 150, easing: 'ease-in', fill: 'forwards' }); if (a) a.finished.then(() => old.remove(), () => old.remove()); else old.remove();
  glide(box, [{ opacity: 0, transform: `translateX(${30 * dir}px)` }, { opacity: 1, transform: 'none' }], { duration: 440, delay: 90, fill: 'backwards' });
}
/* 그림을 겹쳐서 녹이듯 바꿈 */
function melt(cv) {
  if (calm() || !cv.isConnected) return; const box = cv.parentNode; for (const n of box.querySelectorAll('.melting')) n.remove(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0);
  c.className = 'melting'; c.style.cssText = `position:absolute;left:${cv.offsetLeft}px;top:${cv.offsetTop}px;width:${cv.offsetWidth}px;height:${cv.offsetHeight}px;margin:0;pointer-events:none`; cv.after(c);
  const a = glide(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 40, easing: 'ease-in-out', fill: 'both' }); if (a) a.finished.then(() => c.remove(), () => c.remove()); else c.remove();
}
/* 자리가 바뀌는 것을 미끄러지게 */
function flip(n, change) { const a = n.getBoundingClientRect(); change(); const b = n.getBoundingClientRect(); if (a.width && b.width) glide(n, [{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 420 }); }
/* 잠깐 흐려졌다가 바뀐 모습으로 */
async function dissolve(nodes, change) { nodes = nodes.filter(n => n && n.offsetWidth); const out = nodes.map(n => glide(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: 'ease-out', fill: 'forwards' })).filter(Boolean); await Promise.allSettled(out.map(a => a.finished)); await change(); for (const a of out) a.cancel(); for (const n of nodes) glide(n, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }); }
const pop = n => glide(n, [{ opacity: 0, transform: 'scale(.55)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,1.5,.5,1)' });
/* 펼치고 접기 */
function unfoldIn(n) { const h = n.offsetHeight; const a = glide(n, [{ height: 0, opacity: 0, overflow: 'hidden' }, { height: h + 'px', opacity: 1, overflow: 'hidden' }], { duration: 400 }); return a; }
function foldAway(n) { n.inert = true; const h = n.offsetHeight, a = glide(n, [{ height: h + 'px', opacity: 1, overflow: 'hidden' }, { height: 0, opacity: 0, overflow: 'hidden', paddingTop: 0, paddingBottom: 0 }], { duration: 300, fill: 'forwards' }); if (a) a.finished.then(() => n.remove(), () => n.remove()); else n.remove(); }
