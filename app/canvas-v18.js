/* v1.8: 连线任务、网址识别、图层卡片堆叠、直线连线、标题悬停改名、右键菜单定制
   v1.9: 恢复左键拖空白平移；旋转改为空格/Alt + 左键绕鼠标锚点旋转 */
'use strict';
const MZ18={titleTimer:0,titleId:null,ctxNodeId:null,layerDrag:null};
/* 事件目标不一定是元素（合成事件可能是 window / document），统一安全取祖先 */
const hit18=(e,sel)=>{const t=e&&e.target;return t&&typeof t.closest==='function'?t.closest(sel):null};

/* ================= 设置默认值 ================= */
DEF_SET.ctxPinned18=[];DEF_SET.ctxHidden18=[];DEF_SET.panHint18=true;
DEF_SET.miniFolded19=false;
DEF_SET.straightWires18=false;DEF_SET.calmMotion18=false;DEF_SET.onboard18=false;
settings();

/* ================= 返回图标：只留箭头，不要直线 ================= */
I.back='<path d="M15 6l-6 6 6 6"/>';
$$('[data-ic]').forEach(el=>{el.innerHTML=svg(el.dataset.ic)});

/* ================= 容器里的节点只收纳、不隐藏；新增「不连线时不展示」 ================= */
nodeHidden=function(n){
  if(!n)return false;
  let branch=null;
  try{branch=typeof hiddenBranches15==='function'?(MZ15.hiddenCanvas===cur?(MZ15.hiddenBranches||new Set()):hiddenBranches15()):null}catch(e){branch=null}
  if(branch&&branch.has(n.id))return true;
  if(n.hideIfUnlinked18&&cur&&!cur.links.some(l=>l.from===n.id||l.to===n.id))return true;
  return false;
};

/* ================= 网址识别：蓝色下划线 + 小字号 + 左键跳转 ================= */
const URL_RE18=/((?:https?:\/\/|www\.)[^\s<>"'）)】]+|(?:[a-z0-9-]+\.)+(?:com|cn|net|org|io|dev|app|me|xyz|top|info|biz|co|gov|edu|ai|gg|tv|cc|us|uk|jp|de|fr|ru)(?::\d{2,5})?(?:\/[^\s<>"'）)】]*)?)/gi;
function linkify18(root){
  if(!root)return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode(node){
    if(!node.nodeValue||!node.nodeValue.trim())return NodeFilter.FILTER_REJECT;
    const p=node.parentElement;
    if(p&&p.closest('a,code,pre,.node-reference,.mz18-url'))return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }});
  const texts=[];while(walker.nextNode())texts.push(walker.currentNode);
  texts.forEach(t=>{
    const s=t.nodeValue;URL_RE18.lastIndex=0;let m,last=0,frag=null;
    while((m=URL_RE18.exec(s))){
      let raw=m[1],trail='';
      const tm=raw.match(/[.,;:!?，。；：！？]+$/);if(tm){trail=tm[0];raw=raw.slice(0,-trail.length)}
      const url=raw?normalizeExternalUrl(raw):null;if(!url)continue;
      frag=frag||document.createDocumentFragment();
      if(m.index>last)frag.appendChild(document.createTextNode(s.slice(last,m.index)));
      const a=document.createElement('a');
      a.className='mz18-url';a.href=url;a.textContent=raw;a.dataset.openUrl=url;a.contentEditable='false';
      a.title='点击在浏览器中打开：'+url;
      frag.appendChild(a);if(trail)frag.appendChild(document.createTextNode(trail));
      last=m.index+m[1].length;
    }
    if(frag){if(last<s.length)frag.appendChild(document.createTextNode(s.slice(last)));t.replaceWith(frag)}
  });
}
/* @ 引用：短内容直接显示全文，长内容只显示 @标题 */
function decorateRef18(a){
  const id=a.dataset.nodeRef;if(!id)return;
  const loc=typeof locate15==='function'?locate15(id):null;if(!loc)return;
  const n=loc.n,title=n.title||(TYPES[n.type]&&TYPES[n.type].name)||'笔记';
  const text=String(n.content||'').replace(/\s+/g,' ').trim();
  const short=text.length>0&&text.length<=24;
  a.textContent=short?('@'+title+'：'+text):('@'+title);
  a.classList.add('mz18-ref');
  a.title=short?('引用「'+title+'」· 点击定位'):('引用「'+title+'」：'+text.slice(0,120)+'（内容较长，只显示 @标题）· 点击定位');
}
const updateMention17=typeof updateMention15==='function'?updateMention15:null;
if(updateMention17)updateMention15=function(el){
  updateMention17(el);
  if(!mentionState15||!cur)return;
  const self=el&&el.closest('.node')?el.closest('.node').dataset.id:null;
  const linked=new Set();cur.links.forEach(l=>{if(l.from===self)linked.add(l.to);if(l.to===self)linked.add(l.from)});
  if(!linked.size)return;
  mentionState15.cards=[...mentionState15.cards].sort((a,b)=>(linked.has(b.n.id)?1:0)-(linked.has(a.n.id)?1:0));
  mentionState15.index=0;renderMention15();
};

/* ================= 待办：可删除条目 + 连线对端节点作为任务 ================= */
function decorateTodo18(n,body){
  const wrap=body.firstElementChild;if(!wrap)return;
  $$('.todo',wrap).forEach(row=>{
    if(row.querySelector('.todo-del18'))return;
    const b=document.createElement('button');
    b.className='todo-del18';b.dataset.todoDel=row.dataset.i;b.title='删除这一项';b.textContent='×';
    const cfg=$('.task-config15',row);if(cfg)cfg.after(b);else row.appendChild(b);
  });
  const links=cur.links.filter(l=>l.from===n.id||l.to===n.id);
  if(links.length&&!wrap.querySelector('.todo-linked-wrap18')){
    const frag=document.createElement('div');frag.className='todo-linked-wrap18';
    frag.innerHTML='<div class="todo-linked-h18">连线节点作为任务</div>'+links.map(l=>{
      const other=getNode(l.from===n.id?l.to:l.from);if(!other)return '';
      return '<div class="linked18'+(l.done18?' done':'')+'" data-link18="'+l.id+'"><span class="cb" data-linked-toggle="'+l.id+'" title="标记完成 / 未完成"></span><span class="tx" data-linked-focus="'+other.id+'" title="点击定位到这个节点">'+esc(other.title||(TYPES[other.type]&&TYPES[other.type].name)||'节点')+'</span><span class="linked-tag18">连线</span></div>';
    }).join('');
    const add=$('.todo-add',wrap);if(add)add.before(frag);else wrap.appendChild(frag);
  }
}
function makeTodoFromNode18(n,openEditor){
  const t=addNode('todo',n.x+n.w+60,n.y);
  t.title='待办：'+(n.title||(TYPES[n.type]&&TYPES[n.type].name)||'节点');
  t.items=[{id:uid(),t:n.title||(TYPES[n.type]&&TYPES[n.type].name)||'节点',d:false,priority:'normal'}];
  cur.links.push({id:uid(),from:n.id,to:t.id,fs:'r',ts:'l'});
  setSel(t.id);pushHist();touch();renderAll();
  if(openEditor&&typeof openTaskEditor15==='function')setTimeout(()=>openTaskEditor15(t.id,t.items[0].id),60);
  else toast('已生成待办清单并连上这个节点');
  return t;
}

/* ================= 表格：+行 / -行 一组，+列 / -列 一组 ================= */
const tableHTML17=tableHTML;
tableHTML=function(n){
  const html=tableHTML17(n);
  return html.replace(/<div class="tbl-add">[\s\S]*?<\/div>/,'<div class="tbl-add tbl-add18"><span class="tbl-grp18"><button class="btn sm" data-tb="row">+ 行</button><button class="btn sm" data-tb="delrow">- 行</button></span><span class="tbl-grp18"><button class="btn sm" data-tb="col">+ 列</button><button class="btn sm" data-tb="delcol">- 列</button></span></div>');
};

