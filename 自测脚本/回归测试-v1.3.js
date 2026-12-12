(async () => {
  const out = [];
  const ok = (name, cond, extra) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ('  →  ' + (extra === undefined ? '' : extra)))); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  try {
    const c = { id: uid(), name: '回归画布', accent: '#6C8CFF', tags: [], starred: false, created: Date.now(), updated: Date.now(), nodes: [], links: [], view: null };
    store.canvases.unshift(c); save(); openCanvas(c.id);
    await wait(120);

    /* 文字节点 + 字体 */
    const t = addNode('text', 100, 100);
    ok('文字节点', t.type === 'text');
    t.content = '测试文字'; t.fontSize = 30; t.bold = true; t.fontColor = '#6C8CFF'; t.font = "'SimHei',sans-serif";
    renderAll(); await wait(50);
    const te = document.querySelector(`.node[data-id="${t.id}"]`);
    ok('文字样式生效', te.style.getPropertyValue('--fs') === '30px' && te.style.getPropertyValue('--fw') === '700', te.style.getPropertyValue('--fs'));
    toggleBlack(t);
    ok('加深', t.black === true);
    t.locked = true; renderAll();
    ok('锁定标记', !!document.querySelector(`.node[data-id="${t.id}"] .lock-badge`));
    t.bgClear = true; renderAll();
    ok('背景透明', document.querySelector(`.node[data-id="${t.id}"]`).classList.contains('bgclear'));

    /* 改大小 */
    const n = addNode('note', 400, 100);
    await wait(50);
    const el = document.querySelector(`.node[data-id="${n.id}"]`);
    const h0 = n.w;
    const rs = el.querySelector('.rsz[data-dir="se"]').getBoundingClientRect();
    const cx = rs.left + rs.width / 2, cy = rs.top + rs.height / 2;
    el.querySelector('.rsz[data-dir="se"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: cx, clientY: cy, button: 0 }));
    window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cx + 80, clientY: cy + 40 }));
    window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: cx + 80, clientY: cy + 40 }));
    ok('拖角改大小', n.w > h0, n.w + ' vs ' + h0);

    /* 八方向端口 */
    ok('八个端口', document.querySelectorAll(`.node[data-id="${n.id}"] .port`).length === 8);

    /* 透明度 */
    n.opacity = 40; renderAll();
    ok('透明度', document.querySelector(`.node[data-id="${n.id}"]`).style.opacity === '0.4');

    /* 连线 + 线距 */
    const a = addNode('note', 100, 400), b = addNode('note', 500, 400), d2 = addNode('note', 500, 700);
    await wait(60); fit(); await wait(60);
    addLink(a.id, b.id, 'r', 'l'); addLink(a.id, d2.id, 'r', 'l');
    settings().wireGap = 12;
    const off = gapOffsets();
    const keys = Object.keys(off).filter(k => k.includes(a.id + '|r'));
    ok('同端口多条线错开', keys.length === 2 && Math.abs(off[keys[0]] - off[keys[1]]) === 12, JSON.stringify(off));

    /* 容器 */
    const box = addNode('box', 700, 300);
    await wait(50);
    a.x = box.x + 40; a.y = box.y + 60; assignBox(a);
    ok('收纳进容器', a.parent === box.id, a.parent);
    toggleBox(box);
    ok('容器折叠', box.collapsed === true);

    /* 导入询问 */
    settings().importMode = 'text';
    importFiles([new File(['第一段\n\n第二段'], 'r1.txt', { type: 'text/plain' })]);
    await wait(300);
    ok('文本导入生成节点', cur.nodes.some(x => x.type === 'note'), cur.nodes.map(x => x.type).join(','));
    settings().importMode = 'ask';

    /* 搜索 */
    openSearch(); $('#sQ').value = '测试文字'; runSearch();
    ok('搜索能搜到内容', document.querySelectorAll('#sRes .sres-i').length >= 1, document.querySelectorAll('#sRes .sres-i').length);
    $('#mSearch').classList.remove('on');

    /* 设置里的线距动画元素 */
    openSet(); await wait(100);
    ok('设置里有线距滑块与演示', !!document.querySelector('#setGap') && !!document.querySelector('#gapSvg'));
    $('#mSet').classList.remove('on');

    /* 撤销重做 */
    const cnt = cur.nodes.length;
    addNode('note', 900, 900); undo();
    ok('撤销', cur.nodes.length === cnt, cur.nodes.length);

    ok('无 JS 报错', (window.__errs || []).length === 0, (window.__errs || []).join(' | '));
  } catch (e) {
    out.push('FAIL 异常：' + (e && e.stack || e));
  }
  return '\n===REGRESS===\n' + out.join('\n') + '\n===END===\n';
})();
