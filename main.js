/*
 * 漫纸 Manzhi · 桌面版主进程
 * - 窗口与原生菜单
 * - 数据以 data.json 保存在用户指定的文件夹（默认：文档\漫纸笔记）
 * - 附件 / 图片 / 图层文件保存在数据文件夹下的 assets\ 子目录（避免 data.json 膨胀）
 * - 系统托盘：关闭窗口时挂到右下角后台运行，右键托盘图标才能真正退出
 */
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, Tray, nativeImage, Notification, globalShortcut, nativeTheme } = require('electron');
const fs = require('fs');
const path = require('path');

let win = null;
let tray = null;
let dataDir = null;
let quitting = false;      // 只有「退出」时才真正退出
let trayEnabled = true;    // 关闭窗口时是否挂到托盘（可在设置里关闭）

/* ---------- 数据文件夹 ---------- */
const cfgFile = () => path.join(app.getPath('userData'), 'manzhi-config.json');
function readCfg() {
  try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch (e) { return {}; }
}
function writeCfg() {
  try {
    fs.mkdirSync(path.dirname(cfgFile()), { recursive: true });
    fs.writeFileSync(cfgFile(), JSON.stringify({ dataDir, trayEnabled }, null, 2), 'utf8');
  } catch (e) { /* 忽略 */ }
}
function ensureDir() {
  if (!dataDir) dataDir = path.join(app.getPath('documents'), '漫纸笔记');
  try { fs.mkdirSync(dataDir, { recursive: true }); } catch (e) { /* 忽略 */ }
  return dataDir;
}
const dataFile = () => path.join(ensureDir(), 'data.json');
const assetsDir = () => {
  const d = path.join(ensureDir(), 'assets');
  try { fs.mkdirSync(d, { recursive: true }); } catch (e) { /* 忽略 */ }
  return d;
};
/* 把外部传入的相对路径限制在数据文件夹内，防止越权访问 */
function resolveInVault(rel) {
  const base = path.resolve(ensureDir());          // 统一成绝对路径 + 反斜杠，避免分隔符不一致导致误判
  const abs = path.resolve(base, String(rel || ''));
  if (abs !== base && !abs.startsWith(base + path.sep)) return null;
  return abs;
}
const safeName = (n) => String(n || 'file').replace(/[\\/:*?"<>|\r\n]+/g, '_').slice(0, 120) || 'file';

/* 网页链接交给系统默认浏览器；画布窗口继续保留在本地应用。 */
async function openBrowserLink(value) {
  try {
    const url = new URL(String(value || ''));
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname) return { ok: false, error: '无效的网址' };
    await shell.openExternal(url.href);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error && error.message || error) };
  }
}
ipcMain.handle('mz:open-url', (_event, value) => openBrowserLink(value));

/* ---------- 与页面通信（同步接口，页面可直接当函数用） ---------- */
ipcMain.on('mz:load', (e) => {
  let data = null;
  try { data = JSON.parse(fs.readFileSync(dataFile(), 'utf8')); } catch (err) { data = null; }
  e.returnValue = { dir: dataDir, file: dataFile(), data, tray: trayEnabled, version: app.getVersion() };
});

ipcMain.on('mz:save', (e, json) => {
  try {
    const f = dataFile();
    const tmp = f + '.tmp';
    fs.writeFileSync(tmp, String(json || '{}'), 'utf8');
    fs.renameSync(tmp, f);          // 原子写入，避免写一半损坏
    e.returnValue = true;
  } catch (err) {
    e.returnValue = false;
  }
});

