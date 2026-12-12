(async()=>{
 const out=[],wait=ms=>new Promise(r=>setTimeout(r,ms)),ok=(name,value,detail)=>out.push((value?'PASS ':'FAIL ')+name+(value?'':' → '+String(detail)));
 const errors=[];window.addEventListener('error',e=>errors.push(e.message));window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 try{
  settings().autoBackup=false;ensureCanvas('附件验证');const canvas=cur;
  function textPdf(){const objects=[
   '<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
   '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>',
   '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
   'BT /F1 24 Tf 50 690 Td (MANZHI PDF FIRST PAGE) Tj ET',
   'BT /F1 24 Tf 50 690 Td (REFERENCE ORBIT 2026 PAGE TWO) Tj ET'];
   let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((body,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+(i>=5?'<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream':body)+'\nendobj\n'});const xref=pdf.length;pdf+='xref\n0 8\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';return new TextEncoder().encode(pdf);
  }
  const digitalFile=saveAssetBytes('文字测试.pdf',textPdf(),'application/pdf');
  const digital=mk('file',100,100,{title:'PDF 阅读与摘录',file:digitalFile});cur.nodes.push(digital);pushHist();touch();renderAll();
  const pdf=await loadPdf15(digital.file);ok('本地 PDF 组件打开双页文件',pdf.numPages===2);
  const index=await indexNode15(digital.id);ok('PDF 两页原文完整索引',index.complete&&index.pages.length===2&&index.pages[1].text.includes('REFERENCE ORBIT'));
  const results=searchAll('REFERENCE ORBIT',{assetText:true});ok('PDF 全文搜索保留页码',results.some(r=>r.n?.id===digital.id&&r.page===2));
  await openPdfReader15(digital.id,{page:2,query:'REFERENCE ORBIT'});ok('PDF 阅读器跳到指定页',pdfState15.page===2&&$('#pdfCanvas15').width>0&&$('#pdfTextLayer15').textContent.includes('REFERENCE ORBIT'));
  ok('PDF 搜索词在页面标亮',!!$('#pdfTextLayer15 .pdf-search-hit15'));
  const span=$('#pdfTextLayer15 span'),selection=getSelection(),range=document.createRange();range.selectNodeContents(span);selection.removeAllRanges();selection.addRange(range);document.dispatchEvent(new Event('selectionchange'));
  ok('可选中 PDF 文字并记录选区',pdfSelection15?.text.includes('REFERENCE ORBIT')&&pdfSelection15.rects.every(r=>r.w>0&&r.x>=0&&r.x<=1));
  const excerpt=createPdfExcerpt15();ok('摘录节点保存原页码与选区',excerpt?.source?.page===2&&excerpt.content.includes('REFERENCE ORBIT')&&excerpt.source.rects.length>0);
  ok('原 PDF 保留摘录标注',digital.pdfAnnotations.length===1&&!!$('[data-pdf-annotation="'+excerpt.source.annotationId+'"]'));
  closePdf15();await openPdfSource15(excerpt);ok('从摘录回跳原 PDF 选区',pdfState15.page===2&&!!$('.pdf-highlight15.source-focus15'));
  openLongEditor15(excerpt.id);document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));ok('PDF 覆盖长文时 Esc 优先关闭阅读器',!pdfReader15.classList.contains('on')&&longEditor15.classList.contains('on'));closeLongEditor15();closePdf15();
  const image=document.createElement('canvas');image.width=1250;image.height=420;const ctx=image.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,image.width,image.height);ctx.fillStyle='black';ctx.font='bold 56px Arial';ctx.fillText('MANZHI OCR 12345',70,120);ctx.font='48px Microsoft YaHei';ctx.fillText('漫纸笔记 项目任务 2026',70,230);ctx.font='36px Arial';ctx.fillText('Offline search works',70,330);
  const imageFile=saveAssetBytes('中英文识字.png',new Uint8Array(await(await new Promise(r=>image.toBlob(r,'image/png'))).arrayBuffer()),'image/png');
  const imageNode=mk('image',500,100,{title:'中英文 OCR',asset:imageFile});cur.nodes.push(imageNode);pushHist();touch();renderAll();
  const ocr=await indexNode15(imageNode.id);ok('离线 OCR 识别英文字母与数字',ocr.complete&&ocr.text.includes('MANZHI')&&ocr.text.includes('12345'),ocr.text);
  ok('离线 OCR 识别中文内容',ocr.text.includes('项目')&&ocr.text.includes('任务'),ocr.text);
  ok('图片正文可全文搜索',searchAll('12345',{assetText:true}).some(r=>r.n?.id===imageNode.id));
  const cached=await indexNode15(imageNode.id);ok('OCR 已完成内容复用缓存',cached.updated===ocr.updated);
  const jpeg=await new Promise(r=>image.toBlob(r,'image/jpeg',.96)),scannedFile=saveAssetBytes('扫描页测试.pdf',buildPdf(new Uint8Array(await jpeg.arrayBuffer()),image.width,image.height),'application/pdf');
  const scanned=mk('file',850,100,{title:'扫描 PDF',file:scannedFile});cur.nodes.push(scanned);pushHist();touch();renderAll();
  const scanIndex=await indexNode15(scanned.id);ok('扫描 PDF 自动使用 OCR',scanIndex.complete&&scanIndex.pages[0].ocr&&scanIndex.pages[0].text.includes('12345'),scanIndex.pages[0].text);
  ok('扫描 PDF 可按正文搜索',searchAll('12345',{assetText:true}).some(r=>r.n?.id===scanned.id&&r.page===1));
  canvas.nodes=canvas.nodes.filter(n=>n.id!==digital.id);await openPdfSource15(excerpt);ok('原节点删除后摘录仍能打开附件选区',pdfState15.page===2&&!!$('.pdf-highlight15.source-focus15'));
  canvas.nodes.push(digital);store.v15MediaTest={canvas:canvas.id,pdf:digital.id,image:imageNode.id,scan:scanned.id,excerpt:excerpt.id};persistNow();
  const loaded=MZ.load().data.canvases.find(c=>c.id===canvas.id);ok('识别文字与摘录写入磁盘',loaded.nodes.find(n=>n.id===imageNode.id).ocr.text.includes('12345')&&loaded.nodes.find(n=>n.id===excerpt.id).source.page===2);
  ok('附件工作流没有 JavaScript 错误',errors.length===0,errors.join(' | '));await wait(50);
 }catch(error){out.push('FAIL 未捕获异常 '+(error.stack||error))}
 return '\n===MEDIA_V15===\n'+out.join('\n')+'\n===END===\n';
})()
