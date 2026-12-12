'use strict';
function dialog15(id,title,body,footer=''){
 let el=document.getElementById(id);if(el)el.remove();
 el=document.createElement('div');el.id=id;el.className='mask mz-dialog15';el.innerHTML='<div class="modal wide"><div class="m-h"><b>'+esc(title)+'</b><button class="ib" data-dismiss15>×</button></div>'+body+(footer?'<div class="m-f">'+footer+'</div>':'')+'</div>';document.body.appendChild(el);el.classList.add('on');
 el.addEventListener('click',e=>{if(e.target===el||e.target.closest('[data-dismiss15]'))el.remove()});return el;
}
const workbench15=document.createElement('div');workbench15.className='workbench15';
workbench15.innerHTML='<button class="btn" id="workbenchToggle15" title="卡片库、排版、任务与附件索引">'+svg('grid')+'工作台</button><div class="workbench-menu15"><button data-workbench15="cards">'+svg('note')+'全部卡片</button><button data-workbench15="layout">'+svg('layers')+'思维导图 / 自动排版</button><button data-workbench15="tasks">'+svg('check')+'任务中心</button><button data-workbench15="index">'+svg('search')+'附件文字识别与索引</button><button data-workbench15="backup">'+svg('download')+'完整备份</button></div>';
$('#editor .tbar').appendChild(workbench15);
$('#workbenchToggle15').addEventListener('click',()=>workbench15.classList.toggle('open'));
workbench15.addEventListener('click',e=>{const b=e.target.closest('[data-workbench15]');if(!b)return;workbench15.classList.remove('open');({cards:openCardLibrary15,layout:()=>openLayout15(),tasks:()=>openTaskCenter15(),index:()=>openIndexManager15(),backup:()=>exportBackup()})[b.dataset.workbench15]()});
document.addEventListener('mousedown',e=>{if(!e.target.closest('.workbench15'))workbench15.classList.remove('open')});
const homeTools15=document.createElement('div');homeTools15.className='home-tools15';homeTools15.innerHTML='<button class="btn sm" data-home15="cards">全部卡片</button><button class="btn sm" data-home15="tasks">任务中心</button>';
$('#home').appendChild(homeTools15);homeTools15.addEventListener('click',e=>{const b=e.target.closest('[data-home15]');if(b)({cards:openCardLibrary15,tasks:()=>openTaskCenter15()})[b.dataset.home15]()});
function openCardLibrary15(options={}){
 flushInlineHistory();syncSharedCards();const el=dialog15('mCards15',options.pick?'选择参考笔记':'全部卡片','<input class="input" id="cardQuery15" placeholder="搜索标题、内容或所在画布…"><p class="m-sub">同一张共享卡片可以放在多个画布，内容同步、位置独立。普通复制仍生成独立副本。</p><div class="cards-list15" id="cardsList15"></div>');
 function render(){const q=$('#cardQuery15').value.toLowerCase();const cards=allCards15().filter(r=>[r.n.title,r.n.content,r.c?.name].join(' ').toLowerCase().includes(q));
  $('#cardsList15').innerHTML=cards.slice(0,250).map(r=>'<div class="card-row15" data-card-row="'+r.id+'"><div><b>'+esc(r.n.title||TYPES[r.n.type]?.name||'笔记')+'</b><p>'+esc((r.n.content||r.n.file?.name||'').slice(0,100))+'</p><small>'+esc(r.locations.length?r.locations.map(x=>x.c.name).join(' · '):'保存在卡片库中')+'</small></div><div class="row-actions15">'+(options.pick?'<button class="btn sm" data-card-pick="'+r.id+'">选择</button>':'<button class="btn sm" data-card-view="'+r.id+'">查看</button><button class="btn sm" data-card-place="'+r.id+'">放入画布</button>')+'</div></div>').join('')||'<p class="empty15">没有匹配的卡片</p>';
 }
 $('#cardQuery15').addEventListener('input',render);render();$('#cardQuery15').focus();
 el.addEventListener('click',e=>{const pick=e.target.closest('[data-card-pick]'),view=e.target.closest('[data-card-view]'),place=e.target.closest('[data-card-place]');if(pick){el.remove();options.pick(pick.dataset.cardPick)}if(view){el.remove();openLongEditor15(view.dataset.cardView)}if(place){el.remove();openReuse15(place.dataset.cardPlace)}});
}
function openReuse15(id){
 const r=locate15(id);if(!r)return;
 const el=dialog15('mReuse15','放入其他画布','<p class="m-sub">'+esc(r.n.title||'笔记')+'</p><div class="reuse-mode15"><label><input type="radio" name="reuse15" value="shared" checked>共享卡片：标题与内容同步</label><label><input type="radio" name="reuse15" value="copy">独立副本：后续分别编辑</label></div><div class="cards-list15">'+store.canvases.filter(c=>!c.trashed).map(c=>'<button class="canvas-pick15" data-reuse-canvas="'+c.id+'">'+svg('grid')+esc(c.name)+(c.id===cur?.id?' <small>当前画布</small>':'')+'</button>').join('')+'</div>');
 el.addEventListener('click',e=>{const b=e.target.closest('[data-reuse-canvas]');if(!b)return;const independent=$('input[name=reuse15]:checked',el).value==='copy';el.remove();sharePlacement15(id,b.dataset.reuseCanvas,independent);toast(independent?'已创建独立副本':'已放入共享卡片')});
}
function openRelations15(id){
 flushInlineHistory();const r=locate15(id);if(!r)return;
 const refs=referenceIds15(r.n).map(target=>({id:target,record:locate15(target)})),backlinks=backlinks15(id),placements=allCards15().find(x=>x.id===r.id)?.locations||[];
 const row=(target,label,sub)=>'<button class="relation-row15" data-relation-target="'+esc(target)+'"><b>'+esc(label)+'</b><small>'+esc(sub||'')+'</small></button>';
 const el=dialog15('mRelations15','引用与位置 · '+(r.n.title||'笔记'),'<div class="relation-columns15"><section><h3>引用了哪些笔记</h3>'+refs.map(x=>row(x.id,x.record?.n.title||'未找到的笔记',x.record?.c?.name)).join('')+(refs.length?'':'<p class="empty15">在正文中输入 @ 即可引用其他笔记</p>')+'</section><section><h3>哪些笔记引用了我 · '+backlinks.length+'</h3>'+backlinks.map(x=>row(x.id,x.n.title,x.c?.name)).join('')+(backlinks.length?'':'<p class="empty15">暂无反向引用</p>')+'</section></div><div class="sec">出现在 '+placements.length+' 个位置</div>'+placements.map(x=>'<button class="relation-row15" data-locate-placement="'+x.n.id+'" data-canvas="'+x.c.id+'">'+esc(x.c.name)+'</button>').join(''),'<button class="btn" id="insertReference15">插入引用到当前节点</button><button class="btn" id="reuseRelation15">放入其他画布</button>');
 el.addEventListener('click',e=>{const b=e.target.closest('[data-relation-target]'),p=e.target.closest('[data-locate-placement]');if(b){el.remove();navigate15(b.dataset.relationTarget)}if(p){el.remove();navigate15(p.dataset.locatePlacement,p.dataset.canvas)}});
 $('#reuseRelation15').onclick=()=>{el.remove();openReuse15(id)};
 $('#insertReference15').onclick=()=>{el.remove();const target=cur&&getNode(sel);if(!target||!['note','text','md','code'].includes(target.type)){toast('先选择需要插入引用的文字节点');return}appendReference15(target,r.id)};
}
function appendReference15(node,target){
 const label=locate15(target)?.n.title||'笔记';
 if(['note','text'].includes(node.type)){const html=node.richText&&node.richTextPlain===node.content?node.richText:esc(node.content||'').replace(/\n/g,'<br>');node.richText=cleanRichHTML(html+'<br>'+referenceHTML15(target,label));const temp=document.createElement('div');temp.innerHTML=node.richText;node.content=temp.textContent;node.richTextPlain=node.content}
 else node.content=(node.content||'')+'\n[['+target+'|'+label+']]';
 node.references=referenceIds15(node);pushHist();touch();renderAll();
}
// Mention picker, shared by canvas text, Markdown textareas and long-form editing.
const mention15=document.createElement('div');mention15.id='mention15';mention15.className='mention15';document.body.appendChild(mention15);
let mentionState15=null;
function closeMention15(){mention15.classList.remove('on');mentionState15=null}
function updateMention15(el){
 if(!el||(!el.matches('.inline-edit,.mz-doc-body,.mz-doc-textarea,.nedit')))return closeMention15();
 let query,range,rect,start,end;
 if(el.tagName==='TEXTAREA'){
  const before=el.value.slice(0,el.selectionStart),match=before.match(/(?:^|\s)@([^@\n]{0,40})$/);if(!match)return closeMention15();query=match[1];start=el.selectionStart-query.length-1;end=el.selectionStart;rect=el.getBoundingClientRect();
 }else{
  const selection=getSelection();if(!selection.rangeCount||!selection.isCollapsed)return closeMention15();const caret=selection.getRangeAt(0).cloneRange();
  if(caret.startContainer.nodeType===Node.ELEMENT_NODE&&caret.startOffset>0){let previous=caret.startContainer.childNodes[caret.startOffset-1];while(previous?.lastChild)previous=previous.lastChild;if(previous?.nodeType===Node.TEXT_NODE){caret.setStart(previous,previous.length);caret.collapse(true)}}
  if(caret.startContainer.nodeType!==Node.TEXT_NODE)return closeMention15();
  const before=caret.startContainer.textContent.slice(0,caret.startOffset),match=before.match(/(?:^|\s)@([^@\n]{0,40})$/);if(!match)return closeMention15();query=match[1];range=caret.cloneRange();range.setStart(caret.startContainer,caret.startOffset-query.length-1);rect=caret.getBoundingClientRect();
 }
 const self=el.closest('[data-doc-target]')?.dataset.docTarget||el.closest('.node')?.dataset.id;
 const cards=allCards15().filter(r=>r.id!==(locate15(self)?.id||self)&&[r.n.title,r.n.content,r.c?.name].join(' ').toLowerCase().includes(query.toLowerCase())).slice(0,12);
 mentionState15={el,query,range,start,end,cards,index:0};mention15.classList.add('on');renderMention15();
 mention15.style.left=clamp(rect.left||el.getBoundingClientRect().left,10,innerWidth-360)+'px';mention15.style.top=clamp((rect.bottom||el.getBoundingClientRect().top)+5,50,innerHeight-Math.min(380,mention15.offsetHeight)-10)+'px';
}
function renderMention15(){if(!mentionState15)return;mention15.innerHTML='<small>引用笔记 · ↑↓ 选择 · Enter 插入</small>'+mentionState15.cards.map((r,i)=>'<button data-mention-index="'+i+'" class="'+(i===mentionState15.index?'active':'')+'"><b>'+esc(r.n.title||'笔记')+'</b><span>'+esc(r.c?.name||'卡片库')+'</span></button>').join('')+(mentionState15.cards.length?'':'<p>没有匹配的笔记</p>')}
function chooseMention15(index){
 const state=mentionState15,r=state?.cards[index];if(!r)return;closeMention15();state.el.focus();
 if(state.el.tagName==='TEXTAREA'){state.el.setRangeText('[['+r.id+'|'+r.n.title+']]',state.start,state.end,'end');state.el.dispatchEvent(new Event('input',{bubbles:true}))}
 else{const selection=getSelection();selection.removeAllRanges();selection.addRange(state.range);document.execCommand('insertHTML',false,referenceHTML15(r.id,r.n.title)+'&nbsp;');state.el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}))}
}
mention15.addEventListener('mousedown',e=>e.preventDefault());mention15.addEventListener('click',e=>{const b=e.target.closest('[data-mention-index]');if(b)chooseMention15(+b.dataset.mentionIndex)});
document.addEventListener('input',e=>{if(e.isComposing)return;updateMention15(e.target)},true);
document.addEventListener('compositionend',e=>updateMention15(e.target));
document.addEventListener('keydown',e=>{
 if(!mentionState15||e.isComposing)return;
 if(['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape')closeMention15();else if(e.key==='Enter')chooseMention15(mentionState15.index);else{const length=mentionState15.cards.length;if(length)mentionState15.index=(mentionState15.index+(e.key==='ArrowDown'?1:-1)+length)%length;renderMention15()}}
},true);
document.addEventListener('mousedown',e=>{if(!e.target.closest('#mention15'))closeMention15()});
function canvasSnapshot15(c){return JSON.stringify({nodes:c.nodes,links:c.links,ink:c.ink||[],inkTop:c.inkTop,inkVisible:c.inkVisible,appearance:c.appearance,mindmap:c.mindmap})}
const docDirtyCanvases15=new Map();
function commitDocHistory15(id){const canvasId=docDirtyCanvases15.get(id);docDirtyCanvases15.delete(id);MZ15.drafts.delete(id);const c=store.canvases.find(c=>c.id===canvasId);if(!c)return;const value=canvasSnapshot15(c);if(c===cur){if(hist[hi]!==value)pushHist();return}const state=MZ15.canvasSessions.get(c.id);if(state&&state.hist[state.hi]!==value){state.hist.splice(state.hi+1);state.hist.push(value);state.hi=state.hist.length-1}}
function flushDocHistory15(){for(const [id,timer] of MZ15.drafts){clearTimeout(timer);commitDocHistory15(id)}}
const longEditor15=document.createElement('div');longEditor15.id='longEditor15';longEditor15.className='long-editor15';
longEditor15.innerHTML='<div class="long-shell15"><header><div><b>笔记工作区</b><span id="longSave15">自动保存</span></div><div><button class="btn sm" id="longAdd15">打开笔记</button><button class="btn sm" id="longSplit15">分屏</button><button class="ib" id="longClose15" title="关闭并返回画布">×</button></div></header><nav id="longTabs15"></nav><div class="long-panes15" id="longPanes15"><section data-doc-pane="0"></section><section data-doc-pane="1"></section></div></div>';
document.body.appendChild(longEditor15);MZ15.docLeft=null;MZ15.docRight=null;MZ15.split=false;
function openLongEditor15(id,pane=0){
 flushInlineHistory();const r=locate15(id);if(!r)return toast('找不到笔记');
 if(r.n.type==='file'&&extOf(r.n.file?.name||'')==='pdf'){openPdfReader15(r.n.id||r.id,{canvasId:r.c?.id});return}
 const key=r.id;if(!MZ15.docTabs.includes(key))MZ15.docTabs.push(key);
 if(pane===1){MZ15.docRight=key;MZ15.split=true}else MZ15.docLeft=key;
 if(r.c&&!MZ15.canvasSessions.has(r.c.id))MZ15.canvasSessions.set(r.c.id,{hist:[canvasSnapshot15(r.c)],hi:0,sel:[],primary:null});
 longEditor15.classList.add('on');renderLongEditor15();
}
function renderLongEditor15(){
 $('#longTabs15').innerHTML=MZ15.docTabs.map(id=>'<div class="long-tab15 '+(id===MZ15.docLeft?'active':'')+'"><button data-doc-tab="'+id+'">'+esc(locate15(id)?.n.title||'笔记')+'</button><button data-doc-pin="'+id+'" title="在右侧打开">◫</button><button data-doc-close="'+id+'" title="关闭笔记">×</button></div>').join('');
 $('#longPanes15').classList.toggle('split',MZ15.split);
 renderDocPane15(0,MZ15.docLeft);if(MZ15.split)renderDocPane15(1,MZ15.docRight);
 $('#longSplit15').classList.toggle('primary',MZ15.split);
}
function renderDocPane15(pane,id){
 const el=$('[data-doc-pane="'+pane+'"]',longEditor15),r=locate15(id);
 if(!r){el.innerHTML='<div class="empty15">选择一篇笔记在这里打开<button class="btn" data-doc-choose="'+pane+'">选择笔记</button></div>';return}
 const n=r.n,rich=['note','text'].includes(n.type),plain=['md','code','link'].includes(n.type),canEdit=rich||plain;
 el.dataset.docTarget=r.id;el.dataset.docCanvas=r.c?.id||'';
 el.innerHTML='<div class="doc-location15">'+esc(r.c?.name||'卡片库')+(n.cardId?' · 共享卡片':'')+'<button data-doc-locate="'+r.id+'">在画布中定位</button><button data-doc-relations="'+r.id+'">引用</button></div><input class="doc-title15" value="'+esc(n.title||'笔记')+'" aria-label="笔记标题"><div class="doc-format15">'+(rich?'<button data-doc-command="bold"><b>B</b></button><button data-doc-command="italic"><i>I</i></button><button data-doc-command="underline"><u>U</u></button><select data-doc-size aria-label="字号"><option value="16">16</option><option value="20">20</option><option value="24">24</option><option value="32">32</option></select><label class="doc-color15" title="文字颜色"><input type="color" value="#6c8cff" data-doc-color></label>':'')+(canEdit?'<button data-doc-reference>↗ 插入引用</button>':'')+(n.type==='md'?'<button data-doc-preview>预览</button>':'')+'</div><div class="doc-scroll15">'+(rich?'<div class="mz-doc-body" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true"></div>':plain?'<textarea class="mz-doc-textarea" spellcheck="false" aria-label="笔记正文"></textarea>':n.type==='image'?'<img class="doc-image15" src="'+esc(imgSrc(n))+'">':n.type==='todo'?'<div class="doc-readonly15">'+(n.items||[]).map(item=>'<p>'+(item.d?'☑ ':'☐ ')+esc(item.t)+'</p>').join('')+'<button class="btn" data-doc-task="'+n.id+'">编辑任务</button></div>':'<div class="doc-readonly15">'+bodyHTML(n)+'</div>')+'</div><footer><span data-doc-count>'+String(n.content||'').length+' 字</span><span>输入 @ 引用笔记 · 内容自动保存</span></footer>';
 if(rich){const body=$('.mz-doc-body',el);body.innerHTML=n.richText&&n.richTextPlain===n.content?cleanRichHTML(n.richText):esc(n.content||'').replace(/\n/g,'<br>')}
 if(plain)$('textarea',el).value=n.content||'';
}
function recordDocEdit15(pane){
 const id=pane.dataset.docTarget,r=locate15(id,pane.dataset.docCanvas);if(!r)return;
 const n=r.n,body=$('.mz-doc-body',pane),ta=$('.mz-doc-textarea',pane);
 n.title=$('.doc-title15',pane).value.trim()||'未命名笔记';
 if(body){n.content=body.innerText.replace(/\r\n/g,'\n');n.richText=cleanRichHTML(body.innerHTML);n.richTextPlain=n.content}
 if(ta){n.content=ta.value;delete n.richText;delete n.richTextPlain}
 n.references=referenceIds15(n);
 if(!r.c){store.cards[r.id]={...n,id:r.id,updated:Date.now()};for(const c of store.canvases)for(const placement of c.nodes)if(placement.cardId===r.id){applyCardFields(placement,n);MZ15.baselines.set(placement.id,JSON.stringify(cardFields(placement)))}}
 if(r.c)r.c.updated=Date.now();syncSharedCards();save();$('[data-doc-count]',pane).textContent=String(n.content||'').length+' 字';
 $('#longSave15').textContent='已保存';clearTimeout(MZ15.drafts.get(id));
 if(r.c)docDirtyCanvases15.set(id,r.c.id);MZ15.drafts.set(id,setTimeout(()=>commitDocHistory15(id),450));
 if(cur)renderNodes();refreshDocumentCopies15(pane);
 const tab=$('[data-doc-tab="'+id+'"]',longEditor15);if(tab)tab.textContent=n.title;
}
function refreshDocumentCopies15(exclude){
 if(!longEditor15.classList.contains('on'))return;
 $$('[data-doc-pane]',longEditor15).forEach(pane=>{if(pane===exclude||pane.contains(document.activeElement))return;const id=pane.dataset.docTarget;if(id)renderDocPane15(+pane.dataset.docPane,id)});
}
function closeLongEditor15(){
 $$('[data-doc-pane][data-doc-target]',longEditor15).forEach(pane=>{if(pane.contains(document.activeElement)&&$('.doc-title15',pane))recordDocEdit15(pane)});
 flushDocHistory15();if(cur)renderAll();saveNow15();longEditor15.classList.remove('on');closeMention15();
}
$('#longClose15').onclick=closeLongEditor15;
$('#longAdd15').onclick=()=>openCardLibrary15({pick:id=>openLongEditor15(id)});
$('#longSplit15').onclick=()=>{MZ15.split=!MZ15.split;if(MZ15.split&&!MZ15.docRight)MZ15.docRight=MZ15.docTabs.find(id=>id!==MZ15.docLeft)||null;renderLongEditor15()};
$('#longTabs15').addEventListener('click',e=>{const tab=e.target.closest('[data-doc-tab]'),pin=e.target.closest('[data-doc-pin]'),close=e.target.closest('[data-doc-close]');if(tab)openLongEditor15(tab.dataset.docTab);if(pin)openLongEditor15(pin.dataset.docPin,1);if(close){const id=close.dataset.docClose;MZ15.docTabs=MZ15.docTabs.filter(t=>t!==id);if(MZ15.docLeft===id)MZ15.docLeft=MZ15.docTabs.at(-1)||null;if(MZ15.docRight===id)MZ15.docRight=null;if(!MZ15.docTabs.length)closeLongEditor15();else renderLongEditor15()}});
longEditor15.addEventListener('input',e=>{const pane=e.target.closest('[data-doc-pane]');if(pane&&(e.target.matches('.mz-doc-body,.mz-doc-textarea,.doc-title15')||e.target.closest('.mz-doc-body')))recordDocEdit15(pane)});
longEditor15.addEventListener('paste',e=>{if(!e.target.closest('.mz-doc-body'))return;e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))});
longEditor15.addEventListener('mousedown',e=>{if(e.target.closest('[data-doc-command]'))e.preventDefault()});
let docRange15=null;
document.addEventListener('selectionchange',()=>{const s=getSelection();if(s.rangeCount&&s.anchorNode?.parentElement?.closest('.mz-doc-body'))docRange15=s.getRangeAt(0).cloneRange()});
function restoreDocRange15(pane){const body=$('.mz-doc-body',pane);body?.focus();if(docRange15&&body?.contains(docRange15.commonAncestorContainer)){const s=getSelection();s.removeAllRanges();s.addRange(docRange15)}}
longEditor15.addEventListener('click',e=>{
 const pane=e.target.closest('[data-doc-pane]');if(!pane)return;
 const choose=e.target.closest('[data-doc-choose]'),locate=e.target.closest('[data-doc-locate]'),relations=e.target.closest('[data-doc-relations]'),ref=e.target.closest('[data-doc-reference]'),command=e.target.closest('[data-doc-command]');
 if(choose)openCardLibrary15({pick:id=>openLongEditor15(id,+choose.dataset.docChoose)});
 if(locate){closeLongEditor15();navigate15(locate.dataset.docLocate)}if(relations)openRelations15(relations.dataset.docRelations);
 if(command){restoreDocRange15(pane);document.execCommand(command.dataset.docCommand);recordDocEdit15(pane)}
 if(ref){const body=$('.mz-doc-body,.mz-doc-textarea',pane),range=getSelection().rangeCount?getSelection().getRangeAt(0).cloneRange():null;const start=body?.selectionStart,end=body?.selectionEnd;openCardLibrary15({pick:id=>{body.focus();if(body.tagName==='TEXTAREA'){body.setRangeText('[['+id+'|'+(locate15(id)?.n.title||'笔记')+']]',start??body.value.length,end??body.value.length,'end')}else{if(range&&body.contains(range.commonAncestorContainer)){const s=getSelection();s.removeAllRanges();s.addRange(range)}document.execCommand('insertHTML',false,referenceHTML15(id)+'&nbsp;')}recordDocEdit15(pane)}})}
 if(e.target.closest('[data-doc-preview]')){const n=locate15(pane.dataset.docTarget)?.n;if(n)dialog15('mMarkdownPreview15',n.title,'<div class="md doc-markdown-preview15">'+md(n.content)+'</div>')}
 const task=e.target.closest('[data-doc-task]');if(task){closeLongEditor15();navigate15(task.dataset.docTask);openTaskCenter15()}
});
longEditor15.addEventListener('change',e=>{const pane=e.target.closest('[data-doc-pane]');if(!pane)return;if(e.target.matches('[data-doc-color]')){restoreDocRange15(pane);document.execCommand('foreColor',false,e.target.value);recordDocEdit15(pane)}if(e.target.matches('[data-doc-size]')){restoreDocRange15(pane);document.execCommand('fontSize',false,'7');$$('font[size="7"]',pane).forEach(font=>{font.removeAttribute('size');font.style.fontSize=e.target.value+'px'});recordDocEdit15(pane)}});
// Complete backup and previewed restore, retaining compatibility with old JSON files.
exportBackup=async function(){
 flushInlineHistory();saveNow15();if(MZ?.backupVault){const result=await MZ.backupVault(JSON.stringify(store));if(!result.ok&&!result.canceled)toast('备份失败：'+result.error);else if(result.ok)toast('完整备份已保存（含图片和附件）');return}
 toast('网页版请备份整个数据文件夹；桌面版支持完整 ZIP 备份');
};
$('#bkInput').accept='.json,.zip,application/json,application/zip';
importBackup=async function(file){
 try{
  const bytes=new Uint8Array(await file.arrayBuffer());
  if(!MZ?.inspectBackup)throw Error('请使用桌面版恢复完整备份');
  const b64=b64FromBytes(bytes),preview=await MZ.inspectBackup(b64);if(!preview.ok)throw Error(preview.error);
  const el=dialog15('mRestore15','恢复备份预览','<p class="m-sub">'+esc(file.name)+'</p><div class="restore-summary15"><b>'+preview.canvases+' 张画布</b><b>'+preview.notes+' 个节点</b><b>'+preview.assets+' 个附件</b></div><p class="m-sub">恢复前会自动保存当前完整备份，原有附件会保留。</p>'+(preview.legacy?'<p class="backup-note15">这是旧版 JSON 备份，不含外置附件；需要同时保留对应 assets 文件夹。</p>':''),'<button class="btn ghost" data-dismiss15>取消</button><button class="btn primary" id="confirmRestore15">恢复此备份</button>');
  $('#confirmRestore15').onclick=async()=>{
   const button=$('#confirmRestore15');button.disabled=true;button.textContent='正在恢复…';flushInlineHistory();flushDocHistory15();saveNow15();MZ15.restoring=true;
   try{
    MZ15.indexCancel=true;indexQueue15.length=0;await Promise.allSettled([...MZ15.mediaJobs.values()]);clearTimeout(saveT);
    const r=await MZ.restoreVault(b64);if(!r.ok)throw Error(r.error);closePdf15();cur=null;store=r.data;MZ15.canvasSessions.clear();MZ15.tabs=[];MZ15.docTabs=[];MZ15.docLeft=null;MZ15.docRight=null;MZ15.hiddenCanvas=null;hist.length=0;hi=-1;selSet.clear();sel=null;selLink=null;hydrateCards();applyTheme();$('#editor').classList.remove('on');$('#home').classList.add('on');longEditor15.classList.remove('on');renderHome();el.remove();toast('恢复完成，已保留恢复前的完整备份');
   }catch(error){button.disabled=false;button.textContent='恢复此备份';toast('恢复失败：'+error.message)}finally{MZ15.restoring=false}
  };
 }catch(error){toast('无法恢复：'+error.message)}
};
const backupSetting15=document.createElement('div');backupSetting15.className='row';backupSetting15.innerHTML='<span>每天自动完整备份<small>包含图片附件，保留最近 5 份，位于数据目录的 backups 文件夹</small></span><label><input type="checkbox" id="autoBackup15"></label>';
$('#mSet .m-f').before(backupSetting15);const openSet14=openSet;openSet=function(){openSet14();$('#autoBackup15').checked=settings().autoBackup!==false};$('#autoBackup15').onchange=e=>{settings().autoBackup=e.target.checked;save()};
pickDataDir=async function(){
 if(!MZ?.pickDir)return;if(MZ15.restoring)return toast('请等待备份恢复完成');flushInlineHistory();flushDocHistory15();saveNow15();
 MZ15.indexCancel=true;indexQueue15.length=0;await Promise.allSettled([...MZ15.mediaJobs.values()]);saveNow15();
 const previous=vaultDir,d=MZ.pickDir();if(d&&typeof d!=='string')return toast('切换失败：'+(d.error||'无法读取数据目录'));if(!d||d===previous)return;clearTimeout(saveT);closePdf15();closeMention15();cur=null;vaultDir=d;
 const loaded=MZ.load();if(loaded?.data&&Array.isArray(loaded.data.canvases))store=loaded.data;
 MZ15.canvasSessions.clear();MZ15.tabs=[];MZ15.docTabs=[];MZ15.docLeft=null;MZ15.docRight=null;MZ15.hiddenCanvas=null;hist.length=0;hi=-1;selSet.clear();sel=null;selLink=null;hydrateCards();
 for(const url of assetCache.values())URL.revokeObjectURL(url);assetCache.clear();PDF_CACHE15.clear();longEditor15.classList.remove('on');$('#editor').classList.remove('on');$('#home').classList.add('on');persistNow();applyTheme();renderHome();toast('数据文件夹已切换到：'+d);
};
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||mentionState15)return;if($('.mz-dialog15.on')){$$('.mz-dialog15.on').at(-1).remove();e.stopImmediatePropagation();return}if($('#pdfReader15')?.classList.contains('on'))return;if(longEditor15.classList.contains('on')){closeLongEditor15();e.stopImmediatePropagation()}},true);
