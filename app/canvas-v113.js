/* v1.12.1: 右键菜单可靠关闭 + 右键拖拽框选（拖到边缘自动平移，可跨屏大范围多选）
   只叠加交互，不改节点 / 连线数据。最后加载，优先于旧手势。 */
'use strict';
const MZ113 = {
  active: false,
  right: false,
  startW: null,
  startS: null,
  lastClient: null,
  base: [],
  moved: false,
  raf: 0,
  timer: 0,
  suppressUntil: 0,
  ctxWasOpen: false
};

function mz113Ui(target) {
  return !!(target && target.closest && target.closest(
    '.hud,.mini,.qmenu,.modebar,.ctx,.selbar,.inkbar,.filterbar,.flagbar,.textbar,' +
    '.panel,.drawer,.modal,.dialog,.dlg,.flyout17,.inspector,.sidebar,.tbar,' +
    '.onboard,.mOnboard,.mSet,.set,.rot-hint19,.rot-dot19'
  ));
}
function mz113StageRect() { return stage.getBoundingClientRect(); }
function mz113StagePoint(clientX, clientY) {
  const r = mz113StageRect();
  return { x: clientX - r.left, y: clientY - r.top };
}
function mz113WorldToStage(p) {
  const a = (view.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: view.x + (p.x * c - p.y * s) * view.s, y: view.y + (p.x * s + p.y * c) * view.s };
}

function mz113Update() {
  if (!MZ113.active || !cur) return;
  const mq = $('#marquee');
  const r = mz113StageRect();
  const s0 = mz113WorldToStage(MZ113.startW);
  const s1 = mz113StagePoint(MZ113.lastClient.x, MZ113.lastClient.y);
  const L = Math.min(s0.x, s1.x), T = Math.min(s0.y, s1.y);
  const W = Math.abs(s1.x - s0.x), H = Math.abs(s1.y - s0.y);
  if (W < 1 && H < 1) { mq.style.display = 'none'; return; }
  mq.style.display = 'block';
  mq.style.left = L + 'px';
  mq.style.top = T + 'px';
  mq.style.width = W + 'px';
  mq.style.height = H + 'px';
  const pts = [[L, T], [L + W, T], [L + W, T + H], [L, T + H]].map(([x, y]) => toWorld(r.left + x, r.top + y));
  const a = { x: Math.min(...pts.map(p => p.x)), y: Math.min(...pts.map(p => p.y)) };
  const b = { x: Math.max(...pts.map(p => p.x)), y: Math.max(...pts.map(p => p.y)) };
  const ids = new Set(MZ113.base);
  cur.nodes.forEach(n => {
    if (nodeHidden(n)) return;
    const h = nodeH(n);
    const hit = typeof polyRectHit19 === 'function'
      ? polyRectHit19(n.x, n.y, n.w, h, pts)
      : !(n.x < a.x || n.x + n.w > b.x || n.y < a.y || n.y + h > b.y);
    if (hit) ids.add(n.id);
  });
  setSelMany([...ids]);
  syncSelUI();
}

function mz113StopAutoPan() {
  if (MZ113.timer) { clearInterval(MZ113.timer); MZ113.timer = 0; }
}
function mz113EdgeDelta() {
  const r = mz113StageRect();
  const p = mz113StagePoint(MZ113.lastClient.x, MZ113.lastClient.y);
  const M = 40, MAX = 18;
  let dx = 0, dy = 0;
  if (p.x < M) dx = (M - p.x) / M * MAX;
  else if (p.x > r.width - M) dx = -(p.x - (r.width - M)) / M * MAX;
  if (p.y < M) dy = (M - p.y) / M * MAX;
  else if (p.y > r.height - M) dy = -(p.y - (r.height - M)) / M * MAX;
  return { x: Math.max(-MAX, Math.min(MAX, dx)), y: Math.max(-MAX, Math.min(MAX, dy)) };
}
function mz113Nudge() {
  if (!MZ113.active) return;
  const d = mz113EdgeDelta();
  if (!d.x && !d.y) return;
  view.x += d.x;
  view.y += d.y;
  applyView();
}
function mz113AutoPan() {
  mz113StopAutoPan();
  /* 用 setInterval 而不是 rAF：窗口失焦 / 被遮挡时 rAF 会被节流，拖到边缘就不动了 */
  MZ113.timer = setInterval(() => {
    if (!MZ113.active) { mz113StopAutoPan(); return; }
    const d = mz113EdgeDelta();
    if (!d.x && !d.y) return;
    view.x += d.x;
    view.y += d.y;
    applyView();
    mz113Update();
  }, 16);
}

