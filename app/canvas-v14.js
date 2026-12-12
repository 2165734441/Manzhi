/* v1.4: ports, connected-node focus, inline typography, flag bookmarks and layers. */
'use strict';

I.flag='<path d="M5 21V3m0 1c5-3 9 3 14 0v10c-5 3-9-3-14 0"/>';
I.panel='<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>';
const FLAG_COLORS=['#22C55E','#FB7185','#F59E0B','#38BDF8','#8B5CF6','#5EEAD4','#F472B6','#94A3B8'];
let inlineEditing=null,inlineHistoryTimer=null,textRange=null,textNodeId=null,flagEditorId=null,flagDraftColor='#22C55E';
const flagbar=document.createElement('div');flagbar.id='flagbar';flagbar.className='flagbar';stage.appendChild(flagbar);

function applyPanels(){
  const s=settings(),work=$('#editor .work');
  work.classList.toggle('library-open',!!s.libraryOpen);work.classList.toggle('inspector-open',!!s.inspectorOpen);
  $('#toggleInspector').classList.toggle('primary',!!s.inspectorOpen);
  $('#toggleInspector').setAttribute('aria-pressed',String(!!s.inspectorOpen));
  $$('#rail .rbtn').forEach(b=>b.classList.toggle('on',s.libraryOpen&&b.dataset.tab===libTab));
  requestAnimationFrame(()=>{if(cur){applyView();positionTextbar()}});
}
$('#toggleInspector').addEventListener('click',()=>{settings().inspectorOpen=!settings().inspectorOpen;save();applyPanels()});
$$('#mSet [data-set2]').forEach(t=>t.addEventListener('click',()=>{
  if(!['libraryOpen','inspectorOpen','showAllPorts','showLeftPort','connectionGlow','connectionFlow'].includes(t.dataset.set2))return;
  applyPanels();if(cur)renderAll();
}));

function updatePortVisibility(){
  if(!cur)return;
  const used=new Set();
  cur.links.forEach(l=>{used.add(l.from+'|'+(l.fs||'r'));used.add(l.to+'|'+(l.ts||'l'))});
  $$('.node .port',nodesEl).forEach(p=>{
    const id=p.closest('.node').dataset.id,d=p.dataset.port,connected=used.has(id+'|'+d);
    p.classList.toggle('port-connected',connected);
    p.classList.toggle('port-shown',settings().showAllPorts||d==='r'||(d==='l'&&settings().showLeftPort)||connected);
  });
}
function updateConnectedFocus(){
  if(!cur)return;
  const linked=new Set();
  cur.links.forEach(l=>{if(selSet.has(l.from)||selSet.has(l.to)){linked.add(l.from);linked.add(l.to)}});
  $$('.node',nodesEl).forEach(el=>{
    const id=el.dataset.id;
    el.classList.toggle('connected',settings().connectionGlow&&linked.has(id)&&!selSet.has(id));
    el.classList.toggle('connection-focus',settings().connectionGlow&&selSet.has(id));
  });
  $$('.wire-flow',wiresEl).forEach(el=>el.remove());
  cur.links.forEach(l=>{
    const path=$('.wire[data-id="'+l.id+'"]',wiresEl);if(!path)return;
    const active=selSet.has(l.from)||selSet.has(l.to);
    path.classList.toggle('connected',active&&settings().connectionGlow);
    path.style.setProperty('--wire-glow',l.color||'#8ea5ff');
    if(!active||!settings().connectionFlow)return;
    // The SVG direction is from -> to. Reverse the moving white band when the selected endpoint is from.
    const flow=document.createElementNS(SVGNS,'path');
    flow.setAttribute('class','wire-flow'+(selSet.has(l.from)?' to-start':''));
    flow.dataset.toward=selSet.has(l.from)?l.from:l.to;
    flow.setAttribute('d',path.getAttribute('d'));flow.setAttribute('pathLength','100');wiresEl.appendChild(flow);
  });
}
const drawWiresV13=drawWires;
drawWires=function(){drawWiresV13();updatePortVisibility();updateConnectedFocus()};
const startWireV13=startWire;
startWire=function(e,n,side){
  flushInlineHistory();hideTextbar();startWireV13(e,n,side);
  const preview=ev=>{
    $$('.port-preview',nodesEl).forEach(p=>p.classList.remove('port-preview'));
    const hit=document.elementFromPoint(ev.clientX,ev.clientY),el=hit&&hit.closest('.node');
    if(!el||el.dataset.id===n.id)return;
    const target=getNode(el.dataset.id);if(!target||target.type==='flag')return;
    const direct=hit.closest('.port'),d=direct?direct.dataset.port:nearestSide(target,toWorld(ev.clientX,ev.clientY));
    const p=$('.port[data-port="'+d+'"]',el);if(p)p.classList.add('port-preview');
  };
  const done=()=>{window.removeEventListener('mousemove',preview);window.removeEventListener('mouseup',done);$$('.port-preview',nodesEl).forEach(p=>p.classList.remove('port-preview'))};
  window.addEventListener('mousemove',preview);window.addEventListener('mouseup',done);preview(e);
};

