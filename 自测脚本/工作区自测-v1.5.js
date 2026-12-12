(async()=>{
 const out=[],wait=ms=>new Promise(r=>setTimeout(r,ms)),ok=(label,value,detail)=>out.push((value?'PASS ':'FAIL ')+label+(value?'':' → '+String(detail)));
 const errors=[];window.addEventListener('error',e=>errors.push(e.message));window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 try{
  settings().autoBackup=false;store.canvases=seed();store.cards={};MZ15.canvasSessions.clear();MZ15.tabs=[];hydrateCards();
  const make=name=>({id:uid(),name,accent:'#6C8CFF',tags:[],created:Date.now(),updated:Date.now(),nodes:[],links:[],ink:[],view:null});
  const a=make('研究画布 A'),b=make('计划画布 B');store.canvases.push(a,b);openCanvas(a.id);
  const original=addNode('note',80,80);original.title='共享资料';original.content='最初的资料';pushHist();touch();renderAll();
  const shared=sharePlacement15(original.id,b.id);ok('跨画布共享卡片保留内容',shared.content==='最初的资料'&&shared.cardId===original.cardId&&shared.id!==original.id);
  shared.x=500;shared.w=390;shared.content='在 B 修改后的资料';delete shared.richText;pushHist();touch();renderAll();
  ok('修改共享卡片同步到原画布',original.content==='在 B 修改后的资料');ok('共享卡片位置大小相互独立',original.x===80&&original.w!==390);
  undo();ok('撤销共享修改同步回其他画布',original.content==='最初的资料',original.content);redo();ok('重做共享修改同步到其他画布',original.content==='在 B 修改后的资料',original.content);
  setSel(shared.id);copySel(false);pasteClip();const copy=getNode(sel);copy.content='独立副本修改';pushHist();touch();ok('普通复制保持独立',!copy.cardId&&original.content==='在 B 修改后的资料');
  openCanvas(a.id);ok('画布标签页可切换',$$('[data-canvas-tab]').length===2&&cur.id===a.id);const oldHi=hi;openCanvas(b.id);openCanvas(a.id);ok('切换画布保留撤销历史',hi===oldHi);
  const note=addNode('note',500,100);note.title='引用笔记';note.content='';renderAll();const body=$('.node[data-id="'+note.id+'"] .inline-edit');body.focus();body.textContent='@共享';const range=document.createRange();range.selectNodeContents(body);range.collapse(false);getSelection().removeAllRanges();getSelection().addRange(range);body.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:'@共享'}));
  ok('输入 @ 出现引用候选',mention15.classList.contains('on')&&mentionState15.cards.some(r=>r.id===original.cardId));chooseMention15(mentionState15.cards.findIndex(r=>r.id===original.cardId));body.blur();flushInlineHistory();
  ok('选择候选插入可点击引用',note.richText.includes('data-node-ref')&&referenceIds15(note).includes(original.cardId));ok('反向链接自动发现引用者',backlinks15(original.cardId).some(r=>r.id===note.id));
  renderAll();ok('重绘后引用仍存在',!!$('.node[data-id="'+note.id+'"] a[data-node-ref]'));$('.node[data-id="'+note.id+'"] a[data-node-ref]').click();ok('点击引用定位目标',getNode(sel)?.cardId===original.cardId);
  const parsed=cleanRichHTML('<a data-node-ref="'+original.cardId+'" onclick="alert(1)" href="javascript:alert(1)">引用</a><a href="javascript:alert(1)">危险</a>');ok('引用保留且脚本被过滤',parsed.includes('manzhi://node/')&&!parsed.includes('onclick')&&!parsed.includes('javascript:'));
  ok('Markdown 支持稳定节点引用',md('[['+original.cardId+'|共享资料]]').includes('data-node-ref="'+original.cardId+'"'));
  openRelations15(original.cardId);ok('引用关系面板列出反向链接',$('#mRelations15').textContent.includes('引用笔记'));$('#mRelations15').remove();
  openLongEditor15(note.id);ok('长文工作区打开',longEditor15.classList.contains('on'));const pane=$('[data-doc-pane="0"]',longEditor15),doc=$('.mz-doc-body',pane);doc.focus();doc.textContent='长文直接输入，离开画布也会自动保存。';doc.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));
  ok('长文编辑同步回节点',note.content==='长文直接输入，离开画布也会自动保存。');
  openLongEditor15(original.cardId,1);ok('可以左右分屏打开两篇笔记',$('#longPanes15').classList.contains('split')&&!!$('[data-doc-pane="1"] .mz-doc-body',longEditor15));
  const right=$('[data-doc-pane="1"] .mz-doc-body',longEditor15);right.focus();right.textContent='分屏修改共享资料';right.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}));ok('分屏编辑同步所有共享位置',original.content==='分屏修改共享资料'&&locate15(shared.id).n.content==='分屏修改共享资料');
  closeLongEditor15();ok('关闭工作区后正文保留',!longEditor15.classList.contains('on')&&getNode(note.id).content.includes('长文直接输入'));
  openCardLibrary15();$('#cardQuery15').value='共享资料';$('#cardQuery15').dispatchEvent(new Event('input'));ok('卡片库按共享身份去重',$$('[data-card-row="'+original.cardId+'"]', $('#mCards15')).length===1);$('#mCards15').remove();
  const layoutCanvas=make('导图排版');store.canvases.push(layoutCanvas);openCanvas(layoutCanvas.id);
  const root=addNode('note',40,50),child=addNode('note',50,70),child2=addNode('note',60,80),grand=addNode('note',70,90),locked=addNode('note',1200,80);root.title='中心主题';child.title='子主题 A';child2.title='子主题 B';grand.title='详细说明';locked.locked=true;addLink(root.id,child.id);addLink(root.id,child2.id);addLink(child.id,grand.id);renderAll();
  const before=JSON.stringify(cur.nodes.map(n=>({id:n.id,x:n.x,y:n.y})));setSel(root.id);openLayout15();ok('排版预览不修改原坐标',JSON.stringify(cur.nodes.map(n=>({id:n.id,x:n.x,y:n.y})))===before);
  $('#layoutKind15').value='mindmap';$('#layoutKind15').dispatchEvent(new Event('change'));$('#applyLayout15').click();ok('应用思维导图启用分支工具',cur.mindmap.enabled&&!!$('.node[data-id="'+root.id+'"] [data-branch-toggle]'));ok('锁定节点不参与排版',locked.x===1200&&locked.y===80);
  const mobile=cur.nodes.filter(n=>!n.locked),overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+nodeH(b)&&a.y+nodeH(a)>b.y;ok('导图节点不重叠',mobile.every((a,i)=>mobile.slice(i+1).every(b=>!overlap(a,b))));undo();ok('自动排版可撤销',JSON.stringify(cur.nodes.map(n=>({id:n.id,x:n.x,y:n.y})))===before);redo();
  $('.node[data-id="'+root.id+'"] [data-branch-toggle]').click();ok('折叠分支隐藏后续节点',nodeHidden(getNode(child.id))&&nodeHidden(getNode(grand.id)));focusNode(grand.id);ok('定位自动展开被折叠分支',!nodeHidden(getNode(grand.id)));
  setSel(root.id);document.activeElement?.blur();const count=cur.nodes.length;const branch=addBranch15();ok('可添加子分支并自动布局',cur.nodes.length===count+1&&cur.links.some(l=>l.from===root.id&&l.to===branch.id));await wait(20);document.activeElement?.blur();
  const cycle=layoutPlan15([root,child,child2],[{from:root.id,to:child.id},{from:child.id,to:child2.id},{from:child2.id,to:root.id}],'lr',root.id);ok('有环连线仍可完成排版',Object.keys(cycle).length===3&&Object.values(cycle).every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
  const todo=addNode('todo',100,900);todo.items=[{id:uid(),t:'检查任务设置',d:false,priority:'normal'}];pushHist();touch();renderAll();const task=todo.items[0];openTaskEditor15(todo.id,task.id);$('#taskTitle15').value='高优先级重复任务';$('#taskDue15').value='2031-01-31T10:30';$('#taskPriority15').value='high';$('#taskRepeat15').value='month';$('#taskSave15').click();
  ok('任务保存日期优先级与重复',task.priority==='high'&&task.repeat.unit==='month'&&!!task.due);const feb=nextTaskDue15(task.due,task.repeat,new Date('2031-02-01T00:00:00').getTime(),31);ok('月底重复日期正确落在二月底',new Date(feb).getMonth()===1&&new Date(feb).getDate()===28);
  const march=nextTaskDue15(feb,task.repeat,new Date('2031-03-01T00:00:00').getTime(),31);ok('月末重复保留原来的 31 日',new Date(march).getMonth()===2&&new Date(march).getDate()===31);
  completeTask15(todo.id,task.id);ok('完成重复任务安排下一次',task.d===false&&task.history.length===1&&new Date(task.due)>new Date('2031-01-31T10:30'));
  const normal={id:uid(),t:'普通任务',d:false};todo.items.push(normal);pushHist();touch();renderAll();const tx=$('.node[data-id="'+todo.id+'"] .todo[data-i="1"] .tx');tx.click();ok('点击任务文字不会误标完成',normal.d===false);$('.node[data-id="'+todo.id+'"] .todo[data-i="1"] .cb').click();ok('点击复选框完成任务',normal.d===true);
  openTaskCenter15();ok('任务中心汇总跨画布任务',$('#taskRows15').textContent.includes('高优先级重复任务'));$('#taskFilter15').value='done';$('#taskFilter15').dispatchEvent(new Event('change'));ok('完成任务可以筛选查看',$('#taskRows15').textContent.includes('普通任务'));$('#mTasks15').remove();
  const currentTask=locate15(todo.id).n,linkedTask=sharePlacement15(todo.id,b.id);ok('共享任务只统计一次',taskRows15().filter(r=>r.item.id===task.id).length===1);completeTask15(linkedTask.id,normal.id);ok('共享任务勾选同步回原画布',currentTask.items.find(i=>i.id===normal.id).d===false);
  a.nodes=a.nodes.filter(n=>n.id!==original.id);ok('移除原始放置后共享卡片仍可定位',locate15(original.cardId)?.n.id===shared.id);
  store.v15Test={a:a.id,b:b.id,shared:original.cardId,note:note.id,task:todo.cardId||todo.id,layout:layoutCanvas.id};persistNow();ok('新数据结构写入磁盘',MZ.load().data.schemaVersion===5&&!!MZ.load().data.cards[original.cardId]);
  openCanvas(a.id);appendReference15(getNode(note.id),original.cardId);persistNow();fit();await wait(100);ok('工作区没有 JavaScript 错误',errors.length===0,errors.join(' | '));
 }catch(error){out.push('FAIL 未捕获异常 '+(error.stack||error))}
 return '\n===WORKSPACE_V15===\n'+out.join('\n')+'\n===END===\n';
})()
