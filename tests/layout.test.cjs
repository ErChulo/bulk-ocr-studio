// Offsets, edits, tables and cleaned text of the structure export, in both editions.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const validate=new (require('ajv/dist/2020').default)({strict:true,allowUnionTypes:true,allErrors:true}).compile(JSON.parse(fs.readFileSync('schema/bulk-ocr-export.schema.json','utf8')));
const word=(text,x0,x1)=>({text,bbox:{x0,y0:0,x1,y1:20}});
const ocr=(rows,{confidence=96,blocks=1}={})=>{ // rows: strings or [[text,x0,x1],...]
 const lines=rows.map((r,i)=>{const words=(typeof r==='string'?r.split(' ').map((t,k)=>[t,k*60,k*60+50]):r).flatMap(([t,x0,x1])=>{const parts=t.split(' ');return parts.map((p,k)=>word(p,x0+k*(x1-x0)/parts.length,x0+(k+1)*(x1-x0)/parts.length-2));});
  return {text:words.map(w=>w.text).join(' ')+'\n',confidence,bbox:{x0:words[0].bbox.x0,y0:i*40,x1:words.at(-1).bbox.x1,y1:i*40+20},words};});
 const size=Math.ceil(lines.length/blocks);const list=[];for(let i=0;i<lines.length;i+=size)list.push({paragraphs:[{lines:lines.slice(i,i+size)}]});
 return {blocks:list,text:lines.map(l=>l.text).join('').trim()};};
