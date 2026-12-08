const fs=require('node:fs');
for(const file of ['o-bulk-ocr-studio/index.html','bulk-ocr-app/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const scripts=[...html.matchAll(/<script(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).filter(s=>s.trim());
 scripts.forEach((script,index)=>{try{new Function(script);}catch(e){e.message=`${file} inline script ${index+1}: ${e.message}`;throw e;}});
 console.log(`${file}: ${scripts.length} inline scripts parsed`);
}
