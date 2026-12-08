const {test,expect}=require('@playwright/test');const fs=require('node:fs');const path=require('node:path');const{pathToFileURL}=require('node:url');
const app=pathToFileURL(path.resolve(process.env.BULK_OCR_OFFLINE_HTML||'o-bulk-ocr-studio/index.html')).href;
function norm(s){return String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toUpperCase();}
function distance(a,b){const p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let prev=p[0];p[0]=i;for(let j=1;j<=b.length;j++){const x=p[j];p[j]=Math.min(p[j]+1,p[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=x;}}return p[b.length];}
async function ingest(page,records,lang){
 await page.locator('#ocrLang').selectOption(lang);await page.locator('#fileInput').setInputFiles(records.map(r=>path.resolve('tests/ocr-benchmark',r.name)));
 await expect.poll(()=>page.evaluate(()=>fileQueue.length),{timeout:30000}).toBe(records.length);
 const outputs=await page.evaluate(async()=>{await startBatchOCR();return fileQueue.map(f=>({name:f.name,text:f.text,status:f.status,lowConfidenceWords:f.lowConfidenceWords}));});
 expect(outputs.every(o=>o.status==='completed')).toBe(true);return outputs;
}
test('fixed actual-engine OCR benchmark: five English, five Spanish, three degraded synthetic pages',async({page})=>{
 const requests=[];page.on('request',r=>{if(/^(?:https?|wss?|ftp):/i.test(r.url()))requests.push(r.url());});page.on('websocket',w=>requests.push(w.url()));await page.route(/^https?:\/\//i,r=>r.abort('blockedbyclient'));await page.goto(app,{waitUntil:'domcontentloaded'});
 const refs=JSON.parse(fs.readFileSync('tests/ocr-benchmark/references.json','utf8'));const report={clean:{},degraded:[]};
 for(const lang of ['eng','spa']){
  const outputs=await ingest(page,refs[lang],lang);const per=outputs.map((o,i)=>{const ref=norm(refs[lang][i].text),hyp=norm(o.text);const cer=distance(ref,hyp)/Math.max(ref.length,1);const rw=ref.split(' '),hw=hyp.split(' '),wer=distance(rw,hw)/Math.max(rw.length,1);const nums=refs[lang][i].numbers;const exact=nums.filter(n=>hyp.includes(norm(n))).length;expect(Array.isArray(o.lowConfidenceWords)).toBe(true);return{cer,wer,numericExact:exact,numericTotal:nums.length};});
  const chars=per.reduce((a,x)=>a+x.cer,0)/per.length,words=per.reduce((a,x)=>a+x.wer,0)/per.length,nExact=per.reduce((a,x)=>a+x.numericExact,0),nTotal=per.reduce((a,x)=>a+x.numericTotal,0);report.clean[lang]={pages:per.length,cer:chars,wer:words,numericExact:nExact,numericTotal:nTotal,numericAccuracy:nExact/nTotal};expect(per.length).toBe(5);expect(nTotal).toBeGreaterThanOrEqual(100);expect(chars).toBeLessThanOrEqual(.02);expect(words).toBeLessThanOrEqual(.05);expect(nExact/nTotal).toBeGreaterThanOrEqual(.98);
  await page.evaluate(async()=>{fileQueue=[];await db.pages.clear();});
 }
 const degraded=await ingest(page,refs.degraded,'eng');report.degraded=degraded.map((o,i)=>{const r=norm(refs.degraded[i].text),h=norm(o.text);return{page:i+1,cer:distance(r,h)/r.length,wer:distance(r.split(' '),h.split(' '))/r.split(' ').length,numericExact:refs.degraded[i].numbers.filter(n=>h.includes(norm(n))).length,numericTotal:refs.degraded[i].numbers.length};});
 process.stdout.write(`::notice title=OCR benchmark::${JSON.stringify(report)}\n`);expect(requests).toEqual([]);fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync('test-results/ocr-benchmark.json',JSON.stringify(report,null,2)+'\n');
});
