const {test,expect}=require('@playwright/test');const path=require('node:path');const fs=require('node:fs');const {pathToFileURL}=require('node:url');const {parse,printParseErrorCode}=require('jsonc-parser');
const app=pathToFileURL(path.resolve(process.env.BULK_OCR_OFFLINE_HTML||'o-bulk-ocr-studio/index.html')).href;
test('application JSON and JSONC exports preserve order, metadata, Unicode and escaping',async({page})=>{
 const requests=[];page.on('request',r=>{if(/^(?:https?|wss?|ftp):/i.test(r.url()))requests.push(r.url());});page.on('websocket',w=>requests.push(w.url()));await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));await page.goto(app,{waitUntil:'domcontentloaded'});
 const docs=[
  {id:'d1',name:'duplicate "one".txt',path:'folder-a/duplicate "one".txt',type:'text/plain',text:'Café "quote" \\ newline\nsynthetic',status:'completed',size:28},
  {id:'d2',name:'duplicate "one".txt',path:'folder-b/duplicate "one".txt',type:'text/plain',text:'Second document Ω',status:'completed',size:17},
  {id:'d3',name:'空.txt',path:'folder-c/空.txt',type:'text/plain',text:'',status:'completed',size:0}
 ];
 await page.evaluate(async docs=>{fileQueue=docs;for(const d of docs)await db.pages.put({...d});await runPbgcPiiScan();},docs);
 await expect.poll(()=>page.evaluate(()=>piiScanState)).toBe('done');expect(await page.evaluate(()=>piiExportBlocked())).toBe(false);
 fs.mkdirSync('test-results',{recursive:true});
 let dl=page.waitForEvent('download');await page.evaluate(()=>exportAsJson());let download=await dl;await download.saveAs(path.resolve('test-results/export.json'));
 dl=page.waitForEvent('download');await page.evaluate(()=>exportAsJsonc());download=await dl;await download.saveAs(path.resolve('test-results/export.jsonc'));
 const json=JSON.parse(fs.readFileSync('test-results/export.json','utf8'));
 expect(json).toHaveLength(3);expect(json.map(d=>d.id)).toEqual(['d1','d2','d3']);expect(json.map(d=>d.path)).toEqual(docs.map(d=>d.path));expect(json[0].text).toBe(docs[0].text);expect(json[1].text).toContain('Ω');expect(json[2].text).toBe('');
 const errors=[];const jsonc=parse(fs.readFileSync('test-results/export.jsonc','utf8'),errors);expect(errors.map(e=>printParseErrorCode(e.error))).toEqual([]);
 expect(jsonc.documents).toHaveLength(3);expect(jsonc.documents.map(d=>d.id)).toEqual(['d1','d2','d3']);expect(jsonc.documents.map(d=>d.name)).toEqual(docs.map(d=>d.name));expect(jsonc.documents[0].extractedText).toBe(docs[0].text);expect(jsonc.documents[1].extractedText).toContain('Ω');expect(jsonc.documents[2].extractedText).toBe('');expect(requests).toEqual([]);
});

