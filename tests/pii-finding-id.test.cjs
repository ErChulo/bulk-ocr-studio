// Finding IDs: two findings cannot share a review decision, also with saved records of older versions. In both editions.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const js=x=>JSON.parse(JSON.stringify(x));
// The hash of the versions before v1.11.0 (32 bits), and two values with the same hash.
const oldHash=s=>{let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h)^s.charCodeAt(i);return (h>>>0).toString(36);};
const one=['file_iacwj0','text','SSN','484-54-8888',1884],two=['file_ge2bc3','text','SSN','331-61-8150',1131];
for(const edition of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']){
 const html=fs.readFileSync(edition,'utf8');const code=html.slice(html.indexOf('        // Document structure: pages -> blocks'),html.indexOf('        // State management'));
 const open=saved=>{const messages=[],blobs=[];const store={piiReviewMap:saved};
  const c=vm.createContext({fileQueue:[],console:{error(){},log(){},warn(){}},Blob,setTimeout:f=>{f();return 1;},clearTimeout(){},document:{getElementById:()=>null,createElement:()=>({click(){}}),body:{appendChild(){},removeChild(){}}},
   URL:{createObjectURL(b){blobs.push(b);return 'blob:x';},revokeObjectURL(){}},showToast:m=>messages.push(m),getFormattedTimestamp:()=>'t',db:{meta:{get:async k=>store[k],put:async(k,v)=>{store[k]=js(v);}}},openNativeDB:async()=>null,
   activeInspectorId:null,activeLowConfWords:[],renderResultsGrid(){},updateTokenEstimate(){},updateQueueUI(){},toggleModal(){},showLoadingSpinner(){},hideLoadingSpinner(){}});
  vm.runInContext(code,c);return {c,messages,blobs,store,run:s=>vm.runInContext(s,c),found:()=>js(vm.runInContext('pbgcPiiFindings',c))};};
 const docs=()=>[one,two].map(([id,,,value,at])=>({id,name:'a.txt',status:'completed',text:'x '.repeat(at/2|0)+(at%2?' ':'')+value+' end'}));
 const t=(name,f)=>test(`${edition}: ${name}`,f);
 t('two findings with the same old ID have different IDs and decisions',async()=>{
  assert.equal(oldHash(JSON.stringify(one)),oldHash(JSON.stringify(two)),'the old hash collides');
  const {c,run,found}=open();c.fileQueue=docs();await run('runPbgcPiiScan()');let f=found();assert.deepEqual(f.map(x=>x.match),[one[3],two[3]]);
  for(const x of f)assert.match(x.id,/^pii_[0-9a-f]{64}$/);assert.notEqual(f[0].id,f[1].id);
  await c.updateFindingAction(f[0].id,'retain');await run('runPbgcPiiScan()');f=found();assert.deepEqual(f.map(x=>x.status),['resolved','pending']);assert.equal(c.piiExportBlocked(),true);
 });
 t('saved decisions: new ones stay after a reload; old and damaged ones are not used, and the export stays blocked',async()=>{
  const first=open();first.c.fileQueue=docs();await first.run('runPbgcPiiScan()');const [a,b]=first.found();await first.c.updateFindingAction(a.id,'retain');
  const good=first.store.piiReviewMap;assert.deepEqual(Object.keys(good),[a.id]);
  const decision={action:'retain',status:'resolved',resolvedAt:1};
  const second=open({...good,['pii_'+oldHash(JSON.stringify(two))]:decision,pii_x:decision,[b.id]:{action:'publish',status:'resolved',resolvedAt:1}});
  second.c.fileQueue=docs();await second.run('runPbgcPiiScan()');assert.deepEqual(second.found().map(x=>x.status),['resolved','pending']);assert.equal(second.c.piiExportBlocked(),true);
  assert(second.messages.some(m=>/3 saved decision\(s\) from an older version are not used/.test(m)),String(second.messages));
  for(const bad of [null,'text',[1,2],{[b.id]:null},{[b.id]:{action:'retain',status:'pending',resolvedAt:1}},{[b.id]:{action:'retain',status:'resolved'}},JSON.parse('{"__proto__":{"action":"retain","status":"resolved","resolvedAt":1}}')]){
   const s=open(bad);s.c.fileQueue=docs();await s.run('runPbgcPiiScan()');assert.equal(s.run('piiScanState'),'done');assert.deepEqual(s.found().map(x=>x.status),['pending','pending'],JSON.stringify(bad));}
 });
 t('the same place with another value is another finding',async()=>{
  const {c,run,found}=open();c.fileQueue=[{id:'d',name:'n',status:'completed',text:'SSN 219-09-9999'}];await run('runPbgcPiiScan()');await c.updateFindingAction(found()[0].id,'retain');
  c.fileQueue[0].text='SSN 219-09-9998';await run('runPbgcPiiScan()');assert.equal(found()[0].status,'pending');
 });
 t('the PII reports have no finding ID, because an ID is a hash of the value',async()=>{
  const {c,run,found,blobs}=open();c.fileQueue=docs();await run('runPbgcPiiScan()');for(const f of found())await c.updateFindingAction(f.id,'retain');
  c.exportPiiComplianceReportJson();c.exportPiiComplianceReportCsv();assert.equal(blobs.length,2);const [json,csv]=await Promise.all(blobs.map(b=>b.text()));
  assert.deepEqual(JSON.parse(json).findings.map(f=>f.id),['finding-1','finding-2']);for(const out of [json,csv]){assert(!/pii_[0-9a-z]/.test(out));assert(!/484-54|331-61/.test(out));}assert.match(csv,/"finding-2"/);
 });
 t('item IDs have 128 random bits',()=>{
  const source=html.match(/function randomId\(prefix\) \{[\s\S]*?\n        \}/)[0];const c=vm.createContext({crypto:require('node:crypto').webcrypto});vm.runInContext(source,c);
  const ids=new Set(Array.from({length:20000},()=>c.randomId('file_')));assert.equal(ids.size,20000);for(const id of ids)assert.match(id,/^file_[0-9a-f]{32}$/);
  assert(!/'file_' \+ Math\.random/.test(html));assert.equal(html.split("randomId('file_')").length-1,5);
 });
}
