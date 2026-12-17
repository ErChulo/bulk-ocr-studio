const assert = require('node:assert/strict');
const fs = require('node:fs'); const vm = require('node:vm');
for (const path of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']) {
 const html=fs.readFileSync(path,'utf8');
 const start=html.indexOf('function redactReviewedText('); assert(start>=0,`${path} redaction helper`);
 const brace=html.indexOf('{',start); let depth=0, end;
 for(let i=brace;i<html.length;i++){ if(html[i]==='{')depth++; if(html[i]==='}'&&--depth===0){end=i+1;break;} }
 const ctx={}; vm.runInNewContext(html.slice(start,end),ctx);
 const f=ctx.redactReviewedText;
 assert.equal(f('ID 123-45-6789 ID 123-45-6789',[{status:'pending',action:'redact',match:'123-45-6789'}]),'ID 123-45-6789 ID 123-45-6789');
 assert.equal(f('ID 123-45-6789 ID 123-45-6789',[{status:'resolved',action:'redact',match:'123-45-6789',type:'ID'}]),'ID [REDACTED_ID] ID [REDACTED_ID]');
 assert.equal(f('abcdef',[{status:'resolved',action:'erase',match:'bc',type:'ID'},{status:'resolved',action:'redact',match:'abcd',type:'ID'}]),'[ERASED]ef'); // Overlap is a valid interval union, not stale.
 assert.throws(()=>f('safe text',[{status:'resolved',action:'redact',match:'secret',type:'ID'}]),/stale/);
 console.log(`PASS ${path}: review-only, repeated, overlap, stale-source redaction cases`);
}
