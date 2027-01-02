// Real downloads of the structure export, validated against the published schema, in both editions.
const {test,expect}=require('@playwright/test');const fs=require('node:fs');const path=require('node:path');const {parse}=require('jsonc-parser');const {editions,openEdition}=require('./editions.cjs');
const ajv=new (require('ajv/dist/2020').default)({strict:true,allowUnionTypes:true});const schema=JSON.parse(fs.readFileSync('schema/bulk-ocr-export.schema.json','utf8'));
const validAll=ajv.compile(schema),validDocument=ajv.compile({$ref:schema.$id+'#/$defs/document'});
const save=async(page,button)=>{const pending=page.waitForEvent('download');await page.locator(button).click();const d=await pending;return {name:d.suggestedFilename(),text:fs.readFileSync(await d.path(),'utf8')};};
const exports=async page=>{
 const c=await save(page,'#exportJsoncBtn'),l=await save(page,'#exportJsonlBtn');expect(c.name).toMatch(/\.jsonc$/);expect(l.name).toMatch(/\.jsonl$/);
 const errors=[];const jsonc=parse(c.text,errors);expect(errors).toEqual([]);expect(validAll(jsonc),JSON.stringify(validAll.errors)).toBe(true);
 expect(l.text.endsWith('\n')).toBe(true);const jsonl=l.text.slice(0,-1).split('\n').map(x=>JSON.parse(x));for(const d of jsonl)expect(validDocument(d),JSON.stringify(validDocument.errors)).toBe(true);
 expect(jsonl).toEqual(jsonc.documents);return {jsonc,bytes:c.text+l.text};
};
const lines=d=>d.pages.flatMap(p=>p.blocks.flatMap(b=>b.paragraphs.flatMap(x=>x.lines)));
const scan=page=>page.evaluate(()=>runPbgcPiiScan());
const retain=page=>page.evaluate(async()=>{for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,'retain');});
// A scanned letter with a divided word, an SSN and a table.
const scanImage=page=>page.evaluate(async()=>{
 const c=document.createElement('canvas');c.width=1400;c.height=800;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,1400,800);g.fillStyle='#000';g.font='26px sans-serif';
 ['This letter gives the benefit state-','ment for SSN: 219-09-9999 in the plan.'].forEach((t,i)=>g.fillText(t,60,60+i*44));
 [['Name','Year','Amount'],['Alpha','1999','1,234.56'],['Beta','2001','987.00'],['Gamma Ray','2003','45.10']].forEach((r,i)=>r.forEach((t,k)=>g.fillText(t,60+k*420,300+i*50)));
 const blob=await new Promise(r=>c.toBlob(r,'image/png'));await processIncomingFiles([new File([blob],'letter.png',{type:'image/png'})]);await startBatchOCR();});