function cleanRichHTML(html){
  const holder=document.createElement('template');holder.innerHTML=String(html||'');
  const allowed=new Set(['B','STRONG','I','EM','U','S','STRIKE','SPAN','BR','DIV','P','FONT','A']);
  const blocked=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','LINK','META','IMG','VIDEO','AUDIO']);
  const properties=['color','font-family','font-size','font-weight','font-style','text-decoration','text-align','background-color'];
  const visit=root=>[...root.childNodes].forEach(el=>{
    if(el.nodeType===Node.TEXT_NODE)return;
    if(el.nodeType!==Node.ELEMENT_NODE){el.remove();return}
    if(blocked.has(el.tagName)){el.remove();return}
    visit(el);
    if(!allowed.has(el.tagName)){el.replaceWith(...el.childNodes);return}
    const style=properties.map(p=>{const v=el.style.getPropertyValue(p);return v&&!/url\s*\(|expression|[<>]/i.test(v)?p+':'+v:''}).filter(Boolean).join(';');
    const ref=el.tagName==='A'?el.getAttribute('data-node-ref'):null,href=el.tagName==='A'?el.getAttribute('href'):null;
    const color=el.tagName==='FONT'?el.getAttribute('color'):null,face=el.tagName==='FONT'?el.getAttribute('face'):null;
    [...el.attributes].forEach(a=>el.removeAttribute(a.name));
    if(el.tagName==='A'){if(ref&&/^[\w-]{1,100}$/.test(ref)){el.dataset.nodeRef=ref;el.setAttribute('href','manzhi://node/'+ref);el.setAttribute('contenteditable','false')}else if(href&&/^https?:\/\//i.test(href)){el.setAttribute('href',href);el.setAttribute('rel','noopener')}else{el.replaceWith(...el.childNodes);return}}
    if(style)el.setAttribute('style',style);
    if(color&&/^#[0-9a-f]{3,8}$/i.test(color))el.style.color=color;
    if(face&&!/[<>;]/.test(face))el.style.fontFamily=face;
  });
  visit(holder.content);return holder.innerHTML;
}
function inlineNode(){return inlineEditing&&cur&&getNode(inlineEditing)}
function persistInline(el,history){
  const node=el&&el.closest('.node'),n=node&&cur&&getNode(node.dataset.id);if(!n)return;
  const html=cleanRichHTML(el.innerHTML),text=el.innerText.replace(/\r\n/g,'\n');
  if(n.richText===html&&n.content===text)return;
  n.content=text;n.richText=html;n.richTextPlain=text;touch();measure();drawWires();drawMini();
  clearTimeout(inlineHistoryTimer);
  if(history){pushHist();inlineHistoryTimer=null}
  else inlineHistoryTimer=setTimeout(()=>{if(cur&&getNode(n.id)===n){pushHist();inlineHistoryTimer=null}},450);
}
function flushInlineHistory(){
  const el=inlineEditing&&$('.node[data-id="'+inlineEditing+'"] .inline-edit',nodesEl);
  if(el)persistInline(el,false);
  if(inlineHistoryTimer){clearTimeout(inlineHistoryTimer);inlineHistoryTimer=null;if(cur)pushHist()}
}
const renderNodesV13=renderNodes;
renderNodes=function(){
  flushInlineHistory();renderNodesV13();
  if(!cur)return;
  cur.nodes.forEach(n=>{
    const el=$('.node[data-id="'+n.id+'"]',nodesEl);if(!el)return;
    if(n.type==='flag'){el.title=(n.title||'旗帜')+(n.content?'\n'+n.content:'')+'\n选中后滚轮改变朝向，Shift+滚轮缩放；双击编辑';return}
    if(!['note','text'].includes(n.type))return;
    const body=$('.node-b',el);if(!body)return;
    if(n.richText&&n.richTextPlain===n.content)body.innerHTML=cleanRichHTML(n.richText);else body.textContent=n.content||'';
    body.classList.add('inline-edit');body.contentEditable='true';body.spellcheck=false;
    body.dataset.placeholder='点击这里直接输入…';body.setAttribute('role','textbox');body.setAttribute('aria-multiline','true');body.setAttribute('aria-label',(n.title||'节点')+'内容');
    if(n.type==='text'){const grip=document.createElement('span');grip.className='node-drag-handle';grip.textContent='···';grip.title='拖动文字节点';el.appendChild(grip)}
  });
  measure();updatePortVisibility();updateConnectedFocus();renderFlagbar();
};
const renderLibV13=renderLib;
renderLib=function(){renderLibV13();applyPanels()};
const beginEditV13=beginEdit;
beginEdit=function(n){
  if(n.type==='flag'){openFlagEditor(n);return}
  if(n.type==='link'){openLinkEditor(n);return}
  if(!['note','text'].includes(n.type)){beginEditV13(n);return}
  const el=$('.node[data-id="'+n.id+'"] .inline-edit',nodesEl);if(!el)return;
  setSel(n.id);syncSelUI();el.focus();
  const range=document.createRange();range.selectNodeContents(el);range.collapse(false);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
};
nodesEl.addEventListener('mousedown',e=>{
  const body=e.target.closest('.inline-edit');if(!body||!cur||e.button!==0||spaceDown||mode==='pan'||mode==='ink')return;
  flushInlineHistory();const n=getNode(body.closest('.node').dataset.id);setSel(n.id);syncSelUI();e.stopPropagation();
},true);
nodesEl.addEventListener('focusin',e=>{if(e.target.classList.contains('inline-edit'))inlineEditing=e.target.closest('.node').dataset.id});
nodesEl.addEventListener('input',e=>{const el=e.target.closest('.inline-edit');if(el)persistInline(el,false)});
nodesEl.addEventListener('focusout',e=>{if(!e.target.classList.contains('inline-edit'))return;flushInlineHistory();if(!e.relatedTarget||!e.relatedTarget.closest('#textbar'))inlineEditing=null});
nodesEl.addEventListener('paste',e=>{
  if(!e.target.closest('.inline-edit'))return;e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));
});

function colorMenu(kind,label){return '<div class="color-menu"><button type="button" title="'+label+'；悬停展开颜色" aria-label="'+label+'"><span class="rainbow '+(kind==='background'?'background-rainbow':'')+'"></span></button><div class="color-popup"><span class="color-caption">'+label+'</span>'+FONT_COLORS.map(c=>'<button type="button" data-text-color="'+c+'" data-color-kind="'+kind+'" style="--swatch:'+c+'" title="'+c+'"></button>').join('')+'<input type="color" data-custom-text-color="'+kind+'" value="#6c8cff" aria-label="自定义'+label+'"></div></div>'}
const textbar=$('#textbar');
textbar.innerHTML='<select id="textFont" title="所选文字字体" aria-label="字体">'+FONTS.map(([v,label])=>'<option value="'+esc(v)+'">'+esc(label)+'</option>').join('')+'</select><input id="textSize" type="number" min="9" max="96" value="16" title="所选文字字号" aria-label="字号"><span class="tool-sep"></span><button data-text-command="bold" title="加粗 Ctrl+B"><b>B</b></button><button data-text-command="black" title="加深"><b style="font-weight:900">B⁺</b></button><button data-text-command="italic" title="斜体"><i>I</i></button><button data-text-command="underline" title="下划线"><u>U</u></button>'+colorMenu('foreground','文字颜色')+colorMenu('background','节点颜色')+'<span class="tool-sep"></span><button data-text-command="justifyLeft" title="左对齐">'+svg('alignL')+'</button><button data-text-command="justifyCenter" title="居中">'+svg('alignC')+'</button><button data-text-command="justifyRight" title="右对齐">'+svg('alignR')+'</button><button data-text-command="transparent" title="切换节点背景透明">'+svg('eye')+'</button><input id="textOpacity" type="range" min="10" max="100" value="100" title="节点透明度" aria-label="透明度">';
function hideTextbar(){textbar.classList.remove('on');textRange=null;textNodeId=null}
function selectedEditable(){
  const selection=getSelection();if(!selection.rangeCount||selection.isCollapsed)return null;
  const r=selection.getRangeAt(0),a=r.startContainer.nodeType===1?r.startContainer:r.startContainer.parentElement,b=r.endContainer.nodeType===1?r.endContainer:r.endContainer.parentElement;
  const first=a&&a.closest('.inline-edit'),last=b&&b.closest('.inline-edit');return first&&first===last?{el:first,range:r}:null;
}
function positionTextbar(){
  if(!textRange||!textbar.classList.contains('on'))return;
  const rect=textRange.getBoundingClientRect();if(!rect.width&&!rect.height)return;
  const width=textbar.offsetWidth,height=textbar.offsetHeight;
  textbar.style.left=clamp(rect.left+rect.width/2-width/2,10,innerWidth-width-10)+'px';
  textbar.style.top=clamp(rect.top-height-9,58,innerHeight-height-10)+'px';
}
document.addEventListener('selectionchange',()=>{
  const selected=selectedEditable();
  if(!selected){if(document.activeElement&&document.activeElement.closest('#textbar'))return;hideTextbar();return}
  textRange=selected.range.cloneRange();textNodeId=selected.el.closest('.node').dataset.id;
  const n=cur&&getNode(textNodeId);if(!n)return;
  textbar.classList.add('on');
  if(!document.activeElement.closest('#textbar')){
    const anchor=selected.range.startContainer.nodeType===1?selected.range.startContainer:selected.range.startContainer.parentElement;
    const computed=getComputedStyle(anchor);$('#textFont').value=n.font||'inherit';$('#textSize').value=Math.round(parseFloat(computed.fontSize))||n.fontSize||(n.type==='text'?16:13);$('#textOpacity').value=n.opacity==null?100:n.opacity;
  }
  positionTextbar();
});
function restoreTextSelection(){
  if(!textRange||!textNodeId||!cur)return null;
  const el=$('.node[data-id="'+textNodeId+'"] .inline-edit',nodesEl);if(!el||!el.contains(textRange.commonAncestorContainer))return null;
  el.focus({preventScroll:true});const s=getSelection();s.removeAllRanges();s.addRange(textRange);return el;
}
function styleSelectedText(style){
  const el=restoreTextSelection();if(!el)return;
  const range=getSelection().getRangeAt(0);if(range.collapsed)return;
  const span=document.createElement('span');Object.assign(span.style,style);span.appendChild(range.extractContents());range.insertNode(span);range.selectNodeContents(span);
  const selection=getSelection();selection.removeAllRanges();selection.addRange(range);textRange=range.cloneRange();persistInline(el,true);positionTextbar();
}
function applyTextCommand(command,value){
  const el=restoreTextSelection();if(!el)return;const n=getNode(textNodeId);
  if(command==='black'){styleSelectedText({fontWeight:'900'});return}
  if(command==='transparent'){n.bgClear=!n.bgClear;applyNodeLook(n);pushHist();touch();return}
  document.execCommand('styleWithCSS',false,true);document.execCommand(command,false,value||null);
  const s=getSelection();if(s.rangeCount)textRange=s.getRangeAt(0).cloneRange();persistInline(el,true);positionTextbar();
}
textbar.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()});
textbar.addEventListener('click',e=>{
  const button=e.target.closest('[data-text-command]');if(button){applyTextCommand(button.dataset.textCommand);return}
  const swatch=e.target.closest('[data-text-color]');if(swatch)applyTextColor(swatch.dataset.textColor,swatch.dataset.colorKind);
});
function applyTextColor(color,kind){
  if(kind==='background'){const el=restoreTextSelection();if(!el)return;const n=getNode(textNodeId);n.color=color;el.closest('.node').style.setProperty('--c',color);pushHist();touch()}
  else applyTextCommand('foreColor',color);
}
$('#textFont').addEventListener('change',e=>styleSelectedText({fontFamily:e.target.value==='inherit'?'inherit':e.target.value}));
$('#textSize').addEventListener('change',e=>styleSelectedText({fontSize:clamp(+e.target.value||16,9,96)+'px'}));
$$('[data-custom-text-color]',textbar).forEach(input=>input.addEventListener('input',e=>applyTextColor(e.target.value,input.dataset.customTextColor)));
$('#textOpacity').addEventListener('input',e=>{const n=cur&&getNode(textNodeId);if(n){n.opacity=+e.target.value;applyNodeLook(n);touch()}});
$('#textOpacity').addEventListener('change',()=>{if(cur)pushHist()});
document.addEventListener('keydown',e=>{
  if(typeof handleShortcut16==='function')return;
  const editable=document.activeElement&&document.activeElement.closest('.inline-edit');
  if(!editable)return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='b'){
    const selected=selectedEditable();if(!selected)return;e.preventDefault();e.stopImmediatePropagation();textRange=selected.range.cloneRange();textNodeId=editable.closest('.node').dataset.id;applyTextCommand(e.shiftKey?'black':'bold');
  }
},true);

