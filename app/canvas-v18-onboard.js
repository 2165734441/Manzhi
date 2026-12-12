/* v1.8: 首次打开的设置向导 + AI / MCP 调用说明 */
'use strict';
const OB18={step:0,el:null};
const OB18_STEPS=4;

function ob18PreviewStyle(style){
  const line='rgba(145,165,199,.24)';
  const base={backgroundColor:store.theme==='light'?'#F6F8FC':'#0A0D13'};
  if(style==='solid')return base;
  if(style==='grid')return{...base,backgroundImage:`linear-gradient(${line} 1px,transparent 1px),linear-gradient(90deg,${line} 1px,transparent 1px)`,backgroundSize:'14px 14px'};
  if(style==='ruled')return{...base,backgroundImage:`linear-gradient(${line} 1px,transparent 1px)`,backgroundSize:'14px 14px'};
  if(style==='field')return{...base,backgroundImage:`linear-gradient(${line} 1px,transparent 1px),linear-gradient(90deg,${line} 1px,transparent 1px)`,backgroundSize:'56px 56px'};
  if(style==='crossLines')return{...base,backgroundImage:`linear-gradient(${line} 1px,transparent 1px),linear-gradient(90deg,${line} 1px,transparent 1px)`,backgroundSize:'56px 56px',backgroundPosition:'center center'};
  if(style==='cross')return{...base,backgroundImage:'radial-gradient(circle,rgba(145,165,199,.55) 1px,transparent 1.6px)',backgroundSize:'14px 14px'};
  return{...base,backgroundImage:'radial-gradient(circle,rgba(145,165,199,.5) 1.2px,transparent 1.8px)',backgroundSize:'14px 14px'};
}
function ob18StepHTML(i){
  const s=settings();
  if(i===0)return '<div class="ob18-step on"><div class="ob18-h">欢迎来到漫纸</div>'
    +'<p class="ob18-p">这是一张可以无限延展的画布：左边是节点库，中间用连线把节点串起来。先花半分钟选几个你顺手的习惯，之后随时可以在「设置」里改。</p>'
    +'<div class="ob18-grid"><button class="ob18-opt'+(store.theme!=='light'?' on':'')+'" data-ob18-theme="dark"><b>深色</b><span>夜里长时间写笔记更护眼</span></button>'
    +'<button class="ob18-opt'+(store.theme==='light'?' on':'')+'" data-ob18-theme="light"><b>浅色</b><span>白天、投屏时更清楚</span></button></div></div>';
  if(i===1){
    const curStyle=canvasAppearance16().style;
    return '<div class="ob18-step on"><div class="ob18-h">你更喜欢哪款网格？</div>'
      +'<p class="ob18-p">这是新画布的默认底纹。打开某张画布后，仍可在「主题与画布样式」里单独修改。</p>'
      +'<div class="ob18-prev" id="ob18Prev"></div>'
      +'<div class="ob18-grid">'+Object.entries(CANVAS_STYLES16).map(([key,name])=>'<button class="ob18-opt'+(key===curStyle?' on':'')+'" data-ob18-style="'+key+'"><b>'+esc(name)+'</b></button>').join('')+'</div></div>';
  }
  if(i===2){
    const row=(key,label,tip)=>'<div class="ob18-row"><span>'+label+'<small>'+tip+'</small></span><div class="sw-t'+(s[key]?' on':'')+'" data-ob18-set="'+key+'"></div></div>';
    return '<div class="ob18-step on"><div class="ob18-h">操作习惯</div>'
      +'<p class="ob18-p">这几个开关决定了连线、连接点和动画的默认行为。</p>'
      +row('firstIncomingLeft','第一条入线固定接在左侧','关闭时会自动接到离得最近的一侧，连线更短；单个节点也能在右键菜单里单独设置')
      +row('showAllPorts','显示全部连接点','关闭时只显示常用侧点和已经连线的位置')
      +row('snap','节点吸附网格','拖动节点时自动对齐到网格')
      +row('calmMotion18','减少动画与过渡效果','界面更干脆，也更省电')
      +'</div>';
  }
  return '<div class="ob18-step on"><div class="ob18-h">准备好了</div>'
    +'<p class="ob18-p">常用动作：右键空白处添加节点 · 拖节点边缘的圆点连线 · <b>左键拖动空白平移画布</b> · <b>W/A/S/D 或 Shift + 滚轮也能移动画布</b> · <b>按住空格/Alt 再用左键拖动，绕鼠标锚点旋转画布</b> · 鼠标停在节点标题上可以直接改名 · 右键节点可以直接生成待办清单或提醒。</p>'
    +'<p class="ob18-p">如果想让 AI 帮你整理或创建画布：点画布顶栏最右侧的「AI」就能在应用里直接对话；也可以看左侧栏最底部的「AI / API 调用说明」，把漫纸接到外部 AI 客户端。</p>'
    +'<button class="btn" data-ob18="mcp">打开 AI 调用说明</button></div>';
}
function ob18Render(){
  const el=OB18.el;if(!el)return;
  $('#ob18Body',el).innerHTML=ob18StepHTML(OB18.step);
  $('#ob18Dots',el).innerHTML=Array.from({length:OB18_STEPS},(_,i)=>'<i class="'+(i===OB18.step?'on':'')+'"></i>').join('');
  const prev=$('[data-ob18="prev"]',el),next=$('[data-ob18="next"]',el);
  prev.style.visibility=OB18.step?'visible':'hidden';
  next.textContent=OB18.step===OB18_STEPS-1?'开始使用':'下一步';
  const pv=$('#ob18Prev',el);
  if(pv)Object.assign(pv.style,ob18PreviewStyle(canvasAppearance16().style));
}
function ob18Finish(){settings().onboard18=true;save();if(OB18.el){OB18.el.remove();OB18.el=null}}
function openOnboard18(){
  if(OB18.el)return;
  const el=document.createElement('div');
  el.id='mOnboard18';el.className='mask on mz-dialog15';
  el.innerHTML='<div class="modal ob18"><div id="ob18Body"></div><div class="ob18-dots" id="ob18Dots"></div>'
    +'<div class="m-f"><button class="btn ghost" data-ob18="skip">跳过</button><span class="grow"></span>'
    +'<button class="btn" data-ob18="prev">上一步</button><button class="btn primary" data-ob18="next">下一步</button></div></div>';
  document.body.appendChild(el);OB18.el=el;OB18.step=0;ob18Render();
  el.addEventListener('click',e=>{
    const t=e.target;
    const theme=t.closest('[data-ob18-theme]');
    if(theme){store.theme=theme.dataset.ob18Theme;save();applyTheme();ob18Render();return}
    const style=t.closest('[data-ob18-style]');
    if(style){updateCanvasAppearance16(style.dataset.ob18Style,null,false);const grid=$('[data-set2="grid"]');if(grid)grid.classList.toggle('on',style.dataset.ob18Style!=='solid');ob18Render();return}
    const set=t.closest('[data-ob18-set]');
    if(set){
      const k=set.dataset.ob18Set,s=settings();s[k]=!s[k];save();
      const cb=$('#firstIncomingLeft16');if(k==='firstIncomingLeft'&&cb)cb.checked=!!s.firstIncomingLeft;
      if(k==='calmMotion18')applyGlobal18();
      ob18Render();return;
    }
    const act=t.closest('[data-ob18]');if(!act)return;
    const a=act.dataset.ob18;
    if(a==='next'){if(OB18.step>=OB18_STEPS-1){ob18Finish();return}OB18.step++;ob18Render()}
    else if(a==='prev'){if(OB18.step>0){OB18.step--;ob18Render()}}
    else if(a==='skip')ob18Finish();
    else if(a==='mcp'){ob18Finish();openMcpDoc18()}
  });
}

