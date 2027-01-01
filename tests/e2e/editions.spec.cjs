const {test,expect}=require('@playwright/test');const path=require('node:path');const {editions,openEdition}=require('./editions.cjs');
const inputs=['image.png','image.jpg','two-page.pdf','scanned.pdf','sample.docx','sample.xlsx','table.csv','notes.md','clean.txt'];
test('both editions give equal extraction and OCR results from equal library bytes',async({browser})=>{
 const results={};
 for(const edition of editions){
  const context=await browser.newContext();const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const net=await openEdition(page,edition);
  const versions=await page.evaluate(()=>({pdf:pdfjsLib.version,xlsx:XLSX.version,tesseract:typeof Tesseract.createWorker,mammoth:typeof mammoth.extractRawText,zip:typeof zip.ZipWriter,lucide:Object.keys(lucide.icons||lucide).length,tailwind:getComputedStyle(document.querySelector('.hidden')).display}));
  await page.locator('#fileInput').setInputFiles(inputs.map(n=>path.resolve('tests/fixtures',n)));
  await expect.poll(()=>page.evaluate(()=>fileQueue.length),{timeout:30000}).toBe(inputs.length+1);
  const documents={};
  for(const lang of ['eng','spa']){
   await page.locator('#ocrLang').selectOption(lang);
   documents[lang]=await page.evaluate(async()=>{for(const f of fileQueue)if(f.isOcrNeeded)f.status='pending';await startBatchOCR();return fileQueue.map(({name,path,type,status,text,extractionMethod,lowConfidenceWords})=>({name,path,type,status,text,extractionMethod,lowConfidenceWords}));});
  }
  results[edition]={versions,documents};
  expect(errors).toEqual([]);expect(net.unexpected).toEqual([]);
  if(edition==='offline')expect(net.external).toEqual([]);
  else for(const lang of ['eng','spa'])expect(net.external.filter(u=>u.endsWith(`/4.0.0/${lang}.traineddata.gz`))).toHaveLength(1);
  await context.close();
 }
 expect(results.offline.documents.eng.every(d=>d.status==='completed'&&d.text)).toBe(true);
 expect(results.offline.documents.eng[0].text).toContain('SYNTHETIC IMAGE 24680');
 expect(results.cdn).toEqual(results.offline);
});
