'use strict';
const SHORTCUTS16=[
 ['newCanvas','新建画布','Ctrl+KeyN'],['importText','导入文字','Ctrl+KeyO'],['importAny','导入附件','Ctrl+Shift+KeyO'],
 ['search','搜索','Ctrl+KeyF'],['selectAll','全选节点','Ctrl+KeyA'],['copy','复制节点','Ctrl+KeyC'],['cut','剪切节点','Ctrl+KeyX'],['paste','粘贴节点','Ctrl+KeyV'],['duplicate','独立复制节点','Ctrl+KeyD'],
 ['delete','删除节点或连线','Delete'],['undo','撤销','Ctrl+KeyZ'],['redo','重做','Ctrl+Shift+KeyZ'],['snapshot','保存历史版本','Ctrl+KeyS'],['fit','适应画布','Ctrl+Digit0'],
 ['bold','文字加粗','Ctrl+KeyB'],['black','文字加深','Ctrl+Shift+KeyB'],['select','选择工具','KeyV'],['pan','平移工具','KeyH'],['marquee','框选工具','KeyM'],['ink','画笔工具','KeyP'],
 ['zoomIn','放大画布','Equal'],['zoomOut','缩小画布','Minus'],['addNote','添加便签',''],['flag','插入旗帜','']
];
settings().shortcutOverrides??={};
function shortcutBinding16(id){const overrides=settings().shortcutOverrides||{};return Object.hasOwn(overrides,id)?overrides[id]:(SHORTCUTS16.find(r=>r[0]===id)?.[2]||'')}
function eventChord16(e){
 let code=e.code||'';if(!code){const key=e.key||'';code=/^[a-z]$/i.test(key)?'Key'+key.toUpperCase():/^\d$/.test(key)?'Digit'+key:({' ':'Space',Del:'Delete','+':'Equal','=':'Equal','-':'Minus',Esc:'Escape'})[key]||key}
 if(/^(Control|Shift|Alt|Meta)(Left|Right)?$/.test(code))return'';
 return[(e.ctrlKey||e.metaKey)?'Ctrl':'',e.altKey?'Alt':'',e.shiftKey?'Shift':'',code].filter(Boolean).join('+');
}
function shortcutDisplay16(chord){return chord?chord.split('+').map(part=>part.replace(/^Key/,'').replace(/^Digit/,'').replace('Equal','+').replace('Minus','−').replace('Space','空格')).join(' + '):'未设置'}
function shortcutAliases16(id){const chord=shortcutBinding16(id),standard=SHORTCUTS16.find(row=>row[0]===id)?.[2];if(chord!==standard)return[];return id==='delete'?['Backspace']:id==='redo'?['Ctrl+KeyY']:id==='zoomIn'?['Shift+Equal']:[]}
function shortcutMatches16(id,e){const chord=typeof e==='string'?e:eventChord16(e);return !!chord&&(shortcutBinding16(id)===chord||shortcutAliases16(id).includes(chord))}
function setShortcut16(id,chord){
 if(!SHORTCUTS16.some(row=>row[0]===id))return{ok:false,error:'未找到这个操作'};
 const key=chord.split('+').at(-1);if(chord&&['Escape','Space','Tab','Enter'].includes(key))return{ok:false,error:'Esc、空格、Tab 和 Enter 用于固定编辑手势，请选择其他按键'};
 if(chord&&(['Ctrl+KeyQ','Alt+F4','Ctrl+Alt+Delete'].includes(chord)||chord.includes('Meta')))return{ok:false,error:'这个组合用于退出程序或系统操作，请选择其他按键'};
 const conflict=chord&&SHORTCUTS16.find(row=>row[0]!==id&&shortcutMatches16(row[0],chord));if(conflict)return{ok:false,error:'已经用于「'+conflict[1]+'」，请先修改或清除该操作'};
 settings().shortcutOverrides??={};settings().shortcutOverrides[id]=chord;save();refreshShortcutHints16();return{ok:true};
}
function shortcutStatus16(message,error=false){const el=$('#shortcutStatus16');if(el){el.textContent=message;el.classList.toggle('error16',error)}}
function renderShortcutPanel16(){
 const el=$('#lib');el.classList.remove('stacked-library16');el.innerHTML='<div class="lib-h">快捷键 · 可自定义</div><p class="tip">点按键框，再按新的组合键。修改会保存；输入正文时保留正常文字编辑。</p><div id="shortcutStatus16" role="status">Esc 取消录入；空格/Alt + 左键拖动旋转画布、Tab/Enter 导图手势保留。</div><div class="shortcut-list16">'+SHORTCUTS16.map(([id,label])=>'<div class="shortcut-row16"><span>'+label+'</span><input readonly class="shortcut-capture16" data-shortcut-record="'+id+'" aria-label="'+label+'快捷键" value="'+esc(shortcutDisplay16(shortcutBinding16(id)))+'"><button data-shortcut-clear16="'+id+'" title="清除快捷键">×</button></div>').join('')+'</div><button class="btn sm shortcut-reset16" id="shortcutReset16">恢复全部默认快捷键</button><div class="lib-h">鼠标手势</div><div class="tip">滚轮缩放；Shift+滚轮平移；W/A/S/D 移动画布；旗帜选中时滚轮旋转、Shift+滚轮缩放、Alt 精调。Shift+拖空白框选；双击节点编辑；拖动节点连接点连线。</div>';
 for(const input of $$('.shortcut-capture16',el)){
  input.onfocus=()=>{input.dataset.original=input.value;input.value='按下新按键…';input.classList.add('recording16')};
  input.onblur=()=>{input.value=shortcutDisplay16(shortcutBinding16(input.dataset.shortcutRecord));input.classList.remove('recording16')};
  input.onkeydown=e=>{e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape'){input.blur();shortcutStatus16('已取消录入');return}if(e.isComposing)return;const chord=eventChord16(e);if(!chord)return;const result=setShortcut16(input.dataset.shortcutRecord,chord);if(!result.ok){shortcutStatus16(result.error,true);return}shortcutStatus16('已保存：'+shortcutDisplay16(chord));input.blur()};
 }
 for(const b of $$('[data-shortcut-clear16]',el))b.onclick=()=>{setShortcut16(b.dataset.shortcutClear16,'');const input=$('[data-shortcut-record="'+b.dataset.shortcutClear16+'"]',el);input.value='未设置';shortcutStatus16('已清除，可重新录入')};
 $('#shortcutReset16').onclick=()=>{settings().shortcutOverrides={};save();refreshShortcutHints16();renderShortcutPanel16();shortcutStatus16('已恢复默认快捷键')};
}
function refreshShortcutHints16(){
 for(const [mode,id] of [['select','select'],['pan','pan'],['marquee','marquee'],['ink','ink']]){const button=$('#modebar [data-mode="'+mode+'"]');if(button)button.title=SHORTCUTS16.find(r=>r[0]===id)[1]+'（'+shortcutDisplay16(shortcutBinding16(id))+'）'}
 const saved=$('#status>span:last-child');if(saved)saved.textContent='拖点连线 · '+shortcutDisplay16(shortcutBinding16('delete'))+' 删除 · '+shortcutDisplay16(shortcutBinding16('search'))+' 搜索';
}
function runShortcut16(id){
 if(id==='newCanvas'){if(cur)closeCanvas();openNew();return}if(id==='importText'){$('#fileInput').click();return}if(id==='importAny'){pickAnyFiles();return}if(id==='search'){openSearch();return}
 if(!cur)return;flushInlineHistory();
 const commands={selectAll,copy:()=>copySel(false),cut:()=>copySel(true),paste:pasteClip,duplicate:dupSel,delete:delSel,undo,redo,fit,snapshot:()=>{saveVersion('手动保存');toast('已保存一个历史版本')},bold:()=>{const n=getNode(sel);if(n)toggleBold(n)},black:()=>{const n=getNode(sel);if(n)toggleBlack(n)},select:()=>setMode('select'),pan:()=>setMode('pan'),marquee:()=>setMode('marquee'),ink:()=>setMode(mode==='ink'?'select':'ink'),zoomIn:()=>zoomCenter(1.15),zoomOut:()=>zoomCenter(1/1.15),addNote:()=>addNode('note'),flag:()=>insertFlag(TYPES.flag.color)};commands[id]?.();
}
function handleShortcut16(e){
 if(e.defaultPrevented||e.isComposing||e.keyCode===229)return;
 if($('#present').classList.contains('on')){if(e.key==='Escape'){closePresent();e.preventDefault()}else if(['ArrowRight','ArrowDown',' ','Enter','PageDown'].includes(e.key)){stepPresent(1);e.preventDefault()}else if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){stepPresent(-1);e.preventDefault()}return}
 if(eventChord16(e)==='Ctrl+KeyQ'&&MZ?.quit){e.preventDefault();saveNow15();MZ.quit();return}
 if($('#mNew').classList.contains('on')){if(e.key==='Escape')closeNew();return}
 if($('.mask.on')||longEditor15.classList.contains('on')||pdfReader15.classList.contains('on'))return;
 const active=document.activeElement,typing=active&&(active.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
 if(typing){
  const editable=active.closest('.inline-edit');if(editable&&(shortcutMatches16('bold',e)||shortcutMatches16('black',e))){e.preventDefault();const selected=selectedEditable();if(selected){textRange=selected.range.cloneRange();textNodeId=editable.closest('.node').dataset.id;applyTextCommand(shortcutMatches16('black',e)?'black':'bold')}else{const n=getNode(editable.closest('.node').dataset.id);flushInlineHistory();if(n){if(shortcutMatches16('black',e)){n.black=!n.black;if(n.black)n.bold=true}else if(n.black){n.black=false;n.bold=false}else n.bold=!n.bold;applyNodeLook(n);pushHist();touch();renderInsp()}}return}
  if(e.key==='Escape')active.blur();return;
 }
 const matched=SHORTCUTS16.find(row=>shortcutMatches16(row[0],e));if(matched){e.preventDefault();runShortcut16(matched[0]);return}
 if(!cur)return;if(e.key===' '){spaceDown=true;e.preventDefault();return}if(e.key==='Escape'){closeQ();closeCtx();setSel(null);syncSelUI()}
}
const renderStatus15=renderStatus;renderStatus=function(){renderStatus15();refreshShortcutHints16()};
/* 切到其它窗口时清掉空格状态，避免回来后被残留的空格误触发旋转 */
window.addEventListener('blur',()=>{spaceDown=false});
if(cur)renderLib();refreshShortcutHints16();
