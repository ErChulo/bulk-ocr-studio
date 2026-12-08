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
