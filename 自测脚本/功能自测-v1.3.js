window.__errs=[];window.addEventListener('error',e=>window.__errs.push('ERR: '+e.message+' @'+e.lineno));window.addEventListener('unhandledrejection',e=>window.__errs.push('REJ: '+(e.reason&&e.reason.message||e.reason)));
(async () => {
  const out = [];
  const ok = (name, cond, extra) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ('  →  ' + (extra === undefined ? '' : extra)))); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    /* ---------- 准备：新建画布 ---------- */
    const c = { id: uid(), name: '测试画布', accent: '#6C8CFF', tags: [], starred: false, created: Date.now(), updated: Date.now(), nodes: [], links: [], view: null };
    store.canvases.unshift(c); save(); openCanvas(c.id);
    await wait(120);
    ok('画布已打开', !!cur && cur.id === c.id);

    /* ---------- 1. 框选多选 ---------- */
    const a = addNode('note', 200, 200), b = addNode('note', 500, 200), d = addNode('note', 800, 200);
    await wait(60); fit(); await wait(60);
    const r = stage.getBoundingClientRect();
    const toScreen = (wx, wy) => ({ x: r.left + wx * view.s + view.x, y: r.top + wy * view.s + view.y });
    const p1 = toScreen(150, 150), p2 = toScreen(900, 500);
    stage.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: p1.x, clientY: p1.y, button: 0, shiftKey: true }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: p2.x, clientY: p2.y, shiftKey: true }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: p2.x, clientY: p2.y, shiftKey: true }));
    ok('Shift 框选选中 3 个节点', selSet.size === 3, selSet.size);
    ok('多选工具条出现', document.querySelector('#selbar').classList.contains('on'));

    /* 批量移动 */
    const ax0 = a.x;
    const hdr = document.querySelector(`.node[data-id="${a.id}"] .node-h`).getBoundingClientRect();
    document.querySelector(`.node[data-id="${a.id}"] .node-h`).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: hdr.left + 20, clientY: hdr.top + 10, button: 0 }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: hdr.left + 20 + 60 * view.s, clientY: hdr.top + 10 + 30 * view.s }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: hdr.left + 20 + 60 * view.s, clientY: hdr.top + 10 + 30 * view.s }));
    ok('批量移动：三个节点一起动了', a.x !== ax0 && b.x !== 500 && d.x !== 800, [a.x, b.x, d.x].join(','));

    /* ---------- 2. 对齐 / 等距 ---------- */
    setSelMany([a.id, b.id, d.id]); syncSelUI();
    alignSel('left');
    ok('左对齐后 x 相同', a.x === b.x && b.x === d.x, [a.x, b.x, d.x].join(','));
    distributeSel('h');
    const gaps = [b.x - a.x - a.w, d.x - b.x - b.w];
    ok('水平等距后间距相等', Math.abs(gaps[0] - gaps[1]) <= 1, gaps.join(' / '));

    /* ---------- 3. 层级 ---------- */
    const z0 = zOf(a);
    setSelMany([a.id]); syncSelUI();
    zOrder('front');
    ok('置顶后 z 变大', zOf(a) > z0, zOf(a) + ' vs ' + z0);
    zOrder('back');
    ok('置底后 z 变小', zOf(a) < z0 + 1, zOf(a));

    /* ---------- 4. 复制粘贴 ---------- */
    setSelMany([a.id, b.id]); syncSelUI();
    const n0 = cur.nodes.length;
    copySel(false);
    pasteClip();
    ok('粘贴后节点数 +2', cur.nodes.length === n0 + 2, cur.nodes.length);
    ok('粘贴后新节点被选中', selSet.size === 2, selSet.size);
    const pasted = selNodes();
    ok('粘贴的节点 id 不同', pasted[0].id !== a.id && pasted[1].id !== b.id);
    dupSel();
    ok('原地复制再 +2', cur.nodes.length === n0 + 4, cur.nodes.length);
    setSelMany([pasted[0].id]); syncSelUI();
    const n1 = cur.nodes.length;
    copySel(true);
    ok('剪切后节点减少', cur.nodes.length === n1 - 1, cur.nodes.length);
    pasteClip();
    ok('剪切后粘贴回来', cur.nodes.length === n1, cur.nodes.length);

    /* ---------- 5. 全选 / 批量删除 ---------- */
    selectAll();
    ok('全选选中全部', selSet.size === cur.nodes.length, selSet.size + '/' + cur.nodes.length);
    const all = cur.nodes.length;
    delSel();
    ok('批量删除清空', cur.nodes.length === 0 && selSet.size === 0, cur.nodes.length);
    undo();
    ok('撤销恢复', cur.nodes.length === all, cur.nodes.length);

    /* ---------- 6. 连线样式 ---------- */
    const n1n = addNode('note', 200, 200), n2n = addNode('note', 600, 200);
    await wait(50); fit(); await wait(50);
    addLink(n1n.id, n2n.id, 'r', 'l');
    const lk = cur.links[cur.links.length - 1];
    ok('连线创建成功', !!lk);
    lk.arrow = 'both'; lk.dash = 'dash'; lk.color = '#FB7185'; lk.width = 4;
    renderAll(); await wait(60);
    const wp = document.querySelector(`#wires path.wire[data-id="${lk.id}"]`);
    ok('连线样式生效（虚线 + 颜色 + 粗细）', wp && wp.getAttribute('stroke-dasharray') === '7 5' && wp.getAttribute('stroke') === '#FB7185', wp ? wp.getAttribute('stroke-dasharray') : 'no wire');
    ok('双向箭头画出来了', document.querySelectorAll('#wires path.wire-arrow').length === 2, document.querySelectorAll('#wires path.wire-arrow').length);

    /* ---------- 7. 连线文字 ---------- */
    lk.label = '因为';
    renderAll(); await wait(60);
    const lb = document.querySelector(`.wire-lbl[data-lid="${lk.id}"]`);
    ok('连线文字显示出来', lb && lb.textContent === '因为', lb ? lb.textContent : 'none');

    /* ---------- 8. 点连线选中 + 面板 ---------- */
    const wp2 = document.querySelector(`#wires path.wire[data-id="${lk.id}"]`);
    wp2.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 10, clientY: 10, button: 0 }));
    await wait(60);
    ok('点连线后选中它', selLink === lk.id, selLink);
    ok('属性面板显示连线设置', !!document.querySelector('#lArrow') && !!document.querySelector('#lDash'));
    selLink = null; renderAll();

    /* ---------- 9. 表格节点 ---------- */
    const tb = addNode('table', 200, 500);
    await wait(60);
    ok('表格节点创建', tb.type === 'table' && Array.isArray(tb.rows) && tb.rows.length === 3, JSON.stringify(tb.rows));
    tb.rows = [['项目', '数量'], ['苹果', '2'], ['香蕉', '3']];
    tb.sum = 'sum'; renderAll(); await wait(60);
    const sumCell = document.querySelectorAll(`.node[data-id="${tb.id}"] tr.sum td .cv`)[1];
    ok('表格求和正确', sumCell && sumCell.textContent === '5', sumCell ? sumCell.textContent : 'none');
    const cell = document.querySelector(`.node[data-id="${tb.id}"] [data-tr="1"][data-tc="1"]`);
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await wait(60);
    const inp = document.querySelector(`.node[data-id="${tb.id}"] input`);
    ok('点单元格进入编辑', !!inp, 'no input');
    if (inp) { inp.value = '10'; inp.dispatchEvent(new Event('blur')); }
    await wait(60);
    ok('单元格改成功', tb.rows[1][1] === '10', tb.rows[1][1]);
    const sumCell2 = document.querySelectorAll(`.node[data-id="${tb.id}"] tr.sum td .cv`)[1];
    ok('改完求和跟着变', sumCell2 && sumCell2.textContent === '13', sumCell2 ? sumCell2.textContent : 'none');

    /* ---------- 10. 手绘标注 ---------- */
    setMode('ink');
    ok('进入手绘模式', mode === 'ink' && stage.classList.contains('inking'));
    const s1 = toScreen(300, 300), s2 = toScreen(500, 420);
    stage.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: s1.x, clientY: s1.y, button: 0 }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: s2.x, clientY: s2.y }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: s2.x, clientY: s2.y }));
    await wait(60);
    ok('手绘笔画保存', Array.isArray(cur.ink) && cur.ink.length === 1, cur.ink ? cur.ink.length : 'none');
    ok('标注画出来了', document.querySelectorAll('#ink path').length >= 1);
    setMode('select');
    ok('退出手绘模式', mode === 'select' && !stage.classList.contains('inking'));

    /* ---------- 11. 筛选高亮 ---------- */
    n1n.color = '#FB7185'; renderAll();
    filterOn = { color: '#FB7185' }; renderAll(); await wait(50);
    ok('筛选后命中节点高亮', document.querySelector(`.node[data-id="${n1n.id}"]`).classList.contains('hit'));
    ok('筛选后其余节点变淡', document.querySelector(`.node[data-id="${n2n.id}"]`).classList.contains('dim'));
    filterOn = null; renderAll();
    ok('关闭筛选后恢复', !document.querySelector(`.node[data-id="${n2n.id}"]`).classList.contains('dim'));

    /* ---------- 12. 版本历史 ---------- */
    const v0 = (cur.versions || []).length;
    saveVersion('测试版本');
    ok('手动保存版本', (cur.versions || []).length === v0 + 1);
    const nBefore = cur.nodes.length;
    addNode('note', 100, 900);
    await wait(50);
    const vid = cur.versions[0].id;
    const restored = cur.versions.find(x => x.id === vid);
    cur.nodes = JSON.parse(JSON.stringify(restored.nodes)); renderAll();
    ok('回到指定版本', cur.nodes.length === nBefore, cur.nodes.length);

    /* ---------- 13. 导出图片 ---------- */
    const img = await renderCanvasToImage({ scale: 1, clear: false, ink: true });
    ok('导出渲染出画布图片', !!img && img.cv.width > 100 && img.cv.height > 100, img ? img.cv.width + 'x' + img.cv.height : 'null');
    if (img) {
      const dataUrl = img.cv.toDataURL('image/png');
      ok('导出的图片有内容（非纯色）', dataUrl.length > 5000, dataUrl.length);
    }

    /* ---------- 14. 演示模式 ---------- */
    openPresent();
    await wait(120);
    ok('演示模式打开', document.querySelector('#present').classList.contains('on'));
    ok('演示里有节点', document.querySelectorAll('#pWorld .node').length === 1, document.querySelectorAll('#pWorld .node').length);
    const idx0 = $('#pIdx').textContent;
    stepPresent(1);
    await wait(60);
    ok('翻到下一个', $('#pIdx').textContent !== idx0, idx0 + ' → ' + $('#pIdx').textContent);
    closePresent();
    ok('演示模式关闭', !document.querySelector('#present').classList.contains('on'));

    /* ---------- 15. 节点标签 ---------- */
    const tn = getNode(n1n.id);
    ok('回退版本后节点仍在', !!tn, 'node lost');
    if (tn) {
      setSel(tn.id); syncSelUI();
      tn.tags = ['重要'];
      renderAll(); await wait(50);
      ok('节点标签显示在标题栏', document.querySelector(`.node[data-id="${tn.id}"] .box-badge`) !== null);
      filterOn = { tag: '重要' }; renderAll(); await wait(50);
      ok('按标签筛选命中', document.querySelector(`.node[data-id="${tn.id}"]`).classList.contains('hit'));
    }
    filterOn = null; renderAll();

    ok('无 JS 报错', (window.__errs || []).length === 0, (window.__errs || []).join(' | '));
  } catch (e) {
    out.push('FAIL 异常：' + (e && e.stack || e));
  }
  return '\n===SELFTEST===\n' + out.join('\n') + '\n===END===\n';
})();