test('D1-D7 load, scan, resolve, atomically redact, rescan and export no synthetic PII',async({page})=>{
 const requests=[];page.on('request',r=>{if(/^(?:https?|wss?|ftp):/i.test(r.url()))requests.push(r.url());});page.on('websocket',w=>requests.push(w.url()));await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));
 await page.goto(app,{waitUntil:'domcontentloaded'});
 const secrets=['123456789','234.56.7890','345 - 67 - 8901','456-78-9012','01/02/1960','1960-01-02'];
 await page.locator('#fileInput').setInputFiles([
  {name:'SSN 234.56.7890.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic benefit text; account 123456789; born 01/02/1960.')},
  {name:'second.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic second text; SSN: 345 - 67 - 8901; DOB 1960-01-02.')}
 ]);
 await expect.poll(()=>page.evaluate(async()=>({queue:fileQueue.length,stored:await db.pages.count()}))).toEqual({queue:2,stored:2});
 await page.evaluate(async()=>{
  const item=fileQueue[0];item.path='synthetic/SSN 456-78-9012/record.txt';item.sourceFilename='SSN 234.56.7890.txt';item.lowConfidenceWords=[{text:'123456789',confidence:40}];
  const other=fileQueue[1];other.lowConfidenceWords=[{text:'345 - 67 - 8901',confidence:30}];
  for(const d of fileQueue) await db.pages.update(d.id,{path:d.path,sourceFilename:d.sourceFilename,lowConfidenceWords:d.lowConfidenceWords});
  await runPbgcPiiScan();
 });
 const fields=await page.evaluate(()=>[...new Set(pbgcPiiFindings.map(f=>f.field))].sort());
 expect(fields).toEqual(['name','path','sourceFilename','text']);expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
 await page.evaluate(async()=>{for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,f.type==='BANK_ACCOUNT'?'erase':'redact');});
 // Inject failure into the second record put, after the first put was queued in the same transaction.
 const snapshot=await page.evaluate(async()=>({queue:fileQueue.map(({text,name,path,sourceFilename,lowConfidenceWords})=>({text,name,path,sourceFilename,lowConfidenceWords})),stored:(await db.pages.toArray()).map(({text,name,path,sourceFilename,lowConfidenceWords})=>({text,name,path,sourceFilename,lowConfidenceWords}))}));
 const failed=await page.evaluate(async()=>{
  const original=IDBObjectStore.prototype.put;let writes=0;
  IDBObjectStore.prototype.put=function(...args){if(this.name===STORE_NAME&&++writes===2)throw new Error('synthetic second write failure');return original.apply(this,args);};
  try{await applyRedactionsToQueue();await applyRedactionsToQueue();}finally{IDBObjectStore.prototype.put=original;}
  return {writes,state:piiScanState,blocked:piiExportBlocked(),message:document.getElementById('toastMessage').textContent};
 });
 expect(failed.writes).toBe(2);expect(failed.state).toBe('scan_failed');expect(failed.blocked).toBe(true);expect(failed.message).toContain('synthetic second write failure');
 expect(await page.evaluate(async()=>({queue:fileQueue.map(({text,name,path,sourceFilename,lowConfidenceWords})=>({text,name,path,sourceFilename,lowConfidenceWords})),stored:(await db.pages.toArray()).map(({text,name,path,sourceFilename,lowConfidenceWords})=>({text,name,path,sourceFilename,lowConfidenceWords}))}))).toEqual(snapshot);
 await page.evaluate(async()=>{await runPbgcPiiScan();await applyRedactionsToQueue();await applyRedactionsToQueue();});
 expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
 const after=await page.evaluate(async()=>({queue:fileQueue.map(d=>({text:d.text,name:d.name,path:d.path,sourceFilename:d.sourceFilename,lowConfidenceWords:d.lowConfidenceWords})),stored:(await db.pages.toArray()).map(d=>({text:d.text,name:d.name,path:d.path,sourceFilename:d.sourceFilename,lowConfidenceWords:d.lowConfidenceWords}))}));
 for(const needle of secrets)expect(JSON.stringify(after)).not.toContain(needle);
 expect(after.queue.every(d=>d.lowConfidenceWords.length===0)).toBe(true);expect(after.stored.every(d=>d.lowConfidenceWords.length===0)).toBe(true);
 expect(after.queue[0].text).toContain('[ERASED]');
 await page.reload({waitUntil:'domcontentloaded'});await expect.poll(()=>page.evaluate(()=>fileQueue.length)).toBe(2);
 await page.evaluate(()=>runPbgcPiiScan());
 expect(await page.evaluate(()=>({state:piiScanState,count:pbgcPiiFindings.length,blocked:piiExportBlocked()}))).toEqual({state:'done',count:0,blocked:false});
 // Check actual download bytes, not just the in-memory export model.
 const save=async(fn)=>{const pending=page.waitForEvent('download');await page.evaluate(fn);const d=await pending;return {name:d.suggestedFilename(),bytes:fs.readFileSync(await d.path())};};
 for(const fn of [()=>exportAllAsSingleTxt(),()=>exportAsJson(),()=>exportAsJsonc(),()=>exportPiiComplianceReportJson(),()=>exportPiiComplianceReportCsv(),()=>{activeInspectorId=fileQueue[0].id;downloadSingleTxt();}]){
  const out=await save(fn);for(const needle of secrets){expect(out.name).not.toContain(needle);expect(out.bytes.toString()).not.toContain(needle);}
  if(out.name.endsWith('.json')&&!out.name.startsWith('pii-')){const data=JSON.parse(out.bytes);expect(data.every(d=>d.lowConfidenceWordsCount===0&&!Object.hasOwn(d,'lowConfidenceWords'))).toBe(true);}
 }
 await page.evaluate(()=>exportAllAsZip());await page.locator('#zipPasswordInput').fill('');
 const archive=await save(()=>confirmAndGenerateProtectedZip());
 const entries=await page.evaluate(async bytes=>{const reader=new zip.ZipReader(new zip.Uint8ArrayReader(new Uint8Array(bytes)));try{const result=[];for(const entry of await reader.getEntries()) result.push({name:entry.filename,text:await entry.getData(new zip.TextWriter())});return result;}finally{await reader.close();}},Array.from(archive.bytes));
 expect(entries).toHaveLength(3);for(const needle of secrets)expect(JSON.stringify(entries)).not.toContain(needle);
 expect(requests).toEqual([]);
});