function flagPreset(color){const value=settings().flagPresets[String(color).toUpperCase()];return value&&typeof value==='object'?{name:value.name||'旗帜',content:value.content||''}:{name:'旗帜',content:''}}
function flagHTML(n){return '<svg class="flag-glyph'+(n.flip?' flipped':'')+'" viewBox="0 0 32 42" aria-hidden="true"><path d="M6 39V4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M7 5C14 0 20 10 28 5V23C20 28 14 18 7 23Z" fill="currentColor"/><path d="M9 7C14 4 18 10 25 8" fill="none" stroke="white" stroke-opacity=".35" stroke-width="1.4"/></svg><span class="flag-name">'+esc(n.title||'旗帜')+'</span>'}
function resizeFlag(n,scale){scale=clamp(scale,.6,4);n.w=Math.round(TYPES.flag.w*scale);n.h=Math.round(TYPES.flag.h*scale)}
function insertFlag(color,position){
  if(!cur)return;flushInlineHistory();
  const r=stage.getBoundingClientRect(),c=String(color||TYPES.flag.color).toUpperCase(),p=flagPreset(c);
  const x=position?position.x:(r.width/2-view.x)/view.s-16,y=position?position.y:(r.height/2-view.y)/view.s-21;
  const n=mk('flag',Math.round(x),Math.round(y),{color:c,title:p.name,content:p.content,h:TYPES.flag.h,flip:false,z:maxZ()+1});
  cur.nodes.push(n);setSel(n.id);pushHist();touch();renderAll();return n;
}
$('#addFlag').addEventListener('click',()=>insertFlag(TYPES.flag.color));
function renderFlagInsertColors(){
  const custom=Object.keys(settings().flagPresets).filter(c=>/^#[0-9a-f]{6}$/i.test(c));
  $('#flagInsertColors').innerHTML=[...new Set([...FLAG_COLORS,...custom])].map(color=>'<button type="button" data-insert-flag="'+color+'" style="--flag-color:'+color+'" title="'+esc(flagPreset(color).name)+' · '+color+'">'+svg('flag')+'</button>').join('');
}
$('#flagInsertColors').addEventListener('click',e=>{const b=e.target.closest('[data-insert-flag]');if(b){e.stopPropagation();insertFlag(b.dataset.insertFlag)}});
function renderFlagbar(){
  const n=cur&&selSet.size===1&&sel&&getNode(sel);
  if(!n||n.type!=='flag'||mode==='ink'){flagbar.classList.remove('on');return}
  flagbar.classList.add('on');flagbar.innerHTML='<span class="flagbar-name">'+esc(n.title||'旗帜')+'</span><button class="btn ghost sm" data-flag-action="edit">'+svg('edit')+'编辑</button><button class="btn ghost sm" data-flag-action="minus" title="缩小">−</button><span>'+Math.round(n.w/32*100)+'%</span><button class="btn ghost sm" data-flag-action="plus" title="放大">+</button><button class="btn ghost sm" data-flag-action="flip" title="反向">'+svg('restore')+'反向</button><small>滚轮改朝向 · Shift+滚轮缩放</small>';
}
flagbar.addEventListener('mousedown',e=>e.stopPropagation());
flagbar.addEventListener('click',e=>{const b=e.target.closest('[data-flag-action]'),n=cur&&sel&&getNode(sel);if(!b||!n)return;const action=b.dataset.flagAction;if(action==='edit'){openFlagEditor(n);return}if(action==='flip')n.flip=!n.flip;else resizeFlag(n,n.w/32*(action==='plus'?1.2:1/1.2));pushHist();touch();renderAll()});
function setFlagFormColor(color,usePreset){
  flagDraftColor=String(color).toUpperCase();$('#flagCustomColor').value=flagDraftColor;
  $$('#flagColors button').forEach(b=>b.classList.toggle('on',b.dataset.flagColor===flagDraftColor));
  if(usePreset&&settings().flagPresets[flagDraftColor]){const p=flagPreset(flagDraftColor);$('#flagName').value=p.name;$('#flagContent').value=p.content}
}
function openFlagEditor(n){
  flushInlineHistory();hideTextbar();flagEditorId=n.id;$('#flagName').value=n.title||'旗帜';$('#flagContent').value=n.content||'';
  $('#flagColors').innerHTML=FLAG_COLORS.map(c=>'<button type="button" data-flag-color="'+c+'" style="--flag-color:'+c+'" title="'+c+'"></button>').join('');
  setFlagFormColor(n.color,false);$('#flagSize').value=clamp(Math.round(n.w/32*100),60,400);$('#flagSizeValue').textContent=$('#flagSize').value+'%';
  $('#flagFlip').classList.toggle('on',!!n.flip);$('#flagRemember').classList.add('on');$('#mFlag').classList.add('on');$('#flagName').focus();
}
$('#flagColors').addEventListener('click',e=>{const b=e.target.closest('[data-flag-color]');if(b)setFlagFormColor(b.dataset.flagColor,true)});
$('#flagCustomColor').addEventListener('input',e=>setFlagFormColor(e.target.value,true));
$('#flagSize').addEventListener('input',e=>$('#flagSizeValue').textContent=e.target.value+'%');
['flagFlip','flagRemember'].forEach(id=>$('#'+id).addEventListener('click',e=>e.currentTarget.classList.toggle('on')));
$('#mFlag').addEventListener('click',e=>{if(e.target.id==='mFlag'||e.target.closest('[data-close]')){$('#mFlag').classList.remove('on');flagEditorId=null}});
$('#saveFlag').addEventListener('click',()=>{
  const n=cur&&getNode(flagEditorId);if(!n)return;
  n.title=$('#flagName').value.trim()||'旗帜';n.content=$('#flagContent').value;n.color=flagDraftColor;n.flip=$('#flagFlip').classList.contains('on');resizeFlag(n,+$('#flagSize').value/100);
  if($('#flagRemember').classList.contains('on'))settings().flagPresets[n.color]={name:n.title,content:n.content};
  pushHist();touch();$('#mFlag').classList.remove('on');flagEditorId=null;renderFlagInsertColors();renderAll();
});

const renderInspV13=renderInsp;
renderInsp=function(){
  renderInspV13();renderFlagbar();if(!cur)return;
  const n=sel&&getNode(sel);if(!n||n.type!=='flag'||selSet.size!==1)return;
  $('#insp').innerHTML='<div class="sec">旗帜标记</div><div class="tip">'+esc(n.title||'旗帜')+'</div><p class="tip" style="white-space:pre-wrap;margin:12px 0">'+esc(n.content||'双击旗帜可编辑名称、颜色和内容。')+'</p><button class="btn sm" id="editFlagInspector">'+svg('edit')+'编辑旗帜</button><div class="tip" style="margin-top:15px">选中后滚轮改变左右朝向，Shift+滚轮缩放。搜索名字、内容或“绿色旗帜”等可定位。</div>';
  $('#editFlagInspector').addEventListener('click',()=>openFlagEditor(n));
};
const syncSelUIV13=syncSelUI;
syncSelUI=function(){syncSelUIV13();renderFlagbar();if(!selSet.size)hideTextbar()};
const openCanvasV13=openCanvas;
openCanvas=function(id){flushInlineHistory();hideTextbar();inlineEditing=null;openCanvasV13(id);applyPanels();setMode('select')};
const closeCanvasV13=closeCanvas;
closeCanvas=function(){flushInlineHistory();hideTextbar();flagbar.classList.remove('on');inlineEditing=null;closeCanvasV13()};
// The original listener captured its function before this add-on loaded.
$('#backBtn').removeEventListener('click',closeCanvasV13);$('#backBtn').addEventListener('click',closeCanvas);

const drawInkV13=drawInk;
drawInk=function(){
  drawInkV13();if(!cur)return;
  inkEl.style.zIndex=cur.inkTop===false?'0':'100000';inkEl.style.display=cur.inkVisible===false?'none':'';
  const b=$('#toggleInkVisible');b.innerHTML=svg(cur.inkVisible===false?'eyeoff':'eye');b.classList.toggle('on',cur.inkVisible!==false);
};
const renderInkbarV13=renderInkbar;
renderInkbar=function(){renderInkbarV13();if(!cur)return;$('#inkbar').insertAdjacentHTML('beforeend','<span class="sep"></span><button class="btn ghost sm layer-toggle" data-ink-layer="top" title="让标注显示在节点上方">'+svg('front')+(cur.inkTop===false?'标注在底层':'标注已置顶')+'</button><button class="btn ghost sm layer-toggle" data-ink-layer="visible">'+svg(cur.inkVisible===false?'eyeoff':'eye')+(cur.inkVisible===false?'显示标注':'隐藏标注')+'</button>')};
$('#inkbar').addEventListener('click',e=>{const b=e.target.closest('[data-ink-layer]');if(!b||!cur)return;if(b.dataset.inkLayer==='top')cur.inkTop=cur.inkTop===false;else cur.inkVisible=cur.inkVisible===false;touch();drawInk();renderInkbar()});
$('#toggleInkVisible').addEventListener('click',()=>{if(!cur)return;cur.inkVisible=cur.inkVisible===false;touch();drawInk();renderInkbar()});
const setModeV13=setMode;
setMode=function(m){flushInlineHistory();hideTextbar();setModeV13(m);if(cur){if(m==='ink')cur.inkVisible=true;drawInk();renderInkbar();renderFlagbar()}};
renderInkbar();

function normalizeExternalUrl(value){
  let raw=String(value||'').trim();if(!raw)return null;
  if(!/^[a-z][a-z0-9+.-]*:/i.test(raw))raw='https://'+raw;
  try{const url=new URL(raw);return ['http:','https:'].includes(url.protocol)&&url.hostname?url.href:null}catch(e){return null}
}
async function openBrowserUrl(value){
  const url=normalizeExternalUrl(value);if(!url){toast('请先填写有效的网址');return false}
  if(MZ&&MZ.openUrl){const result=await MZ.openUrl(url);if(!result||!result.ok)toast('打开浏览器失败，请检查网址');return !!(result&&result.ok)}
  window.open(url,'_blank','noopener,noreferrer');return true;
}
document.addEventListener('click',e=>{
  const anchor=e.target.closest('a[href]');if(!anchor||!anchor.closest('#nodes,#pWorld')||anchor.dataset.nodeRef||anchor.getAttribute('href').startsWith('manzhi:'))return;
  e.preventDefault();e.stopImmediatePropagation();openBrowserUrl(anchor.dataset.openUrl||anchor.getAttribute('href'));
},true);

SCOPES.push(['flag','旗帜（名称 / 内容 / 颜色）']);
const searchAllV13=searchAll;
function flagColorName(color){return ({'#22C55E':'绿色 绿','#FB7185':'红色 红','#F59E0B':'黄色 橙色 黄 橙','#38BDF8':'蓝色 蓝','#8B5CF6':'紫色 紫','#5EEAD4':'青色 青','#F472B6':'粉色 粉','#94A3B8':'灰色 灰'})[String(color).toUpperCase()]||''}
searchAll=function(q,sc){
  const seenFlags=new Set();
  const results=searchAllV13(q,sc).filter(r=>{
    if(!r.n||r.n.type!=='flag')return true;
    const key=r.c.id+'|'+r.n.id;if(seenFlags.has(key))return false;seenFlags.add(key);r.label='旗帜';return true;
  });if(!sc.flag)return results;
  const query=String(q).toLowerCase();
  store.canvases.filter(c=>!c.trashed).forEach(c=>(c.nodes||[]).filter(n=>n.type==='flag').forEach(n=>{
    const colorWords=flagColorName(n.color),colorLabel=colorWords.split(' ')[0];
    const text=['旗帜',n.title,n.content,n.color,colorWords,colorLabel+'旗帜'].join(' ');
    if(text.toLowerCase().includes(query)&&!results.some(r=>r.n&&r.n.id===n.id&&r.c.id===c.id))results.push({kind:'node',c,n,label:'旗帜',text:(n.title||'旗帜')+' · '+(n.content||flagColorName(n.color))});
  }));return results;
};
const focusNodeV13=focusNode;
focusNode=function(id){const n=cur&&getNode(id);if(n&&n.parent){const box=getNode(n.parent);if(box&&box.collapsed){box.collapsed=false;touch()}}focusNodeV13(id)};

document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){$('#mFlag').classList.remove('on');hideTextbar()}
},true);
window.addEventListener('beforeunload',flushInlineHistory);
window.addEventListener('resize',positionTextbar);
applyPanels();renderFlagInsertColors();

