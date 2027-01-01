// The corpus fingerprint is a SHA-256 hash. Only a changed document is hashed again.
const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const sha=s=>crypto.createHash('sha256').update(Buffer.from(s,'utf16le')).digest('hex');
const fields=['id','name','path','sourceFilename','relativePath','type','error','text'];
const expected=docs=>sha(['pbgc-pii-detectors-v3',...docs.map(d=>sha(JSON.stringify(fields.map(f=>String(d[f]??'')))))].join('\n'));
const doc=(i,text=`Synthetic text ${i}`)=>({id:`d${i}`,name:`n${i}.txt`,path:`p/n${i}.txt`,sourceFilename:`n${i}.txt`,relativePath:`r${i}`,type:'text/plain',error:null,text});
for(const edition of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']){
 const html=fs.readFileSync(edition,'utf8');
 const engine=html.slice(html.indexOf('        // PBGC PII Detector & Redaction Engine'),html.indexOf('        // State management'));
 const load=docs=>{
  const c=vm.createContext({fileQueue:docs,console:{error(){},warn(){},log(){}},setTimeout:f=>{f();return 1;},clearTimeout(){},document:{getElementById:()=>null},
   showToast(){},db:{meta:{get:async()=>({}),put:async()=>{}}},openNativeDB:async()=>null,activeInspectorId:null,activeLowConfWords:[],
   renderResultsGrid(){},updateTokenEstimate(){},updateQueueUI(){},toggleModal(){},showLoadingSpinner(){},hideLoadingSpinner(){}});
  vm.runInContext(engine,c);return {c,run:s=>vm.runInContext(s,c),hashed:()=>vm.runInContext('currentPiiFingerprint.cache.hashed',c)};
 };
 test(`${edition}: equals SHA-256 of node:crypto at block boundaries and for Unicode`,()=>{
  for(const text of ['','a','Ω 空 😀 "q" \\ \n','\ud800 lone','\u0000',...Array.from({length:70},(_,n)=>'x'.repeat(n)),'y'.repeat(200000)]){
   const docs=[doc(1,text),doc(2)];const fp=load(docs).c.currentPiiFingerprint();assert.match(fp,/^[0-9a-f]{64}$/);assert.equal(fp,expected(docs));
  }
  assert.equal(load([]).c.currentPiiFingerprint(),expected([]));assert.equal(load(null).c.currentPiiFingerprint(),expected([]));
 });
 test(`${edition}: hash again only when a document changes`,()=>{
  const docs=Array.from({length:50},(_,i)=>doc(i));const {c,hashed}=load(docs);
  const first=c.currentPiiFingerprint();assert.equal(hashed(),50);
  for(let i=0;i<20;i++)assert.equal(c.currentPiiFingerprint(),first);assert.equal(hashed(),50);
  docs[7].text+=' changed';const second=c.currentPiiFingerprint();assert.notEqual(second,first);assert.equal(hashed(),51);assert.equal(second,expected(docs));
  docs[8].status='completed';docs[8].lowConfidenceWords=[];assert.equal(c.currentPiiFingerprint(),second);assert.equal(hashed(),51);
 });
 test(`${edition}: each scanned field, add, delete, reorder and replace close the gate`,()=>{
  const docs=[doc(1),doc(2)];const {c,run}=load(docs);
  const scanned=()=>run("piiScanState='done';pbgcPiiFindings=[];piiScanFingerprint=currentPiiFingerprint()");
  for(const field of fields){scanned();assert.equal(c.piiExportBlocked(),false);const old=docs[0][field];docs[0][field]=(old??'')+'!';assert.equal(c.piiExportBlocked(),true,field);docs[0][field]=old;assert.equal(c.piiExportBlocked(),false,`${field} restored`);}
  const changes={add:()=>docs.push(doc(3)),delete:()=>docs.pop(),reorder:()=>docs.reverse(),move:()=>{[docs[0].text,docs[1].text]=[docs[1].text,docs[0].text];},replace:()=>{docs[0]={...docs[0],text:'other'};},shift:()=>{docs[0].name='ab';docs[0].path='c';scanned();docs[0].name='a';docs[0].path='bc';}};
  for(const [name,change] of Object.entries(changes)){scanned();assert.equal(c.piiExportBlocked(),false);change();assert.equal(c.piiExportBlocked(),true,name);}
  scanned();c.fileQueue=docs.map(d=>({...d}));assert.equal(c.piiExportBlocked(),false,'equal content gives an equal fingerprint');
 });
 test(`${edition}: neither fingerprint nor cache keeps redacted text`,async()=>{
  const docs=[{...doc(1),text:'SSN 123-45-6789'}];const {c,run}=load(docs);
  run("pbgcPiiFindings=scanPbgcCorpus().findings.map(f=>({...f,status:'resolved',action:'redact'}));piiScanState='done';piiScanFingerprint=currentPiiFingerprint();piiConfirmingApply={at:Date.now()}");
  assert.doesNotMatch(run('piiScanFingerprint'),/123-45-6789/);assert.ok(run('currentPiiFingerprint.cache'));
  await c.applyRedactionsToQueue();assert.equal(docs[0].text,'SSN [REDACTED_SSN]');assert.equal(run('currentPiiFingerprint.cache'),null);assert.equal(c.piiExportBlocked(),true);
 });
}
