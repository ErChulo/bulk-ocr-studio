// No part of a PDF page is lost without a message, in both editions and with normal browser security.
const {test,expect}=require('@playwright/test');const fs=require('node:fs');const path=require('node:path');const {parse}=require('jsonc-parser');const {editions,openEdition}=require('./editions.cjs');
const ajv=new (require('ajv/dist/2020').default)({strict:true,allowUnionTypes:true});const schema=JSON.parse(fs.readFileSync('schema/bulk-ocr-export.schema.json','utf8'));
const validAll=ajv.compile(schema),validDocument=ajv.compile({$ref:schema.$id+'#/$defs/document'});
const HEADER='PLAN RECORDS DEPARTMENT - PAGE HEADER 2024',FOOTER='Footer of the plan document';
const add=async(page,...names)=>{await page.evaluate(()=>{document.getElementById('toastMessage').textContent='';});await page.locator('#fileInput').setInputFiles(names.map(n=>path.resolve('tests/fixtures',n)));await expect(page.locator('#toastMessage')).toContainText(/Added \d+ items/,{timeout:30000});};
const queue=page=>page.evaluate(()=>fileQueue.map(f=>({name:f.name,status:f.status,method:f.extractionMethod,text:f.text,review:f.review&&f.review.reasons,reviewed:Boolean(f.review&&f.review.reviewedAt)})));
const start=page=>page.evaluate(()=>startBatchOCR());
const scan=page=>page.evaluate(()=>runPbgcPiiScan());
const decide=(page,action)=>page.evaluate(async a=>{for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,a);},action);
// All plain exports. Returns null if no file was made.
const exportAll=async page=>page.evaluate(async()=>{const blobs=[];const real=URL.createObjectURL;URL.createObjectURL=b=>{blobs.push(b);return real.call(URL,b);};try{exportAllAsSingleTxt();exportAsJson();exportAsJsonc();exportAsJsonl();}finally{URL.createObjectURL=real;}return blobs.length?Promise.all(blobs.map(b=>b.text())):null;});
const valid=([txt,json,jsonc,jsonl])=>{JSON.parse(json);const errors=[];const all=parse(jsonc,errors);expect(errors).toEqual([]);expect(validAll(all),JSON.stringify(validAll.errors)).toBe(true);const docs=jsonl.trim().split('\n').map(x=>JSON.parse(x));for(const d of docs)expect(validDocument(d),JSON.stringify(validDocument.errors)).toBe(true);expect(docs).toEqual(all.documents);return {txt,json:JSON.parse(json),docs};};
const count=(s,part)=>s.split(part).length-1;
for(const edition of editions){
 const t=(name,f)=>test(`${edition}: ${name}`,async({page})=>{const failed=[];page.on('console',m=>{if(/second pass failed/.test(m.text())&&!/synthetic|did not answer/.test(m.text()))failed.push(m.text());});const net=await openEdition(page,edition);await f(page);expect(failed).toEqual([]);expect(net.unexpected).toEqual([]);if(edition==='offline')expect(net.external).toEqual([]);});
 t('a searchable page uses its own text without OCR; a logo and a table do not change the text or block',async page=>{
  await add(page,'searchable.pdf','drawing.pdf');const q=await queue(page);expect(q[0]).toMatchObject({status:'completed',method:'native_pdf_text',review:null});
  expect(q[0].text).toBe([1,2,3,4,5,6].map(i=>`Ordinary searchable sentence number ${i} of this page.`).join(' '));
  const own=q[1].text;expect(own).toContain('Cell 53');await start(page);expect((await queue(page))[1]).toMatchObject({status:'completed',method:'native_pdf_text',review:null,text:own});
 });
 t('a hybrid page gives the header one time, the scanned body and the footer, in order',async page=>{
  await add(page,'hybrid.pdf');expect((await queue(page))[0]).toMatchObject({status:'pending',method:'hybrid'});await start(page);
  const [q]=await queue(page);expect(q).toMatchObject({status:'completed',method:'hybrid',review:null});
  expect(q.text.split(/\n+/)).toEqual([HEADER,'The participant retired in the year 1998','Monthly benefit amount is 1250 dollars','SSN: 219-09-9999 on the scanned form',FOOTER]);
  await scan(page);expect(await page.evaluate(()=>pbgcPiiFindings.some(f=>f.type==='SSN'))).toBe(true);expect(await exportAll(page)).toBe(null);
  await decide(page,'redact');await page.evaluate(async()=>{await applyRedactionsToQueue();await applyRedactionsToQueue();});await scan(page);await decide(page,'retain');
  const out=await exportAll(page);const {docs,txt}=valid(out);expect(out.join('')).not.toContain('219-09');expect(out.join('')).not.toContain('9999');expect(txt).toContain('[REDACTED_SSN]');
  expect(docs[0].extractionMethod).toBe('hybrid');expect(docs[0].pages[0]).toMatchObject({structureSource:'hybrid',review:null});expect(count(docs[0].extractedText,HEADER)).toBe(1);
  expect(await page.evaluate(async()=>JSON.stringify((await db.pages.toArray()).map(({blob,...r})=>r)))).not.toContain('9999');
 });
 t('one PDF with searchable, scanned and hybrid pages is complete',async page=>{
  await add(page,'mixed.pdf');await start(page);const q=await queue(page);expect(q.map(f=>[f.status,f.method,f.review])).toEqual([['completed','native_pdf_text',null],['completed','pdf_ocr',null],['completed','hybrid',null]]);
  for(const i of [1,2])expect(q[i].text).toContain('Monthly benefit amount is 1250 dollars');expect(count(q[2].text,HEADER)).toBe(1);
  await scan(page);await decide(page,'retain');const {docs}=valid(await exportAll(page));expect(docs).toHaveLength(1);expect(docs[0]).toMatchObject({extractionMethod:'mixed',pagesNotExported:[]});
 });
 t('labels of a scanned form and typed values stay together, and the PII scan finds them',async page=>{
  await add(page,'form.pdf');await start(page);const [q]=await queue(page);expect(q.text).toMatch(/Name: Synthetic Person\s+Date of birth: 04\/12\/1951/);
  await scan(page);expect(await page.evaluate(()=>pbgcPiiFindings.map(f=>f.type))).toContain('DOB');
 });
 t('a good invisible text layer stays; a wrong one blocks the export until Force OCR',async page=>{
  page.on('dialog',d=>d.accept());await add(page,'hidden-good.pdf','hidden-wrong.pdf');await start(page);let q=await queue(page);
  expect(q[0]).toMatchObject({status:'completed',method:'native_pdf_text',review:null});expect(q[1].review).toEqual(['text_layer_differs']);expect(q[1].text).toContain('Qzx wvk');
  await scan(page);await decide(page,'retain');expect(await exportAll(page)).toBe(null);await expect(page.locator('#toastMessage')).toContainText('hidden-wrong.pdf (p. 1)');
  await page.evaluate(()=>piiAcknowledgeRisk());expect(await exportAll(page)).toBe(null);
  await page.evaluate(()=>inspectFile(fileQueue[1].id));await expect(page.locator('#pageReviewWarning')).toBeVisible();await page.locator('#forceOcrPageBtn').click();
  await expect.poll(async()=>(await queue(page))[1].method,{timeout:30000}).toBe('pdf_ocr');q=await queue(page);expect(q[1].review).toBe(null);expect(q[1].text).toContain('SSN: 219-09-9999');expect(q[1].text).not.toContain('Qzx');
  await expect(page.locator('#pageReviewWarning')).toBeHidden();expect(await page.locator('#inspectorTextarea').inputValue()).toBe(q[1].text);
  expect(await page.evaluate(()=>piiScanIsCurrent())).toBe(false);expect(await exportAll(page)).toBe(null);await scan(page);await decide(page,'retain');valid(await exportAll(page));
 });
 t('if OCR fails, the old text stays, the page is not complete and the export is blocked',async page=>{
  const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());d.accept();});
  await add(page,'hybrid.pdf','searchable.pdf');await page.evaluate(()=>{window.realWorker=Tesseract.createWorker;Tesseract.createWorker=async()=>({recognize:async()=>{throw new Error('synthetic failure');},terminate:async()=>{}});});
  await start(page);let q=await queue(page);expect(q[0]).toMatchObject({status:'error',review:['ocr_failed'],text:`${HEADER} ${FOOTER}`});
  await page.evaluate(()=>forceOcr([fileQueue[1].id]));q=await queue(page);expect(q[1].text).toContain('sentence number 6');expect(q[1].method).toBe('native_pdf_text');expect(q[1].review).toEqual(['ocr_failed']);expect(dialogs[0]).toContain('redacted');
  await scan(page);await decide(page,'retain');expect(await exportAll(page)).toBe(null);
  await page.evaluate(()=>{Tesseract.createWorker=realWorker;});await page.evaluate(()=>forceOcr(fileQueue.map(f=>f.id)));q=await queue(page);expect(q.map(f=>[f.status,f.review])).toEqual([['completed',null],['completed',null]]);expect(q[0].text).toContain('1250');
 });
 t('a blank page does not block; a page with content and no text blocks until its review; an edit cancels the review',async page=>{
  await add(page,'blank.pdf','no-text.pdf','hidden-wrong.pdf');await start(page);let q=await queue(page);expect(q[0]).toMatchObject({status:'completed',text:'',review:null});expect(q[1].review).not.toBe(null);
  await scan(page);await decide(page,'retain');expect(await exportAll(page)).toBe(null);
  const review=i=>page.evaluate(async i=>{inspectFile(fileQueue[i].id);document.getElementById('markPageReviewedBtn').click();await new Promise(r=>setTimeout(r,50));},i);
  await review(1);q=await queue(page);expect(q.map(f=>f.reviewed)).toEqual([false,true,false]);expect(await exportAll(page)).toBe(null);
  await review(2);const {docs,json}=valid(await exportAll(page));expect(docs[2].pages[0].review).toMatchObject({reasons:['text_layer_differs']});expect(docs[2].pages[0].review.reviewedAt).toMatch(/^\d{4}-/);expect(json[2].review.reasons).toEqual(['text_layer_differs']);
  await page.reload({waitUntil:'load'});await expect.poll(async()=>(await queue(page)).filter(f=>f.reviewed).length).toBe(2);
  await page.evaluate(async()=>{const f=fileQueue.find(x=>x.name.startsWith('hidden-wrong'));inspectFile(f.id);await updateInspectorText(f.text+' x');});await scan(page);await decide(page,'retain');expect(await exportAll(page)).toBe(null);
 });
 t('Force OCR after a redaction brings the value back, and the export stays blocked until a new scan',async page=>{
  page.on('dialog',d=>d.accept());await add(page,'scanned.pdf','hybrid.pdf');await start(page);await scan(page);await decide(page,'redact');await page.evaluate(async()=>{await applyRedactionsToQueue();await applyRedactionsToQueue();});await scan(page);await decide(page,'retain');valid(await exportAll(page));
  await page.evaluate(()=>forceOcr([fileQueue[1].id]));expect((await queue(page))[1].text).toContain('219-09-9999');expect(await exportAll(page)).toBe(null);await scan(page);expect(await exportAll(page)).toBe(null);
 });
 t('the inspector shows the page image, and it can be enlarged for the review',async page=>{
  await add(page,'searchable.pdf');await page.evaluate(()=>inspectFile(fileQueue[0].id));const image=page.locator('#inspectorImage');await expect(image).toBeVisible();await expect(page.locator('#inspectorDocBadge')).toBeHidden();
  await page.locator('#enlargePageBtn').click();await expect.poll(async()=>(await image.boundingBox()).width).toBeGreaterThan(900);await image.click({position:{x:50,y:50}});await expect.poll(async()=>(await image.boundingBox()).width).toBeLessThan(500);
 });
 // For each page: the value is in the text, or the page needs a review. Never neither.
 const noSilentLoss=async(page,...names)=>{await add(page,...names);await start(page);const q=await queue(page);for(const f of q)expect.soft([f.name,f.status,/219-09-9999/.test(f.text)||f.review!==null],f.text).toEqual([f.name,'completed',true]);return q;};
 t('a value on a fill-in line is read, and the line does not hide it',async page=>{
  const q=await noSilentLoss(page,'filled-lines.pdf');for(const f of q)expect(f.text).toContain('SSN');// Pages 1 and 2 have the value as an image. The browser draws the other values with its own font, thus OCR can need a review there.
  for(const f of q.slice(0,2)){expect(f.text).toMatch(/SSN: 219-09-9999 Date:/);expect(f.review).toBe(null);}
  for(const f of q)expect(count(f.text,'Ordinary searchable sentence number 1 of this page.')).toBe(1);expect(q.every(f=>count(f.text,'219-09')<=1)).toBe(true);
 });
 t('a diagonal watermark does not hide scanned text',async page=>{
  const q=await noSilentLoss(page,'watermark.pdf');expect(q[0].text).toContain('Jane Roe');expect(count(q[0].text,'CONFIDENTIAL')).toBe(1);expect(q[0].review).toBe(null);
 });
 t('vertical text, pale text and small text on a large sheet are not lost without a warning',async page=>{await noSilentLoss(page,'margin.pdf','pale.pdf','large-sheet.pdf');});
 t('rotated column headers, and text with a wrong character map on a short page, need a review',async page=>{
  await add(page,'rotated-headers.pdf','wrong-map-short.pdf');await start(page);const q=await queue(page);expect(q.map(f=>f.review)).toEqual([['content_not_read'],['text_layer_differs']]);
 });
 t('a form value that the app cannot show needs a review, also after Force OCR and a reload',async page=>{
  page.on('dialog',d=>d.accept());await add(page,'form-value.pdf','filled-lines.pdf');const shown=async()=>(await queue(page)).filter(f=>(f.review||[]).includes('form_value_not_shown')).map(f=>f.name);
  expect(await shown()).toEqual(['form-value.pdf (p. 1)']);await page.reload({waitUntil:'load'});await expect.poll(shown).toEqual(['form-value.pdf (p. 1)']);
  await start(page);expect(await shown()).toEqual(['form-value.pdf (p. 1)']);expect((await queue(page)).find(f=>f.name==='filled-lines.pdf (p. 1)').text).toContain('219-09-9999');await page.evaluate(()=>forceOcr([fileQueue.find(f=>f.name.startsWith('form-value')).id]));expect(await shown()).toEqual(['form-value.pdf (p. 1)']);
  await scan(page);await decide(page,'retain');expect(await exportAll(page)).toBe(null);
 });
 t('a PDF font with a wrong character map needs a review, and Force OCR reads the visible text',async page=>{
  page.on('dialog',d=>d.accept());await add(page,'wrong-map.pdf');await start(page);expect((await queue(page))[0].review).toContain('text_layer_differs');
  await page.evaluate(()=>forceOcr([fileQueue[0].id]));const [q]=await queue(page);expect(q.review).toBe(null);expect(q.text).toContain('219-09-9999');
 });
 t('a page that waits for OCR, or that was stopped, blocks all exports',async page=>{
  await add(page,'hybrid.pdf','searchable.pdf');await scan(page);await decide(page,'retain');expect(await exportAll(page)).toBe(null);await expect(page.locator('#toastMessage')).toContainText('hybrid.pdf (p. 1)');
  await page.evaluate(()=>piiAcknowledgeRisk());expect(await exportAll(page)).toBe(null);
  // Stop during OCR: the page waits again and the next start reads it.
  await page.evaluate(()=>{window.realWorker=Tesseract.createWorker;Tesseract.createWorker=async()=>{let stop;return {recognize:()=>new Promise((_,reject)=>{stop=reject;window.reading=true;}),terminate:async()=>{if(stop)stop(new Error('stopped'));}};};startBatchOCR();});
  await page.waitForFunction(()=>window.reading);await page.evaluate(()=>stopBatchOCR());await page.waitForTimeout(300);expect((await queue(page))[0]).toMatchObject({status:'pending',review:null});expect(await exportAll(page)).toBe(null);
  await page.evaluate(()=>{Tesseract.createWorker=realWorker;});await start(page);expect((await queue(page))[0]).toMatchObject({status:'completed',review:null});await scan(page);await decide(page,'retain');valid(await exportAll(page));
 });
 t('a value on printed placeholder text, and a tilted stamp, need a review',async page=>{
  await add(page,'placeholders.pdf','tilted-stamps.pdf');await start(page);for(const f of await queue(page))expect.soft([f.name,f.review!==null||/219.09.9999/.test(f.text)],f.text.slice(-120)).toEqual([f.name,true]);
 });
 t('short isolated dark or vertical text, and a very short page with a wrong character map, need a review',async page=>{
  await add(page,'short-isolated.pdf','wrong-map-tiny.pdf');await start(page);for(const f of await queue(page))expect.soft([f.name,f.review!==null],f.text.slice(-60)).toEqual([f.name,true]);
 });
 t('framed tilted stamps, and labels with a mid-tone background or upside down, need a review',async page=>{
  await add(page,'framed-stamps.pdf','tone-labels.pdf');await start(page);for(const f of await queue(page))expect.soft([f.name,f.review!==null||/RECEIVED|COPY|219-09-9999|Total|4031/.test(f.text)],f.text.slice(-60)).toEqual([f.name,true]);
 });
 t('if the second pass fails or does not answer, the text stays, the page needs a review, and the next page is read',async page=>{
  // After a hang, this worker does not answer again. Only a new worker can read the next page.
  await page.evaluate(()=>{const make=createOcrWorker;createOcrWorker=async()=>{const w=await make(),read=w.recognize.bind(w);let dead=false;w.recognize=x=>{if(dead)return new Promise(()=>{});if(!(x instanceof HTMLCanvasElement))return read(x);if(mode==='fail')return Promise.reject(new Error('synthetic'));dead=true;return new Promise(()=>{});};return w;};OCR_LIMITS.second=1500;});
  for(const mode of ['fail','hang']){await page.evaluate(m=>{window.mode=m;fileQueue=[];},mode);await add(page,'short-isolated.pdf','scanned.pdf');await page.evaluate(()=>{fileQueue.splice(1,3);});await Promise.race([start(page),new Promise((_,r)=>setTimeout(()=>r(new Error('the next page waits')),25000))]);
   const q=await queue(page);expect(q.map(f=>f.status)).toEqual(['completed','completed']);expect(q[0].review).toEqual(['content_not_read']);expect(q[0].text).toContain('amount of the benefit');expect(q[1].text).toContain('24680');}
 });
 t('a page where OCR does not answer fails after a limit, and the next page is read',async page=>{
  await add(page,'hybrid.pdf','scanned.pdf');await page.evaluate(()=>{OCR_LIMITS.first=8000;let n=0;const make=createOcrWorker;createOcrWorker=async()=>{const w=await make();if(!n++)w.recognize=()=>new Promise(()=>{});return w;};});
  await Promise.race([start(page),new Promise((_,r)=>setTimeout(()=>r(new Error('the app still waits')),30000))]);const q=await queue(page);expect(q.map(f=>[f.status,f.review])).toEqual([['error',['ocr_failed']],['completed',null]]);expect(q[1].text).toContain('24680');
 });
 t('a small label beside two complex graphics is not lost without a warning',async page=>{
  await add(page,'two-codes.pdf');await page.evaluate(()=>{window.calls=0;const make=createOcrWorker;createOcrWorker=async()=>{const w=await make(),read=w.recognize.bind(w);w.recognize=x=>{calls++;return read(x);};return w;};});await start(page);const [f]=await queue(page);expect(f.review).toContain('content_not_read');
  // If no call of the second pass is permitted, the page also needs a review.
  await page.evaluate(()=>{OCR_LIMITS.calls=0;fileQueue=[];});await add(page,'short-isolated.pdf');await page.evaluate(()=>{fileQueue.length=1;});await start(page);expect((await queue(page))[0].review).toEqual(['content_not_read']);
 });
 t('an empty form field on native text, and a logo, cause no review',async page=>{
  await add(page,'empty-field.pdf','drawing.pdf');await start(page);expect((await queue(page)).map(f=>[f.status,f.review])).toEqual([['completed',null],['completed',null]]);
 });
 t('Stop and a quick Start read all pages and leave no OCR worker',async page=>{
  await page.evaluate(()=>{window.workers=0;const make=createOcrWorker;createOcrWorker=async()=>{const w=await make();workers++;const end=w.terminate.bind(w);let ended=false;w.terminate=async()=>{if(!ended){ended=true;workers--;}return end();};return w;};
   // Stop after the recognition of the first page, and start again at once.
   const pixels=imagePixels;let first=true;imagePixels=async item=>{if(first){first=false;setTimeout(()=>{stopBatchOCR();setTimeout(()=>{window.again=startBatchOCR();},window.gap);},0);}return pixels(item);};window.firstAgain=()=>{first=true;window.again=null;};});
  for(const gap of [0,50]){
   await page.evaluate(()=>{fileQueue=[];});await add(page,'scanned.pdf','hybrid.pdf','form.pdf');await page.evaluate(async gap=>{window.gap=gap;firstAgain();startBatchOCR();while(!again)await new Promise(r=>setTimeout(r,10));await again;},gap);
   await expect.poll(async()=>page.evaluate(()=>isProcessing||fileQueue.some(f=>f.status==='processing'))).toBe(false);const q=await queue(page);expect(q.map(f=>f.status)).toEqual(['completed','completed','completed']);
   expect(q[0].text).toContain('24680');expect(q[1].text).toContain('219-09-9999');expect(q[2].text).toContain('Date of birth');await expect.poll(()=>page.evaluate(()=>workers)).toBe(0);
  }
 });
 t('a reviewed page is in the export, also if OCR failed',async page=>{
  await add(page,'scanned.pdf','searchable.pdf');await page.evaluate(()=>{Tesseract.createWorker=async()=>({recognize:async()=>{throw new Error('synthetic failure');},terminate:async()=>{}});});await start(page);
  await scan(page);await decide(page,'retain');expect(await exportAll(page)).toBe(null);await page.evaluate(async()=>{inspectFile(fileQueue[0].id);await markPageReviewed();});await scan(page);await decide(page,'retain');
  const {docs}=valid(await exportAll(page));expect(docs.map(d=>d.name)).toContain('scanned.pdf');expect(docs[0].pages[0].review.reasons).toContain('ocr_failed');
 });
 t('a damaged OCR file gives an error and does not stop the app',async page=>{
  await add(page,'scanned.pdf');await page.evaluate(()=>{const real=Tesseract.createWorker;Tesseract.createWorker=(lang,mode,options)=>real(lang,mode,{...options,workerBlobURL:false,workerPath:URL.createObjectURL(new Blob([`onmessage=e=>{const {jobId,workerId,action}=e.data;postMessage({jobId,workerId,action,status:action==='load'?'reject':'resolve',data:'synthetic damaged file'});}`]))});});
  await Promise.race([start(page),new Promise((_,r)=>setTimeout(()=>r(new Error('the app still waits')),15000))]);await expect(page.locator('#toastMessage')).toContainText('did not start');expect((await queue(page))[0].status).toBe('pending');expect(await exportAll(page)).toBe(null);
 });
 t('a dismissed Force OCR changes nothing; a page from an older version needs a review',async page=>{
  page.on('dialog',d=>d.dismiss());await add(page,'searchable.pdf');const before=await queue(page);await page.evaluate(()=>forceOcr([fileQueue[0].id]));expect(await queue(page)).toEqual(before);
  await page.evaluate(async()=>{const [r]=await db.pages.toArray();delete r.pageChecked;delete r.review;await db.pages.put(r);});await page.reload({waitUntil:'load'});await expect.poll(async()=>(await queue(page))[0]?.review).toEqual(['older_version']);
  await scan(page);expect(await exportAll(page)).toBe(null);
 });
}
