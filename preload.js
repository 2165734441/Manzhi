/*
 * 预加载脚本：把桌面端能力以 window.mz 暴露给页面（网页版没有这个对象）
 */
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('mz', {
  desktop: true,
  desktopState: () => ipcRenderer.invoke('mz17:state'),
  setNativeTheme: theme => ipcRenderer.invoke('mz17:theme', theme),
  setMainTop: on => ipcRenderer.invoke('mz17:main-top', on),
  pinContent: (value, preferences) => ipcRenderer.invoke('mz17:content-pin', value, preferences),
  externalPinEnable: options => ipcRenderer.invoke('mz17:external-enable', options),
  externalPinDisable: () => ipcRenderer.invoke('mz17:external-disable'),
  externalPinList: () => ipcRenderer.invoke('mz17:external-list'),
  externalPinToggle: item => ipcRenderer.invoke('mz17:external-toggle', item),
  externalPinForeground: () => ipcRenderer.invoke('mz17:external-foreground'),
  onDesktopState: callback => ipcRenderer.on('mz17:state', (_e, value) => callback(value)),
  onDesktopNotice: callback => ipcRenderer.on('mz17:notice', (_e, value) => callback(value)),
  load: () => ipcRenderer.sendSync('mz:load'),           // { dir, file, data, tray, version }
  save: (json) => ipcRenderer.sendSync('mz:save', json), // 写入 data.json
  pickDir: () => ipcRenderer.sendSync('mz:pick-dir'),    // 选择数据文件夹
  openDir: () => ipcRenderer.send('mz:open-dir'),
  onCmd: (cb) => ipcRenderer.on('mz:cmd', (_e, cmd) => cb(cmd)),

  /* 附件 / 图片 / 图层文件 */
  saveAsset: (name, b64) => ipcRenderer.sendSync('mz:save-asset', { name, b64 }),
  readAsset: (rel) => ipcRenderer.sendSync('mz:read-asset', rel),
  readFile: (abs) => ipcRenderer.sendSync('mz:read-file', abs),
  openPath: (relOrAbs) => ipcRenderer.invoke('mz:open-path', relOrAbs),
  openUrl: (url) => ipcRenderer.invoke('mz:open-url', url),
  saveFile: (opts) => ipcRenderer.sendSync('mz:save-file', opts),
  pickFiles: (opts) => ipcRenderer.sendSync('mz:pick-files', opts),
  pathForFile: (file) => { try { return webUtils.getPathForFile(file) || ''; } catch (e) { return ''; } },

  backupVault: (json) => ipcRenderer.invoke('mz:backup-vault', json),
  inspectBackup: (b64) => ipcRenderer.invoke('mz:inspect-backup', b64),
  restoreVault: (b64) => ipcRenderer.invoke('mz:restore-vault', b64),
  notifyTask: (task) => ipcRenderer.invoke('mz:notify-task', task),
  onNavigate: (callback) => { const fn=(_event,location)=>callback(location);ipcRenderer.on('mz:navigate',fn);return()=>ipcRenderer.removeListener('mz:navigate',fn); },

  /* v1.8：本地 MCP 服务 */
  mcpInfo: () => ipcRenderer.invoke('mz18:mcp-info'),
  onExternalChange: (callback) => ipcRenderer.on('mz18:external-change', (_e, value) => callback(value)),

  /* v1.10：本地 HTTP API */
  apiInfo: () => ipcRenderer.invoke('mz110:info'),

  /* v1.11：本地 MCP 服务端（Streamable HTTP） */
  mcpHttpInfo: () => ipcRenderer.invoke('mz111:mcp-http-info'),

  /* v1.12：应用内 AI 助手（API 模型 + 本地 MCP 工具） */
  agentConfig: () => ipcRenderer.invoke('mz112:config-get'),
  setAgentConfig: (patch) => ipcRenderer.invoke('mz112:config-set', patch),
  agentTest: (patch) => ipcRenderer.invoke('mz112:test', patch),
  agentTools: () => ipcRenderer.invoke('mz112:tools'),
  agentSelftest: () => ipcRenderer.invoke('mz112:selftest'),
  agentSend: (payload) => ipcRenderer.invoke('mz112:send', payload),
  agentAbort: () => ipcRenderer.invoke('mz112:abort'),
  onAgentEvent: (callback) => ipcRenderer.on('mz112:agent-event', (_e, value) => callback(value)),

  /* v1.13：模型档案 / 技能 / 外部 MCP */
  agentModelSave: (payload) => ipcRenderer.invoke('mz113:model-save', payload),
  agentModelUse: (payload) => ipcRenderer.invoke('mz113:model-use', payload),
  agentModelDelete: (payload) => ipcRenderer.invoke('mz113:model-delete', payload),
  agentModelCatalog: (payload) => ipcRenderer.invoke('mz113:model-catalog', payload),
  agentSkills: () => ipcRenderer.invoke('mz113:skills-list'),
  agentSkillSave: (payload) => ipcRenderer.invoke('mz113:skills-save', payload),
  agentSkillDelete: (payload) => ipcRenderer.invoke('mz113:skills-delete', payload),
  agentMcpList: () => ipcRenderer.invoke('mz113:mcp-list'),
  agentMcpSave: (payload) => ipcRenderer.invoke('mz113:mcp-save', payload),
  agentMcpTest: (payload) => ipcRenderer.invoke('mz113:mcp-test', payload),
  agentMcpExport: (payload) => ipcRenderer.invoke('mz113:mcp-export', payload),
  agentMcpCopy: () => ipcRenderer.invoke('mz113:mcp-copy'),

  /* 托盘 / 退出 */
  setTray: (on) => ipcRenderer.send('mz:set-tray', on),
  quit: () => ipcRenderer.send('mz:quit')
});
