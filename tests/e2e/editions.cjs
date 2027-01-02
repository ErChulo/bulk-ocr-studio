// Open either edition without a network. CDN URLs are answered from the vendored bytes.
// An unlisted external URL is aborted and recorded in `unexpected`.
const fs=require('node:fs');const path=require('node:path');const {pathToFileURL}=require('node:url');
const assets=require('../cdn-assets.json');
const vendor=path.resolve('o-bulk-ocr-studio/vendor');
const files={cdn:'bulk-ocr-app/index.html',offline:process.env.BULK_OCR_OFFLINE_HTML||'o-bulk-ocr-studio/index.html'};
// The OCR files are scripts with Base64 data. The CDN gives the same bytes without that form.
function vendored(file){const data=fs.readFileSync(path.join(vendor,file));return file.startsWith('ocr/')?Buffer.from(data.toString().split('"')[1],'base64'):data;}
async function openEdition(page,edition){
 const external=[],unexpected=[];
 page.on('websocket',w=>unexpected.push(w.url()));
 await page.context().route(/^(https?|ftp):\/\//i,route=>{
  const url=route.request().url();external.push(url);const file=edition==='cdn'&&assets[url];
  if(!file){unexpected.push(url);return route.abort('blockedbyclient');}
  return route.fulfill({body:vendored(file),contentType:url.endsWith('.gz')?'application/octet-stream':'text/javascript',headers:{'access-control-allow-origin':'*'}});
 });
 await page.goto(pathToFileURL(path.resolve(files[edition])).href,{waitUntil:'load'});
 return {external,unexpected};
}
module.exports={editions:Object.keys(files),openEdition};