const linkDialog=document.createElement('div');linkDialog.className='mask';linkDialog.id='mLink';
linkDialog.innerHTML='<div class="modal mid"><div class="m-h"><b>编辑链接</b><button class="ib" data-close>'+svg('x')+'</button></div><div class="field"><label>名称</label><input class="input" id="linkName" maxlength="80"></div><div class="field"><label>网址（点击节点中的链接即可在浏览器中打开）</label><input class="input" id="linkUrl" placeholder="https://example.com"></div><div class="field"><label>显示文字</label><input class="input" id="linkText"></div><div class="m-f"><button class="btn ghost" data-close>取消</button><button class="btn primary" id="saveLink">保存</button></div></div>';document.body.appendChild(linkDialog);
let linkEditorId=null;
function openLinkEditor(n){linkEditorId=n.id;$('#linkName').value=n.title||'链接';$('#linkUrl').value=n.url==='https://'?'':n.url||'';$('#linkText').value=n.content||'';linkDialog.classList.add('on');$('#linkUrl').focus()}
linkDialog.addEventListener('click',e=>{if(e.target===linkDialog||e.target.closest('[data-close]'))linkDialog.classList.remove('on')});
$('#saveLink').addEventListener('click',()=>{const n=cur&&getNode(linkEditorId);if(!n)return;const url=normalizeExternalUrl($('#linkUrl').value);if(!url){toast('请填写有效的网址');$('#linkUrl').focus();return}n.title=$('#linkName').value.trim()||'链接';n.url=url;n.content=$('#linkText').value.trim()||n.title;pushHist();touch();linkDialog.classList.remove('on');renderAll()});
const maybeEditV13=maybeEdit;
maybeEdit=function(n){if(n&&n.type==='link'){setTimeout(()=>openLinkEditor(n),40);return}if(n&&n.type==='note'){setTimeout(()=>beginEdit(n),40);return}maybeEditV13(n)};
document.addEventListener('keydown',e=>{if(e.key==='Escape')linkDialog.classList.remove('on')},true);

