/* v1.13：应用内 AI 助手面板（在 v1.12 基础上增加模型切换、附件、技能、外部 MCP）。
   模型请求、MCP 调用仍在主进程 agent-v113.cjs；这里只做界面与对话流。
   命名空间沿用 MZ112，保证既有的自动化脚本与入口不变。 */
'use strict';
const MZ112 = {
  version: '1.13.1',
  open: false,
  busy: false,
  turns: [],
  config: null,
  tools: null,
  attachments: [],
  runId: '',
  menuAnchor: null,
  mcpStatusAt: 0
};

const A112_ICON = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3.2l1.7 5.1 5.1 1.7-5.1 1.7L12 16.8l-1.7-5.1-5.1-1.7 5.1-1.7z"/><path d="M18.4 15.2l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8z"/></svg>';

try { MZ110.version = MZ112.version; } catch (error) { /* 忽略 */ }
try { if (typeof ManzhiAPI !== 'undefined' && ManzhiAPI) ManzhiAPI.version = MZ112.version; } catch (error) { /* 忽略 */ }

/* 应用内 AI 先用离线工具在磁盘上新建画布时，渲染器内存里还没有这张画布。
   这里只把“缺失的那一张”从 data.json 并进来，不覆盖任何已有节点，也不丢弃未保存的编辑。 */
function adoptCanvas112(id) {
  try {
    if (!id || typeof MZ === 'undefined' || !MZ || !MZ.load) return false;
    const raw = MZ.load();
    const list = raw && raw.data && Array.isArray(raw.data.canvases) ? raw.data.canvases : [];
    const found = list.find(canvas => canvas && !canvas.trashed && (canvas.id === id || canvas.name === id));
    if (!found) return false;
    store.canvases = store.canvases || [];
    if (!store.canvases.some(canvas => canvas && canvas.id === found.id)) store.canvases.push(found);
    return true;
  } catch (error) { return false; }
}
const handle110v112 = MZ110.handle;
MZ110.handle = async function (method, params) {
  if (method === 'openCanvas') {
    const p = params || {};
    const id = p.canvasId || p.id || p.name;
    try {
      if (cur && (cur.id === id || cur.name === id)) return MZ110.state();
      const known = (store.canvases || []).some(canvas => canvas && !canvas.trashed && (canvas.id === id || canvas.name === id));
      if (!known) adoptCanvas112(id);
    } catch (error) { /* 忽略 */ }
  }
  return handle110v112(method, params);
};
try { if (typeof ManzhiAPI !== 'undefined' && ManzhiAPI) ManzhiAPI.handle = MZ110.handle; } catch (error) { /* 忽略 */ }

/* ================= 面板 DOM ================= */
const a112 = document.createElement('section');
a112.id = 'agent112';
a112.className = 'agent112';
a112.setAttribute('aria-hidden', 'true');
a112.innerHTML = '<header class="a112-h">'
  + '<span class="a112-spark">' + A112_ICON + '</span>'
  + '<b>AI 助手</b>'
  + '<span class="grow"></span>'
  + '<button class="a112-ib" id="a113McpBtn" title="接入外部 MCP 服务器">MCP</button>'
  + '<button class="a112-ib" id="a113SkillsBtn" title="创建与运行技能">技能</button>'
  + '<button class="a112-ib" id="a112ToolsBtn" title="工具清单与自检">工具</button>'
  + '<button class="a112-ib" id="a112SetBtn" title="模型设置">设置</button>'
  + '<button class="a112-ib" id="a112ClearBtn" title="清空这段对话">清空</button>'
  + '<button class="a112-ib a112-x" id="a112CloseBtn" title="关闭面板（Esc）">×</button>'
  + '</header>'
  + '<div class="a112-log" id="a112Log"></div>'
  + '<div class="a112-in">'
  + '<div class="a113-atts" id="a113Atts" hidden></div>'
  + '<div class="a113-composer">'
  + '<button class="a113-attach" id="a113AttachBtn" title="上传图片、文本或 PDF">+</button>'
  + '<textarea id="a112Input" rows="2" placeholder="让 AI 直接改这张画布，也可以拖文件进来：图片、文本、PDF"></textarea>'
  + '</div>'
  + '<input type="file" id="a113File" multiple hidden accept="image/*,.txt,.md,.json,.csv,.log,.pdf,.html,.js,.ts,.py,.css,.xml,.yaml,.yml">'
  + '<div class="a112-inb">'
  + '<span class="a112-hint">Enter 发送 · Shift+Enter 换行</span>'
  + '<button class="btn sm a112-stop" id="a112StopBtn" hidden>停止</button>'
  + '<button class="a113-modelbtn" id="a112Model" title="切换模型"><span class="ai113-dot" id="a113ModelDot"></span><span class="ai113-name" id="a113ModelName">选择模型</span><span class="ai113-chev">▾</span></button>'
  + '<button class="btn primary sm" id="a112SendBtn">发送</button>'
  + '</div></div>';
document.body.appendChild(a112);

/* 顶栏入口 */
const a112Btn = document.createElement('button');
a112Btn.className = 'btn ghost sm a112-launch';
a112Btn.id = 'agentBtn112';
a112Btn.title = 'AI 助手：用 API 模型直接操作画布（本地 + 外部 MCP）';
a112Btn.innerHTML = A112_ICON + 'AI';
const a112Bar = document.querySelector('#editor .tbar');
if (a112Bar) a112Bar.appendChild(a112Btn);

/* 画布列表侧栏入口 */
try {
  const foot = document.querySelector('#home .side-foot');
  if (foot) {
    const link = document.createElement('button');
    link.className = 'mcp18-link';
    link.id = 'agentLink112';
    link.textContent = 'AI 助手（直接对话改画布）';
    link.onclick = () => { openAgent112(); };
    foot.appendChild(link);
  }
} catch (error) { /* 忽略 */ }

/* ================= 输入区模型选择器 ================= */
const a113Menu = document.createElement('div');
a113Menu.className = 'ai113-menu';
a113Menu.id = 'aiDockMenu113';
a113Menu.hidden = true;
a113Menu.innerHTML = '<div class="ai113-menu-h">选择模型</div><div class="ai113-menu-list" id="aiDockList"></div>'
  + '<div class="ai113-menu-f"><span id="aiDockMcp">MCP 未检测</span><button id="aiDockManage">管理模型…</button></div>';
document.body.appendChild(a113Menu);

function a113ActiveModel() {
  const cfg = MZ112.config;
  if (!cfg) return null;
  return (cfg.models || []).find(item => item.id === cfg.activeModelId) || null;
}
function a113ModelLabel() {
  const cfg = MZ112.config;
  if (!cfg) return '选择模型';
  const active = a113ActiveModel();
  if (active) return active.label || active.model;
  if (!cfg.hasKey && !(cfg.models || []).length) return '选择模型';
  return cfg.model || '选择模型';
}
function a113HasKey() {
  const cfg = MZ112.config;
  if (!cfg) return false;
  const active = a113ActiveModel();
  return active ? !!active.hasKey : !!cfg.hasKey;
}

