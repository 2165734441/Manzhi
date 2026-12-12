/*
 * v1.11 主进程增量：给漫纸加一个本地 MCP 服务端（Streamable HTTP）。
 *
 * - 只监听 127.0.0.1，默认端口 3939（MCP_PORT 可覆盖，被占用时顺延）
 * - token 首次启动生成，写在用户目录 mcp-token.json；MCP_TOKEN 可覆盖
 * - 工具实现完全复用 mcp/manzhi-mcp.cjs（stdio 版）的那一套，这里只做协议适配
 * - 应用退出时关闭端口；MCP 服务出问题不影响主功能
 *
 * 单独启动（不打开应用）：
 *   node mcp/manzhi-mcp-http.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = function ({ app, ipcMain, ensureDir, getWindow }) {
  /* 打包后 mcp/ 会被解到 app.asar.unpacked，__dirname 仍指向 app.asar */
  const resolveModule = (relative) => {
    const packed = path.join(__dirname, relative);
    const unpacked = packed.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
    try { if (fs.existsSync(unpacked)) return unpacked; } catch (error) { /* 用原路径 */ }
    return packed;
  };

  const httpModule = require(resolveModule(path.join('mcp', 'manzhi-mcp-http.cjs')));
  const mcpModule = require(resolveModule(path.join('mcp', 'manzhi-mcp.cjs')));

  /* 嵌入到桌面版时，业务工具直接读写应用当前使用的数据文件夹 */
  mcpModule.setDataDir(ensureDir());

  const version = () => { try { return app.getVersion(); } catch (error) { return '1.11.0'; } };
  const tokenFile = path.join(app.getPath('userData'), 'mcp-token.json');
  const infoFile = path.join(app.getPath('userData'), 'mcp-http.json');

  function readApiInfo() {
    try {
      const info = JSON.parse(fs.readFileSync(path.join(ensureDir(), 'api-info.json'), 'utf8'));
      return { running: !!info.token, baseUrl: info.baseUrl || '' };
    } catch (error) {
      return { running: false, baseUrl: '' };
    }
  }

  /* 给 manzhi_get_status 用：只读，读的是应用正在用的 data.json 与 api-info.json */
  async function statusProvider() {
    const dir = ensureDir();
    const file = path.join(dir, 'data.json');
    let canvasCount = 0;
    let nodeCount = 0;
    let dataCorrupt = false;
    try {
      const store = JSON.parse(fs.readFileSync(file, 'utf8'));
      const canvases = (store.canvases || []).filter(canvas => !canvas.trashed);
      canvasCount = canvases.length;
      nodeCount = canvases.reduce((sum, canvas) => sum + (canvas.nodes || []).length, 0);
    } catch (error) {
      dataCorrupt = fs.existsSync(file);
    }
    const api = readApiInfo();
    const win = getWindow && getWindow();
    return {
      ok: true,
      app: '漫纸 Manzhi',
      mode: 'desktop',
      version: version(),
      protocolVersion: httpModule.PROTOCOL_VERSION,
      dataDir: dir,
      dataFile: file,
      dataCorrupt,
      canvasCount,
      nodeCount,
      apiRunning: api.running,
      apiBaseUrl: api.baseUrl,
      windowOpen: !!(win && !win.isDestroyed()),
      mcpUrl: service && service.getInfo().url || '',
      toolCount: service ? service.getInfo().toolCount : 0
    };
  }

  let service = null;
  let errorText = '';
  try {
    service = httpModule.createMcpHttpServer({
      port: Number(process.env.MCP_PORT) || undefined,
      tokenFile,
      infoFile,
      serverName: 'manzhi',
      serverVersion: version(),
      businessTools: mcpModule.TOOLS,
      callTool: mcpModule.callTool,
      statusProvider
    });
  } catch (error) {
    errorText = String(error && error.message || error);
    try { console.error('漫纸 MCP HTTP 服务创建失败：', error); } catch (e) { /* 忽略 */ }
  }

  const ready = service
    ? service.start().catch(error => {
      errorText = String(error && error.message || error);
      try { console.error('漫纸 MCP HTTP 服务启动失败：', error); } catch (e) { /* 忽略 */ }
      return null;
    })
    : Promise.resolve(null);

  function publicInfo() {
    const base = service ? service.getInfo() : { port: 0, url: '', token: '', tokenMasked: '', toolCount: 0 };
    const readyNow = !!(base && base.port);
    const config = {
      mcpServers: {
        manzhi: {
          type: 'http',
          url: base.url || ('http://127.0.0.1:' + (Number(process.env.MCP_PORT) || 3939) + '/mcp'),
          headers: { Authorization: 'Bearer ' + (base.token || '') }
        }
      }
    };
    return {
      ok: true,
      ready: readyNow,
      error: errorText,
      app: '漫纸 Manzhi',
      version: version(),
      protocolVersion: httpModule.PROTOCOL_VERSION,
      host: '127.0.0.1',
      port: base.port || 0,
      url: base.url || '',
      healthUrl: base.healthUrl || '',
      token: base.token || '',
      tokenMasked: base.tokenMasked || '',
      tokenFile,
      infoFile,
      toolCount: base.toolCount || 0,
      clientConfig: JSON.stringify(config, null, 2)
    };
  }

  ipcMain.handle('mz111:mcp-http-info', async () => { await ready; return publicInfo(); });

  if (app && app.on) {
    app.on('will-quit', () => {
      try { if (service) service.close(); } catch (error) { /* 忽略 */ }
    });
  }

  return { ready, info: publicInfo };
};
