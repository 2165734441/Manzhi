/* v1.6: freely rotated flags, fixed wire anchors, background and colour focus. */
'use strict';
const MZ16={outlineFrame:0,appearanceEditing:null};
I.palette='<path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 1.6-4.4 1.4 1.4 0 0 1 .9-2.5h1.5A3.5 3.5 0 0 0 21 10.5 9 9 0 0 0 12 3Z"/><circle cx="7.5" cy="10" r=".7"/><circle cx="11" cy="6.5" r=".7"/><circle cx="15.5" cy="7.5" r=".7"/>';
DEF_SET.firstIncomingLeft=false;
const angle16=value=>((Number(value)||0)%360+360)%360;
function flagAngle16(n){return angle16(n.rotation??(n.flip?180:0))}
function rotateFlag16(n,delta){n.rotation=angle16(flagAngle16(n)+delta);delete n.flip}
flagHTML=function(n){return '<svg class="flag-glyph" style="transform:rotate('+flagAngle16(n)+'deg);transform-origin:50% 50%" viewBox="0 0 32 42" aria-hidden="true"><path d="M6 39V4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M7 5C14 0 20 10 28 5V23C20 28 14 18 7 23Z" fill="currentColor"/><path d="M9 7C14 4 18 10 25 8" fill="none" stroke="white" stroke-opacity=".35" stroke-width="1.4"/></svg><span class="flag-name">'+esc(n.title||'旗帜')+'</span>'};
renderFlagbar=function(){
 const n=cur&&selSet.size===1&&getNode(sel);if(!n||n.type!=='flag'||mode==='ink'){flagbar.classList.remove('on');return}
 flagbar.classList.add('on');flagbar.innerHTML='<span class="flagbar-name">'+esc(n.title||'旗帜')+'</span><button class="btn ghost sm" data-flag-action="edit">'+svg('edit')+'编辑</button><button class="btn ghost sm" data-flag-action="minus">−</button><span>'+Math.round(n.w/32*100)+'%</span><button class="btn ghost sm" data-flag-action="plus">+</button><span class="sep"></span><button class="btn ghost sm" data-rotate16="-15" title="逆时针 15°">↶</button><label class="angle-field16"><input type="number" id="flagAngle16" value="'+flagAngle16(n)+'" step="1" aria-label="旗帜旋转角度">°</label><button class="btn ghost sm" data-rotate16="15" title="顺时针 15°">↷</button><small>滚轮旋转 · Alt 精调 · Shift 缩放</small>';
};
flagbar.addEventListener('click',e=>{const button=e.target.closest('[data-rotate16]'),n=cur&&getNode(sel);if(button&&n?.type==='flag'){e.preventDefault();e.stopImmediatePropagation();rotateFlag16(n,+button.dataset.rotate16);pushHist();touch();renderAll()}},true);
flagbar.addEventListener('change',e=>{if(e.target.id!=='flagAngle16')return;const n=getNode(sel);if(n?.type==='flag'){n.rotation=angle16(e.target.value);delete n.flip;pushHist();touch();renderAll()}});
const flagFlipRow16=$('#flagFlip').closest('.row');flagFlipRow16.hidden=true;
flagFlipRow16.insertAdjacentHTML('afterend','<div class="field"><label>旋转角度 <span id="flagRotationValue16">0°</span></label><div class="angle-editor16"><input id="flagRotationRange16" type="range" min="0" max="359" step="1"><input class="input" id="flagRotationNumber16" type="number" min="0" max="360" step="1" aria-label="旋转角度"></div><p class="tip">可绕一整圈旋转，360° 与 0° 方向相同。</p></div>');
const openFlagEditor15=openFlagEditor;openFlagEditor=function(n){openFlagEditor15(n);$('#flagRotationRange16').value=flagAngle16(n);$('#flagRotationNumber16').value=flagAngle16(n);$('#flagRotationValue16').textContent=flagAngle16(n)+'°'};
for(const id of ['flagRotationRange16','flagRotationNumber16'])$('#'+id).addEventListener('input',e=>{const a=angle16(e.target.value);$('#flagRotationValue16').textContent=a+'°';if(id==='flagRotationRange16')$('#flagRotationNumber16').value=a;else $('#flagRotationRange16').value=a});
$('#saveFlag').addEventListener('click',()=>{const n=cur&&getNode(flagEditorId);if(n){n.rotation=angle16($('#flagRotationNumber16').value);$('#flagFlip').classList.remove('on');delete n.flip}},true);

