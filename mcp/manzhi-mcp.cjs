#!/usr/bin/env node
/*
 * 漫纸 Manzhi · 本地 MCP 服务（stdio）
 * 让 AI 客户端可以读取、创建、修改漫纸里的画布、节点、连线与待办。
 * 数据只在本机：直接读写数据文件夹里的 data.json，改完会写一个标记文件，
 * 正在运行的漫纸会据此提示「重新载入」。
 * 注意：标准输出只能写 JSON-RPC 消息，日志一律写到 stderr。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const SERVER_VERSION = '1.13.1';

const TYPES = {
  text: { name: '文字', color: '#94A3B8', w: 240, h: 70 },
  note: { name: '便签', color: '#6C8CFF', w: 250, h: 140 },
  md: { name: 'Markdown', color: '#8B5CF6', w: 340, h: 200 },
  todo: { name: '待办清单', color: '#5EEAD4', w: 270, h: 170 },
  table: { name: '表格', color: '#F59E0B', w: 360, h: 170 },
  code: { name: '代码块', color: '#F59E0B', w: 340, h: 170 },
  image: { name: '图片', color: '#FB7185', w: 280, h: 190 },
  link: { name: '链接', color: '#38BDF8', w: 260, h: 110 },
  group: { name: '分组框', color: '#64748B', w: 470, h: 290 },
  box: { name: '容器（收纳小节点）', color: '#A3E635', w: 520, h: 340 },
  layers: { name: '图层文件', color: '#F472B6', w: 360, h: 300 },
  file: { name: '附件', color: '#38BDF8', w: 290, h: 130 }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* v1.11：这个文件同时被两种方式使用——
   1) `node manzhi-mcp.cjs`：原来的 stdio MCP 服务（保持不变）
   2) 主进程 require 进来，供 mcp/manzhi-mcp-http.cjs 复用同一套工具与实现
   嵌入到桌面版时，数据目录以应用当前实际使用的文件夹为准，避免读错地方。 */
let dataDirOverride = '';
function setDataDir(dir) { dataDirOverride = dir ? String(dir) : ''; }

function resolveDataDir() {
  if (process.env.MZ_DATA_DIR) return process.env.MZ_DATA_DIR;
  if (dataDirOverride) return dataDirOverride;
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  for (const name of ['漫纸 Manzhi', '漫纸Manzhi', 'manzhi', 'Manzhi']) {
    try {
      const cfg = JSON.parse(fs.readFileSync(path.join(appData, name, 'manzhi-config.json'), 'utf8'));
      if (cfg && cfg.dataDir) return cfg.dataDir;
    } catch (e) { /* 试下一个 */ }
  }
  return path.join(os.homedir(), 'Documents', '漫纸笔记');
}
const dataFile = () => path.join(resolveDataDir(), 'data.json');

function readStore() {
  const file = dataFile();
  if (!fs.existsSync(file)) return { schemaVersion: 5, theme: 'dark', canvases: [], cards: {} };
  try {
    const store = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!store || !Array.isArray(store.canvases)) throw new Error('data.json 结构不正确');
    return store;
  } catch (error) {
    return { _corrupt: true, _error: String(error && error.message || error) };
  }
}
function writeStore(store) {
  const file = dataFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.mcp-tmp';
  fs.writeFileSync(tmp, JSON.stringify(store), 'utf8');
  fs.renameSync(tmp, file);
  try { fs.writeFileSync(file + '.mcp-write', String(Date.now()), 'utf8'); } catch (e) { /* 忽略 */ }
}

