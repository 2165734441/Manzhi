/* v1.5. Shared content is independent from placement geometry. */
'use strict';
const MZ15={version:5,syncing:false,baselines:new Map(),canvasSessions:new Map(),tabs:[],activeDoc:null,docTabs:[],drafts:new Map(),mediaJobs:new Map()};
const CARD_FIELDS=['type','title','content','richText','richTextPlain','items','rows','sum','url','asset','assetRaw','file','img','layers','cw','ch','references','source','pdfAnnotations','pdfText','ocr','tags'];
const clone15=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
function cardFields(n){const out={};for(const field of CARD_FIELDS)if(n[field]!==undefined)out[field]=clone15(n[field]);return out}
function applyCardFields(n,fields){for(const field of CARD_FIELDS){if(fields[field]===undefined)delete n[field];else n[field]=clone15(fields[field])}}
function ensureV15(){
 const uiDefaults={theme:'dark',view:'grid',sort:'updated',filter:'all',wheelInvert:false,snap:false,grid:true};for(const [key,value]of Object.entries(uiDefaults))if(store[key]===undefined)store[key]=value;
 if(!store.cards||Array.isArray(store.cards)||typeof store.cards!=='object')store.cards={};
 settings().searchScopes.assetText??=true;settings().autoBackup??=true;
 store.schemaVersion=5;
 for(const c of store.canvases||[]){c.nodes??=[];c.links??=[];c.name??='未命名画布';c.created??=Date.now();c.updated??=c.created;for(const n of c.nodes)if(n.type==='todo'){n.items??=[];for(const item of n.items){item.id??=uid();item.priority??='normal'}}}
}
function hydrateCards(){
 ensureV15();MZ15.baselines.clear();
 for(const c of store.canvases)for(const n of c.nodes){
  if(n.cardId){const card=store.cards[n.cardId];if(card)applyCardFields(n,card);else store.cards[n.cardId]={id:n.cardId,...cardFields(n)};MZ15.baselines.set(n.id,JSON.stringify(cardFields(n)))}
 }
}
function syncSharedCards(){
 if(MZ15.syncing)return;MZ15.syncing=true;
 try{
  ensureV15();const changes=new Map();
  for(const c of store.canvases)for(const n of c.nodes){
   if(!n.cardId)continue;const fields=cardFields(n),json=JSON.stringify(fields),before=MZ15.baselines.get(n.id);
   if(before!==undefined&&before!==json)changes.set(n.cardId,fields);
   if(!store.cards[n.cardId])store.cards[n.cardId]={id:n.cardId,...fields};
  }
  for(const [id,fields] of changes)store.cards[id]={id,...fields,updated:Date.now()};
  for(const c of store.canvases)for(const n of c.nodes)if(n.cardId){const fields=store.cards[n.cardId],json=JSON.stringify(cardFields(fields));if(JSON.stringify(cardFields(n))!==json)applyCardFields(n,fields);MZ15.baselines.set(n.id,json)}
 }finally{MZ15.syncing=false}
}
function allCards15(){
 ensureV15();const found=new Map();
 for(const c of store.canvases){if(c.trashed)continue;for(const n of c.nodes){if(['group','box','flag'].includes(n.type))continue;const key=n.cardId||n.id;
  if(!found.has(key))found.set(key,{id:key,n,c,locations:[]});found.get(key).locations.push({c,n});
 }}
 for(const [id,card] of Object.entries(store.cards))if(!found.has(id))found.set(id,{id,n:card,c:null,locations:[]});
 return [...found.values()];
}
function locate15(id,canvasId){
 const canvases=store.canvases.filter(c=>!c.trashed).sort((a,b)=>(b.id===canvasId?1:0)-(a.id===canvasId?1:0));
 for(const c of canvases){const n=c.nodes.find(n=>n.id===id);if(n)return{id:n.cardId||n.id,n,c}}
 for(const c of canvases){const n=c.nodes.find(n=>n.cardId===id);if(n)return{id,n,c}}
 return store.cards&&store.cards[id]?{id,n:store.cards[id],c:null}:null;
}
function referenceIds15(n){
 const ids=new Set();const t=document.createElement('template');t.innerHTML=cleanRichHTML(n.richText||'');
 t.content.querySelectorAll('[data-node-ref]').forEach(a=>ids.add(a.dataset.nodeRef));
 for(const match of String(n.content||'').matchAll(/\[\[([\w-]{1,100})(?:\|[^\]]*)?\]\]/g))ids.add(match[1]);
 if(n.source?.kind==='pdf')ids.add(n.source.cardId||n.source.nodeId);
 return [...ids].filter(Boolean);
}
function backlinks15(target){
 const location=locate15(target),key=location?.id||target;
 return allCards15().filter(r=>r.id!==key&&referenceIds15(r.n).some(id=>(locate15(id)?.id||id)===key));
}
function referenceHTML15(id,label){return '<a class="node-reference" data-node-ref="'+esc(id)+'" href="manzhi://node/'+encodeURIComponent(id)+'" contenteditable="false">↗ '+esc(label||locate15(id)?.n.title||'未找到的笔记')+'</a>'}
function navigate15(id,canvasId){
 const location=locate15(id,canvasId);if(!location){toast('引用的笔记已删除或不在当前资料库中');return false}
 if(location.c){openCanvas(location.c.id);focusNode(location.n.id);return true}
 if(typeof openLongEditor15==='function')openLongEditor15(location.id);return true;
}
function sharePlacement15(id,canvasId,independent=false){
 flushInlineHistory();syncSharedCards();const source=locate15(id),target=store.canvases.find(c=>c.id===canvasId&&!c.trashed);
 if(!source||!target)throw Error('找不到笔记或目标画布');
 const key=source.n.cardId||source.id;
 if(!independent){source.n.cardId=key;store.cards[key]={id:key,...cardFields(source.n)};MZ15.baselines.set(source.n.id,JSON.stringify(cardFields(source.n)))}
 const geometry={w:source.n.w||TYPES[source.n.type]?.w||280,color:source.n.color||TYPES[source.n.type]?.color||'#6C8CFF'};
 openCanvas(target.id);const spot=freeSpot();const n={id:uid(),...cardFields(source.n),...geometry,x:spot.x,y:spot.y,z:maxZ()+1};
 if(!independent){n.cardId=key;MZ15.baselines.set(n.id,JSON.stringify(cardFields(n)))}
 target.nodes.push(n);setSel(n.id);pushHist();touch();renderAll();focusNode(n.id);return n;
}
function unlinkPlacement15(n){if(!n?.cardId)return;delete n.cardId;MZ15.baselines.delete(n.id);pushHist();touch();renderAll();toast('已转为独立副本，后续修改只影响当前节点')}
const touch14=touch,pushHist14=pushHist,renderNodes14=renderNodes,pasteClip14=pasteClip,openCanvas14=openCanvas,closeCanvas14=closeCanvas;
touch=function(){syncSharedCards();touch14();if(typeof refreshDocumentCopies15==='function')refreshDocumentCopies15()};
pushHist=function(){syncSharedCards();pushHist14()};
pasteClip=function(){if(clip?.nodes)for(const n of clip.nodes)delete n.cardId;pasteClip14()};
function rememberCanvas15(){if(!cur)return;flushInlineHistory();cur.view={...view};MZ15.canvasSessions.set(cur.id,{hist:hist.slice(),hi,sel:[...selSet],primary:sel})}
openCanvas=function(id){
 const next=store.canvases.find(c=>c.id===id&&!c.trashed);if(!next)return;
 if(cur?.id===id){if(!MZ15.tabs.includes(id))MZ15.tabs.push(id);renderCanvasTabs15();return}
 rememberCanvas15();syncSharedCards();openCanvas14(id);
 const state=MZ15.canvasSessions.get(id);if(state){hist.splice(0,hist.length,...state.hist);hi=state.hi;setSelMany(state.sel,state.primary);syncSelUI()}
 if(!MZ15.tabs.includes(id))MZ15.tabs.push(id);renderCanvasTabs15();
};
closeCanvas=function(){rememberCanvas15();closeCanvas14();renderCanvasTabs15()};
const canvasTabs15=document.createElement('div');canvasTabs15.id='canvasTabs15';canvasTabs15.className='canvas-tabs15';$('#editor .work').before(canvasTabs15);
function renderCanvasTabs15(){
 MZ15.tabs=MZ15.tabs.filter(id=>store.canvases.some(c=>c.id===id&&!c.trashed));
 canvasTabs15.innerHTML=MZ15.tabs.map(id=>{const c=store.canvases.find(c=>c.id===id);return '<div class="canvas-tab15 '+(cur?.id===id?'active':'')+'"><button data-canvas-tab="'+id+'">'+svg('grid')+esc(c.name)+'</button><button data-close-canvas-tab="'+id+'" title="关闭标签">×</button></div>'}).join('');
}
canvasTabs15.addEventListener('click',e=>{const close=e.target.closest('[data-close-canvas-tab]'),tab=e.target.closest('[data-canvas-tab]');if(close){const id=close.dataset.closeCanvasTab;MZ15.tabs=MZ15.tabs.filter(t=>t!==id);if(cur?.id===id){if(MZ15.tabs.length)openCanvas(MZ15.tabs.at(-1));else closeCanvas()}renderCanvasTabs15()}else if(tab)openCanvas(tab.dataset.canvasTab)});
renderNodes=function(){
 syncSharedCards();if(typeof hiddenBranches15==='function'){MZ15.hiddenBranches=hiddenBranches15();MZ15.hiddenCanvas=cur}renderNodes14();if(!cur)return;
 for(const n of cur.nodes){const el=$('.node[data-id="'+n.id+'"]',nodesEl);if(!el)continue;
  if(n.cardId){el.classList.add('shared-card');const badge=document.createElement('span');badge.className='shared-badge15';badge.title='共享卡片：内容同步，位置和大小独立';badge.textContent='共享';el.appendChild(badge)}
  if(!['flag','group','box'].includes(n.type)){
   const tools=document.createElement('div');tools.className='node-tools15';tools.innerHTML='<button data-long-open="'+n.id+'" title="展开编辑 / 阅读">'+svg('expand')+'</button><button data-relations-open="'+n.id+'" title="引用与反向链接">'+svg('url')+'</button>';el.appendChild(tools);
  }
  if(n.source?.kind==='pdf'){const footer=document.createElement('button');footer.className='source-link15';footer.dataset.pdfSource=n.id;footer.textContent='↗ '+(n.source.name||'原 PDF')+' · 第 '+n.source.page+' 页';el.appendChild(footer)}
 }
 $$('a[data-node-ref]',nodesEl).forEach(a=>{a.classList.toggle('missing',!locate15(a.dataset.nodeRef));a.title='点击定位笔记；按住 Ctrl/Cmd 可在编辑中跳转'});
 if(typeof decorateMindmap15==='function')decorateMindmap15();
};
document.addEventListener('click',e=>{
 const ref=e.target.closest('[data-node-ref]');if(ref){e.preventDefault();e.stopImmediatePropagation();navigate15(ref.dataset.nodeRef);return}
 const long=e.target.closest('[data-long-open]'),relation=e.target.closest('[data-relations-open]'),source=e.target.closest('[data-pdf-source]');
 if(long||relation||source){e.preventDefault();e.stopImmediatePropagation();if(long)openLongEditor15(long.dataset.longOpen);if(relation)openRelations15(relation.dataset.relationsOpen);if(source)openPdfSource15(getNode(source.dataset.pdfSource))}
},true);
const md14=md;md=function(src){return md14(src).replace(/\[\[([\w-]{1,100})(?:\|([^\]]*))?\]\]/g,(_all,id,label)=>referenceHTML15(id,label?label.replace(/&amp;/g,'&'):undefined))};
const openCtxNode14=openCtxNode;
openCtxNode=function(x,y,n){
 openCtxNode14(x,y,n);if(selSet.size>1||['box','group','flag'].includes(n.type))return;
 const rows=[['long','expand','展开编辑 / 阅读'],['relations','url','引用与反向链接'],['reuse','copy','在其他画布复用…']];
 if(n.cardId)rows.push(['unlink','unlock','转为独立副本']);
 if(n.type==='image'||n.type==='file')rows.push(['index','search','识别文字 / 建立搜索索引']);
 const fragment=document.createElement('div');fragment.className='ctx-v15';fragment.innerHTML='<div class="sep"></div>'+rows.map(([action,icon,label])=>'<div class="ctx-i" data-v15="'+action+'">'+svg(icon)+'<span>'+label+'</span></div>').join('');$('#ctx .ctx-h').after(fragment);
 fragment.addEventListener('click',e=>{const item=e.target.closest('[data-v15]');if(!item)return;e.preventDefault();e.stopPropagation();closeCtx();const action=item.dataset.v15;if(action==='long')openLongEditor15(n.id);if(action==='relations')openRelations15(n.id);if(action==='reuse')openReuse15(n.id);if(action==='unlink')unlinkPlacement15(n);if(action==='index')indexNode15(n.id).catch(error=>toast(error.message))});placeCtx($('#ctx'),x,y);
};
// Saving reports disk errors instead of displaying a false success state.
let saveFailure15=false;
function saveNow15(){
 if(MZ15.restoring)return false;
 syncSharedCards();const json=JSON.stringify(store);let ok=true;
 try{localStorage.setItem(LS,json)}catch(error){if(!MZ?.save&&!fsHandle)ok=false}
 if(MZ?.save){try{ok=MZ.save(json)!==false}catch(error){ok=false}}
 else if(fsHandle)writeVault();
 if(!ok){if(!saveFailure15)toast('保存失败：请检查数据目录是否可写、磁盘是否已满');saveFailure15=true;$('#saved').textContent='保存失败，请检查数据目录';$('#saved').classList.add('save-error15')}
 else{saveFailure15=false;$('#saved').classList.remove('save-error15')}
 return ok;
}
persistNow=saveNow15;
save=function(){syncSharedCards();clearTimeout(saveT);saveT=setTimeout(saveNow15,250)};
savedLabel=function(){return saveFailure15?'保存失败，请检查数据目录':((MZ&&MZ.save)||fsHandle?'已保存到文件夹':'已保存 · 浏览器')};
ensureV15();hydrateCards();
if(MZ?.onNavigate)MZ.onNavigate(location=>navigate15(location.nodeId,location.canvasId));
window.addEventListener('beforeunload',()=>{rememberCanvas15();saveNow15()});
