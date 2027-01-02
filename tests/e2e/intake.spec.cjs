// No file is lost without a message, and a correction changes only the selected word.
const {test,expect}=require('@playwright/test');const fs=require('node:fs');const path=require('node:path');const {editions,openEdition}=require('./editions.cjs');
const pdf=fs.readFileSync('tests/fixtures/two-page.pdf'),png=fs.readFileSync('tests/fixtures/image.png');
const queue=page=>page.evaluate(()=>fileQueue.map(f=>({name:f.name,path:f.path,page:f.pageNumber||null,sourceId:f.sourceId})));
const toast=page=>page.locator('#toastMessage');
for(const edition of editions){
 test(`${edition}: equal file names in different folders all load; the same file is skipped with a message`,async({page},info)=>{
  const net=await openEdition(page,edition);const root=info.outputPath('batch');
  for(const dir of ['a','b']){fs.mkdirSync(path.join(root,dir),{recursive:true});fs.writeFileSync(path.join(root,dir,'scan.pdf'),pdf);fs.writeFileSync(path.join(root,dir,'scan.png'),png);fs.writeFileSync(path.join(root,dir,'note.txt'),'same text');}
  await page.locator('#folderInput').setInputFiles(root);
  await expect(toast(page)).toContainText('Added 8 items');
  const first=await queue(page);
  expect(first.map(f=>`${f.path}#${f.page}`).sort()).toEqual(['a','b'].flatMap(d=>[`batch/${d}/note.txt#null`,`batch/${d}/scan.pdf#1`,`batch/${d}/scan.pdf#2`,`batch/${d}/scan.png#null`]).sort());
  for(const f of first)expect(f.sourceId).toBeTruthy();
  expect(new Set(first.map(f=>f.sourceId)).size).toBe(6);
  const again=async()=>{
   await page.evaluate(()=>{document.getElementById('toastMessage').textContent='';});
   await page.locator('#folderInput').setInputFiles(root);
   await expect(toast(page)).toContainText('6 file(s) skipped (already in the queue)');await expect(toast(page)).toContainText(/batch\/[ab]\/(scan|note)\./);
   expect(await queue(page)).toEqual(first.length===8?expect.arrayContaining(first):first);expect((await queue(page)).length).toBe(8);
  };
  await again();
  await page.reload({waitUntil:'load'});await expect.poll(()=>page.evaluate(()=>fileQueue.length)).toBe(8);
  const sort=a=>[...a].sort((x,y)=>(x.path+x.page).localeCompare(y.path+y.page));
  expect(sort(await queue(page))).toEqual(sort(first));
  await again();expect(net.unexpected).toEqual([]);
 });
 test(`${edition}: an incomplete PDF is completed, not skipped; a new version of a file loads`,async({page})=>{
  await openEdition(page,edition);
  const file={name:'scan.pdf',mimeType:'application/pdf',buffer:pdf};
  const add=f=>page.evaluate(async({bytes,name,when})=>{await processIncomingFiles([new File([new Uint8Array(bytes)],name,{type:name.endsWith('pdf')?'application/pdf':'image/png',lastModified:when})]);},{bytes:[...f.buffer],name:f.name,when:f.when||1000});
  await add(file);await page.evaluate(()=>{fileQueue.pop();});expect((await queue(page)).map(f=>f.page)).toEqual([1]);
  await add(file);let q=await queue(page);expect(q.map(f=>f.page)).toEqual([1,2]);expect(q[0].sourceId).toBe(q[1].sourceId);
  await add({...file,when:2000});q=await queue(page);expect(q).toHaveLength(4);expect(new Set(q.map(f=>f.sourceId)).size).toBe(2);
 });
 test(`${edition}: a file that fails is named in the result message`,async({page})=>{
  await openEdition(page,edition);
  await page.locator('#fileInput').setInputFiles([{name:'bad.docx',mimeType:'',buffer:Buffer.from('not a document')},{name:'good.txt',mimeType:'text/plain',buffer:Buffer.from('text')}]);
  await expect(toast(page)).toContainText('Added 1 items');await expect(toast(page)).toContainText('1 file(s) failed: bad.docx');
 });
 test(`${edition}: a dropped folder gives all files, not only the first 100`,async({page})=>{
  await openEdition(page,edition);
  const result=await page.evaluate(async()=>{
   const file=(dir,i)=>({isFile:true,fullPath:`/drop/${dir}/scan.txt`,file:ok=>ok(new File(['x'+i],'scan.txt',{type:'text/plain',lastModified:1}))});
   const entries=Array.from({length:250},(_,i)=>file('d'+i,i));
   const folder={isDirectory:true,createReader:()=>({readEntries:ok=>setTimeout(()=>ok(entries.splice(0,100)),0)})};
   const files=[];await traverseFileTreeAsync(folder,files);const found=files.length;await processIncomingFiles(files.slice(0,3));
   return {found,paths:fileQueue.map(f=>f.path)};
  });
  expect(result).toEqual({found:250,paths:['drop/d0/scan.txt','drop/d1/scan.txt','drop/d2/scan.txt']});
 });
 test(`${edition}: a drop of two folders and a file loads all of them`,async({page})=>{
  await openEdition(page,edition);
  await page.evaluate(async()=>{
   let live=true;const make=name=>new File([name],name,{type:'text/plain',lastModified:1});
   const fileEntry=(fullPath,name)=>({isFile:true,fullPath,file:ok=>setTimeout(()=>ok(make(name)),0)});
   const folder=dir=>{const list=[fileEntry(`/${dir}/scan.txt`,'scan.txt')];return {isDirectory:true,createReader:()=>({readEntries:ok=>setTimeout(()=>ok(list.splice(0)),0)})};};
   const entries=[folder('a'),folder('b'),fileEntry('/top.txt','top.txt')];
   // As in the browser: the drop data is readable only during the event, and `files` has folders as unsupported files.
   const items=entries.map(x=>({webkitGetAsEntry:()=>live?x:null}));
   const done=handleDrop({preventDefault(){},stopPropagation(){},dataTransfer:{items,files:[new File([],'a'),new File([],'b'),make('top.txt')]}});
   live=false;await done;
  });
  await expect.poll(()=>page.evaluate(()=>fileQueue.map(f=>f.path))).toEqual(['a/scan.txt','b/scan.txt','top.txt']);
 });
 test(`${edition}: redaction removes a secret file path from the queue and the stored record`,async({page})=>{
  await openEdition(page,edition);
  await page.evaluate(async()=>{const f=new File(['text'],'SSN 234-56-7890.txt',{type:'text/plain'});await processIncomingFiles([f]);await runPbgcPiiScan();for(const x of [...pbgcPiiFindings])await updateFindingAction(x.id,'redact');await applyRedactionsToQueue();await applyRedactionsToQueue();});
  const all=await page.evaluate(async()=>JSON.stringify([fileQueue,await db.pages.toArray()]));
  expect(all).toContain('[REDACTED_SSN]');expect(all).not.toContain('234-56-7890');
 });
 const wizard=async(page,text,words)=>page.evaluate(async({text,words})=>{
  fileQueue=[{id:'w',name:'w.png',path:'w.png',type:'image/png',status:'completed',size:1,text,lowConfidenceWords:words}];await db.pages.put({...fileQueue[0]});updateQueueUI();inspectFile('w');openLowConfWizardForActiveItem();},{text,words});
 const accept=async(page,value)=>{if(value!==undefined)await page.locator('#lowConfInput').fill(value);await page.evaluate(()=>acceptLowConfWord());};
 const state=page=>page.evaluate(async()=>{await new Promise(r=>setTimeout(r,50));const row=(await db.pages.toArray())[0];const f=fileQueue[0];return {text:f.text,left:f.lowConfidenceWords.map(w=>w.text),saved:row.text===f.text&&JSON.stringify(row.lowConfidenceWords)===JSON.stringify(f.lowConfidenceWords),open:!document.getElementById('lowConfModal').classList.contains('hidden')};});
 const w=(text,start)=>({text,confidence:40,...(start===undefined?{}:{start})});
 test(`${edition}: the wizard shows each word one time; accept and skip`,async({page})=>{
  await openEdition(page,edition);await wizard(page,'aa bb cc dd',[w('aa',0),w('bb',3),w('cc',6),w('dd',9)]);
  const seen=[];const next=async f=>{seen.push(await page.locator('#lowConfWordDisplay').textContent()+'|'+await page.locator('#lowConfCounter').textContent());await f();};
  await next(()=>accept(page,'LONGER'));await next(()=>accept(page));await next(()=>page.evaluate(()=>skipLowConfWord()));await next(()=>accept(page,'D'));
  expect(seen).toEqual(['aa|Word 1 of 4','bb|Word 2 of 4','cc|Word 3 of 4','dd|Word 4 of 4']);
  expect(await state(page)).toEqual({text:'LONGER bb cc D',left:['cc'],saved:true,open:false});
 });
 test(`${edition}: a correction changes one occurrence only, also after an edit`,async({page})=>{
  await openEdition(page,edition);await wizard(page,'5 5 5 total 5',[w('5',2),w('5',12)]);
  await accept(page,'$&S');expect((await state(page)).text).toBe('5 $&S 5 total 5');
  await page.evaluate(()=>updateInspectorText('Page '+fileQueue[0].text));
  await accept(page,'6');expect(await state(page)).toMatchObject({text:'Page 5 $&S 5 total 6',left:[],saved:true});
 });
 test(`${edition}: an uncertain position changes nothing and keeps the flag`,async({page})=>{
  await openEdition(page,edition);await wizard(page,'5 5 one',[w('5'),w('one')]);
  await accept(page,'S');await expect(toast(page)).toContainText('Not changed');expect(await state(page)).toMatchObject({text:'5 5 one',left:['5','one']});
  await accept(page,'two');expect(await state(page)).toMatchObject({text:'5 5 two',left:['5'],saved:true});
  await wizard(page,'5 5 one',[w('5')]);await accept(page);expect(await state(page)).toMatchObject({text:'5 5 one',left:[]});
  for(const start of [3,undefined]){await wizard(page,'ab 5 cd',[w('5',start)]);await page.evaluate(()=>updateInspectorText('ab 7 cd 5'));await accept(page,'S');expect((await state(page)).text).toBe('ab 7 cd 5');}
 });
 test(`${edition}: OCR stores the exact position of each low-confidence word`,async({page})=>{
  await openEdition(page,edition);
  const out=await page.evaluate(async()=>{
   const c=document.createElement('canvas');c.width=900;c.height=260;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,900,260);g.fillStyle='#777';g.font='15px serif';g.filter='blur(1.1px)';
   for(let i=0;i<5;i++)g.fillText(`Row ${i} 5 S 5 8 B amount 1,204.5${i} lI1 O0 5 rn m`,12.3,30+i*44);
   const blob=await new Promise(r=>c.toBlob(r,'image/png'));await processIncomingFiles([new File([blob],'noise.png',{type:'image/png'})]);await startBatchOCR();
   const f=fileQueue[0];return {text:f.text,words:f.lowConfidenceWords.map(({text,start})=>({text,start}))};});
  expect(out.words.length).toBeGreaterThan(3);let last=-1;
  for(const x of out.words){expect(Number.isInteger(x.start)).toBe(true);expect(out.text.slice(x.start,x.start+x.text.length)).toBe(x.text);expect(x.start).toBeGreaterThan(last);last=x.start;}
 });
 for(const failure of ['storage blocked','storage full'])test(`${edition}: ${failure}: all files load in memory, with a warning, and can be exported`,async({page})=>{
  await openEdition(page,edition);
  await page.evaluate(f=>{if(f==='storage blocked')IDBFactory.prototype.open=()=>{throw new DOMException('denied','SecurityError');};else IDBObjectStore.prototype.put=()=>{throw new DOMException('full','QuotaExceededError');};},failure);
  const text=Buffer.from('synthetic text');const files=[...['a','b','c'].map(n=>({name:n+'.png',mimeType:'image/png',buffer:png})),{name:'two.pdf',mimeType:'application/pdf',buffer:pdf},{name:'t.txt',mimeType:'text/plain',buffer:text},{name:'t.csv',mimeType:'text/csv',buffer:Buffer.from('a,b\n1,2')},...['sample.docx','sample.xlsx'].map(n=>({name:n,mimeType:'',buffer:fs.readFileSync('tests/fixtures/'+n)}))];
  await page.locator('#fileInput').setInputFiles(files);await expect(page.locator('#toastMessage')).toContainText('9 item(s) are in memory only');await expect(page.locator('#toastMessage')).not.toContainText('IndexedDB');await expect(page.locator('#toastMessage')).not.toContainText('failed');
  expect(await page.evaluate(()=>fileQueue.length)).toBe(9);await expect(page.locator('#loadingModal')).toBeHidden();
  await page.evaluate(()=>startBatchOCR());expect(await page.evaluate(()=>fileQueue.map(f=>f.status))).toEqual(Array(9).fill('completed'));
  await page.evaluate(async()=>{await runPbgcPiiScan();for(const f of [...pbgcPiiFindings])await updateFindingAction(f.id,'retain');});expect(await page.evaluate(()=>piiExportBlocked())).toBe(false);
 });
 test(`${edition}: an earlier message does not hide a later long message`,async({page})=>{
  await openEdition(page,edition);await page.evaluate(()=>{showToast('short');setTimeout(()=>showToast('w '.repeat(60)),1500);});await page.waitForTimeout(4200);
  expect(await page.locator('#toast').evaluate(e=>e.classList.contains('opacity-0'))).toBe(false);
 });
 test(`${edition}: items that are in memory only stay after Load Saved Batch, and can be redacted if storage is full`,async({page})=>{
  await openEdition(page,edition);await page.evaluate(async()=>{await processIncomingFiles([new File(['stored'],'a.txt')]);window.realPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=()=>{throw new DOMException('full','QuotaExceededError');};await processIncomingFiles([new File(['SSN: 219-09-9999'],'b.txt')]);await loadBatchFromDB();});
  expect((await queue(page)).map(f=>f.name)).toEqual(['a.txt','b.txt']);
  await page.evaluate(async()=>{await runPbgcPiiScan();await piiBulkResolve();await applyRedactionsToQueue();await applyRedactionsToQueue();});
  expect(await page.evaluate(()=>fileQueue[1].text)).toBe('SSN: [REDACTED_SSN]');await expect(toast(page)).toContainText('in memory only');
 });
}
