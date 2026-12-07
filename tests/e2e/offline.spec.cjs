const { test, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const blocked = [];
const app = pathToFileURL(path.resolve(process.env.BULK_OCR_OFFLINE_HTML || 'o-bulk-ocr-studio/index.html')).href;
function distance(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length];}
function metrics(ref,hyp){const norm=s=>s.toLocaleUpperCase().replace(/\s+/g,' ').trim();const r=norm(ref),h=norm(hyp);const rw=r.split(' ').filter(Boolean),hw=h.split(' ').filter(Boolean);const nums=[...ref.matchAll(/\$?[\d][\d,./-]*/g)].map(m=>m[0]).filter(s=>/\d/.test(s));return{cer:distance(r,h)/Math.max(1,r.length),wer:distance(rw,hw)/Math.max(1,rw.length),numericExact:nums.filter(n=>hyp.includes(n)).length, numericTotal:nums.length};}
test.beforeEach(async ({ page }) => {
  page.on('request', req => { if (/^https?:/i.test(req.url())) blocked.push(req.url()); });
  await page.route(/^https?:\/\//i, async route => { blocked.push(route.request().url()); await route.abort('blockedbyclient'); });
  await page.goto(app, { waitUntil: 'domcontentloaded' });
});
test('file edition runs cold English and Spanish OCR; clean-page CER/WER/numeric gates pass', async ({ page }) => {
  const cases=[
    {lang:'eng',ref:'BENEFIT REPORT\nDATE 06/15/2025\nAMOUNT $12,345.67\nIDENTIFIER 987654321\nACTUARIAL TABLE AGE 65 FACTOR 1.25',lines:['BENEFIT REPORT','DATE 06/15/2025','AMOUNT $12,345.67','IDENTIFIER 987654321','ACTUARIAL TABLE AGE 65 FACTOR 1.25']},
    {lang:'spa',ref:'INFORME DE BENEFICIOS\nFECHA 06/15/2025\nMONTO $12,345.67\nIDENTIFICADOR 987654321\nTABLA ACTUARIAL EDAD 65 FACTOR 1.25',lines:['INFORME DE BENEFICIOS','FECHA 06/15/2025','MONTO $12,345.67','IDENTIFICADOR 987654321','TABLA ACTUARIAL EDAD 65 FACTOR 1.25']}
  ];
  const results=[];
  for (const c of cases) {
    await page.evaluate(async lines => {
      const canvas=document.createElement('canvas');canvas.width=2200;canvas.height=700;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';ctx.font='bold 58px Arial';
      lines.forEach((line,i)=>ctx.fillText(line,50,120+i*140));
      const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
      await window.handleFileSelection({target:{files:[new File([blob],`synthetic-${lines[0].slice(0,3)}.png`,{type:'image/png'})],value:''}});
    },c.lines);
    await expect(page.locator('#startBtn')).toBeEnabled({timeout:15000});
    await page.locator('#ocrLang').selectOption(c.lang);await page.locator('#startBtn').click();
    await expect.poll(()=>page.evaluate(()=>fileQueue.length>0&&fileQueue.every(f=>f.status==='completed')),{timeout:180000}).toBe(true);
    const text=await page.evaluate(()=>fileQueue.map(f=>f.text).join('\n'));
    const m=metrics(c.ref,text);results.push({language:c.lang,reference:c.ref,hypothesis:text,...m,numericAccuracy:m.numericExact/m.numericTotal});
    await page.evaluate(async()=>{fileQueue=[];await db.pages.clear();});
  }
  const degradedRef='DEGRADED SYNTHETIC BENEFIT PAGE DATE 06/15/2025 AMOUNT $12,345.67';
  await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=1800;c.height=300;const x=c.getContext('2d');x.fillStyle='#eeeeee';x.fillRect(0,0,c.width,c.height);x.fillStyle='#8f8f8f';x.font='bold 52px Arial';x.fillText('DEGRADED SYNTHETIC BENEFIT PAGE',30,100);x.fillText('DATE 06/15/2025 AMOUNT $12,345.67',30,200);const b=await new Promise(r=>c.toBlob(r,'image/png'));await window.handleFileSelection({target:{files:[new File([b],'synthetic-degraded.png',{type:'image/png'})],value:''}});});
  await expect(page.locator('#startBtn')).toBeEnabled({timeout:15000});await page.locator('#ocrLang').selectOption('eng');await page.locator('#startBtn').click();
  await expect.poll(()=>page.evaluate(()=>fileQueue.length>0&&fileQueue.every(f=>f.status==='completed')),{timeout:180000}).toBe(true);
  const degradedText=await page.evaluate(()=>fileQueue.map(f=>f.text).join(String.fromCharCode(10)));
  const degraded=[{language:'eng',reference:degradedRef,hypothesis:degradedText,...metrics(degradedRef,degradedText)}];
  fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync('test-results/ocr-benchmark.json',JSON.stringify({clean:results,degraded,criteria:{cerMax:0.02,werMax:0.05,numericAccuracyMin:0.98}},null,2));
  process.stdout.write('::notice title=OCR benchmark::'+JSON.stringify({clean:results,degraded})+String.fromCharCode(10));
  for(const r of results){expect(r.cer,`${r.language} CER ${r.cer}; output=${r.hypothesis}`).toBeLessThanOrEqual(.02);expect(r.wer,`${r.language} WER ${r.wer}; output=${r.hypothesis}`).toBeLessThanOrEqual(.05);expect(r.numericAccuracy,`${r.language} numeric accuracy`).toBeGreaterThanOrEqual(.98);}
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
