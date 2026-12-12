(async()=>{
 const out=[],ok=(name,value)=>out.push((value?'PASS ':'FAIL ')+name);
 try{
  const saved=store.v16Verification;ok('可读取 v1.6 验证存档',!!saved);
  if(saved){openCanvas(saved.canvasId);const flag=getNode(saved.flagId),note=getNode(saved.noteId);
   ok('重启保留旗帜 271° 旋转',flag.rotation===271&&$('.node[data-id="'+flag.id+'"] .flag-glyph').style.transform==='rotate(271deg)');
   ok('重启保留完全透明背景',note.bgOpacity===0&&getComputedStyle($('.node[data-id="'+note.id+'"]')).backgroundColor==='rgba(0, 0, 0, 0)');
   ok('重启保留蓝黑纯色画布',canvasAppearance16().style==='solid'&&canvasAppearance16().color==='#0B1426'&&stage.style.backgroundImage==='none');
   ok('重启保留自定义快捷键',shortcutBinding16('addNote')==='Alt+KeyN');
   ok('重启保留首线左侧规则',settings().firstIncomingLeft===true);
   ok('重启仍隐藏闲置左侧连接点',settings().showLeftPort===false);
   ok('重启左右侧面板均保持关闭',getComputedStyle($('#lib')).display==='none'&&getComputedStyle($('#insp')).display==='none');
   const before=cur.nodes.length;window.dispatchEvent(new KeyboardEvent('keydown',{key:'n',code:'KeyN',altKey:true,bubbles:true,cancelable:true}));ok('重启后新快捷键实际可用',cur.nodes.length===before+1);
  }
 }catch(e){out.push('FAIL '+(e.stack||e))}return out.join('\n');
})()
