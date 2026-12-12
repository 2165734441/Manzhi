'use strict';
let pdfModule15=null,ocrWorker15=null,ocrWorkerPromise15=null;
const PDF_CACHE15=new Map();
function assetSignature15(asset){return asset?.rel||String(asset?.data||'').slice(-120)+'|'+asset?.size}
async function ensurePdf15(){
 if(!pdfModule15)pdfModule15=import(new URL('vendor/pdfjs/pdf.min.mjs',document.baseURI).href).then(lib=>{lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.mjs',document.baseURI).href;return lib}).catch(error=>{pdfModule15=null;throw error});
 return pdfModule15;
}
async function loadPdf15(file){
 const signature=assetSignature15(file);if(PDF_CACHE15.has(signature))return PDF_CACHE15.get(signature);
 const promise=(async()=>{const lib=await ensurePdf15(),bytes=assetBytes(file);if(!bytes)throw Error('PDF 文件不存在，请检查附件目录');
  return lib.getDocument({data:bytes.slice(),cMapUrl:new URL('vendor/pdfjs/cmaps/',document.baseURI).href,cMapPacked:true,standardFontDataUrl:new URL('vendor/pdfjs/standard_fonts/',document.baseURI).href,wasmUrl:new URL('vendor/pdfjs/wasm/',document.baseURI).href,isEvalSupported:false,useSystemFonts:true}).promise;
 })();PDF_CACHE15.set(signature,promise);promise.catch(()=>PDF_CACHE15.delete(signature));return promise;
}
function loadScript15(src){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL(src,document.baseURI).href;script.onload=resolve;script.onerror=()=>reject(Error('组件加载失败：'+src));document.head.appendChild(script)})}
async function ensureOcr15(){
 if(ocrWorker15)return ocrWorker15;if(ocrWorkerPromise15)return ocrWorkerPromise15;
 ocrWorkerPromise15=(async()=>{
  if(!window.Tesseract)await loadScript15('vendor/tesseract/tesseract.min.js');
  const worker=await Tesseract.createWorker('eng+chi_sim',1,{workerPath:new URL('vendor/tesseract/worker.min.js',document.baseURI).href,corePath:new URL('vendor/tesseract/core/',document.baseURI).href,langPath:new URL('vendor/tesseract/lang',document.baseURI).href,workerBlobURL:false,gzip:true,cacheMethod:'none',logger:progress=>{if(MZ15.indexStatus&&progress.status==='recognizing text'){MZ15.indexStatus.progress=progress.progress;renderIndexStatus15()}}});
  await worker.setParameters({preserve_interword_spaces:'1'});ocrWorker15=worker;return worker;
 })();try{return await ocrWorkerPromise15}finally{ocrWorkerPromise15=null}
}
async function recognizeCanvas15(canvas){const worker=await ensureOcr15(),result=await worker.recognize(canvas.toDataURL('image/png'));return{text:result.data.text.trim(),confidence:Math.round(result.data.confidence||0)}}
function mediaRecord15(id){return locate15(id)}
function commitMedia15(id,field,value){if(MZ15.restoring)return false;const r=mediaRecord15(id);if(!r)return false;r.n[field]=value;if(!r.c)store.cards[r.id]={...r.n,id:r.id};if(r.c)r.c.updated=Date.now();syncSharedCards();save();return true}
function isIndexable15(n){return n.type==='image'||(n.type==='file'&&extOf(n.file?.name||'')==='pdf')}
async function indexNode15(id,options={}){
 const record=mediaRecord15(id);if(!record||!isIndexable15(record.n))throw Error('请选择图片或 PDF 节点');
 if(MZ15.mediaJobs.has(record.id))return MZ15.mediaJobs.get(record.id);
 const job=(async()=>{
  const n=record.n;MZ15.indexCancel=false;MZ15.indexStatus={id:record.id,title:n.title||n.file?.name||'附件',detail:'准备识别',progress:0};renderIndexStatus15();
  if(n.type==='image'){
   const signature=assetSignature15(n.asset)||n.img;if(!options.force&&n.ocr?.signature===signature&&n.ocr.complete)return n.ocr;
   const image=await loadImage(imgSrc(n));const scale=Math.min(1,3000/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
   MZ15.indexStatus.detail='离线识别图片';renderIndexStatus15();const text=await recognizeCanvas15(canvas);if(MZ15.indexCancel)throw Error('识别已停止');const result={...text,signature,complete:true,updated:Date.now()};commitMedia15(id,'ocr',result);return result;
  }
  const signature=assetSignature15(n.file);if(!options.force&&n.pdfText?.signature===signature&&n.pdfText.complete)return n.pdfText;
  const pdf=await loadPdf15(n.file),previous=!options.force&&n.pdfText?.signature===signature?n.pdfText.pages:[],pages=new Map((previous||[]).map(p=>[p.page,p]));
  for(let pageNumber=1;pageNumber<=pdf.numPages;pageNumber++){
   if(MZ15.indexCancel)throw Error('识别已停止，已完成的页面会保留');if(pages.has(pageNumber))continue;
   MZ15.indexStatus.detail='PDF 第 '+pageNumber+' / '+pdf.numPages+' 页';MZ15.indexStatus.progress=(pageNumber-1)/pdf.numPages;renderIndexStatus15();
   const page=await pdf.getPage(pageNumber),content=await page.getTextContent();let text=content.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join('').trim(),ocr=false,confidence;
   if(!text.replace(/\s/g,'').length){const base=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(1.8,3000/Math.max(base.width,base.height))}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;const result=await recognizeCanvas15(canvas);text=result.text;confidence=result.confidence;ocr=true}
   pages.set(pageNumber,{page:pageNumber,text,ocr,confidence});commitMedia15(id,'pdfText',{signature,pages:[...pages.values()].sort((a,b)=>a.page-b.page),total:pdf.numPages,complete:false,updated:Date.now()});
  }
  const result={signature,pages:[...pages.values()].sort((a,b)=>a.page-b.page),total:pdf.numPages,complete:true,updated:Date.now()};commitMedia15(id,'pdfText',result);return result;
 })();MZ15.mediaJobs.set(record.id,job);
 try{const result=await job;if($('#mSearch').classList.contains('on'))runSearch();return result}
 finally{MZ15.mediaJobs.delete(record.id);MZ15.indexStatus=null;renderIndexStatus15()}
}
const indexQueue15=[];let indexQueueRunning15=false;
function queueIndex15(id){if(!indexQueue15.includes(id))indexQueue15.push(id);if(indexQueueRunning15)return;indexQueueRunning15=true;setTimeout(async()=>{while(indexQueue15.length){const next=indexQueue15.shift();try{await indexNode15(next)}catch(error){MZ15.lastIndexError=error.message;renderIndexStatus15()}}indexQueueRunning15=false},1200)}
const addImageNode14=addImageNode,addFileNode14=addFileNode;
addImageNode=async function(...args){const n=await addImageNode14(...args);if(n)queueIndex15(n.id);return n};
addFileNode=async function(...args){const n=await addFileNode14(...args);if(n&&isIndexable15(n))queueIndex15(n.id);return n};
function renderIndexStatus15(){
 const status=$('#indexStatus15');if(status){const s=MZ15.indexStatus;status.textContent=s?s.title+' · '+s.detail+' '+Math.round((s.progress||0)*100)+'%':MZ15.lastIndexError||'识别在本机离线完成，不上传图片或 PDF。';}
 const list=$('#indexList15');if(list)renderIndexList15();
}
function renderIndexList15(){
 const list=$('#indexList15');if(!list)return;
 list.innerHTML=allCards15().filter(r=>isIndexable15(r.n)).map(r=>{const info=r.n.type==='image'?r.n.ocr:r.n.pdfText,state=MZ15.mediaJobs.has(r.id)?'正在识别':info?.complete?'已索引'+(info.pages?' · '+info.pages.length+' 页':''):info?.pages?.length?'已完成 '+info.pages.length+' 页':'尚未索引';return '<div class="index-row15"><div><b>'+esc(r.n.title||'附件')+'</b><small>'+esc(state)+(info?.confidence!==undefined?' · 置信度 '+info.confidence+'%':'')+'</small></div><button class="btn sm" data-index-one="'+r.id+'">'+(info?'重新识别':'识别')+'</button>'+(info?'<button class="btn sm" data-index-text="'+r.id+'">文字</button>':'')+'</div>'}).join('')||'<p class="empty15">还没有图片或 PDF 附件</p>';
}
function openIndexManager15(){
 const el=dialog15('mIndex15','附件文字识别与搜索索引','<p class="m-sub">图片使用中英文离线 OCR；PDF 优先提取原文，扫描页再识别。新导入附件自动排队，旧附件可在这里补建索引。</p><div class="index-status15" id="indexStatus15"></div><div class="cards-list15" id="indexList15"></div>','<button class="btn ghost" id="stopIndex15">停止识别</button><button class="btn primary" id="indexAll15">索引未完成的附件</button>');renderIndexStatus15();
 $('#indexAll15').onclick=()=>{MZ15.lastIndexError=null;for(const r of allCards15().filter(r=>isIndexable15(r.n))){const info=r.n.type==='image'?r.n.ocr:r.n.pdfText;if(!info?.complete)queueIndex15(r.id)}renderIndexStatus15()};
 $('#stopIndex15').onclick=()=>{MZ15.indexCancel=true;indexQueue15.length=0;MZ15.lastIndexError='已请求停止；当前步骤结束后停止，已完成页面会保留。';renderIndexStatus15()};
 el.addEventListener('click',e=>{const one=e.target.closest('[data-index-one]'),text=e.target.closest('[data-index-text]');if(one)indexNode15(one.dataset.indexOne,{force:true}).then(()=>renderIndexStatus15()).catch(error=>{MZ15.lastIndexError=error.message;toast(error.message);renderIndexStatus15()});if(text)showIndexedText15(text.dataset.indexText)});
}
function showIndexedText15(id){
 const r=locate15(id);if(!r)return;const text=r.n.ocr?.text||r.n.pdfText?.pages.map(p=>'第 '+p.page+' 页\n'+p.text).join('\n\n')||'';
 const el=dialog15('mOcrText15','识别文字 · '+(r.n.title||'附件'),'<p class="m-sub">识别文字可复制；图片清晰度、字体和语言会影响结果。</p><textarea class="input indexed-text15" readonly></textarea>','<button class="btn" id="ocrMakeNote15">生成文字笔记</button>');$('textarea',el).value=text;
 $('#ocrMakeNote15').onclick=()=>{ensureCanvas('附件摘录');const point=freeSpot(),n=mk('note',point.x,point.y,{title:(r.n.title||'附件')+' · 识别文字',content:text,references:[r.id]});cur.nodes.push(n);pushHist();touch();renderAll();el.remove();focusNode(n.id)};
}
SCOPES.push(['assetText','图片 / PDF 正文']);
const searchAll14b=searchAll;let lastSearch15=[];
searchAll=function(query,scopes){
 const results=searchAll14b(query,scopes),q=String(query).toLowerCase();
 if(scopes.assetText)for(const c of store.canvases){if(c.trashed)continue;for(const n of c.nodes){
  if(n.ocr?.text?.toLowerCase().includes(q))results.push({kind:'node',c,n,label:'图片文字',text:snippet15(n.ocr.text,q),assetMatch:true});
  for(const page of n.pdfText?.pages||[])if(page.text.toLowerCase().includes(q))results.push({kind:'node',c,n,label:'PDF · 第 '+page.page+' 页',text:snippet15(page.text,q),page:page.page,query});
 }}
 lastSearch15=results;return results;
};
function snippet15(text,query){const at=text.toLowerCase().indexOf(query);return (at>35?'…':'')+text.slice(Math.max(0,at-35),at+180)}
document.addEventListener('click',e=>{const result=e.target.closest('#sRes [data-i]');if(!result)return;const record=lastSearch15[+result.dataset.i];if(!record?.page)return;e.preventDefault();e.stopImmediatePropagation();$('#mSearch').classList.remove('on');openPdfReader15(record.n.id,{canvasId:record.c.id,page:record.page,query:record.query})},true);
const searchIndexButton15=document.createElement('button');searchIndexButton15.className='btn sm';searchIndexButton15.textContent='管理附件索引';$('#mSearch .m-f').prepend(searchIndexButton15);searchIndexButton15.onclick=openIndexManager15;
const pdfReader15=document.createElement('div');pdfReader15.id='pdfReader15';pdfReader15.className='pdf-reader15';
pdfReader15.innerHTML='<div class="pdf-shell15"><header><b id="pdfTitle15">PDF</b><div class="pdf-controls15"><button class="btn sm" id="pdfPrev15">上一页</button><input type="number" id="pdfPage15" min="1" value="1" aria-label="页码"><span id="pdfPageCount15"></span><button class="btn sm" id="pdfNext15">下一页</button><select id="pdfZoom15" aria-label="缩放"><option value="0.8">80%</option><option value="1">100%</option><option value="1.25" selected>125%</option><option value="1.5">150%</option><option value="2">200%</option></select><button class="btn primary sm" id="pdfExcerpt15" title="先选择页面上的文字">摘录成节点</button><button class="ib" id="pdfClose15">×</button></div></header><div class="pdf-body15"><div class="pdf-scroll15" id="pdfScroll15"><div class="pdf-page15" id="pdfPageWrap15"></div></div><aside><div class="sec">摘录与定位</div><p id="pdfStatus15">选择 PDF 文字，点“摘录成节点”。</p><div id="pdfAnnotations15"></div><div class="sec">本页文字</div><pre id="pdfText15"></pre></aside></div></div>';
document.body.appendChild(pdfReader15);let pdfState15=null,pdfSelection15=null,pdfRenderGeneration15=0;
async function openPdfReader15(id,options={}){
 const r=options.fallback?{id:options.fallback.id,n:options.fallback,c:null}:locate15(id,options.canvasId);if(!r?.n?.file)return toast('找不到 PDF 附件');
 flushInlineHistory();pdfReader15.classList.add('on');$('#pdfTitle15').textContent=r.n.file.name||r.n.title||'PDF';$('#pdfPageWrap15').textContent='正在加载 PDF…';
 const generation=++pdfRenderGeneration15;pdfState15={r,page:options.page||1,zoom:1.25,pdf:null,annotationId:options.annotationId,query:options.query||''};pdfSelection15=null;
 try{const pdf=await loadPdf15(r.n.file);if(generation!==pdfRenderGeneration15)return;pdfState15.pdf=pdf;pdfState15.page=clamp(pdfState15.page,1,pdf.numPages);$('#pdfZoom15').value='1.25';$('#pdfPageCount15').textContent='/ '+pdf.numPages;$('#pdfPage15').max=pdf.numPages;await renderPdfPage15();if(!r.n.pdfText?.complete)queueIndex15(r.id)}
 catch(error){$('#pdfPageWrap15').textContent='PDF 打开失败：'+error.message;$('#pdfStatus15').textContent='可尝试节点上的“外部软件打开”。'}
}
async function renderPdfPage15(){
 const state=pdfState15;if(!state?.pdf)return;const generation=++pdfRenderGeneration15;pdfSelection15=null;$('#pdfExcerpt15').disabled=true;$('#pdfPage15').value=state.page;
 const page=await state.pdf.getPage(state.page),viewport=page.getViewport({scale:state.zoom}),wrapper=$('#pdfPageWrap15');if(generation!==pdfRenderGeneration15)return;
 wrapper.innerHTML='<canvas id="pdfCanvas15"></canvas><div class="textLayer" id="pdfTextLayer15"></div><div class="pdf-highlights15" id="pdfHighlights15"></div>';
 wrapper.style.width=viewport.width+'px';wrapper.style.height=viewport.height+'px';wrapper.style.setProperty('--scale-factor',state.zoom);wrapper.style.setProperty('--total-scale-factor',state.zoom);wrapper.style.setProperty('--user-unit','1');
 const canvas=$('#pdfCanvas15'),ratio=Math.min(devicePixelRatio||1,2);canvas.width=Math.ceil(viewport.width*ratio);canvas.height=Math.ceil(viewport.height*ratio);canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';
 const render=page.render({canvasContext:canvas.getContext('2d'),viewport,transform:ratio!==1?[ratio,0,0,ratio,0,0]:null});await render.promise;if(generation!==pdfRenderGeneration15)return;
 const content=await page.getTextContent(),lib=await ensurePdf15();if(generation!==pdfRenderGeneration15)return;
 const layer=new lib.TextLayer({textContentSource:content,container:$('#pdfTextLayer15'),viewport});await layer.render();if(generation!==pdfRenderGeneration15)return;
 const text=content.items.map(item=>item.str+(item.hasEOL?'\n':' ')).join('');$('#pdfText15').textContent=text||state.r.n.pdfText?.pages.find(p=>p.page===state.page)?.text||'扫描页暂无文字，可在“附件索引”中进行离线识别。';
 $('#pdfStatus15').textContent=state.query?'搜索词：'+state.query+' · 已定位到匹配页':'选择页面文字后摘录，可从节点跳回本页选区。';renderPdfAnnotations15();
 if(state.query){const q=state.query.toLowerCase();$$('#pdfTextLayer15 span').forEach(span=>{if(span.textContent.toLowerCase().includes(q))span.classList.add('pdf-search-hit15')})}
 if(state.annotationId){const mark=$('[data-pdf-annotation="'+state.annotationId+'"]',wrapper);mark?.scrollIntoView({block:'center',inline:'nearest'});mark?.classList.add('source-focus15')}
}
function renderPdfAnnotations15(){
 const state=pdfState15,root=$('#pdfHighlights15');if(!state||!root)return;const r=locate15(state.r.id);if(r)state.r=r;
 const annotations=state.r.n.pdfAnnotations||[];root.innerHTML=annotations.filter(a=>a.page===state.page).flatMap(a=>(a.rects||[]).map(rect=>'<span class="pdf-highlight15" data-pdf-annotation="'+a.id+'" style="left:'+rect.x*100+'%;top:'+rect.y*100+'%;width:'+rect.w*100+'%;height:'+rect.h*100+'%"></span>')).join('');
 $('#pdfAnnotations15').innerHTML=annotations.map(a=>'<button class="pdf-annotation-row15" data-annotation-page="'+a.page+'" data-annotation-id="'+a.id+'"><b>第 '+a.page+' 页</b><span>'+esc(a.text.slice(0,100))+'</span></button>').join('')||'<p class="empty15">还没有摘录</p>';
}
document.addEventListener('selectionchange',()=>{
 if(!pdfState15||!pdfReader15.classList.contains('on'))return;const s=getSelection(),text=s.toString().trim();
 if(!s.rangeCount||s.isCollapsed||!text||!$('#pdfTextLayer15')?.contains(s.anchorNode)||!$('#pdfTextLayer15')?.contains(s.focusNode))return;
 const range=s.getRangeAt(0),page=$('#pdfPageWrap15').getBoundingClientRect(),rects=[...range.getClientRects()].filter(r=>r.width>1&&r.height>1).map(r=>({x:clamp((r.left-page.left)/page.width,0,1),y:clamp((r.top-page.top)/page.height,0,1),w:Math.min(r.width/page.width,1),h:Math.min(r.height/page.height,1)}));
 pdfSelection15={text,rects,page:pdfState15.page};$('#pdfExcerpt15').disabled=!rects.length;
});
function createPdfExcerpt15(selection=pdfSelection15){
 const state=pdfState15;if(!state||!selection?.text)return null;
 const annotation={id:uid(),page:selection.page,text:selection.text,rects:clone15(selection.rects||[]),created:Date.now()};
 state.r.n.pdfAnnotations??=[];state.r.n.pdfAnnotations.push(annotation);syncSharedCards();
 const target=cur||state.r.c||ensureCanvas('PDF 摘录');if(cur!==target)openCanvas(target.id);const point=freeSpot();
 const n=mk('note',point.x,point.y,{title:(state.r.n.title||'PDF')+' · 第 '+annotation.page+' 页',content:annotation.text,color:'#F59E0B',source:{kind:'pdf',nodeId:state.r.n.id,cardId:state.r.n.cardId||null,file:clone15(state.r.n.file),name:state.r.n.file.name,page:annotation.page,annotationId:annotation.id,rects:clone15(annotation.rects)}});
 target.nodes.push(n);setSel(n.id);pushHist();touch();renderAll();renderPdfAnnotations15();$('#pdfStatus15').textContent='已生成摘录节点，关闭阅读器即可查看。';return n;
}
async function openPdfSource15(node){
 if(!node?.source)return;const source=node.source,r=locate15(source.cardId||source.nodeId);const options={page:source.page,annotationId:source.annotationId,canvasId:r?.c?.id};
 if(!r&&source.file)options.fallback={id:source.nodeId||uid(),type:'file',title:source.name,file:source.file,pdfAnnotations:[{id:source.annotationId,page:source.page,text:node.content||'',rects:source.rects||[]}]};
 return openPdfReader15(source.cardId||source.nodeId,options);
}
$('#pdfExcerpt15').onclick=()=>createPdfExcerpt15();
$('#pdfPrev15').onclick=()=>{if(pdfState15?.pdf&&pdfState15.page>1){pdfState15.page--;renderPdfPage15().catch(e=>toast(e.message))}};
$('#pdfNext15').onclick=()=>{if(pdfState15?.pdf&&pdfState15.page<pdfState15.pdf.numPages){pdfState15.page++;renderPdfPage15().catch(e=>toast(e.message))}};
$('#pdfPage15').onchange=e=>{if(pdfState15?.pdf){pdfState15.page=clamp(+e.target.value||1,1,pdfState15.pdf.numPages);renderPdfPage15().catch(e=>toast(e.message))}};
$('#pdfZoom15').onchange=e=>{if(pdfState15){pdfState15.zoom=+e.target.value;renderPdfPage15().catch(e=>toast(e.message))}};
function closePdf15(){pdfReader15.classList.remove('on');pdfRenderGeneration15++;pdfState15=null;pdfSelection15=null;getSelection().removeAllRanges()}
$('#pdfClose15').onclick=closePdf15;
$('#pdfAnnotations15').onclick=e=>{const row=e.target.closest('[data-annotation-page]');if(row&&pdfState15){pdfState15.page=+row.dataset.annotationPage;pdfState15.annotationId=row.dataset.annotationId;renderPdfPage15().catch(error=>toast(error.message))}};
const openPreview14=openPreview;openPreview=function(n){if(n.type==='file'&&extOf(n.file?.name||'')==='pdf'){openPdfReader15(n.id);return}return openPreview14(n)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pdfReader15.classList.contains('on')&&!$('.mz-dialog15.on')){e.preventDefault();e.stopImmediatePropagation();closePdf15()}},true);