function a113PlaceDock() {
  /* 模型选择已经移到输入区发送按钮左侧，不再维护右下角胶囊。 */
}
function a113SyncDockState() {
  const name = a113ModelLabel();
  const el = document.getElementById('a113ModelName');
  if (el) el.textContent = name;
  const dot = document.getElementById('a113ModelDot');
  if (dot) {
    dot.className = 'ai113-dot' + (MZ112.busy ? ' busy' : (a113HasKey() ? ' ok' : ' warn'));
  }
}
function a113CloseMenu() {
  a113Menu.hidden = true;
  MZ112.menuAnchor = null;
}
function a113PositionMenu(anchor, direction) {
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  a113Menu.style.left = 'auto';
  a113Menu.style.top = 'auto';
  a113Menu.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
  if (direction === 'up') {
    a113Menu.style.bottom = Math.max(8, window.innerHeight - r.top + 8) + 'px';
  } else {
    a113Menu.style.top = (r.bottom + 7) + 'px';
  }
}
function a113RenderMenu() {
  const list = document.getElementById('aiDockList');
  if (!list) return;
  const cfg = MZ112.config;
  const models = (cfg && cfg.models) || [];
  list.innerHTML = models.length
    ? models.map(item => '<button class="ai113-mi" data-model="' + a112Esc(item.id) + '">'
      + '<span class="ai113-mi-dot' + (item.hasKey ? ' ok' : '') + '"></span>'
      + '<span class="ai113-mi-t"><b>' + a112Esc(item.label || item.model) + '</b><i>' + a112Esc(item.model || '') + (item.baseUrl ? ' · ' + a112Esc(item.baseUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '')) : '') + '</i></span>'
      + (cfg.activeModelId === item.id ? '<span class="ai113-check">✓</span>' : '')
      + '</button>').join('') + '<button class="ai113-add" id="ai113AddFromMenu">＋ 新增模型</button>'
    : '<div class="ai113-empty">还没有模型档案。点下面的「管理模型」填 Base URL、模型名和 Key。</div>';
  list.querySelectorAll('[data-model]').forEach(button => {
    button.onclick = async () => {
      const id = button.dataset.model;
      try {
        const result = await MZ.agentModelUse({ id });
        if (!result || !result.ok) { toast((result && result.error) || '切换失败'); return; }
        MZ112.config = result;
        a112Render();
        a113SyncDockState();
        a113CloseMenu();
        toast('已切换到 ' + a113ModelLabel());
      } catch (error) { toast('切换失败：' + String(error && error.message || error)); }
    };
  });
  const add = document.getElementById('ai113AddFromMenu');
  if (add) add.onclick = () => { a113CloseMenu(); openAgentSettings112(); };
}
async function a113RefreshMcpStatus(force) {
  if (!force && Date.now() - MZ112.mcpStatusAt < 20000) return;
  MZ112.mcpStatusAt = Date.now();
  const el = document.getElementById('aiDockMcp');
  try {
    const result = await MZ.agentTools();
    if (result && result.ok) {
      const external = (result.servers || []).filter(item => item.ok);
      const extra = (result.servers || []).length ? ' · 外部 ' + external.length + '/' + result.servers.length : '';
      if (el) el.textContent = 'MCP ' + (result.mcp || result.count - (result.appCount || 3)) + ' 工具' + extra;
    } else if (el) el.textContent = 'MCP 未就绪';
  } catch (error) { if (el) el.textContent = 'MCP 未检测'; }
}
function a113OpenMenu(anchor, direction) {
  a113RenderMenu();
  MZ112.menuAnchor = anchor;
  a113Menu.hidden = false;
  a113PositionMenu(anchor, direction || 'up');
  a113RefreshMcpStatus();
}
a113Menu.addEventListener('click', event => event.stopPropagation());
document.addEventListener('mousedown', event => {
  if (a113Menu.hidden) return;
  if (a113Menu.contains(event.target)) return;
  if (MZ112.menuAnchor && MZ112.menuAnchor.contains(event.target)) return;
  a113CloseMenu();
});

/* ================= 渲染 ================= */
function a112Esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function a112Text(value) {
  return a112Esc(value).replace(/\n/g, '<br>');
}
function a112Time(ms) {
  return ms >= 1000 ? (ms / 1000).toFixed(1) + 's' : ms + 'ms';
}
function a113Size(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}
function a112StepHTML(step) {
  const state = step.state === 'running' ? 'running' : (step.ok ? 'ok' : 'err');
  const label = step.state === 'running' ? '执行中…' : (step.ok ? a112Time(step.ms) : '失败 · ' + a112Time(step.ms));
  const args = step.args && Object.keys(step.args).length ? JSON.stringify(step.args) : '（无参数）';
  const server = step.server ? '<em>' + a112Esc(step.server) + '</em>' : '';
  return '<details class="a112-step ' + state + '"><summary><i></i><b>' + a112Esc(step.name) + '</b>' + server + '<span>' + label + '</span></summary>'
    + '<pre class="a112-args">' + a112Esc(args) + '</pre>'
    + (step.result ? '<pre class="a112-res">' + a112Esc(step.result) + '</pre>' : '')
    + '</details>';
}
function a113FilesHTML(turn) {
  const files = turn.files || [];
  if (!files.length) return '';
  return '<div class="a113-ufiles">' + files.map(file => '<span class="a113-ufile">'
    + (file.kind === 'image' ? '图片' : '文件') + ' · ' + a112Esc(file.name) + (file.size ? ' · ' + a113Size(file.size) : '') + '</span>').join('') + '</div>';
}
function a112EmptyHTML() {
  return '<div class="a112-empty"><b>在应用里直接和 AI 对话</b>'
    + '<p>它会通过本地 MCP 读写画布，也能调用你接入的外部 MCP。可以拖入图片、文本或 PDF，也可以让它把一套流程做成技能。</p>'
    + '<div class="a112-chips">'
    + '<button data-a112-chip="列出我所有的画布，并告诉我每张有多少个节点">列出我的画布</button>'
    + '<button data-a112-chip="看一下当前画布，把内容总结成 3 个要点，新建一张便签放在画布右边">总结当前画布</button>'
    + '<button data-a112-chip="把当前画布里的待办事项整理成一张待办清单节点">整理成待办</button>'
    + '<button data-a112-chip="把这套流程保存成技能：先看当前画布，再按节点类型分组整理，最后新建一张总结便签">做成技能</button>'
    + '</div></div>';
}
function a113RenderAtts() {
  const box = document.getElementById('a113Atts');
  if (!box) return;
  const files = MZ112.attachments;
  box.hidden = !files.length;
  box.innerHTML = files.map((file, index) => '<span class="a113-chip">'
    + '<b>' + (file.kind === 'image' ? '图片' : (file.kind === 'pdf' ? 'PDF' : '文本')) + '</b>'
    + '<span>' + a112Esc(file.name) + '</span>'
    + '<i>' + a113Size(file.size) + '</i>'
    + '<button data-att-del="' + index + '" title="移除">×</button>'
    + '</span>').join('');
  box.querySelectorAll('[data-att-del]').forEach(button => {
    button.onclick = () => {
      MZ112.attachments.splice(Number(button.dataset.attDel), 1);
      a113RenderAtts();
    };
  });
}
function a112Render() {
  const log = document.getElementById('a112Log');
  if (!log) return;
  if (!MZ112.turns.length) log.innerHTML = a112EmptyHTML();
  else log.innerHTML = MZ112.turns.map(turn => {
    const steps = (turn.steps || []).map(a112StepHTML).join('');
    const status = turn.status && !turn.text ? '<div class="a112-status"><i></i>' + a112Esc(turn.status) + '</div>' : '';
    const error = turn.error ? '<div class="a112-error">' + a112Esc(turn.error) + '</div>' : '';
    return '<div class="a112-turn">'
      + '<div class="a112-u">' + a112Text(turn.user) + a113FilesHTML(turn) + '</div>'
      + '<div class="a112-a">'
      + (steps ? '<div class="a112-steps">' + steps + '</div>' : '')
      + status
      + (turn.text ? '<div class="a112-t">' + a112Text(turn.text) + '</div>' : '')
      + error
      + '</div></div>';
  }).join('');
  a113SyncDockState();
}
function a112Scroll() {
  const log = document.getElementById('a112Log');
  if (log) log.scrollTop = log.scrollHeight;
}