/* ================= 新建便签 / 文字：不再预填占位文字，直接能写 ================= */
const addNode17=addNode;
addNode=function(type,wx,wy){
  const n=addNode17(type,wx,wy);
  if(n&&(type==='note'||type==='text')&&n.content){
    n.content='';delete n.richText;delete n.richTextPlain;
    if(cur)renderNodes();
  }
  return n;
};

/* ================= 第一条入线：节点可单独关闭「强制接左侧」 ================= */
const incomingSide17=incomingSide16;
incomingSide16=function(from,target,point,explicit){
  if(target&&target.firstIncomingFree18)return explicit&&DIRS.includes(explicit)?explicit:nearestSide(target,point);
  return incomingSide17(from,target,point,explicit);
};

/* ================= 连线：直线 / 中心 × 删除 / 端点不再漏缝 ================= */
function wireGeom18(l,a,b,sa,sb,off){
  const pa=portPos(a,sa,off[l.id+'@'+a.id+'|'+sa]),pb=portPos(b,sb,off[l.id+'@'+b.id+'|'+sb]);
  const straight=!!l.straight||!!settings().straightWires18;
  const inward=(pt,n,side)=>{
    const k=['tl','tr','bl','br'].includes(side)?16:3;
    const cx=n.x+n.w/2,cy=n.y+nodeH(n)/2,dx=cx-pt.x,dy=cy-pt.y,len=Math.hypot(dx,dy)||1;
    return{x:pt.x+dx/len*k,y:pt.y+dy/len*k,lane:pt.lane||0};
  };
  let ea=inward(pa,a,sa),eb=inward(pb,b,sb);
  if(straight){
    const dx=pb.x-pa.x,dy=pb.y-pa.y,len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
    const la=(pa.lane||0),lb=(pb.lane||0);
    ea={x:ea.x+nx*la,y:ea.y+ny*la,lane:0};eb={x:eb.x+nx*lb,y:eb.y+ny*lb,lane:0};
  }
  return{pa,pb,ea,eb,straight};
}
drawWires=function(){
  if(!cur){return}
  const P={};cur.nodes.forEach(n=>P[n.id]=n);
  const off=gapOffsets();
  let out='',lbl='';
  cur.links.forEach(l=>{
    const a=P[l.from],b=P[l.to];if(!a||!b||nodeHidden(a)||nodeHidden(b))return;
    const sa=l.fs||'r',sb=l.ts||'l';
    const g=wireGeom18(l,a,b,sa,sb,off),pa=g.pa,pb=g.pb,ea=g.ea,eb=g.eb;
    const st=linkStyle(l);
    const dim=filterOn&&!(nodeHit(a)&&nodeHit(b));
    const cls=['wire'];if(l.id===selLink)cls.push('sel');if(dim)cls.push('dim');if(g.straight)cls.push('straight18');
    const d=g.straight?`M${R0(ea.x)} ${R0(ea.y)}L${R0(eb.x)} ${R0(eb.y)}`:wirePath(ea,sa,eb,sb);
    out+=`<path class="${cls.join(' ')}" data-id="${l.id}" d="${d}" stroke="${st.color}" stroke-width="${st.width}"${st.dash?` stroke-dasharray="${st.dash}"`:''}/>`;
    const norm=v=>{const len=Math.hypot(v.dx,v.dy)||1;return{dx:v.dx/len,dy:v.dy/len}};
    const e=g.straight?norm({dx:(pb.x-pa.x)||1,dy:(pb.y-pa.y)||0}):bezierAt(ea,sa,eb,sb,1);
    const s0=g.straight?norm({dx:(pa.x-pb.x)||1,dy:(pa.y-pb.y)||0}):bezierAt(ea,sa,eb,sb,0);
    const s=g.straight?s0:{dx:-s0.dx,dy:-s0.dy};
    const sz=clamp(st.width*3.4,7,16);
    if(st.arrow!=='none')out+=arrowHead(pb.x,pb.y,e.dx,e.dy,sz,st.color,dim?'dim':'');
    if(st.arrow==='both')out+=arrowHead(pa.x,pa.y,s.dx,s.dy,sz,st.color,dim?'dim':'');
    if(!st.arrow||st.arrow==='none')out+=`<circle class="wire end" cx="${R0(pa.x)}" cy="${R0(pa.y)}" r="3.2"/><circle class="wire end" cx="${R0(pb.x)}" cy="${R0(pb.y)}" r="3.2"/>`;
    const m=g.straight?{x:(pa.x+pb.x)/2,y:(pa.y+pb.y)/2}:bezierAt(ea,sa,eb,sb,.5);
    const dx=g.straight?{x:pa.x+(pb.x-pa.x)*.64,y:pa.y+(pb.y-pa.y)*.64}:bezierAt(ea,sa,eb,sb,l.label?.64:.5);
    if(l.label)lbl+=`<span class="wire-lbl${l.id===selLink?' sel':''}${dim?' dim':''}" data-lid="${l.id}" style="left:${R0(m.x)}px;top:${R0(m.y)}px">${esc(l.label)}</span>`;
    lbl+=`<button class="wire-del18${l.id===selLink?' on':''}${dim?' dim':''}" data-wire-del="${l.id}" title="删除这条连线" style="left:${R0(dx.x)}px;top:${R0(dx.y)}px">×</button>`;
  });
  wiresEl.innerHTML=out;wlEl.innerHTML=lbl;
  updatePortVisibility();updateConnectedFocus();
};

/* ================= 图层：分图层改成卡片堆叠 ================= */
function layerStackHTML18(n){
  const L=n.layers||[];
  const cards=L.map((l,i)=>{
    const src=l.asset?assetUrl(l.asset):'';
    const lab=l.labelMode==='num'?('#'+(i+1)):(l.name||('图层 '+(i+1)));
    return '<div class="lz-card18'+(i===0?' main':'')+'" data-lz-index="'+i+'" data-lz-node="'+n.id+'" draggable="true" style="--i:'+i+'" title="拖出这一张，可单独变成一个图片节点"><div class="checker lz-thumb18">'+(src?'<img class="nimg" src="'+src+'" alt="">':'<div class="lz-empty18">空图层</div>')+'<span class="nlabel">'+esc(lab)+'</span></div></div>';
  }).join('');
  return '<div class="lz18" data-lz="'+n.id+'"><div class="lz-main18">'+(cards||'<div class="tip-row">没有图层</div>')+'</div><div class="tip-row lz-tip18">共 '+L.length+' 层 · 鼠标移上来向右展开 · 拖出一张可单独使用 · 点主卡片收回</div></div>';
}
const drawLayersAll17=drawLayersAll;
drawLayersAll=async function(){
  const splits=cur?cur.nodes.filter(n=>n.type==='layers'&&n.split):[];
  const boxes=splits.map(n=>{const cv=$(`canvas[data-layers="${n.id}"]`,nodesEl);return cv?cv.parentElement:null});
  await drawLayersAll17();
  splits.forEach((n,i)=>{if(boxes[i])boxes[i].innerHTML=layerStackHTML18(n)});
  if(splits.length){measure();drawWires()}
};
nodesEl.addEventListener('mouseover',e=>{const z=e.target.closest('.lz18');if(z)z.classList.add('open')});
nodesEl.addEventListener('mouseout',e=>{const z=e.target.closest('.lz18');if(z&&!z.classList.contains('locked'))z.classList.remove('open')});
nodesEl.addEventListener('mousedown',e=>{
  const card=e.target.closest('.lz-card18');if(!card)return;
  const z=card.closest('.lz18');if(z)z.classList.add('open');
  e.stopPropagation();
},true);
nodesEl.addEventListener('click',e=>{
  const card=e.target.closest('.lz-card18');if(!card)return;
  const z=card.closest('.lz18');if(!z)return;
  e.stopImmediatePropagation();
  if(card.classList.contains('main')){z.classList.remove('locked');z.classList.remove('open')}
  else z.classList.add('locked');
},true);
nodesEl.addEventListener('dragstart',e=>{
  const card=e.target.closest('.lz-card18');if(!card||!cur)return;
  const z=card.closest('.lz18');if(z){z.classList.add('open');z.classList.add('locked')}
  e.dataTransfer.setData('application/x-mz18-layer',card.dataset.lzNode+':'+card.dataset.lzIndex);
  e.dataTransfer.effectAllowed='copy';
},true);
function pullLayerCard18(nodeId,index,x,y){
  const n=cur&&getNode(nodeId);if(!n||!n.layers||!n.layers[index])return;
  const l=n.layers[index];if(!l.asset){toast('这一层没有图像');return}
  const nn=addNode('image',x==null?n.x+n.w+40:x,y==null?n.y:y);
  nn.title=l.name||('图层 '+(index+1));nn.asset=l.asset;nn.assetRaw=l.asset;
  nn.labelMode=n.labelMode==='num'?'num':'name';nn.num=index+1;
  pushHist();touch();renderAll();toast('已把这张图层拉出来');
}

