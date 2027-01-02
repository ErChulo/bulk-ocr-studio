// Start a standard browser with the path of the extracted index.html, as the operating system does for a double-click.
// Playwright does not start the browser, thus its own flags are absent. Only the debugging port and an empty profile
// are added. Usage: node tests/launch/launch.cjs BROWSER_EXE INDEX_HTML
const {chromium}=require('@playwright/test');const {spawn}=require('node:child_process');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const assert=require('node:assert/strict');
const [exe,html]=process.argv.slice(2);const extra=(process.env.LAUNCH_EXTRA_ARGS||'').split(' ').filter(Boolean);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'launch-'));
(async()=>{
 const args=['--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check',...extra,path.resolve(html)];
 assert(!args.some(a=>/allow-file-access|disable-web-security|unsafely/.test(a)));
 const child=spawn(exe,args,{stdio:'ignore'});
 try{
  const file=path.join(profile,'DevToolsActivePort');for(let i=0;!fs.existsSync(file)||!fs.readFileSync(file,'utf8').includes('\n');i++){assert(i<300,'the browser did not start');await new Promise(r=>setTimeout(r,100));}
  const browser=await chromium.connectOverCDP('http://127.0.0.1:'+fs.readFileSync(file,'utf8').split('\n')[0]);
  const context=browser.contexts()[0];let page;for(let i=0;!(page=context.pages().find(p=>/index\.html$/.test(p.url())));i++){assert(i<100,'the page did not open');await new Promise(r=>setTimeout(r,100));}
  assert(page.url().startsWith('file:'));await page.waitForLoadState('load');
  const net=[];page.on('request',r=>/^(https?|wss?|ftp):/.test(r.url())&&net.push(r.url()));
  const inputs=['image.png','scanned.pdf','hybrid.pdf','searchable.pdf','sample.docx','sample.xlsx'].map(n=>path.resolve('tests/fixtures',n));
  await page.locator('#fileInput').setInputFiles(inputs);await page.waitForFunction(()=>fileQueue.length===6,null,{timeout:60000});await page.waitForFunction(()=>document.getElementById('loadingModal').classList.contains('hidden'));
  for(const lang of ['eng','spa']){
   await page.locator('#ocrLang').selectOption(lang);
   const queue=await page.evaluate(async()=>{for(const f of fileQueue)if(f.extractionMethod!=='native_pdf_text'&&/\.(png|pdf)/.test(f.name)){f.status='pending';f.isOcrNeeded=true;if(f.extractionMethod==='hybrid')f.extractionMethod='pdf_ocr',f.nativeBoxes=null;}await startBatchOCR();return fileQueue.map(f=>({name:f.name,status:f.status,text:f.text,review:f.review}));});
   assert(queue.every(f=>f.status==='completed'&&f.text&&!f.review),JSON.stringify(queue));assert.match(queue[0].text,/SYNTHETIC IMAGE 24680/);assert.match(queue[2].text,/1250/);
  }
  const result=await page.evaluate(async()=>{
   await runPbgcPiiScan();const found=pbgcPiiFindings.length,blocked=piiExportBlocked();await piiBulkResolve();await applyRedactionsToQueue();await applyRedactionsToQueue();await runPbgcPiiScan();for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,'retain');
   const blobs=[];const real=URL.createObjectURL;URL.createObjectURL=b=>{blobs.push(b);return real.call(URL,b);};exportAllAsSingleTxt();exportAsJson();exportAsJsonc();exportAsJsonl();URL.createObjectURL=real;
   return {found,blocked,files:await Promise.all(blobs.map(b=>b.text())),stored:(await db.pages.toArray()).length,agent:navigator.userAgent};});
  assert(result.found>0&&result.blocked);assert.equal(result.files.length,4);assert(!result.files.join('').includes('219-09'));assert.equal(JSON.parse(result.files[1]).length,6);assert.equal(result.stored,6);assert.deepEqual(net,[]);
  const message=`OCR in two languages, PII scan, redaction, storage and 4 exports from file://, no security flag, 0 network requests. ${result.agent}`;
  console.log('PASS '+message);if(process.env.GITHUB_ACTIONS)console.log('::notice title=Standard browser launch::'+message);
  await browser.close();
 }finally{child.kill();}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1);});
