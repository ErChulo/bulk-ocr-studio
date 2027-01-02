// The editions must be equal, except for the edition name and library loading.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const files={cdn:'bulk-ocr-app/index.html',offline:'o-bulk-ocr-studio/index.html'};
const read=f=>fs.readFileSync(f,'utf8');
const html=Object.fromEntries(Object.entries(files).map(([k,f])=>[k,read(f)]));
const assets=JSON.parse(read('tests/cdn-assets.json'));
const vendor='o-bulk-ocr-studio/vendor';
const fragments=['libs.html','pdf-worker.js','tesseract-paths.js','worker.html'];

test('outside the library fragments and the edition name, both editions are equal',()=>{
 const common=Object.keys(files).map(edition=>{
  const dir=`src/editions/${edition}`;let text=html[edition];
  assert.deepEqual(fs.readdirSync(dir).sort(),['edition.json',...fragments].sort(),'a new edition-specific file needs a review');
  for(const name of fragments){const part=read(`${dir}/${name}`);if(!part)continue;assert.equal(text.split(part).length,2,`${edition}: ${name} occurs once`);text=text.replace(part,()=>'');}
  const names=JSON.parse(read(`${dir}/edition.json`));assert.deepEqual(Object.keys(names),['EDITION_NAME']);
  return text.replaceAll(names.EDITION_NAME,'NAME');
 });
 assert.equal(common[0],common[1]);
});
test('library fragments hold library loading only, no application logic',()=>{
 for(const edition of Object.keys(files)){
  for(const line of read(`src/editions/${edition}/libs.html`).trimEnd().split('\n'))assert.match(line,/^ {4}(<!-- .* -->|<script src="[^"]+"><\/script>)$/);
  assert.match(read(`src/editions/${edition}/pdf-worker.js`),/^ *pdfjsLib\.GlobalWorkerOptions\.workerSrc = '[^']+';\n$/);
  // The offline edition needs code to load the engine from disk. It must not read or change the application state.
  const loader=read(`src/editions/${edition}/tesseract-paths.js`);assert.match(loader,/^ {8}async function tesseractPaths\(lang\) \{$/m);
  assert.doesNotMatch(loader,/\b(fileQueue|item|currentWorker|recognize|createWorker|lstmOnly|gzip|cachePath|logger|db|showToast)\b|\bpii/);
  if(edition==='cdn')assert.doesNotMatch(loader,/\b(if|for|while|await|new)\b/);
 }
 const order=e=>[...read(`src/editions/${e}/libs.html`).matchAll(/src="([^"]+)"/g)].map(m=>e==='cdn'?assets[m[1]]:m[1].replace('./vendor/',''));
 assert.deepEqual(order('cdn'),order('offline'),'same libraries in the same order');
});
test('CDN libraries are pinned to the exact vendored versions',()=>{
 const urls=fragments.flatMap(n=>[...read(`src/editions/cdn/${n}`).matchAll(/https?:\/\/[^'"`\s]+/g)].map(m=>m[0]));
 assert(urls.length>=9);
 for(const url of urls){
  const expanded=['eng','spa'].map(l=>url.replaceAll('${lang}',l));
  for(const u of expanded)assert(Object.keys(assets).some(a=>a===u||a.startsWith(u+'/')),`unlisted CDN URL: ${u}`);
  assert.doesNotMatch(url,/@latest|@\d+(\.\d+)?(\/|$)/,'version must be exact');
 }
 const inventory=read('o-bulk-ocr-studio/VENDOR_INVENTORY.md');
 for(const [url,file] of Object.entries(assets)){
  assert(fs.existsSync(path.join(vendor,file)),file);
  const pin=url.match(/npm\/((?:@[^/]+\/)?[^/@]+@[\d.]+)\//);
  if(pin&&!pin[1].startsWith('@tesseract.js-data/'))assert(inventory.includes('`'+pin[1]+'`'),`inventory has ${pin[1]}`);
 }
});
test('the language menu offers only the bundled models, in both editions',()=>{
 const models=fs.readdirSync(`${vendor}/ocr`).filter(f=>!f.startsWith('tesseract-core')).map(f=>f.split('.')[0]).sort();assert.equal(models.length,2);
 for(const [edition,text] of Object.entries(html)){
  const menu=text.match(/<select id="ocrLang"[\s\S]*?<\/select>/)[0];
  assert.deepEqual([...menu.matchAll(/value="([^"]+)"/g)].map(m=>m[1]).sort(),models,edition);
 }
});
test('the embedded offline worker is the vendored worker',()=>{
 const code=html.offline.match(/<script id="tesseractWorkerCode" type="text\/plain">([\s\S]*?)<\/script>/)[1];
 assert(code===read(`${vendor}/worker.min.js`));assert(!html.cdn.includes('tesseractWorkerCode'));
});
test('the offline edition has no remote library URL; both titles are correct',()=>{
 for(const n of fragments.slice(0,3))assert.doesNotMatch(read(`src/editions/offline/${n}`),/(https?:)?\/\/(?!\s)[a-z]+\./);
 for(const text of Object.values(html)){assert.doesNotMatch(text,/Offline Offline/);assert.doesNotMatch(text,/Dexie/i);}
});
test('no edition claims compliance with, or approval by, PBGC',()=>{
 for(const text of Object.values(html)){
  assert.match(text,/>Designed with reference to PBGC IM 05-09 \(Privacy Program\)/);
  assert.doesNotMatch(text,/(compliant with|complies with|approved by|certified)[^<\n]{0,40}(PBGC|IM \d\d-\d\d)/i);
  assert.doesNotMatch(text,/pii[- ]compliance|PBGC compliance/i);assert.equal(text.match(/`pii-review-report-/g).length,2);
 }
});