// A port remains a single fixed anchor. Lane offsets fan out the curves, never move anchors around a card.
const portPos15=portPos;portPos=function(n,side,off){const point=portPos15(n,side,0);point.lane=Number(off)||0;return point};
function wireControls16(pa,sa,pb,sb){
 const d=clamp(Math.hypot(pb.x-pa.x,pb.y-pa.y)*.42,36,280);
 const control=(p,side)=>{const direction=PDIR[side]||PDIR.r,shift=(p.lane||0)*4/3;let normal;
  if(side==='l'||side==='r')normal=[0,1];else if(side==='t'||side==='b')normal=[1,0];else{const length=Math.hypot(...direction);normal=[-direction[1]/length,direction[0]/length]}
  return{x:p.x+direction[0]*d+normal[0]*shift,y:p.y+direction[1]*d+normal[1]*shift};
 };return[control(pa,sa),control(pb,sb)];
}
gapOffsets=function(){
 const result={},groups=new Map(),gap=clamp(+settings().wireGap||0,0,60);if(!cur||!gap)return result;
 for(const l of cur.links)for(const [id,side] of [[l.from,l.fs||'r'],[l.to,l.ts||'l']]){const key=id+'|'+side;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(l.id)}
 for(const [key,ids]of groups)ids.forEach((id,i)=>{result[id+'@'+key]=i===0?0:Math.ceil(i/2)*(i%2?1:-1)*gap});return result;
};
function incomingSide16(from,target,point,explicit){
 const first=!cur.links.some(link=>link.to===target.id);if(first&&settings().firstIncomingLeft)return'l';
 if(explicit&&DIRS.includes(explicit))return explicit;
 const nearest=nearestSide(target,point),anchor=portPos(target,nearest),near=Math.hypot(anchor.x-point.x,anchor.y-point.y)*view.s<=24;
 if(near)return nearest;
 if(first){const dx=(from.x+from.w/2)-(target.x+target.w/2),dy=(from.y+nodeH(from)/2)-(target.y+nodeH(target)/2);return dy<0&&Math.abs(dy)>Math.abs(dx)*.8?'t':'l'}
 return nearest;
}
const addLink15=addLink;addLink=function(fromId,toId,sourceSide,targetSide){const from=getNode(fromId),target=getNode(toId);if(!from||!target||from.type==='flag'||target.type==='flag')return;const point={x:target.x+target.w/2,y:target.y+nodeH(target)/2};return addLink15(fromId,toId,sourceSide||'r',incomingSide16(from,target,point,targetSide))};
startWire=function(e,n,side){
 if(n.type==='flag')return;flushInlineHistory();hideTextbar();const temp=document.createElementNS(SVGNS,'path');temp.setAttribute('class','wire tmp');wiresEl.appendChild(temp);const start=portPos(n,side);let hot=null,choice=null;
 function clear(){hot?.classList.remove('drop-target');$$('.port-preview',nodesEl).forEach(p=>p.classList.remove('port-preview'));hot=null;choice=null}
 function move(ev){clear();const point=toWorld(ev.clientX,ev.clientY),hit=document.elementFromPoint(ev.clientX,ev.clientY),node=hit?.closest('.node');
  if(node&&node.dataset.id!==n.id){const target=getNode(node.dataset.id);if(target&&target.type!=='flag'){const selected=incomingSide16(n,target,point,hit.closest('.port')?.dataset.port);hot=node;choice={target,side:selected};hot.classList.add('drop-target');$('.port[data-port="'+selected+'"]',hot)?.classList.add('port-preview')}}
  setPath(temp,start,side,choice?portPos(choice.target,choice.side):point,choice?.side||freeSide(start,point));
 }
 function up(ev){move(ev);const selected=choice;window.removeEventListener('mousemove',move);window.removeEventListener('mouseup',up);clear();temp.remove();
  if(selected){addLink(n.id,selected.target.id,side,selected.side);return}
  const hit=document.elementFromPoint(ev.clientX,ev.clientY);if(hit?.closest('.node'))return;const point=toWorld(ev.clientX,ev.clientY),rect=stage.getBoundingClientRect();openQ(ev.clientX-rect.left,ev.clientY-rect.top,point,(_type,target)=>{if(target)addLink(n.id,target.id,side,incomingSide16(n,target,{x:target.x+target.w/2,y:target.y+nodeH(target)/2}))});
 }
 move(e);window.addEventListener('mousemove',move);window.addEventListener('mouseup',up);
};
applyGapUI=function(){const gap=clamp(+settings().wireGap||0,0,60);$('#setGap').value=gap;$('#setGapV').textContent=gap+' px';$('#gapNum').textContent=gap;$('#gapT1').textContent=gap+'px';$('#gapSvg').setAttribute('viewBox','0 -24 260 144');$('#gapSvg').style.setProperty('--gap','0');$$('#gapSvg .gw').forEach((group,i)=>{const lane=(i-1)*gap;group.style.transform='none';$('.gpath',group).setAttribute('d',wirePath({x:72,y:48,lane},'r',{x:186,y:48,lane},'l'))});$('#gapM1').setAttribute('x1',129);$('#gapM1').setAttribute('x2',129);$('#gapM1').setAttribute('y1',48-gap);$('#gapM1').setAttribute('y2',48)};
const firstLeftSetting16=document.createElement('div');firstLeftSetting16.className='row';firstLeftSetting16.innerHTML='<span>第一条入线固定接在左侧<small>开启后，每个节点的第一条入线都使用左侧中点，后续仍可从八个方向连接。</small></span><input id="firstIncomingLeft16" type="checkbox" aria-label="第一条入线固定左侧">';$('#setGap').closest('.field').before(firstLeftSetting16);$('#firstIncomingLeft16').onchange=e=>{settings().firstIncomingLeft=e.target.checked;save()};