/* ================= 节点渲染后的统一加工 ================= */
function decorateNodes18(){
  cur.nodes.forEach(n=>{
    const el=$('.node[data-id="'+n.id+'"]',nodesEl);if(!el)return;
    el.dataset.type=n.type;
    if(n.type==='flag')return;
    const body=$('.node-b',el);
    if(body&&['note','text','md'].includes(n.type)){
      if(n.type==='note'&&!n.richText&&n.content===TYPES.note.def)body.textContent='';
      if(document.activeElement!==body)linkify18(body);
      $$('a[href^="http"]',body).forEach(a=>{if(!a.dataset.nodeRef)a.classList.add('mz18-url')});
      $$('a[data-node-ref]',body).forEach(decorateRef18);
    }
    if(n.type==='todo'&&body)decorateTodo18(n,body);
    const bt=$('.box-toggle',el);if(bt)bt.title='收起 / 展开边框（里面的节点始终可见）';
    const tools=$('.node-tools15',el);
    if(tools&&!tools.querySelector('[data-edit-open]'))tools.insertAdjacentHTML('afterbegin','<button data-edit-open="'+n.id+'" title="直接编辑内容">'+svg('edit')+'</button>');
  });
  measure();
}
const renderNodes17=renderNodes;
renderNodes=function(){renderNodes17();if(cur)decorateNodes18()};

/* ================= 标题：鼠标停在上面就能直接改名 ================= */
window.addEventListener('mousedown',()=>{MZ18.mouseDown=true;clearTimeout(MZ18.titleTimer);MZ18.titleId=null},true);
window.addEventListener('mouseup',()=>{MZ18.mouseDown=false},true);
nodesEl.addEventListener('mouseover',e=>{
  const t=e.target.closest('.node-h .t');if(!t||!cur)return;
  if(MZ18.mouseDown||spaceDown||mode==='pan'||mode==='ink')return;
  if(e.target.closest('.title-edit18'))return;
  const id=t.closest('.node').dataset.id;if(MZ18.titleId===id)return;
  clearTimeout(MZ18.titleTimer);MZ18.titleId=id;
  MZ18.titleTimer=setTimeout(()=>{if(!MZ18.mouseDown&&!spaceDown)startTitleEdit18(id)},380);
});
nodesEl.addEventListener('mouseout',e=>{
  if(!e.target.closest('.node-h .t'))return;
  clearTimeout(MZ18.titleTimer);
  const ae=document.activeElement;
  if(!ae||!ae.classList.contains('title-edit18'))MZ18.titleId=null;
});
function startTitleEdit18(id){
  const n=cur&&getNode(id);if(!n)return;
  const el=$('.node[data-id="'+id+'"] .node-h .t',nodesEl);if(!el)return;
  const inp=document.createElement('input');
  inp.className='title-edit18';inp.value=n.title||'';inp.maxLength=40;inp.setAttribute('aria-label','节点标题');
  el.replaceWith(inp);inp.focus();inp.select();
  let done=false;
  const finish=keep=>{
    if(done)return;done=true;
    if(keep){const v=inp.value.trim();n.title=v||(TYPES[n.type]&&TYPES[n.type].name)||'';pushHist();touch()}
    MZ18.titleId=null;renderNodes();renderInsp();
  };
  inp.addEventListener('blur',()=>finish(true),{once:true});
  inp.addEventListener('keydown',ev=>{ev.stopPropagation();if(ev.key==='Enter')finish(true);else if(ev.key==='Escape')finish(false)});
}

/* ================= 平移（v1.9 恢复左键拖动画布）+ 首次提示 ================= */
/* 平移重写：按帧合并（原来每个 mousemove 都重画小地图，所以卡）、
   拖动期间禁用节点交互与原生拖拽（原来会被图片/链接的原生拖拽把光标锁住） */
startPan=function(e){
  if(settings().panHint18!==false){settings().panHint18=false;save();syncPanHint18()}
  const ae=document.activeElement;
  if(ae&&ae.classList&&ae.classList.contains('title-edit18'))ae.blur();
  const sx=e.clientX,sy=e.clientY,vx=view.x,vy=view.y;
  let moved=false,raf=0,last=null;
  MZ18.panning=true;document.body.classList.add('mz18-panning');stage.classList.add('grabbing');
  const flush=()=>{raf=0;if(!last)return;view.x=vx+(last.x-sx);view.y=vy+(last.y-sy);applyView()};
  const mv=ev=>{
    last={x:ev.clientX,y:ev.clientY};
    if(!moved&&Math.hypot(last.x-sx,last.y-sy)>=2)moved=true;
    if(!raf)raf=requestAnimationFrame(flush);
  };
  const up=()=>{
    window.removeEventListener('mousemove',mv,true);window.removeEventListener('mouseup',up,true);window.removeEventListener('blur',up,true);
    if(raf){cancelAnimationFrame(raf);flush()}
    MZ18.panning=false;document.body.classList.remove('mz18-panning');stage.classList.remove('grabbing');
    if(!moved&&e.button===0){setSel(null);selLink=null;syncSelUI()}
    if(cur){cur.view={x:view.x,y:view.y,s:view.s,rot:view.rot||0};save()}
  };
  window.addEventListener('mousemove',mv,true);window.addEventListener('mouseup',up,true);window.addEventListener('blur',up,true);
};
/* 只允许「节点库条目」和「图层卡片」原生拖拽，其余一律拦掉：
   否则平移或拖节点时，鼠标划过图片/链接就会触发系统拖拽，光标被锁住 */
document.addEventListener('dragstart',e=>{
  if(hit18(e,'.lib-item,.lz-card18'))return;
  e.preventDefault();
},true);
const panHint18=document.createElement('div');
panHint18.className='pan-hint18';
panHint18.innerHTML='<div class="line18"><b>左键拖动空白</b>平移画布 · <b>空格/Alt + 左键拖动</b>绕鼠标旋转画布</div><span>鼠标锚点保持在原画布坐标 · 也可用 W/A/S/D 或 Shift + 滚轮移动</span>';
stage.appendChild(panHint18);
function syncPanHint18(){panHint18.classList.toggle('on',!!cur&&settings().panHint18!==false)}
/* 左键点空白：交给 startPan；没拖动时由 startPan 取消选择 */
function blankClick18(e){
  const sx=e.clientX,sy=e.clientY;let moved=false;
  const mv=ev=>{if(Math.hypot(ev.clientX-sx,ev.clientY-sy)>4)moved=true};
  const up=()=>{window.removeEventListener('mousemove',mv);window.removeEventListener('mouseup',up);if(!moved){setSel(null);selLink=null;syncSelUI()}};
  window.addEventListener('mousemove',mv);window.addEventListener('mouseup',up);
}
const openCanvas17b=openCanvas;openCanvas=function(id){openCanvas17b(id);syncPanHint18();renderCanvasTabs15()};
const closeCanvas17b=closeCanvas;closeCanvas=function(){closeCanvas17b();syncPanHint18();renderCanvasTabs15()};