for(const edition of editions){
 test(`${edition}: all formats give a valid structure; the raw text and the flat JSON do not change`,async({page})=>{
  const net=await openEdition(page,edition);
  const names=['clean.txt','notes.md','table.csv','sample.docx','sample.docm','sample.dotm','sample.xls','sample.xlsx','sample.xlsm','two-page.pdf','scanned.pdf','image.png','image.jpg','image.webp','image.bmp','image.gif'];
  await page.locator('#fileInput').setInputFiles(names.map(n=>path.resolve('tests/fixtures',n)));await expect.poll(()=>page.evaluate(()=>fileQueue.length),{timeout:30000}).toBe(17);
  await expect(page.locator('#exportJsonlBtn')).toBeEnabled();
  await page.evaluate(()=>{window.seen=0;const real=URL.createObjectURL;URL.createObjectURL=b=>{if(/ndjson/.test(b.type))window.seen++;return real.call(URL,b);};exportAsJsonl();});
  expect(await page.evaluate(()=>window.seen)).toBe(0);await expect(page.locator('#toastMessage')).toContainText('Export blocked');
  await page.evaluate(()=>startBatchOCR());await scan(page);await retain(page);
  const queue=await page.evaluate(()=>fileQueue.map(f=>({name:f.name,text:f.text,source:f.sourceFilename||f.name})));
  const {jsonc}=await exports(page);const docs=Object.fromEntries(jsonc.documents.map(d=>[d.name,d]));expect(Object.keys(docs).sort()).toEqual([...names].sort());
  const source={'two-page.pdf':'pdf_text','table.csv':'csv','sample.xls':'spreadsheet','sample.xlsx':'spreadsheet','sample.xlsm':'spreadsheet'};
  for(const [name,d] of Object.entries(docs)){
   expect(d.extractedText,name).toBe(queue.filter(f=>f.source===name).map(f=>f.text).join('\n\n[page break]\n\n'));
   const want=source[name]||(/image|scanned/.test(name)?'ocr':'text');for(const p of d.pages)expect(p.structureSource,name).toBe(want);
   for(const l of lines(d)){expect(d.extractedText).toContain(l.rawText);expect(l.confidence===null,name).toBe(want!=='ocr');}
  }
  expect(docs['two-page.pdf'].pages.map(p=>p.pageNumber)).toEqual([1,2]);expect(docs['two-page.pdf']).toMatchObject({sourcePageCount:2,pagesNotExported:[]});
  expect(docs['table.csv'].pages[0].blocks[0].rows).toEqual([{cells:['name','amount']},{cells:['Synthetic','$123.45']}]);
  for(const n of ['sample.xls','sample.xlsx','sample.xlsm']){const sheet=docs[n].pages[0].blocks.find(b=>b.type==='sheet');expect(sheet.name).toBeTruthy();expect(JSON.stringify(sheet.rows)).toContain('98765');}
  const flat=JSON.parse((await save(page,'#exportJsonBtn')).text);expect(flat).toHaveLength(17);expect(Object.keys(flat[0])).toEqual(['id','name','path','sourceFilename','pageNumber','extractionMethod','size','type','status','text','lowConfidenceWordsCount','error','review']);
  expect(net.unexpected).toEqual([]);
 });
 test(`${edition}: OCR table and cleaned text; reload keeps them; redaction removes the value from all exports`,async({page})=>{
  await openEdition(page,edition);await scanImage(page);await scan(page);
  await retain(page);
  const first=(await exports(page)).jsonc.documents[0];const blocks=first.pages[0].blocks;
  expect(blocks.map(b=>b.type)).toEqual(['text','table']);expect(blocks[1].rows.map(r=>r.cells)).toEqual([['Name','Year','Amount'],['Alpha','1999','1,234.56'],['Beta','2001','987.00'],['Gamma Ray','2003','45.10']]);
  expect(blocks[0].paragraphs[0].cleanedText).toBe('This letter gives the benefit statement for SSN: 219-09-9999 in the plan.');expect(blocks[0].paragraphs[0].lines[0].rawText).toBe('This letter gives the benefit state-');
  for(const l of lines(first)){expect(l.confidence).toBeGreaterThan(75);expect(l).toMatchObject({lowConfidence:false,edited:false});}
  const stored=await page.evaluate(async()=>JSON.stringify((await db.pages.toArray())[0].layout));expect(stored).not.toMatch(/Alpha|219|benefit/);
  await page.reload({waitUntil:'load'});await expect.poll(()=>page.evaluate(()=>fileQueue.length)).toBe(1);await scan(page);
  expect((await exports(page)).jsonc.documents[0]).toEqual(first);
  await page.evaluate(async()=>{for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,'redact');await applyRedactionsToQueue();await applyRedactionsToQueue();});
  await scan(page);await retain(page);
   for(const [fn,ext] of [['exportPiiComplianceReportJson','json'],['exportPiiComplianceReportCsv','csv']]){const d=page.waitForEvent('download');await page.evaluate(f=>window[f](),fn);expect((await d).suggestedFilename()).toMatch(new RegExp(`^pii-review-report-.*\\.${ext}$`));}
  const check=async()=>{const {jsonc,bytes}=await exports(page);expect(bytes).not.toContain('219-09-9999');const d=jsonc.documents[0];
   expect(d.pages[0].blocks[1].rows[1].cells).toEqual(['Alpha','1999','1,234.56']);const l=lines(d);expect(l[1]).toMatchObject({rawText:'ment for SSN: [REDACTED_SSN] in the plan.',edited:true,confidence:null});expect(l[0]).toMatchObject({edited:false});};
  await check();await page.reload({waitUntil:'load'});await expect.poll(()=>page.evaluate(()=>fileQueue.length)).toBe(1);await scan(page);await check();
 });
 test(`${edition}: an edit in the text editor changes only its line`,async({page})=>{
  await openEdition(page,edition);await scanImage(page);
  await page.evaluate(()=>inspectFile(fileQueue[0].id));const area=page.locator('#inspectorTextarea');const text=await area.inputValue();
  await area.fill(text.replace('987.00','988.00').replace(/SSN: [\d-]+/,'the value')+'\nadded line');await scan(page);
  const d=(await exports(page)).jsonc.documents[0];expect(lines(d).at(-1)).toMatchObject({rawText:'added line',edited:true,confidence:null});
  expect(d.extractedText).toContain('988.00');expect(lines(d)[0].confidence).toBeGreaterThan(75);
 });
 test(`${edition}: a value divided between two PDF pages blocks every export until it is redacted or reviewed`,async({page})=>{
  await openEdition(page,edition);
  const load=()=>page.evaluate(async()=>{await clearDb();fileQueue=['Native text. Date of birth:','04/12/1951 and more'].map((text,i)=>({id:'p'+i,name:`s.pdf (p. ${i+1})`,path:'s.pdf',sourceFilename:'s.pdf',sourceId:'S',pageNumber:i+1,sourcePageCount:2,type:'application/pdf',size:1,status:'completed',progress:1,previewUrl:'',text,lowConfidenceWords:[],layout:null}));for(const f of fileQueue)await db.pages.put({...f});updateExportButtonsState();async function clearDb(){await db.pages.clear();}});
  const blocked=async()=>{await page.evaluate(()=>{window.urls=0;const real=URL.createObjectURL;URL.createObjectURL=b=>{window.urls++;return real.call(URL,b);};exportAllAsSingleTxt();exportAsJson();exportAsJsonc();exportAsJsonl();openJsoncPreviewModal();URL.createObjectURL=real;});
   expect(await page.evaluate(()=>window.urls)).toBe(0);expect(await page.locator('#jsoncPreviewArea').inputValue()).toBe('');await expect(page.locator('#toastMessage')).toContainText('1 critical/high PII finding(s) await review');};
  await load();await scan(page);await blocked();
  await page.evaluate(()=>openPbgcPiiModal());const row=page.locator('#pbgcPiiFindingsTableBody tr');await expect(row).toHaveCount(1);await expect(row).toContainText('s.pdf (p. 1) + (p. 2)');await expect(row).toContainText('DOB');await expect(row).not.toContainText('04/12');
  await page.evaluate(()=>piiBulkResolve());await page.evaluate(async()=>{await applyRedactionsToQueue();await applyRedactionsToQueue();});
  const want=['Native text. [REDACTED_DOB]','[REDACTED_DOB] and more'];expect(await page.evaluate(()=>fileQueue.map(f=>f.text))).toEqual(want);expect(await page.evaluate(async()=>(await db.pages.toArray()).map(f=>f.text))).toEqual(want);
  await scan(page);const {jsonc,bytes}=await exports(page);expect(jsonc.documents[0].extractedText).toBe(want.join('\n\n[page break]\n\n'));expect(bytes).not.toContain('1951');
  await load();await scan(page);await blocked();await retain(page);expect((await exports(page)).jsonc.documents[0].pages).toHaveLength(2);
  await scan(page);expect(await page.evaluate(()=>piiExportBlocked())).toBe(false);
 });
 test(`${edition}: a JSONC comment does not change a file name into an SSN`,async({page})=>{
  await openEdition(page,edition);await page.evaluate(async()=>{for(const b of ['\u2028','\n','\r'])await processIncomingFiles([new File(['text'],`219${b}09${b}9999.txt`)]);});await scan(page);await retain(page);
  const {jsonc,bytes}=await exports(page);expect(jsonc.documents).toHaveLength(3);expect(bytes).not.toContain('219 09 9999');
 });
 test(`${edition}: 500 pages with 50 lines each`,async({page},info)=>{
  await openEdition(page,edition);const cdp=await page.context().newCDPSession(page);
  const heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/1e6);};
  const fill=layout=>page.evaluate(layout=>{fileQueue=Array.from({length:500},(_,i)=>{const rows=Array.from({length:50},(_,l)=>`Record ${i}-${l} synthetic benefit text  amount 1,234.56 row value`);let at=0;
   const lines=rows.map((r,l)=>{const start=at;at+=r.length+1;return {start,end:start+r.length,confidence:95.5,bbox:{x0:60,y0:l*40,x1:1200,y1:l*40+25},block:0,paragraph:l,edited:false};});
   return {id:'f'+i,name:`s.pdf (p. ${i+1})`,path:'s.pdf',sourceFilename:'s.pdf',sourceId:'S'+(i/50|0),pageNumber:i%50+1,sourcePageCount:50,type:'application/pdf',size:1,status:'completed',progress:1,previewUrl:'',lowConfidenceWords:[],extractionMethod:'pdf_ocr',text:rows.join('\n'),layout:layout?{kind:'ocr',lines}:null};});updateExportButtonsState();},layout);
  await fill(false);const before=await heap();await fill(true);const after=await heap();await scan(page);
  const r=await page.evaluate(()=>{let t=performance.now();const s=generateJsoncString();const jsonc=performance.now()-t;t=performance.now();const l=buildExportDocuments().map(d=>JSON.stringify(d)+'\n');return {jsoncMs:Math.round(jsonc),jsonlMs:Math.round(performance.now()-t),jsoncMB:+(s.length/1e6).toFixed(1),jsonlMB:+(l.reduce((a,x)=>a+x.length,0)/1e6).toFixed(1),textMB:+(fileQueue.reduce((a,f)=>a+f.text.length,0)/1e6).toFixed(1)};});
  process.stdout.write(`::notice title=500 pages ${edition}::${JSON.stringify({...r,heapWithoutLayoutMB:before,heapWithLayoutMB:after})}\n`);
  expect(r.jsoncMs).toBeLessThan(15000);expect(after-before).toBeLessThan(40);
  const {jsonc}=await exports(page);expect(jsonc.documents).toHaveLength(10);expect(jsonc.documents.every(d=>d.pages.length===50)).toBe(true);
 });
}
