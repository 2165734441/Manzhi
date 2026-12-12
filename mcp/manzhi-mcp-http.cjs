#!/usr/bin/env node
/*
 * 漫纸 Manzhi · 本地 MCP 服务端（Streamable HTTP / JSON-RPC 2.0）
 *
 * v1.11 新增，和 mcp/manzhi-mcp.cjs（stdio 版）共用同一套工具实现：
 *   - 这里只负责协议（握手、会话、鉴权、路由），业务一律交给 callTool
 *   - 只监听 127.0.0.1，默认端口 3939，可用 MCP_PORT 覆盖
 *   - Bearer token 首次启动生成并写入用户目录，可用 MCP_TOKEN 覆盖
 *   - 可以单独启动：node mcp/manzhi-mcp-http.cjs
 *   - 也可以被主进程 require：native-v111.cjs 负责随应用启停
 *
 * 标准输出留给启动提示以外的东西都不要写；日志走 stderr。
 */
'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PROTOCOL_VERSION = '2025-06-18';
const DEFAULT_PORT = 3939;
const MAX_BODY_BYTES = 1024 * 1024;          // 请求体上限 1MB
const TOOL_TIMEOUT_MS = 30 * 1000;           // 单个工具 30 秒超时
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;  // 会话 24 小时过期
const MAX_CONCURRENT_TOOLS = 8;              // 同时执行的工具上限
const MAX_QUEUED_TOOLS = 32;                 // 排队上限，超过直接回“忙”
const MAX_TEXT_CHARS = 100 * 1000;           // 单次返回 < 100KB
const TOOL_NAME_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const MIN_TOKEN_LENGTH = 32;

/* MCP_READONLY=1 时只暴露只读工具（不改 data.json、不改画布内容），给只想让 AI 看数据的场景 */
const READONLY_TOOL_NAMES = new Set([
  'ping', 'manzhi_get_status', 'list_canvases', 'get_canvas', 'search', 'list_tasks', 'live_state'
]);
const readonlyMode = /^(1|true|yes|on)$/i.test(String(process.env.MCP_READONLY || ''));

/* ---------------- token ---------------- */

function appDataRoot() {
  return process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
}

/* 打包版 userData 是「漫纸Manzhi」，开发版是「manzhi」；两个都找一遍 */
function userDataCandidates() {
  return ['漫纸Manzhi', 'manzhi', '漫纸 Manzhi', 'Manzhi'].map(name => path.join(appDataRoot(), name));
}

function resolveTokenFile(explicit) {
  if (explicit) return path.resolve(explicit);
  if (process.env.MCP_TOKEN_FILE) return path.resolve(process.env.MCP_TOKEN_FILE);
  for (const dir of userDataCandidates()) {
    const file = path.join(dir, 'mcp-token.json');
    try { if (fs.existsSync(file)) return file; } catch (error) { /* 试下一个 */ }
  }
  return path.join(userDataCandidates()[0], 'mcp-token.json');
}

function readTokenFile(file) {
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const token = raw && typeof raw.token === 'string' ? raw.token.trim() : '';
    return token.length >= MIN_TOKEN_LENGTH ? token : '';
  } catch (error) {
    return '';
  }
}

function writeTokenFile(file, token) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({
      app: '漫纸 Manzhi',
      purpose: 'MCP Streamable HTTP 的 Bearer token；删除本文件后下次启动会重新生成',
      token,
      createdAt: Date.now()
    }, null, 2), { encoding: 'utf8', mode: 0o600 });
    try { fs.chmodSync(file, 0o600); } catch (error) { /* Windows 上忽略 */ }
    return true;
  } catch (error) {
    return false;
  }
}

/* 日志里只留前 4 位 + 后 4 位 */
function maskToken(token) {
  const value = String(token || '');
  if (value.length <= 10) return '****';
  return value.slice(0, 4) + '…' + value.slice(-4);
}

/* ---------------- 小工具 ---------------- */

function noop() { /* 忽略 */ }

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  try { return crypto.timingSafeEqual(ba, bb); } catch (error) { return false; }
}