function mz113Finish() {
  const mq = $('#marquee');
  mq.style.display = 'none';
  mz113StopAutoPan();
  /* 只有真的拖过才吃掉 contextmenu；单纯右键仍要弹「添加节点」 */
  if (MZ113.right && MZ113.moved) MZ113.suppressUntil = Date.now() + 650;
  MZ113.active = false;
  MZ113.startW = null;
  MZ113.startS = null;
  MZ113.lastClient = null;
  MZ113.base = [];
  MZ113.moved = false;
}

function mz113StartMarquee(e, right) {
  if (!cur) return;
  if (MZ113.active) mz113Finish();
  MZ113.active = true;
  MZ113.right = !!right;
  MZ113.startW = toWorld(e.clientX, e.clientY);
  MZ113.startS = mz113StagePoint(e.clientX, e.clientY);
  MZ113.lastClient = { x: e.clientX, y: e.clientY };
  MZ113.base = [...(e.shiftKey || e.ctrlKey || e.metaKey ? selSet : [])];
  MZ113.moved = false;
  $('#marquee').style.display = 'none';

  const move = ev => {
    if (!MZ113.active) return;
    MZ113.lastClient = { x: ev.clientX, y: ev.clientY };
    const p = mz113StagePoint(ev.clientX, ev.clientY);
    if (!MZ113.moved && Math.hypot(p.x - MZ113.startS.x, p.y - MZ113.startS.y) < 4) return;
    if (!MZ113.moved) {
      MZ113.moved = true;
      /* 拖拽真正开始：先收起所有浮层，避免右键框选时菜单挡在画布上 */
      if (typeof closeCtx === 'function') closeCtx();
      if (typeof closeQ === 'function') closeQ();
    }
    mz113Nudge();
    mz113Update();
    mz113AutoPan();
  };
  const up = () => {
    window.removeEventListener('mousemove', move, true);
    window.removeEventListener('mouseup', up, true);
    const moved = MZ113.moved;
    const right = MZ113.right;
    mz113Finish();
    if (!moved && !right) { setSel(null); syncSelUI(); }
  };
  window.addEventListener('mousemove', move, true);
  window.addEventListener('mouseup', up, true);
  window.addEventListener('blur', up, true);
}

/* 左键 Shift / 框选模式也升级为带边缘自动平移的框选 */
startMarquee = function (e) { mz113StartMarquee(e, false); };

/* 右键按在空白处：先当框选候选；没拖动就照常弹「添加节点」菜单 */
stage.addEventListener('mousedown', e => {
  if (e.button !== 2 || !cur) return;
  if (e.target.closest('.node')) return;
  if (mz113Ui(e.target)) return;
  e.preventDefault();
  mz113StartMarquee(e, true);
}, true);

/* 记录「按下前菜单是否开着」：index 里的 document mousedown 会先把菜单关掉，
   这里在 window 捕获阶段抢先记下来，contextmenu 才知道这次右键是用来关菜单的。 */
window.addEventListener('mousedown', e => {
  const ctx = $('#ctx');
  MZ113.ctxWasOpen = !!(ctx && ctx.classList.contains('on') && !e.target.closest('#ctx'));
}, true);

/* 右键拖完后的 contextmenu 必须吃掉，避免框选结束又弹菜单 */
window.addEventListener('contextmenu', e => {
  if (Date.now() < MZ113.suppressUntil || (MZ113.active && MZ113.moved)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    return;
  }
  const ctx = $('#ctx');
  if (ctx && ctx.classList.contains('on') && e.target.closest('#ctx')) {
    /* 菜单就弹在鼠标下面，再点右键也应该能收起，而不是只能点菜单项 */
    e.preventDefault();
    e.stopImmediatePropagation();
    closeCtx();
    return;
  }
  if (MZ113.ctxWasOpen && !e.target.closest('#ctx') && !e.target.closest('.node')) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeCtx();
    MZ113.ctxWasOpen = false;
    return;
  }
}, true);

/* 左键 / 右键按下时都记下菜单原本是否开着，供工具栏按钮做真正的开关。
   每次都覆盖旧值：否则左键点空白关掉菜单后，下一次点「添加节点」会被旧状态误判成「本来开着」。 */
window.addEventListener('pointerdown', e => {
  const ctx = $('#ctx');
  MZ113.ctxWasOpen = !!(ctx && ctx.classList.contains('on') && !e.target.closest('#ctx'));
  if (e.button !== 0) return;
  const q = $('#qmenu');
  if (q && q.classList.contains('on') && !e.target.closest('#qmenu')) closeQ();
}, true);

/* 顶栏「添加节点」按钮：开着就关，关着才开 */
window.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('#openCtxBtn')) {
    /* 点到别处就清掉旧标记，避免下一次点按钮被误判 */
    MZ113.ctxWasOpen = false;
    return;
  }
  if (MZ113.ctxWasOpen) {
    e.preventDefault();
    e.stopImmediatePropagation();
    closeCtx();
  }
  MZ113.ctxWasOpen = false;
}, true);