function nodeBackground16(n){return n.bgClear?0:clamp(n.bgOpacity??100,0,100)}
function decorateNode16(n,el){
 const bg=nodeBackground16(n);el.style.setProperty('--bg-opacity16',bg);el.style.setProperty('--node-opacity16',clamp(n.opacity??100,0,100)/100);el.classList.toggle('surface-clear16',bg===0);const colors=filterColors16();el.classList.toggle('color-match16',colors.length>0&&colors.includes(String(n.color).toUpperCase())&&nodeHit(n));
 if(n.type==='flag')el.title=(n.title||'旗帜')+' · '+flagAngle16(n)+'°\n滚轮 360° 旋转，Alt 精调，Shift 缩放；双击编辑';
}
const applyNodeLook15=applyNodeLook;applyNodeLook=function(n){applyNodeLook15(n);const el=$('.node[data-id="'+n.id+'"]',nodesEl);if(el)decorateNode16(n,el)};
const renderNodes15=renderNodes;renderNodes=function(){renderNodes15();if(!cur)return;for(const n of cur.nodes){const el=$('.node[data-id="'+n.id+'"]',nodesEl);if(el)decorateNode16(n,el)}renderOutline16()};
const renderInsp15=renderInsp;renderInsp=function(){renderInsp15();if(!cur)return;const n=getNode(sel);if(!n||selSet.size!==1)return;
 if(n.type==='flag'){const tip=$('.tip:last-child',$('#insp'));if(tip)tip.textContent='选中后滚轮绕一整圈旋转；Alt+滚轮每次 1°，Shift+滚轮缩放。也可在上方输入任意角度。';return}
 const overall=$('#iOp');if(overall){overall.min='0';overall.step='1';overall.closest('.field').querySelector('label').firstChild.textContent='整体不透明度 ';overall.closest('.field').insertAdjacentHTML('afterend','<div class="field"><label>背景不透明度 <span id="bgOpacityValue16">'+nodeBackground16(n)+'%</span></label><input type="range" id="bgOpacity16" min="0" max="100" step="1" value="'+nodeBackground16(n)+'"><div class="tip">0% 为纯透明背景，文字仍清晰可见。</div></div>');$('#bgOpacity16').oninput=e=>{n.bgOpacity=+e.target.value;n.bgClear=n.bgOpacity===0;$('#bgOpacityValue16').textContent=n.bgOpacity+'%';const toggle=$('[data-set3="bgClear"]');toggle?.classList.toggle('on',n.bgClear);touch();applyNodeLook(n)};$('#bgOpacity16').onchange=()=>{pushHist();renderAll()}}
};
$('#insp').addEventListener('click',e=>{if(!e.target.closest('[data-set3="bgClear"]'))return;const n=getNode(sel);if(n&&n.bgClear&&n.bgOpacity===0)n.bgOpacity=100},true);
const applyTextCommand15b=applyTextCommand;applyTextCommand=function(command,value){if(command==='transparent'){const n=cur&&getNode(textNodeId);if(n&&n.bgClear&&n.bgOpacity===0)n.bgOpacity=100}return applyTextCommand15b(command,value)};
$('#textOpacity').min='0';$('#textOpacity').title='整体不透明度（可到 0%）';

