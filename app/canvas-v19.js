/* v1.9: 左键拖空白平移；空格/Alt + 左键锁定指针，以鼠标按下的画布坐标为中心 360° 旋转。
   本文件最后加载，只叠加导航相关行为，不改节点与连线数据。 */
'use strict';
const MZ19={rotating:false,pivot:null,vx:0,vy:0,lastAngle:null,hadLock:false,lockTime:0,fallback:false,gridKey:'',hint:null,cleanup:null};

/* ================= 随画布旋转的背景网格 ================= */
const grid19=document.createElement('div');
grid19.id='grid19';grid19.className='grid19';
stage.insertBefore(grid19,stage.firstChild);
/* stage 自身背景会被置空；样式源单独保存，避免下一次同步读到 none 后把网格藏掉 */
MZ19.bgImage=stage.style.backgroundImage;MZ19.bgSize=stage.style.backgroundSize;
function syncGrid19(){
  const W=stage.clientWidth,H=stage.clientHeight;
  if(!W||!H)return;
  const img=MZ19.bgImage||stage.style.backgroundImage;
  if(!img||img==='none'){grid19.style.display='none';return}
  grid19.style.display='block';
  const S=Math.ceil(1.35*Math.hypot(W,H)),C={x:W/2,y:H/2};
  const key=W+'x'+H;
  if(MZ19.gridKey!==key){
    MZ19.gridKey=key;
    grid19.style.width=S+'px';grid19.style.height=S+'px';
    grid19.style.left=(C.x-S/2)+'px';grid19.style.top=(C.y-S/2)+'px';
  }
  grid19.style.transform='rotate('+(view.rot||0)+'deg)';
  grid19.style.backgroundImage=img;
  grid19.style.backgroundSize=MZ19.bgSize||stage.style.backgroundSize;
  const a=(view.rot||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),dx=view.x-C.x,dy=view.y-C.y;
  grid19.style.backgroundPosition=(S/2+c*dx+s*dy)+'px '+(S/2-s*dx+c*dy)+'px';
  stage.style.backgroundImage='none';
}
const applyCanvasAppearance19b=applyCanvasAppearance16;
applyCanvasAppearance16=function(){
  applyCanvasAppearance19b();
  MZ19.bgImage=stage.style.backgroundImage;MZ19.bgSize=stage.style.backgroundSize;
  syncGrid19();
};
/* 窗口/侧栏尺寸变化时重算网格层尺寸，避免露出没有图案的边 */
if(typeof ResizeObserver==='function')new ResizeObserver(()=>syncGrid19()).observe(stage);

/* ================= 画面角度小标：点击恢复 0° ================= */
const rotPill19=document.createElement('div');
rotPill19.className='pill rot19p';
rotPill19.innerHTML='<button id="rotReset19" title="当前画布角度；点击恢复 0°">0°</button>';
$('#stage .hud').appendChild(rotPill19);
const normDeg19=n=>{n=Number(n)||0;n=((n%360)+360)%360;return Math.abs(n)>359.95?0:n};
function syncRotChip19(){
  const n=normDeg19(view.rot);
  const b=$('#rotReset19');
  if(b)b.textContent=Math.round(n)+'°';
  rotPill19.classList.toggle('on',Math.abs(n)>0.05);
}
$('#rotReset19').addEventListener('click',e=>{
  e.preventDefault();e.stopPropagation();
  if(!cur)return;
  rotateAround19(stage.clientWidth/2,stage.clientHeight/2,-(view.rot||0));
  cur.view={x:view.x,y:view.y,s:view.s,rot:view.rot||0};save();
});
const applyView19b=applyView;
applyView=function(){applyView19b();syncRotChip19()};

/* ================= 鼠标锚点旋转（空格 / Alt + 左键拖动） =================
   旋转中心是按下鼠标时所在的画布坐标；旋转过程中用 anchorW 反算 view，
   所以鼠标下的那块画布内容始终停在原地，不会绕画布中心翻转。 */