function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(label + ' 超时（' + ms + 'ms）')), ms);
    if (timer.unref) timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function clipText(text) {
  const value = String(text == null ? '' : text);
  if (value.length <= MAX_TEXT_CHARS) return value;
  return value.slice(0, MAX_TEXT_CHARS) + '\n…（内容过长，已截断）';
}

/* ---------------- 服务端 ---------------- */

/**
 * 创建一个 MCP Streamable HTTP 服务端（不会自动监听，调用 start()）。
 *
 * @param {object} options
 * @param {number}   [options.port]            端口，默认 MCP_PORT 或 3939
 * @param {string}   [options.host]            默认 127.0.0.1
 * @param {string}   [options.token]           显式 token（优先于环境变量与 token 文件）
 * @param {string}   [options.tokenFile]       token 文件位置
 * @param {string}   [options.infoFile]        运行期信息文件（退出时删除）
 * @param {string}   [options.serverName]      MCP serverInfo.name
 * @param {string}   [options.serverVersion]   MCP serverInfo.version
 * @param {Array}    [options.businessTools]   业务工具定义（name/description/inputSchema）
 * @param {Function} [options.callTool]        async (name, args) => 业务结果
 * @param {Function} [options.statusProvider]  async () => 状态对象
 * @param {object}   [options.logger]          日志对象，默认 console
 */
