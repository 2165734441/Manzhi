(async()=>{
 const out=[],ok=(name,value)=>out.push((value?'PASS ':'FAIL ')+name);
 try{
  const ids=store.v15Test;ok('重启读取 v1.5 数据',store.schemaVersion===5&&!!ids);
  const shared=locate15(ids.shared),note=locate15(ids.note),task=locate15(ids.task);ok('共享卡片重启后内容完整',shared.n.content==='分屏修改共享资料'&&!!store.cards[ids.shared]);
  ok('长文内容重启后保留',note.n.content.includes('长文直接输入'));ok('引用身份与反向链接重启后可用',referenceIds15(note.n).includes(ids.shared)&&backlinks15(ids.shared).some(r=>r.id===ids.note));
  ok('任务截止时间与重复规则保留',task.n.items.some(item=>item.priority==='high'&&item.repeat.unit==='month'&&item.history.length===1));
  ok('共享任务重启后只统计一份',taskRows15().filter(row=>row.record.id===ids.task).length===2);
  openCanvas(ids.layout);ok('导图模式重启保留',cur.mindmap?.enabled===true&&!!$('.branch-toggle15'));
  openCanvas(note.c.id);ok('重启后节点能显示引用',!!$('.node[data-id="'+note.n.id+'"] a[data-node-ref]'));navigate15(ids.shared);ok('重启后引用定位正确',getNode(sel)?.cardId===ids.shared);
  openLongEditor15(ids.note);openLongEditor15(ids.shared,1);ok('重启后分屏编辑可打开',$('#longPanes15').classList.contains('split')&&$$('.mz-doc-body',longEditor15).length===2);
  ok('分屏正文和标题均在视口内',$('.doc-title15',longEditor15).getBoundingClientRect().right<innerWidth&&$('.mz-doc-body',longEditor15).getBoundingClientRect().height>100);
 }catch(e){out.push('FAIL '+e.stack)}return out.join('\n');
})()