function rotateAround19(px,py,deg){
  if(!deg)return;
  const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),dx=view.x-px,dy=view.y-py;
  view.x=px+dx*c-dy*s;
  view.y=py+dx*s+dy*c;
  view.rot=normDeg19((view.rot||0)+deg);
  applyView();
  updateRotHint19();
}
function applyRotAnchor19(deg){
  const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),scale=view.s;
  view.rot=normDeg19(deg);
  /* 由世界锚点反算平移：anchorW 在屏幕上的位置始终等于 anchorS */
  view.x=MZ19.anchorS.x-(MZ19.anchorW.x*c-MZ19.anchorW.y*s)*scale;
  view.y=MZ19.anchorS.y-(MZ19.anchorW.x*s+MZ19.anchorW.y*c)*scale;
  applyView();
  updateRotHint19();
}
function updateRotHint19(){
  if(!MZ19.hint)return;
  const txt=MZ19.hint.querySelector('.txt');
  if(txt)txt.innerHTML='绕鼠标旋转 '+Math.round(normDeg19(view.rot))+'°<small>锚点保留原画布坐标 · 松开空格/Alt 或 Esc 结束</small>';
  const ring=MZ19.hint.querySelector('.ring');
  if(ring)ring.style.transform='rotate('+(view.rot||0)+'deg)';
}
function endRotate19(){
  if(!MZ19.rotating)return;
  MZ19.rotating=false;clearTimeout(MZ19.lockTimer);
  MZ19.fallback=false;
  document.body.classList.remove('mz19-rotating');
  stage.classList.remove('rotating19');
  if(MZ19.cleanup){MZ19.cleanup();MZ19.cleanup=null}
  if(MZ19.hint){MZ19.hint.remove();MZ19.hint=null}
  if(MZ19.dot){MZ19.dot.remove();MZ19.dot=null}
  if(document.pointerLockElement){try{document.exitPointerLock()}catch{}}
  MZ19.pivot=null;MZ19.lastAngle=null;MZ19.hadLock=false;MZ19.anchorS=null;MZ19.anchorW=null;MZ19.startRot=null;MZ19.total=0;MZ19.key='';
  if(cur){cur.view={x:view.x,y:view.y,s:view.s,rot:view.rot||0};save();}
}
function startRotate19(e,key){
  if(!cur||MZ19.rotating)return;
  const r=stage.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
  MZ19.rotating=true;MZ19.pivot={x:px,y:py};MZ19.anchorS={x:px,y:py};MZ19.anchorW=toWorld(e.clientX,e.clientY);MZ19.startRot=view.rot||0;MZ19.total=0;MZ19.key=key||'';
  MZ19.vx=0;MZ19.vy=0;MZ19.lastAngle=null;MZ19.hadLock=false;MZ19.fallback=false;MZ19.lockTime=0;
  document.body.classList.add('mz19-rotating');stage.classList.add('rotating19');
  const hint=document.createElement('div');
  hint.className='rot-hint19';
  hint.innerHTML='<div class="ring"></div><div class="txt">绕鼠标旋转 '+Math.round(normDeg19(view.rot))+'°<small>锚点保留原画布坐标 · 松开空格/Alt 或 Esc 结束</small></div>';
  stage.appendChild(hint);MZ19.hint=hint;
  const dot=document.createElement('div');dot.className='rot-dot19';dot.style.left=px+'px';dot.style.top=py+'px';stage.appendChild(dot);MZ19.dot=dot;
  const hw=hint.offsetWidth,hh=hint.offsetHeight;
  hint.style.left=Math.max(hw/2+8,Math.min(px,stage.clientWidth-hw/2-8))+'px';
  hint.style.top=Math.max(8,Math.min(py+26>stage.clientHeight-hh-8?py-hh-10:py+26,stage.clientHeight-hh-8))+'px';

  const mv=ev=>{
    if(!MZ19.rotating)return;
    let x,y;
    if(document.pointerLockElement===stage){
      /* 刚锁定指针时浏览器可能回报一次从旧位置到锁定点的跳动，先忽略 */
      if(performance.now()-MZ19.lockTime<130)return;
      MZ19.vx+=ev.movementX||0;MZ19.vy+=ev.movementY||0;x=px+MZ19.vx;y=py+MZ19.vy;
    }else if(MZ19.fallback){
      x=ev.clientX-r.left;y=ev.clientY-r.top;
    }else return;
    const dx=x-px,dy=y-py;
    if(Math.hypot(dx,dy)<20)return;
    const ang=Math.atan2(dy,dx)*180/Math.PI;
    if(MZ19.lastAngle==null){MZ19.lastAngle=ang;return}
    let d=ang-MZ19.lastAngle;
    while(d>180)d-=360;while(d<-180)d+=360;
    MZ19.lastAngle=ang;
    if(d){MZ19.total+=d;applyRotAnchor19(MZ19.startRot+MZ19.total)}
  };
  const up=ev=>{if(ev.button===0)endRotate19()};
  const esc=ev=>{if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();endRotate19()}};
  const keyup=ev=>{
    if(!MZ19.rotating)return;
    if((MZ19.key==='space'&&(ev.key===' '||ev.code==='Space'))||(MZ19.key==='alt'&&(ev.key==='Alt'||ev.code==='AltLeft'||ev.code==='AltRight')))endRotate19();
  };
  const blur=()=>endRotate19();
  const lockChange=()=>{
    if(document.pointerLockElement===stage){
      MZ19.hadLock=true;MZ19.lockTime=performance.now();MZ19.vx=0;MZ19.vy=0;MZ19.lastAngle=null;return;
    }
    if(MZ19.rotating&&MZ19.hadLock)endRotate19();
  };
  const context=ev=>{if(MZ19.rotating)ev.preventDefault()};
  window.addEventListener('mousemove',mv,true);
  window.addEventListener('mouseup',up,true);
  window.addEventListener('keydown',esc,true);
  window.addEventListener('keyup',keyup,true);
  window.addEventListener('blur',blur,true);
  window.addEventListener('contextmenu',context,true);
  document.addEventListener('pointerlockchange',lockChange);
  MZ19.cleanup=()=>{
    window.removeEventListener('mousemove',mv,true);
    window.removeEventListener('mouseup',up,true);
    window.removeEventListener('keydown',esc,true);
    window.removeEventListener('keyup',keyup,true);
    window.removeEventListener('blur',blur,true);
    window.removeEventListener('contextmenu',context,true);
    document.removeEventListener('pointerlockchange',lockChange);
  };
  try{const p=stage.requestPointerLock&&stage.requestPointerLock();if(p&&p.catch)p.catch(()=>{})}catch{}
  clearTimeout(MZ19.lockTimer);
  MZ19.lockTimer=setTimeout(()=>{if(MZ19.rotating&&document.pointerLockElement!==stage)MZ19.fallback=true},180);
  updateRotHint19();
}
/* 统一入口：由 v18 的 window mousedown 在平移/节点拖动之前调用。
   空格和 Alt 都支持；旋转点永远是鼠标按下处，不再从画布中心翻。 */
