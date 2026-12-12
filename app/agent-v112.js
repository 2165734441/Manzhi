/* v1.12：应用内 AI 助手面板。
   这里只负责界面与对话流：模型请求、MCP 工具调用都在主进程 agent-v112.cjs 里完成。
   不改画布、节点、键位与任何已有交互；面板默认关闭，打开后是一个浮层。 */
'use strict';
const MZ112 = {
  version: '1.12.1',
  open: false,
  busy: false,
  turns: [],
  config: null,
  tools: null,
  runId: ''
};

const A112_ICON = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3.2l1.7 5.1 5.1 1.7-5.1 1.7L12 16.8l-1.7-5.1-5.1-1.7 5.1-1.7z"/><path d="M18.4 15.2l.8 2.4 2.4.8-2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8z"/></svg>';

/* 版本对齐：页面与 /v1/state 都以 1.12.0 为准 */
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
  + '<button class="a112-model" id="a112Model" title="模型设置">未配置模型</button>'
  + '<span class="grow"></span>'
  + '<button class="a112-ib" id="a112ToolsBtn" title="MCP 工具清单与自检">工具</button>'
  + '<button class="a112-ib" id="a112SetBtn" title="模型设置">设置</button>'
  + '<button class="a112-ib" id="a112ClearBtn" title="清空这段对话">清空</button>'
  + '<button class="a112-ib a112-x" id="a112CloseBtn" title="关闭面板（Esc）">×</button>'
  + '</header>'
  + '<div class="a112-log" id="a112Log"></div>'
  + '<div class="a112-in">'
  + '<textarea id="a112Input" rows="2" placeholder="让 AI 直接改这张画布，例如：把当前画布的内容总结成 3 个要点，新建一张便签放在右上角"></textarea>'
  + '<div class="a112-inb">'
  + '<span class="a112-hint">Enter 发送 · Shift+Enter 换行</span>'
  + '<button class="btn sm a112-stop" id="a112StopBtn" hidden>停止</button>'
  + '<button class="btn primary sm" id="a112SendBtn">发送</button>'
  + '</div></div>';
document.body.appendChild(a112);

/* 顶栏按钮 */
const a112Btn = document.createElement('button');
a112Btn.className = 'btn ghost sm a112-launch';
a112Btn.id = 'agentBtn112';
a112Btn.title = 'AI 助手：用 API 模型直接操作画布（MCP）';
a112Btn.innerHTML = A112_ICON + 'AI';
const a112Bar = document.querySelector('#editor .tbar');
if (a112Bar) a112Bar.appendChild(a112Btn);

