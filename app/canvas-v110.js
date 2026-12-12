/* v1.10：画布移动补充、本地 API 控制入口、启动加载屏与打开画布进度条。
 * 这一层只叠加能力和动画，不改节点/连线数据，也不改 v1.9.2 的鼠标锚点旋转。 */
'use strict';
const MZ110 = {
  version: '1.10.0',
  booted: false,
  lastApiAt: 0,
  methods: ['health', 'getState', 'listCanvases', 'getCanvas', 'openCanvas', 'setView', 'pan', 'zoom', 'rotate', 'fit', 'resetRotation', 'addNode', 'updateNode', 'selectNode', 'focusNode']
};

/* ================= 启动加载屏 ================= */
function hideBoot110() {
  const el = $('#boot110');
  if (!el || el.classList.contains('done')) return;
  el.classList.add('done');
  MZ110.booted = true;
  setTimeout(() => { try { el.remove(); } catch (e) { /* 忽略 */ } }, 460);
}
function boot110Start() {
  const el = $('#boot110');
  if (!el || MZ110.booted) return;
  /* 数据已经同步读入；让首帧看到完整的铺开过渡，不等图片/字体全部加载。 */
  setTimeout(hideBoot110, 1100);
  window.addEventListener('load', () => setTimeout(hideBoot110, 180), { once: true });
}
boot110Start();

/* ================= 画布打开进度条 ================= */
let load110Timer = 0;
function showLoad110(text) {
  const bar = $('#loadBar110');
  if (!bar) return;
  clearTimeout(load110Timer);
  bar.setAttribute('aria-label', text || '正在打开画布');
  bar.classList.add('on');
}
function hideLoad110(delay = 280) {
  clearTimeout(load110Timer);
  load110Timer = setTimeout(() => { const bar = $('#loadBar110'); if (bar) bar.classList.remove('on'); }, delay);
}
const openCanvas110b = openCanvas;
openCanvas = function (id) {
  showLoad110('正在打开画布');
  const result = openCanvas110b(id);
  hideLoad110(360);
  return result;
};
MZ110.showLoading = showLoad110;
MZ110.hideLoading = hideLoad110;

/* ================= 新增移动方式 1：W/A/S/D 移动画布 ================= */
function saveView110() {
  if (!cur) return;
  cur.view = { x: view.x, y: view.y, s: view.s, rot: view.rot || 0 };
  save();
}
function pan110(dx, dy) {
  if (!cur) return false;
  view.x += Number(dx) || 0;
  view.y += Number(dy) || 0;
  applyView();
  saveView110();
  return true;
}
MZ110.pan = pan110;

function isTyping110() {
  const active = document.activeElement;
  return !!(active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)));
}
function modalOpen110() {
  return !!(document.querySelector('.mask.on') || longEditor15?.classList.contains('on') || pdfReader15?.classList.contains('on') || $('#present')?.classList.contains('on'));
}
window.addEventListener('keydown', e => {
  if (!cur || MZ19.rotating || e.defaultPrevented || e.isComposing) return;
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (isTyping110() || modalOpen110()) return;
  const code = e.code || '';
  const dirs = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
  const dir = dirs[code];
  if (!dir) return;
  e.preventDefault();
  const step = e.shiftKey ? 12 : 56;
  pan110(dir[0] * step, dir[1] * step);
}, false);

/* ================= 新增移动方式 2：Shift + 滚轮平移 ================= */
stage.addEventListener('wheel', e => {
  if (!e.shiftKey || e.ctrlKey || e.altKey || !cur || MZ19.rotating) return;
  if (e.target.closest('.textbar,.flagbar,.qmenu,.hud,.mini,.panel,.sidebar,.drawer,.modal,.dlg,.textbar16,.flagbar16')) return;
  /* 选中旗帜时，Shift+滚轮是旗帜缩放，不抢原行为 */
  const flag = selSet.size === 1 && sel && getNode(sel);
  if (flag && flag.type === 'flag') return;
  let dx = e.deltaX || 0, dy = e.deltaY || 0;
  if (e.deltaMode === 1) { dx *= 16; dy *= 16; }
  if (e.deltaMode === 2) { dx *= 400; dy *= 400; }
  e.preventDefault();
  e.stopImmediatePropagation();
  pan110(-dx, -dy);
}, { capture: true, passive: false });