ipcMain.on('mz:pick-dir', (e) => {
  try {
    const previous=ensureDir(),r=dialog.showOpenDialogSync(win,{title:'选择漫纸的数据文件夹',properties:['openDirectory','createDirectory']});
    if(!r?.[0]||path.resolve(r[0])===path.resolve(previous)){e.returnValue=previous;return}
    const destination=path.resolve(r[0]),targetFile=path.join(destination,'data.json');fs.mkdirSync(destination,{recursive:true});
    if(!fs.existsSync(targetFile)&&fs.existsSync(dataFile())){
      const data=JSON.parse(fs.readFileSync(dataFile(),'utf8')),mapping=new Map(),targetAssets=path.join(destination,'assets'),token=Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);fs.mkdirSync(targetAssets,{recursive:true});
      for(const entry of fs.readdirSync(assetsDir(),{withFileTypes:true}))if(entry.isFile()&&!entry.isSymbolicLink()){
        const name='migrated-'+token+'-'+entry.name;fs.copyFileSync(path.join(assetsDir(),entry.name),path.join(targetAssets,name));mapping.set('assets/'+entry.name,'assets/'+name);
      }
      const rewrite=value=>{if(!value||typeof value!=='object')return;for(const key of Object.keys(value)){if(key==='rel'&&mapping.has(value[key]))value[key]=mapping.get(value[key]);else rewrite(value[key])}};rewrite(data);
      const temporary=targetFile+'.migrate-tmp';fs.writeFileSync(temporary,JSON.stringify(data),'utf8');fs.renameSync(temporary,targetFile);
    }
    dataDir=destination;writeCfg();e.returnValue=dataDir;
  }catch(error){e.returnValue={ok:false,error:String(error?.message||error)}}
});

ipcMain.on('mz:open-dir', () => { shell.openPath(ensureDir()); });

/* ---------- 附件资源：保存 / 读取 / 外部打开 ---------- */
ipcMain.on('mz:save-asset', (e, payload) => {
  try {
    const name = safeName(payload && payload.name);
    const rel = 'assets/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7) + '-' + name;
    const abs = resolveInVault(rel);
    if (!abs) { e.returnValue = { ok: false, error: '非法路径' }; return; }
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, Buffer.from(String((payload && payload.b64) || ''), 'base64'));
    e.returnValue = { ok: true, rel, name, size: fs.statSync(abs).size };
  } catch (err) {
    e.returnValue = { ok: false, error: String(err && err.message || err) };
  }
});

ipcMain.on('mz:read-asset', (e, rel) => {
  try {
    const abs = resolveInVault(rel);
    if (!abs || !fs.existsSync(abs)) { e.returnValue = { ok: false, error: '文件不存在' }; return; }
    const buf = fs.readFileSync(abs);
    e.returnValue = { ok: true, b64: buf.toString('base64'), size: buf.length };
  } catch (err) {
    e.returnValue = { ok: false, error: String(err && err.message || err) };
  }
});

/* 读取任意磁盘文件（导入时用；仅限用户自己选中的文件） */
ipcMain.on('mz:read-file', (e, abs) => {
  try {
    const p = String(abs || '');
    if (!p || !fs.existsSync(p)) { e.returnValue = { ok: false, error: '文件不存在' }; return; }
    const st = fs.statSync(p);
    if (st.size > 200 * 1024 * 1024) { e.returnValue = { ok: false, error: '文件过大（超过 200MB）' }; return; }
    e.returnValue = { ok: true, b64: fs.readFileSync(p).toString('base64'), size: st.size, name: path.basename(p) };
  } catch (err) {
    e.returnValue = { ok: false, error: String(err && err.message || err) };
  }
});

