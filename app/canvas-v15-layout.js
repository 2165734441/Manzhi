'use strict';
function buildForest15(nodes,links,preferred){
 const map=new Map(nodes.map(n=>[n.id,n])),adj=new Map(nodes.map(n=>[n.id,[]])),incoming=new Map(nodes.map(n=>[n.id,0]));
 for(const link of links)if(map.has(link.from)&&map.has(link.to)&&link.from!==link.to){adj.get(link.from).push(link.to);incoming.set(link.to,incoming.get(link.to)+1)}
 const visited=new Set(),roots=[];
 function visit(id){if(visited.has(id))return null;visited.add(id);return{n:map.get(id),children:adj.get(id).map(visit).filter(Boolean)}}
 const order=[preferred,...nodes.filter(n=>!incoming.get(n.id)).map(n=>n.id),...nodes.map(n=>n.id)].filter(id=>map.has(id));
 for(const id of order){const root=visit(id);if(root)roots.push(root)}return roots;
}
function layoutPlan15(nodes,links,kind='lr',preferred){
 const roots=buildForest15(nodes,links,preferred),positions={},gap=42,levelWidths=[];let forestY=60;
 function size(tree,depth=0){tree.h=tree.n.h||nodeH(tree.n)||140;tree.w=tree.n.w||280;levelWidths[depth]=Math.max(levelWidths[depth]||0,tree.w);tree.children.forEach(child=>size(child,depth+1));tree.span=Math.max(tree.h,tree.children.reduce((sum,child)=>sum+child.span,0)+Math.max(0,tree.children.length-1)*gap);return tree.span}
 roots.forEach(r=>size(r));const xs=[60];for(let i=0;i<levelWidths.length;i++)xs[i+1]=xs[i]+levelWidths[i]+110;
 function put(tree,depth,y,side=1,originX=0){const x=side===1?xs[depth]+originX:originX-xs[depth]-tree.w;positions[tree.n.id]={x:Math.round(x),y:Math.round(y+(tree.span-tree.h)/2)};let top=y;tree.children.forEach(child=>{put(child,depth+1,top,side,originX);top+=child.span+gap})}
 for(const root of roots){
  if(kind==='mindmap'&&root.children.length){
   const sides=[[],[]],heights=[0,0];for(const child of root.children){const side=heights[0]<=heights[1]?0:1;sides[side].push(child);heights[side]+=child.span+gap}
   const span=Math.max(root.h,...heights.map(h=>Math.max(0,h-gap))),center=forestY+span/2,origin=620;
   positions[root.n.id]={x:origin,y:Math.round(center-root.h/2)};
   for(let side=0;side<2;side++){let top=center-Math.max(0,heights[side]-gap)/2;for(const child of sides[side]){put(child,1,top,side===0?1:-1,side===0?origin:origin+root.w);top+=child.span+gap}}
   forestY+=span+90;
  }else{put(root,0,forestY);forestY+=root.span+90}
 }
 if(kind==='tb'){
  // Re-run with exchanged dimensions so wide titles cannot collide in vertical trees.
  const transposed=nodes.map(n=>({...n,w:n.h||nodeH(n)||140,h:n.w||280}));
  const plan=layoutPlan15(transposed,links,'lr',preferred);for(const [id,p] of Object.entries(plan))positions[id]={x:p.y,y:p.x};
 }
 return positions;
}
function layoutNodes15(scope){const candidates=scope==='selection'?selNodes():cur.nodes;return candidates.filter(n=>!['group','box','flag'].includes(n.type)&&!n.locked&&!n.parent)}
function applyLayout15(plan,kind,rootId){
 if(!cur)return;flushInlineHistory();
 for(const n of cur.nodes)if(plan[n.id])Object.assign(n,plan[n.id]);
 for(const link of cur.links){if(!plan[link.from]||!plan[link.to])continue;const from=getNode(link.from),to=getNode(link.to);if(kind==='tb'){link.fs='b';link.ts='t'}else{const right=to.x>from.x;link.fs=right?'r':'l';link.ts=right?'l':'r'}}
 cur.mindmap={enabled:true,layout:kind,rootId};pushHist();touch();renderAll();fit();
}
function openLayout15(){
 if(!cur)return toast('先打开一张画布');const scope=selSet.size>1?'selection':'all';
 const el=dialog15('mLayout15','思维导图与自动排版','<div class="layout-options15"><label>排列方式<select class="input" id="layoutKind15"><option value="lr">从左向右</option><option value="mindmap">左右思维导图</option><option value="tb">从上向下</option></select></label><label>范围<select class="input" id="layoutScope15"><option value="all">当前画布</option><option value="selection">仅选中的节点</option></select></label></div><p class="m-sub">保留文字与连线，锁定节点、容器内节点及旗帜不移动。预览不会修改画布，应用后可 Ctrl+Z 撤销。</p><div id="layoutPreview15" class="layout-preview15"></div><p class="m-sub">导图模式中，选中节点按 Tab 添加子分支，Enter 添加同级；节点上的 − / + 可收起或展开分支。</p>','<button class="btn ghost" data-dismiss15>取消</button><button class="btn primary" id="applyLayout15">应用排版</button>');
 $('#layoutScope15').value=scope;let plan={},layout='lr',rootId=sel;
 function preview(){layout=$('#layoutKind15').value;const nodes=layoutNodes15($('#layoutScope15').value);if(nodes.length<2){$('#layoutPreview15').innerHTML='<p class="empty15">至少需要两个可移动的节点</p>';$('#applyLayout15').disabled=true;return}
  $('#applyLayout15').disabled=false;rootId=nodes.some(n=>n.id===sel)?sel:nodes.find(n=>!cur.links.some(l=>l.to===n.id&&nodes.some(x=>x.id===l.from)))?.id||nodes[0].id;plan=layoutPlan15(nodes,cur.links,layout,rootId);
  const bounds=nodes.map(n=>({...plan[n.id],w:n.w,h:n.h||nodeH(n)||140}));const x=Math.min(...bounds.map(n=>n.x))-30,y=Math.min(...bounds.map(n=>n.y))-30,w=Math.max(...bounds.map(n=>n.x+n.w))-x+30,h=Math.max(...bounds.map(n=>n.y+n.h))-y+30;
  $('#layoutPreview15').innerHTML='<svg viewBox="'+[x,y,w,h].join(' ')+'" aria-label="排版预览">'+cur.links.filter(l=>plan[l.from]&&plan[l.to]).map(l=>{const a=nodes.find(n=>n.id===l.from),b=nodes.find(n=>n.id===l.to),p=plan[a.id],q=plan[b.id];return '<path d="M'+(p.x+a.w/2)+' '+(p.y+(a.h||nodeH(a)||140)/2)+'L'+(q.x+b.w/2)+' '+(q.y+(b.h||nodeH(b)||140)/2)+'"/>'}).join('')+nodes.map(n=>'<g><rect x="'+plan[n.id].x+'" y="'+plan[n.id].y+'" width="'+n.w+'" height="'+(n.h||nodeH(n)||140)+'" rx="12"/><text x="'+(plan[n.id].x+14)+'" y="'+(plan[n.id].y+29)+'">'+esc((n.title||'笔记').slice(0,18))+'</text></g>').join('')+'</svg>';
 }
 $('#layoutKind15').onchange=preview;$('#layoutScope15').onchange=preview;preview();$('#applyLayout15').onclick=()=>{applyLayout15(plan,layout,rootId);el.remove();toast('已排版，可撤销；Tab 添加子分支')};
}
function descendants15(id){if(!cur)return new Set();const result=new Set(),visited=new Set([id]),queue=[id];while(queue.length){const parent=queue.shift();for(const link of cur.links)if(link.from===parent&&!visited.has(link.to)){visited.add(link.to);result.add(link.to);queue.push(link.to)}}return result}
function hiddenBranches15(){const hidden=new Set();if(!cur)return hidden;for(const n of cur.nodes)if(n.branchCollapsed)for(const child of descendants15(n.id))hidden.add(child);return hidden}
const nodeHidden14=nodeHidden;nodeHidden=function(n){return nodeHidden14(n)||(MZ15.hiddenCanvas===cur?MZ15.hiddenBranches||new Set():hiddenBranches15()).has(n.id)};
function decorateMindmap15(){
 if(!cur?.mindmap?.enabled)return;
 for(const n of cur.nodes){const count=descendants15(n.id).size;if(!count)continue;const el=$('.node[data-id="'+n.id+'"]',nodesEl);if(!el)continue;const button=document.createElement('button');button.className='branch-toggle15';button.dataset.branchToggle=n.id;button.textContent=n.branchCollapsed?'+'+count:'−';button.title=n.branchCollapsed?'展开 '+count+' 个后续节点':'折叠后续分支';el.appendChild(button)}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-branch-toggle]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();const n=getNode(b.dataset.branchToggle);if(n){n.branchCollapsed=!n.branchCollapsed;pushHist();touch();renderAll()}},true);