function createMcpHttpServer(options) {
  const opts = options || {};
  const logger = opts.logger || console;
  const serverName = String(opts.serverName || 'manzhi');
  const serverVersion = String(opts.serverVersion || '1.11.0');
  const host = String(opts.host || '127.0.0.1');
  const requestedPort = Number(opts.port != null ? opts.port : (process.env.MCP_PORT || DEFAULT_PORT));
  const tokenFile = resolveTokenFile(opts.tokenFile);
  const infoFile = opts.infoFile ? path.resolve(opts.infoFile) : '';
  const businessTools = Array.isArray(opts.businessTools) ? opts.businessTools : [];
  const callTool = typeof opts.callTool === 'function' ? opts.callTool : null;
  const statusProvider = typeof opts.statusProvider === 'function' ? opts.statusProvider : null;

  function log() {
    try { (typeof logger.error === 'function' ? logger.error : console.error).apply(logger, ['[mcp-http]'].concat(Array.from(arguments))); } catch (error) { noop(); }
  }
  function logInfo() {
    try { (typeof logger.log === 'function' ? logger.log : console.log).apply(logger, ['[mcp-http]'].concat(Array.from(arguments))); } catch (error) { noop(); }
  }

  /* token：显式传入 > MCP_TOKEN > 用户目录文件（没有就生成一次） */
  let token = String(opts.token || process.env.MCP_TOKEN || '').trim();
  let tokenCreated = false;
  if (token) {
    if (token.length < MIN_TOKEN_LENGTH) {
      throw new Error('MCP token 至少需要 ' + MIN_TOKEN_LENGTH + ' 个字符（建议 crypto.randomBytes(32).toString("hex")）');
    }
  } else {
    token = readTokenFile(tokenFile);
    if (!token) {
      token = crypto.randomBytes(32).toString('hex');
      tokenCreated = writeTokenFile(tokenFile, token);
    }
  }

  /* ---------------- 工具表 ---------------- */
  const tools = [
    {
      name: 'ping',
      description: '健康检查。无参数，返回 pong。用于确认 MCP 链路是否正常。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      handler: async () => 'pong'
    }
  ];

  const seen = new Set(['ping']);
  for (const tool of businessTools) {
    const name = String(tool && tool.name || '');
    if (!TOOL_NAME_RE.test(name)) { log('跳过名称不合法的工具：' + name); continue; }
    if (seen.has(name)) { log('跳过重名工具：' + name); continue; }
    if (readonlyMode && !READONLY_TOOL_NAMES.has(name)) continue;
    seen.add(name);
    tools.push({
      name,
      description: String(tool.description || name),
      inputSchema: tool.inputSchema && typeof tool.inputSchema === 'object'
        ? tool.inputSchema
        : { type: 'object', properties: {}, additionalProperties: false },
      handler: async (args) => {
        if (!callTool) throw new Error('没有挂载业务层，无法执行 ' + name);
        return callTool(name, args);
      }
    });
  }

  if (statusProvider) {
    tools.push({
      name: 'manzhi_get_status',
      description: '读取漫纸桌面版的运行状态（只读）：版本、协议、数据文件夹、画布与节点数量、本地 API 是否就绪。不会修改任何数据。',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      handler: async () => statusProvider()
    });
    seen.add('manzhi_get_status');
  }

  const toolMap = new Map(tools.map(tool => [tool.name, tool]));

  /* ---------------- 会话 ---------------- */
  const sessions = new Map();
  let startedAt = Date.now();

  function createSession() {
    const id = crypto.randomUUID();
    sessions.set(id, { createdAt: Date.now(), initialized: false });
    return id;
  }
  function getSession(req) {
    const id = req.headers['mcp-session-id'];
    if (!id || typeof id !== 'string') return null;
    const session = sessions.get(id);
    if (!session) return null;
    if (Date.now() - session.createdAt > SESSION_TTL_MS) { sessions.delete(id); return null; }
    return session;
  }
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessions) if (now - session.createdAt > SESSION_TTL_MS) sessions.delete(id);
  }, 10 * 60 * 1000);
  if (cleanupTimer.unref) cleanupTimer.unref();

  /* ---------------- 并发闸门 ---------------- */
  let active = 0;
  const waiters = [];
  function acquireSlot() {
    if (active < MAX_CONCURRENT_TOOLS) { active += 1; return Promise.resolve(); }
    if (waiters.length >= MAX_QUEUED_TOOLS) {
      const busy = new Error('漫纸正忙：同时最多执行 ' + MAX_CONCURRENT_TOOLS + ' 个工具调用，请稍后再试');
      busy.busy = true;
      return Promise.reject(busy);
    }
    return new Promise(resolve => waiters.push(resolve));
  }
  function releaseSlot() {
    const next = waiters.shift();
    if (next) { next(); return; }   // 名额直接转交，active 不变
    active = Math.max(0, active - 1);
  }

  /* ---------------- HTTP 响应 ---------------- */
  function setCommonHeaders(res) {
    res.setHeader('MCP-Protocol-Version', PROTOCOL_VERSION);
    res.setHeader('Cache-Control', 'no-store');
  }
  function sendJson(res, status, payload) {
    if (res.writableEnded) return;
    const body = JSON.stringify(payload);
    setCommonHeaders(res);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body)
    });
    res.end(body);
  }
  function sendEmpty(res, status) {
    if (res.writableEnded) return;
    setCommonHeaders(res);
    res.writeHead(status);
    res.end();
  }
  const rpcResult = (id, result) => ({ jsonrpc: '2.0', id, result });
  function rpcError(id, code, message, data) {
    const error = { code, message };
    if (data !== undefined) error.data = data;
    return { jsonrpc: '2.0', id: id === undefined ? null : id, error };
  }

  /* ---------------- 请求校验 ---------------- */
  function originAllowed(req) {
    const origin = req.headers.origin;
    if (!origin) return true;  // 本地 CLI / 桌面客户端一般不带 Origin
    return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(String(origin));
  }
  function authorized(req) {
    const header = String(req.headers.authorization || '');
    const match = /^Bearer\s+(.+)$/i.exec(header);
    return !!match && safeEqual(match[1].trim(), token);
  }
  function acceptOk(req) {
    const accept = String(req.headers.accept || '');
    if (!accept) return true;
    return accept.includes('application/json') || accept.includes('*/*');
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          const error = new Error('请求体超过 1MB');
          error.statusCode = 413;
          reject(error);
          try { req.destroy(); } catch (e) { noop(); }
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  /* ---------------- 工具执行 ---------------- */
  async function runTool(tool, args) {
    await acquireSlot();
    try {
      const out = await withTimeout(Promise.resolve(tool.handler(args, { log })), TOOL_TIMEOUT_MS, tool.name);
      let text = '';
      let isError = false;
      if (out && typeof out === 'object' && typeof out.isError === 'boolean') {
        isError = out.isError;
        text = out.text != null ? String(out.text) : JSON.stringify(out);
      } else if (typeof out === 'string') {
        text = out;
      } else {
        text = JSON.stringify(out === undefined ? null : out, null, 2);
        if (out && typeof out === 'object' && out.ok === false) isError = true;
      }
      return { content: [{ type: 'text', text: clipText(text) }], isError };
    } finally {
      releaseSlot();
    }
  }

  /* ---------------- JSON-RPC ---------------- */
  async function handleRpc(msg, req, res) {
    const hasId = !!msg && Object.prototype.hasOwnProperty.call(msg, 'id');
    const id = hasId ? msg.id : undefined;

    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      if (!hasId) return sendEmpty(res, 202);
      return sendJson(res, 200, rpcError(id, -32600, 'Invalid Request'));
    }

    const method = msg.method;
    const params = msg.params && typeof msg.params === 'object' ? msg.params : {};

    /* 通知：没有 id 的一律不回 JSON-RPC 响应 */
    if (!hasId) {
      if (method === 'notifications/initialized') {
        const session = getSession(req);
        if (!session) return sendEmpty(res, 404);
        session.initialized = true;
        return sendEmpty(res, 202);
      }
      return sendEmpty(res, 202);
    }

    /* 握手：不需要旧会话，成功后发一个新的 Mcp-Session-Id */
    if (method === 'initialize') {
      const sessionId = createSession();
      res.setHeader('Mcp-Session-Id', sessionId);
      log('initialize ← ' + String((params.clientInfo && params.clientInfo.name) || 'unknown') + '，会话 ' + sessionId.slice(0, 8));
      return sendJson(res, 200, rpcResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: serverName, version: serverVersion }
      }));
    }

    /* 其余方法必须带有效会话 */
    if (!getSession(req)) return sendJson(res, 404, rpcError(id, -32001, 'Session not found'));

    if (method === 'ping') return sendJson(res, 200, rpcResult(id, {}));

    if (method === 'tools/list') {
      return sendJson(res, 200, rpcResult(id, {
        tools: tools.map(tool => ({ name: tool.name, description: tool.description, inputSchema: tool.inputSchema }))
      }));
    }

    if (method === 'tools/call') {
      const name = params.name;
      const args = params.arguments === undefined ? {} : params.arguments;
      if (typeof name !== 'string' || !toolMap.has(name)) {
        return sendJson(res, 200, rpcError(id, -32602, 'Unknown tool: ' + String(name)));
      }
      if (args === null || typeof args !== 'object' || Array.isArray(args)) {
        return sendJson(res, 200, rpcError(id, -32602, 'arguments 必须是对象'));
      }
      try {
        const result = await runTool(toolMap.get(name), args);
        return sendJson(res, 200, rpcResult(id, result));
      } catch (error) {
        /* 业务失败一律 200 + isError，客户端才能把原因展示给模型 */
        log('工具 ' + name + ' 失败：' + String(error && error.message || error));
        return sendJson(res, 200, rpcResult(id, {
          content: [{ type: 'text', text: '工具执行失败：' + String(error && error.message || error) }],
          isError: true
        }));
      }
    }

    if (method === 'resources/list') return sendJson(res, 200, rpcResult(id, { resources: [] }));
    if (method === 'prompts/list') return sendJson(res, 200, rpcResult(id, { prompts: [] }));

    return sendJson(res, 200, rpcError(id, -32601, 'Method not found: ' + method));
  }

  /* ---------------- 路由 ---------------- */
  async function handleRequest(req, res) {
    const url = new URL(req.url || '/', 'http://127.0.0.1');

    if (!originAllowed(req)) return sendJson(res, 403, rpcError(null, -32000, 'Origin not allowed'));

    if (req.method === 'OPTIONS' && url.pathname === '/mcp') {
      const origin = req.headers.origin;
      setCommonHeaders(res);
      if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST, GET, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version');
      res.writeHead(204);
      return res.end();
    }

    if (req.method === 'GET' && url.pathname === '/healthz') {
      return sendJson(res, 200, {
        ok: true,
        name: serverName,
        version: serverVersion,
        protocolVersion: PROTOCOL_VERSION,
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        sessions: sessions.size,
        tools: tools.length
      });
    }

    if (url.pathname !== '/mcp') return sendJson(res, 404, { error: 'not found' });

    if (!authorized(req)) {
      res.setHeader('WWW-Authenticate', 'Bearer realm="mcp"');
      return sendJson(res, 401, rpcError(null, -32001, 'Unauthorized'));
    }

    if (req.method === 'GET') {
      /* 不实现服务端主动推送；所有请求都用一次性 JSON 响应 */
      return sendJson(res, 405, rpcError(null, -32000, 'SSE stream not supported; use POST'));
    }

    if (req.method === 'DELETE') {
      const sessionId = req.headers['mcp-session-id'];
      if (typeof sessionId === 'string') sessions.delete(sessionId);
      return sendEmpty(res, 204);
    }

    if (req.method !== 'POST') return sendJson(res, 405, rpcError(null, -32000, 'Method not allowed'));

    if (!acceptOk(req)) return sendJson(res, 406, rpcError(null, -32000, 'Accept must include application/json'));

    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (!contentType.startsWith('application/json')) {
      return sendJson(res, 415, rpcError(null, -32000, 'Content-Type must be application/json'));
    }

    let raw = '';
    try {
      raw = await readBody(req);
    } catch (error) {
      return sendJson(res, error.statusCode || 400, rpcError(null, -32700, String(error.message || error)));
    }

    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (error) {
      return sendJson(res, 400, rpcError(null, -32700, 'Parse error'));
    }
    if (Array.isArray(msg)) return sendJson(res, 400, rpcError(null, -32600, 'Batch requests are not supported'));

    await handleRpc(msg, req, res);
  }

  let server = null;
  let boundPort = 0;
  let closing = false;

  function publicInfo() {
    return {
      ok: !!boundPort,
      app: '漫纸 Manzhi',
      name: serverName,
      version: serverVersion,
      protocolVersion: PROTOCOL_VERSION,
      host,
      port: boundPort,
      url: boundPort ? 'http://' + host + ':' + boundPort + '/mcp' : '',
      healthUrl: boundPort ? 'http://' + host + ':' + boundPort + '/healthz' : '',
      token,
      tokenMasked: maskToken(token),
      tokenFile,
      tokenCreated,
      toolCount: tools.length,
      readonly: readonlyMode,
      startedAt,
      infoFile
    };
  }

  function publishInfo() {
    if (!infoFile) return;
    try {
      fs.mkdirSync(path.dirname(infoFile), { recursive: true });
      fs.writeFileSync(infoFile, JSON.stringify(publicInfo(), null, 2), { encoding: 'utf8', mode: 0o600 });
    } catch (error) { /* 信息文件失败不影响服务 */ }
  }

  function unpublishInfo() {
    if (!infoFile) return;
    try {
      const old = JSON.parse(fs.readFileSync(infoFile, 'utf8'));
      if (old && old.token === token) fs.unlinkSync(infoFile);
    } catch (error) { /* 忽略 */ }
  }

  function start() {
    return new Promise((resolve, reject) => {
      if (server) return resolve(publicInfo());
      let attempts = 0;
      const maxAttempts = Number(opts.portAttempts || 6);

      const tryListen = (port) => {
        const candidate = http.createServer((req, res) => {
          Promise.resolve(handleRequest(req, res)).catch(error => {
            try { sendJson(res, 500, rpcError(null, -32603, 'Internal error')); } catch (e) { noop(); }
            log('未捕获异常：' + String(error && error.stack || error));
          });
        });
        candidate.once('error', error => {
          try { candidate.close(); } catch (e) { noop(); }
          if (error && error.code === 'EADDRINUSE' && attempts < maxAttempts) {
            attempts += 1;
            const next = port === 0 ? 0 : port + 1;
            log('端口 ' + port + ' 被占用，改试 ' + (next || '随机端口'));
            return tryListen(next);
          }
          reject(error);
        });
        candidate.listen(port, host, () => {
          server = candidate;
          boundPort = candidate.address().port;
          startedAt = Date.now();
          closing = false;
          publishInfo();
          log('已监听 http://' + host + ':' + boundPort + '/mcp');
          log('server: ' + serverName + '@' + serverVersion + '，协议 ' + PROTOCOL_VERSION);
          log('工具 ' + tools.length + ' 个：' + tools.map(tool => tool.name).join(', ') + (readonlyMode ? '（MCP_READONLY=1，只读）' : ''));
          const tokenSource = (opts.token || process.env.MCP_TOKEN)
            ? '（来自 MCP_TOKEN / 显式参数）'
            : '（完整值见 ' + tokenFile + '）';
          log('token ' + maskToken(token) + tokenSource);
          resolve(publicInfo());
        });
      };

      tryListen(Number.isFinite(requestedPort) ? requestedPort : DEFAULT_PORT);
    });
  }

  function close() {
    return new Promise(resolve => {
      clearInterval(cleanupTimer);
      if (!server) { unpublishInfo(); return resolve(); }
      const current = server;
      server = null;
      const finish = () => { boundPort = 0; unpublishInfo(); resolve(); };
      if (closing) return resolve();
      closing = true;
      try { current.close(finish); } catch (error) { finish(); }
      const timer = setTimeout(finish, 1500);
      if (timer.unref) timer.unref();
    });
  }

  return { start, close, getInfo: publicInfo, tokenFile, get port() { return boundPort; } };
}