/* ================= 开关 ================= */
function a112Place() {
  try {
    const work = document.querySelector('.work');
    const raw = work ? getComputedStyle(work).getPropertyValue('--inspector-width') : '';
    const offset = parseFloat(raw) || 0;
    a112.style.right = (16 + offset) + 'px';
  } catch (error) { /* 忽略 */ }
}
window.addEventListener('resize', () => { if (MZ112.open) a112Place(); a113PlaceDock(); });
try {
  const workEl = document.querySelector('.work');
  if (workEl && window.MutationObserver) {
    new MutationObserver(() => { if (MZ112.open) a112Place(); }).observe(workEl, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  const editorEl = document.getElementById('editor');
  if (editorEl && window.MutationObserver) {
    new MutationObserver(() => a113PlaceDock()).observe(editorEl, { attributes: true, attributeFilter: ['class', 'style'] });
  }
  const miniEl = document.getElementById('mini19');
  if (miniEl && window.MutationObserver) {
    new MutationObserver(() => a113PlaceDock()).observe(miniEl, { attributes: true, attributeFilter: ['class', 'style'] });
  }
} catch (error) { /* 忽略 */ }

async function openAgent112() {
  MZ112.open = true;
  a112Place();
  a112.classList.add('on');
  a112.setAttribute('aria-hidden', 'false');
  a112Btn.classList.add('on');
  a113CloseMenu();
  try { MZ112.config = await MZ.agentConfig(); } catch (error) { MZ112.config = null; }
  a112Render();
  a113PlaceDock();
  setTimeout(() => { const input = document.getElementById('a112Input'); if (input) input.focus(); }, 60);
  if (MZ112.config && !a113HasKey()) setTimeout(() => toast('先在「设置」或输入区的模型按钮里填模型 API Key'), 240);
}
function closeAgent112() {
  MZ112.open = false;
  a112.classList.remove('on');
  a112.setAttribute('aria-hidden', 'true');
  a112Btn.classList.remove('on');
  a113CloseMenu();
  a113PlaceDock();
}
function toggleAgent112() { MZ112.open ? closeAgent112() : openAgent112(); }

/* ================= 附件 ================= */
const A113_TEXT_EXT = ['txt', 'md', 'markdown', 'json', 'csv', 'tsv', 'log', 'yml', 'yaml', 'xml', 'html', 'htm', 'css', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs', 'rb', 'php', 'sh', 'ps1', 'bat', 'sql', 'ini', 'toml'];
function a113Ext(name) {
  const text = String(name || '');
  const index = text.lastIndexOf('.');
  return index >= 0 ? text.slice(index + 1).toLowerCase() : '';
}
function a113DataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}
let a113PdfLib = null;
async function a113PdfToText(file) {
  if (!a113PdfLib) {
    a113PdfLib = import(new URL('vendor/pdfjs/pdf.min.mjs', document.baseURI).href).then(lib => {
      lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return lib;
    }).catch(error => { a113PdfLib = null; throw error; });
  }
  const lib = await a113PdfLib;
  const buffer = await file.arrayBuffer();
  const doc = await lib.getDocument({
    data: new Uint8Array(buffer),
    cMapUrl: new URL('vendor/pdfjs/cmaps/', document.baseURI).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('vendor/pdfjs/standard_fonts/', document.baseURI).href,
    wasmUrl: new URL('vendor/pdfjs/wasm/', document.baseURI).href,
    isEvalSupported: false,
    useSystemFonts: true
  }).promise;
  const total = doc.numPages;
  const take = Math.min(total, 15);
  const pages = [];
  let chars = 0;
  for (let index = 1; index <= take; index++) {
    const page = await doc.getPage(index);
    const content = await page.getTextContent();
    const text = (content.items || []).map(item => (item && item.str) || '').join(' ').replace(/\s+/g, ' ').trim();
    if (text) pages.push('第 ' + index + ' 页：' + text);
    chars += text.length;
    if (chars > 40000) break;
  }
  try { await doc.destroy(); } catch (error) { /* 忽略 */ }
  return { text: pages.join('\n\n').slice(0, 40000), note: 'PDF 共 ' + total + ' 页，读取前 ' + take + ' 页' };
}
async function a113FileToAttachment(file) {
  const name = String(file.name || '附件');
  if (file.size > 20 * 1024 * 1024) throw new Error(name + ' 超过 20MB');
  const ext = a113Ext(name);
  if (String(file.type || '').startsWith('image/')) {
    if (file.size > 8 * 1024 * 1024) throw new Error(name + ' 超过 8MB');
    return { kind: 'image', name, size: file.size, mime: file.type || 'image/png', dataUrl: await a113DataUrl(file) };
  }
  if (ext === 'pdf' || file.type === 'application/pdf') {
    if (file.size > 20 * 1024 * 1024) throw new Error(name + ' 超过 20MB');
    const pdf = await a113PdfToText(file);
    if (!pdf.text.trim()) throw new Error(name + ' 没有可提取的文字（可能是扫描件）');
    return { kind: 'text', name, size: file.size, text: pdf.text, note: pdf.note };
  }
  if (String(file.type || '').startsWith('text/') || A113_TEXT_EXT.includes(ext)) {
    if (file.size > 2 * 1024 * 1024) throw new Error(name + ' 超过 2MB');
    return { kind: 'text', name, size: file.size, text: await file.text() };
  }
  throw new Error(name + ' 暂不支持，只能上传图片、文本或 PDF');
}
async function a113AddFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const room = 5 - MZ112.attachments.length;
  if (room <= 0) { toast('最多 5 个附件'); return; }
  if (files.length > room) toast('最多 5 个附件，已取前 ' + room + ' 个');
  for (const file of files.slice(0, room)) {
    try {
      const attachment = await a113FileToAttachment(file);
      MZ112.attachments.push(attachment);
      a113RenderAtts();
    } catch (error) {
      toast(String(error && error.message || error));
    }
  }
}
const a113FileInput = document.getElementById('a113File');
document.getElementById('a113AttachBtn').addEventListener('click', () => a113FileInput.click());
a113FileInput.addEventListener('change', async () => {
  const files = a113FileInput.files;
  await a113AddFiles(files);
  a113FileInput.value = '';
});
a112.addEventListener('dragover', event => { event.preventDefault(); event.stopPropagation(); });
a112.addEventListener('drop', event => {
  event.preventDefault();
  event.stopPropagation();
  a113AddFiles(event.dataTransfer && event.dataTransfer.files);
});

/* ================= 发送 ================= */
async function a112Send(text) {
  const input = document.getElementById('a112Input');
  const content = String(text == null ? (input ? input.value : '') : text).trim();
  if (MZ112.busy) return;
  if (!content && !MZ112.attachments.length) return;
  if (!(typeof MZ !== 'undefined' && MZ && MZ.agentSend)) { toast('应用内 AI 助手只在桌面版可用'); return; }
  const files = MZ112.attachments.slice();
  MZ112.attachments = [];
  a113RenderAtts();
  if (input) input.value = '';
  MZ112.busy = true;
  const sendBtn = document.getElementById('a112SendBtn');
  const stopBtn = document.getElementById('a112StopBtn');
  if (sendBtn) sendBtn.disabled = true;
  if (stopBtn) stopBtn.hidden = false;
  const turn = {
    user: content || '（见附件）',
    text: '',
    status: '准备中…',
    steps: [],
    error: '',
    files: files.map(file => ({ kind: file.kind, name: file.name, size: file.size }))
  };
  MZ112.turns.push(turn);
  if (MZ112.turns.length > 30) MZ112.turns.splice(0, MZ112.turns.length - 30);
  a112Render(); a112Scroll(); a113SyncDockState();

  const history = [];
  MZ112.turns.slice(0, -1).forEach(item => {
    if (item.user) history.push({ role: 'user', content: item.user });
    if (item.text) history.push({ role: 'assistant', content: item.text });
  });
  let context = {};
  try {
    const state = MZ110.state();
    context = {
      canvasName: state.canvas && state.canvas.name,
      canvasId: state.canvas && state.canvas.id,
      nodeCount: state.canvas && state.canvas.nodeCount,
      version: MZ110.version
    };
    if (typeof sel !== 'undefined' && sel && typeof getNode === 'function') {
      const node = getNode(sel);
      if (node) context.selectedTitle = node.title || node.content && String(node.content).slice(0, 30) || '';
    }
  } catch (error) { /* 忽略 */ }

  try {
    const payload = { text: content || '请阅读附件后继续。', history, context, attachments: files };
    const result = await MZ.agentSend(payload);
    if (result && result.ok) {
      if (!turn.text) turn.text = result.finalText || '';
    } else {
      turn.error = (result && result.error) || '调用失败';
    }
  } catch (error) {
    turn.error = String(error && error.message || error);
  } finally {
    MZ112.busy = false;
    turn.status = '';
    if (sendBtn) sendBtn.disabled = false;
    if (stopBtn) stopBtn.hidden = true;
    a112Render(); a112Scroll();
  }
}

/* 主进程事件 */
if (typeof MZ !== 'undefined' && MZ && MZ.onAgentEvent) {
  MZ.onAgentEvent(event => {
    const turn = MZ112.turns[MZ112.turns.length - 1];
    if (!turn || !event) return;
    if (event.type === 'status') turn.status = event.text;
    else if (event.type === 'tools') {
      turn.toolCount = event.count;
      turn.mcpCount = event.mcp;
      turn.servers = event.servers || [];
      MZ112.mcpStatusAt = Date.now();
    } else if (event.type === 'mcp') {
      turn.servers = event.servers || [];
      const bad = (event.servers || []).filter(item => !item.ok);
      if (bad.length) toast('外部 MCP 未连上：' + bad.map(item => item.label).join('、'));
    } else if (event.type === 'tool_start') turn.steps.push({ name: event.name, args: event.args, server: event.server || '', state: 'running', ok: null, ms: 0, result: '' });
    else if (event.type === 'tool_end') {
      const step = turn.steps.slice().reverse().find(item => item.name === event.name && item.state === 'running');
      if (step) { step.state = 'done'; step.ok = !!event.ok; step.ms = event.ms || 0; step.result = event.result || ''; }
    } else if (event.type === 'assistant') { turn.text = event.text || ''; turn.status = ''; }
    else if (event.type === 'error') { turn.error = event.message || '出错了'; turn.status = ''; }
    else if (event.type === 'skill_saved') { toast('AI 新建了技能：' + (event.skill && event.skill.name || '')); }
    else if (event.type === 'done') turn.status = '';
    a112Render(); a112Scroll();
  });
}

/* ================= 模型设置 ================= */
function a112PresetList() {
  return [
    ['OpenAI', 'https://api.openai.com/v1', 'gpt-4o-mini'],
    ['DeepSeek', 'https://api.deepseek.com/v1', 'deepseek-chat'],
    ['豆包·方舟', 'https://ark.cn-beijing.volces.com/api/v3', 'doubao-seed-1-6-250615'],
    ['本地 Ollama', 'http://127.0.0.1:11434/v1', 'qwen2.5:7b']
  ];
}
async function openAgentSettings112() {
  let cfg = null;
  try { cfg = await MZ.agentConfig(); } catch (error) { cfg = null; }
  cfg = cfg || { baseUrl: '', model: '', hasKey: false, apiKeyMasked: '', temperature: 0.2, maxSteps: 10, systemExtra: '', models: [], activeModelId: '' };
  MZ112.config = cfg;
  let editingId = cfg.activeModelId || '';
  const presets = a112PresetList().map(([label, base, model], index) => '<button class="btn sm" data-a112-preset="' + index + '">' + label + '</button>').join('');
  const body = '<p class="m-sub">模型档案会保存在本机。至少填一个，之后可以在输入区发送按钮左侧随时切换。</p>'
    + '<div class="sec">模型库</div><div class="a113-models" id="a113Models"></div>'
    + '<button class="btn sm a113-newmodel" id="a113NewModel">＋ 新增模型</button>'
    + '<div class="sec">当前模型</div><div class="a112-presets">' + presets + '</div>'
    + '<div class="a113-form" id="a113ModelForm">'
    + '<div class="field"><label>显示名称</label><input class="input" id="a113Label" placeholder="例如：写作模型 / 本地 Qwen"></div>'
    + '<div class="field"><label>Base URL</label><input class="input" id="a112Base" placeholder="https://api.openai.com/v1"></div>'
    + '<div class="field"><label>模型名</label><input class="input" id="a112ModelInput" placeholder="gpt-4o-mini" list="a113ModelOptions"><datalist id="a113ModelOptions"></datalist></div>'
    + '<div class="field"><label>API Key</label><input class="input" id="a112Key" type="password" placeholder="粘贴你的 API Key"></div>'
    + '<div class="a112-two"><div class="field"><label>温度</label><input class="input" id="a112Temp" type="number" step="0.1" min="0" max="2" value="0.2"></div>'
    + '<div class="field"><label>最多步数</label><input class="input" id="a112Steps" type="number" step="1" min="1" max="30" value="10"></div></div>'
    + '<div class="field"><label>附加要求（可选）</label><textarea class="input" id="a112Extra" rows="2" placeholder="例如：所有新便签都用中文标题、放在画布右侧"></textarea></div>'
    + '<div class="a113-catalog"><button class="btn sm" id="a113CatalogBtn">从接口读取模型列表</button><div class="a113-catalog-list" id="a113CatalogList"></div></div>'
    + '</div><div class="a112-test" id="a112TestOut"></div>'
    + '<p class="m-sub a112-note">Key 只保存在本机；请求只发往你填的 Base URL。删除档案不会删除对话记录。</p>';
  const footer = '<button class="btn ghost" data-dismiss15>关闭</button><button class="btn" id="a112TestBtn">测试连接</button><button class="btn primary" id="a112SaveBtn">保存并启用</button>';
  const el = dialog15('mAgent112', '模型与档案', body, footer);

  const modelsBox = () => document.getElementById('a113Models');
  const renderModels = () => {
    const list = cfg.models || [];
    const box = modelsBox();
    if (!box) return;
    box.innerHTML = list.length ? list.map(item => '<div class="a113-mrow' + (item.id === cfg.activeModelId ? ' active' : '') + '">'
      + '<span class="a113-mdot' + (item.hasKey ? ' ok' : '') + '"></span>'
      + '<div class="a113-mmeta"><b>' + a112Esc(item.label || item.model) + '</b><span>' + a112Esc(item.model || '') + ' · ' + a112Esc(String(item.baseUrl || '').replace(/^https?:\/\//, '')) + '</span></div>'
      + '<button class="btn sm" data-muse="' + a112Esc(item.id) + '">' + (item.id === cfg.activeModelId ? '使用中' : '使用') + '</button>'
      + '<button class="btn sm ghost" data-medit="' + a112Esc(item.id) + '">编辑</button>'
      + '<button class="btn sm ghost a113-del" data-mdel="' + a112Esc(item.id) + '">删除</button>'
      + '</div>').join('') : '<p class="m-sub">还没有模型档案，填写下面的表单保存第一份。</p>';
    box.querySelectorAll('[data-muse]').forEach(button => {
      button.onclick = async () => {
        const result = await MZ.agentModelUse({ id: button.dataset.muse });
        if (!result || !result.ok) { toast((result && result.error) || '切换失败'); return; }
        cfg = result;
        editingId = cfg.activeModelId;
        MZ112.config = cfg;
        fillForm();
        renderModels();
        a112Render();
        toast('已切换：' + (a113ModelLabel()));
      };
    });
    box.querySelectorAll('[data-medit]').forEach(button => {
      button.onclick = () => {
        const item = (cfg.models || []).find(model => model.id === button.dataset.medit);
        if (!item) return;
        editingId = item.id;
        fillForm();
      };
    });
    box.querySelectorAll('[data-mdel]').forEach(button => {
      button.onclick = async () => {
        const item = (cfg.models || []).find(model => model.id === button.dataset.mdel);
        if (!item) return;
        if (!confirm('删除模型档案「' + (item.label || item.model) + '」？Key 也会从本机配置里移除。')) return;
        const result = await MZ.agentModelDelete({ id: item.id });
        if (!result || !result.ok) { toast((result && result.error) || '删除失败'); return; }
        cfg = result;
        editingId = cfg.activeModelId || '';
        MZ112.config = cfg;
        fillForm();
        renderModels();
        a112Render();
      };
    });
  };
  const fillForm = () => {
    const item = (cfg.models || []).find(model => model.id === editingId) || null;
    const set = (id, value) => { const node = document.getElementById(id); if (node) node.value = value == null ? '' : value; };
    set('a113Label', item ? (item.label || '') : '');
    set('a112Base', item ? item.baseUrl : (cfg.baseUrl || ''));
    set('a112ModelInput', item ? item.model : '');
    set('a112Key', '');
    document.getElementById('a112Key').placeholder = item && item.hasKey ? '已保存 ' + item.apiKeyMasked + '，留空不修改' : '粘贴你的 API Key';
    set('a112Temp', item ? item.temperature : (cfg.temperature != null ? cfg.temperature : 0.2));
    set('a112Steps', cfg.maxSteps || 10);
    set('a112Extra', cfg.systemExtra || '');
    document.getElementById('a113ModelForm').dataset.id = editingId || '';
  };
  renderModels();
  fillForm();

  document.getElementById('a113NewModel').onclick = () => {
    editingId = '';
    fillForm();
    document.getElementById('a113Label').focus();
  };
  el.querySelectorAll('[data-a112-preset]').forEach(button => {
    button.onclick = () => {
      const item = a112PresetList()[Number(button.dataset.a112Preset)];
      if (!item) return;
      document.getElementById('a112Base').value = item[1];
      document.getElementById('a112ModelInput').value = item[2];
      if (!document.getElementById('a113Label').value.trim()) document.getElementById('a113Label').value = item[0];
    };
  });
  const testOut = () => document.getElementById('a112TestOut');
  document.getElementById('a112TestBtn').onclick = async () => {
    const box = testOut();
    box.className = 'a112-test';
    box.textContent = '正在测试…';
    const result = await MZ.agentTest({
      id: editingId || undefined,
      baseUrl: document.getElementById('a112Base').value.trim(),
      model: document.getElementById('a112ModelInput').value.trim(),
      apiKey: document.getElementById('a112Key').value.trim()
    });
    box.className = 'a112-test ' + (result && result.ok ? 'ok' : 'err');
    box.textContent = result && result.ok ? ('连接成功 · ' + result.ms + 'ms · ' + (result.note || '')) : ('连接失败：' + (result && result.error || '未知错误'));
  };
  document.getElementById('a113CatalogBtn').onclick = async () => {
    const box = document.getElementById('a113CatalogList');
    box.innerHTML = '<span class="m-sub">读取中…</span>';
    const result = await MZ.agentModelCatalog({
      id: editingId || undefined,
      baseUrl: document.getElementById('a112Base').value.trim(),
      model: document.getElementById('a112ModelInput').value.trim(),
      apiKey: document.getElementById('a112Key').value.trim()
    });
    if (!result || !result.ok) { box.innerHTML = '<span class="a112-error">' + a112Esc((result && result.error) || '读取失败') + '</span>'; return; }
    const models = result.models || [];
    const options = document.getElementById('a113ModelOptions');
    if (options) options.innerHTML = models.map(id => '<option value="' + a112Esc(id) + '"></option>').join('');
    box.innerHTML = models.length ? models.map(id => '<button class="a113-cat" data-cat="' + a112Esc(id) + '">' + a112Esc(id) + '</button>').join('') : '<span class="m-sub">接口没有返回模型列表</span>';
    box.querySelectorAll('[data-cat]').forEach(button => {
      button.onclick = () => { document.getElementById('a112ModelInput').value = button.dataset.cat; };
    });
  };
  document.getElementById('a112SaveBtn').onclick = async () => {
    const result = await MZ.agentModelSave({
      id: editingId || undefined,
      label: document.getElementById('a113Label').value.trim(),
      baseUrl: document.getElementById('a112Base').value.trim(),
      model: document.getElementById('a112ModelInput').value.trim(),
      apiKey: document.getElementById('a112Key').value.trim(),
      temperature: Number(document.getElementById('a112Temp').value)
    });
    if (!result || !result.ok) { toast((result && result.error) || '保存失败'); return; }
    const extra = await MZ.setAgentConfig({
      maxSteps: Number(document.getElementById('a112Steps').value),
      systemExtra: document.getElementById('a112Extra').value
    });
    cfg = extra && extra.ok ? extra : result;
    editingId = cfg.activeModelId || '';
    MZ112.config = cfg;
    renderModels();
    fillForm();
    a112Render();
    toast('已保存并启用：' + a113ModelLabel());
    el.remove();
  };
}

/* ================= 技能 ================= */
async function openAgentSkills112() {
  let data = null;
  try { data = await MZ.agentSkills(); } catch (error) { data = null; }
  let skills = (data && data.skills) || [];
  let editingId = '';
  const body = '<p class="m-sub">技能是保存在本机的可复用步骤。AI 也能在对话里自己创建技能（agent_skill_create）；这里可以手动新建、编辑、运行。</p>'
    + '<div class="a113-skill-list" id="a113SkillList"></div>'
    + '<div class="sec">新建 / 编辑技能</div>'
    + '<div class="field"><label>技能名</label><input class="input" id="a113SkillName" placeholder="例如：每周待办整理"></div>'
    + '<div class="field"><label>什么时候用</label><input class="input" id="a113SkillDesc" placeholder="例如：每周一早上把上周未完成的待办整理成看板"></div>'
    + '<div class="field"><label>步骤</label><textarea class="input" id="a113SkillSteps" rows="5" placeholder="分点写清楚要读写哪张画布、怎么判断、最后生成什么节点"></textarea></div>'
    + '<div class="a113-skill-actions"><button class="btn primary" id="a113SkillSave">保存技能</button><button class="btn ghost" id="a113SkillReset">清空表单</button></div>'
    + '<p class="m-sub a112-note">技能只保存在本机，不会上传到模型服务；运行时步骤会作为工具结果交给模型。</p>';
  const footer = '<button class="btn ghost" data-dismiss15>关闭</button>';
  const el = dialog15('mAgentSkills112', 'AI 技能', body, footer);
  const listBox = () => document.getElementById('a113SkillList');
  const resetForm = () => {
    editingId = '';
    document.getElementById('a113SkillName').value = '';
    document.getElementById('a113SkillDesc').value = '';
    document.getElementById('a113SkillSteps').value = '';
  };
  const renderList = () => {
    const box = listBox();
    if (!box) return;
    box.innerHTML = skills.length ? skills.map(skill => '<div class="a113-skill">'
      + '<div class="a113-skill-h"><b>' + a112Esc(skill.name) + '</b><span>用过 ' + (skill.uses || 0) + ' 次</span></div>'
      + '<p>' + a112Esc(skill.description || '（没有说明）') + '</p>'
      + '<div class="a113-skill-btns"><button class="btn sm" data-srun="' + a112Esc(skill.id) + '">运行</button>'
      + '<button class="btn sm ghost" data-sedit="' + a112Esc(skill.id) + '">编辑</button>'
      + '<button class="btn sm ghost a113-del" data-sdel="' + a112Esc(skill.id) + '">删除</button></div></div>').join('')
      : '<p class="m-sub">还没有技能。可以让 AI 在对话里创建一个，或在下面手动写一个。</p>';
    box.querySelectorAll('[data-srun]').forEach(button => {
      button.onclick = () => {
        const skill = skills.find(item => item.id === button.dataset.srun);
        if (!skill) return;
        el.remove();
        openAgent112();
        setTimeout(() => {
          const input = document.getElementById('a112Input');
          if (input) { input.value = '运行技能「' + skill.name + '」'; input.focus(); }
        }, 80);
      };
    });
    box.querySelectorAll('[data-sedit]').forEach(button => {
      button.onclick = () => {
        const skill = skills.find(item => item.id === button.dataset.sedit);
        if (!skill) return;
        editingId = skill.id;
        document.getElementById('a113SkillName').value = skill.name;
        document.getElementById('a113SkillDesc').value = skill.description || '';
        document.getElementById('a113SkillSteps').value = skill.instructions || '';
        document.getElementById('a113SkillName').focus();
      };
    });
    box.querySelectorAll('[data-sdel]').forEach(button => {
      button.onclick = async () => {
        const skill = skills.find(item => item.id === button.dataset.sdel);
        if (!skill) return;
        if (!confirm('删除技能「' + skill.name + '」？')) return;
        const result = await MZ.agentSkillDelete({ id: skill.id });
        if (!result || !result.ok) { toast((result && result.error) || '删除失败'); return; }
        skills = result.skills || [];
        if (editingId === skill.id) resetForm();
        renderList();
      };
    });
  };
  renderList();
  document.getElementById('a113SkillSave').onclick = async () => {
    const result = await MZ.agentSkillSave({
      id: editingId || undefined,
      name: document.getElementById('a113SkillName').value.trim(),
      description: document.getElementById('a113SkillDesc').value.trim(),
      instructions: document.getElementById('a113SkillSteps').value.trim()
    });
    if (!result || !result.ok) { toast((result && result.error) || '保存失败'); return; }
    skills = result.skills || [];
    resetForm();
    renderList();
    toast('技能已保存：' + (result.skill && result.skill.name || ''));
  };
  document.getElementById('a113SkillReset').onclick = resetForm;
}

/* ================= MCP 接入 ================= */
async function openAgentMcp112() {
  let data = null;
  try { data = await MZ.agentMcpList(); } catch (error) { data = null; }
  let servers = (data && data.servers) || [];
  const local = (data && data.local) || {};
  const body = '<p class="m-sub">把下面的接入包发给 Agent，Agent 在同一台电脑上会自动连上漫纸；也可以让漫纸反过来调用外部 MCP。</p>'
    + '<div class="a113-agentpack">'
    + '<div class="a113-agentpack-h"><b>给 Agent 的 MCP 接入包</b><span>含本机 MCP 地址和访问 token。导出或复制后直接发给支持 HTTP MCP 的 Agent；Agent 需与本软件在同一台电脑运行。</span></div>'
    + '<div class="a113-agentpack-actions"><button class="btn primary sm" id="a113McpExport">导出接入包</button><button class="btn sm" id="a113McpCopy">复制配置</button></div>'
    + '<div class="a112-test" id="a113McpExportOut"></div>'
    + '</div>'
    + '<div class="sec">本机 MCP</div>'
    + '<div class="a113-mcp-local"><b>漫纸本机</b><span>' + a112Esc(local.url || local.error || '未就绪') + '</span></div>'
    + '<div class="sec">外部 MCP 服务器（可选）</div><div class="a113-mcp-list" id="a113McpList"></div>'
    + '<div class="a113-mcp-add">'
    + '<div class="field"><label>名称</label><input class="input" id="a113McpLabel" placeholder="例如：搜索服务"></div>'
    + '<div class="field"><label>MCP 地址（Streamable HTTP）</label><input class="input" id="a113McpUrl" placeholder="https://example.com/mcp"></div>'
    + '<div class="field"><label>Token（可空）</label><input class="input" id="a113McpToken" type="password" placeholder="Bearer Token"></div>'
    + '<button class="btn sm" id="a113McpAddBtn">添加到列表</button><div class="a112-test" id="a113McpTestOut"></div>'
    + '</div><p class="m-sub a112-note">只支持 Streamable HTTP（JSON-RPC 2.0）。stdio 服务器需要先自行转成 HTTP。</p>';
  const footer = '<button class="btn ghost" data-dismiss15>关闭</button><button class="btn primary" id="a113McpSaveBtn">保存</button>';
  const el = dialog15('mAgentMcp112', 'MCP 接入', body, footer);
  const listBox = () => document.getElementById('a113McpList');
  const renderList = () => {
    const box = listBox();
    if (!box) return;
    box.innerHTML = servers.length ? servers.map(server => '<div class="a113-mcp-row">'
      + '<label class="a113-check"><input type="checkbox" data-men="' + a112Esc(server.id) + '"' + (server.enabled !== false ? ' checked' : '') + '> 启用</label>'
      + '<div class="a113-mcp-meta"><b>' + a112Esc(server.label) + '</b><span>' + a112Esc(server.url) + '</span></div>'
      + '<button class="btn sm" data-mtest="' + a112Esc(server.id) + '">测试</button>'
      + '<button class="btn sm ghost a113-del" data-mremove="' + a112Esc(server.id) + '">删除</button>'
      + '</div>').join('') : '<p class="m-sub">还没有外部 MCP。填写下面地址后点“添加到列表”。</p>';
    box.querySelectorAll('[data-men]').forEach(input => {
      input.onchange = () => {
        const server = servers.find(item => item.id === input.dataset.men);
        if (server) server.enabled = input.checked;
      };
    });
    box.querySelectorAll('[data-mtest]').forEach(button => {
      button.onclick = async () => {
        const out = document.getElementById('a113McpTestOut');
        out.className = 'a112-test';
        out.textContent = '正在连接…';
        const result = await MZ.agentMcpTest({ id: button.dataset.mtest });
        out.className = 'a112-test ' + (result && result.ok ? 'ok' : 'err');
        out.textContent = result && result.ok ? ('连接成功 · ' + result.ms + 'ms · ' + result.count + ' 个工具：' + (result.names || []).join('、')) : ('连接失败：' + (result && result.error || '未知错误'));
      };
    });
    box.querySelectorAll('[data-mremove]').forEach(button => {
      button.onclick = () => {
        servers = servers.filter(item => item.id !== button.dataset.mremove);
        renderList();
      };
    });
  };
  renderList();
  document.getElementById('a113McpAddBtn').onclick = () => {
    const label = document.getElementById('a113McpLabel').value.trim();
    const url = document.getElementById('a113McpUrl').value.trim();
    const token = document.getElementById('a113McpToken').value.trim();
    if (!/^https?:\/\//i.test(url)) { toast('MCP 地址必须以 http:// 或 https:// 开头'); return; }
    servers.push({ id: 'new-' + Date.now(), label: label || 'MCP 服务器', url, token, enabled: true });
    document.getElementById('a113McpLabel').value = '';
    document.getElementById('a113McpUrl').value = '';
    document.getElementById('a113McpToken').value = '';
    renderList();
  };
  document.getElementById('a113McpExport').onclick = async () => {
    const out = document.getElementById('a113McpExportOut');
    out.className = 'a112-test';
    out.textContent = '正在生成接入包…';
    const result = await MZ.agentMcpExport();
    if (result && result.canceled) { out.textContent = ''; return; }
    out.className = 'a112-test ' + (result && result.ok ? 'ok' : 'err');
    out.textContent = result && result.ok
      ? '已导出 · 把这个 JSON 文件发给 Agent：' + result.filePath
      : '导出失败：' + ((result && result.error) || '未知错误');
  };
  document.getElementById('a113McpCopy').onclick = async () => {
    const out = document.getElementById('a113McpExportOut');
    const result = await MZ.agentMcpCopy();
    out.className = 'a112-test ' + (result && result.ok ? 'ok' : 'err');
    out.textContent = result && result.ok
      ? '配置已复制，可直接粘贴给 Agent。地址：' + result.url
      : '复制失败：' + ((result && result.error) || '未知错误');
  };
  document.getElementById('a113McpSaveBtn').onclick = async () => {
    const payload = { servers: servers.map(server => ({ id: server.id.startsWith('new-') ? undefined : server.id, label: server.label, url: server.url, token: server.token, enabled: server.enabled !== false })) };
    const result = await MZ.agentMcpSave(payload);
    if (!result || !result.ok) { toast((result && result.error) || '保存失败'); return; }
    servers = result.servers || [];
    MZ112.mcpStatusAt = 0;
    toast('MCP 配置已保存（' + servers.length + ' 个外部服务器）');
    el.remove();
  };
}

/* ================= 工具清单 / 自检 ================= */
async function openAgentTools112() {
  const body = '<p class="m-sub">本地 21 个 MCP 工具 + 3 个技能工具；如果接了外部 MCP，也会列在这里。应用内助手和外部 MCP 客户端用的是同一套漫纸工具。</p>'
    + '<div class="a112-tools" id="a112ToolsList"><p class="m-sub">正在读取…</p></div>'
    + '<div class="sec">连通性自检</div>'
    + '<p class="m-sub">会依次调用 ping、manzhi_get_status、list_canvases、search、list_tasks、live_state 六个只读工具。写工具由模型在对话中按需调用。</p>'
    + '<div class="a112-test" id="a112SelfOut"></div>';
  const footer = '<button class="btn ghost" data-dismiss15>关闭</button><button class="btn" id="a113McpOpenBtn">接入 MCP</button><button class="btn" id="a112SelfBtn">运行自检</button><button class="btn primary" id="a112CoverBtn">让 AI 跑一遍全部工具</button>';
  const el = dialog15('mAgentTools112', 'MCP 工具清单', body, footer);
  let tools = MZ112.tools;
  if (!tools) {
    try { tools = await MZ.agentTools(); } catch (error) { tools = null; }
    MZ112.tools = tools;
  }
  const list = document.getElementById('a112ToolsList');
  if (tools && tools.ok) {
    const servers = tools.servers || [];
    const groups = [
      '<div class="a112-tool-h">本机漫纸 MCP · <b>' + (tools.localCount || 21) + '</b> 个工具</div>',
      tools.tools.filter(item => item.server === 'local').map(item => '<div class="a112-tool"><b>' + a112Esc(item.name) + '</b><span>' + a112Esc(item.description || '') + '</span></div>').join(''),
      '<div class="a112-tool-h">技能工具 · <b>' + (tools.appCount || 3) + '</b> 个</div>',
      tools.tools.filter(item => item.server === 'app').map(item => '<div class="a112-tool"><b>' + a112Esc(item.name) + '</b><span>' + a112Esc(item.description || '') + '</span></div>').join('')
    ];
    if (servers.length) {
      groups.push('<div class="a112-tool-h">外部 MCP · ' + servers.map(server => a112Esc(server.label) + (server.ok ? '（' + server.count + '）' : '（未连上）')).join('、') + '</div>');
      groups.push(tools.tools.filter(item => item.server === 'external').map(item => '<div class="a112-tool"><b>' + a112Esc(item.name) + '</b><span>' + a112Esc(item.description || '') + '</span></div>').join(''));
    }
    list.innerHTML = '<div class="a112-tool-h">共 <b>' + tools.count + '</b> 个工具</div>' + groups.join('');
  } else {
    list.innerHTML = '<p class="a112-error">读取失败：' + a112Esc((tools && tools.error) || '本地 MCP 未就绪') + '</p>';
  }
  document.getElementById('a113McpOpenBtn').onclick = () => { el.remove(); openAgentMcp112(); };
  document.getElementById('a112SelfBtn').onclick = async () => {
    const box = document.getElementById('a112SelfOut');
    box.className = 'a112-test';
    box.textContent = '正在调用…';
    const result = await MZ.agentSelftest();
    if (!result || !result.results) { box.className = 'a112-test err'; box.textContent = '自检失败：' + ((result && result.error) || '未知错误'); return; }
    box.className = 'a112-test ' + (result.ok ? 'ok' : 'err');
    box.innerHTML = result.results.map(item => '<div class="a112-self ' + (item.ok ? 'ok' : 'err') + '"><b>' + a112Esc(item.name) + '</b><span>' + (item.ok ? '通过' : '失败') + ' · ' + a112Time(item.ms) + '</span></div>').join('');
  };
  document.getElementById('a112CoverBtn').onclick = () => {
    el.remove();
    openAgent112();
    const input = document.getElementById('a112Input');
    if (input) {
      input.value = '请按顺序把本地 MCP 的 21 个工具各调用一次做自检，再调用 agent_skill_list。写操作请在新建的「AI 覆盖自检」画布上做，不要动我现有的画布；最后给我一张结果表。';
      input.focus();
    }
  };
}

/* ================= 事件绑定 ================= */
a112Btn.addEventListener('click', toggleAgent112);
document.getElementById('a112CloseBtn').addEventListener('click', closeAgent112);
document.getElementById('a112SetBtn').addEventListener('click', openAgentSettings112);
document.getElementById('a112Model').addEventListener('click', event => {
  event.stopPropagation();
  if (!a113Menu.hidden) { a113CloseMenu(); return; }
  a113OpenMenu(event.currentTarget, 'up');
});
document.getElementById('a113McpBtn').addEventListener('click', openAgentMcp112);
document.getElementById('a113SkillsBtn').addEventListener('click', openAgentSkills112);
document.getElementById('a112ToolsBtn').addEventListener('click', openAgentTools112);
document.getElementById('a112ClearBtn').addEventListener('click', () => {
  if (MZ112.busy) { toast('正在执行，先停止再清空'); return; }
  MZ112.turns = [];
  a112Render();
  toast('对话已清空（画布上的改动不会撤销）');
});
document.getElementById('a112SendBtn').addEventListener('click', () => a112Send());
document.getElementById('a112StopBtn').addEventListener('click', async () => {
  try { await MZ.agentAbort(); toast('已请求停止'); } catch (error) { toast('停止失败'); }
});
const a112Input = document.getElementById('a112Input');
a112Input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    a112Send();
  }
  if (event.key === 'Escape') { event.stopPropagation(); closeAgent112(); }
});
a112.addEventListener('click', event => {
  const chip = event.target.closest('[data-a112-chip]');
  if (chip) { a112Input.value = chip.dataset.a112Chip; a112Input.focus(); }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && MZ112.open && !document.querySelector('.mask.on')) closeAgent112();
  if (event.key === 'Escape' && !a113Menu.hidden) a113CloseMenu();
});

