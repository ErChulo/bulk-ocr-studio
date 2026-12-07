const { test, expect } = require('@playwright/test');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const blocked = [];
const app = pathToFileURL(path.resolve(process.env.BULK_OCR_OFFLINE_HTML || 'o-bulk-ocr-studio/index.html')).href;
test.beforeEach(async ({ page }) => {
  page.on('request', req => { if (/^https?:/i.test(req.url())) blocked.push(req.url()); });
  await page.route(/^https?:\/\//i, async route => { blocked.push(route.request().url()); await route.abort('blockedbyclient'); });
  await page.goto(app, { waitUntil: 'domcontentloaded' });
});
test('file edition executes English and Spanish OCR with no HTTP(S) requests', async ({ page }) => {
  for (const [lang, sentence] of [['eng','SYNTHETIC BENEFIT REPORT 12345'],['spa','INFORME SINTETICO DE BENEFICIOS 54321']]) {
    await page.evaluate(async text => {
      const c=document.createElement('canvas'); c.width=1800;c.height=420;
      const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,c.width,c.height);x.fillStyle='black';x.font='bold 64px Arial';x.fillText(text,40,180);
      const b=await new Promise(r=>c.toBlob(r,'image/png'));
      const f=new File([b],`synthetic-${text.slice(0,3)}.png`,{type:'image/png'});
      await window.handleFileSelection({target:{files:[f],value:''}});
    }, sentence);
    await page.locator('#ocrLang').selectOption(lang);
    await page.locator('#startBtn').click();
    await expect.poll(()=>page.evaluate(()=>fileQueue.some(f=>f.status==='completed')),{timeout:180000}).toBe(true);
    const out=await page.evaluate(()=>fileQueue.filter(f=>f.status==='completed').map(f=>f.text).join('\n'));
    expect(out.toLowerCase()).toContain(sentence.toLowerCase().slice(0,10));
    await page.evaluate(()=>{fileQueue=[];});
  }
  expect(blocked).toEqual([]);
});
test('PII scan blocks disclosure, applied redaction is rescanned, and corpus persists', async ({ page }) => {
  await page.evaluate(async()=>{const d={id:'synthetic-pii',name:'synthetic.txt',path:'synthetic.txt',type:'text/plain',text:'Synthetic SSN 123-45-6789',status:'completed'};fileQueue=[d];await db.pages.put({...d});});
  expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
  await page.evaluate(()=>runPbgcPiiScan());
  await expect.poll(()=>page.evaluate(()=>piiScanState),{timeout:10000}).toBe('done');
  expect(await page.evaluate(()=>pbgcPiiFindings.some(f=>f.type==='SSN'))).toBe(true);
  expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
  await page.evaluate(async()=>{const f=pbgcPiiFindings.find(x=>x.type==='SSN');await updateFindingAction(f.id,'redact');});
  expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
  await page.evaluate(async()=>{await applyRedactionsToQueue();await applyRedactionsToQueue();});
  expect(await page.evaluate(()=>fileQueue[0].text.includes('123-45-6789'))).toBe(false);
  expect(await page.evaluate(()=>piiExportBlocked())).toBe(true);
  await page.evaluate(()=>runPbgcPiiScan());
  await expect.poll(()=>page.evaluate(()=>piiScanState),{timeout:10000}).toBe('done');
  expect(await page.evaluate(()=>piiExportBlocked())).toBe(false);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect.poll(()=>page.evaluate(()=>fileQueue.some(f=>f.id==='synthetic-pii')),{timeout:10000}).toBe(true);
  expect(blocked).toEqual([]);
});