/* ---------------- 单独启动 ---------------- */

function standaloneStatusProvider(manzhi) {
  return async function status() {
    const dir = manzhi.resolveDataDir();
    const store = manzhi.readStore();
    const canvases = Array.isArray(store.canvases) ? store.canvases.filter(canvas => !canvas.trashed) : [];
    let apiRunning = false;
    let apiBaseUrl = '';
    try {
      const info = JSON.parse(fs.readFileSync(path.join(dir, 'api-info.json'), 'utf8'));
      apiRunning = !!info.token;
      apiBaseUrl = info.baseUrl || '';
    } catch (error) { /* 应用没开 */ }
    return {
      ok: true,
      app: '漫纸 Manzhi',
      mode: 'standalone-http',
      version: manzhi.SERVER_VERSION,
      protocolVersion: PROTOCOL_VERSION,
      dataDir: dir,
      dataFile: path.join(dir, 'data.json'),
      dataCorrupt: !!store._corrupt,
      canvasCount: canvases.length,
      nodeCount: canvases.reduce((sum, canvas) => sum + (canvas.nodes || []).length, 0),
      apiRunning,
      apiBaseUrl
    };
  };
}

if (require.main === module) {
  const manzhi = require('./manzhi-mcp.cjs');
  let service;
  try {
    service = createMcpHttpServer({
      businessTools: manzhi.TOOLS,
      callTool: manzhi.callTool,
      statusProvider: standaloneStatusProvider(manzhi),
      serverName: 'manzhi',
      serverVersion: manzhi.SERVER_VERSION,
      logger: console
    });
  } catch (error) {
    console.error('[mcp-http] 启动失败：' + String(error && error.message || error));
    process.exit(1);
  }
  const clientConfig = () => JSON.stringify({
    mcpServers: {
      manzhi: {
        type: 'http',
        url: service.getInfo().url || ('http://127.0.0.1:' + DEFAULT_PORT + '/mcp'),
        headers: { Authorization: 'Bearer ' + service.getInfo().token }
      }
    }
  }, null, 2);

  service.start().then(() => {
    console.log('已在后台运行（Ctrl+C 结束）。当前客户端配置：\n' + clientConfig());
  }).catch(error => {
    console.error('[mcp-http] 监听失败：' + String(error && error.message || error));
    process.exit(1);
  });

  const shutdown = () => {
    console.log('\n[mcp-http] 正在关闭…');
    service.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createMcpHttpServer, PROTOCOL_VERSION, resolveTokenFile, maskToken };
