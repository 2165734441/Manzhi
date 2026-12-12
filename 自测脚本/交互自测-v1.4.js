(async()=>{
  const out=[],wait=ms=>new Promise(r=>setTimeout(r,ms));
  const ok=(label,value,detail)=>out.push((value?'PASS ':'FAIL ')+label+(value?'':' → '+String(detail)));
  window.__errs=[];
  window.addEventListener('error',e=>window.__errs.push(e.message));
  window.addEventListener('unhandledrejection',e=>window.__errs.push(String(e.reason)));
  try{
    const s=settings();Object.assign(s,{libraryOpen:false,inspectorOpen:false,showAllPorts:false,showLeftPort:true,connectionGlow:true,connectionFlow:true,flagPresets:{}});
    store.canvases=seed();
    const canvas={id:uid(),name:'v1.4 交互验证',accent:'#6C8CFF',tags:[],starred:false,created:Date.now(),updated:Date.now(),nodes:[],links:[],view:null};store.canvases.push(canvas);openCanvas(canvas.id);
    ok('节点库默认收起',getComputedStyle($('#lib')).display==='none');
    ok('属性面板默认收起',getComputedStyle($('#insp')).display==='none');
    $('#rail .rbtn[data-tab="nodes"]').click();ok('节点库可展开',getComputedStyle($('#lib')).display!=='none');
    $('#rail .rbtn[data-tab="nodes"]').click();ok('再次点击收起节点库',getComputedStyle($('#lib')).display==='none');
    $('#toggleInspector').click();ok('属性面板可展开',getComputedStyle($('#insp')).display!=='none');$('#toggleInspector').click();
    const a=addNode('note',70,100),b=addNode('note',470,100),c=addNode('note',470,420),d=addNode('note',70,420);fit();await wait(50);
    const ports=n=>$$('.node[data-id="'+n.id+'"] .port-shown');
    ok('普通节点只显示左右两个连接点',ports(a).length===2,ports(a).map(p=>p.dataset.port));
    s.showLeftPort=false;renderAll();ok('可隐藏空闲左点、保留右点',ports(a).length===1&&ports(a)[0].dataset.port==='r');
    addLink(a.id,b.id,'t','b');ok('已有连线的上方端口按需显示',ports(a).some(p=>p.dataset.port==='t'));
    ok('已有连线的下方端口按需显示',ports(b).some(p=>p.dataset.port==='b'));
    s.showAllPorts=true;renderAll();ok('设置可显示全部八个点',ports(a).length===8);s.showAllPorts=false;renderAll();
    const source=$('.node[data-id="'+a.id+'"] .port[data-port="r"]'),sr=source.getBoundingClientRect(),cr=$('.node[data-id="'+c.id+'"]',nodesEl).getBoundingClientRect();
    source.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0,clientX:sr.left+sr.width/2,clientY:sr.top+sr.height/2}));
    window.dispatchEvent(new MouseEvent('mousemove',{bubbles:true,clientX:cr.left+cr.width/2,clientY:cr.top+2}));
    ok('拖入连线时预览目标侧点',!!$('.node[data-id="'+c.id+'"] .port-preview[data-port="t"]'));
    window.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,clientX:cr.left+cr.width/2,clientY:cr.top+2}));
    ok('隐藏端口仍可按位置接线',cur.links.some(l=>l.from===a.id&&l.to===c.id&&l.ts==='t'));
    setSel(a.id);syncSelUI();
    ok('直接关联节点边缘高亮',$('.node[data-id="'+b.id+'"]',nodesEl).classList.contains('connected')&&$('.node[data-id="'+c.id+'"]',nodesEl).classList.contains('connected'));
    ok('无关联节点不发光',!$('.node[data-id="'+d.id+'"]',nodesEl).classList.contains('connected'));
    ok('白色波纹总是指向选中端点',$$('.wire-flow').length===2&&$$('.wire-flow').every(p=>p.dataset.toward===a.id&&p.classList.contains('to-start')));
    setSel(b.id);syncSelUI();ok('换选另一端后波纹反向',$$('.wire-flow').length===1&&!$('.wire-flow').classList.contains('to-start')&&$('.wire-flow').dataset.toward===b.id);
    setSel(null);syncSelUI();ok('取消选择后清除关联高亮和波纹',!$('.wire-flow')&&!$('.node.connected'));
    s.connectionFlow=false;setSel(a.id);syncSelUI();ok('可独立关闭白色波纹',!$('.wire-flow'));s.connectionFlow=true;

    const body=$('.node[data-id="'+a.id+'"] .inline-edit',nodesEl);body.focus();
    const text='直接输入中文，第二行也保留。';body.textContent=text;body.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:text}));
    ok('节点内可直接输入中文',body.isContentEditable&&a.content===text);
    const countBefore=cur.nodes.length;body.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}));ok('编辑文字时 Del 不删除整个节点',cur.nodes.length===countBefore);
    const range=document.createRange();range.setStart(body.firstChild,0);range.setEnd(body.firstChild,4);getSelection().removeAllRanges();getSelection().addRange(range);await wait(30);
    ok('选择文字出现单行工具条',textbar.classList.contains('on')&&getComputedStyle(textbar).flexWrap==='nowrap');
    ok('颜色入口为色环且有悬停色板',$$('.rainbow',textbar).length===2&&$$('.color-popup [data-text-color]',textbar).length===20);
    $('[data-text-command="bold"]',textbar).click();applyTextColor('#FB7185','foreground');styleSelectedText({fontSize:'24px'});
    ok('文字样式只作用于所选片段',a.content===text&&a.richText.includes('24px')&&a.richText.includes('rgb(251, 113, 133)')&&a.richText.includes('font-weight'));
    renderAll();const savedBody=$('.node[data-id="'+a.id+'"] .inline-edit',nodesEl);
    ok('重绘保留富文本和普通文字',savedBody.textContent===text&&!!$('span[style*="24px"]',savedBody));
    const unsafe=cleanRichHTML('<b>保留</b><img src=x onerror=alert(1)><script>alert(1)</script><span onclick="alert(1)" style="color:red">颜色</span>');
    ok('粘贴或恢复富文本过滤事件和脚本',!/<script|<img|onclick|onerror/.test(unsafe)&&unsafe.includes('<b>保留</b>'));
    savedBody.focus();savedBody.blur();hideTextbar();

    const messages=[],oldToast=toast;toast=message=>{messages.push(message)};s.deleteHintsShown=0;localStorage.removeItem('manzhi.deleteHintsShown');
    for(let i=0;i<3;i++){const n=addNode('text',0,0);setSel(n.id);syncSelUI();window.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}))}
    toast=oldToast;ok('前三次 Del 只提醒前两次',messages.filter(m=>m.startsWith('已删除')).length===2,messages.join('|'));
    ok('删除提醒次数持久保存',s.deleteHintsShown===2&&localStorage.getItem('manzhi.deleteHintsShown')==='2');
    setSel(a.id);syncSelUI();openCtxNode(200,180,a);const levels=$('#ctx details.ctx-levels');ok('右键层级默认收起',!!levels&&!levels.open&&$('[data-act="zfront"]',levels).offsetHeight===0,JSON.stringify({open:levels.open,height:levels.querySelector('[data-act=zfront]').offsetHeight,display:getComputedStyle(levels.querySelector('[data-act=zfront]')).display,html:levels.outerHTML.slice(0,300)}));
    $('summary',levels).click();ok('点击后展开层级操作',levels.open);closeCtx();

    cur.ink=[{tool:'pen',color:'#FB7185',size:4,pts:[[100,150],[220,180]]}];drawInk();
    ok('标注支持节点上方的置顶层',inkEl.style.zIndex==='100000');setMode('ink');
    $('[data-ink-layer="top"]',$('#inkbar')).click();ok('标注层可切换到底层',cur.inkTop===false&&inkEl.style.zIndex==='0');
    $('[data-ink-layer="visible"]',$('#inkbar')).click();ok('标注可隐藏',cur.inkVisible===false&&getComputedStyle(inkEl).display==='none');
    $('#toggleInkVisible').click();ok('标注可重新显示',cur.inkVisible===true&&getComputedStyle(inkEl).display!=='none');
    $('[data-ink-layer="top"]',$('#inkbar')).click();setMode('select');

    const f=insertFlag('#22C55E',{x:390,y:280});ok('默认小号绿色旗帜',f.w===32&&f.h===42&&f.color==='#22C55E');
    ok('旗帜没有多余连线点',$$('.node[data-id="'+f.id+'"] .port').length===0);
    openFlagEditor(f);$('#flagName').value='待处理标记';$('#flagContent').value='绿色标记用于待处理事项';$('#saveFlag').click();
    const f2=insertFlag('#22C55E',{x:390,y:355});ok('同色新旗帜继承名称和内容',f2.title===f.title&&f2.content===f.content);
    const red=insertFlag('#FB7185',{x:390,y:430});ok('不同颜色的模板互不干扰',red.title==='旗帜'&&red.content==='');
    openFlagEditor(f2);$('#flagContent').value='下一面绿色旗帜的内容';$('#saveFlag').click();ok('更新模板不改已有旗帜',f.content==='绿色标记用于待处理事项');
    setSel(f2.id);syncSelUI();const zoomBefore=view.s;
    stage.dispatchEvent(new WheelEvent('wheel',{deltaY:100,bubbles:true,cancelable:true}));ok('选中旗帜后滚轮改变朝向',flagAngle16(f2)===15&&view.s===zoomBefore);
    stage.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));ok('反向滚动恢复另一朝向',flagAngle16(f2)===0);
    const width=f2.w;stage.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,shiftKey:true,bubbles:true,cancelable:true}));ok('Shift+滚轮放大旗帜',f2.w>width);
    const flagOnly={flag:true};ok('按旗帜名称搜索定位',searchAll('待处理标记',flagOnly).some(r=>r.n.id===f.id));
    ok('按旗帜内容搜索定位',searchAll('下一面绿色旗帜的内容',flagOnly).some(r=>r.n.id===f2.id));
    ok('按颜色搜索旗帜',searchAll('绿色旗帜',flagOnly).filter(r=>r.c.id===canvas.id).length===2);
    openSearch();sScope=flagOnly;$('#sQ').value='下一面绿色旗帜的内容';runSearch();$('#sRes .sres-i').click();await wait(100);
    ok('搜索结果点击后跳到旗帜',cur.id===canvas.id&&sel===f2.id&&flagbar.classList.contains('on'));

    const link=addNode('link',850,260);beginEdit(link);$('#linkName').value='示例网站';$('#linkUrl').value='example.com';$('#linkText').value='打开示例';$('#saveLink').click();
    ok('链接可直接填写并补全 https',link.url==='https://example.com/');
    const captured=[],originalOpen=openBrowserUrl;openBrowserUrl=async value=>{captured.push(value);return true};
    $('.node[data-id="'+link.id+'"] a').click();openBrowserUrl=originalOpen;
    ok('点击链接进入系统浏览器打开入口',captured.length===1&&captured[0]===link.url&&typeof MZ.openUrl==='function');
    ok('网页链接校验禁止执行本地协议',normalizeExternalUrl('javascript:alert(1)')===null&&normalizeExternalUrl('file:///C:/Windows')===null);
    const temporary=insertFlag('#38BDF8');undo();ok('一次撤销即可撤回插旗',!getNode(temporary.id));redo();ok('重做恢复旗帜',!!getNode(temporary.id));setSel(temporary.id);delSel();
    fit();const exported=await renderCanvasToImage({scale:1,ink:true});ok('富文本、旗帜和置顶标注可导出',!!exported&&exported.cv.toDataURL('image/png').length>5000);
    s.libraryOpen=false;s.inspectorOpen=false;s.showAllPorts=false;s.showLeftPort=false;applyPanels();
    store.v14Verification={canvasId:canvas.id,flagId:f2.id,textNodeId:a.id,text};persistNow();
    const disk=MZ.load().data;
    ok('新设置、旗帜模板和富文本写入本地数据',disk.settings.flagPresets['#22C55E'].content===f2.content&&disk.canvases.find(x=>x.id===canvas.id).nodes.find(x=>x.id===a.id).richText.includes('24px'));
    setSel(a.id);syncSelUI();fit();
    ok('没有 JavaScript 错误',window.__errs.length===0,window.__errs.join(' | '));
  }catch(e){out.push('FAIL 异常 '+(e.stack||e))}
  return '\n===INTERACTIONS===\n'+out.join('\n')+'\n===END===\n';
})()