// Reuse browser text layout when exporting inline spans with different fonts and colors.
function drawRichNodeText(ctx,n,nx,ny){
  const node=$('.node[data-id="'+n.id+'"]',nodesEl),body=node&&$('.inline-edit',node);if(!body)return false;
  const origin=node.getBoundingClientRect(),clip=body.getBoundingClientRect();
  ctx.save();ctx.beginPath();ctx.rect(nx+(clip.left-origin.left)/view.s,ny+(clip.top-origin.top)/view.s,clip.width/view.s,clip.height/view.s);ctx.clip();
  const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT),segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  while(walker.nextNode()){
    const text=walker.currentNode,style=getComputedStyle(text.parentElement),size=parseFloat(style.fontSize)||13;
    ctx.font=style.fontStyle+' '+style.fontWeight+' '+size+'px '+style.fontFamily;ctx.fillStyle=style.color;ctx.textBaseline='alphabetic';
    for(const part of segmenter.segment(text.nodeValue)){
      if(!part.segment.trim())continue;
      const range=document.createRange();range.setStart(text,part.index);range.setEnd(text,part.index+part.segment.length);const rect=range.getBoundingClientRect();if(!rect.width)continue;
      const x=nx+(rect.left-origin.left)/view.s,y=ny+(rect.top-origin.top)/view.s+size*.91;
      if(style.backgroundColor!=='rgba(0, 0, 0, 0)'){ctx.save();ctx.fillStyle=style.backgroundColor;ctx.fillRect(x,ny+(rect.top-origin.top)/view.s,rect.width/view.s,rect.height/view.s);ctx.restore()}
      ctx.fillText(part.segment,x,y);
      if(style.textDecorationLine.includes('underline')){ctx.save();ctx.strokeStyle=style.color;ctx.lineWidth=Math.max(1,size/16);ctx.beginPath();ctx.moveTo(x,y+2);ctx.lineTo(x+rect.width/view.s,y+2);ctx.stroke();ctx.restore()}
    }
  }
  ctx.restore();return true;
}