/* v1.10：调用正在运行的漫纸本地 API。API 只监听 127.0.0.1，token 写在 api-info.json。 */
function liveInfo() {
  const file = path.join(resolveDataDir(), 'api-info.json');
  if (!fs.existsSync(file)) throw new Error('漫纸本地 API 未运行：请先打开漫纸桌面版窗口');
  let info;
  try { info = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { throw new Error('读取 api-info.json 失败：' + error.message); }
  if (!info || !info.baseUrl || !info.token) throw new Error('api-info.json 缺少 baseUrl 或 token，请重新打开漫纸');
  return { ...info, file };
}
function liveRequest(method, endpoint, body) {
  const info = liveInfo();
  return new Promise((resolve, reject) => {
    let url;
    try { url = new URL(info.baseUrl); } catch (error) { return reject(new Error('API 地址无效：' + info.baseUrl)); }
    const payload = body == null ? '' : JSON.stringify(body);
    const req = require('http').request({
      hostname: url.hostname,
      port: url.port,
      path: endpoint,
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Manzhi-Token': info.token,
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 8000
    }, res => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let parsed;
        try { parsed = data ? JSON.parse(data) : {}; } catch (error) { return reject(new Error('API 返回的不是 JSON：' + data.slice(0, 200))); }
        if (res.statusCode >= 400 || parsed.ok === false) return reject(new Error(parsed.error || ('API 返回 HTTP ' + res.statusCode)));
        resolve(parsed);
      });
    });
    req.on('timeout', () => req.destroy(new Error('调用 API 超时（8 秒）')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}
async function liveCall(method, params) {
  return liveRequest('POST', '/v1/action', { method, params: params || {} });
}
const liveCanvases = (store) => store.canvases.filter(c => !c.trashed);
function findCanvas(store, id) {
  const c = liveCanvases(store).find(x => x.id === id) || liveCanvases(store).find(x => x.name === id);
  if (!c) throw new Error('找不到画布：' + id);
  c.nodes = Array.isArray(c.nodes) ? c.nodes : [];
  c.links = Array.isArray(c.links) ? c.links : [];
  return c;
}
const findNode = (c, id) => { const n = c.nodes.find(x => x.id === id); if (!n) throw new Error('找不到节点：' + id); return n; };
const clip = (v, max = 4000) => { const s = String(v == null ? '' : v); return s.length > max ? s.slice(0, max) + '…（已截断）' : s; };
function slimNode(n) {
  const out = { id: n.id, type: n.type, title: n.title || '', x: Math.round(n.x || 0), y: Math.round(n.y || 0), w: n.w, h: n.h };
  if (n.content) out.content = clip(n.content);
  if (n.url) out.url = n.url;
  if (Array.isArray(n.items)) out.items = n.items.map(i => ({ id: i.id, text: i.t, done: !!i.d, due: i.due || null, priority: i.priority || 'normal' }));
  return out;
}
function mkNode(type, props) {
  const p = props || {};
  const key = TYPES[type] ? type : 'note';
  const T = TYPES[key];
  const n = {
    id: uid(), type: key, title: p.title != null ? String(p.title) : T.name,
    content: p.content != null ? String(p.content) : '',
    x: Math.round(Number(p.x != null ? p.x : 120)), y: Math.round(Number(p.y != null ? p.y : 120)),
    w: T.w, h: T.h, color: T.color
  };
  if (key === 'todo') n.items = (Array.isArray(p.items) ? p.items : []).map(t => ({ id: uid(), t: String(t), d: false, priority: 'normal' }));
  if (key === 'link' && p.url) n.url = String(p.url);
  if (key === 'table') n.rows = Array.isArray(p.rows) ? p.rows : [['列 1', '列 2'], ['内容', '内容']];
  return n;
}

/* ---------------- 工具定义 ---------------- */
const str = (description) => ({ type: 'string', description });
const TOOLS = [
  { name: 'list_canvases', description: '列出漫纸里所有未删除的画布', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'get_canvas', description: '读取一张画布里的全部节点与连线', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id 或名称') }, required: ['canvas_id'], additionalProperties: false } },
  { name: 'create_canvas', description: '新建一张画布', inputSchema: { type: 'object', properties: { name: str('画布名称') }, required: ['name'], additionalProperties: false } },
  { name: 'add_node', description: '在画布里添加一个节点', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id 或名称'), type: str('节点类型：note / text / md / todo / table / code / link / group / box'), title: str('标题'), content: str('正文内容'), items: { type: 'array', items: { type: 'string' }, description: '待办清单的条目（仅 todo）' }, url: str('链接地址（仅 link）'), x: { type: 'number', description: '画布横坐标' }, y: { type: 'number', description: '画布纵坐标' } }, required: ['canvas_id', 'type'], additionalProperties: false } },
  { name: 'update_node', description: '修改节点的标题、内容、位置或待办条目', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id'), node_id: str('节点 id'), title: str('新标题'), content: str('新正文'), items: { type: 'array', items: { type: 'string' }, description: '新的待办条目（会整体替换）' }, x: { type: 'number' }, y: { type: 'number' } }, required: ['canvas_id', 'node_id'], additionalProperties: false } },
  { name: 'delete_node', description: '删除一个节点以及它的连线', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id'), node_id: str('节点 id') }, required: ['canvas_id', 'node_id'], additionalProperties: false } },
  { name: 'link_nodes', description: '把两个节点连起来', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id'), from: str('起点节点 id'), to: str('终点节点 id') }, required: ['canvas_id', 'from', 'to'], additionalProperties: false } },
  { name: 'unlink_nodes', description: '删除一条连线', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id'), link_id: str('连线 id') }, required: ['canvas_id', 'link_id'], additionalProperties: false } },
  { name: 'search', description: '在所有画布里搜索标题和正文', inputSchema: { type: 'object', properties: { query: str('关键词') }, required: ['query'], additionalProperties: false } },
  { name: 'list_tasks', description: '列出待办清单里的任务', inputSchema: { type: 'object', properties: { canvas_id: str('可选：只查某张画布') }, additionalProperties: false } },
  { name: 'add_task', description: '新增一条待办；不给 node_id 时会自动新建一个待办清单节点', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id'), node_id: str('已有的待办清单节点 id'), text: str('任务内容'), due: str('截止时间，ISO 字符串，可选') }, required: ['canvas_id', 'text'], additionalProperties: false } },
  { name: 'complete_task', description: '把一条待办标记为完成', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id'), node_id: str('待办清单节点 id'), item_id: str('任务 id') }, required: ['canvas_id', 'node_id', 'item_id'], additionalProperties: false } },
  { name: 'live_state', description: '读取正在运行的漫纸：当前画布、平移、缩放、旋转、选中节点（不读文件，直接读窗口）', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'live_open_canvas', description: '在正在运行的漫纸里切换画布', inputSchema: { type: 'object', properties: { canvas_id: str('画布 id 或名称') }, required: ['canvas_id'], additionalProperties: false } },
  { name: 'live_pan', description: '实时平移当前画布（屏幕像素，正值向右/向下）', inputSchema: { type: 'object', properties: { dx: { type: 'number', description: '水平位移' }, dy: { type: 'number', description: '垂直位移' } }, additionalProperties: false } },
  { name: 'live_zoom', description: '实时缩放当前画布；x/y 是画布视口坐标（默认中心）', inputSchema: { type: 'object', properties: { factor: { type: 'number', description: '缩放倍数，例如 1.12 放大' }, x: { type: 'number', description: '可选：视口横坐标' }, y: { type: 'number', description: '可选：视口纵坐标' } }, required: ['factor'], additionalProperties: false } },
  { name: 'live_rotate', description: '实时绕画布视口里的锚点旋转；不传 x/y 时绕视口中心', inputSchema: { type: 'object', properties: { degrees: { type: 'number', description: '顺时针角度' }, x: { type: 'number', description: '可选：视口横坐标' }, y: { type: 'number', description: '可选：视口纵坐标' } }, required: ['degrees'], additionalProperties: false } },
  { name: 'live_fit', description: '实时适应画布（把所有节点放回视野）', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
  { name: 'live_add_node', description: '在正在运行的当前画布实时添加节点，立即出现在窗口里', inputSchema: { type: 'object', properties: { type: str('节点类型：note / text / md / todo / table / code / link / group / box'), title: str('标题'), content: str('正文'), x: { type: 'number', description: '世界横坐标' }, y: { type: 'number', description: '世界纵坐标' } }, required: ['type'], additionalProperties: false } }
];

async function callTool(name, args) {
  const a = args || {};
  const isLive = String(name || '').startsWith('live_');
  const store = readStore();
  if (!isLive && store._corrupt) throw new Error('data.json 无法解析，已拒绝读写以免覆盖你的数据：' + store._error);
  const save = (result) => { writeStore(store); return result; };
  switch (name) {
    case 'list_canvases':
      return { canvases: liveCanvases(store).map(c => ({ id: c.id, name: c.name, nodes: (c.nodes || []).length, links: (c.links || []).length, updated: c.updated || null })) };
    case 'get_canvas': {
      const c = findCanvas(store, a.canvas_id);
      return { id: c.id, name: c.name, nodes: (c.nodes || []).map(slimNode), links: (c.links || []).map(l => ({ id: l.id, from: l.from, to: l.to, label: l.label || '' })) };
    }
    case 'create_canvas': {
      const c = { id: uid(), name: String(a.name || '未命名画布'), created: Date.now(), updated: Date.now(), nodes: [], links: [] };
      store.canvases.push(c);
      return save({ id: c.id, name: c.name });
    }
    case 'add_node': {
      const c = findCanvas(store, a.canvas_id);
      const n = mkNode(a.type, a);
      c.nodes = c.nodes || []; c.links = c.links || [];
      c.nodes.push(n); c.updated = Date.now();
      return save({ node: slimNode(n) });
    }
    case 'update_node': {
      const c = findCanvas(store, a.canvas_id), n = findNode(c, a.node_id);
      if (a.title != null) n.title = String(a.title);
      if (a.content != null) n.content = String(a.content);
      if (Array.isArray(a.items)) n.items = a.items.map(t => ({ id: uid(), t: String(t), d: false, priority: 'normal' }));
      if (a.x != null) n.x = Number(a.x);
      if (a.y != null) n.y = Number(a.y);
      c.updated = Date.now();
      return save({ node: slimNode(n) });
    }
    case 'delete_node': {
      const c = findCanvas(store, a.canvas_id), n = findNode(c, a.node_id);
      c.nodes = c.nodes.filter(x => x.id !== n.id);
      c.links = (c.links || []).filter(l => l.from !== n.id && l.to !== n.id);
      c.updated = Date.now();
      return save({ deleted: n.id });
    }
    case 'link_nodes': {
      const c = findCanvas(store, a.canvas_id);
      findNode(c, a.from); findNode(c, a.to);
      c.links = c.links || [];
      const l = { id: uid(), from: a.from, to: a.to, fs: 'r', ts: 'l' };
      c.links.push(l); c.updated = Date.now();
      return save({ link: l });
    }
    case 'unlink_nodes': {
      const c = findCanvas(store, a.canvas_id);
      const before = (c.links || []).length;
      c.links = (c.links || []).filter(l => l.id !== a.link_id);
      c.updated = Date.now();
      return save({ removed: before - c.links.length });
    }
    case 'search': {
      const q = String(a.query || '').toLowerCase(), hits = [];
      for (const c of liveCanvases(store)) for (const n of c.nodes || []) {
        const hay = [n.title, n.content, ...(n.items || []).map(i => i.t)].join(' ').toLowerCase();
        if (q && hay.includes(q)) hits.push({ canvas_id: c.id, canvas: c.name, node: slimNode(n) });
      }
      return { hits: hits.slice(0, 100), total: hits.length };
    }
    case 'list_tasks': {
      const out = [];
      for (const c of liveCanvases(store)) {
        if (a.canvas_id && c.id !== a.canvas_id && c.name !== a.canvas_id) continue;
        for (const n of c.nodes || []) if (n.type === 'todo') out.push({ canvas_id: c.id, canvas: c.name, node_id: n.id, title: n.title, items: (n.items || []).map(i => ({ id: i.id, text: i.t, done: !!i.d, due: i.due || null })) });
      }
      return { lists: out };
    }
    case 'add_task': {
      const c = findCanvas(store, a.canvas_id);
      let n = a.node_id ? findNode(c, a.node_id) : null;
      if (!n) {
        n = mkNode('todo', { title: '待办清单', x: 160, y: 160 });
        c.nodes = c.nodes || []; c.nodes.push(n);
      }
      n.items = n.items || [];
      const item = { id: uid(), t: String(a.text), d: false, priority: 'normal' };
      if (a.due) item.due = String(a.due);
      n.items.push(item); c.updated = Date.now();
      return save({ node_id: n.id, item });
    }
    case 'complete_task': {
      const c = findCanvas(store, a.canvas_id), n = findNode(c, a.node_id);
      const item = (n.items || []).find(i => i.id === a.item_id);
      if (!item) throw new Error('找不到任务：' + a.item_id);
      item.d = true; c.updated = Date.now();
      return save({ node_id: n.id, item });
    }
    case 'live_state':
      return liveCall('getState', {});
    case 'live_open_canvas':
      return liveCall('openCanvas', { canvasId: a.canvas_id });
    case 'live_pan':
      return liveCall('pan', { dx: Number(a.dx) || 0, dy: Number(a.dy) || 0 });
    case 'live_zoom':
      return liveCall('zoom', { factor: Number(a.factor), x: a.x, y: a.y });
    case 'live_rotate':
      return liveCall('rotate', { degrees: Number(a.degrees), x: a.x, y: a.y });
    case 'live_fit':
      return liveCall('fit', {});
    case 'live_add_node':
      return liveCall('addNode', { type: a.type, title: a.title, content: a.content, x: a.x, y: a.y });
    default:
      throw new Error('未知工具：' + name);
  }
}

/* ---------------- JSON-RPC over stdio ---------------- */
function send(message) { process.stdout.write(JSON.stringify(message) + '\n'); }
function reply(id, result) { send({ jsonrpc: '2.0', id, result }); }
function fail(id, code, message) { send({ jsonrpc: '2.0', id, error: { code, message } }); }

function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') {
    return reply(id, { protocolVersion: (params && params.protocolVersion) || '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'manzhi', version: SERVER_VERSION } });
  }
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') return;
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') return reply(id, { tools: TOOLS });
  if (method === 'resources/list') return reply(id, { resources: [] });
  if (method === 'prompts/list') return reply(id, { prompts: [] });
  if (method === 'tools/call') {
    const name = params && params.name;
    return Promise.resolve(callTool(name, params && params.arguments)).then(result => {
      return reply(id, { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] });
    }).catch(error => {
      return reply(id, { content: [{ type: 'text', text: '出错：' + String(error && error.message || error) }], isError: true });
    });
  }
  if (id === undefined) return;
  return fail(id, -32601, '不支持的方法：' + method);
}

/* ---------------- 对外导出（给 mcp/manzhi-mcp-http.cjs 复用） ---------------- */
module.exports = {
  SERVER_VERSION,
  TYPES,
  TOOLS,
  callTool,
  resolveDataDir,
  setDataDir,
  readStore,
  writeStore,
  liveInfo,
  liveCall,
  uid
};

/* ---------------- 直接运行时才启动 stdio 服务 ---------------- */
if (require.main === module) {
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      try { handle(JSON.parse(line)); } catch (error) { process.stderr.write('解析失败：' + line.slice(0, 200) + '\n'); }
    }
  });
  process.stdin.on('end', () => process.exit(0));
  process.stderr.write('漫纸 MCP 服务已启动，数据文件夹：' + resolveDataDir() + '\n');
}