/* 用系统默认软件打开（外部查看） */
ipcMain.handle('mz:open-path', async (_e, relOrAbs) => {
  try {
    let abs = String(relOrAbs || '');
    if (!path.isAbsolute(abs)) {
      const r = resolveInVault(abs);
      if (!r) return { ok: false, error: '非法路径' };
      abs = r;
    }
    if (!fs.existsSync(abs)) return { ok: false, error: '文件不存在' };
    const err = await shell.openPath(abs);
    return { ok: !err, error: err || '' };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
});

/* 让用户选择保存位置（导出 Markdown / 备份） */
ipcMain.on('mz:save-file', (e, payload) => {
  try {
    const p = payload || {};
    const r = dialog.showSaveDialogSync(win, {
      title: p.title || '保存文件',
      defaultPath: path.join(app.getPath('downloads'), safeName(p.name || '导出.txt')),
      filters: p.filters || [{ name: '所有文件', extensions: ['*'] }]
    });
    if (!r) { e.returnValue = { ok: false, canceled: true }; return; }
    fs.writeFileSync(r, Buffer.from(String(p.b64 || ''), 'base64'));
    e.returnValue = { ok: true, path: r };
  } catch (err) {
    e.returnValue = { ok: false, error: String(err && err.message || err) };
  }
});

/* 选择任意文件（导入附件 / 图片 / 图层文件） */
ipcMain.on('mz:pick-files', (e, opts) => {
  try {
    const o = opts || {};
    const r = dialog.showOpenDialogSync(win, {
      title: o.title || '选择文件',
      properties: o.multi === false ? ['openFile'] : ['openFile', 'multiSelections'],
      filters: o.filters || [{ name: '所有文件', extensions: ['*'] }]
    });
    if (!r) { e.returnValue = []; return; }
    e.returnValue = r.map(p => {
      let size = 0;
      try { size = fs.statSync(p).size; } catch (err) { /* 忽略 */ }
      return { path: p, name: path.basename(p), size };
    });
  } catch (err) {
    e.returnValue = [];
  }
});

/* ---------- 托盘 ---------- */
ipcMain.on('mz:set-tray', (e, on) => { trayEnabled = !!on; writeCfg(); });
ipcMain.on('mz:quit', () => { quitting = true; app.quit(); });

function showWin() {
  if (!win) { createWin(); return; }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}
function buildTray() {
  if (tray) return;
  let img = null;
  const ico = path.join(__dirname, 'build', 'icon.ico');
  const png = path.join(__dirname, 'build', 'icon.png');
  try {
    if (fs.existsSync(ico)) img = nativeImage.createFromPath(ico);
    else if (fs.existsSync(png)) img = nativeImage.createFromPath(png);
  } catch (e) { /* 忽略 */ }
  if (!img || img.isEmpty()) img = nativeImage.createEmpty();
  try {
    tray = new Tray(img);
  } catch (e) {
    console.error('托盘创建失败：', e);
    tray = null;
    return;
  }
  tray.setToolTip('漫纸 Manzhi · 正在后台运行');
  const menu = Menu.buildFromTemplate([
    { label: '显示主窗口', click: () => showWin() },
    { label: '打开数据文件夹', click: () => shell.openPath(ensureDir()) },
    { type: 'separator' },
    {
      label: '退出漫纸（真正关闭）',
      click: () => { quitting = true; app.quit(); }
    }
  ]);
  tray.setContextMenu(menu);
  // 左键单击：显示窗口；右键：弹出上面的菜单（只有这里才能真正退出）
  tray.on('click', () => showWin());
}

/* ---------- 菜单 ---------- */
function send(cmd) { if (win) win.webContents.send('mz:cmd', cmd); }

function buildMenu() {
  const tpl = [
    {
      label: '文件',
      submenu: [
        { label: '新建无线画布', accelerator: 'CmdOrCtrl+N', click: () => send('new') },
        { label: '导入 txt / md…', accelerator: 'CmdOrCtrl+O', click: () => send('import') },
        { label: '导入其它文件（附件 / 图片 / 图层）…', accelerator: 'CmdOrCtrl+Shift+O', click: () => send('import-any') },
        { label: '导出当前画布 Markdown', click: () => send('export') },
        { type: 'separator' },
        { label: '备份数据…', click: () => send('backup') },
        { label: '恢复备份…', click: () => send('restore') },
        { type: 'separator' },
        { label: '更改数据文件夹…', click: () => send('pickdir') },
        { label: '打开数据文件夹', click: () => shell.openPath(ensureDir()) },
        { type: 'separator' },
        { label: '隐藏到右下角后台', click: () => { if (win) win.hide(); } },
        { label: '退出', accelerator: 'CmdOrCtrl+Q', click: () => { quitting = true; app.quit(); } }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
        { type: 'separator' },
        { label: '搜索…', accelerator: 'CmdOrCtrl+F', click: () => send('search') }
      ]
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大界面' },
        { role: 'zoomOut', label: '缩小界面' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' }
      ]
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '关于漫纸',
          click: () => dialog.showMessageBox(win, {
            title: '关于漫纸',
            message: '漫纸 Manzhi · 桌面版 v' + app.getVersion(),
            detail: '无线画布笔记。\n数据保存在：\n' + dataDir + '\n\n关闭窗口时软件会挂到右下角托盘继续后台运行，\n右键托盘图标 →「退出漫纸」才能真正关闭。'
          })
        }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

/* ---------- 窗口 ---------- */
function createWin() {
  const iconPath = path.join(__dirname, 'build', 'icon.ico');
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: '漫纸 Manzhi',
    autoHideMenuBar: true,
    backgroundColor: '#0A0D13',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
      plugins: true            // 允许内嵌预览 PDF
    }
  });
  win.webContents.setIgnoreMenuShortcuts(true); // Custom canvas bindings are dispatched in the renderer.
  win.removeMenu(); // Keep the menu inside the themed app toolbar.
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => {
    openBrowserLink(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url === win.webContents.getURL()) return;
    event.preventDefault();
    openBrowserLink(url);
  });

  // 关闭窗口 = 挂到右下角后台运行；只有托盘右键「退出」才真正退出
  win.on('close', (e) => {
    if (quitting || !trayEnabled || !tray) return;
    e.preventDefault();
    try { win.webContents.send('mz:cmd', 'flush'); } catch (err) { /* 忽略 */ }
    win.hide();
  });
  win.on('page-title-updated', (e) => e.preventDefault());

  // 调试用：MZ_TRAY_TEST=1 验证「关闭窗口 → 挂到托盘后台，而不是退出」
  if (process.env.MZ_TRAY_TEST) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        const w = win;
        console.log('tray created:', !!tray, '| trayEnabled:', trayEnabled);
        w.close();                       // 模拟点右上角关闭按钮
        setTimeout(() => {
          console.log('after close → window visible:', w.isVisible(), '| destroyed:', w.isDestroyed(), '| app still running: true');
          console.log('RESULT:', (!w.isDestroyed() && !w.isVisible() && !!tray) ? 'PASS 关闭后挂到托盘后台' : 'FAIL');
          quitting = true;
          app.quit();
        }, 800);
      }, 1500);
    });
  }

  // 调试用：设置环境变量 MZ_SHOT=输出.png 可在启动后自动截图并退出
  if (process.env.MZ_SHOT) {
    const w = win;
    w.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          if (process.env.MZ_SHOT_JS) {
            const r = await w.webContents.executeJavaScript(process.env.MZ_SHOT_JS, true);
            console.log('shot js result:', r);
            await new Promise(r2 => setTimeout(r2, 2500));
            w.webContents.invalidate();
            await new Promise(r2 => setTimeout(r2, 600));
          }
          console.log('windows:', BrowserWindow.getAllWindows().length);
          const img = await w.webContents.capturePage();
          fs.writeFileSync(process.env.MZ_SHOT, img.toPNG());
        } catch (e) {
          console.error('shot failed:', e);
        }
        quitting = true;
        app.quit();
      }, 1500);
    });
  }
}

