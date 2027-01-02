// Redacted values are absent from the text, the structure, the metadata and all files, in both editions.
const {test,expect}=require('@playwright/test');const path=require('node:path');const {editions,openEdition}=require('./editions.cjs');
// All files of all export buttons, as text. The entries of both ZIP files are read again.
const files=page=>page.evaluate(async()=>{
 const blobs=[];const real=URL.createObjectURL;URL.createObjectURL=b=>{blobs.push(b);return real.call(URL,b);};
 try{exportAllAsSingleTxt();exportAsJson();exportAsJsonc();exportAsJsonl();exportPiiComplianceReportJson();exportPiiComplianceReportCsv();
  for(const password of ['','Synthetic-Test-93!']){exportAllAsZip();document.getElementById('zipPasswordInput').value=password;await confirmAndGenerateProtectedZip();}
 }finally{URL.createObjectURL=real;}
 const out=await Promise.all(blobs.slice(0,6).map(b=>b.text()));
 for(const [i,password] of ['','Synthetic-Test-93!'].entries()){const reader=new zip.ZipReader(new zip.BlobReader(blobs[6+i]),{password});
  for(const e of await reader.getEntries())out.push(e.filename+'\n'+await e.getData(new zip.TextWriter()));await reader.close();}
 openJsoncPreviewModal();out.push(document.getElementById('jsoncPreviewArea').value);toggleModal('jsoncPreviewModal',false);return {out,count:blobs.length};});
const redactAll=page=>page.evaluate(async()=>{await runPbgcPiiScan();const found=pbgcPiiFindings.map(f=>({type:f.type,field:f.field,severity:f.severity,match:f.match,parts:f.parts&&f.parts.map(p=>p.match)}));const blocked=piiExportBlocked();
 for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,'redact');await applyRedactionsToQueue();await applyRedactionsToQueue();const before=piiExportBlocked();await runPbgcPiiScan();
 return {found,blocked,before,left:pbgcPiiFindings.map(f=>f.type+' '+f.field+' '+f.match),after:piiExportBlocked(),stored:JSON.stringify((await db.pages.toArray()).map(({file,...r})=>r)),words:JSON.stringify(fileQueue.map(f=>f.lowConfidenceWords))};});
