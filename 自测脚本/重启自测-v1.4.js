(async()=>{
  const out=[],ok=(label,value)=>out.push((value?'PASS ':'FAIL ')+label);
  try{
    const saved=store.v14Verification;ok('重启后读取原有数据',!!saved);
    if(saved){
      openCanvas(saved.canvasId);const n=getNode(saved.textNodeId),f=getNode(saved.flagId);
      ok('重启后文字和格式仍在',n.content===saved.text&&n.richText.includes('24px')&&!!$('.node[data-id="'+n.id+'"] span[style*="24px"]'));
      ok('重启后旗帜内容和大小仍在',f.content==='下一面绿色旗帜的内容'&&f.w>32);
      ok('重启后左右面板仍收起',getComputedStyle($('#lib')).display==='none'&&getComputedStyle($('#insp')).display==='none');
      ok('重启后左侧空闲点保持隐藏',settings().showLeftPort===false);
      const fresh=insertFlag('#22C55E');ok('重启后同色旗帜仍使用保存的模板',fresh.content==='下一面绿色旗帜的内容'&&fresh.title==='待处理标记');
      const messages=[],previous=toast;toast=m=>messages.push(m);setSel(fresh.id);syncSelUI();delSel();toast=previous;
      ok('重启后删除不再弹出重复提示',messages.filter(m=>m.startsWith('已删除')).length===0&&settings().deleteHintsShown===2);
      ok('置顶标注状态保留',cur.inkTop!==false&&cur.inkVisible!==false&&inkEl.style.zIndex==='100000');
    }
  }catch(e){out.push('FAIL 异常 '+(e.stack||e))}
  return '\n===REOPEN===\n'+out.join('\n')+'\n===END===\n';
})()