app.whenReady().then(() => {
  const cfg = readCfg();
  dataDir = cfg.dataDir || null;
  if (typeof cfg.trayEnabled === 'boolean') trayEnabled = cfg.trayEnabled;
  // 调试 / 自测用：MZ_DATA_DIR 可指定临时数据目录，避免污染真实数据
  if (process.env.MZ_DATA_DIR) dataDir = process.env.MZ_DATA_DIR;
  ensureDir();
  try { nativeTheme.themeSource = JSON.parse(fs.readFileSync(dataFile(), 'utf8')).theme === 'light' ? 'light' : 'dark'; } catch { nativeTheme.themeSource = 'dark'; }
  require('./native-v17.cjs')({app,BrowserWindow,ipcMain,globalShortcut,nativeTheme,getWindow:()=>win,openBrowserLink});
  app.setAppUserModelId('com.manzhi.notes');
  require('./native-v15.cjs')({app,ipcMain,dialog,Notification,ensureDir,dataFile,assetsDir,resolveInVault,getWindow:()=>win,showWin});
  require('./native-v18.cjs')({app,ipcMain,ensureDir,dataFile,getWindow:()=>win});
  buildMenu();
  buildTray();
  createWin();
  /* v1.10：只监听 127.0.0.1 的本地 API；窗口已经创建，渲染器加载完成后即可调用 */
  require('./native-v110.cjs')({app,ipcMain,ensureDir,dataFile,getWindow:()=>win});
  /* v1.11：本地 MCP 服务端（Streamable HTTP，127.0.0.1:3939），复用 stdio 版的工具实现 */
  require('./native-v111.cjs')({app,ipcMain,ensureDir,getWindow:()=>win});
  /* v1.12：应用内 AI 助手（API 模型 + 本地 MCP 工具），必须在 MCP 服务之后初始化 */
  /* v1.13：多模型、外部 MCP、技能与附件，沿用同一套通道 */
  require('./agent-v113.cjs')({app,ipcMain,getWindow:()=>win});
});

// 有托盘时窗口全关也不退出（后台常驻）；托盘不可用时才退出
app.on('window-all-closed', () => { if (!tray || quitting) app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWin(); else showWin(); });
app.on('before-quit', () => { quitting = true; });