/* ================= 多画布标签：补一个「+」和「全部」 ================= */
const renderCanvasTabs17=renderCanvasTabs15;
renderCanvasTabs15=function(){
  renderCanvasTabs17();
  if(!canvasTabs15.querySelector('.tabs-extra18'))canvasTabs15.insertAdjacentHTML('beforeend','<div class="tabs-extra18"><button data-tab-new18 title="在新标签里打开其他画布">+</button><button data-tab-all18 title="回到画布列表">全部画布</button></div>');
};
canvasTabs15.addEventListener('click',e=>{
  if(e.target.closest('[data-tab-new18]')){e.stopImmediatePropagation();openTabPicker18();return}
  if(e.target.closest('[data-tab-all18]')){e.stopImmediatePropagation();closeCanvas()}
},true);
function openTabPicker18(){
  const list=store.canvases.filter(c=>!c.trashed);
  const el=dialog15('mTabs18','在新标签里打开画布','<div class="cards-list15">'+list.map(c=>'<button class="canvas-pick15" data-open-tab18="'+c.id+'">'+svg('grid')+esc(c.name)+(MZ15.tabs.includes(c.id)?' <small>已打开</small>':'')+'</button>').join('')+'</div>');
  el.addEventListener('click',e=>{const b=e.target.closest('[data-open-tab18]');if(!b)return;el.remove();openCanvas(b.dataset.openTab18)});
}

/* ================= 小地图：像 LibTV 一样显示节点缩略与可拖动视口 ================= */
function miniRound18(ctx,x,y,w,h,r){
  r=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}