MZ19.tryStartRotate=function(e){
  if(!cur||MZ19.rotating||e.button!==0||!hit18(e,'#stage'))return false;
  const key=e.altKey?'alt':(spaceDown?'space':'');
  if(!key)return false;
  if(e.target&&e.target.closest&&e.target.closest('button,input,textarea,select,label,a,.hud,.mini,.qmenu,.modebar,.ctx,.selbar,.inkbar,.filterbar,.flagbar,.textbar,.panel,.drawer,.modal,.dialog,.dlg,.flyout17,.inspector,.sidebar,.tbar,.onboard,.mOnboard,.mSet,.set,.rot-hint19,.rot-dot19'))return false;
  /* 便签正文是 contenteditable；只有正在输入时才让位给文字编辑，未进入编辑时允许旋转。 */
  const editable=e.target&&e.target.closest?e.target.closest('[contenteditable="true"]'):null;
  if(editable&&(document.activeElement===editable||editable.contains(document.activeElement)))return false;
  if(settings().panHint18!==false){settings().panHint18=false;save();syncPanHint18()}
  e.preventDefault();e.stopImmediatePropagation();
  startRotate19(e,key);return true;
};
window.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()},true);
/* 中键整块空出：在 stage 捕获阶段截住，避免便签正文等子元素把它当成节点拖动 */
stage.addEventListener('mousedown',e=>{if(e.button===1){e.preventDefault();e.stopPropagation()}},true);
/* 旋转期间滚轮/键盘不参与缩放、删除等操作，只保留 Esc 退出 */
window.addEventListener('wheel',e=>{if(MZ19.rotating){e.preventDefault();e.stopImmediatePropagation()}},{capture:true,passive:false});
window.addEventListener('keydown',e=>{if(MZ19.rotating&&e.key!=='Escape'){e.preventDefault();e.stopImmediatePropagation()}},true);

/* 框选：旋转后的屏幕矩形是凸四边形，用分离轴判断节点矩形是否真的与选框相交 */
function polyRectHit19(x,y,w,h,poly){
  const rx=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}],axes=[{x:1,y:0},{x:0,y:1},null,{x:-(poly[1].y-poly[0].y),y:poly[1].x-poly[0].x},{x:-(poly[2].y-poly[1].y),y:poly[2].x-poly[1].x}];
  for(const ax of axes){
    if(!ax||(!ax.x&&!ax.y))continue;
    const pa=poly.map(p=>p.x*ax.x+p.y*ax.y),ra=rx.map(p=>p.x*ax.x+p.y*ax.y);
    if(Math.max(...pa)<Math.min(...ra)||Math.min(...pa)>Math.max(...ra))return false;
  }
  return true;
}
