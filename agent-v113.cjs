/*
 * v1.13 主进程：应用内 AI 助手升级
 *
 * 在 v1.12（API 模型 + 本地 MCP）基础上增加：
 * - 多模型档案：保存多个 Base URL / 模型 / Key，随时切换（输入区发送按钮左侧）
 * - 外部 MCP 服务器：可接入任意 Streamable HTTP MCP，工具与本地 21 个工具合并给模型
 * - 技能：模型可用 agent_skill_create 自己写技能，用 agent_skill_run 读取步骤后执行
 * - 附件：图片按 OpenAI vision 内容发送；文本 / PDF 抽取后的文字并入用户消息
 *
 * 仍然是“桥”：模型请求在主进程发出，MCP 调用走真实 Streamable HTTP 客户端，
 * 不把 Key 写到渲染器可持久化的位置，也不改画布与既有交互。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  apiKey: '',
  temperature: 0.2,
  maxSteps: 10,
  systemExtra: '',
  models: [],
  activeModelId: '',
  mcpServers: []
};
const PROTOCOL_VERSION = '2025-06-18';
const TOOL_RESULT_FOR_MODEL = 12000;
const TOOL_RESULT_FOR_UI = 4000;
const MAX_HISTORY = 12;
const MAX_ATTACHMENTS = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_TEXT_CHARS = 60000;
const MAX_TOTAL_TEXT = 120000;
const MAX_SKILLS = 60;

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const clip = (text, max) => {
  const value = String(text == null ? '' : text);
  return value.length > max ? value.slice(0, max) + '\n…（已截断，原长 ' + value.length + ' 字符）' : value;
};
const isHttp = (value) => /^https?:\/\//i.test(String(value || '').trim());
const newId = (prefix) => prefix + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
const mask = (value) => {
  const text = String(value || '');
  if (!text) return '';
  if (text.length <= 8) return text.slice(0, 2) + '…';
  return text.slice(0, 4) + '…' + text.slice(-4);
};

module.exports = function ({ app, ipcMain, getWindow }) {
  const { net, dialog, clipboard, BrowserWindow } = require('electron');
  const doFetch = net && typeof net.fetch === 'function' ? net.fetch.bind(net) : fetch;

  const configFile = path.join(app.getPath('userData'), 'agent-config.json');
  const mcpInfoFile = path.join(app.getPath('userData'), 'mcp-http.json');
  const skillsFile = path.join(app.getPath('userData'), 'agent-skills.json');

  let activeRun = null; // { id, controller }

  function emitAgent(event, payload) {
    const win = getWindow && getWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('mz112:agent-event', Object.assign({ runId: event }, payload || {}));
    }
  }

  /* ---------------- 配置与模型档案 ---------------- */
  function normalizeModel(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const baseUrl = String(raw.baseUrl || '').trim();
    const model = String(raw.model || '').trim();
    if (!baseUrl && !model) return null;
    return {
      id: String(raw.id || newId('m-')),
      label: String(raw.label || model || '模型').trim().slice(0, 48),
      baseUrl,
      model,
      apiKey: String(raw.apiKey || ''),
      temperature: Math.max(0, Math.min(2, Number(raw.temperature != null ? raw.temperature : DEFAULTS.temperature) || 0))
    };
  }
  function normalizeServer(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const url = String(raw.url || '').trim();
    if (!isHttp(url)) return null;
    return {
      id: String(raw.id || newId('s-')),
      label: String(raw.label || 'MCP 服务器').trim().slice(0, 48),
      url,
      token: String(raw.token || ''),
      enabled: raw.enabled !== false
    };
  }
  function readConfig() {
    let raw = {};
    try { raw = JSON.parse(fs.readFileSync(configFile, 'utf8')) || {}; } catch (error) { raw = {}; }
    const config = Object.assign({}, DEFAULTS, raw);
    config.models = Array.isArray(raw.models) ? raw.models.map(normalizeModel).filter(Boolean) : [];
    config.mcpServers = Array.isArray(raw.mcpServers) ? raw.mcpServers.map(normalizeServer).filter(Boolean) : [];
    config.temperature = Math.max(0, Math.min(2, Number(config.temperature) || 0));
    config.maxSteps = Math.max(1, Math.min(30, Math.round(Number(config.maxSteps) || DEFAULTS.maxSteps)));
    // 兼容 v1.12 的单一模型配置：有 Key 时自动生成一份档案
    if (!config.models.length && config.baseUrl && config.model && config.apiKey) {
      const profile = normalizeModel({
        label: config.model,
        baseUrl: config.baseUrl,
        model: config.model,
        apiKey: config.apiKey,
        temperature: config.temperature
      });
      config.models.push(profile);
      config.activeModelId = profile.id;
    }
    if (config.activeModelId && !config.models.some(item => item.id === config.activeModelId)) {
      config.activeModelId = '';
    }
    return config;
  }
  function saveConfig(config) {
    const clean = Object.assign({}, config);
    clean.models = (clean.models || []).map(normalizeModel).filter(Boolean);
    clean.mcpServers = (clean.mcpServers || []).map(normalizeServer).filter(Boolean);
    fs.mkdirSync(path.dirname(configFile), { recursive: true });
    fs.writeFileSync(configFile, JSON.stringify(clean, null, 2), 'utf8');
  }
  function activeProfile(config) {
    return (config.models || []).find(item => item.id === config.activeModelId) || null;
  }
  function syncProfileToTop(config, profile) {
    if (!profile) return;
    config.activeModelId = profile.id;
    config.baseUrl = profile.baseUrl || config.baseUrl;
    config.model = profile.model || config.model;
    config.apiKey = profile.apiKey || '';
    if (profile.temperature != null) config.temperature = profile.temperature;
  }
  function syncTopToProfile(config) {
    let profile = activeProfile(config);
    if (!profile && config.model) {
      profile = normalizeModel({
        label: config.model, baseUrl: config.baseUrl, model: config.model,
        apiKey: config.apiKey, temperature: config.temperature
      });
      config.models.push(profile);
      config.activeModelId = profile.id;
      return profile;
    }
    if (profile) {
      if (isHttp(config.baseUrl)) profile.baseUrl = String(config.baseUrl).trim();
      if (config.model) profile.model = String(config.model).trim();
      profile.apiKey = String(config.apiKey || '');
      profile.temperature = config.temperature;
      if (!profile.label || profile.label === profile.model) profile.label = profile.model || profile.label;
    }
    return profile;
  }
  function publicModel(profile) {
    return {
      id: profile.id,
      label: profile.label,
      baseUrl: profile.baseUrl,
      model: profile.model,
      hasKey: !!profile.apiKey,
      apiKeyMasked: mask(profile.apiKey),
      temperature: profile.temperature
    };
  }
  function publicServer(server) {
    return {
      id: server.id,
      label: server.label,
      url: server.url,
      enabled: server.enabled,
      hasToken: !!server.token,
      tokenMasked: mask(server.token)
    };
  }
  function publicConfig() {
    const config = readConfig();
    const active = activeProfile(config);
    return {
      ok: true,
      baseUrl: config.baseUrl,
      model: config.model,
      temperature: config.temperature,
      maxSteps: config.maxSteps,
      hasKey: !!config.apiKey,
      apiKeyMasked: mask(config.apiKey),
      systemExtra: config.systemExtra || '',
      models: (config.models || []).map(publicModel),
      activeModelId: active ? active.id : (config.activeModelId || ''),
      mcpServers: (config.mcpServers || []).map(publicServer),
      configFile,
      skillsFile
    };
  }

  /* ---------------- MCP 客户端（Streamable HTTP） ---------------- */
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
      const type = String(response.headers.get('content-type') || '');
      const text = await response.text();
      if (type.includes('text/event-stream')) {
        const messages = [];
        for (const block of text.split(/\r?\n\r?\n/)) {
          const data = block.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
          if (!data || data === '[DONE]') continue;
          try { messages.push(JSON.parse(data)); } catch (error) { /* 忽略非 JSON */ }
        }
        const matched = messages.find(message => message && message.id === payload.id);
        return { status: response.status, body: matched || messages[messages.length - 1] || { raw: text } };
      }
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
      const tools = [];
      let cursor = '';
      for (let page = 0; page < 8; page++) {
        const params = cursor ? { cursor } : {};
        const result = await post({ jsonrpc: '2.0', id: nextId++, method: 'tools/list', params }, signal);
        const body = result.body || {};
        if (body.error) throw new Error('MCP tools/list 失败：' + body.error.message);
        const payload = body.result || {};
        if (Array.isArray(payload.tools)) tools.push(...payload.tools);
        cursor = payload.nextCursor || '';
        if (!cursor) break;
      }
      return tools;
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
      let text = (payload.content || [])
        .filter(item => item && item.type === 'text')
        .map(item => item.text)
        .join('\n');
      if (!text && payload.structuredContent) text = JSON.stringify(payload.structuredContent);
      return { isError: !!payload.isError, text: text || JSON.stringify(payload) };
    }
    return { initialize, listTools, callTool };
  }

  /* ---------------- 技能存储 ---------------- */
  function normalizeSkill(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim().slice(0, 40);
    if (!name) return null;
    return {
      id: String(raw.id || newId('k-')),
      name,
      description: String(raw.description || '').trim().slice(0, 500),
      instructions: String(raw.instructions || '').trim().slice(0, 8000),
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      uses: Math.max(0, Number(raw.uses) || 0)
    };
  }
  function readSkills() {
    try {
      const raw = JSON.parse(fs.readFileSync(skillsFile, 'utf8'));
      const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.skills) ? raw.skills : []);
      return list.map(normalizeSkill).filter(Boolean).slice(0, MAX_SKILLS);
    } catch (error) { return []; }
  }
  function writeSkills(list) {
    fs.mkdirSync(path.dirname(skillsFile), { recursive: true });
    const payload = { version: 1, skills: (list || []).map(normalizeSkill).filter(Boolean).slice(0, MAX_SKILLS) };
    const temp = skillsFile + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(temp, skillsFile);
  }
  function findSkill(list, key) {
    const value = String(key || '').trim().toLowerCase();
    if (!value) return null;
    return list.find(item => item.name.toLowerCase() === value || item.id === key) || null;
  }
  function saveSkill(payload) {
    const list = readSkills();
    const name = String(payload && payload.name || '').trim().slice(0, 40);
    if (!name) return { ok: false, error: '技能名不能为空' };
    const instructions = String(payload && payload.instructions || '').trim();
    if (!instructions) return { ok: false, error: '技能步骤不能为空' };
    const id = String(payload && payload.id || '');
    let skill = id ? list.find(item => item.id === id) : null;
    if (!skill && !id) skill = list.find(item => item.name.toLowerCase() === name.toLowerCase());
    if (skill) {
      skill.name = name;
      skill.description = String(payload && payload.description || skill.description || '').trim().slice(0, 500);
      skill.instructions = instructions.slice(0, 8000);
      skill.updatedAt = Date.now();
    } else {
      skill = normalizeSkill({
        name,
        description: String(payload && payload.description || '').trim(),
        instructions: instructions.slice(0, 8000),
        createdAt: Date.now(),
        updatedAt: Date.now(),
        uses: 0
      });
      list.unshift(skill);
    }
    writeSkills(list.slice(0, MAX_SKILLS));
    return { ok: true, skill, skills: readSkills() };
  }

  /* ---------------- 附件 ---------------- */
  function normalizeAttachments(raw) {
    const list = Array.isArray(raw) ? raw.slice(0, MAX_ATTACHMENTS) : [];
    const out = [];
    let totalText = 0;
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const name = String(item.name || '附件').slice(0, 120);
      if (item.kind === 'image') {
        const dataUrl = String(item.dataUrl || '');
        if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(dataUrl)) continue;
        if (dataUrl.length > MAX_IMAGE_BYTES * 1.4) continue;
        out.push({ kind: 'image', name, mime: String(item.mime || 'image/png'), dataUrl });
      } else if (item.kind === 'text') {
        let text = String(item.text || '');
        if (!text) continue;
        const room = Math.max(0, MAX_TOTAL_TEXT - totalText);
        if (!room) continue;
        text = clip(text, Math.min(MAX_TEXT_CHARS, room));
        totalText += text.length;
        out.push({ kind: 'text', name, text, note: String(item.note || '') });
      }
    }
    return out;
  }
  function buildUserContent(text, attachments) {
    const blocks = [String(text || '')];
    const images = [];
    for (const item of attachments) {
      if (item.kind === 'text') {
        blocks.push('【附件：' + item.name + (item.note ? ' · ' + item.note : '') + '】\n' + item.text);
      } else if (item.kind === 'image') {
        images.push(item);
      }
    }
    if (images.length) {
      blocks.push('（本轮另附 ' + images.length + ' 张图片，见本条消息的图片内容；图片文件名：' + images.map(item => item.name).join('、') + '。）');
    }
    const joined = blocks.filter(Boolean).join('\n\n');
    if (!images.length) return joined;
    return [{ type: 'text', text: joined }].concat(images.map(item => ({
      type: 'image_url',
      image_url: { url: item.dataUrl }
    })));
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
          name: tool.exposedName || tool.name,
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
    if (!response.ok) throw new Error('模型接口 HTTP ' + response.status + '：' + clip(text, 300));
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
  async function fetchModelCatalog(config) {
    const headers = {};
    if (config.apiKey) headers.Authorization = 'Bearer ' + config.apiKey;
    const response = await doFetch(modelsEndpoint(config.baseUrl), { headers, signal: AbortSignal.timeout(12000) });
    const text = await response.text();
    if (!response.ok) throw new Error('HTTP ' + response.status + '：' + clip(text, 200));
    let data = null;
    try { data = JSON.parse(text); } catch (error) { throw new Error('返回的不是 JSON'); }
    const rows = Array.isArray(data && data.data) ? data.data : (Array.isArray(data && data.models) ? data.models : []);
    return rows.map(item => (typeof item === 'string' ? item : (item && (item.id || item.name)))).filter(Boolean).slice(0, 300);
  }

  /* ---------------- 技能工具 ---------------- */
  const APP_TOOLS = [
    {
      name: 'agent_skill_list',
      description: '列出用户在本机保存的「漫纸 AI 技能」。技能是可复用的操作步骤，用于让助手按固定流程工作。',
      inputSchema: { type: 'object', properties: {} }
    },
    {
      name: 'agent_skill_create',
      description: '创建或更新一个「漫纸 AI 技能」。当用户说“把这件事做成技能 / 保存成技能 / 以后都这样做”时调用。instructions 写清楚可复用的步骤、判断条件和输出要求，供以后 agent_skill_run 读取。',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '技能名，2-40 字，例如“每周待办整理”' },
          description: { type: 'string', description: '一句话说明这个技能什么时候用' },
          instructions: { type: 'string', description: '技能步骤：分点写清楚要调用哪些工具、怎么判断、最后输出什么' }
        },
        required: ['name', 'instructions']
      }
    },
    {
      name: 'agent_skill_run',
      description: '读取一个已保存技能的完整步骤。用户说“运行技能 X / 按 X 技能做”时，先调用它拿到步骤，再严格按步骤执行。',
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '技能名或技能 id' },
          input: { type: 'string', description: '本次要处理的额外输入，可空' }
        },
        required: ['name']
      }
    }
  ];
  function skillSummaryLines(limit = 20) {
    const list = readSkills().slice(0, limit);
    if (!list.length) return [];
    return ['已保存技能（用 agent_skill_run 读取完整步骤）：'].concat(
      list.map(item => '- ' + item.name + (item.description ? '：' + item.description : ''))
    );
  }
  async function runAppTool(name, args, context) {
    if (name === 'agent_skill_list') {
      const list = readSkills().map(item => ({ id: item.id, name: item.name, description: item.description, uses: item.uses, updatedAt: item.updatedAt }));
      return { isError: false, text: JSON.stringify({ ok: true, count: list.length, skills: list }, null, 2) };
    }
    if (name === 'agent_skill_create') {
      const result = saveSkill(args || {});
      if (!result.ok) return { isError: true, text: result.error };
      if (context && context.emit) context.emit({ type: 'skill_saved', skill: result.skill });
      return { isError: false, text: '技能已保存：' + result.skill.name + '（id ' + result.skill.id + '）。以后用 agent_skill_run 调用。' };
    }
    if (name === 'agent_skill_run') {
      const list = readSkills();
      const skill = findSkill(list, args && (args.name || args.id));
      if (!skill) {
        return { isError: true, text: '没有找到技能「' + String(args && args.name || '') + '」。可用技能：' + (list.map(item => item.name).join('、') || '（暂无）') };
      }
      skill.uses = (skill.uses || 0) + 1;
      skill.updatedAt = Date.now();
      writeSkills(list);
      const input = String(args && args.input || '').trim();
      return {
        isError: false,
        text: '技能：' + skill.name + (skill.description ? '\n用途：' + skill.description : '') + '\n步骤：\n' + skill.instructions
          + (input ? '\n\n本次输入：' + input : '') + '\n\n请按这些步骤执行；需要读写画布时调用相应 MCP 工具，完成后说明结果。'
      };
    }
    return { isError: true, text: '未知的应用工具：' + name };
  }

  /* ---------------- 系统提示词 ---------------- */
  function buildSystemPrompt(config, tools, context, skills, attachments) {
    const lines = [
      '你是「漫纸 Manzhi」桌面应用内置的 AI 助手，直接和用户在同一张无限画布上工作。',
      '你可以通过 MCP 工具读写用户的画布：列表、读取、新建画布、增删改节点、连线、待办、搜索，以及 live_ 开头的实时视图操作。',
      '工作方式：',
      '1. 先读后写。需要 id 时先用 list_canvases / get_canvas / live_state 查清楚，不要凭空编造 id。',
      '2. 一次只做必要的调用。用户说“总结当前画布”时优先用 live_state 看当前画布，再决定是否 get_canvas。',
      '3. 修改后简短说明改了什么（画布名、节点标题、数量），不要贴大段 JSON。',
      '4. 改用户正在看的这张画布时，优先用 live_ 开头的工具（live_add_node / live_pan / live_zoom / live_fit），改动会立刻出现在窗口里。',
      '5. 工具返回 isError 时把原因翻译成人话告诉用户，不要假装成功。',
      '6. 不要回答与漫纸无关的长篇内容；用户要的是把事做在画布上。',
      '7. 用户用中文时就用中文回答。',
      '8. 你还有三个“技能”工具：agent_skill_list / agent_skill_create / agent_skill_run。用户让你把一套流程保存成技能时调用 create；用户让你按某个技能做事时先 run 读取步骤，再严格照做。',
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
    if (skills && skills.length) lines.push(skillSummaryLines().join('\n'));
    if (attachments && attachments.length) {
      lines.push('本轮用户附带了 ' + attachments.length + ' 个文件：' + attachments.map(item => item.name).join('、') + '。文本附件已并入用户消息；图片在消息的 image_url 部分。');
    }
    if (config.systemExtra && String(config.systemExtra).trim()) {
      lines.push('用户补充要求：' + String(config.systemExtra).trim());
    }
    return lines.join('\n');
  }

  /* ---------------- 连接本地与外部 MCP ---------------- */
  function sanitizeToolName(name) {
    return String(name || 'tool').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  }
  async function buildToolset(config, signal, emit) {
    const info = await waitMcpInfo(8000);
    const local = createMcpClient(info);
    await local.initialize(signal);
    const localTools = await local.listTools(signal);
    const routes = new Map();
    const tools = [];
    for (const tool of localTools) {
      tools.push(tool);
      routes.set(tool.name, { kind: 'mcp', client: local, name: tool.name, label: '本机漫纸' });
    }
    const servers = [];
    const external = (config.mcpServers || []).filter(item => item.enabled !== false);
    for (let index = 0; index < external.length; index++) {
      const server = external[index];
      const status = { id: server.id, label: server.label, ok: false, count: 0, error: '' };
      try {
        const client = createMcpClient({ url: server.url, token: server.token });
        await client.initialize(signal);
        const remoteTools = await client.listTools(signal);
        const prefix = 'srv' + (index + 1) + '_';
        for (const tool of remoteTools) {
          const exposedName = prefix + sanitizeToolName(tool.name).slice(0, 62 - prefix.length);
          tools.push(Object.assign({}, tool, {
            name: exposedName,
            exposedName,
            description: '[' + server.label + '] ' + String(tool.description || tool.name)
          }));
          routes.set(exposedName, { kind: 'mcp', client, name: tool.name, label: server.label });
        }
        status.ok = true;
        status.count = remoteTools.length;
      } catch (error) {
        status.error = String(error && error.message || error);
      }
      servers.push(status);
    }
    for (const tool of APP_TOOLS) {
      tools.push(tool);
      routes.set(tool.name, { kind: 'app', name: tool.name, label: '应用技能' });
    }
    if (emit) emit({ type: 'mcp', servers });
    return { localTools, tools, routes, servers };
  }

  /* ---------------- 运行一次对话 ---------------- */
  async function runAgent(payload) {
    const text = String((payload && payload.text) || '').trim();
    const attachments = normalizeAttachments(payload && payload.attachments);

    const runId = Date.now() + '-' + Math.floor(Math.random() * 1e4);
    const controller = new AbortController();
    activeRun = { id: runId, controller };
    const emit = (event) => {
      const win = getWindow && getWindow();
      if (win && !win.isDestroyed()) win.webContents.send('mz112:agent-event', Object.assign({ runId }, event));
    };
    const timeout = (ms) => AbortSignal.any([controller.signal, AbortSignal.timeout(ms)]);

    try {
      if (!text && !attachments.length) throw new Error('消息不能为空');
      const config = readConfig();
      if (!config.apiKey) throw new Error('还没有配置模型 API Key：点输入区发送按钮左侧的模型按钮 → 管理模型，填 Base URL、模型名和 Key。');
      emit({ type: 'status', text: '连接 MCP…' });
      const toolset = await buildToolset(config, timeout(15000), emit);
      const openaiTools = toOpenAITools(toolset.tools);
      emit({ type: 'tools', count: toolset.tools.length, mcp: toolset.tools.length - APP_TOOLS.length, app: APP_TOOLS.length, servers: toolset.servers });

      const history = Array.isArray(payload.history) ? payload.history : [];
      const cleanHistory = history
        .filter(item => item && (item.role === 'user' || item.role === 'assistant') && item.content)
        .slice(-MAX_HISTORY)
        .map(item => ({ role: item.role, content: String(item.content) }));
      const skills = readSkills();
      const messages = [{ role: 'system', content: buildSystemPrompt(config, toolset.tools, payload.context, skills, attachments) }]
        .concat(cleanHistory)
        .concat([{ role: 'user', content: buildUserContent(text, attachments) }]);

      const calls = [];
      let finalText = '';
      const maxSteps = Math.max(1, Math.min(30, Number(config.maxSteps) || 10));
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
          const route = toolset.routes.get(name);
          emit({ type: 'tool_start', name, args, callId: call.id, server: route && route.label || '' });
          const started = Date.now();
          let result;
          try {
            if (!route) throw new Error('没有这个工具：' + name);
            if (route.kind === 'app') {
              result = await runAppTool(route.name, args, { emit });
            } else {
              result = await route.client.callTool(route.name, args, timeout(30000));
            }
          } catch (error) {
            result = { isError: true, text: '工具执行失败：' + String(error && error.message || error) };
          }
          const ms = Date.now() - started;
          calls.push({ name, ok: !result.isError, ms, args, server: route && route.label || '' });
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

  /* ---------------- IPC：配置与模型 ---------------- */
  ipcMain.handle('mz112:config-get', async () => publicConfig());
  ipcMain.handle('mz112:config-set', async (_event, patch) => {
    const config = readConfig();
    if (patch && typeof patch === 'object') {
      if (typeof patch.baseUrl === 'string' && patch.baseUrl.trim()) config.baseUrl = patch.baseUrl.trim();
      if (typeof patch.model === 'string' && patch.model.trim()) config.model = patch.model.trim();
      if (patch.temperature != null && Number.isFinite(Number(patch.temperature))) {
        config.temperature = Math.max(0, Math.min(2, Number(patch.temperature)));
      }
      if (patch.maxSteps != null && Number.isFinite(Number(patch.maxSteps))) {
        config.maxSteps = Math.max(1, Math.min(30, Math.round(Number(patch.maxSteps))));
      }
      if (typeof patch.systemExtra === 'string') config.systemExtra = patch.systemExtra.slice(0, 2000);
      if (patch.clearKey) config.apiKey = '';
      else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) config.apiKey = patch.apiKey.trim();
    }
    if (!isHttp(config.baseUrl)) return { ok: false, error: 'Base URL 必须以 http:// 或 https:// 开头' };
    syncTopToProfile(config);
    saveConfig(config);
    return publicConfig();
  });

  ipcMain.handle('mz113:model-save', async (_event, payload) => {
    const body = payload && typeof payload === 'object' ? payload : {};
    const baseUrl = String(body.baseUrl || '').trim();
    const model = String(body.model || '').trim();
    if (!isHttp(baseUrl)) return { ok: false, error: 'Base URL 必须以 http:// 或 https:// 开头' };
    if (!model) return { ok: false, error: '模型名不能为空' };
    const config = readConfig();
    const id = String(body.id || '');
    let profile = id ? config.models.find(item => item.id === id) : null;
    if (!profile) {
      profile = normalizeModel({ label: body.label || model, baseUrl, model });
      config.models.push(profile);
    }
    profile.label = String(body.label || profile.label || model).trim().slice(0, 48) || model;
    profile.baseUrl = baseUrl;
    profile.model = model;
    profile.temperature = Math.max(0, Math.min(2, Number(body.temperature != null ? body.temperature : profile.temperature) || 0));
    if (body.clearKey) profile.apiKey = '';
    else if (typeof body.apiKey === 'string' && body.apiKey.trim()) profile.apiKey = body.apiKey.trim();
    if (!id || config.activeModelId === id || !config.activeModelId) {
      syncProfileToTop(config, profile);
    }
    saveConfig(config);
    return publicConfig();
  });
  ipcMain.handle('mz113:model-use', async (_event, payload) => {
    const id = String(payload && payload.id || '');
    const config = readConfig();
    const profile = config.models.find(item => item.id === id);
    if (!profile) return { ok: false, error: '没有这个模型档案' };
    syncProfileToTop(config, profile);
    saveConfig(config);
    return publicConfig();
  });
  ipcMain.handle('mz113:model-delete', async (_event, payload) => {
    const id = String(payload && payload.id || '');
    const config = readConfig();
    const before = config.models.length;
    config.models = config.models.filter(item => item.id !== id);
    if (config.models.length === before) return { ok: false, error: '没有这个模型档案' };
    if (config.activeModelId === id) {
      config.activeModelId = '';
      if (config.models[0]) syncProfileToTop(config, config.models[0]);
    }
    saveConfig(config);
    return publicConfig();
  });
  ipcMain.handle('mz113:model-catalog', async (_event, payload) => {
    const config = readConfig();
    const id = String(payload && payload.id || '');
    let profile = id ? config.models.find(item => item.id === id) : activeProfile(config);
    if (!profile) profile = { baseUrl: config.baseUrl, model: config.model, apiKey: config.apiKey };
    const patch = payload && typeof payload === 'object' ? payload : {};
    const target = {
      baseUrl: String(patch.baseUrl || profile.baseUrl || '').trim(),
      apiKey: String(patch.apiKey || profile.apiKey || ''),
      model: String(patch.model || profile.model || '')
    };
    try {
      const models = await fetchModelCatalog(target);
      return { ok: true, models };
    } catch (error) {
      return { ok: false, error: String(error && error.message || error), models: [] };
    }
  });

  ipcMain.handle('mz112:test', async (_event, patch) => {
    const config = readConfig();
    let target = Object.assign({}, config);
    if (patch && typeof patch === 'object') {
      if (patch.id) {
        const profile = config.models.find(item => item.id === patch.id);
        if (profile) target = Object.assign({}, target, profile);
      }
      ['baseUrl', 'model'].forEach(key => { if (typeof patch[key] === 'string' && patch[key].trim()) target[key] = patch[key].trim(); });
      if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) target.apiKey = patch.apiKey.trim();
    }
    if (!target.apiKey) return { ok: false, error: '还没填 API Key' };
    const started = Date.now();
    try {
      const response = await doFetch(modelsEndpoint(target.baseUrl), {
        headers: { Authorization: 'Bearer ' + target.apiKey },
        signal: AbortSignal.timeout(8000)
      });
      if (response.ok) return { ok: true, ms: Date.now() - started, note: '模型列表接口可访问' };
    } catch (error) { /* 有些服务不提供 /models，继续用一次最小对话验证 */ }
    try {
      const message = await callModel(target, [{ role: 'user', content: '只回复 OK 两个字母' }], [], AbortSignal.timeout(25000));
      return { ok: true, ms: Date.now() - started, note: '对话可用：' + String(message.content || '').slice(0, 40) };
    } catch (error) {
      return { ok: false, error: String(error && error.message || error) };
    }
  });

  /* ---------------- IPC：MCP 服务器 ---------------- */
  function publicServers(config) {
    return (config.mcpServers || []).map(publicServer);
  }
  function buildAgentPackage(info) {
    return {
      mcpServers: {
        manzhi: {
          type: 'http',
          url: info.url,
          headers: { Authorization: 'Bearer ' + info.token }
        }
      }
    };
  }
  ipcMain.handle('mz113:mcp-list', async () => {
    const config = readConfig();
    let local = null;
    try {
      const info = await waitMcpInfo(3000);
      local = { url: info.url, hasToken: !!info.token, tokenMasked: mask(info.token) };
    } catch (error) { local = { error: String(error && error.message || error) }; }
    return { ok: true, servers: publicServers(config), local };
  });
  ipcMain.handle('mz113:mcp-copy', async () => {
    try {
      const info = await waitMcpInfo(5000);
      const json = JSON.stringify(buildAgentPackage(info), null, 2);
      clipboard.writeText(json);
      return { ok: true, chars: json.length, url: info.url };
    } catch (error) {
      return { ok: false, error: String(error && error.message || error) };
    }
  });
  ipcMain.handle('mz113:mcp-export', async (event, payload) => {
    try {
      const info = await waitMcpInfo(5000);
      const json = JSON.stringify(buildAgentPackage(info), null, 2);
      const body = payload && typeof payload === 'object' ? payload : {};
      let filePath = String(body.filePath || '').trim();
      if (!filePath) {
        const win = BrowserWindow.fromWebContents(event.sender);
        const defaultPath = path.join(app.getPath('documents'), '漫纸MCP接入包.json');
        const options = {
          title: '导出给 Agent 的 MCP 接入包',
          defaultPath,
          filters: [{ name: 'MCP 接入包', extensions: ['json'] }]
        };
        const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
        if (result.canceled || !result.filePath) return { ok: true, canceled: true };
        filePath = result.filePath;
      }
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, json, 'utf8');
      return { ok: true, filePath, bytes: Buffer.byteLength(json), url: info.url };
    } catch (error) {
      return { ok: false, error: String(error && error.message || error) };
    }
  });
  ipcMain.handle('mz113:mcp-save', async (_event, payload) => {
    const config = readConfig();
    const raw = payload && Array.isArray(payload.servers) ? payload.servers : [];
    const servers = [];
    for (const item of raw.slice(0, 12)) {
      const url = String(item && item.url || '').trim();
      if (!url) continue;
      if (!isHttp(url)) return { ok: false, error: 'MCP 地址必须以 http:// 或 https:// 开头' };
      const existing = config.mcpServers.find(server => server.id === item.id);
      servers.push({
        id: String(item.id || newId('s-')),
        label: String(item.label || (existing && existing.label) || 'MCP 服务器').trim().slice(0, 48),
        url,
        token: typeof item.token === 'string' && item.token.trim() ? item.token.trim() : (existing ? existing.token : ''),
        enabled: item.enabled !== false
      });
    }
    config.mcpServers = servers;
    saveConfig(config);
    return { ok: true, servers: publicServers(config) };
  });
  ipcMain.handle('mz113:mcp-test', async (_event, payload) => {
    const body = payload && typeof payload === 'object' ? payload : {};
    let url = String(body.url || '').trim();
    let token = String(body.token || '').trim();
    if (body.id) {
      const config = readConfig();
      const saved = config.mcpServers.find(server => server.id === body.id);
      if (saved) { url = saved.url; token = saved.token; }
    }
    if (!isHttp(url)) return { ok: false, error: 'MCP 地址必须以 http:// 或 https:// 开头' };
    const started = Date.now();
    try {
      const client = createMcpClient({ url, token });
      await client.initialize(AbortSignal.timeout(10000));
      const tools = await client.listTools(AbortSignal.timeout(10000));
      return { ok: true, ms: Date.now() - started, count: tools.length, names: tools.map(tool => tool.name).slice(0, 40) };
    } catch (error) {
      return { ok: false, error: String(error && error.message || error) };
    }
  });

  /* ---------------- IPC：技能 ---------------- */
  ipcMain.handle('mz113:skills-list', async () => ({ ok: true, skills: readSkills() }));
  ipcMain.handle('mz113:skills-save', async (_event, payload) => saveSkill(payload || {}));
  ipcMain.handle('mz113:skills-delete', async (_event, payload) => {
    const id = String(payload && payload.id || '');
    const list = readSkills();
    const next = list.filter(item => item.id !== id);
    if (next.length === list.length) return { ok: false, error: '没有这个技能' };
    writeSkills(next);
    return { ok: true, skills: next };
  });

  ipcMain.handle('mz112:tools', async () => {
    try {
      const config = readConfig();
      const toolset = await buildToolset(config, AbortSignal.timeout(15000));
      return {
        ok: true,
        count: toolset.tools.length,
        tools: toolset.tools.map(tool => ({ name: tool.exposedName || tool.name, description: tool.description || '', server: (tool.exposedName ? 'external' : (APP_TOOLS.some(app => app.name === tool.name) ? 'app' : 'local')) })),
        servers: toolset.servers,
        localCount: toolset.localTools.length,
        appCount: APP_TOOLS.length
      };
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

  return { publicConfig, runAgent, readSkills, readConfig };
};
