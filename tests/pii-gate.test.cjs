const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const editions = ['bulk-ocr-app/index.html', 'o-bulk-ocr-studio/index.html'];
function extract(html, name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} exists`);
  let brace = html.indexOf('{', start), depth = 0, quote = null, escaped = false;
  for (let i = brace; i < html.length; i++) {
    const c = html[i];
    if (quote) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{') depth++;
    if (c === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error(`Unclosed ${name}`);
}
for (const edition of editions) {
  const html = fs.readFileSync(edition, 'utf8');
  const ctx = { fileQueue: [{id:'synthetic-1',name:'case.txt',text:'Synthetic clean corpus'}], piiScanState:'not_scanned', piiScanFingerprint:null, piiExportOverride:null,
    pbgcPiiFindings:[], piiHash: s => require('node:crypto').createHash('sha256').update(s).digest('hex'),
    getPiiUnresolved: () => ctx.pbgcPiiFindings.filter(f => f.status !== 'resolved' && ['critical','high'].includes(f.severity)) };
  let message = '';
  ctx.showToast = text => { message = text; };
  for (const n of ['currentPiiFingerprint','piiScanIsCurrent','piiExportBlocked','piiExportGuard']) vm.runInNewContext(extract(html,n), ctx);
  assert.equal(ctx.piiExportBlocked(), true, `${edition}: unscanned corpus blocked`);
  assert.equal(ctx.piiExportGuard(), false);
  assert.match(message, /Run a successful PII scan/);
  ctx.piiScanState='done'; ctx.piiScanFingerprint=ctx.currentPiiFingerprint();
  assert.equal(ctx.piiExportBlocked(), false, `${edition}: current clean scan permits export`);
  ctx.pbgcPiiFindings=[{status:'resolved',action:'redact',severity:'high'}];
  assert.equal(ctx.piiExportBlocked(), true, `${edition}: reviewed but unapplied redaction blocks export`);
  ctx.piiExportOverride = {acknowledgedAt: Date.now()};
  assert.equal(ctx.piiExportGuard(), false, `${edition}: acknowledgement cannot bypass unapplied redaction`);
  assert.match(message, /Apply the selected redactions/);
  ctx.piiExportOverride = null;
  ctx.pbgcPiiFindings=[{status:'resolved',action:'retain',severity:'high'}];
  assert.equal(ctx.piiExportBlocked(), false, `${edition}: explicit retain decision is distinct from redaction execution`);
  ctx.pbgcPiiFindings=[{status:'pending',action:'redact',severity:'high'}];
  assert.equal(ctx.piiExportGuard(), false);
  assert.match(message, /critical\/high PII finding/);
  ctx.pbgcPiiFindings=[];
  ctx.fileQueue[0].text += ' changed';
  assert.equal(ctx.piiExportBlocked(), true, `${edition}: text edit invalidates scan`);
  ctx.piiScanFingerprint=ctx.currentPiiFingerprint(); ctx.piiExportOverride={acknowledgedAt:Date.now()};
  assert.equal(ctx.piiExportBlocked(), false, `${edition}: acknowledgement only after scan`);
  for (const state of [{status:'pending'},{status:'processing'},{status:'error'}]) {
    ctx.fileQueue.push({id:'waits',name:'waits.pdf',text:'',...state}); ctx.piiScanFingerprint=ctx.currentPiiFingerprint();
    assert.equal(ctx.piiExportBlocked(), true, `${edition}: an item that is not read blocks export (${state.status})`);
    assert.equal(ctx.piiExportGuard(), false); assert.match(message, /not read yet.*waits\.pdf/);
    ctx.fileQueue.pop();
  }
  ctx.piiScanFingerprint=ctx.currentPiiFingerprint();
  ctx.piiScanState='scan_failed';
  assert.equal(ctx.piiExportBlocked(), true, `${edition}: failed scan cannot be overridden`);
  console.log(`PASS ${edition}: PII gate state regressions`);
}