const miniImgs18=new Map();
function miniImg18(src){
  if(!src||typeof src!=='string')return null;
  let im=miniImgs18.get(src);
  if(!im){
    if(miniImgs18.size>80){const oldest=miniImgs18.keys().next().value;miniImgs18.delete(oldest)}
    im=new Image();im.decoding='async';
    im.onload=()=>{MZ18.miniDirty=true;if(!MZ18.miniRaf)MZ18.miniRaf=requestAnimationFrame(()=>{MZ18.miniRaf=0;drawMiniNow18()})};
    im.onerror=()=>{im.__miniBad=true;drawMiniNow18()};
    miniImgs18.set(src,im);im.src=src;
  }
  return im.__miniBad?null:(im.complete&&im.naturalWidth?im:null);
}
function miniPaintNode18(ctx,n,x,y,w,h,dark){
  const selected=selSet&&(selSet.has(n.id)||sel===n.id);
  const r=Math.min(3.5,w/2,h/2);
  const color=n.color||TYPES[n.type]?.color||'#6C8CFF';
  const border=dark?'rgba(255,255,255,.22)':'rgba(15,23,42,.18)';
  ctx.save();
  if(n.type==='group'){
    ctx.globalAlpha=.75;miniRound18(ctx,x,y,w,h,r);ctx.fillStyle=color;ctx.globalAlpha=.13;ctx.fill();
    ctx.globalAlpha=.75;ctx.strokeStyle=color;ctx.lineWidth=1;ctx.setLineDash([3,2]);ctx.stroke();ctx.setLineDash([]);
    ctx.restore();return;
  }
  ctx.globalAlpha=.92;miniRound18(ctx,x,y,w,h,r);ctx.fillStyle=color;ctx.fill();
  ctx.globalAlpha=1;
  /* 图片节点直接画真实缩略图，和小地图里“看得出是什么”一致 */
  if(n.type==='image'){
    const im=miniImg18(imgSrc(n));
    if(im){
      ctx.save();miniRound18(ctx,x,y,w,h,r);ctx.clip();
      const iw=im.naturalWidth,ih=im.naturalHeight,k=Math.max(w/iw,h/ih);
      const sw=w/k,sh=h/k,sx=(iw-sw)/2,sy=(ih-sh)/2;
      ctx.drawImage(im,sx,sy,sw,sh,x,y,w,h);ctx.restore();
    }else{
      ctx.strokeStyle=dark?'rgba(255,255,255,.45)':'rgba(15,23,42,.4)';ctx.lineWidth=1;
      ctx.beginPath();ctx.arc(x+w*.32,y+h*.34,Math.min(w,h)*.12,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(x+w*.12,y+h*.8);ctx.lineTo(x+w*.4,y+h*.5);ctx.lineTo(x+w*.62,y+h*.72);ctx.lineTo(x+w*.82,y+h*.52);ctx.lineTo(x+w*.9,y+h*.8);ctx.stroke();
    }
  }else if(n.type==='note'||n.type==='text'||n.type==='md'){
    if(w>13&&h>9){
      ctx.strokeStyle='rgba(255,255,255,.62)';ctx.lineWidth=1;
      const lines=Math.min(3,Math.max(1,Math.round(h/8)));
      for(let i=0;i<lines;i++){const yy=y+h*(.3+i*.18);ctx.beginPath();ctx.moveTo(x+w*.14,yy);ctx.lineTo(x+w*(i===lines-1?.62:.84),yy);ctx.stroke()}
    }
  }else if(n.type==='todo'){
    if(w>12&&h>10){ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1;
      for(let i=0;i<2;i++){const yy=y+h*(.38+i*.24);ctx.strokeRect(x+w*.15,yy-1.5,2.5,2.5);ctx.beginPath();ctx.moveTo(x+w*.26,yy);ctx.lineTo(x+w*.82,yy);ctx.stroke()}}
  }else if(n.type==='table'){
    if(w>12&&h>10){ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=.8;
      for(let i=1;i<3;i++){const xx=x+w*i/3;ctx.beginPath();ctx.moveTo(xx,y+h*.16);ctx.lineTo(xx,y+h*.84);ctx.stroke()}
      for(let i=1;i<2;i++){const yy=y+h*i/2;ctx.beginPath();ctx.moveTo(x+w*.1,yy);ctx.lineTo(x+w*.9,yy);ctx.stroke()}}
  }else if(n.type==='link'){
    ctx.strokeStyle='rgba(255,255,255,.76)';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.arc(x+w*.38,y+h*.55,Math.min(w,h)*.14,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x+w*.52,y+h*.42);ctx.lineTo(x+w*.78,y+h*.2);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x+w*.7,y+h*.2);ctx.lineTo(x+w*.8,y+h*.2);ctx.lineTo(x+w*.8,y+h*.3);ctx.stroke();
  }else if(n.type==='file'){
    ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x+w*.22,y+h*.18);ctx.lineTo(x+w*.62,y+h*.18);ctx.lineTo(x+w*.78,y+h*.36);ctx.lineTo(x+w*.78,y+h*.82);ctx.lineTo(x+w*.22,y+h*.82);ctx.closePath();ctx.stroke();
    ctx.beginPath();ctx.moveTo(x+w*.62,y+h*.18);ctx.lineTo(x+w*.62,y+h*.36);ctx.lineTo(x+w*.78,y+h*.36);ctx.stroke();
  }else if(n.type==='flag'){
    ctx.strokeStyle='rgba(255,255,255,.78)';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.moveTo(x+w*.3,y+h*.82);ctx.lineTo(x+w*.3,y+h*.18);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x+w*.3,y+h*.22);ctx.lineTo(x+w*.78,y+h*.34);ctx.lineTo(x+w*.3,y+h*.46);ctx.closePath();ctx.stroke();
  }else if(n.type==='code'){
    ctx.strokeStyle='rgba(255,255,255,.72)';ctx.lineWidth=1.1;
    ctx.beginPath();ctx.moveTo(x+w*.32,y+h*.32);ctx.lineTo(x+w*.18,y+h*.5);ctx.lineTo(x+w*.32,y+h*.68);ctx.stroke();
    ctx.beginPath();ctx.moveTo(x+w*.68,y+h*.32);ctx.lineTo(x+w*.82,y+h*.5);ctx.lineTo(x+w*.68,y+h*.68);ctx.stroke();
  }
  /* 选中节点加一圈强调色，地图和主画布的选择状态一致 */
  if(selected){ctx.globalAlpha=1;miniRound18(ctx,x,y,w,h,r);ctx.strokeStyle=dark?'#fff':'#263247';ctx.lineWidth=1.8;ctx.stroke()}
  else{ctx.globalAlpha=.72;miniRound18(ctx,x,y,w,h,r);ctx.strokeStyle=border;ctx.lineWidth=.8;ctx.stroke()}
  ctx.restore();
}
function drawMiniNow18(){
  const cv=$('#miniCv');if(!cv||!cur)return;
  const ctx=cv.getContext('2d'),W=cv.width,H=cv.height,dark=store.theme!=='light';
  ctx.clearRect(0,0,W,H);
  /* 地图底色，和外层面板的半透明材质分开，避免节点颜色发灰 */
  ctx.fillStyle=dark?'rgba(9,13,20,.78)':'rgba(247,249,253,.8)';ctx.fillRect(0,0,W,H);
  const dot=dark?'rgba(148,163,184,.14)':'rgba(71,85,105,.12)';ctx.fillStyle=dot;
  for(let gx=10;gx<W;gx+=18)for(let gy=10;gy<H;gy+=18){ctx.fillRect(gx,gy,1,1)}
  if(!cur.nodes.length){ctx.fillStyle=dark?'rgba(203,213,225,.5)':'rgba(71,85,105,.5)';ctx.font='11px system-ui,sans-serif';ctx.textAlign='center';ctx.fillText('画布为空',W/2,H/2+4);ctx.textAlign='left';return}
  const sr0=stage.getBoundingClientRect();
  const vp0=[[0,0],[sr0.width,0],[sr0.width,sr0.height],[0,sr0.height]].map(([x,y])=>toWorld(sr0.left+x,sr0.top+y));
  const vx=Math.min(...vp0.map(p=>p.x)),vy=Math.min(...vp0.map(p=>p.y));
  const vw=Math.max(...vp0.map(p=>p.x))-vx,vh=Math.max(...vp0.map(p=>p.y))-vy;
  const b=bbox();
  /* 地图边界同时包含全部节点和当前视口，平移到很远时也不会只剩一片空白 */
  const pad=Math.max(24,Math.max(b.bw,b.bh)*.035);
  const x1=Math.min(b.x1,vx)-pad,y1=Math.min(b.y1,vy)-pad,x2=Math.max(b.x2,vx+vw)+pad,y2=Math.max(b.y2,vy+vh)+pad;
  const bw=Math.max(x2-x1,1),bh=Math.max(y2-y1,1),sc=Math.min((W-14)/bw,(H-14)/bh);
  const ox=(W-bw*sc)/2-x1*sc,oy=(H-bh*sc)/2-y1*sc;
  const P={};cur.nodes.forEach(n=>P[n.id]=n);
  ctx.lineWidth=1;ctx.strokeStyle=dark?'rgba(108,140,255,.36)':'rgba(71,102,190,.34)';
  cur.links.forEach(l=>{const a=P[l.from],c=P[l.to];if(!a||!c||nodeHidden(a)||nodeHidden(c))return;
    const pa=portPos(a,l.fs||'r'),pb=portPos(c,l.ts||'l');
    ctx.beginPath();ctx.moveTo(ox+pa.x*sc,oy+pa.y*sc);ctx.lineTo(ox+pb.x*sc,oy+pb.y*sc);ctx.stroke()});
  cur.nodes.forEach(n=>{if(nodeHidden(n))return;miniPaintNode18(ctx,n,ox+n.x*sc,oy+n.y*sc,Math.max(3,n.w*sc),Math.max(3,nodeH(n)*sc),dark)});
  /* 视口框：像地图上的镜头窗口，旋转时是四边形，四角带抓手 */
  ctx.save();ctx.lineJoin='round';ctx.beginPath();
  vp0.forEach((p,i)=>{const x=ox+p.x*sc,y=oy+p.y*sc;i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();
  ctx.fillStyle=dark?'rgba(108,140,255,.13)':'rgba(71,102,190,.10)';ctx.fill();
  ctx.strokeStyle=dark?'rgba(255,255,255,.92)':'rgba(15,23,42,.72)';ctx.lineWidth=2;
  ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=4;ctx.stroke();ctx.shadowBlur=0;
  vp0.forEach(p=>{const x=ox+p.x*sc,y=oy+p.y*sc;ctx.beginPath();miniRound18(ctx,x-2.5,y-2.5,5,5,1.5);ctx.fillStyle=dark?'rgba(255,255,255,.95)':'rgba(15,23,42,.85)';ctx.fill()});
  ctx.restore();
  const deg=Math.round((view.rot||0)*100)/100;
  if(deg){ctx.fillStyle=dark?'rgba(226,232,240,.7)':'rgba(30,41,59,.65)';ctx.font='9px system-ui,sans-serif';ctx.textAlign='right';ctx.fillText(deg+'°',W-10,16);ctx.textAlign='left'}
  MZ18.mini={sc,ox,oy};
}
/* 平移/缩放/拖动地图时小地图按帧重画，避免每个鼠标事件都画一遍导致卡顿 */
let miniRaf18=0;
drawMini=function(){
  if(!MZ18.panning&&!MZ18.miniDragging){drawMiniNow18();return}
  if(miniRaf18)return;
  miniRaf18=requestAnimationFrame(()=>{miniRaf18=0;drawMiniNow18()});
};
$('#miniCv').addEventListener('mousedown',e=>{
  if(e.button!==0)return;
  const g=MZ18.mini;if(!g||!cur)return;
  e.preventDefault();e.stopPropagation();
  const cv=e.target,r=cv.getBoundingClientRect(),sr=stage.getBoundingClientRect();
  const toMap=ev=>{const px=(ev.clientX-r.left)/r.width*cv.width,py=(ev.clientY-r.top)/r.height*cv.height;return{wx:(px-g.ox)/g.sc,wy:(py-g.oy)/g.sc}};
  const jump=at=>{const a=(view.rot||0)*Math.PI/180,c=Math.cos(a),si=Math.sin(a);
    view.x=sr.width/2-(at.wx*c-at.wy*si)*view.s;view.y=sr.height/2-(at.wx*si+at.wy*c)*view.s;applyView()};
  MZ18.miniDragging=true;cv.classList.add('grabbing');jump(toMap(e));
  let raf=0,last=null;const paint=()=>{raf=0;if(last)jump(last)};
  const mv=ev=>{last=toMap(ev);if(!raf)raf=requestAnimationFrame(paint)};
  const up=()=>{window.removeEventListener('mousemove',mv,true);window.removeEventListener('mouseup',up,true);window.removeEventListener('blur',up,true);
    if(raf){cancelAnimationFrame(raf);if(last)jump(last)}
    MZ18.miniDragging=false;cv.classList.remove('grabbing');
    if(cur){cur.view={x:view.x,y:view.y,s:view.s,rot:view.rot||0};save()}
  };
  window.addEventListener('mousemove',mv,true);window.addEventListener('mouseup',up,true);window.addEventListener('blur',up,true);
});

/* 小地图头部：找得到「全览」和「收起」，收起后仍保留一个轻量入口 */
const mini19=$('#mini19');
function setMiniFold19(fold){
  if(!mini19)return;
  mini19.classList.toggle('folded',!!fold);
  const b=$('#miniFold19');if(b)b.title=fold?'展开小地图':'收起小地图';
  settings().miniFolded19=!!fold;save();
  if(!fold)requestAnimationFrame(()=>drawMiniNow18());
}
if(settings().miniFolded19===true)setMiniFold19(true);
$('#miniFold19').addEventListener('click',e=>{
  e.preventDefault();e.stopPropagation();
  setMiniFold19(!mini19.classList.contains('folded'));
});
$('#miniHead19').addEventListener('click',e=>{
  if(e.target.closest('button'))return;
  if(mini19.classList.contains('folded'))setMiniFold19(false);
});
$('#miniFit19').addEventListener('click',e=>{
  e.preventDefault();e.stopPropagation();
  if(!cur)return;
  fit();
  cur.view={x:view.x,y:view.y,s:view.s,rot:view.rot||0};save();
});



/* ================= 右键菜单：常用置顶、可开关类型、导入合并、已选中时改成批量操作 ================= */
function togglePin18(type){
  const s=settings();const set=new Set(s.ctxPinned18||[]);
  set.has(type)?set.delete(type):set.add(type);
  s.ctxPinned18=[...set].filter(t=>TYPES[t]);save();
}
function openCtxAdd18(cx,cy){
  const m=$('#ctx'),s=settings();
  const hidden=new Set(s.ctxHidden18||[]);
  const pinned=(s.ctxPinned18||[]).filter(t=>TYPES[t]&&!hidden.has(t));
  const rest=Object.keys(TYPES).filter(t=>!hidden.has(t)&&!pinned.includes(t));
  const item=(k,T)=>'<div class="ctx-i ctx-type18" data-type="'+k+'" style="--c:'+T.color+'">'+svg(T.icon)+'<span>'+esc(T.name)+'</span><button class="ctx-pin18'+(pinned.includes(k)?' on':'')+'" data-pin18="'+k+'" title="设为常用 / 取消常用">★</button><small>'+k+'</small></div>';
  let h='<div class="ctx-h">在此处添加节点</div><input class="input" placeholder="搜索节点类型…">';
  h+='<div class="ctx-i" data-act="text" style="--c:#94A3B8">'+svg('text')+'<span>添加文字（可自由拖动）</span></div>';
  if(pinned.length)h+='<div class="sep"></div><div class="ctx-h">常用</div>'+pinned.map(k=>item(k,TYPES[k])).join('');
  h+='<div class="sep"></div>'+(rest.length?rest.map(k=>item(k,TYPES[k])).join(''):'<div class="ctx-h">其它节点类型都已在左侧面板关闭</div>');
  h+='<div class="sep"></div><div class="ctx-i" data-act="import">'+svg('upload')+'<span>导入文件 / 图片…</span></div>';
  h+='<div class="ctx-i" data-act="manage">'+svg('sliders')+'<span>管理右键菜单里的节点…</span></div>';
  m.innerHTML=h;placeCtx(m,cx,cy);
  const inp=$('input',m);
  if(inp){
    inp.focus();
    inp.addEventListener('input',()=>{const v=inp.value.toLowerCase();$$('.ctx-type18',m).forEach(it=>{it.style.display=it.textContent.toLowerCase().includes(v)?'':'none'})});
    inp.addEventListener('keydown',ev=>{ev.stopPropagation();if(ev.key==='Escape')closeCtx();if(ev.key==='Enter'){const it=$('.ctx-type18',m);if(it)it.click()}});
  }
  m.onclick=ev=>{
    const pin=ev.target.closest('[data-pin18]');
    if(pin){ev.preventDefault();ev.stopPropagation();togglePin18(pin.dataset.pin18);openCtxAdd18(cx,cy);return}
    const it=ev.target.closest('.ctx-i');if(!it)return;
    const w=toWorld(cx,cy);
    if(it.dataset.type){const nn=addNode(it.dataset.type,w.x-110,w.y-20);closeCtx();maybeEdit(nn);return}
    closeCtx();
    if(it.dataset.act==='text')maybeEdit(addNode('text',w.x-90,w.y-24));
    else if(it.dataset.act==='import')importAnyAt(w);
    else if(it.dataset.act==='manage')openCtxTypesManager18();
  };
}
openCtxAdd=openCtxAdd18;
function ctxTypesRows18(){
  const s=settings();
  return Object.entries(TYPES).map(([k,T])=>'<label class="ctx-type-row18"><input type="checkbox" data-ctx-type18="'+k+'" '+((s.ctxHidden18||[]).includes(k)?'':'checked')+'><span>'+esc(T.name)+'</span></label>').join('');
}
function openCtxTypesManager18(){
  const el=dialog15('mCtxTypes18','右键菜单里显示哪些节点','<p class="m-sub">取消勾选后，这种节点不再出现在右键添加菜单里；左侧节点库不受影响。带 ★ 的会排在「常用」里。</p><div class="ctx-types18">'+ctxTypesRows18()+'</div>','<button class="btn primary" data-dismiss15>完成</button>');
  el.addEventListener('change',ev=>{const cb=ev.target.closest('[data-ctx-type18]');if(!cb)return;applyCtxType18(cb.dataset.ctxType18,cb.checked)});
}
function applyCtxType18(type,on){
  const s=settings();const set=new Set(s.ctxHidden18||[]);
  on?set.delete(type):set.add(type);
  s.ctxHidden18=[...set];save();
  const row=$('#lib .ctx-types18');if(row)row.innerHTML=ctxTypesRows18();
}
const openCtxNode17=openCtxNode;
openCtxNode=function(x,y,n){
  openCtxNode17(x,y,n);
  if(!n||selSet.size>1||n.type==='flag')return;
  MZ18.ctxNodeId=n.id;
  const m=$('#ctx');if(!m)return;
  const frag=document.createElement('div');frag.className='ctx-v18';
  frag.innerHTML='<div class="sep"></div>'
    +'<div class="ctx-i" data-v18="todo">'+svg('todo')+'<span>生成待办清单（把这个节点当任务）</span></div>'
    +'<div class="ctx-i" data-v18="remind">'+svg('clock')+'<span>为这个节点设提醒…</span></div>'
    +'<div class="ctx-i" data-v18="hide">'+svg('eyeoff')+'<span>'+(n.hideIfUnlinked18?'关闭「不连线时不展示」':'不连线时不展示')+'</span></div>'
    +'<div class="ctx-i" data-v18="firstfree">'+svg('link')+'<span>'+(n.firstIncomingFree18?'恢复第一条入线接左侧':'第一条入线不强制接左侧')+'</span></div>';
  const head=$('.ctx-h',m);if(head)head.after(frag);else m.prepend(frag);
  placeCtx(m,x,y);
};
document.addEventListener('contextmenu',e=>{
  if(!cur||!hit18(e,'#stage'))return;
  if(hit18(e,'.hud,.mini,.qmenu,.modebar,.ctx,.selbar,.inkbar,.filterbar,.flagbar,.textbar'))return;
  if(hit18(e,'.node,.wire,.wire-lbl'))return;
  if(!selSet.size)return;
  e.preventDefault();e.stopImmediatePropagation();closeQ();
  const n=getNode(sel)||selNodes()[0];if(!n)return;
  openCtxNode(e.clientX,e.clientY,n);
  const m=$('#ctx');if(m&&selSet.size===1)m.insertAdjacentHTML('beforeend','<div class="sep"></div><div class="ctx-i" data-v18="addnode">'+svg('plus')+'<span>取消选择并改为添加节点</span></div>');
},true);

/* ================= 左侧面板：开关右键菜单显示的节点 ================= */
const renderLib17=renderLib;
const LIB_TIPS18={
  group:'分组框：带标题的底色分区框，用来给一片区域起个名字，不会把节点收进去，节点也不会被隐藏。',
  box:'容器：把小节点拖进来收纳。收纳只是「放在里面」，节点依然看得见、也能直接编辑。',
  file:'附件：把任意格式的文件（PDF、Word、压缩包…）放进画布，双击可用系统软件打开。',
  layers:'图层文件：导入 PSD / PSB 或多张图片后，把每一层单独拆出来用。',
  todo:'待办清单：可以新增、删除任务；连线上的对端节点也能直接当成任务勾掉。'
};
renderLib=function(){
  renderLib17();
  const sec=$('#nodeLibrarySection16');if(!sec)return;
  $$('.lib-item[data-type]',sec).forEach(it=>{const tip=LIB_TIPS18[it.dataset.type];if(tip)it.title=tip});
  if(sec.querySelector('.ctx-types18'))return;
  sec.insertAdjacentHTML('beforeend','<div class="lib-h" style="margin-top:16px">右键菜单显示哪些节点</div><div class="ctx-types18">'+ctxTypesRows18()+'</div>');
};
$('#lib').addEventListener('change',e=>{const cb=e.target.closest('[data-ctx-type18]');if(!cb)return;applyCtxType18(cb.dataset.ctxType18,cb.checked)});

/* ================= 属性面板：补充节点 / 连线的新开关 ================= */
const renderInsp17=renderInsp;
renderInsp=function(){
  renderInsp17();
  if(!cur)return;
  const el=$('#insp');if(!el)return;
  if(selLink){
    const l=cur.links.find(x=>x.id===selLink);if(!l)return;
    const box=document.createElement('div');
    box.innerHTML='<div class="field"><label>连线形状</label><select class="input" id="lShape18"><option value="curve">曲线（默认）</option><option value="straight">不弯曲的直线</option></select></div>';
    const anchor=$('#lDel',el);if(anchor)anchor.closest('.bbtn')?anchor.closest('.bbtn').before(box):el.appendChild(box);else el.appendChild(box);
    const sel=$('#lShape18',el);if(sel){sel.value=l.straight?'straight':'curve';sel.onchange=e=>{l.straight=e.target.value==='straight';pushHist();touch();renderAll()}}
    return;
  }
  const n=sel&&getNode(sel);if(!n||selSet.size!==1||n.type==='flag')return;
  const box=document.createElement('div');
  box.innerHTML='<div class="sec">连线与显示</div>'
    +'<div class="row"><span>不连线时不展示</span><div class="sw-t '+(n.hideIfUnlinked18?'on':'')+'" data-v18-set="hideIfUnlinked18"></div></div>'
    +'<div class="row"><span>第一条入线不强制接左侧</span><div class="sw-t '+(n.firstIncomingFree18?'on':'')+'" data-v18-set="firstIncomingFree18"></div></div>';
  const del=$('#iDel',el);
  if(del&&del.closest('.bbtn'))del.closest('.bbtn').before(box);else el.appendChild(box);
};

/* ================= 导入：拖入 / 粘贴文件都自动创建节点 ================= */
async function dropFilesIntoCanvas18(files,pos){
  const list=[...files];if(!list.length||!cur)return;
  const p=pos||freeSpot();let i=0;
  for(const f of list){
    try{
      const bytes=new Uint8Array(await f.arrayBuffer()),e=extOf(f.name);
      const x=p.x+i*46,y=p.y+i*40;
      if(['txt','md','markdown'].includes(e)){
        const n=addNode(e==='txt'?'note':'md',x,y);
        n.title=f.name.replace(/\.[^.]+$/,'');n.content=new TextDecoder('utf-8').decode(bytes);
      }else{
        await addFileNode({name:f.name,size:f.size,bytes,path:MZ&&MZ.pathForFile?MZ.pathForFile(f):''},x,y);
      }
      i++;
    }catch(err){toast('读取失败：'+f.name)}
  }
  pushHist();touch();renderAll();
  toast('已导入 '+list.length+' 个文件，自动创建了节点');
}
window.addEventListener('dragover',e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('application/x-mz18-layer'))e.preventDefault()},true);
window.addEventListener('drop',e=>{
  const dt=e.dataTransfer;if(!dt)return;
  const layer=dt.getData('application/x-mz18-layer');
  if(layer&&cur){
    e.preventDefault();e.stopImmediatePropagation();
    const [nodeId,idx]=layer.split(':');
    const p=hit18(e,'#stage')?toWorld(e.clientX,e.clientY):null;
    pullLayerCard18(nodeId,+idx,p?p.x-130:null,p?p.y-90:null);
    return;
  }
  if(!dt.files||!dt.files.length||!cur)return;
  if(!hit18(e,'#stage'))return;
  e.preventDefault();e.stopImmediatePropagation();
  dropFilesIntoCanvas18(dt.files,toWorld(e.clientX,e.clientY));
},true);
window.addEventListener('paste',e=>{
  if(!cur)return;
  const ae=document.activeElement;
  if(ae&&(ae.isContentEditable||/^(INPUT|TEXTAREA)$/.test(ae.tagName)))return;
  const files=[...(e.clipboardData&&e.clipboardData.files||[])];if(!files.length)return;
  e.preventDefault();dropFilesIntoCanvas18(files,freeSpot());
},true);
/* 主页：把文件直接拖到某张画布卡片上，就在那张画布里创建节点 */
const grid18=$('#grid');
grid18.addEventListener('dragover',e=>{const card=hit18(e,'.card');if(!card||!e.dataTransfer||![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();card.classList.add('drop-card18')});
grid18.addEventListener('dragleave',e=>{const card=hit18(e,'.card');if(card)card.classList.remove('drop-card18')});
grid18.addEventListener('drop',e=>{
  const card=hit18(e,'.card');if(!card||!e.dataTransfer||!e.dataTransfer.files.length)return;
  e.preventDefault();e.stopImmediatePropagation();
  const c=store.canvases.find(x=>x.id===card.dataset.id);
  if(!c||c.trashed){toast('这张画布在回收站里，先恢复');return}
  openCanvas(c.id);
  dropFilesIntoCanvas18(e.dataTransfer.files,freeSpot());
},true);

/* ================= 统一的事件入口（用 window 捕获，抢在旧监听之前） ================= */
window.addEventListener('mousedown',e=>{
  /* 空格/Alt + 左键：先于平移和节点拖动处理鼠标锚点旋转（v1.9.2） */
  if(typeof MZ19!=='undefined'&&MZ19.tryStartRotate&&MZ19.tryStartRotate(e))return;
  /* 旋转手势期间屏蔽其它鼠标操作，避免左手误触把节点拖走或开始平移 */
  if(MZ19.rotating){e.preventDefault();e.stopImmediatePropagation();return}
  /* 中键彻底空出：不旋转、不平移；在画布上只屏蔽系统自动滚动 */
  if(e.button===1&&cur&&hit18(e,'#stage')&&!e.target.closest('button,input,textarea,select,label,a,[contenteditable="true"],.hud,.mini,.qmenu,.modebar,.ctx,.selbar,.inkbar,.filterbar,.flagbar,.textbar,.panel,.drawer,.modal,.dialog,.dlg,.flyout17,.inspector,.sidebar,.tbar,.onboard,.mOnboard,.mSet,.set,.rot-hint19,.rot-dot19')){
    e.preventDefault();e.stopImmediatePropagation();return;
  }
  /* 平移工具：任意位置平移；左键拖空白仍由后面的分支处理 */
  const wantPan=(mode==='pan'&&e.button===0)&&hit18(e,'#stage');
  if(wantPan){
    e.preventDefault();
    if(cur&&!hit18(e,'.hud,.mini,.qmenu,.modebar,.ctx,.selbar,.inkbar,.filterbar,.flagbar,.textbar')){e.stopImmediatePropagation();startPan(e)}
    return;
  }
  if(!cur||e.button!==0)return;
  if(hit18(e,'.title-edit18')){e.stopImmediatePropagation();return}
  if(mode==='pan'||mode==='ink')return;
  const nodeEl=hit18(e,'#nodes .node');if(!nodeEl)return;
  const n=getNode(nodeEl.dataset.id);if(!n)return;
  const pre=hit18(e,'pre.code');
  if(n.type==='code'&&pre&&!hit18(e,'button,textarea,input')&&e.offsetX<pre.clientWidth&&e.offsetY<pre.clientHeight){
    e.preventDefault();e.stopImmediatePropagation();setSel(n.id);syncSelUI();beginEdit(n);
  }
},true);
window.addEventListener('click',e=>{
  const t=e.target;
  if(!t||typeof t.closest!=='function')return;
  const wireDel=t.closest('[data-wire-del]');
  if(wireDel&&cur){
    e.preventDefault();e.stopImmediatePropagation();
    const id=wireDel.dataset.wireDel;cur.links=cur.links.filter(l=>l.id!==id);if(selLink===id)selLink=null;
    pushHist();touch();renderAll();toast('已删除这条连线');return;
  }
  const todoDel=t.closest('[data-todo-del]');
  if(todoDel&&cur){
    e.preventDefault();e.stopImmediatePropagation();
    const nodeEl=todoDel.closest('.node'),n=nodeEl&&getNode(nodeEl.dataset.id);if(!n||!n.items)return;
    const i=+todoDel.dataset.todoDel;if(i<0||i>=n.items.length)return;
    n.items.splice(i,1);pushHist();touch();renderAll();return;
  }
  const linked=t.closest('[data-linked-toggle]');
  if(linked&&cur){
    e.preventDefault();e.stopImmediatePropagation();
    const l=cur.links.find(x=>x.id===linked.dataset.linkedToggle);if(!l)return;
    l.done18=!l.done18;pushHist();touch();renderNodes();return;
  }
  const focus=t.closest('[data-linked-focus]');
  if(focus&&cur){e.preventDefault();e.stopImmediatePropagation();focusNode(focus.dataset.linkedFocus);return}
  const edit=t.closest('[data-edit-open]');
  if(edit&&cur){
    e.preventDefault();e.stopImmediatePropagation();
    const n=getNode(edit.dataset.editOpen);if(!n)return;
    if(['todo','table'].includes(n.type)){toast(n.type==='todo'?'待办：点条目文字直接改，点 ⋯ 设置截止与提醒':'表格：直接点单元格就能改内容');return}
    if(['image','layers','file','group','box'].includes(n.type)){toast('这个节点在右侧属性面板里编辑');setSel(n.id);syncSelUI();settings().inspectorOpen=true;applyPanels();renderInsp();return}
    beginEdit(n);return;
  }
  const v18=t.closest('[data-v18]');
  if(v18&&cur){
    const n=getNode(MZ18.ctxNodeId);
    if(v18.dataset.v18==='addnode'){e.preventDefault();e.stopImmediatePropagation();setSel(null);syncSelUI();openCtxAdd(e.clientX,e.clientY);return}
    if(!n)return;
    e.preventDefault();e.stopImmediatePropagation();closeCtx();
    const a=v18.dataset.v18;
    if(a==='todo')makeTodoFromNode18(n,false);
    else if(a==='remind')makeTodoFromNode18(n,true);
    else if(a==='hide'){n.hideIfUnlinked18=!n.hideIfUnlinked18;pushHist();touch();renderAll();toast(n.hideIfUnlinked18?'没有连线时这个节点会隐藏':'已恢复显示')}
    else if(a==='firstfree'){n.firstIncomingFree18=!n.firstIncomingFree18;pushHist();touch();renderAll();toast(n.firstIncomingFree18?'这个节点的第一条入线不再强制接左侧':'已恢复默认接法')}
    return;
  }
  const set=t.closest('[data-v18-set]');
  if(set&&cur){
    e.preventDefault();e.stopImmediatePropagation();
    const n=sel&&getNode(sel);if(!n)return;
    const k=set.dataset.v18Set;n[k]=!n[k];pushHist();touch();renderAll();
  }
},true);

/* ================= 设置弹窗：补充全局开关 ================= */
const setExtra18=document.createElement('section');
setExtra18.className='settings-v18';
setExtra18.innerHTML='<div class="sec">连线与动画</div>'
  +'<div class="row"><span>所有连线都改成不弯曲的直线<small>单条连线也可以在属性面板里单独设置</small></span><div class="sw-t" data-v18-gset="straightWires18"></div></div>'
  +'<div class="row"><span>减少动画与过渡效果</span><div class="sw-t" data-v18-gset="calmMotion18"></div></div>'
  +'<div class="row"><span>首次使用向导<small>重新选择主题、默认网格与操作习惯</small></span><button class="btn sm" data-v18-open="onboard">重新打开</button></div>';
$('#mSet .m-f').before(setExtra18);
function applyGlobal18(){
  const s=settings();
  $$('[data-v18-gset]').forEach(t=>t.classList.toggle('on',!!s[t.dataset.v18Gset]));
  document.body.classList.toggle('mz18-calm',!!s.calmMotion18);
}
$('#mSet').addEventListener('click',e=>{
  const open=hit18(e,'[data-v18-open]');
  if(open){
    const c=$('#mSet [data-close]');if(c)c.click();else $('#mSet').classList.remove('on');
    if(typeof openOnboard18==='function')openOnboard18();
    return;
  }
  const t=hit18(e,'[data-v18-gset]');if(!t)return;
  const s=settings(),k=t.dataset.v18Gset;s[k]=!s[k];save();applyGlobal18();
  if(k==='straightWires18'&&cur)renderAll();
});
const openSet17=openSet;openSet=function(){openSet17();applyGlobal18()};

/* ================= AI / MCP 改动了数据：提示重新载入 ================= */
function reloadStore18(){
  if(!MZ||!MZ.load)return false;
  const r=MZ.load();
  if(!r||!r.data||!Array.isArray(r.data.canvases))return false;
  try{flushInlineHistory()}catch(e){}
  store=r.data;
  if(typeof hydrateCards==='function')hydrateCards();
  MZ15.canvasSessions.clear();MZ15.tabs=[];cur=null;selSet.clear();sel=null;selLink=null;
  $('#editor').classList.remove('on');$('#home').classList.add('on');
  applyTheme();renderHome();toast('已载入 AI 的修改');return true;
}
const extBanner18=document.createElement('div');
extBanner18.className='ext-banner18';
extBanner18.innerHTML='<span>AI / 外部工具修改了笔记数据</span><button class="btn sm primary" data-ext18="reload">重新载入</button><button class="btn sm ghost" data-ext18="dismiss">先不管</button>';
document.body.appendChild(extBanner18);
extBanner18.addEventListener('click',e=>{const b=e.target.closest('[data-ext18]');if(!b)return;extBanner18.classList.remove('on');if(b.dataset.ext18==='reload')reloadStore18()});
if(MZ&&MZ.onExternalChange)MZ.onExternalChange(()=>extBanner18.classList.add('on'));

/* ================= 启动 ================= */
applyGlobal18();syncPanHint18();renderCanvasTabs15();
if(cur){renderNodes();renderLib()}