function filterColors16(){const f=filterOn;return[...new Set([...(Array.isArray(f?.colors)?f.colors:[]),...(f?.color?[f.color]:[])].map(c=>String(c).toUpperCase()))]}
const nodeHit15=nodeHit;nodeHit=function(n){if(!nodeHit15(n))return false;const colors=filterColors16();return !colors.length||colors.includes(String(n.color).toUpperCase())};
applyFilterBar=function(){
 const bar=$('#filterbar');if(!cur||!filterOn){bar.classList.remove('on');bar.innerHTML='';return}bar.classList.add('on');const colors=[...new Set([...cur.nodes.map(n=>String(n.color).toUpperCase()),...filterColors16()])],selected=filterColors16();
 bar.innerHTML='<span class="filter-title16">颜色高亮 · '+cur.nodes.filter(nodeHit).length+' / '+cur.nodes.length+'</span>'+colors.map(c=>'<button class="fchip '+(selected.includes(c)?'on':'')+'" data-filter-color16="'+esc(c)+'" title="'+esc(c)+'"><i style="background:'+esc(c)+'"></i>'+cur.nodes.filter(n=>String(n.color).toUpperCase()===c).length+'</button>').join('')+'<label class="filter-custom16" title="选择其他颜色"><input type="color" id="filterCustom16" value="#6c8cff"></label>'+[...new Set(cur.nodes.map(n=>n.type))].map(type=>'<button class="fchip '+(filterOn.type===type?'on':'')+'" data-filter-type16="'+type+'">'+esc(TYPES[type]?.name||type)+'</button>').join('')+[...new Set(cur.nodes.flatMap(n=>n.tags||[]))].map(tag=>'<button class="fchip '+(filterOn.tag===tag?'on':'')+'" data-filter-tag16="'+esc(tag)+'">#'+esc(tag)+'</button>').join('')+'<button class="fchip" data-filter-clear16>清除</button>';
 $('#filterCustom16').onchange=e=>toggleFilterColor16(e.target.value);
};
function toggleFilterColor16(color){filterOn??={};const colors=filterColors16(),value=String(color).toUpperCase();delete filterOn.color;filterOn.colors=colors.includes(value)?colors.filter(c=>c!==value):[...colors,value];renderAll()}
$('#filterbar').addEventListener('click',e=>{const color=e.target.closest('[data-filter-color16]'),type=e.target.closest('[data-filter-type16]'),tag=e.target.closest('[data-filter-tag16]'),clear=e.target.closest('[data-filter-clear16]');if(!color&&!type&&!tag&&!clear){if(e.target.closest('.filter-custom16'))e.stopImmediatePropagation();return}e.preventDefault();e.stopImmediatePropagation();if(color)toggleFilterColor16(color.dataset.filterColor16);else if(clear){filterOn=null;renderAll()}else{const key=type?'type':'tag',value=type?type.dataset.filterType16:tag.dataset.filterTag16;if(filterOn[key]===value)delete filterOn[key];else filterOn[key]=value;renderAll()}},true);

