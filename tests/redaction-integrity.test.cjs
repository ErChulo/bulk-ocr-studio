// A redacted value must not appear again in an export, in both editions. Fuzz test with a fixed seed: a failure prints
// its seed and the case, and test-results/redaction-failure-*.json keeps them.
//   REDACTION_SEEDS=5,6 node --test tests/redaction-integrity.test.cjs     other seeds
//   REDACTION_CASES=20000 ...                                              more cases for each seed
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const seeds=(process.env.REDACTION_SEEDS||'1,2,3').split(',').map(Number),cases=Number(process.env.REDACTION_CASES||1500);
const validate=new (require('ajv/dist/2020').default)({strict:true,allowUnionTypes:true}).compile(JSON.parse(fs.readFileSync('schema/bulk-ocr-export.schema.json','utf8')));
const {parse}=require('jsonc-parser');const js=x=>JSON.parse(JSON.stringify(x));
const random=seed=>()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};
const tokens=['219-09-9999','219 09 9999','219099999','a@b.com','jo-','smith@x.co','hn@x.com_1','Acct:','Acct','#','12345678','12345678123456789','name','w-','12','9','.','(','[',']','"q"','a,b','é','\u2028','known','212','555-0187','212 555 0187','[Sheet: x]','plan','number','no','123-456789','DOB','date of','birth:','01/02/1950','participant','claim',':','4111 1111','1111 1111','4111 1111 1111 1111','+1','21-','3456789','219-','09-','9999'];
function load(edition){
 const html=fs.readFileSync(edition,'utf8');const c=vm.createContext({window:{},fileQueue:[],console,setTimeout,formatBytes:x=>x+'B'});
 const at=html.indexOf('function generateJsoncString(');
 vm.runInContext(html.slice(html.indexOf('        // Document structure: pages -> blocks'),html.indexOf('        // State management'))+html.slice(at,html.indexOf('\n        }\n',at)+11)+';this.pats=pbgcPatterns;',c);return c;}
// The same value in different forms: other white space, more digits or letters. Independent random tokens almost never
// make such a pair: without it, 1,200,000 cases did not find a defect that the fixed examples below show.
const values=['219-09-9999','219 09 9999','212 555 0187','(212) 555-0187','Acct # 12345678','bank account: 12345678','participant : 12345678','claim 88213','plan no 123-4567891','DOB : 01/02/1950','date of birth: 01/02/1950','4111 1111 1111 1111','john.roe@x.com','12-3456789'];
function forms(R,P){
 const value=P(values);return Array.from({length:2+R(3)},()=>{let v=value.replace(/ /g,()=>P([' ',' ','\n','  ','\t',' \n']));if(!R(4)&&/[a-z]{3}/.test(v)){const i=v.search(/[a-z]{3}/)+1;v=v.slice(0,i)+'-\n'+v.slice(i);}
  return P(['','','x ','7'])+v+P(['','','','1','567','_1',' end']);}).concat(R(2)?[P(tokens)]:[]).join(P([' ','\n','\n\n',' and ']));}
