(async()=>{
 const out=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
 const ok=(name,value,detail)=>out.push((value?'PASS ':'FAIL ')+name+(value?'':' → '+String(detail)));
 const errors=[];addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 try{
  ok('v1.6 模块完整载入',typeof handleShortcut16==='function'&&typeof rotateFlag16==='function'&&typeof openCanvasStyle16==='function');
  Object.assign(settings(),{autoBackup:false,autoVer:false,libraryOpen:false,inspectorOpen:false,firstIncomingLeft:false,showAllPorts:false,showLeftPort:false,wireGap:12,shortcutOverrides:{}});
  const canvas={id:uid(),name:'v1.6 旋转与连接验证',nodes:[],links:[],ink:[],created:Date.now(),updated:Date.now()};store.canvases.push(canvas);openCanvas(canvas.id);
  const nodeEl=n=>$('.node[data-id="'+n.id+'"]',nodesEl),portEl=(n,d)=>$('.port[data-port="'+d+'"]',nodeEl(n));
  const a=addNode('note',50,90),b=addNode('note',470,100),c=addNode('note',470,420);
  a.title='思考起点';a.content='透明背景也保留正文';a.color='#38BDF8';b.color='#FB7185';c.color='#38BDF8';pushHist();renderAll();fit();await wait(40);
  ok('节点库默认隐藏',getComputedStyle($('#lib')).display==='none');
  $('#rail [data-tab="outline"]').click();
  ok('大纲和节点库同时出现在左侧',!!$('#outlineSection16')&&!!$('#nodeLibrarySection16')&&getComputedStyle($('#lib')).display!=='none');
  ok('大纲位于节点库上方',$('#outlineSection16').getBoundingClientRect().bottom<=$('#nodeLibrarySection16').getBoundingClientRect().top+1);
  ok('左侧首个入口是大纲',$('#rail .rbtn').dataset.tab==='outline');
  ok('大纲显示节点名称',$('#outlineItems16').textContent.includes(a.title));
  $('#outlineItems16 [data-id="'+b.id+'"]').click();ok('大纲可定位节点',sel===b.id);
  $('#rail [data-tab="outline"]').click();fit();await wait(30);
  ok('隐藏端口仍保留八方向拖线能力',DIRS.every(d=>getComputedStyle(portEl(a,d)).pointerEvents==='auto'&&getComputedStyle(portEl(a,d)).visibility!=='hidden'));
  ok('闲置点仅显示右侧',DIRS.filter(d=>portEl(a,d).classList.contains('port-shown')).join()==='r');
  setSel(a.id);syncSelUI();await wait(180);ok('选中节点也不会露出闲置四角点',['tl','tr','bl','br'].every(d=>portEl(a,d).matches(':hover')||+getComputedStyle(portEl(a,d)).opacity===0));
  const left=addNode('note',30,400),upper=addNode('note',500,-230),topTarget=addNode('note',700,130);
  addLink(left.id,b.id);ok('普通首条入线默认接左中点',cur.links.find(l=>l.from===left.id&&l.to===b.id).ts==='l');
  addLink(upper.id,topTarget.id);ok('上方来线的默认首条接顶部中点',cur.links.find(l=>l.to===topTarget.id).ts==='t');
  // Hit every invisible handle through elementFromPoint, then dispatch the same drag events as the UI.
  const source=addNode('note',20,50),targets=DIRS.map((d,i)=>addNode('note',410+(i%4)*330,120+Math.floor(i/4)*370));$('.mini').hidden=true;fit();await wait(50);
  for(let i=0;i<DIRS.length;i++){
   const d=DIRS[i],target=targets[i],sp=portEl(source,'r'),tp=portEl(target,d),sr=sp.getBoundingClientRect(),tr=tp.getBoundingClientRect();
   const x=tr.left+tr.width/2,y=tr.top+tr.height/2,hit=document.elementFromPoint(x,y);
   ok('隐藏 '+d+' 端口可被鼠标命中',hit?.closest('.port')?.dataset.port===d,hit?.outerHTML?.slice(0,100));
   sp.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0,clientX:sr.left+sr.width/2,clientY:sr.top+sr.height/2}));
   window.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:x,clientY:y}));
   ok('拖线时预览 '+d+' 目标点',portEl(target,d).classList.contains('port-preview'));
   window.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:x,clientY:y}));
   ok('接线后 '+d+' 点常显',cur.links.some(l=>l.from===source.id&&l.to===target.id&&l.ts===d)&&portEl(target,d).classList.contains('port-connected'));
  }
  const forced=addNode('note',800,400);settings().firstIncomingLeft=true;addLink(a.id,forced.id,'r','br');
  ok('开启规则后第一条入线强制使用左侧',cur.links.find(l=>l.to===forced.id).ts==='l');
  addLink(b.id,forced.id,'r','br');ok('同一节点后续连接仍允许其他方向',cur.links.filter(l=>l.to===forced.id)[1].ts==='br');
  settings().firstIncomingLeft=false;
  const fan=cur.links.filter(l=>l.from===source.id),anchors=fan.map(l=>portPos(source,l.fs,gapOffsets()[l.id+'@'+source.id+'|'+l.fs]));
  ok('多条线共用固定锚点，不再绕节点散开',anchors.every(p=>p.x===anchors[0].x&&p.y===anchors[0].y));
  const laneValues=anchors.map(p=>p.lane);ok('设置线距影响连接点外的曲线间隔',new Set(laneValues).size===fan.length&&laneValues.includes(12)&&laneValues.includes(-12),laneValues);
  const p0=portPos(source,'r',0),p1=portPos(source,'r',60),end=portPos(targets[0],'l');
  ok('增加线距会改变曲线但不移动端点',wirePath(p0,'r',end,'l')!==wirePath(p1,'r',end,'l')&&p0.x===p1.x&&p0.y===p1.y);
  const controls=wireControls16(p1,'r',end,'l'),mid=bezierAt(p1,'r',end,'l',.5);
  ok('线条标签和箭头沿用相同曲线',Math.abs(mid.x-(p1.x+3*controls[0].x+3*controls[1].x+end.x)/8)<.01&&Math.abs(mid.y-(p1.y+3*controls[0].y+3*controls[1].y+end.y)/8)<.01);
  openSet();const gapPaths=$$('#gapSvg .gpath').map(p=>p.getAttribute('d'));ok('设置演示展示固定锚点展开的多条曲线',new Set(gapPaths).size===3);
  $('#firstIncomingLeft16').checked=true;$('#firstIncomingLeft16').dispatchEvent(new Event('change'));ok('设置开关会保存第一条入线规则',settings().firstIncomingLeft===true);$('#mSet').classList.remove('on');

  const flag=insertFlag('#22C55E',{x:350,y:320});setSel(flag.id);syncSelUI();const zoom=view.s;
  stage.dispatchEvent(new WheelEvent('wheel',{deltaY:100,bubbles:true,cancelable:true}));ok('滚轮按角度旋转旗帜而非翻转',flagAngle16(flag)===15&&view.s===zoom);
  stage.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,altKey:true,bubbles:true,cancelable:true}));ok('Alt 滚轮可按 1° 精调',flagAngle16(flag)===14);
  rotateFlag16(flag,346);pushHist();renderAll();ok('旋转满一圈回到 0°',flagAngle16(flag)===0);
  $('#flagAngle16').value='137';$('#flagAngle16').dispatchEvent(new Event('change',{bubbles:true}));ok('工具条可以输入任意角度',flagAngle16(flag)===137&&$('.flag-glyph',nodeEl(flag)).style.transform==='rotate(137deg)');
  const w=flag.w;stage.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,shiftKey:true,bubbles:true,cancelable:true}));ok('Shift 滚轮仍用于旗帜缩放',flag.w>w&&flagAngle16(flag)===137);
  openFlagEditor(flag);$('#flagRotationNumber16').value='271';$('#flagRotationNumber16').dispatchEvent(new Event('input'));$('#saveFlag').click();ok('旗帜编辑弹窗保存 360° 角度',flagAngle16(flag)===271&&!$('#flagFlip').closest('.row').offsetHeight);
  undo();ok('旋转支持撤销',flagAngle16(getNode(flag.id))===137);redo();ok('旋转支持重做',flagAngle16(getNode(flag.id))===271);

  filterOn={};renderAll();$('[data-filter-color16="#38BDF8"]').click();
  ok('选定颜色的节点同时加亮',$$('.node.color-match16').length>=2&&nodeEl(getNode(a.id)).classList.contains('color-match16'));
  ok('其他颜色的节点淡出',nodeEl(getNode(b.id)).classList.contains('dim'));
  $('[data-filter-color16="#FB7185"]').click();ok('颜色支持多选',filterColors16().length===2&&nodeEl(getNode(b.id)).classList.contains('color-match16'));
  $('#filterCustom16').value='#123456';$('#filterCustom16').dispatchEvent(new Event('change'));ok('支持选择画布中没有的颜色',filterColors16().includes('#123456'));
  $('[data-filter-clear16]').click();ok('清除恢复所有节点',filterOn===null&&!$('.node.color-match16')&&!$('.node.dim'));
  const note=getNode(a.id);setSel(note.id);syncSelUI();$('#bgOpacity16').value='0';$('#bgOpacity16').dispatchEvent(new Event('input'));$('#bgOpacity16').dispatchEvent(new Event('change'));
  const ns=getComputedStyle(nodeEl(note)),hs=getComputedStyle($('.node-h',nodeEl(note)));
  ok('背景可设为纯透明',nodeBackground16(note)===0&&ns.backgroundColor==='rgba(0, 0, 0, 0)'&&ns.backgroundImage==='none'&&hs.backgroundImage==='none',ns.background);
  ok('纯透明不降低文字不透明度',ns.opacity==='1'&&$('.inline-edit',nodeEl(note)).textContent===note.content);
  $('[data-set3="bgClear"]').click();ok('关闭背景透明开关可以恢复底色',nodeBackground16(note)===100&&!note.bgClear,nodeBackground16(note));
  $('#bgOpacity16').value='30';$('#bgOpacity16').dispatchEvent(new Event('input'));$('#bgOpacity16').dispatchEvent(new Event('change'));ok('背景支持中间透明度',nodeBackground16(note)===30&&getComputedStyle(nodeEl(note)).opacity==='1');
  note.bgOpacity=0;note.bgClear=false;note.opacity=0;renderAll();ok('整体透明度也可以到零',getComputedStyle(nodeEl(note)).opacity==='0');note.opacity=100;renderAll();
  // Isolate a transparent node and examine exported alpha away from its text.
  const exportCanvas={id:uid(),name:'透明导出验证',nodes:[mk('note',100,100,{title:'透明标题',content:'正文',bgOpacity:0,opacity:100})],links:[],ink:[]};store.canvases.push(exportCanvas);openCanvas(exportCanvas.id);
  const img=await renderCanvasToImage({scale:1,clear:true,ink:false}),ex=img.cv.getContext('2d');
  ok('导出的节点背景也完全透明',ex.getImageData(275,115,10,10).data.every((v,i)=>i%4!==3||v===0));
  ok('透明背景导出仍保留文字像素',ex.getImageData(60,60,200,50).data.some((v,i)=>i%4===3&&v>0));openCanvas(canvas.id);
  for(const style of Object.keys(CANVAS_STYLES16)){updateCanvasAppearance16(style,'#0B1426',true);ok('画布样式生效：'+style,stage.dataset.canvasStyle===style&&(style==='solid'?getComputedStyle(stage).backgroundImage==='none':getComputedStyle(stage).backgroundImage!=='none'))}
  updateCanvasAppearance16('grid','#112233',true);undo();ok('画布样式支持撤销',canvasAppearance16().style===Object.keys(CANVAS_STYLES16).at(-1));redo();ok('画布样式支持重做',canvasAppearance16().style==='grid'&&canvasAppearance16().color==='#112233');
  openCanvasStyle16();$('[data-canvas-preset16="#0B1426"]',$('#mCanvasStyle16')).click();ok('蓝黑纯色预设完全没有点阵',canvasAppearance16().style==='solid'&&getComputedStyle(stage).backgroundImage==='none'&&getComputedStyle(stage).backgroundColor==='rgb(11, 20, 38)');$('#mCanvasStyle16').remove();
  view.x=27;view.y=43;view.s=.8;updateCanvasAppearance16('grid',null);ok('缩放和平移时网格跟随画布',stage.style.backgroundSize.includes('22.4px')&&stage.style.backgroundPosition.includes('27px 43px'));
  saveVersion('画布样式快照');const ver=cur.versions[0];updateCanvasAppearance16('ruled','#123456',true);openHist();$('#histList [data-restore="'+ver.id+'"]').click();ok('历史版本恢复画布样式',canvasAppearance16().style==='grid'&&canvasAppearance16().color==='#0B1426');$('#mHist').classList.remove('on');
  openCanvas(exportCanvas.id);ok('不同画布的样式彼此独立',!cur.appearance);openCanvas(canvas.id);

  $('#rail [data-tab="help"]').click();ok('快捷键面板提供录入入口',$$('.shortcut-capture16').length===SHORTCUTS16.length*2);
  const input=$('[data-shortcut-record="select"]');input.focus();input.dispatchEvent(new KeyboardEvent('keydown',{key:'u',code:'KeyU',bubbles:true,cancelable:true}));
  ok('在快捷键面板按键即可修改',shortcutBinding16('select')==='KeyU'&&input.value==='U');
  const key=(key,code,options={})=>window.dispatchEvent(new KeyboardEvent('keydown',{key,code,bubbles:true,cancelable:true,...options}));
  setMode('pan');key('v','KeyV');ok('修改后旧快捷键停止生效',mode==='pan');key('u','KeyU');ok('修改后的快捷键执行对应功能',mode==='select');
  ok('重复快捷键会明确拒绝',setShortcut16('pan','KeyU').ok===false);ok('系统及固定编辑手势保留',!setShortcut16('pan','Space').ok&&!setShortcut16('pan','Alt+F4').ok);
  const body=$('.node[data-id="'+a.id+'"] .inline-edit',nodesEl);body.focus();setMode('pan');key('u','KeyU');ok('输入文字不会触发自定义工具快捷键',mode==='pan');body.blur();key('u','KeyU');
  ok('可以清除快捷键',setShortcut16('pan','').ok&&shortcutBinding16('pan')==='');
  ok('重做默认仅保留一组快捷键',!shortcutMatches16('redo','Ctrl+KeyY'));setShortcut16('redo','Ctrl+KeyR');ok('修改后重做不再响应旧别名',!shortcutMatches16('redo','Ctrl+KeyY'));
  const before=cur.nodes.length;setShortcut16('addNote','Alt+KeyN');key('n','KeyN',{altKey:true});ok('可给添加便签设置新快捷键',cur.nodes.length===before+1);
  $('#shortcutReset16').click();ok('可以一键恢复默认',shortcutBinding16('select')==='KeyV'&&shortcutBinding16('redo')==='Ctrl+Shift+KeyZ');setShortcut16('addNote','Alt+KeyN');
  setSel(a.id);syncSelUI();const count=cur.nodes.length;key('Delete','Delete',{isComposing:true});ok('输入法组合输入不会删除节点',cur.nodes.length===count);
  updateCanvasAppearance16('solid','#0B1426',true);settings().libraryOpen=false;settings().inspectorOpen=false;settings().firstIncomingLeft=true;settings().showLeftPort=false;applyPanels();fit();
  store.v16Verification={canvasId:canvas.id,flagId:flag.id,noteId:a.id};persistNow();
  const disk=MZ.load().data,dc=disk.canvases.find(x=>x.id===canvas.id);
  ok('角度、透明背景和画布样式写入磁盘',dc.nodes.find(n=>n.id===flag.id).rotation===271&&dc.nodes.find(n=>n.id===a.id).bgOpacity===0&&dc.appearance.color==='#0B1426');
  ok('快捷键和首条入线规则写入磁盘',disk.settings.shortcutOverrides.addNote==='Alt+KeyN'&&disk.settings.firstIncomingLeft===true);
  ok('没有 JavaScript 运行错误',errors.length===0,errors.join(' | '));
 }catch(e){out.push('FAIL 异常 '+(e.stack||e))}
 return out.join('\n');
})()
