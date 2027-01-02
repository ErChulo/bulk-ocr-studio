// Start a standard browser with the path of the extracted index.html, as the operating system does for a double-click.
// Playwright does not start the browser, thus its own flags are absent. Only the debugging port and an empty profile
// are added. The test uses the buttons of the app, and starts the browser again to read the saved batch. Usage: node tests/launch/launch.cjs BROWSER_EXE INDEX_HTML
const {chromium}=require('@playwright/test');const {spawn}=require('node:child_process');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const assert=require('node:assert/strict');
const [exe,html]=process.argv.slice(2);const extra=(process.env.LAUNCH_EXTRA_ARGS||'').split(' ').filter(Boolean);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'launch-'));
(async()=>{
 const args=['--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check',...extra,path.resolve(html)];
 assert(!args.some(a=>/allow-file-access|disable-web-security|unsafely/.test(a)));
 let child;const net=[];
 // Start the browser with the same profile, and return the page of the app.
 const start=async()=>{
  const file=path.join(profile,'DevToolsActivePort');fs.rmSync(file,{force:true});child=spawn(exe,args,{stdio:'ignore'});
  for(let i=0;!fs.existsSync(file)||!fs.readFileSync(file,'utf8').includes('\n');i++){assert(i<300,'the browser did not start');await new Promise(r=>setTimeout(r,100));}
  const browser=await chromium.connectOverCDP('http://127.0.0.1:'+fs.readFileSync(file,'utf8').split('\n')[0]);
  const context=browser.contexts()[0];let page;for(let i=0;!(page=context.pages().find(p=>/index\.html$/.test(p.url())));i++){assert(i<100,'the page did not open');await new Promise(r=>setTimeout(r,100));}
  assert(page.url().startsWith('file:'));await page.waitForLoadState('load');
  page.on('dialog',d=>d.accept());page.on('request',r=>/^(https?|wss?|ftp):/.test(r.url())&&net.push(r.url()));
  return {browser,page};};
 const stop=async browser=>{const closed=new Promise(r=>child.once('exit',r));await browser.close();child.kill();await Promise.race([closed,new Promise(r=>setTimeout(r,10000))]);await new Promise(r=>setTimeout(r,1500));};
 try{
  let {browser,page}=await start();
  const inputs=['image.png','scanned.pdf','hybrid.pdf','searchable.pdf','sample.docx','sample.xlsx','divided.pdf'].map(n=>path.resolve('tests/fixtures',n));
  await page.locator('#fileInput').setInputFiles(inputs);await page.waitForFunction(()=>fileQueue.length===8,null,{timeout:60000});await page.waitForFunction(()=>document.getElementById('loadingModal').classList.contains('hidden'));
  for(const lang of ['eng','spa']){
   await page.locator('#ocrLang').selectOption(lang);
   const queue=await page.evaluate(async()=>{for(const f of fileQueue)if(f.extractionMethod!=='native_pdf_text'&&/\.(png|pdf)/.test(f.name)){f.status='pending';f.isOcrNeeded=true;if(f.extractionMethod==='hybrid')f.extractionMethod='pdf_ocr',f.nativeBoxes=null;}await startBatchOCR();return fileQueue.map(f=>({name:f.name,status:f.status,text:f.text,review:f.review}));});
   assert(queue.every(f=>f.status==='completed'&&f.text&&!f.review),JSON.stringify(queue));assert.match(queue[0].text,/SYNTHETIC IMAGE 24680/);assert.match(queue[2].text,/1250/);
  }
  // Force OCR with its button: the text of the page becomes the text in the page image.
  const hybrid=await page.evaluate(async()=>{const f=fileQueue.find(f=>f.name.startsWith('hybrid.pdf'));inspectFile(f.id);f.text='wrong text';return f.id;});
  await page.locator('#forceOcrPageBtn').click();await page.waitForFunction(id=>!isProcessing&&/1250/.test(fileQueue.find(f=>f.id===id).text),hybrid,{timeout:60000});
  const scan=async()=>{if(!await page.locator('#piiRunScanBtn').isVisible())await page.locator('#pbgcPiiScanBtn').click();await page.locator('#piiRunScanBtn').click();await page.waitForFunction(()=>!piiScanLock&&piiScanState==='done');};
  await scan();const first=await page.evaluate(()=>({blocked:piiExportBlocked(),divided:pbgcPiiFindings.filter(f=>f.parts).map(f=>f.type+' '+f.severity).sort(),phone:pbgcPiiFindings.find(f=>f.type==='PHONE').id}));
  assert(first.blocked);assert.deepEqual(first.divided,['EMAIL high','SSN high']);
  // Keep the phone number after a review; redact the other values.
  await page.evaluate(id=>updateFindingAction(id,'retain'),first.phone);await page.locator('#piiBulkResolveBtn').click();await page.waitForFunction(()=>!getPiiUnresolved().length);
  assert(await page.evaluate(()=>piiExportBlocked()),'redactions are selected, but not applied');
  await page.locator('#piiApplyRedactionsBtn').click();await page.locator('#piiApplyRedactionsBtn').click();await page.waitForFunction(()=>!piiApplyingRedactions&&piiScanState==='not_scanned');
  await scan();const review=await page.evaluate(async()=>{for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,'retain');return pbgcPiiFindings.map(f=>f.type);});assert(review.includes('PHONE')&&!review.includes('SSN')&&!review.includes('EMAIL'),String(review));
  const texts=await page.evaluate(()=>fileQueue.map(f=>f.text));await stop(browser);
  // Second start: the saved batch, its redactions and its review decisions.
  ({browser,page}=await start());await page.locator('#loadSavedBatchBtn').click();await page.waitForFunction(()=>fileQueue.length===8&&document.getElementById('loadingModal').classList.contains('hidden'),null,{timeout:60000});
  assert.deepEqual((await page.evaluate(()=>fileQueue.map(f=>f.text))).sort(),[...texts].sort());assert(await page.evaluate(()=>piiExportBlocked()),'a new scan is necessary');
  await scan();assert(await page.evaluate(()=>pbgcPiiFindings.length>0&&pbgcPiiFindings.every(f=>f.status==='resolved')),'the saved decisions');
  const result=await page.evaluate(async()=>{
   const blobs=[];const real=URL.createObjectURL;URL.createObjectURL=b=>{blobs.push(b);return real.call(URL,b);};
   exportAllAsSingleTxt();exportAsJson();exportAsJsonc();exportAsJsonl();exportPiiComplianceReportJson();exportPiiComplianceReportCsv();
   for(const password of ['','Synthetic-Test-93!']){exportAllAsZip();document.getElementById('zipPasswordInput').value=password;await confirmAndGenerateProtectedZip();}URL.createObjectURL=real;
   const files=await Promise.all(blobs.slice(0,6).map(b=>b.text())),zips=[];
   for(const [i,password] of ['','Synthetic-Test-93!'].entries()){const reader=new zip.ZipReader(new zip.BlobReader(blobs[6+i]),{password});const entries=await reader.getEntries();zips.push([entries.length,entries.every(e=>e.encrypted===Boolean(password))]);for(const e of entries)files.push(await e.getData(new zip.TextWriter()));}
   return {files,zips,stored:(await db.pages.toArray()).length,agent:navigator.userAgent};});
  assert.deepEqual(result.zips,[[9,true],[9,true]]);for(const text of result.files)assert(!/219-09|jane\.roe|ple\.com/.test(text),text.slice(0,200));
  assert.equal(JSON.parse(result.files[1]).length,8);assert.equal(result.files[3].trim().split('\n').map(x=>JSON.parse(x)).length,7);assert.equal(JSON.parse(result.files[4]).findings.length,review.length);assert.equal(result.stored,8);assert.deepEqual(net,[]);
  const message=`OCR in two languages, Force OCR, PII review, redaction of divided values, a second browser start with the saved batch, and 8 export files (TXT, JSON, JSONC, JSONL, ZIP, AES ZIP, 2 reports) from file://, no security flag, 0 network requests. ${result.agent}`;
  console.log('PASS '+message);if(process.env.GITHUB_ACTIONS)console.log('::notice title=Standard browser launch::'+message);
  await stop(browser);
 }finally{child.kill();}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