const CANVAS_STYLES16={dots:'点阵',grid:'方格',ruled:'横线',cross:'十字',solid:'纯色'};
function canvasAppearance16(){const fallback=settings().defaultCanvasAppearance||{style:store.grid===false?'solid':'dots',color:store.theme==='light'?'#F6F8FC':'#0A0D13'},appearance=cur?.appearance||fallback;return{style:CANVAS_STYLES16[appearance.style]?appearance.style:'dots',color:/^#[0-9a-f]{6}$/i.test(appearance.color)?appearance.color:(store.theme==='light'?'#F6F8FC':'#0A0D13')}}
function applyCanvasAppearance16(){const a=canvasAppearance16(),g=28*view.s,big=g*5,line='color-mix(in srgb,'+(store.theme==='light'?'#506079':'#91a5c7')+' 15%,transparent)';stage.dataset.canvasStyle=a.style;stage.style.backgroundColor=a.color;stage.style.backgroundPosition=Array(4).fill(view.x+'px '+view.y+'px').join(',');stage.style.backgroundSize=Array(4).fill(g+'px '+g+'px').join(',');
 if(a.style==='solid')stage.style.backgroundImage='none';else if(a.style==='grid')stage.style.backgroundImage='linear-gradient('+line+' 1px,transparent 1px),linear-gradient(90deg,'+line+' 1px,transparent 1px)';else if(a.style==='ruled')stage.style.backgroundImage='linear-gradient('+line+' 1px,transparent 1px)';else if(a.style==='cross'){const pattern='<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><path d="M10 14h8m-4-4v8" stroke="'+(store.theme==='light'?'#506079':'#91a5c7')+'" stroke-opacity=".25" fill="none" stroke-width="1"/></svg>';stage.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(pattern)+'")';stage.style.backgroundSize=g+'px '+g+'px'}else{stage.style.backgroundImage='radial-gradient(circle,var(--dot) 1.2px,transparent 1.7px),radial-gradient(circle,var(--dot2) 1.7px,transparent 2.3px)';stage.style.backgroundSize=g+'px '+g+'px,'+big+'px '+big+'px'}
}
const applyView15=applyView;applyView=function(){applyView15();applyCanvasAppearance16()};
function updateCanvasAppearance16(style,color,commit=false){const a=canvasAppearance16();const value={style:style||a.style,color:color||a.color};if(cur){cur.appearance=value;if(commit)pushHist();touch()}else{settings().defaultCanvasAppearance=value;save()}applyCanvasAppearance16()}
function appearanceControls16(prefix){const a=canvasAppearance16();return'<div class="appearance-controls16"><label>图案<select class="input" id="'+prefix+'Style">'+Object.entries(CANVAS_STYLES16).map(([key,name])=>'<option value="'+key+'" '+(a.style===key?'selected':'')+'>'+name+'</option>').join('')+'</select></label><label>底色<input type="color" id="'+prefix+'Color" value="'+a.color+'"></label></div><div class="canvas-presets16">'+[['#0B1426','蓝黑纯色'],['#0A0D13','深黑'],['#111827','夜蓝'],['#F6F8FC','浅白'],['#F5F0E6','纸色']].map(([color,name])=>'<button data-canvas-preset16="'+color+'" style="--preset:'+color+'">'+name+'</button>').join('')+'</div>'}
function bindAppearance16(el,prefix){$('#'+prefix+'Style',el).onchange=e=>updateCanvasAppearance16(e.target.value,null,true);$('#'+prefix+'Color',el).oninput=e=>updateCanvasAppearance16(null,e.target.value);$('#'+prefix+'Color',el).onchange=()=>{if(cur)pushHist()};el.addEventListener('click',e=>{const preset=e.target.closest('[data-canvas-preset16]');if(preset){updateCanvasAppearance16('solid',preset.dataset.canvasPreset16,true);$('#'+prefix+'Style',el).value='solid';$('#'+prefix+'Color',el).value=preset.dataset.canvasPreset16}})}
function openCanvasStyle16(){const el=dialog15('mCanvasStyle16','画布样式',appearanceControls16('canvas16')+'<p class="m-sub">打开画布时仅修改当前画布；在主页设置的样式用于新画布。纯色不显示任何点或网格。</p>','<button class="btn primary" data-dismiss15>完成</button>');bindAppearance16(el,'canvas16')}
const styleMenu16=document.createElement('button');styleMenu16.innerHTML=svg('palette')+'画布样式';styleMenu16.onclick=()=>{workbench15.classList.remove('open');openCanvasStyle16()};$('.workbench-menu15').prepend(styleMenu16);
const settingsAppearance16=document.createElement('section');settingsAppearance16.className='settings-appearance16';$('#mSet .m-f').before(settingsAppearance16);
const openSet15=openSet;openSet=function(){openSet15();$('#firstIncomingLeft16').checked=!!settings().firstIncomingLeft;settingsAppearance16.innerHTML='<div class="sec">画布样式</div>'+appearanceControls16('setCanvas16');bindAppearance16(settingsAppearance16,'setCanvas16');const grid=$('[data-set2="grid"]');grid?.classList.toggle('on',canvasAppearance16().style!=='solid')};
for(const id of ['setBtn','setBtn2']){$('#'+id).removeEventListener('click',openSet15);$('#'+id).addEventListener('click',()=>openSet())}
document.addEventListener('click',e=>{const toggle=e.target.closest('[data-set2="grid"],[data-set="grid"]');if(!toggle)return;e.preventDefault();e.stopImmediatePropagation();const a=canvasAppearance16(),style=a.style==='solid'?'dots':'solid';updateCanvasAppearance16(style,null,true);toggle.classList.toggle('on',style!=='solid');store.grid=style!=='solid';save()},true);

// The outline is always above the node library, in the same left panel.
const railOrder16=['outline','nodes','help'];railOrder16.forEach(key=>{const button=$('#rail [data-tab="'+key+'"]');if(button)$('#rail').appendChild(button)});
renderLib=function(){
 if(libTab==='help'){renderShortcutPanel16();applyPanels();return}
 const el=$('#lib');el.classList.add('stacked-library16');el.innerHTML='<section id="outlineSection16"><div class="lib-h">大纲 <span id="outlineCount16"></span></div><div id="outlineItems16"></div></section><section id="nodeLibrarySection16"><div class="lib-h">节点库 · 点击或拖入画布</div>'+Object.entries(TYPES).map(([key,type])=>'<div class="lib-item" draggable="true" data-type="'+key+'" style="--c:'+type.color+'">'+svg(type.icon)+'<span>'+esc(type.name)+'</span></div>').join('')+'</section>';renderOutline16();applyPanels();
};
function renderOutline16(){const list=$('#outlineItems16');if(!list)return;$('#outlineCount16').textContent='· '+(cur?.nodes.length||0);list.innerHTML=cur?.nodes.length?cur.nodes.map(n=>'<div class="ol-item '+(selSet.has(n.id)?'active16':'')+'" data-id="'+n.id+'"><span class="dot" style="background:'+n.color+'"></span><span>'+esc(n.title||TYPES[n.type]?.name||'节点')+'</span></div>').join(''):'<div class="tip">还没有节点</div>'}
const touch15b=touch;touch=function(){touch15b();if(!MZ16.outlineFrame)MZ16.outlineFrame=requestAnimationFrame(()=>{MZ16.outlineFrame=0;renderOutline16()})};
const bBox15=bbox;bbox=function(){const result=bBox15();for(const n of cur.nodes){if(n.type!=='flag')continue;const radians=flagAngle16(n)*Math.PI/180,w=n.w,h=nodeH(n),rw=Math.abs(w*Math.cos(radians))+Math.abs(h*Math.sin(radians)),rh=Math.abs(w*Math.sin(radians))+Math.abs(h*Math.cos(radians)),cx=n.x+w/2,cy=n.y+h/2;result.x1=Math.min(result.x1,cx-rw/2);result.y1=Math.min(result.y1,cy-rh/2);result.x2=Math.max(result.x2,cx+rw/2);result.y2=Math.max(result.y2,cy+rh/2)}result.bw=result.x2-result.x1;result.bh=result.y2-result.y1;return result};
settings();if(cur)renderAll();