/* ================= AI / MCP 调用说明 ================= */
const MCP18_TOOLS=[
  ['list_canvases','列出所有画布'],['get_canvas','读取一张画布的节点与连线'],['create_canvas','新建画布'],
  ['add_node','在画布里添加节点'],['update_node','修改节点标题 / 内容 / 位置'],['delete_node','删除节点'],
  ['link_nodes','把两个节点连起来'],['unlink_nodes','删除一条连线'],['search','在所有画布里搜索'],
  ['list_tasks','列出待办清单里的任务'],['add_task','新增一条待办'],['complete_task','把一条待办标记为完成'],
  ['live_state','读取正在运行的画布：当前画布、缩放、平移、旋转、选中'],
  ['live_open_canvas','在运行中的漫纸里切换画布'],
  ['live_pan','实时平移画布'],['live_zoom','实时缩放画布'],['live_rotate','实时绕鼠标锚点旋转'],
  ['live_fit','实时适应画布'],['live_add_node','实时添加节点（会出现在当前画布）'],
  ['manzhi_get_status','读取运行状态：版本、数据文件夹、画布与节点数量、本地 API 是否就绪']
];
async function openMcpDoc18(){
  const el=dialog15('mMcp18','让 AI / 脚本调用漫纸（MCP + API）','<div id="mcp18Body"><p class="m-sub">正在读取本机信息…</p></div>','<button class="btn primary" data-dismiss15>知道了</button>');
  let info=null,api=null,mcpHttp=null;
  try{info=MZ&&MZ.mcpInfo?await MZ.mcpInfo():null}catch(e){info=null}
  try{api=MZ&&MZ.apiInfo?await MZ.apiInfo():null}catch(e){api=null}
  try{mcpHttp=MZ&&MZ.mcpHttpInfo?await MZ.mcpHttpInfo():null}catch(e){mcpHttp=null}
  const body=$('#mcp18Body',el);if(!body)return;
  if(!info||!info.ok){
    body.innerHTML='<p class="m-sub">当前不是桌面版，无法启动本地 MCP 服务。网页版请先导出 Markdown，再让 AI 处理。</p>';
    return;
  }
  const apiReady=!!(api&&api.ok&&api.baseUrl);
  const httpReady=!!(mcpHttp&&mcpHttp.ok&&mcpHttp.ready);
  const httpUrl=(mcpHttp&&mcpHttp.url)||'http://127.0.0.1:3939/mcp';
  const apiSample=apiReady
    ? 'curl -H "X-Manzhi-Token: '+api.token+'" "'+api.baseUrl+'/v1/state"\n'
      +'curl -X POST -H "Content-Type: application/json" -H "X-Manzhi-Token: '+api.token+'" -d "{\\"dx\\":120,\\"dy\\":-60}" "'+api.baseUrl+'/v1/pan"'
    : '';
  body.innerHTML='<p class="m-sub">漫纸自带一个本地 MCP 服务和一个只监听本机的 HTTP API。AI 客户端可以通过 MCP 读写数据，脚本 / 自动化可以直接调 HTTP API 操作正在运行的画布。数据仍然只保存在你自己的电脑上。</p>'
    +'<p class="m-sub"><b>不想配置外部客户端？</b>画布顶栏最右侧的「AI」按钮可以直接在应用里和模型对话，用的就是下面这套工具，不用离开软件。</p>'
    +'<div class="sec">一、MCP：让 AI 客户端接入</div>'
    +'<p class="m-sub">1. 复制下面这段配置，粘贴到 AI 客户端（Trae / Claude Desktop / Cursor 等）的 MCP 服务器配置里。<br>2. 重启或刷新客户端。<br>3. 直接对 AI 说：「列出漫纸里的画布」或「在漫纸里新建一张画布，写上今天的计划」。</p>'
    +'<div class="mcp18-code" id="mcp18Config">'+esc(info.config)+'</div>'
    +'<button class="btn sm" id="mcp18Copy">复制配置</button>'
    +'<div class="sec">二、MCP（Streamable HTTP）：支持直连的客户端用这个</div>'
    +'<p class="m-sub">漫纸启动时会在本机开一个 MCP HTTP 端点，支持 Streamable HTTP 的客户端直接填 URL + token，不用起子进程。只监听 127.0.0.1；应用退出后端口关闭。</p>'
    +(httpReady
      ? '<div class="api110-state">本地 MCP 已就绪 · '+esc(httpUrl)+'</div>'
        +'<p class="m-sub">当前端口 <b>'+mcpHttp.port+'</b>，协议 <b>'+esc(mcpHttp.protocolVersion)+'</b>，共 <b>'+mcpHttp.toolCount+'</b> 个工具。token 保存在 '+esc(mcpHttp.tokenFile||'用户目录/mcp-token.json')+'，核对用前后各 4 位：<b>'+esc(mcpHttp.tokenMasked)+'</b>。</p>'
        +'<div class="mcp18-code" id="mcp111Config">'+esc(mcpHttp.clientConfig)+'</div>'
        +'<button class="btn sm" id="mcp111Copy">复制 HTTP 配置</button>'
      : '<p class="m-sub">MCP HTTP 还没有就绪'+(mcpHttp&&mcpHttp.error?'：'+esc(mcpHttp.error):'')+'。请确认当前是桌面版，且 3939 端口没有被别的程序占用。</p>')
    +'<div class="sec">三、HTTP API：用脚本控制正在打开的漫纸</div>'
    +(apiReady
      ? '<p class="m-sub">API 只监听 127.0.0.1，每次启动生成新的 token；除 health / info 外，请求都要带 token。当前端口：<b>'+api.port+'</b>。</p>'
        +'<div class="api110-state">本地 API 已就绪 · '+esc(api.baseUrl)+'</div>'
        +'<div class="mcp18-code" id="api110Example">'+esc(apiSample)+'</div>'
        +'<button class="btn sm" id="api110Copy" data-api-copy="'+esc(apiSample)+'">复制 API 示例</button>'
        +'<div class="mcp18-tools api110-tools">'
        +[['GET /v1/state','当前画布、视图、选中'],['POST /v1/pan','平移画布'],['POST /v1/zoom','缩放画布'],['POST /v1/rotate','绕锚点旋转'],['POST /v1/open','切换画布'],['POST /v1/nodes','添加节点']].map(([a,b])=>'<div><b>'+a+'</b><br>'+b+'</div>').join('')
        +'</div>'
        +'<p class="m-sub">API 信息同时写在：'+esc(api.infoFile||'数据文件夹/api-info.json')+'。可用 <code>GET /v1/state</code> 开始验证。</p>'
      : '<p class="m-sub">本地 API 还没有就绪。请确认当前是桌面版，且主窗口已加载完成。</p>')
    +'<div class="sec">四、AI / MCP 能调用的工具</div>'
    +'<div class="mcp18-tools">'+MCP18_TOOLS.map(([name,desc])=>'<div><b>'+name+'</b><br>'+desc+'</div>').join('')+'</div>'
    +'<div class="sec">注意事项</div>'
    +'<p class="m-sub">· stdio 版 MCP 写的是同一个数据文件（'+esc(info.dataFile)+'），AI 改完顶部会出现「重新载入」提示；点它之前不要在画布上做重要编辑，以免互相覆盖。<br>· 带 <b>live_</b> 前缀的工具会调本机 HTTP API，直接操作当前打开的画布，不会等重新载入。<br>· Streamable HTTP 版 MCP 和 stdio 版共用同一套工具实现：离线工具同样写 data.json，live 工具同样走渲染器，不会出现两套状态。<br>· HTTP API 与 MCP HTTP 都只在漫纸运行时可用；关闭窗口挂到托盘时仍然可用，真正退出后端口关闭、token 失效。</p>';
  const copy=$('#mcp18Copy',el);
  if(copy)copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(info.config);toast('配置已复制')}
    catch(e){const r=document.createRange();r.selectNodeContents($('#mcp18Config',el));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('已选中配置，按 Ctrl+C 复制')}
  };
  const httpCopy=$('#mcp111Copy',el);
  if(httpCopy&&mcpHttp&&mcpHttp.clientConfig)httpCopy.onclick=async()=>{
    try{await navigator.clipboard.writeText(mcpHttp.clientConfig);toast('HTTP 配置已复制')}
    catch(e){const r=document.createRange();r.selectNodeContents($('#mcp111Config',el));const s=getSelection();s.removeAllRanges();s.addRange(r);toast('已选中配置，按 Ctrl+C 复制')}
  };
  const apiCopy=$('#api110Copy',el);
  if(apiCopy)apiCopy.onclick=async()=>{
    const text=apiSample;
    try{await navigator.clipboard.writeText(text);toast('API 示例已复制')}
    catch(e){toast('复制失败，请手动选择示例里的命令')}
  };
}
const mcpLink18=document.createElement('button');
mcpLink18.className='mcp18-link';mcpLink18.id='mcpDocBtn18';mcpLink18.textContent='AI / API 调用说明';
mcpLink18.onclick=()=>openMcpDoc18();
const sideFoot18=$('#home .side-foot');
if(sideFoot18&&!$('#mcpDocBtn18'))sideFoot18.appendChild(mcpLink18);

/* 首次打开时自动弹出向导 */
if(!settings().onboard18&&!cur)setTimeout(()=>{if(!settings().onboard18&&!cur&&!OB18.el)openOnboard18()},900);