const focusNode14b=focusNode;focusNode=function(id){
 if(cur){let changed=false;for(const n of cur.nodes)if(n.branchCollapsed&&descendants15(n.id).has(id)){n.branchCollapsed=false;changed=true}if(changed)renderAll()}
 focusNode14b(id);
};
function addBranch15(sibling=false){
 if(!cur?.mindmap?.enabled||!sel)return null;flushInlineHistory();const selected=getNode(sel);if(!selected)return;
 const parent=sibling?getNode(cur.links.find(l=>l.to===selected.id)?.from)||selected:selected;
 const n=mk('note',parent.x+350,parent.y,{title:'新分支',content:'',z:maxZ()+1});cur.nodes.push(n);cur.links.push({id:uid(),from:parent.id,to:n.id,fs:'r',ts:'l'});parent.branchCollapsed=false;
 const kind=cur.mindmap.layout||'lr',nodes=layoutNodes15('all'),plan=layoutPlan15(nodes,cur.links,kind,cur.mindmap.rootId);for(const item of nodes)Object.assign(item,plan[item.id]);for(const link of cur.links){if(!plan[link.from]||!plan[link.to])continue;if(kind==='tb'){link.fs='b';link.ts='t'}else{const right=plan[link.to].x>plan[link.from].x;link.fs=right?'r':'l';link.ts=right?'l':'r'}}setSel(n.id);pushHist();touch();renderAll();focusNode(n.id);setTimeout(()=>beginEdit(n),10);return n;
}
document.addEventListener('keydown',e=>{
 const active=document.activeElement;if(active?.isContentEditable||active?.matches('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||$('.mask.on')||longEditor15.classList.contains('on'))return;
 if(cur?.mindmap?.enabled&&sel&&(e.key==='Tab'||e.key==='Enter')){e.preventDefault();e.stopImmediatePropagation();addBranch15(e.key==='Enter')}
},true);