/* 初始加载配置，让右下角选择器尽早就绪 */
(async () => {
  try {
    if (typeof MZ !== 'undefined' && MZ && MZ.agentConfig) {
      MZ112.config = await MZ.agentConfig();
      a112Render();
    }
  } catch (error) { /* 忽略 */ }
  a113PlaceDock();
})();

/* 供控制台 / 自动化使用 */
MZ112.open = false;
MZ112.toggle = toggleAgent112;
MZ112.openPanel = openAgent112;
MZ112.closePanel = closeAgent112;
MZ112.send = a112Send;
MZ112.settings = openAgentSettings112;
MZ112.skills = openAgentSkills112;
MZ112.mcp = openAgentMcp112;
MZ112.toolsDialog = openAgentTools112;
MZ112.addFiles = a113AddFiles;
MZ112.state = () => ({
  version: MZ112.version,
  open: MZ112.open,
  busy: MZ112.busy,
  turns: MZ112.turns.length,
  model: MZ112.config && MZ112.config.model || '',
  activeModel: a113ModelLabel(),
  models: MZ112.config && MZ112.config.models ? MZ112.config.models.length : 0,
  attachments: MZ112.attachments.length,
  last: MZ112.turns[MZ112.turns.length - 1] || null
});
try { Object.defineProperty(window, 'MZ112', { value: MZ112, configurable: true }); } catch (error) { window.MZ112 = MZ112; }