for(const mode of ['no database','no record','stored differs','write fails','memory source absent']){
 test('R2 '+mode+'; redaction and reload gate',async({page})=>{
  await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));
  await page.goto(app,{waitUntil:'domcontentloaded'});
  const result=await page.evaluate(async mode=>{
   const item={id:'r2-doc',name:'r2.txt',path:'r2.txt',sourceFilename:'r2.txt',text:'SSN 123456789',status:'completed',type:'text/plain',lowConfidenceWords:[]};
   fileQueue=[item];
   if(mode!=='no record')await db.pages.put({...item,text:mode==='stored differs'?'SSN 234567890':item.text});
   await runPbgcPiiScan();
   for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,'redact');
   if(mode==='memory source absent'){item.text='synthetic changed';}
   const before={memory:item.text,stored:(await db.pages.toArray()).map(d=>d.text)};
   const origOpen=indexedDB.open,origPut=IDBObjectStore.prototype.put;
   if(mode==='no database')indexedDB.open=()=>{throw new DOMException('synthetic database unavailable','SecurityError');};
   if(mode==='write fails')IDBObjectStore.prototype.put=function(...args){if(this.name===STORE_NAME)throw Error('synthetic write failure');return origPut.apply(this,args);};
   try{await applyRedactionsToQueue();await applyRedactionsToQueue();}
   finally{indexedDB.open=origOpen;IDBObjectStore.prototype.put=origPut;}
   const after={memory:item.text,stored:(await db.pages.toArray()).map(d=>d.text),blocked:piiExportBlocked(),state:piiScanState,message:document.getElementById('toastMessage').textContent};
   if(['no database','no record','stored differs'].includes(mode)){await runPbgcPiiScan();after.rescanBlocked=piiExportBlocked();}
   return {before,after};
  },mode);
  const {before,after}=result;expect(after.blocked).toBe(true);
  if(['write fails','memory source absent'].includes(mode)){expect(after.memory).toBe(before.memory);expect(after.stored).toEqual(before.stored);expect(after.state).toBe('scan_failed');expect(after.message).toMatch(mode==='write fails'?/synthetic write failure/:/stale or absent/);}
  else{expect(after.memory).not.toContain('123456789');expect(after.rescanBlocked).toBe(false);if(mode==='stored differs'){expect(after.stored).toEqual([after.memory]);}else{expect(after.stored).toEqual(before.stored);expect(after.message).toMatch(/stored copy was not updated/i);}}
  await page.reload({waitUntil:'domcontentloaded'});expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
 });
}

