const {test,expect}=require('@playwright/test');
const path=require('node:path');const {pathToFileURL}=require('node:url');
const app=pathToFileURL(path.resolve(process.env.BULK_OCR_OFFLINE_HTML||'o-bulk-ocr-studio/index.html')).href;
test('application AES-256 ZIP export is produced after a current clean scan',async({page})=>{
 const requests=[];page.on('request',r=>{if(/^https?:/i.test(r.url()))requests.push(r.url());});
 await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));
 await page.goto(app,{waitUntil:'domcontentloaded'});
 await page.evaluate(async()=>{const d={id:'zip-synthetic',name:'synthetic.txt',path:'synthetic.txt',type:'text/plain',text:'Synthetic export content 24680',status:'completed'};fileQueue=[d];await db.pages.put({...d});await runPbgcPiiScan();});
 await expect.poll(()=>page.evaluate(()=>piiScanState)).toBe('done');
 expect(await page.evaluate(()=>piiExportBlocked())).toBe(false);
 await page.evaluate(()=>exportAllAsZip());
 await page.locator('#zipPasswordInput').fill('Synthetic-Test-Password-93!');
 const download=page.waitForEvent('download');
 await page.evaluate(()=>confirmAndGenerateProtectedZip());
 const file=await download;await file.saveAs(path.resolve('test-results/synthetic-aes.zip'));
 expect(requests).toEqual([]);
});
