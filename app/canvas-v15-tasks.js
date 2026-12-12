'use strict';
function taskRows15(){
 ensureV15();const rows=[];for(const record of allCards15())if(record.n.type==='todo')for(const item of record.n.items||[])rows.push({record,item});return rows;
}
function dueLabel15(value){if(!value)return'无日期';const date=new Date(value);if(!Number.isFinite(date.getTime()))return'日期无效';return new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(date)}
function nextTaskDue15(due,repeat,after=Date.now(),anchorDay){
 const start=new Date(due);if(!Number.isFinite(start.getTime()))throw Error('重复任务需要有效的截止时间');const unit=repeat?.unit||'none',interval=clamp(Math.floor(+repeat?.interval||1),1,365);if(unit==='none')return due;
 const anchor=anchorDay||start.getDate();let steps=0;
 do{
  if(unit==='day')start.setDate(start.getDate()+interval);
  else if(unit==='week')start.setDate(start.getDate()+7*interval);
  else if(unit==='month'){start.setDate(1);start.setMonth(start.getMonth()+interval);const last=new Date(start.getFullYear(),start.getMonth()+1,0).getDate();start.setDate(Math.min(anchor,last))}
  else throw Error('不支持的重复周期');
  if(++steps>15000)throw Error('重复任务的开始时间过早，请调整日期');
 }while(start.getTime()<=after);
 return start.toISOString();
}
function taskChanged15(record){
 if(record.c)record.c.updated=Date.now();else store.cards[record.id]={...record.n,id:record.id};syncSharedCards();
 if(record.c===cur){pushHist();touch();renderAll()}else{save();if(cur)renderNodes();const state=record.c&&MZ15.canvasSessions.get(record.c.id);if(state){state.hist.splice(state.hi+1);state.hist.push(canvasSnapshot15(record.c));state.hi=state.hist.length-1}}
 if($('#mTasks15'))renderTaskCenter15();
}
function completeTask15(nodeId,itemId){
 const r=locate15(nodeId),item=r?.n.items?.find(it=>it.id===itemId);if(!item)return;
 if(!item.d&&item.repeat?.unit&&item.repeat.unit!=='none'){
  item.repeatAnchorDay??=new Date(item.due).getDate();const previous=item.due,next=nextTaskDue15(item.due,item.repeat,Date.now(),item.repeatAnchorDay);
  item.history??=[];item.history.unshift({at:Date.now(),due:previous});item.history=item.history.slice(0,40);item.due=next;item.lastCompleted=Date.now();item.d=false;toast('本次任务已完成，下次：'+dueLabel15(next));
 }else{item.d=!item.d;item.completedAt=item.d?Date.now():null}
 taskChanged15(r);return item;
}
const bodyHTML14=bodyHTML;
bodyHTML=function(n){
 if(n.type!=='todo')return bodyHTML14(n);
 return '<div>'+(n.items||[]).map((item,i)=>'<div class="todo '+(item.d?'done':'')+'" data-i="'+i+'"><span class="cb" role="button" tabindex="0" aria-label="'+(item.d?'标为未完成':'完成任务')+'"></span><span class="tx">'+esc(item.t)+'</span><button class="task-config15" data-task-config="'+i+'" title="截止时间、优先级、重复和提醒">⋯</button>'+(item.due||item.priority==='high'?'<div class="task-meta15 '+(!item.d&&item.due&&new Date(item.due)<new Date()?'overdue':'')+'">'+(item.priority==='high'?'<span>高优先级</span>':'')+(item.due?'<span>'+esc(dueLabel15(item.due))+'</span>':'')+(item.repeat?.unit&&item.repeat.unit!=='none'?'<span>↻ 重复</span>':'')+'</div>':'')+'</div>').join('')+'<div class="todo-add">+ 添加一项</div></div>';
};
document.addEventListener('click',e=>{
 const config=e.target.closest('[data-task-config]'),row=e.target.closest('#nodes .todo');
 if(config&&row){e.preventDefault();e.stopImmediatePropagation();const n=getNode(row.closest('.node').dataset.id);if(n)openTaskEditor15(n.id,n.items[+config.dataset.taskConfig].id);return}
 if(row&&!e.target.closest('input')){e.stopImmediatePropagation();const n=getNode(row.closest('.node').dataset.id);if(!n)return;if(e.target.closest('.cb'))completeTask15(n.id,n.items[+row.dataset.i].id);else if(e.target.closest('.task-meta15'))openTaskEditor15(n.id,n.items[+row.dataset.i].id)}
},true);
nodesEl.addEventListener('keydown',e=>{const cb=e.target.closest('.todo .cb');if(cb&&(e.key===' '||e.key==='Enter')){e.preventDefault();e.stopPropagation();const row=cb.closest('.todo'),n=getNode(row.closest('.node').dataset.id);completeTask15(n.id,n.items[+row.dataset.i].id)}});
function dateTimeInput15(value){if(!value)return'';const date=new Date(value);if(!Number.isFinite(date.getTime()))return'';const two=n=>String(n).padStart(2,'0');return date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate())+'T'+two(date.getHours())+':'+two(date.getMinutes())}
function openTaskEditor15(nodeId,itemId){
 ensureV15();const r=locate15(nodeId),item=r?.n.items?.find(it=>it.id===itemId);if(!item)return;
 const el=dialog15('mTaskEdit15','任务设置','<div class="field"><label>任务内容</label><input class="input" id="taskTitle15"></div><div class="task-form-grid15"><div class="field"><label>截止时间</label><input class="input" id="taskDue15" type="datetime-local"></div><div class="field"><label>优先级</label><select class="input" id="taskPriority15"><option value="high">高</option><option value="normal">普通</option><option value="low">低</option></select></div><div class="field"><label>重复周期</label><select class="input" id="taskRepeat15"><option value="none">不重复</option><option value="day">按天</option><option value="week">按周</option><option value="month">按月</option></select></div><div class="field"><label>每隔多少个周期</label><input class="input" id="taskInterval15" type="number" min="1" max="365" value="1"></div></div><label class="task-remind15"><input type="checkbox" id="taskRemind15">到期提醒</label><p class="m-sub">漫纸打开或在托盘运行时提醒。重复任务完成本次后，会安排下一次；关闭整个程序后不运行提醒。</p>','<button class="btn ghost" data-dismiss15>取消</button><button class="btn primary" id="taskSave15">保存</button>');
 $('#taskTitle15').value=item.t;$('#taskDue15').value=dateTimeInput15(item.due);$('#taskPriority15').value=item.priority||'normal';$('#taskRepeat15').value=item.repeat?.unit||'none';$('#taskInterval15').value=item.repeat?.interval||1;$('#taskRemind15').checked=item.remind!==false;
 $('#taskSave15').onclick=()=>{
  const title=$('#taskTitle15').value.trim(),date=$('#taskDue15').value,unit=$('#taskRepeat15').value;if(!title)return toast('请输入任务内容');if(unit!=='none'&&!date)return toast('重复任务需要设置截止时间');
  const due=date?new Date(date):null;if(due&&!Number.isFinite(due.getTime()))return toast('日期格式无效');
  item.t=title;item.due=due?due.toISOString():null;item.priority=$('#taskPriority15').value;item.repeat={unit,interval:clamp(Math.floor(+$('#taskInterval15').value||1),1,365)};item.remind=$('#taskRemind15').checked;if(due)item.repeatAnchorDay=due.getDate();taskChanged15(r);el.remove();checkTasksDue15();
 };
 $('#taskTitle15').focus();
}
let taskFilter15='open',taskQuery15='';
function openTaskCenter15(){
 const el=dialog15('mTasks15','任务中心','<div class="task-toolbar15"><input class="input" id="taskQuery15" placeholder="搜索任务或画布…"><select class="input" id="taskFilter15"><option value="open">所有未完成</option><option value="today">今天</option><option value="overdue">已逾期</option><option value="upcoming">未来任务</option><option value="done">已完成</option><option value="all">全部任务</option></select></div><div class="task-summary15" id="taskSummary15"></div><div class="cards-list15" id="taskRows15"></div>','<button class="btn primary" id="taskCreate15">新任务</button>');
 $('#taskFilter15').value=taskFilter15;$('#taskQuery15').value=taskQuery15;$('#taskQuery15').oninput=e=>{taskQuery15=e.target.value;renderTaskCenter15()};$('#taskFilter15').onchange=e=>{taskFilter15=e.target.value;renderTaskCenter15()};renderTaskCenter15();
 el.addEventListener('click',e=>{const complete=e.target.closest('[data-task-complete]'),edit=e.target.closest('[data-task-edit]'),locate=e.target.closest('[data-task-locate]');if(complete)completeTask15(complete.dataset.node,complete.dataset.taskComplete);if(edit)openTaskEditor15(edit.dataset.node,edit.dataset.taskEdit);if(locate){el.remove();navigate15(locate.dataset.taskLocate,locate.dataset.canvas)}});
 $('#taskCreate15').onclick=()=>{
  ensureCanvas('待办事项');let n=getNode(sel);if(n?.type!=='todo')n=cur.nodes.find(n=>n.type==='todo');if(!n){const p=freeSpot();n=mk('todo',p.x,p.y,{title:'待办事项',items:[]});cur.nodes.push(n)}
  const item={id:uid(),t:'新任务',d:false,priority:'normal'};n.items.push(item);setSel(n.id);pushHist();touch();renderAll();renderTaskCenter15();openTaskEditor15(n.id,item.id);
 };
}
function renderTaskCenter15(){
 const target=$('#taskRows15');if(!target)return;const all=taskRows15(),now=Date.now(),day=new Date();day.setHours(0,0,0,0);const end=new Date(day);end.setDate(end.getDate()+1);const q=taskQuery15.toLowerCase();
 const rows=all.filter(({record,item})=>{
  if(q&&![item.t,record.n.title,record.c?.name].join(' ').toLowerCase().includes(q))return false;const due=item.due?new Date(item.due).getTime():null;
  if(taskFilter15==='open')return!item.d;if(taskFilter15==='done')return item.d;if(taskFilter15==='today')return!item.d&&due>=day.getTime()&&due<end.getTime();if(taskFilter15==='overdue')return!item.d&&due!==null&&due<now;if(taskFilter15==='upcoming')return!item.d&&due>=end.getTime();return true;
 }).sort((a,b)=>((a.item.d?1:0)-(b.item.d?1:0))||(({high:0,normal:1,low:2}[a.item.priority]??1)-({high:0,normal:1,low:2}[b.item.priority]??1))||((a.item.due?new Date(a.item.due).getTime():Infinity)-(b.item.due?new Date(b.item.due).getTime():Infinity)));
 $('#taskSummary15').textContent=all.filter(r=>!r.item.d).length+' 项未完成 · '+all.filter(r=>!r.item.d&&r.item.due&&new Date(r.item.due).getTime()<now).length+' 项逾期 · 同一共享任务只统计一次';
 target.innerHTML=rows.map(({record:r,item})=>'<div class="task-center-row15 '+(item.d?'done':'')+'"><button class="task-check15" data-task-complete="'+item.id+'" data-node="'+r.id+'" aria-label="切换完成状态">'+(item.d?'✓':'')+'</button><div><b>'+esc(item.t)+'</b><small>'+esc(r.c?.name||'卡片库')+' · '+esc(dueLabel15(item.due))+(item.repeat?.unit&&item.repeat.unit!=='none'?' · 重复':'')+'</small></div><span class="task-priority15 '+(item.priority||'normal')+'">'+({high:'高',normal:'普通',low:'低'}[item.priority]||'普通')+'</span><button class="btn sm" data-task-edit="'+item.id+'" data-node="'+r.id+'">设置</button><button class="btn sm" data-task-locate="'+r.n.id+'" data-canvas="'+(r.c?.id||'')+'">定位</button></div>').join('')||'<p class="empty15">没有符合条件的任务</p>';
}
const taskNotices15=new Set();
async function checkTasksDue15(){
 if(!MZ?.notifyTask)return;for(const {record:r,item} of taskRows15()){
  const due=new Date(item.due).getTime();if(item.d||item.remind===false||!item.due||!Number.isFinite(due)||due>Date.now())continue;
  const key=r.id+':'+item.id+':'+item.due;if(taskNotices15.has(key))continue;taskNotices15.add(key);
  try{const result=await MZ.notifyTask({key,title:item.t,canvasId:r.c?.id,nodeId:r.n.id});if(result.ok&&!result.duplicate)toast('任务到期：'+item.t)}catch(error){taskNotices15.delete(key)}
 }
}
setInterval(()=>{checkTasksDue15();if($('#mTasks15'))renderTaskCenter15()},30000);
const openCanvas15Tasks=openCanvas;openCanvas=function(id){openCanvas15Tasks(id);ensureV15()};