test('X1 hostile document fields remain literal across views, export and reload',async({page})=>{
 await page.setViewportSize({width:1600,height:1000});
 await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));
 await page.goto(app,{waitUntil:'domcontentloaded'});
 const name='<img src=x onerror=window.pwned=1>.txt';
 const hostile='<img id="x1-injected" src=x onerror="window.pwned=1">&"\'';
 const noInjection=async()=>{
  expect(await page.evaluate(()=>window.pwned)).toBeUndefined();
  await expect(page.locator('img[src="x"], #x1-injected')).toHaveCount(0);
 };
 await page.locator('#fileInput').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from('synthetic text')});
 await expect.poll(()=>page.evaluate(async()=>({queue:fileQueue.length,stored:await db.pages.count()}))).toEqual({queue:1,stored:1});
 await noInjection();
 await expect(page.locator('#fileQueueList h4')).toHaveText(name);
 const record={id:"x1');window.pwned=1;//",name,path:'folder/'+hostile,sourceFilename:hostile+'.txt',type:'text/'+hostile,text:hostile+' SSN 123456789',status:'completed',size:42,lowConfidenceWords:[{text:hostile,confidence:15}],error:hostile};
 await page.evaluate(async record=>{
  await db.pages.clear();await db.pages.put(record);
  fileQueue=[{...record,previewUrl:'x" onerror="window.pwned=1'}];updateQueueUI();renderResultsGrid();
 },record);
 const views=async()=>{
  await expect(page.locator('#fileQueueList h4')).toHaveText(name);
  await page.locator('#fileQueueList h4').click({timeout:10000});
  await expect(page.locator('#inspectorTitle')).toHaveText(name);
  await expect(page.locator('#inspectorTextarea')).toHaveValue(record.text);
  await page.evaluate(()=>closeInspector());
  await page.locator('#resultsContainer h4').last().click({timeout:10000});
  await expect(page.locator('#inspectorTitle')).toHaveText(name);
  await expect(page.locator('#resultsContainer')).toContainText(record.text);
  await page.evaluate(()=>{document.getElementById('searchInput').value='&';renderResultsGrid();});
  await expect(page.locator('#resultsContainer')).toContainText(record.text);
  await page.evaluate(()=>{document.getElementById('searchInput').value='';renderResultsGrid();openLowConfWizardForActiveItem();});
  await expect(page.locator('#lowConfItemName')).toHaveText(name);
  await expect(page.locator('#lowConfWordDisplay')).toHaveText(hostile);
  await expect(page.locator('#lowConfInput')).toHaveValue(hostile);
  await page.evaluate(async hostile=>{closeLowConfWizard();showToast(hostile);await runPbgcPiiScan();openPbgcPiiModal();},hostile);
  await expect(page.locator('#pbgcPiiFindingsTableBody')).toContainText(name);
  await noInjection();
  const gateButton=page.locator('#piiGateFindings button').first();
  if(await gateButton.isVisible())await gateButton.click({timeout:10000});
  const unresolved=page.locator('#pbgcPiiFindingsTableBody tr[data-pii-unresolved="true"]').first();
  if(await unresolved.count()){
   const rowId=await unresolved.getAttribute('id');
   await unresolved.locator('select').selectOption('retain',{timeout:10000});
   await expect.poll(()=>page.evaluate(id=>pbgcPiiFindings.find(f=>'pii-row-'+f.id===id)?.status,rowId)).toBe('resolved');
  }
  await page.evaluate(async()=>{for(const f of [...pbgcPiiFindings])if(f.status!=='resolved')await updateFindingAction(f.id,'retain');toggleModal('pbgcPiiModal',false);openJsoncPreviewModal();});
  const d=parse(await page.locator('#jsoncPreviewArea').inputValue()).documents[0];
  expect(d).toMatchObject({id:record.id,name,path:record.path,sourceFilename:record.sourceFilename,mimeType:record.type,extractedText:record.text,lowConfidenceWordsCount:1});
  await page.evaluate(()=>toggleModal('jsoncPreviewModal',false));
  const pending=page.waitForEvent('download',{timeout:10000});await page.evaluate(()=>exportAsJson());
  const out=JSON.parse(fs.readFileSync(await (await pending).path(),'utf8'))[0];
  expect(out).toMatchObject({id:record.id,name,path:record.path,sourceFilename:record.sourceFilename,type:record.type,text:record.text,error:record.error,lowConfidenceWordsCount:1});
  const pendingJsonc=page.waitForEvent('download',{timeout:10000});await page.evaluate(()=>exportAsJsonc());
  const jsoncErrors=[];const jsonc=parse(fs.readFileSync(await (await pendingJsonc).path(),'utf8'),jsoncErrors);
  expect(jsoncErrors).toEqual([]);expect(jsonc.documents[0]).toEqual(d);
  expect(await page.evaluate(async id=>(await db.pages.toArray()).find(d=>d.id===id),record.id)).toMatchObject(record);
  await page.evaluate(hostile=>showToast(hostile),hostile);
  await expect(page.locator('#toastMessage')).toHaveText(hostile);
  await noInjection();
 };
 await views();
 await page.reload({waitUntil:'domcontentloaded'});
 await expect.poll(()=>page.evaluate(()=>fileQueue.length)).toBe(1);
 await page.evaluate(()=>loadBatchFromDB());
 await views();
});
