/*
 * v1.10 主进程增量：给正在运行的漫纸开一个只监听 127.0.0.1 的本地 JSON API。
 *
 * - 端口默认随机，实际地址写入数据文件夹的 api-info.json
 * - 每次启动生成新的 token；除 /v1/health 和 /v1/info 外都要带 token
 * - 真正的画布操作交给渲染器里的 window.ManzhiAPI，避免主进程直接改数据
 * - 不开放外部网络访问；只给本机脚本 / AI 客户端用
 */
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

module.exports = function ({ app, ipcMain, ensureDir, getWindow }) {
  const token = crypto.randomBytes(24).toString('hex');
  const requestedPort = Number(process.env.MZ_API_PORT) || 0;
  let server = null;
  let boundPort = 0;
  let startedAt = Date.now();
  const infoFile = () => path.join(ensureDir(), 'api-info.json');
  const version = () => { try { return app.getVersion(); } catch (e) { return '1.10.0'; } };

  function publicInfo() {
    return {
      ok: true,
      app: '漫纸 Manzhi',
      version: version(),
      host: '127.0.0.1',
      port: boundPort,
      baseUrl: boundPort ? 'http://127.0.0.1:' + boundPort : '',
      token,
      startedAt,
      infoFile: infoFile(),
      docs: 'GET /v1/health · GET /v1/state · POST /v1/pan /zoom /rotate /open /view /nodes'
    };
  }
  function publishInfo() {
    try {
      fs.mkdirSync(path.dirname(infoFile()), { recursive: true });
      fs.writeFileSync(infoFile(), JSON.stringify(publicInfo(), null, 2), 'utf8');
    } catch (e) { /* 信息文件失败不影响 API */ }
  }
  function unpublishInfo() {
    try {
      const file = infoFile();
      const old = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (old && old.token === token) fs.unlinkSync(file);
    } catch (e) { /* 忽略 */ }
  }

  ipcMain.handle('mz110:info', async () => { await ready; return publicInfo(); });

  function setCors(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Manzhi-Token, Authorization');
    res.setHeader('Cache-Control', 'no-store');
  }
  function send(res, status, value) {
    setCors(res);
    const body = JSON.stringify(value);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
    res.end(body);
  }
  function authorized(req) {
    const bearer = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    return req.headers['x-manzhi-token'] === token || bearer === token;
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      let body = '';
      let size = 0;
      req.on('data', chunk => {
        size += chunk.length;
        if (size > 1024 * 1024) { reject(new Error('请求体超过 1MB')); req.destroy(); return; }
        body += chunk;
      });
      req.on('end', () => {
        if (!body.trim()) return resolve({});
        try { const value = JSON.parse(body); resolve(value && typeof value === 'object' ? value : { value }); }
        catch (e) { reject(new Error('JSON 解析失败：' + e.message)); }
      });
      req.on('error', reject);
    });
  }
  function waitForRenderer(win, timeout = 3000) {
    if (!win || win.isDestroyed()) return Promise.reject(new Error('漫纸窗口未打开'));
    if (!win.webContents.isLoading()) return Promise.resolve();
    return new Promise(resolve => {
      let done = false;
      const finish = () => { if (done) return; done = true; resolve(); };
      win.webContents.once('did-finish-load', finish);
      setTimeout(finish, timeout);
    });
  }
  async function rendererCall(method, params) {
    const win = getWindow && getWindow();
    if (!win || win.isDestroyed()) throw new Error('漫纸窗口未打开，请先启动漫纸');
    await waitForRenderer(win);
    const expression = 'window.ManzhiAPI && window.ManzhiAPI.handle(' + JSON.stringify(String(method)) + ',' + JSON.stringify(params || {}) + ')';
    const result = await win.webContents.executeJavaScript(expression, true);
    if (!result || typeof result !== 'object') throw new Error('画布没有返回有效结果');
    return result;
  }

  const routes = {
    'GET /v1/state': () => rendererCall('getState'),
    'GET /v1/canvases': () => rendererCall('listCanvases'),
    'GET /v1/canvas': () => rendererCall('getCanvas'),
    'POST /v1/open': body => rendererCall('openCanvas', body),
    'POST /v1/view': body => rendererCall('setView', body),
    'POST /v1/pan': body => rendererCall('pan', body),
    'POST /v1/zoom': body => rendererCall('zoom', body),
    'POST /v1/rotate': body => rendererCall('rotate', body),
    'POST /v1/fit': () => rendererCall('fit'),
    'POST /v1/reset-rotation': () => rendererCall('resetRotation'),
    'POST /v1/nodes': body => rendererCall('addNode', body),
    'PATCH /v1/nodes': body => rendererCall('updateNode', body),
    'POST /v1/select': body => rendererCall('selectNode', body),
    'POST /v1/focus': body => rendererCall('focusNode', body),
    'POST /v1/action': body => rendererCall(body.method || body.action, body.params || body)
  };

  async function handle(req, res) {
    setCors(res);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    const url = new URL(req.url, 'http://127.0.0.1');
    const route = req.method + ' ' + url.pathname;
    if (url.pathname === '/v1/health') return send(res, 200, { ok: true, app: '漫纸 Manzhi', version: version(), uptime: Date.now() - startedAt });
    if (url.pathname === '/v1/info') return send(res, 200, { ok: true, app: '漫纸 Manzhi', version: version(), baseUrl: boundPort ? 'http://127.0.0.1:' + boundPort : '', api: 'http://127.0.0.1:' + boundPort + '/v1' });
    if (!authorized(req)) return send(res, 401, { ok: false, error: '缺少或错误的 X-Manzhi-Token' });
    const fn = routes[route];
    if (!fn) return send(res, 404, { ok: false, error: '未知接口：' + route, routes: Object.keys(routes) });
    try {
      const body = req.method === 'GET' ? {} : await readBody(req);
      const result = await fn(body);
      const status = result && result.ok === false ? 400 : 200;
      return send(res, status, result);
    } catch (error) {
      return send(res, 400, { ok: false, error: String(error && error.message || error) });
    }
  }

  function start(portToUse) {
    return new Promise((resolve, reject) => {
      const s = http.createServer((req, res) => { handle(req, res).catch(error => { try { send(res, 500, { ok: false, error: String(error && error.message || error) }); } catch (e) { /* 忽略 */ } }); });
      s.once('error', error => {
        if (error && error.code === 'EADDRINUSE' && portToUse) { resolve(start(0)); return; }
        reject(error);
      });
      s.listen(portToUse, '127.0.0.1', () => {
        server = s;
        boundPort = s.address().port;
        startedAt = Date.now();
        publishInfo();
        resolve(publicInfo());
      });
    });
  }

  const ready = start(requestedPort).catch(error => {
    try { console.error('漫纸本地 API 启动失败：', error); } catch (e) { /* 忽略 */ }
    return null;
  });

  if (app && app.on) {
    app.on('will-quit', () => {
      try { if (server) server.close(); } catch (e) { /* 忽略 */ }
      unpublishInfo();
    });
  }

  return ready;
};
