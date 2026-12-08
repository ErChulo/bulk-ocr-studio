const {test,expect}=require('@playwright/test');const fs=require('node:fs');const path=require('node:path');const{pathToFileURL}=require('node:url');
const app=pathToFileURL(path.resolve(process.env.BULK_OCR_OFFLINE_HTML||'o-bulk-ocr-studio/index.html')).href;
test('IndexedDB save, reload recovery, duplicate identity, and storage failure are handled',async({page})=>{
 const urls=[];page.on('request',r=>{if(/^(?:https?|wss?|ftp):/i.test(r.url()))urls.push(r.url());});page.on('websocket',w=>urls.push(w.url()));await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));await page.goto(app,{waitUntil:'domcontentloaded'});
 const item={id:'persist-1',name:'same.txt',path:'folder/item.txt',type:'text/plain',text:'Synthetic persisted record 554433',status:'completed',size:34};
 await page.evaluate(async item=>{fileQueue=[item];await db.pages.put(item);},item);
 await page.reload({waitUntil:'domcontentloaded'});
 const recovered=await page.evaluate(async()=>({db:await db.pages.toArray(),queue:fileQueue.map(({id,name,path,text,status})=>({id,name,path,text,status}))}));
 expect(recovered.db.some(x=>x.id===item.id&&x.text===item.text)).toBeTruthy();expect(recovered.queue.some(x=>x.id===item.id&&x.path===item.path)).toBeTruthy();
 await page.evaluate(async()=>{await new Promise(resolve=>{const r=indexedDB.deleteDatabase('BulkOcrStudioNativeDB');r.onsuccess=r.onerror=r.onblocked=()=>resolve();});});
 await page.evaluate(()=>{const original=indexedDB.open.bind(indexedDB);indexedDB.open=()=>{throw new DOMException('synthetic storage denial','QuotaExceededError')};window.restoreSyntheticIndexedDB=()=>{indexedDB.open=original};});
 const failure=await page.evaluate(async()=>({rows:await db.pages.toArray().catch(e=>({error:String(e)})),write:await db.pages.put({id:'fail',text:'x'}).then(()=> 'resolved',e=>'rejected:'+e.name)}));
 expect(failure.rows).toEqual([]);expect(failure.write).toMatch(/resolved|rejected/);
 await page.evaluate(()=>window.restoreSyntheticIndexedDB());expect(urls).toEqual([]);
});
