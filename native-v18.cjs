/*
 * v1.8 主进程增量：
 * 1. 给页面提供本地 MCP 服务的信息（脚本路径、数据文件夹、可直接粘贴的配置）
 * 2. 监视 MCP 服务写入的标记文件，提示页面「重新载入」，
 *    并先把 AI 写入的版本另存一份，避免应用随后保存时把它覆盖掉
 */
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = function ({ app, ipcMain, ensureDir, dataFile, getWindow }) {
  /* 打包后脚本会被解到 app.asar.unpacked，__dirname 仍指向 app.asar，需要换算成真实路径 */
  const inAsar = path.join(__dirname, 'mcp', 'manzhi-mcp.cjs');
  const unpacked = inAsar.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
  let script = inAsar;
  try { if (fs.existsSync(unpacked)) script = unpacked; } catch (error) { /* 用原路径 */ }
  const marker = () => dataFile() + '.mcp-write';
  /* 单文件 EXE 每次启动会解到临时目录，临时路径退出后失效。
     打开“AI / API 调用说明”时，才把 MCP 脚本和 Node 运行时复制到数据文件夹，
     避免每次启动都复制 80MB+ 的 Node，拖慢首屏和加载动画。 */
  let stableScript = script;
  let stableNode = '';
  let mcpPrepared = false;
  function prepareMcp() {
    if (mcpPrepared) return;
    mcpPrepared = true;
    try {
      const mcpDir = path.join(ensureDir(), 'mcp');
      fs.mkdirSync(mcpDir, { recursive: true });
      stableScript = path.join(mcpDir, 'manzhi-mcp.cjs');
      fs.copyFileSync(script, stableScript);
      const nodeCandidates = [
        path.join(process.resourcesPath || '', 'node.exe'),
        path.join(process.resourcesPath || '', 'build', 'node.exe'),  // extraResources 实际落点：resources\build\node.exe
        path.join(__dirname, 'build', 'node.exe'),
        path.join(__dirname, 'node.exe')
      ];
      const nodeSource = nodeCandidates.find(file => { try { return fs.existsSync(file); } catch (e) { return false; } });
      if (nodeSource) {
        const target = path.join(mcpDir, 'node.exe');
        const needsCopy = !fs.existsSync(target) || fs.statSync(target).size !== fs.statSync(nodeSource).size;
        if (needsCopy) fs.copyFileSync(nodeSource, target);
        stableNode = target;
      }
    } catch (error) { /* 保留原路径或让下面的回退生效 */ }
  }

  ipcMain.handle('mz18:mcp-info', () => {
    prepareMcp();
    const dir = ensureDir();
    const file = dataFile();
    const command = stableNode || process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    const mcpEnv = { MZ_DATA_DIR: dir };
    if (!stableNode) mcpEnv.ELECTRON_RUN_AS_NODE = '1';
    const config = {
      mcpServers: {
        manzhi: {
          command,
          args: [stableScript],
          env: mcpEnv
        }
      }
    };
    return { ok: true, script: stableScript, dataDir: dir, dataFile: file, config: JSON.stringify(config, null, 2) };
  });

  /* 上次退出时遗留的标记直接清掉，避免一打开就弹「重新载入」 */
  try { if (fs.existsSync(marker())) fs.unlinkSync(marker()); } catch (error) { /* 忽略 */ }

  function keepRecentExternals() {
    try {
      const dir = ensureDir();
      const list = fs.readdirSync(dir).filter(n => /^data\.json\.external-\d+$/.test(n)).sort();
      while (list.length > 5) { try { fs.unlinkSync(path.join(dir, list.shift())); } catch (e) { /* 忽略 */ } }
    } catch (error) { /* 忽略 */ }
  }

  const timer = setInterval(() => {
    try {
      const file = marker();
      if (!fs.existsSync(file)) return;
      const stamp = String(fs.readFileSync(file, 'utf8') || Date.now());
      fs.unlinkSync(file);
      try {
        const token = stamp.replace(/\D/g, '').slice(-12) || String(Date.now());
        fs.copyFileSync(dataFile(), dataFile() + '.external-' + token);
        keepRecentExternals();
      } catch (error) { /* 备份失败不影响提示 */ }
      const win = getWindow && getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('mz18:external-change', { at: stamp });
    } catch (error) { /* 忽略 */ }
  }, 1200);
  if (timer.unref) timer.unref();

  if (app && app.on) app.on('will-quit', () => clearInterval(timer));
};