/* 画布列表侧栏也留一个入口 */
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
function a112StepHTML(step) {
  const state = step.state === 'running' ? 'running' : (step.ok ? 'ok' : 'err');
  const label = step.state === 'running' ? '执行中…' : (step.ok ? a112Time(step.ms) : '失败 · ' + a112Time(step.ms));
  const args = step.args && Object.keys(step.args).length ? JSON.stringify(step.args) : '（无参数）';
  return '<details class="a112-step ' + state + '"><summary><i></i><b>' + a112Esc(step.name) + '</b><span>' + label + '</span></summary>'
    + '<pre class="a112-args">' + a112Esc(args) + '</pre>'
    + (step.result ? '<pre class="a112-res">' + a112Esc(step.result) + '</pre>' : '')
    + '</details>';
}
function a112EmptyHTML() {
  return '<div class="a112-empty"><b>在应用里直接和 AI 对话</b>'
    + '<p>它会通过本地 MCP 读写画布：查画布、加节点、连线、建待办、实时平移缩放旋转。不用打开外部客户端。</p>'
    + '<div class="a112-chips">'
    + '<button data-a112-chip="列出我所有的画布，并告诉我每张有多少个节点">列出我的画布</button>'
    + '<button data-a112-chip="看一下当前画布，把内容总结成 3 个要点，新建一张便签放在画布右边">总结当前画布</button>'
    + '<button data-a112-chip="把当前画布里的待办事项整理成一张待办清单节点">整理成待办</button>'
    + '</div></div>';
}
function a112Render() {
  const log = document.getElementById('a112Log');
  if (!log) return;
  if (!MZ112.turns.length) { log.innerHTML = a112EmptyHTML(); return; }
  log.innerHTML = MZ112.turns.map(turn => {
    const steps = (turn.steps || []).map(a112StepHTML).join('');
    const status = turn.status && !turn.text ? '<div class="a112-status"><i></i>' + a112Esc(turn.status) + '</div>' : '';
    const error = turn.error ? '<div class="a112-error">' + a112Esc(turn.error) + '</div>' : '';
    return '<div class="a112-turn">'
      + '<div class="a112-u">' + a112Text(turn.user) + '</div>'
      + '<div class="a112-a">'
      + (steps ? '<div class="a112-steps">' + steps + '</div>' : '')
      + status
      + (turn.text ? '<div class="a112-t">' + a112Text(turn.text) + '</div>' : '')
      + error
      + '</div></div>';
  }).join('');
  const model = document.getElementById('a112Model');
  if (model && MZ112.config) model.textContent = MZ112.config.hasKey ? MZ112.config.model : '未配置模型';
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
window.addEventListener('resize', () => { if (MZ112.open) a112Place(); });
try {
  const workEl = document.querySelector('.work');
  if (workEl && window.MutationObserver) {
    new MutationObserver(() => { if (MZ112.open) a112Place(); }).observe(workEl, { attributes: true, attributeFilter: ['style', 'class'] });
  }
} catch (error) { /* 忽略 */ }

async function openAgent112() {
  MZ112.open = true;
  a112Place();
  a112.classList.add('on');
  a112.setAttribute('aria-hidden', 'false');
  a112Btn.classList.add('on');
  if (!MZ112.config) {
    try { MZ112.config = await MZ.agentConfig(); } catch (error) { MZ112.config = null; }
  }
  a112Render();
  setTimeout(() => { const input = document.getElementById('a112Input'); if (input) input.focus(); }, 60);
  if (MZ112.config && !MZ112.config.hasKey) setTimeout(() => toast('先在「设置」里填模型 API Key，AI 才能工作'), 240);
}
function closeAgent112() {
  MZ112.open = false;
  a112.classList.remove('on');
  a112.setAttribute('aria-hidden', 'true');
  a112Btn.classList.remove('on');
}
function toggleAgent112() { MZ112.open ? closeAgent112() : openAgent112(); }

/* ================= 发送 ================= */
async function a112Send(text) {
  const input = document.getElementById('a112Input');
  const content = String(text == null ? (input ? input.value : '') : text).trim();
  if (!content || MZ112.busy) return;
  if (!(typeof MZ !== 'undefined' && MZ && MZ.agentSend)) { toast('应用内 AI 助手只在桌面版可用'); return; }
  if (input) input.value = '';
  MZ112.busy = true;
  const sendBtn = document.getElementById('a112SendBtn');
  const stopBtn = document.getElementById('a112StopBtn');
  if (sendBtn) sendBtn.disabled = true;
  if (stopBtn) stopBtn.hidden = false;
  const turn = { user: content, text: '', status: '准备中…', steps: [], error: '' };
  MZ112.turns.push(turn);
  if (MZ112.turns.length > 30) MZ112.turns.splice(0, MZ112.turns.length - 30);
  a112Render(); a112Scroll();

  const history = [];
  MZ112.turns.slice(0, -1).forEach(item => {
    history.push({ role: 'user', content: item.user });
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
    const result = await MZ.agentSend({ text: content, history, context });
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

/* 主进程推来的过程事件 */
if (typeof MZ !== 'undefined' && MZ && MZ.onAgentEvent) {
  MZ.onAgentEvent(event => {
    const turn = MZ112.turns[MZ112.turns.length - 1];
    if (!turn || !event) return;
    if (event.type === 'status') turn.status = event.text;
    else if (event.type === 'tools') turn.toolCount = event.count;
    else if (event.type === 'tool_start') turn.steps.push({ name: event.name, args: event.args, state: 'running', ok: null, ms: 0, result: '' });
    else if (event.type === 'tool_end') {
      const step = turn.steps.slice().reverse().find(item => item.name === event.name && item.state === 'running');
      if (step) { step.state = 'done'; step.ok = !!event.ok; step.ms = event.ms || 0; step.result = event.result || ''; }
    } else if (event.type === 'assistant') { turn.text = event.text || ''; turn.status = ''; }
    else if (event.type === 'error') { turn.error = event.message || '出错了'; turn.status = ''; }
    else if (event.type === 'done') turn.status = '';
    a112Render(); a112Scroll();
  });
}

/* ================= 设置弹窗 ================= */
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
  cfg = cfg || { baseUrl: '', model: '', hasKey: false, apiKeyMasked: '', temperature: 0.2, maxSteps: 8, systemExtra: '' };
  MZ112.config = cfg;
  const presets = a112PresetList().map(([label, base, model], index) => '<button class="btn sm" data-a112-preset="' + index + '">' + label + '</button>').join('');
  const body = '<p class="m-sub">AI 助手在漫纸内部运行：模型通过 OpenAI 兼容接口访问，工具通过本地 MCP 执行，Key 只存在本机。</p>'
    + '<div class="sec">快速选择</div><div class="a112-presets">' + presets + '</div>'
    + '<div class="field"><label>Base URL</label><input class="input" id="a112Base" placeholder="https://api.openai.com/v1" value="' + a112Esc(cfg.baseUrl) + '"></div>'
    + '<div class="field"><label>模型名</label><input class="input" id="a112ModelInput" placeholder="gpt-4o-mini" value="' + a112Esc(cfg.model) + '"></div>'
    + '<div class="field"><label>API Key</label><input class="input" id="a112Key" type="password" placeholder="' + (cfg.hasKey ? '已保存 ' + a112Esc(cfg.apiKeyMasked) + '，留空表示不修改' : '粘贴你的 API Key') + '"></div>'
    + '<div class="a112-two"><div class="field"><label>温度</label><input class="input" id="a112Temp" type="number" step="0.1" min="0" max="2" value="' + Number(cfg.temperature || 0) + '"></div>'
    + '<div class="field"><label>最多步数</label><input class="input" id="a112Steps" type="number" step="1" min="1" max="20" value="' + Number(cfg.maxSteps || 8) + '"></div></div>'
    + '<div class="field"><label>附加要求（可选）</label><textarea class="input" id="a112Extra" rows="2" placeholder="例如：所有新便签都用中文标题、放在画布右侧">' + a112Esc(cfg.systemExtra || '') + '</textarea></div>'
    + '<div class="a112-test" id="a112TestOut"></div>'
    + '<p class="m-sub a112-note">Key 保存在本机：' + a112Esc(cfg.configFile || '用户目录/agent-config.json') + '。请求只发往你填的 Base URL。</p>';
  const footer = '<button class="btn ghost" data-dismiss15>取消</button><button class="btn" id="a112TestBtn">测试连接</button><button class="btn primary" id="a112SaveBtn">保存</button>';
  const el = dialog15('mAgent112', 'AI 模型设置', body, footer);
  const presetIndex = (base, model) => ({ base, model });
  el.querySelectorAll('[data-a112-preset]').forEach(button => {
    button.onclick = () => {
      const item = a112PresetList()[Number(button.dataset.a112Preset)];
      if (!item) return;
      const values = presetIndex(item[1], item[2]);
      document.getElementById('a112Base').value = values.base;
      document.getElementById('a112ModelInput').value = values.model;
    };
  });
  const out = () => document.getElementById('a112TestOut');
  document.getElementById('a112TestBtn').onclick = async () => {
    const box = out();
    box.className = 'a112-test';
    box.textContent = '正在测试…';
    const result = await MZ.agentTest({
      baseUrl: document.getElementById('a112Base').value.trim(),
      model: document.getElementById('a112ModelInput').value.trim(),
      apiKey: document.getElementById('a112Key').value.trim()
    });
    box.className = 'a112-test ' + (result && result.ok ? 'ok' : 'err');
    box.textContent = result && result.ok ? ('连接成功 · ' + result.ms + 'ms · ' + (result.note || '')) : ('连接失败：' + (result && result.error || '未知错误'));
  };
  document.getElementById('a112SaveBtn').onclick = async () => {
    const result = await MZ.setAgentConfig({
      baseUrl: document.getElementById('a112Base').value.trim(),
      model: document.getElementById('a112ModelInput').value.trim(),
      apiKey: document.getElementById('a112Key').value.trim(),
      temperature: Number(document.getElementById('a112Temp').value),
      maxSteps: Number(document.getElementById('a112Steps').value),
      systemExtra: document.getElementById('a112Extra').value
    });
    if (!result || !result.ok) { toast((result && result.error) || '保存失败'); return; }
    MZ112.config = result;
    a112Render();
    toast('已保存：' + result.model);
    el.remove();
  };
}

/* ================= 工具清单 / 自检 ================= */
async function openAgentTools112() {
  const body = '<p class="m-sub">这些工具就是外部 AI 客户端通过 MCP 能用的同一套。应用内助手直接调它们，所以能力完全一致。</p>'
    + '<div class="a112-tools" id="a112ToolsList"><p class="m-sub">正在读取…</p></div>'
    + '<div class="sec">连通性自检</div>'
    + '<p class="m-sub">会依次调用 ping、manzhi_get_status、list_canvases、search、list_tasks、live_state 六个只读工具。写工具由模型在对话中按需调用，不会在这里偷偷改数据。</p>'
    + '<div class="a112-test" id="a112SelfOut"></div>';
  const footer = '<button class="btn ghost" data-dismiss15>关闭</button><button class="btn" id="a112SelfBtn">运行自检</button><button class="btn primary" id="a112CoverBtn">让 AI 跑一遍全部工具</button>';
  const el = dialog15('mAgentTools112', 'MCP 工具清单', body, footer);
  let tools = MZ112.tools;
  if (!tools) {
    try { tools = await MZ.agentTools(); } catch (error) { tools = null; }
    MZ112.tools = tools;
  }
  const list = document.getElementById('a112ToolsList');
  if (tools && tools.ok) {
    list.innerHTML = '<div class="a112-tool-h">共 <b>' + tools.count + '</b> 个工具，全部由本地 MCP 提供</div>'
      + tools.tools.map(item => '<div class="a112-tool"><b>' + a112Esc(item.name) + '</b><span>' + a112Esc(item.description || '') + '</span></div>').join('');
  } else {
    list.innerHTML = '<p class="a112-error">读取失败：' + a112Esc((tools && tools.error) || '本地 MCP 未就绪') + '</p>';
  }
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
      input.value = '请按顺序把 MCP 的 21 个工具各调用一次做自检：先读后写。写操作请在新建的「AI 覆盖自检」画布上做，不要动我现有的画布；每个工具调用后记录成功或失败，最后给我一张 21 行的结果表。';
      input.focus();
    }
  };
}

/* ================= 事件绑定 ================= */
a112Btn.addEventListener('click', toggleAgent112);
document.getElementById('a112CloseBtn').addEventListener('click', closeAgent112);
document.getElementById('a112SetBtn').addEventListener('click', openAgentSettings112);
document.getElementById('a112Model').addEventListener('click', openAgentSettings112);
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
});

/* 供控制台 / 自动化使用 */
MZ112.open = false;
MZ112.toggle = toggleAgent112;
MZ112.openPanel = openAgent112;
MZ112.closePanel = closeAgent112;
MZ112.send = a112Send;
MZ112.settings = openAgentSettings112;
MZ112.toolsDialog = openAgentTools112;
MZ112.state = () => ({
  version: MZ112.version,
  open: MZ112.open,
  busy: MZ112.busy,
  turns: MZ112.turns.length,
  model: MZ112.config && MZ112.config.model || '',
  last: MZ112.turns[MZ112.turns.length - 1] || null
});
try { Object.defineProperty(window, 'MZ112', { value: MZ112, configurable: true }); } catch (error) { window.MZ112 = MZ112; }
