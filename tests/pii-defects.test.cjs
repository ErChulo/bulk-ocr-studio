const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const engine=fs.readFileSync('src/pii-engine.js','utf8');
const editions=['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html'];
function sandbox(){
  let downloaded, messages=[];
  const c=vm.createContext({fileQueue:[],console:{error(){},log(){}},Blob,Date, setTimeout: f=>{f();return 1;}, clearTimeout(){},
    document:{getElementById(){return null;},createElement(){return {click(){}};},body:{appendChild(){},removeChild(){}}},
    URL:{createObjectURL(b){downloaded=b;return 'blob:synthetic';},revokeObjectURL(){}},
    showToast(t){messages.push(t);},getFormattedTimestamp(){return 'test';},db:{pages:{update:async()=>{}},meta:{get:async()=>({}),put:async()=>{}}},
    activeInspectorId:null,activeLowConfWords:[],renderResultsGrid(){},updateTokenEstimate(){},updateQueueUI(){},toggleModal(){},showLoadingSpinner(){},hideLoadingSpinner(){}});
  vm.runInContext(engine,c);
  return {c,run:s=>vm.runInContext(s,c),messages,blob:()=>downloaded};
}
const resolved=(match,action='redact',type='ID')=>({match,action,type,status:'resolved'});
test('D1 union of nested, repeated and partially overlapping matches; erase wins',()=>{
 const {c}=sandbox();
 assert.equal(c.redactReviewedText('SSN 123456789; SSN 123456789',[resolved('123456789'),resolved('123456789','erase'),resolved('SSN 123456789')]),'[ERASED]; [ERASED]');
 assert.equal(c.redactReviewedText('abcdef',[resolved('abcd'),resolved('cdef')]),'[REDACTED_ID]');
 assert.throws(()=>c.redactReviewedText('safe',[resolved('missing')]),/stale/i);
});
test('D1 stale second document does not write or mutate first; user sees error',async()=>{
 const {c,run,messages}=sandbox();let writes=0;
 c.fileQueue=[{id:'a',text:'synthetic 123456789'},{id:'b',text:'safe'}];
 c.db.pages.update=async()=>{writes++};
 run("pbgcPiiFindings=[{fileId:'a',match:'123456789',type:'SSN',status:'resolved',action:'redact'},{fileId:'b',match:'missing',type:'SSN',status:'resolved',action:'redact'}]; piiScanState='done';piiScanFingerprint=currentPiiFingerprint();piiConfirmingApply={at:Date.now()}");
 await c.applyRedactionsToQueue();
 assert.equal(writes,0);assert.equal(c.fileQueue[0].text,'synthetic 123456789');assert(messages.some(m=>/stale/i.test(m)));
});
test('D2 detector compilation failure fails scan and blocks export',async()=>{
 const {c,run}=sandbox();c.fileQueue=[{id:'d',name:'test',text:'Synthetic text'}];
 run("pbgcPatterns.push({type:'SYNTHETIC_BAD',pattern:'[',flags:'g'});");
 await c.runPbgcPiiScan();
 assert.equal(run('piiScanState'),'scan_failed');assert.equal(c.piiExportBlocked(),true);
});
test('D3 JSON exports count only in both editions',async()=>{
 for(const edition of editions){
  const {c,run,blob}=sandbox();c.fileQueue=[{id:'d',name:'synthetic',text:'clean',lowConfidenceWords:[{text:'SYNTHETIC-SECRET'}]}];
  run("piiScanState='done';piiScanFingerprint=currentPiiFingerprint()");
  const html=fs.readFileSync(edition,'utf8');
  const code=html.slice(html.indexOf('        function exportAsJson()'),html.indexOf('        // Generate JSONC string'));
  vm.runInContext(code,c);c.exportAsJson();
  const result=JSON.parse(await blob().text());
  assert.equal(result[0].lowConfidenceWordsCount,1);assert(!Object.hasOwn(result[0],'lowConfidenceWords'));
 }
});
test('D4 SSN and DOB variants; reject invalid SSN groups and dates without birth context',()=>{
 const {c}=sandbox();
 const findings=text=>{c.fileQueue=[{id:'d',name:'test',text}];return c.scanPbgcCorpus().findings;};
 for(const t of ['SSN 123.45.6789','SSN: 123 - 45 - 6789']) assert(findings(t).some(f=>f.type==='SSN'),t);
 for(const t of ['born 01/02/1960','DOB 1960-01-02']) assert(findings(t).some(f=>f.type==='DOB'),t);
 for(const t of ['000.45.6789','666 - 45 - 6789','999.45.6789','123.00.6789','123.45.0000','123.45-6789','x 1960-01-02','DOB 1960-13-02','born 00/02/1960']) assert(!findings(t).some(f=>f.type==='SSN'||f.type==='DOB'),t);
});
test('D5 scan metadata even with empty text and invalidate scan on metadata changes',()=>{
 const {c}=sandbox();c.fileQueue=[{id:'d',name:'SSN 123.45.6789',path:'archive/SSN 234.56.7890',sourceFilename:'SSN 345.67.8901',text:''}];
 const findings=c.scanPbgcCorpus().findings;
 for(const field of ['name','path','sourceFilename']) assert(findings.some(f=>f.field===field&&f.type==='SSN'),field);
 for(const field of ['name','path','sourceFilename']){const old=c.fileQueue[0][field],fp=c.currentPiiFingerprint();c.fileQueue[0][field]+=' changed';assert.notEqual(c.currentPiiFingerprint(),fp,field);c.fileQueue[0][field]=old;}
});
test('D6 CSV uses documentReference and omits raw filename or id',async()=>{
 const {c,run,blob}=sandbox();c.fileQueue=[{id:'d',name:'private-name',text:'SSN 123456789'}];run("pbgcPiiFindings=scanPbgcCorpus().findings.map(f=>({...f,status:'resolved',action:'retain'}));piiScanState='done';piiScanFingerprint=currentPiiFingerprint()");
 c.exportPiiComplianceReportCsv();const csv=await blob().text();assert(csv.includes('"documentReference"'));assert(csv.includes('"document-1"'));assert(!csv.includes('"fileId"'));assert(!csv.includes('private-name'));
});
test('D7 modal accurately describes ZIP gate and confirmation rechecks gate',()=>{
 const modal=fs.readFileSync('src/pii-modal.html','utf8');assert(!modal.includes('Encrypted ZIP export remains available'));assert.match(modal,/including encrypted ZIP/i);
 for(const edition of editions){const html=fs.readFileSync(edition,'utf8');assert.match(html,/async function confirmAndGenerateProtectedZip\(\)\s*\{\s*if \(!piiExportGuard\(\)\) return;/);}
});
test('D1/D3/D5 all fields staged together; storage rejection leaves memory unchanged; success clears words',async()=>{
 const {c,run,messages}=sandbox();
 c.fileQueue=[{id:'a',name:'SSN 123456789',path:'SSN 234567890',sourceFilename:'SSN 345678901',text:'account 123456789',lowConfidenceWords:[{text:'123456789'}]},
              {id:'b',name:'clean',text:'SSN 456789012',lowConfidenceWords:[{text:'456789012'}]}];
 const before=JSON.stringify(c.fileQueue);
 run("pbgcPiiFindings=scanPbgcCorpus().findings.map(f=>({...f,status:'resolved',action:'redact'}));piiScanState='done';piiScanFingerprint=currentPiiFingerprint();piiConfirmingApply={at:Date.now()}");
 let staged;
 c.commitPiiRedactions=async changes=>{staged=changes;throw Error('synthetic transaction failure');};
 await c.applyRedactionsToQueue();
 assert.equal(JSON.stringify(c.fileQueue),before);assert.equal(staged.length,2);assert(messages.some(m=>m.includes('synthetic transaction failure')));
 assert.equal(c.piiExportBlocked(),true);
 for(const n of ['name','path','sourceFilename','text'])assert(staged[0].patch[n].includes('[REDACTED_'),n);
 assert.equal(staged[0].patch.lowConfidenceWords.length,0);
 c.commitPiiRedactions=async()=>{};
 run("piiScanState='done';piiScanFingerprint=currentPiiFingerprint();piiConfirmingApply={at:Date.now()}");
 await c.applyRedactionsToQueue();
 assert(c.fileQueue.every(d=>d.lowConfidenceWords.length===0));
 for(const n of ['name','path','sourceFilename','text'])assert(c.fileQueue[0][n].includes('[REDACTED_'),n);
 assert.equal(c.piiExportBlocked(),true,'rescan required after commit');
});