/* ================= 渲染器 API ================= */
function apiNode110(n, withContent = false) {
  const out = { id: n.id, type: n.type, title: n.title || '', x: Math.round(n.x || 0), y: Math.round(n.y || 0), w: n.w, h: n.h };
  if (withContent && n.content != null) out.content = String(n.content);
  if (n.url) out.url = n.url;
  if (Array.isArray(n.items)) out.items = n.items.map(i => ({ id: i.id, text: i.t, done: !!i.d, due: i.due || null }));
  return out;
}
function apiState110() {
  return {
    ok: true,
    version: MZ110.version,
    canvas: cur ? { id: cur.id, name: cur.name, nodeCount: (cur.nodes || []).length, linkCount: (cur.links || []).length } : null,
    view: { x: Math.round(view.x * 100) / 100, y: Math.round(view.y * 100) / 100, scale: Math.round(view.s * 1000) / 1000, rotation: Math.round((view.rot || 0) * 100) / 100 },
    stage: { width: stage.clientWidth, height: stage.clientHeight },
    selected: sel || null,
    mode,
    theme: store.theme,
    canvasCount: (store.canvases || []).filter(c => !c.trashed).length
  };
}
function apiStagePoint110(x, y) {
  const r = stage.getBoundingClientRect();
  const px = x == null || !Number.isFinite(Number(x)) ? stage.clientWidth / 2 : Number(x);
  const py = y == null || !Number.isFinite(Number(y)) ? stage.clientHeight / 2 : Number(y);
  return { px, py, clientX: r.left + px, clientY: r.top + py };
}
function apiFindCanvas110(id) {
  return (store.canvases || []).find(c => !c.trashed && (c.id === id || c.name === id));
}
function apiSetView110(params) {
  if (!cur) throw new Error('当前没有打开画布，请先调用 openCanvas');
  const p = params || {};
  if (p.x != null && Number.isFinite(Number(p.x))) view.x = Number(p.x);
  if (p.y != null && Number.isFinite(Number(p.y))) view.y = Number(p.y);
  if (p.scale != null && Number.isFinite(Number(p.scale))) view.s = clamp(Number(p.scale), .15, 3.5);
  if (p.rotation != null && Number.isFinite(Number(p.rotation))) view.rot = normDeg19(Number(p.rotation));
  else if (p.rot != null && Number.isFinite(Number(p.rot))) view.rot = normDeg19(Number(p.rot));
  applyView();
  saveView110();
  return apiState110();
}
async function apiHandle110(method, params) {
  const p = params || {};
  try {
    switch (method) {
      case 'health':
      case 'ping':
        return { ok: true, version: MZ110.version, app: '漫纸 Manzhi', time: Date.now() };
      case 'getState':
        return apiState110();
      case 'listCanvases':
        return {
          ok: true,
          active: cur ? cur.id : null,
          canvases: (store.canvases || []).filter(c => !c.trashed).map(c => ({
            id: c.id, name: c.name, nodes: (c.nodes || []).length, links: (c.links || []).length,
            updated: c.updated || null, starred: !!c.starred
          }))
        };
      case 'getCanvas': {
        if (!cur) throw new Error('当前没有打开画布，请先调用 openCanvas');
        return { ok: true, canvas: { id: cur.id, name: cur.name, view: { x: view.x, y: view.y, s: view.s, rot: view.rot || 0 }, nodes: (cur.nodes || []).map(n => apiNode110(n, true)), links: (cur.links || []).map(l => ({ id: l.id, from: l.from, to: l.to, label: l.label || '' })) } };
      }
      case 'openCanvas': {
        const c = apiFindCanvas110(p.canvasId || p.id || p.name);
        if (!c) throw new Error('找不到画布：' + (p.canvasId || p.id || p.name || ''));
        openCanvas(c.id);
        await new Promise(r => setTimeout(r, 80));
        return apiState110();
      }
      case 'setView':
        return apiSetView110(p);
      case 'pan': {
        if (!cur) throw new Error('当前没有打开画布');
        pan110(Number(p.dx) || 0, Number(p.dy) || 0);
        return apiState110();
      }
      case 'zoom': {
        if (!cur) throw new Error('当前没有打开画布');
        const factor = Number(p.factor);
        if (!Number.isFinite(factor) || factor <= 0) throw new Error('factor 必须是大于 0 的数字');
        const pt = apiStagePoint110(p.x, p.y);
        zoomAt(pt.clientX, pt.clientY, clamp(factor, .01, 100));
        saveView110();
        return apiState110();
      }
      case 'rotate': {
        if (!cur) throw new Error('当前没有打开画布');
        const deg = Number(p.degrees != null ? p.degrees : p.deg);
        if (!Number.isFinite(deg)) throw new Error('degrees 必须是数字');
        const pt = apiStagePoint110(p.x, p.y);
        rotateAround19(pt.px, pt.py, deg);
        saveView110();
        return apiState110();
      }
      case 'fit':
        if (!cur) throw new Error('当前没有打开画布');
        fit(); saveView110();
        return apiState110();
      case 'resetRotation': {
        if (!cur) throw new Error('当前没有打开画布');
        if (Math.abs(view.rot || 0) > .01) rotateAround19(stage.clientWidth / 2, stage.clientHeight / 2, -(view.rot || 0));
        saveView110();
        return apiState110();
      }
      case 'addNode': {
        if (!cur) throw new Error('当前没有打开画布');
        const type = String(p.type || 'note');
        if (!TYPES[type]) throw new Error('不支持的节点类型：' + type);
        const n = addNode(type, p.x != null && Number.isFinite(Number(p.x)) ? Number(p.x) : undefined, p.y != null && Number.isFinite(Number(p.y)) ? Number(p.y) : undefined);
        if (p.title != null) n.title = String(p.title);
        if (p.content != null) n.content = String(p.content);
        if (p.url != null && type === 'link') n.url = String(p.url);
        renderAll(); touch(); save();
        return { ok: true, node: apiNode110(n, true), state: apiState110() };
      }
      case 'updateNode': {
        if (!cur) throw new Error('当前没有打开画布');
        const id = String(p.nodeId || p.id || '');
        const n = getNode(id);
        if (!n) throw new Error('找不到节点：' + id);
        if (p.title != null) n.title = String(p.title);
        if (p.content != null) n.content = String(p.content);
        if (p.x != null && Number.isFinite(Number(p.x))) n.x = Number(p.x);
        if (p.y != null && Number.isFinite(Number(p.y))) n.y = Number(p.y);
        if (p.url != null && n.type === 'link') n.url = String(p.url);
        renderAll(); touch(); save();
        return { ok: true, node: apiNode110(n, true) };
      }
      case 'selectNode': {
        if (!cur) throw new Error('当前没有打开画布');
        const id = p.nodeId || p.id || '';
        if (id && !getNode(String(id))) throw new Error('找不到节点：' + id);
        setSel(id ? String(id) : null); syncSelUI();
        return apiState110();
      }
      case 'focusNode': {
        if (!cur) throw new Error('当前没有打开画布');
        const n = getNode(String(p.nodeId || p.id || ''));
        if (!n) throw new Error('找不到节点：' + (p.nodeId || p.id || ''));
        focusNode(n.id); saveView110();
        return apiState110();
      }
      default:
        throw new Error('未知 API 方法：' + method);
    }
  } catch (error) {
    return { ok: false, error: String(error && error.message || error), method };
  }
}
MZ110.handle = apiHandle110;
MZ110.state = apiState110;
const ManzhiAPI = {
  version: MZ110.version,
  methods: MZ110.methods.slice(),
  handle: apiHandle110,
  state: apiState110
};
try { Object.defineProperty(window, 'ManzhiAPI', { value: ManzhiAPI, configurable: true }); } catch (e) { window.ManzhiAPI = ManzhiAPI; }
try { Object.defineProperty(window, 'mzApi', { value: ManzhiAPI, configurable: true }); } catch (e) { /* 忽略 */ }

/* 首次进入时，帮助文案同步提到新的移动方式 */
if (typeof SHORTCUTS16 !== 'undefined') {
  const panHint110 = document.querySelector('#status > span:last-child');
  if (panHint110) panHint110.textContent = panHint110.textContent.replace('Shift+拖空白：框选', 'Shift+滚轮：平移 · W/A/S/D：移动画布 · Shift+拖空白：框选');
}