function page(c,R){
 const P=a=>a[R(a.length)];const kind=R(6);
 if(kind>3){const text=forms(R,P).trim();if(kind===4)return {text,layout:null};
  const lines=text.split('\n').filter(l=>l.trim()).map((l,i)=>({text:l.trim(),words:l.trim().split(/\s+/).map((w,j)=>({text:w,bbox:{x0:j*100,x1:j*100+90,y0:i*40,y1:i*40+20}})),confidence:90,bbox:{x0:0,x1:900,y0:i*40,y1:i*40+20}}));
  return {text,layout:c.layoutFromOcr([{paragraphs:[{lines}]}],text)};}
 if(kind<2){const columns=R(2)?2+R(3):0,lines=[];
  for(let i=0,n=1+R(7);i<n;i++){const words=Array.from({length:columns||1+R(5)},(_,j)=>({text:P(tokens),bbox:{x0:j*300,x1:j*300+90,y0:i*40,y1:i*40+20}}));lines.push({text:words.map(w=>w.text).join(' '),words,confidence:R(1000)/10,bbox:{x0:0,x1:900,y0:i*40,y1:i*40+20}});}
  if(!kind){const text=lines.map((l,i)=>(i?P(['\n','\n','\n\n']):'')+l.text).join('').trim();return {text,layout:c.layoutFromOcr([{paragraphs:[{lines}]}],text)};}
  const items=lines.flatMap(l=>l.words.map(w=>({str:w.text,transform:[1,0,0,1,w.bbox.x0,w.bbox.y0],width:90,height:10}))).filter(x=>x.str.trim());const text=items.map(x=>x.str).join(' ').replace(/\s+/g,' ').trim();
  return {text,layout:c.layoutFromPdfItems(items,{convertToViewportPoint:(x,y)=>[x,y]},text)};}
 const quote=s=>/[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;const width=1+R(3);
 const csv=()=>Array.from({length:1+R(5)},()=>Array.from({length:width},()=>R(6)?quote(P(tokens)+P(['','',' ','\n','\r\n','"'])+P([...tokens,''])):'').join(',')).join('\n');
 if(kind===2)return {text:csv().trim(),layout:{kind:'csv'}};
 let text='--- EXCEL SPREADSHEET: f ---\n';const sheets=[];for(let i=0;i<1+R(3);i++){sheets.push(text.length+1);text+=`\n[Sheet: ${P(tokens)}${i}]\n${csv()}\n`;}
 return {text:text.trim(),layout:{kind:'spreadsheet',sheets}};
}
const strings=(x,path='',out=[])=>{if(typeof x==='string')out.push([path,x]);else if(x&&typeof x==='object')for(const k in x)strings(x[k],path+'/'+k,out);return out;};
// Export the pages and return each string that shows a value of `gone`. gone: redacted values for each page.
function leaks(c,pages,gone){
 c.fileQueue=pages.map((p,i)=>({id:'i'+i,name:p.name,path:p.path,sourceId:'s',sourceFilename:p.name,pageNumber:i+1,sourcePageCount:pages.length,text:p.text,layout:p.layout,status:'completed',size:1,type:'t'}));
 const errors=[];const all=parse(vm.runInContext("piiRedactionsApplied=true;piiScanState='done';generateJsoncString()",c),errors);assert.deepEqual(errors,[]);assert(validate(all),JSON.stringify(validate.errors));
 const [doc]=all.documents;const found=[];
 doc.pages.forEach((p,i)=>{for(const [path,x] of strings(p))for(const g of gone[i])if(x.includes(g))found.push({page:i,path,value:g,shown:x,text:pages[i].text});});
 return found;
}
for(const edition of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']){
 const c=load(edition);
 test(`${edition}: cleaned text does not show a redacted value as a part of a longer value`,()=>{
  // The probable cause of the failure in the audit of 2027-01-02. Its seed was not recorded.
  for(const [text,value] of [['[REDACTED_PENSION_ACCOUNT] x participant\n: 12345678123456789','participant : 12345678'],['[REDACTED_BANK_ACCOUNT] x Acct\n# 1234567812345678901','Acct # 12345678'],
   ['[REDACTED_DOB] date of\nbirth: 01/02/19505','date of birth: 01/02/1950'],['[REDACTED_PLAN_ID] plan\nno 123-4567891234','plan no 123-4567891'],['[REDACTED_EMAIL] jo-\nhn@x.com_1','john@x.com'],['[REDACTED_SSN] a\n219  09 99994111 1111','219 09 9999']]){
   assert.deepEqual(leaks(c,[{name:'n',path:'p',text,layout:null}],[[value]]),[],text);
  }
  const [p]=js(c.exportPage({id:'x',text:'Claim\nfor the year\n2001',layout:null})).blocks[0].paragraphs;assert.equal(p.cleanedText,'Claim for the year\n2001');
 });
 for(const seed of seeds)test(`${edition}: seed ${seed}, ${cases} cases: no redacted value in an export`,()=>{
  const next=random(seed),R=n=>Math.floor(next()*n);
  for(let n=0;n<cases;n++){
   const before=Array.from({length:1+R(3)},()=>page(c,R)).filter(p=>p.text);if(!before.length)continue;
   // Edits by the user, before the redaction.
   for(const p of before)for(let k=R(3);k>0;k--){const i=R(p.text.length+1),j=Math.min(p.text.length,i+[0,0,1,2,R(40)][R(5)]);const text=p.text.slice(0,i)+['','','\n','x',' ','a\nb','[',tokens[R(tokens.length)]][R(8)]+p.text.slice(j);p.layout=c.editLayout(p.layout,p.text,text);p.text=text;}
   const gone=[],after=before.map((p,i)=>{
    const findings=c.pats.flatMap(d=>[...p.text.matchAll(new RegExp(d.pattern,d.flags))].map(m=>({status:'resolved',action:R(2)?'redact':'erase',type:d.type,match:m[0]}))).filter(()=>R(3));
    const edits=[],text=c.redactReviewedText(p.text,findings,edits);gone[i]=findings.map(f=>f.match);return {name:'n',path:'p',text,layout:c.moveLayout(p.layout,js(edits),text)};});
   const found=leaks(c,after,gone);
   if(found.length){fs.mkdirSync('test-results',{recursive:true});const file=`test-results/redaction-failure-${seed}-${n}.json`;fs.writeFileSync(file,JSON.stringify({edition,seed,case:n,found,before,after},null,1));assert.fail(`seed ${seed}, case ${n}, saved in ${file}: ${JSON.stringify(found[0])}`);}
  }
 });
}
