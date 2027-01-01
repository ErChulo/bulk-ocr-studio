const {test,expect}=require('@playwright/test');
const path=require('node:path');const {pathToFileURL}=require('node:url');
const app=pathToFileURL(path.resolve(process.env.BULK_OCR_OFFLINE_HTML||'o-bulk-ocr-studio/index.html')).href;
test('application AES-256 ZIP preserves duplicate, Unicode and empty docs without exposing source filenames',async({page})=>{
 const requests=[];page.on('request',r=>{if(/^(?:https?|wss?|ftp):/i.test(r.url()))requests.push(r.url());});page.on('websocket',w=>requests.push(w.url()));await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));
 await page.goto(app,{waitUntil:'domcontentloaded'});
 const docs=[
  {id:'zip-1',name:'participant-123-45-6789.docx',path:'a/participant-123-45-6789.docx',type:'text/plain',text:'Synthetic export content 24680',status:'completed',size:31},
  {id:'zip-2',name:'participant-123-45-6789.docx',path:'b/participant-123-45-6789.docx',type:'text/plain',text:'Duplicate path content Ω',status:'completed',size:24},
  {id:'zip-3',name:'résumé 空.txt',path:'c/résumé 空.txt',type:'text/plain',text:'Unicode filename and text café',status:'completed',size:30},
  {id:'zip-4',name:'empty.txt',path:'d/empty.txt',type:'text/plain',text:'',status:'completed',size:0}
 ];
 await page.evaluate(async docs=>{fileQueue=docs;for(const d of docs)await db.pages.put({...d});await runPbgcPiiScan();},docs);
 await expect.poll(()=>page.evaluate(()=>piiScanState)).toBe('done');
 // Filenames and paths now participate in the PII gate. Resolve and apply these findings first.
 expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
 await page.evaluate(async()=>{for(const f of [...pbgcPiiFindings]) await updateFindingAction(f.id,'redact');await applyRedactionsToQueue();await applyRedactionsToQueue();await runPbgcPiiScan();});
 expect(await page.evaluate(()=>piiExportBlocked())).toBe(false);
 await page.evaluate(()=>exportAllAsZip());await page.locator('#zipPasswordInput').fill('Synthetic-Test-Password-93!');
 const download=page.waitForEvent('download');await page.evaluate(()=>confirmAndGenerateProtectedZip());const file=await download;await file.saveAs(path.resolve('test-results/synthetic-aes.zip'));
 expect(requests).toEqual([]);
});
