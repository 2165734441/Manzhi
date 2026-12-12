/*
 * v1.12 主进程增量：应用内 AI 助手（API 模型 + 本地 MCP 工具）
 *
 * 设计原则：
 * - 只做“桥”：把本地 MCP 服务端（v1.11 的 Streamable HTTP）的工具转成模型能看懂的
 *   function calling 工具，模型想调用时再由主进程以真实 MCP 客户端身份调回本机端点。
 *   因此工具实现、权限、只读模式、会话与审计仍然只有一套。
 * - 不把 API Key 交给渲染器以外的进程；Key 存在用户目录 agent-config.json。
 * - 模型接口按 OpenAI 兼容格式（/chat/completions + tools），
 *   豆包方舟 / DeepSeek / Moonshot / 通义 / Ollama / LM Studio 都适用。
 * - 不改变画布、节点、键位与任何已有交互。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  apiKey: '',
  temperature: 0.2,
  maxSteps: 8,
  systemExtra: ''
};
const PROTOCOL_VERSION = '2025-06-18';
const TOOL_RESULT_FOR_MODEL = 12000;
const TOOL_RESULT_FOR_UI = 4000;
const MAX_HISTORY = 12;

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const clip = (text, max) => {
  const value = String(text == null ? '' : text);
  return value.length > max ? value.slice(0, max) + '\n…（已截断，原长 ' + value.length + ' 字符）' : value;
};

module.exports = function ({ app, ipcMain, getWindow }) {
  const { net } = require('electron');
  const doFetch = net && typeof net.fetch === 'function' ? net.fetch.bind(net) : fetch;

  const configFile = path.join(app.getPath('userData'), 'agent-config.json');
  const mcpInfoFile = path.join(app.getPath('userData'), 'mcp-http.json');

  let activeRun = null;   // { id, controller }

  /* ---------------- 配置 ---------------- */
  function readConfig() {
    try {
      const raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      return Object.assign({}, DEFAULTS, raw && typeof raw === 'object' ? raw : {});
    } catch (error) {
      return Object.assign({}, DEFAULTS);
    }
  }
  function saveConfig(config) {
    fs.writeFileSync(configFile, JSON.stringify(config, null, 2), 'utf8');
  }
  function maskKey(key) {
    const value = String(key || '');
    if (!value) return '';
    if (value.length <= 8) return value.slice(0, 2) + '…';
    return value.slice(0, 4) + '…' + value.slice(-4);
  }
  function publicConfig() {
    const config = readConfig();
    return {
      ok: true,
      baseUrl: config.baseUrl,
      model: config.model,
      temperature: config.temperature,
      maxSteps: config.maxSteps,
      hasKey: !!config.apiKey,
      apiKeyMasked: maskKey(config.apiKey),
      systemExtra: config.systemExtra || '',
      configFile
    };
  }

  /* ---------------- MCP 客户端（真实走本机 Streamable HTTP） ---------------- */
  async function waitMcpInfo(timeout = 8000) {
    const started = Date.now();
    let lastError = '';
    while (Date.now() - started < timeout) {
      try {
        const info = JSON.parse(fs.readFileSync(mcpInfoFile, 'utf8'));
        if (info && info.url && info.token) return info;
      } catch (error) {
        lastError = String(error && error.message || error);
      }
      await sleep(150);
    }
    throw new Error('本地 MCP 服务还没就绪' + (lastError ? '（' + lastError + '）' : '') + '，请确认漫纸桌面版已经启动完成');
  }

  function createMcpClient(info) {
    let session = '';
    let nextId = 1;
    const url = info.url;
    const baseHeaders = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: 'Bearer ' + info.token,
      'MCP-Protocol-Version': PROTOCOL_VERSION
    };
    async function post(payload, signal) {
      const headers = Object.assign({}, baseHeaders);
      if (session) headers['Mcp-Session-Id'] = session;
      const response = await doFetch(url, { method: 'POST', headers, body: JSON.stringify(payload), signal });
      if (response.status === 202) return { status: 202, body: null };
      const sid = response.headers.get('mcp-session-id');
      if (sid) session = sid;
      const text = await response.text();
      let body = null;
      try { body = text ? JSON.parse(text) : null; } catch (error) { body = { raw: text }; }
      return { status: response.status, body };
    }
    async function initialize(signal) {
      const result = await post({
        jsonrpc: '2.0', id: nextId++, method: 'initialize',
        params: { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'manzhi-agent', version: app.getVersion() } }
      }, signal);
      const body = result.body || {};
      if (result.status !== 200 || !body.result) {
        throw new Error('MCP 握手失败：HTTP ' + result.status + ' ' + JSON.stringify(body.error || body).slice(0, 200));
      }
      await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, signal);
      return body.result;
    }
    async function listTools(signal) {
      const result = await post({ jsonrpc: '2.0', id: nextId++, method: 'tools/list', params: {} }, signal);
      const body = result.body || {};
      if (body.error) throw new Error('MCP tools/list 失败：' + body.error.message);
      return (body.result && body.result.tools) || [];
    }
    async function callTool(name, args, signal, retried) {
      const result = await post({ jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args || {} } }, signal);
      const body = result.body || {};
      if (result.status === 404 && body.error && body.error.code === -32001 && !retried) {
        session = '';
        await initialize(signal);
        return callTool(name, args, signal, true);
      }
      if (body.error) throw new Error('MCP 错误 ' + body.error.code + '：' + body.error.message);
      const payload = body.result || {};
      const text = (payload.content || [])
        .filter(item => item && item.type === 'text')
        .map(item => item.text)
        .join('\n');
      return { isError: !!payload.isError, text: text || JSON.stringify(payload) };
    }
    return { initialize, listTools, callTool };
  }

  /* ---------------- 模型接口 ---------------- */
  function chatEndpoint(baseUrl) {
    const base = String(baseUrl || '').trim().replace(/\/+$/, '');
    if (!base) throw new Error('还没有填 Base URL');
    if (/\/chat\/completions$/i.test(base)) return base;
    return base + '/chat/completions';
  }
  function modelsEndpoint(baseUrl) {
    const base = String(baseUrl || '').trim().replace(/\/+$/, '');
    return base.replace(/\/chat\/completions$/i, '') + '/models';
  }
  function toOpenAITools(tools) {
    return (tools || []).map(tool => {
      let schema = tool.inputSchema && typeof tool.inputSchema === 'object' ? JSON.parse(JSON.stringify(tool.inputSchema)) : { type: 'object', properties: {} };
      delete schema.$schema;
      if (!schema.type) schema.type = 'object';
      if (!schema.properties) schema.properties = {};
      return {
        type: 'function',
        function: {
          name: tool.name,
          description: String(tool.description || tool.name).slice(0, 900),
          parameters: schema
        }
      };
    });
  }
  async function callModel(config, messages, tools, signal) {
    const payload = {
      model: config.model,
      messages,
      temperature: Number(config.temperature) || 0,
      stream: false
    };
    if (tools && tools.length) {
      payload.tools = tools;
      payload.tool_choice = 'auto';
    }
    const headers = { 'Content-Type': 'application/json' };
    if (config.apiKey) headers.Authorization = 'Bearer ' + config.apiKey;
    const response = await doFetch(chatEndpoint(config.baseUrl), {
      method: 'POST', headers, body: JSON.stringify(payload), signal
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error('模型接口 HTTP ' + response.status + '：' + clip(text, 300));
    }
    let data = null;
    try { data = JSON.parse(text); } catch (error) { throw new Error('模型返回的不是 JSON：' + clip(text, 200)); }
    if (data.error) throw new Error('模型返回错误：' + (data.error.message || JSON.stringify(data.error)).slice(0, 300));
    const message = data.choices && data.choices[0] && data.choices[0].message;
    if (!message) throw new Error('模型没有返回 choices[0].message');
    if (Array.isArray(message.content)) {
      message.content = message.content.map(part => (part && part.text) || '').join('\n');
    }
    return message;
  }

  /* ---------------- 系统提示词 ---------------- */
  function buildSystemPrompt(config, tools, context) {
    const lines = [
      '你是「漫纸 Manzhi」桌面应用内置的 AI 助手，直接和用户在同一张无限画布上工作。',
      '你可以通过 MCP 工具读写用户的画布：列表、读取、新建画布、增删改节点、连线、待办、搜索，以及 live_ 开头的实时视图操作。',
      '工作方式：',
      '1. 先读后写。需要 id 时先用 list_canvases / get_canvas / live_state 查清楚，不要凭空编造 id。',
      '2. 一次只做必要的调用。用户说“总结当前画布”时优先用 live_state 看当前画布，再决定是否 get_canvas。',
      '3. 修改后简短说明改了什么（画布名、节点标题、数量），不要贴大段 JSON。',
      '4. 改用户正在看的这张画布时，优先用 live_ 开头的工具（live_add_node / live_pan / live_zoom / live_fit），改动会立刻出现在窗口里；add_node / update_node 这类离线工具用于新建画布或整理不在当前窗口的内容，写完后界面需要重新载入才能看到。',
      '5. 工具返回 isError 时把原因翻译成人话告诉用户，不要假装成功。',
      '6. 不要回答与漫纸无关的长篇内容；用户要的是把事做在画布上。',
      '7. 用户用中文时就用中文回答。',
      '当前可用工具共 ' + tools.length + ' 个。'
    ];
    if (context && typeof context === 'object') {
      const bits = [];
      if (context.canvasName) bits.push('当前画布：' + context.canvasName + (context.canvasId ? '（id ' + context.canvasId + '）' : ''));
      if (context.nodeCount != null) bits.push('节点数：' + context.nodeCount);
      if (context.selectedTitle) bits.push('当前选中：' + context.selectedTitle);
      if (context.version) bits.push('应用版本：' + context.version);
      if (bits.length) lines.push('界面状态：' + bits.join('；') + '。');
    }
    if (config.systemExtra && String(config.systemExtra).trim()) {
      lines.push('用户补充要求：' + String(config.systemExtra).trim());
    }
    return lines.join('\n');
  }

  /* ---------------- 运行一次对话 ---------------- */
  async function runAgent(payload) {
    const text = String((payload && payload.text) || '').trim();

    const runId = Date.now() + '-' + Math.floor(Math.random() * 1e4);
    const controller = new AbortController();
    activeRun = { id: runId, controller };
    const emit = (event) => {
      const win = getWindow && getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('mz112:agent-event', Object.assign({ runId }, event));
    };
    const timeout = (ms) => AbortSignal.any([controller.signal, AbortSignal.timeout(ms)]);

    try {
      if (!text) throw new Error('消息不能为空');
      const config = readConfig();
      if (!config.apiKey) throw new Error('还没有配置模型 API Key：点 AI 面板右上角的齿轮，填 Base URL、模型名和 Key。');
      emit({ type: 'status', text: '连接本地 MCP…' });
      const info = await waitMcpInfo(8000);
      const mcp = createMcpClient(info);
      await mcp.initialize(timeout(10000));
      const tools = await mcp.listTools(timeout(10000));
      const openaiTools = toOpenAITools(tools);
      emit({ type: 'tools', count: tools.length, names: tools.map(tool => tool.name) });

      const history = Array.isArray(payload.history) ? payload.history : [];
      const cleanHistory = history
        .filter(item => item && (item.role === 'user' || item.role === 'assistant') && item.content)
        .slice(-MAX_HISTORY)
        .map(item => ({ role: item.role, content: String(item.content) }));
      const messages = [{ role: 'system', content: buildSystemPrompt(config, tools, payload.context) }]
        .concat(cleanHistory)
        .concat([{ role: 'user', content: text }]);

      const calls = [];
      let finalText = '';
      const maxSteps = Math.max(1, Math.min(20, Number(config.maxSteps) || 8));
      for (let step = 1; step <= maxSteps; step++) {
        if (controller.signal.aborted) throw new Error('已停止');
        emit({ type: 'status', text: '模型思考中…（第 ' + step + ' 步）' });
        const message = await callModel(config, messages, openaiTools, timeout(120000));
        const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];
        if (!toolCalls.length) {
          finalText = String(message.content || '').trim();
          messages.push({ role: 'assistant', content: finalText });
          break;
        }
        messages.push({ role: 'assistant', content: message.content || '', tool_calls: toolCalls });
        for (const call of toolCalls) {
          if (controller.signal.aborted) throw new Error('已停止');
          const name = (call.function && call.function.name) || '';
          let args = {};
          try { args = JSON.parse((call.function && call.function.arguments) || '{}') || {}; }
          catch (error) { args = {}; }
          emit({ type: 'tool_start', name, args, callId: call.id });
          const started = Date.now();
          let result;
          try {
            result = await mcp.callTool(name, args, timeout(30000));
          } catch (error) {
            result = { isError: true, text: '工具执行失败：' + String(error && error.message || error) };
          }
          const ms = Date.now() - started;
          calls.push({ name, ok: !result.isError, ms, args });
          emit({ type: 'tool_end', name, callId: call.id, ok: !result.isError, ms, result: clip(result.text, TOOL_RESULT_FOR_UI) });
          messages.push({ role: 'tool', tool_call_id: call.id, content: clip(result.text, TOOL_RESULT_FOR_MODEL) });
        }
      }
      if (!finalText) {
        finalText = '工具调用已完成，但模型没有给出文字总结（可能已达到步数上限 ' + maxSteps + '）。可以说「继续」让我接着做。';
      }
      emit({ type: 'assistant', text: finalText });
      emit({ type: 'done', toolCalls: calls.length });
      return { ok: true, runId, finalText, toolCalls: calls };
    } catch (error) {
      const message = String(error && error.message || error);
      emit({ type: 'error', message });
      return { ok: false, runId, error: message };
    } finally {
      if (activeRun && activeRun.id === runId) activeRun = null;
    }
  }

  /* ---------------- IPC ---------------- */
  ipcMain.handle('mz112:config-get', async () => publicConfig());
  ipcMain.handle('mz112:config-set', async (_event, patch) => {
    const current = readConfig();
    const next = Object.assign({}, current);
    if (patch && typeof patch === 'object') {
      if (typeof patch.baseUrl === 'string' && patch.baseUrl.trim()) next.baseUrl = patch.baseUrl.trim();
      if (typeof patch.model === 'string' && patch.model.trim()) next.model = patch.model.trim();
      if (patch.temperature != null && Number.isFinite(Number(patch.temperature))) {
        next.temperature = Math.max(0, Math.min(2, Number(patch.temperature)));
      }
      if (patch.maxSteps != null && Number.isFinite(Number(patch.maxSteps))) {
        next.maxSteps = Math.max(1, Math.min(20, Math.round(Number(patch.maxSteps))));
      }
      if (typeof patch.systemExtra === 'string') next.systemExtra = patch.systemExtra.slice(0, 2000);
      if (patch.clearKey) next.apiKey = '';
      else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) next.apiKey = patch.apiKey.trim();
    }
    if (!/^https?:\/\//i.test(String(next.baseUrl || ''))) {
      return { ok: false, error: 'Base URL 必须以 http:// 或 https:// 开头' };
    }
    saveConfig(next);
    return publicConfig();
  });
  ipcMain.handle('mz112:test', async (_event, patch) => {
    const config = Object.assign({}, readConfig());
    if (patch && typeof patch === 'object') {
      ['baseUrl', 'model'].forEach(key => { if (typeof patch[key] === 'string' && patch[key].trim()) config[key] = patch[key].trim(); });
      if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) config.apiKey = patch.apiKey.trim();
    }
    if (!config.apiKey) return { ok: false, error: '还没填 API Key' };
    const started = Date.now();
    try {
      const response = await doFetch(modelsEndpoint(config.baseUrl), {
        headers: { Authorization: 'Bearer ' + config.apiKey },
        signal: AbortSignal.timeout(8000)
      });
      if (response.ok) return { ok: true, ms: Date.now() - started, note: '模型列表接口可访问' };
    } catch (error) { /* 有些服务不提供 /models，继续用一次最小对话验证 */ }
    try {
      const message = await callModel(config, [{ role: 'user', content: '只回复 OK 两个字母' }], [], AbortSignal.timeout(25000));
      return { ok: true, ms: Date.now() - started, note: '对话可用：' + String(message.content || '').slice(0, 40) };
    } catch (error) {
      return { ok: false, error: String(error && error.message || error) };
    }
  });
  ipcMain.handle('mz112:tools', async () => {
    try {
      const info = await waitMcpInfo(4000);
      const mcp = createMcpClient(info);
      await mcp.initialize(AbortSignal.timeout(8000));
      const tools = await mcp.listTools(AbortSignal.timeout(8000));
      return { ok: true, count: tools.length, tools: tools.map(tool => ({ name: tool.name, description: tool.description || '' })) };
    } catch (error) {
      return { ok: false, count: 0, tools: [], error: String(error && error.message || error) };
    }
  });
  ipcMain.handle('mz112:selftest', async () => {
    const plan = [
      ['ping', {}],
      ['manzhi_get_status', {}],
      ['list_canvases', {}],
      ['search', { query: '漫纸' }],
      ['list_tasks', {}],
      ['live_state', {}]
    ];
    try {
      const info = await waitMcpInfo(4000);
      const mcp = createMcpClient(info);
      await mcp.initialize(AbortSignal.timeout(8000));
      const results = [];
      for (const [name, args] of plan) {
        const started = Date.now();
        try {
          const out = await mcp.callTool(name, args, AbortSignal.timeout(15000));
          results.push({ name, ok: !out.isError, ms: Date.now() - started, text: clip(out.text, 200) });
        } catch (error) {
          results.push({ name, ok: false, ms: Date.now() - started, text: String(error && error.message || error) });
        }
      }
      return { ok: results.every(item => item.ok), results };
    } catch (error) {
      return { ok: false, results: [], error: String(error && error.message || error) };
    }
  });
  ipcMain.handle('mz112:send', async (_event, payload) => runAgent(payload || {}));
  ipcMain.handle('mz112:abort', async () => {
    if (activeRun) { try { activeRun.controller.abort(); } catch (error) { /* 忽略 */ } }
    return { ok: true };
  });

  return { publicConfig, runAgent };
};