for(const edition of editions){
 const t=(name,f)=>test(`${edition}: ${name}`,async({page})=>{const net=await openEdition(page,edition);await f(page);expect(net.unexpected).toEqual([]);if(edition==='offline')expect(net.external).toEqual([]);});
 t('values in text, rows, names and paths are absent from 8 files, the preview and the storage',async page=>{
  const values=['219-09-9999','219 09 9999','a.b@example.com','212 555 0187','4111 1111 1111 1111','12-3456789','Acct # 12345678','participant : 12345678','DOB 01/02/1950'];
  await page.evaluate(async values=>{
   const all=values.join(' and ');const csv='name,value\n'+values.map((v,i)=>`row${i},${v}`).join('\n');const ocr=values.join('\n');
   const lines=[];let at=0;for(const v of values){lines.push({start:at,end:at+v.length,confidence:60,bbox:{x0:0,y0:at,x1:9,y1:at+9},block:0,paragraph:0,edited:false});at+=v.length+1;}
   const make=(id,x)=>({id,name:id,path:id,sourceFilename:id,type:'text/plain',size:1,status:'completed',lowConfidenceWords:[],...x});
   fileQueue=[make('one',{text:all}),make('two',{text:csv,layout:{kind:'csv'}}),make('three',{text:ocr,layout:{kind:'ocr',lines},lowConfidenceWords:values.map(text=>({text,confidence:1}))}),
    make('four',{text:'safe',name:'n 219-09-9999.txt',path:'p/a.b@example.com/x.txt',sourceFilename:'f 219 09 9999.txt'}),
    // A longer number that is no value for the detectors, with other white space.
    make('five',{text:'participant : 12345678 and participant\n: 12345678123456789'})];
   for(const f of fileQueue)await db.pages.put({...f});},values);
  const r=await redactAll(page);expect(r.blocked).toBe(true);expect(r.before).toBe(true);expect(r.left).toEqual([]);expect(r.after).toBe(false);
  const {out,count}=await files(page);expect(count).toBe(8);expect(out.length).toBe(6+2*6+1);
  for(const text of [...out,r.stored,r.words])for(const v of values)expect(text.includes(v),v+' in '+text.slice(0,300)).toBe(false);
  expect(out[2]).toContain('"cleanedTextOmitted":"pii_check"');
 });
 for(const [name,ocr] of [['divided.pdf',false],['divided-scan.pdf',true]])t(`${name}: parts at a page break and a line end are found and removed, other text stays`,async page=>{
  await page.evaluate(()=>{document.getElementById('toastMessage').textContent='';});await page.locator('#fileInput').setInputFiles(path.resolve('tests/fixtures',name));await expect(page.locator('#toastMessage')).toContainText(/Added 2 items/,{timeout:30000});
  await page.evaluate(()=>startBatchOCR());const before=await page.evaluate(()=>fileQueue.map(f=>[f.text,f.extractionMethod,f.review]));expect(before.map(b=>b[1])).toEqual(ocr?['pdf_ocr','pdf_ocr']:['native_pdf_text','native_pdf_text']);expect(before.map(b=>b[2])).toEqual([null,null]);
  const r=await redactAll(page);
  expect(r.found.filter(f=>f.parts).map(f=>[f.type,f.field,f.severity,f.parts])).toEqual([['EMAIL','line end','high',['jane.roe@exam','ple.com']],['SSN','page break','high',['219-09-99','99']]]);
  expect(r.left).toEqual([]);const after=await page.evaluate(()=>fileQueue.map(f=>f.text));const squeeze=s=>s.replace(/\s+/g,' ');
  expect(after.map(squeeze)).toEqual([squeeze(before[0][0]).replace('jane.roe@exam ple.com','[REDACTED_EMAIL] [REDACTED_EMAIL]').replace('219-09-99','[REDACTED_SSN]'),squeeze(before[1][0]).replace(/\b99 and/,'[REDACTED_SSN] and').replace('212-555-0187','[REDACTED_PHONE]')]);
  const {out}=await files(page);for(const text of out)expect(/219-09|jane\.roe|212-555/.test(text)).toBe(false);
 });
 t('decisions and redactions stay after a reload; decisions of an older version are not used',async page=>{
  await page.evaluate(async()=>{fileQueue=[{id:'a',name:'a.txt',path:'a.txt',sourceFilename:'a.txt',type:'text/plain',size:1,status:'completed',text:'SSN 219-09-9999 and 219-09-9998',lowConfidenceWords:[]}];await db.pages.put({...fileQueue[0]});await runPbgcPiiScan();await updateFindingAction(pbgcPiiFindings[0].id,'retain');
   const saved=await db.meta.get('piiReviewMap');await db.meta.put('piiReviewMap',{...saved,pii_5dce1f:{action:'retain',status:'resolved',resolvedAt:1}});});
  await page.reload();await page.waitForFunction(()=>typeof loadBatchFromDB==='function');await page.evaluate(async()=>{await loadBatchFromDB();});expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
  await page.evaluate(()=>runPbgcPiiScan());expect(await page.evaluate(()=>pbgcPiiFindings.map(f=>f.status))).toEqual(['resolved','pending']);await expect(page.locator('#toastMessage')).toContainText('1 saved decision(s) from an older version are not used');
  await page.evaluate(async()=>{await updateFindingAction(pbgcPiiFindings[1].id,'redact');await applyRedactionsToQueue();await applyRedactionsToQueue();});
  await page.reload();await page.waitForFunction(()=>typeof loadBatchFromDB==='function');expect(await page.evaluate(async()=>{await loadBatchFromDB();await runPbgcPiiScan();return [fileQueue[0].text,pbgcPiiFindings.map(f=>f.status)];})).toEqual(['SSN 219-09-9999 and [REDACTED_SSN]',['pending']]);
 });
}