for(const edition of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']){
 const html=fs.readFileSync(edition,'utf8');const code=html.slice(html.indexOf('        // Document structure: pages -> blocks'),html.indexOf('        // State management'));
 const c=vm.createContext({fileQueue:[],console});vm.runInContext(code,c);const js=x=>JSON.parse(JSON.stringify(x));
 const page=(text,layout)=>{const p=js(c.exportPage({id:'x',text,layout}));
  c.fileQueue=[{id:'x',status:'completed',text,layout}];const docs=js(c.buildExportDocuments());
  assert(validate({schemaVersion:'1.0.0',metadata:{app:'Bulk OCR Studio',version:'v',exportTimestamp:'2026-01-01T00:00:00.000Z',totalDocuments:1,totalItems:1,completedItems:1,policyReferences:'',piiRedactionApplied:false,piiScanState:'done',piiFindings:0,cleanedTextOmitted:0},documents:docs}),JSON.stringify(validate.errors));
  // All text is exported, in order, and each line is an exact part of it.
  let at=0;for(const l of lines(p)){const found=text.indexOf(l.rawText,at);assert(found!==-1&&!text.slice(at,found).trim(),`line ${l.rawText}`);at=found+l.rawText.length;}assert.equal(text.slice(at).trim(),'');
  return p;};
 const lines=p=>p.blocks.flatMap(b=>b.paragraphs.flatMap(x=>x.lines));const raw=p=>lines(p).map(l=>l.rawText);const rows=b=>b.rows&&b.rows.map(r=>r.cells);
 const t=(name,f)=>test(`${edition}: ${name}`,f);
 const table=[[['Name',0,80],['Year',300,360],['Amount',600,700]],[['Alpha',0,90],['1999',300,360],['1,234.56',590,700]],[['Gamma Ray',0,150],['2003',300,360],['45.10',630,700]]];

 t('OCR lines keep confidence; the threshold marks lines',()=>{
  const d=ocr(['first line','second line']);d.blocks[0].paragraphs[0].lines[1].confidence=74.94;
  const p=page(d.text,js(c.layoutFromOcr(d.blocks,d.text)));assert.equal(p.structureSource,'ocr');
  assert.deepEqual(lines(p).map(l=>[l.rawText,l.confidence,l.lowConfidence,l.edited]),[['first line',96,false,false],['second line',74.9,true,false]]);
  assert.deepEqual(lines(p)[1].bbox,{x0:0,y0:40,x1:108,y1:60});
  assert.equal(c.layoutFromOcr(d.blocks,d.text+' extra'),null);assert.equal(c.layoutFromOcr(d.blocks,'other'),null);
 });
 t('a certain table gives rows and cells; its lines stay',()=>{
  const d=ocr(['Some prose before the table',...table,'Prose after']);const layout=js(c.layoutFromOcr(d.blocks,d.text));const p=page(d.text,layout);
  assert.deepEqual(p.blocks.map(b=>b.type),['text','table','text']);assert.deepEqual(rows(p.blocks[1]),[['Name','Year','Amount'],['Alpha','1999','1,234.56'],['Gamma Ray','2003','45.10']]);
  assert.deepEqual(p.blocks[1].paragraphs[0].lines.map(l=>l.rawText),['Name Year Amount','Alpha 1999 1,234.56','Gamma Ray 2003 45.10']);
  assert(!/"(text|words|height)":/.test(JSON.stringify(layout)),'the stored layout has no text');assert(!JSON.stringify(layout).includes('Alpha'));
 });
 t('no table if the structure is not certain',()=>{
  const cases={'two rows':table.slice(0,2),'unequal cell count':[table[0],table[1],table[2].slice(0,2)],
   'two columns of prose':Array.from({length:5},(_,i)=>[[`left column prose text ${'ab'[i%2]}`,0,400],['right column prose text',480,900]]),
   'columns not aligned':[table[0],table[1],[['x',100,180],['5',450,500],['7',800,900]]],'small gaps':table.map(r=>r.map(([t],i)=>[t,i*90,i*90+80]))};
  for(const [name,r] of Object.entries(cases)){const d=ocr(r);const p=page(d.text,js(c.layoutFromOcr(d.blocks,d.text)));assert.deepEqual(p.blocks.map(b=>b.type),['text'],name);assert.equal(lines(p).length,r.length);}
 });
 t('a word divided at a line end is joined, also across OCR paragraphs; digits are not',()=>{
  const d=ocr(['benefit state-','ment of 2001-','2002 plan','Smith-','Jones   x']);const L=d.blocks[0].paragraphs[0].lines;d.blocks[0].paragraphs=L.map(l=>({lines:[l]}));
  const p=page(d.text,js(c.layoutFromOcr(d.blocks,d.text)));
  assert.deepEqual(p.blocks[0].paragraphs.map(x=>x.cleanedText),['benefit statement of 2001-','2002 plan','Smith-','Jones x']);
  assert.deepEqual(raw(p),d.text.split('\n'));assert.equal(page('co\u00ad\noperate\tnow').blocks[0].paragraphs[0].cleanedText,'cooperate now');
 });
 t('cleaned text that shows new PII is omitted; known PII is not new',()=>{
  const p=page('mail joe@exam-\nple.com now\n\nother  text\n\nSSN: 123-45-6789\nand  SSN: 234-56-\n7890');
  assert.deepEqual(p.blocks.map(b=>[b.paragraphs[0].cleanedText,b.paragraphs[0].cleanedTextOmitted]).slice(0,2),[[null,'pii_check'],['other text',null]]);
  const q=page('SSN: 123-45-6789\nand  more');assert.equal(q.blocks[0].paragraphs[0].cleanedText,'SSN: 123-45-6789\nand more');
 });
 t('random edits keep all text, never old text, and mark touched lines only',()=>{
  let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n;
  for(let round=0;round<400;round++){
   const d=ocr(['alpha one two',...table,'omega five six','last line']);let text=d.text,layout=js(c.layoutFromOcr(d.blocks,d.text));
   for(let k=0;k<4;k++){
    const a=rnd(text.length+1),b=Math.min(text.length,a+rnd(25));const put=['','Z','new\nline','[REDACTED_SSN]','\n','  '][rnd(6)];
    const next=text.slice(0,a)+put+text.slice(b);layout=js(c.moveLayout(layout,[c.textEdit(text,next)],next));text=next;
    const p=page(text,layout);assert.equal(p.structureSource,'ocr',JSON.stringify([text,layout]));
    for(const l of lines(p)){assert.equal(l.edited,l.confidence===null);if(!l.edited)assert(d.text.split('\n').includes(l.rawText),l.rawText);}
   }
  }
 });
 t('redaction moves the layout: several values, a value across two lines, a full line, a table cell',()=>{
  const d=ocr(['SSN 123-45-6789 and 123-45-6789','keep me','end 5','6 start','123-45-6789',...table]);const layout=js(c.layoutFromOcr(d.blocks,d.text));
  const f=(match,type)=>({match,type,action:'redact',status:'resolved'});const edits=[];
  const text=c.redactReviewedText(d.text,[f('123-45-6789','SSN'),f('5\n6','X'),f('1,234.56','AMT')],edits);const p=page(text,js(c.moveLayout(layout,edits,text)));
  assert.equal(p.structureSource,'ocr');assert.deepEqual(raw(p).slice(0,5),['SSN [REDACTED_SSN] and [REDACTED_SSN]','keep me','end [REDACTED_X]','start','[REDACTED_SSN]']);
  assert.deepEqual(lines(p).map(l=>l.edited),[true,false,true,true,true,false,true,false]);assert.deepEqual(rows(p.blocks[1])[1],['Alpha','1999','[REDACTED_AMT]']);
 });
 t('a layout that does not fit the text is not used',()=>{
  const d=ocr(['one two','three']);const layout=js(c.layoutFromOcr(d.blocks,d.text));
  const p=page('SSN other text\n\nnew',layout);assert.equal(p.structureSource,'text');assert.equal(lines(p)[0].confidence,null);
 });
 t('CSV: quotes, delimiters, and uncertain files',()=>{
  const csv=s=>page(s,{kind:'csv'}).blocks[0];
  assert.deepEqual(rows(csv('a,b\n"x, ""y""\nz",2\r\n,3')),[['a','b'],['x, "y"\nz','2'],['','3']]);assert.deepEqual(rows(csv('a;b\n1,5;2')),[['a','b'],['1,5','2']]);assert.deepEqual(rows(csv('a\tb\n1\t2')),[['a','b'],['1','2']]);
  for(const s of ['a,b\n1','a,b\n"1,2','a,b\n"1"x,2','one\ntwo','a,b;c\n1,2;3']){const b=csv(s);assert.equal(b.type,'text',s);assert.equal(b.rows,null);}
  assert.deepEqual(page('',{kind:'csv'}).blocks,[]);
 });
 t('spreadsheet: one block for each sheet, also if a cell looks like a sheet title',()=>{
  const text='--- EXCEL SPREADSHEET: f.xlsx ---\n\n[Sheet: One]\na,b\n"x\n[Sheet: Fake]",2\n\n\n[Sheet: Two]\nonly\n\n\n[Sheet: Empty]';
  const layout={kind:'spreadsheet',sheets:[text.indexOf('[Sheet: One'),text.indexOf('[Sheet: Two'),text.indexOf('[Sheet: Empty')]};
  const p=page(text,layout);assert.deepEqual(p.blocks.map(b=>[b.type,b.name]),[['text',null],['sheet','One'],['sheet','Two'],['sheet','Empty']]);
  assert.deepEqual(rows(p.blocks[1]),[['a','b'],['x\n[Sheet: Fake]','2']]);assert.equal(p.blocks[2].rows,null);
  const next=text.replace('f.xlsx','[REDACTED_SSN]');assert.deepEqual(page(next,js(c.moveLayout(layout,[c.textEdit(text,next)],next))).blocks.slice(1),p.blocks.slice(1));
 });
 t('plain text: one block for each paragraph',()=>{
  const p=page('one\r\ntwo\r\n\r\n  three\n \nfour');assert.deepEqual(p.blocks.map(b=>b.paragraphs[0].lines.map(l=>l.rawText)),[['one','two'],['  three'],['four']]);assert(lines(p).every(l=>l.confidence===null&&l.lowConfidence===null));
 });
 t('PDF text items give lines, paragraphs and a table',()=>{
  const at=(str,x,y,width=str.length*5)=>({str,transform:[10,0,0,10,x,y],width,height:10});
  const items=[at('First',50,700),at('line',80,700),at('second  line',50,688),at('New paragraph',50,650),...[['Name','1','2'],['B','3','4'],['C','5','6']].flatMap((r,i)=>r.map((s,k)=>at(s,50+k*100,600-i*12,20)))];
  const text=items.map(x=>x.str).join(' ').replace(/\s+/g,' ').trim();const view={convertToViewportPoint:(x,y)=>[2*x,2*(800-y)]};
  const p=page(text,js(c.layoutFromPdfItems(items,view,text)));assert.equal(p.structureSource,'pdf_text');
  assert.deepEqual(p.blocks.map(b=>[b.type,...b.paragraphs.flatMap(x=>x.lines.map(l=>l.rawText))]),[['text','First line','second line'],['text','New paragraph'],['table','Name 1 2','B 3 4','C 5 6']]);
  assert.deepEqual(lines(p)[0].bbox,{x0:100,y0:180,x1:200,y1:200});assert.deepEqual(rows(p.blocks[2])[1],['B','3','4']);
 });
 t('PDF pages are one document; missing pages are listed; other items stay separate',()=>{
  const pg=(n,extra={})=>({id:'p'+n,name:`s.pdf (p. ${n})`,path:'a/s.pdf',sourceFilename:'s.pdf',pageNumber:n,status:'completed',text:'t'+n,size:9,sourceId:'S',sourcePageCount:5,extractionMethod:'pdf_ocr',...extra});
  c.fileQueue=[pg(3),pg(1),pg(2,{status:'error'}),pg(1,{id:'q',path:'b/s.pdf',sourceId:'T',sourcePageCount:1}),{id:'i',name:'i.txt',status:'completed',text:'x'},{id:'j',name:'i.txt',status:'completed',text:'y'}];
  const docs=js(c.buildExportDocuments());assert.deepEqual(docs.map(d=>[d.id,d.name,d.pageNumber,d.extractedText,d.pages.map(p=>p.itemId),d.sourcePageCount,d.pagesNotExported]),
   [['S','s.pdf',null,'t1\n\n[page break]\n\nt3',['p1','p3'],5,[2,4,5]],['T','s.pdf',1,'t1',['q'],1,[]],['i','i.txt',null,'x',['i'],1,[]],['j','i.txt',null,'y',['j'],1,[]]]);
 });
 // Audit findings M1 to M4.
 const detect=text=>vm.runInContext('(t)=>pbgcPatterns.flatMap(d=>[...t.matchAll(new RegExp(d.pattern,d.flags))].map(m=>m[0]))',c)(text);
 const pdfPages=texts=>texts.map((text,i)=>({id:'p'+i,name:`s.pdf (p. ${i+1})`,path:'s.pdf',sourceFilename:'s.pdf',pageNumber:i+1,status:'completed',text,size:1,sourceId:'S',sourcePageCount:texts.length}));
 t('M1: joined pages show no PII pattern that the pages do not show; divided values are reported',()=>{
  for(const [a,b] of [['text Date of birth:','04/12/1951 more'],['Bank account:','123456789012'],['Participant','48213'],['call 212','555 0187 now'],['SSN 219-09','9999'],['219','09 9999'],['x','y']]){
   assert.deepEqual(js([...detect(a),...detect(b)]),[],a);c.fileQueue=pdfPages([a,b]);const [d]=js(c.buildExportDocuments());
   assert.deepEqual(js(detect(d.extractedText)),[],d.extractedText);assert(d.extractedText.startsWith(a)&&d.extractedText.endsWith(b));
   const found=js(c.dividedPiiFindings(1));assert.equal(found.length>0,a!=='x',a);
   for(const f of found){assert.equal(f.severity,'high');assert.equal(f.status,'pending');assert.equal(f.action,'redact');assert.equal(f.file,'s.pdf (p. 1) + (p. 2)');assert.deepEqual(f.parts.map(p=>p.fileId),['p0','p1']);f.parts.forEach((p,i)=>assert.equal([a,b][i].slice(p.range.start,p.range.end),p.match));}
   if(found.length){const out=[a,b].map((text,i)=>c.redactReviewedText(text,found.map(f=>({...f.parts[i],status:'resolved'}))));c.fileQueue=pdfPages(out);assert.deepEqual(js(c.dividedPiiFindings(1)),[],String(out));assert(out.every(x=>x.includes('[REDACTED_')));}
  }
  c.fileQueue=pdfPages(['SSN 219-09-9999','SSN 219-09-9999']);assert.deepEqual(js(c.dividedPiiFindings(1)),[]);
  c.fileQueue=pdfPages(['Date of birth:','','04/12/1951']);const ids=js(c.dividedPiiFindings(1)).map(f=>f.id);assert.equal(ids.length,1);assert.deepEqual(js(c.dividedPiiFindings(2)).map(f=>f.id),ids,'stable IDs');
  const long='y '.repeat(500);c.fileQueue=pdfPages([long+'call 212','555 0187 '+long]);const [f]=js(c.dividedPiiFindings(1));assert.equal(f.parts[0].range.start,long.length+5);assert.equal(c.redactReviewedText('9 9 9',[{match:'9',range:{start:2,end:3},type:'X',action:'redact',status:'resolved'}]),'9 [REDACTED_X] 9');
  assert.throws(()=>c.redactReviewedText('abc',[{match:'x',range:{start:0,end:1},type:'X',action:'redact',status:'resolved'}]),/stale/);
 });
 t('M2: after an edit, no line, cell or cleaned text shows a value that the scan of the text does not show',()=>{
  const d=ocr(['SSN 219-09-9999','5 items here']);const layout=js(c.layoutFromOcr(d.blocks,d.text));
  for(const put of ['','x','7']){const text=d.text.replace('\n',put);const p=page(text,js(c.moveLayout(layout,[c.textEdit(d.text,text)],text)));assert.deepEqual(raw(p),[text]);assert.equal(lines(p)[0].edited,true);}
  let seed=11;const rnd=n=>(seed=(seed*1103515245+12345)&0x7fffffff)%n;
  for(let round=0;round<1500;round++){
   const d=ocr(['SSN 219-09-9999','5 items 212-555-0187',...table.map((r,i)=>i?[r[0],['219-09-9999',300,420],r[2]]:r),'7 end a@b.com']);let text=d.text,layout=js(c.layoutFromOcr(d.blocks,d.text));
   for(let k=0;k<3;k++){const spaces=[...text.matchAll(/\s/g)].map(m=>m.index);const a=spaces[rnd(spaces.length)];const next=text.slice(0,a)+['','5','x','-'][rnd(4)]+text.slice(a+1);layout=js(c.moveLayout(layout,[c.textEdit(text,next)],next));text=next;}
   const known=new Set(js(detect(text)));const p=page(text,layout);
   for(const s of [...raw(p),...p.blocks.flatMap(b=>(rows(b)||[]).flat()),...p.blocks.flatMap(b=>b.paragraphs.map(x=>x.cleanedText||''))])for(const v of js(detect(s)))assert([...known].some(k=>k.includes(v)),JSON.stringify([text,s,v]));
  }
 });
 t('M3: cleaned text does not restore a redacted value that is divided elsewhere',()=>{
  const p=page('Home [REDACTED_PHONE]\n\nWork 212\n555\n0187');const all=JSON.stringify(p);assert(!all.includes('212 555 0187'));assert.equal(p.blocks[0].paragraphs[0].cleanedText,'Home [REDACTED_PHONE]');
 });
 t('C1, C3: cleaning does not change white space between digits, thus it cannot restore a redacted form',()=>{
  const sheet='--- EXCEL SPREADSHEET: f.xlsx ---\n\n[Sheet: A]\n[REDACTED_PHONE]\nx\n212\n\n555-0187';const p=page(sheet,{kind:'spreadsheet',sheets:[sheet.indexOf('[Sheet')]});assert(!JSON.stringify(p).includes('212\\n555-0187'));
  const q=page('[REDACTED_SSN] and  219  09 99994111 end');assert.equal(q.blocks[0].paragraphs[0].cleanedText,'[REDACTED_SSN] and  219  09 99994111 end');
  assert(!JSON.stringify(page('Home [REDACTED_PHONE]\n\nRef (212)\n555-01874')).includes('(212) 555-0187'),'F1');
  assert.equal(page('in\tthe  year 2001\nand\u00a0more').blocks[0].paragraphs[0].cleanedText,'in the year 2001\nand more');
 });
 t('C4: a line does not show a value that the scan of the page did not report',()=>{
  const text='card 4111 1111 4111 1111 12345678 end of the line';const cut=text.indexOf('4111 1111 12');const line=(start,end)=>({start,end,confidence:null,bbox:null,block:0,paragraph:0,edited:false});
  const p=page(text,{kind:'pdf_text',lines:[line(0,cut-1),line(cut,text.length)]});assert.deepEqual(raw(p),[text]);assert.equal(p.structureSource,'text');
 });
 t('a complete value next to a page break is not reported again as a divided value',()=>{
  c.fileQueue=pdfPages(['text page 1','212 555 0187 call']);assert.deepEqual(js(c.dividedPiiFindings(1)),[]);
  c.fileQueue=pdfPages(['212 555 0187 call 212','555 0187']);assert.equal(js(c.dividedPiiFindings(1)).length,1);
 });
 t('M4: an edit never puts data under the wrong sheet',()=>{
  const text='--- EXCEL SPREADSHEET: f.xlsx ---\n\n[Sheet: A]\na,b\n1,2\n\n\n[Sheet: B]\nc,d\n3,4';const layout={kind:'spreadsheet',sheets:[text.indexOf('[Sheet: A'),text.indexOf('[Sheet: B')]};
  const edit=(from,to,l=layout)=>{const x=js(c.moveLayout(l,[c.textEdit(from,to)],to));return [x,page(to,x).blocks.filter(b=>b.type==='sheet').map(b=>[b.name,rows(b)])];};
  const good=[['A',[['a','b'],['1','2']]],['B',[['c','d'],['3','4']]]];
  for(const to of [text.replace('[Sheet: B','\n[Sheet: B'),text.replace('[Sheet: A','\n\n[Sheet: A')])assert.deepEqual(edit(text,to)[1],good);
  assert.deepEqual(edit(text,text.replace('3,4','3,5'))[1][1],['B',[['c','d'],['3','5']]]);
  for(const to of [text.replace('[Sheet: B]\n',''),text.replace('\n\n\n[Sheet: B',' [Sheet: B'),text.replace('[Sheet: B','Sheet: B')]){const [l,sheets]=edit(text,to);assert.equal(l,null);assert.deepEqual(sheets,[]);}
  const crlf=text.replace('1,2','"1\r\nx",2').replace('3,4','"3\r\ny",4');const l2={kind:'spreadsheet',sheets:[crlf.indexOf('[Sheet: A'),crlf.indexOf('[Sheet: B')]};
  const lf=crlf.replace(/\r\n/g,'\n')+'!';const moved=js(c.editLayout(l2,crlf,lf));assert.deepEqual(page(lf,moved).blocks.filter(b=>b.type==='sheet').map(b=>[b.name,rows(b)[1]]),[['A',['1\nx','2']],['B',['3\ny','4!']]]);
 });
}
