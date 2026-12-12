/* v1.11：版本对齐 + 本地 MCP（Streamable HTTP）信息入口。
   这一层只补版本号和只读状态，不改节点、连线、键位与任何已有交互。 */
'use strict';
const MZ111 = {
  version: '1.11.0',
  mcp: null,
  methods: ['mcpInfo', 'mcpStatus']
};

/* 应用版本对齐：页面里读到的版本与 /v1/state 返回的版本都以 1.11.0 为准 */
try { MZ110.version = MZ111.version; } catch (e) { /* 忽略 */ }
try { if (typeof ManzhiAPI !== 'undefined' && ManzhiAPI) ManzhiAPI.version = MZ111.version; } catch (e) { /* 忽略 */ }

/* 读主进程的 MCP HTTP 信息（地址、端口、工具数、可直接粘贴的客户端配置）；网页版返回 null */
MZ111.mcpInfo = async function () {
  try { return (typeof MZ !== 'undefined' && MZ && MZ.mcpHttpInfo) ? await MZ.mcpHttpInfo() : null; }
  catch (e) { return null; }
};

/* 只读摘要，方便控制台或后续脚本判断本地 MCP 是否就绪 */
MZ111.mcpStatus = async function () {
  const info = await MZ111.mcpInfo();
  if (!info || !info.ok) return { ready: false, url: '', port: 0, tools: 0 };
  return { ready: !!info.ready, url: info.url || '', port: info.port || 0, tools: info.toolCount || 0 };
};

try { Object.defineProperty(window, 'MZ111', { value: MZ111, configurable: true }); } catch (e) { window.MZ111 = MZ111; }
