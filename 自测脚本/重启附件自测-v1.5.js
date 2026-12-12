(async()=>{
 const out=[],ok=(name,value)=>out.push((value?'PASS ':'FAIL ')+name);
 try{
  const ids=store.v15MediaTest;ok('重启读取附件测试画布',!!ids);const image=locate15(ids.image).n,pdf=locate15(ids.pdf).n,scan=locate15(ids.scan).n,excerpt=locate15(ids.excerpt).n;
  ok('图片 OCR 重启后可搜索',image.ocr.complete&&searchAll('12345',{assetText:true}).some(r=>r.n?.id===image.id));
  ok('PDF 原文索引重启后保留',pdf.pdfText.complete&&pdf.pdfText.pages.length===2);ok('扫描 PDF 重启后可搜索',scan.pdfText.complete&&searchAll('12345',{assetText:true}).some(r=>r.n?.id===scan.id));
  ok('PDF 标注重启后保留',pdf.pdfAnnotations.some(a=>a.id===excerpt.source.annotationId));await openPdfSource15(excerpt);ok('重启后摘录回跳选区',pdfState15.page===2&&!!$('.pdf-highlight15.source-focus15'));
  ok('附件路径重启后仍可读取',assetBytes(pdf.file).length>0&&assetBytes(image.asset).length>0);closePdf15();openIndexManager15();ok('索引管理器显示已完成状态',$('#indexList15').textContent.includes('已索引'));
 }catch(e){out.push('FAIL '+e.stack)}return out.join('\n');
})()
