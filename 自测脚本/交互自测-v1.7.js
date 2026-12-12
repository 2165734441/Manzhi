(async()=>{
 const checks=[],pause=ms=>new Promise(r=>setTimeout(r,ms));
 const ok=(label,value,detail)=>checks.push((value?'PASS ':'FAIL ')+label+(value?'':' → '+String(detail)));
 const errors=[];addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 try{
  Object.assign(settings(),{autoBackup:false,autoVer:false,libraryOpen:false,inspectorOpen:false,shortcutOverrides:{},secondaryShortcuts17:{},mouseFree17:{enabled:false},toolbarHidden17:[]});
  const canvas={id:uid(),name:'v1.7 键盘与置顶验证',nodes:[],links:[],ink:[],created:Date.now(),updated:Date.now()};store.canvases.push(canvas);openCanvas(canvas.id);
  const a=addNode('note',80,100),b=addNode('note',480,230);a.title='放大阅读';a.content='置顶窗口里的文字，可以独立缩放。';b.title='键盘连接';b.content='上下左右移动画布。';setSel(a.id);renderAll();document.activeElement?.blur();
  ok('新增模块完整载入',typeof openPin17==='function'&&typeof openMouseFree17==='function'&&typeof openCommands17==='function');
  const desktop=await MZ.desktopState();ok('主窗口隐藏原生白色菜单',desktop.menuVisible===false);ok('主窗口置顶默认关闭',desktop.mainTop===false);ok('外部置顶每次启动默认关闭',desktop.external.enabled===false);
  ok('未主动确认不能开启外部置顶',!(await MZ.externalPinEnable({})).ok);ok('未开启不能读取外部窗口列表',!(await MZ.externalPinList()).ok);ok('无效全局快捷键不会开启服务',!(await MZ.externalPinEnable({confirmed:true,hotkeys:['Space']})).ok);
  ok('工具栏按钮具有图标和名称提示',$$('#editor .tbar>button:not([hidden])').every(el=>el.querySelector('svg')&&el.getAttribute('aria-label')));
  ok('工具栏常驻按钮不显示文字',$$('#editor .tbar>button').every(el=>!el.textContent.trim()));
  ok('工作台不再重复显示画布样式',!document.getElementById('styleMenu16'));
  showTheme17();ok('主题小窗含画布样式',$('#themePopover17').textContent.includes('田字格')&&$('#themePopover17').textContent.includes('十字线'));
  const hidden=$('[data-tool-visible17="exportBtn"]',themePopover17);hidden.checked=false;hidden.dispatchEvent(new Event('change',{bubbles:true}));ok('可在主题小窗配置工具栏图标',$('#exportBtn').hidden&&settings().toolbarHidden17.includes('exportBtn'));closeFlyouts17();
  for(const style of ['field','crossLines']){updateCanvasAppearance16(style,'#0B1426');ok(style+' 可显示连续线条',stage.style.backgroundImage.includes(style==='field'?'svg':'linear-gradient'));view.x=33;view.y=47;view.s=1.3;applyView();ok(style+' 图案跟随缩放',stage.style.backgroundSize.includes('145.6'));const c=document.createElement('canvas');c.width=c.height=260;const ctx=c.getContext('2d');drawCanvasPattern17(ctx,260,260,1,{x:0,y:0});const pixels=ctx.getImageData(0,0,260,260).data;ok(style+' 导出包含线条',pixels.some((v,i)=>i%4===3&&v>0))}
  const initial={...view};moveCanvas17(1,-1);ok('方向键动作按固定距离平移画布',view.x===initial.x+60&&view.y===initial.y-60);ok('画布平移位置会保存',cur.view.x===view.x&&cur.view.y===view.y);
  ok('第二组快捷键默认全部留空',SHORTCUTS16.every(([id])=>!secondaryShortcut17(id)));ok('默认不再提供隐式第二组删除键',!shortcutMatches16('delete','Backspace'));ok('默认不再提供隐式第二组重做键',!shortcutMatches16('redo','Ctrl+KeyY'));
  ok('可设置第二组快捷键',setShortcut16('panUp','KeyW',1).ok);ok('主副两组都可匹配',shortcutMatches16('panUp','ArrowUp')&&shortcutMatches16('panUp','KeyW'));ok('第二组冲突能阻止保存',!setShortcut16('panDown','KeyW',1).ok);ok('同一操作两组不允许重复',!setShortcut16('panUp','ArrowUp',1).ok);ok('退出系统组合不能被覆盖',!setShortcut16('panUp','Alt+F4',1).ok);setShortcut16('panUp','',1);
  settings().libraryOpen=true;libTab='help';renderLib();ok('每个功能显示两组快捷键输入',$$('.shortcut-capture16',$('#lib')).length===SHORTCUTS16.length*2);settings().libraryOpen=false;applyPanels();
  openMouseFree17();$('#confirmKeyboard17').click();ok('快捷键不完整不能开启无鼠标模式',!settings().mouseFree17.enabled&&!!$('#mKeyboard17'));$('#suggestKeyboard17').click();ok('建议快捷键不会自动开启模式',!settings().mouseFree17.enabled);ok('建议快捷键先留在草稿中',shortcutBinding16('nextNode')==='');$('#mKeyboard17 [data-dismiss15]').click();ok('取消设置不改变原有按键',!settings().mouseFree17.enabled&&shortcutBinding16('nextNode')==='');
  openMouseFree17();$('#suggestKeyboard17').click();$('#confirmKeyboard17').click();ok('明确确认后开启无鼠标模式',settings().mouseFree17.enabled&&keyboardValid17());ok('无鼠标模式显示命令提示',$('#keyboardBadge17').classList.contains('on'));ok('确认后仍没有自动设置第二组',SHORTCUTS16.every(([id])=>!secondaryShortcut17(id)));
  setSel(a.id);cycleNode17(1);ok('键盘下一节点可定位',sel===b.id);cycleNode17(-1);ok('键盘上一节点可定位',sel===a.id);
  openKeyboardLink17();ok('键盘连线预填当前节点',$('#keyLinkFrom17').value===a.id&&$('#keyLinkTo17').value===b.id);$('#keyLinkSideB17').value='tr';$('#keyLinkConfirm17').click();ok('键盘连线支持八方向',cur.links.some(l=>l.from===a.id&&l.to===b.id&&l.ts==='tr'));
  openCommands17();$('#commandQuery17').value='其他软件窗口';$('#commandQuery17').dispatchEvent(new Event('input'));ok('命令面板可按功能名称筛选',$$('.command-row17').length===1);$('#mCommands17 [data-dismiss15]')?.click();$('#mCommands17')?.remove();
  setShortcut16('panUp','KeyW',1);ok('必需按键有变化会暂停模式',settings().mouseFree17.enabled===false);openMouseFree17();$('#confirmKeyboard17').click();ok('再次确认后可恢复模式',settings().mouseFree17.enabled===true);
  setShortcut16('search','Ctrl+Alt+KeyF',1);ok('非必需功能增加第二组不影响已确认模式',settings().mouseFree17.enabled===true);
  setSel(a.id);renderAll();const content=await selectedPayload17();ok('置顶提取当前节点内容',content.items[0].text.includes('独立缩放'));
  const text=$('.node[data-id="'+a.id+'"] .inline-edit'),range=document.createRange();range.selectNodeContents(text);range.setEnd(text.firstChild,2);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);ok('可仅置顶选中的文字片段',(await selectedPayload17()).items[0].text.length===2);selection.removeAllRanges();hideTextbar();
  const pic=document.createElement('canvas');pic.width=pic.height=20;pic.getContext('2d').fillRect(0,0,20,20);const bitmap=pic.toDataURL('image/png'),image=addNode('image',700,100);image.asset=saveAssetBytes('置顶图片.png',Uint8Array.from(atob(bitmap.split(',')[1]),ch=>ch.charCodeAt(0)),'image/png');setSel(image.id);renderAll();const imagePayload=await selectedPayload17();ok('本地附件图片可转为置顶图片',imagePayload.items[0].image?.startsWith('data:image/png;base64,'));setSel(a.id);selSet.add(image.id);syncSelUI();ok('文字和图片可一起置顶',(await selectedPayload17()).items.length===2);cur.nodes=cur.nodes.filter(n=>n.id!==image.id);setSel(a.id);renderAll();
  await openPin17();ok('置顶预览提供纯透明与局部背景',$('#pinBackground17').options.length===3);$('#pinBackground17').value='clear';$('#pinScale17').value='200';$('#pinAlpha17').value='0';$('#pinConfirm17').click();await pause(700);const pinned=await MZ.desktopState();ok('内容浮窗创建后处于置顶状态',pinned.pinCount===1&&pinned.pins[0].alwaysOnTop);ok('纯透明和放大参数传给浮窗',pinned.pins[0].preferences.mode==='clear'&&pinned.pins[0].preferences.zoom===2&&pinned.pins[0].preferences.alpha===0);
  ok('主窗口可独立开启置顶',(await MZ.setMainTop(true)).mainTop);ok('主窗口可取消置顶',!(await MZ.setMainTop(false)).mainTop);
  updateCanvasAppearance16('field','#0B1426');saveNow15();await pause(100);ok('新增设置能写入笔记数据',MZ.load().data.settings.secondaryShortcuts17.search==='Ctrl+Alt+KeyF');ok('前端运行没有未捕获错误',errors.length===0,errors.join(';'));
 }catch(e){ok('自测流程完成',false,e.stack)}return checks.join('\n');
})()

