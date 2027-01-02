const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root='o-bulk-ocr-studio'; const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const f of ['tailwind.js','tesseract.min.js','pdf.min.js','mammoth.browser.min.js','xlsx.full.min.js','zip.min.js','lucide.js','worker.min.js','pdf.worker.min.js','ocr/eng.js','ocr/spa.js','ocr/tesseract-core-lstm.js','ocr/tesseract-core-simd-lstm.js']) assert(fs.existsSync(path.join(root,'vendor',f)),`missing vendored asset ${f}`);
// Each OCR file is one assignment of Base64 data. The data are the pinned upstream bytes.
for(const [f,sha] of Object.entries({
 'eng':'ed350f3752f81ee8f38769edc14d92d997dababe23b565c59879372cc46a2468','spa':'6cd52c545bceeacb2e43fad64fc0703a711c482ba20d1ca4b6915c09de9973e6',
 'tesseract-core-lstm':'8f04aa0cc81e7bde33f80e92fa01a7a665f0b4884d098acf5de9c7104a11dfaa','tesseract-core-simd-lstm':'ce20eda9533cbed1e6c2b4276fbae1e0adc61b6754b5513084be601787b457cf'})){
 const parts=fs.readFileSync(path.join(root,'vendor/ocr',f+'.js'),'utf8').split('"');assert.deepEqual([parts.length,parts[0],parts[2]],[3,'window.bulkOcrData=',';\n'],f);
 assert(!/[^A-Za-z0-9+/=]/.test(parts[1]),f);assert.equal(require('node:crypto').createHash('sha256').update(Buffer.from(parts[1],'base64')).digest('hex'),sha,f);
}
assert.match(html,/workerUrl = URL\.createObjectURL/);
assert(!/delete tesseractOpts\.workerPath/.test(html),'must not discard local worker path');
assert.match(html,/workerBlobURL:\s*false/);
assert(!/allow-file-access/.test(fs.readFileSync('playwright.config.cjs','utf8').replace(/^\/\/.*$/gm,'')),'the tests must use normal browser security');
assert.match(html,/pdfjsLib\.GlobalWorkerOptions\.workerSrc\s*=\s*'\.\/vendor\/pdf\.worker\.min\.js'/);
assert(!/\.doc(?:,|\|)/.test(html),'legacy DOC must not be advertised');
assert(!/\.xlsb|\.tiff|image\/tiff/.test(html),'unverified XLSB and TIFF must not be advertised or accepted');
console.log('PASS static offline asset and local-path checks (does not prove file:// runtime behavior)');
