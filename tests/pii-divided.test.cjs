// PII values that a page break, a page break with a footer and a header, or a line end divides, in both editions.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),vm=require('node:vm');
const js=x=>JSON.parse(JSON.stringify(x));
const pdf=texts=>texts.map((text,i)=>({id:'p'+i,name:`s.pdf (p. ${i+1})`,pageNumber:i+1,status:'completed',text,size:1,sourceId:'S',sourcePageCount:texts.length}));
// Values, and the lowest count of splits with severity high for each place. H: always high at all splits.
const values={SSN:['219-09-9999','219.09.9999','219099999','219 09 9999'],EIN_OR_ROUTING:['12-3456789','991234567'],BANK_ACCOUNT:['Acct: 12345678','account 12345678'],PENSION_ACCOUNT:['Claim #: 88213','participant 482137'],
 PLAN_ID:['plan no 123-456789'],EMAIL:['jane.roe@example.com'],PHONE:['212-555-0187','(212) 555-0187','2125550187'],CREDIT_CARD:['4111 1111 1111 1111','4111111111111111'],DOB:['DOB: 01/02/1950','born 1950-01-02'],AWS_KEY:['AKIAABCDEFGHIJKLMNOP']};
const clear=new Set(['219-09-9999','219.09.9999','plan no 123-456789','212-555-0187','4111 1111 1111 1111','DOB: 01/02/1950','born 1950-01-02','AKIAABCDEFGHIJKLMNOP']);
const places={
 'page break':(a,b)=>[`Some text before ${a}`,`${b} and text after`],
 'page break with footer and header':(a,b)=>[`Header of the plan\nSome text before ${a}\nPlan records department\nPage 1 of 2`,`Header of the plan\n${b} and text after\nPlan records department\nPage 2 of 2`],
 'line end':(a,b)=>[`First line of the page\nSome text before ${a}\n${b} and text after`]};
for(const edition of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']){
 const html=fs.readFileSync(edition,'utf8');const c=vm.createContext({fileQueue:[],console});
 vm.runInContext(html.slice(html.indexOf('        // Document structure: pages -> blocks'),html.indexOf('        // State management')),c);
 const divided=()=>js(c.dividedPiiFindings(1)),ordinary=()=>js(c.computePiiCorpus({failedDetectors:[]},1));
 const t=(name,f)=>test(`${edition}: ${name}`,f);
 const redact=findings=>{const parts=findings.flatMap(f=>f.parts||[f]).map(p=>({...p,action:'redact',status:'resolved'}));for(const item of c.fileQueue){const mine=parts.filter(p=>p.fileId===item.id);if(mine.length)item.text=c.redactReviewedText(item.text,mine);}};
 for(const [place,make] of Object.entries(places))t(`${place}: each identifier, divided at each position, is found and both parts are removed`,()=>{
  let count=0;
  for(const [type,all] of Object.entries(values))for(const value of all)for(let i=1;i<value.length;i++){
   const a=value.slice(0,i),b=value.slice(i);if(a!==a.trim()||b!==b.trim())continue;
   const where=`${place}: ${a} | ${b}`;const before=make(a,b);c.fileQueue=pdf(before);
   const found=divided().filter(f=>f.parts[0].match===a&&f.parts[1].match===b),seen=ordinary();
   if(!found.length){ // The detectors see the value, or one side is a complete value.
    assert(seen.some(f=>f.type===type),where);redact(seen);assert(!c.fileQueue.map(f=>f.text).join('').includes(value),where);continue;}
   count++;assert(found.some(f=>f.type===type||f.type==='SSN'),where);
   if(clear.has(value)&&!seen.some(f=>f.type===type))assert(found.some(f=>f.severity==='high'&&f.action==='redact'),where+' is clear');
   for(const f of found){assert(['high','medium'].includes(f.severity));assert.equal(f.status,'pending');assert.match(f.id,/^pii_[0-9a-f]{64}$/);assert(!f.masked.includes(value.slice(0,-4)));assert.equal(f.field,place==='line end'?'line end':'page break');}
   redact(found);
   const mark=`[REDACTED_${[...found].map(f=>f.type).sort()[0]}]`;
   assert.deepEqual(c.fileQueue.map(f=>f.text.replace(/\[REDACTED_[A-Z_]+\]/g,mark)),make(mark,mark),where+': other text is the same');
   assert.deepEqual(divided(),[],where+': second scan');
  }
  assert(count>100,String(count));
 });
 t('a clear value that is divided blocks the export; only digits do not block',()=>{
  const severity=(...pages)=>{c.fileQueue=pdf(pages);return divided().map(f=>f.type+' '+f.severity);};
  assert.deepEqual(severity('call 219-09-99','99 now'),['SSN high']);assert.deepEqual(severity('call 2190','99999 now'),['SSN medium']);
  assert.deepEqual(severity('Her SSN is 2190','99999 now'),['SSN high']);assert.deepEqual(severity('Acct: 123456','78 end'),['BANK_ACCOUNT medium']);
  assert.deepEqual(severity('the value 21-','3456789 end'),['EIN_OR_ROUTING high']);assert.deepEqual(severity('PBGC IM 05-09','12345 persons'),['EIN_OR_ROUTING medium']);
  assert.deepEqual(severity('card 4111 1111 1111 1','112 end'),[],'the check digit is wrong');
  assert.deepEqual(severity('line 3','12-05-2024 letter'),['SSN medium'],'a date');
 });
 t('a label with a number and a number on the next line do not block; the finding stays visible or is absent',()=>{
  const high=(...pages)=>{c.fileQueue=pdf(pages);return divided().filter(f=>f.severity==='high').map(f=>f.type);};
  for(const text of ['Benefit: 88\n144 months of service','Participant: 5\n2019 plan year','Claim #12\n250 Main St','Annuity: 12\n01/02/2024 received','Annuity: 12345\n01/02/2024 received','Pay account: 12345\n2024-01-02 received','Participant: 5012\n2019 plan year','Lot 437-88\n6797 units','Case no. 437-88\n6797 pages'])assert.deepEqual(high(text),[],text);
  for(const text of ['The letter is for acct #: 4821\n37 and others','Her number is 219-09\n9999 on file','SS# 2190\n99999 end','Soc. Sec. No. 2190\n99999 end','S.S.N. 2190\n99999 end','SSN\n2190\n99999 end'])assert.equal(high(text).length,1,text);
  for(const text of ['Name\n219\n09-9999\nend','Name\n21\n9-09-9999\nend','call 219-09-\n9999-01 end','Her ID number 219-09\n9999 end','Participant no. 219-09\n9999 end','call 212-5\n55-0187/0188 end','Acct: 12345\n67890','Acct: 1234\n567','Account: 12345\n67890 end','Plan no 123-\n456789 end','Plan no 123-\n456789-01 end','Pay acct: 12345\n67890-01 end'])assert.equal(high(text).length,1,text);
  assert.deepEqual(high('Some text 219\nPage 1 of 2','09-9999 end\nPage 2 of 2'),['SSN']);assert.deepEqual(high('Some text\n219\nPage 1 of 2','09-9999 end\nPage 2 of 2'),['SSN']);
  assert.deepEqual(high('Some text\n12','3-45-6789 end'),[],'a page number before a number');
  assert.deepEqual(high('Some text 219','-09-9999 end'),['SSN']);
 });
 t('a date or five lines that each page repeats can be the footer',()=>{
  const page=(text,footer)=>[text,...footer].join('\n');
  for(const footer of [['12/31/2024'],['Plan records','Synthetic department','Room of records','Third floor']])for(const [a,b] of [['219-09-','9999'],['219-09-99','99']]){
   c.fileQueue=pdf([page('Some text '+a,footer),page(b+' and text',footer)]);assert.deepEqual(divided().filter(f=>f.severity==='high').map(f=>f.parts.map(p=>p.match)),[[a,b]],footer+a);}
 });
 t('an e-mail address around a footer: redaction does not change the footer and the header',()=>{
  for(const value of ['jane.roe@example.com','a.b@mail-host.example.org'])for(let i=1;i<value.length;i++){const a=value.slice(0,i),b=value.slice(i);const make=(x,y)=>[`Head line\nText ${x}\nPlan records`,`Head line\n${y} and text\nPlan records`];
   c.fileQueue=pdf(make(a,b));const found=divided();if(!found.some(f=>f.parts[0].match===a&&f.parts[1].match===b))continue;
   redact(found);assert.deepEqual(c.fileQueue.map(f=>f.text),make('[REDACTED_EMAIL]','[REDACTED_EMAIL]'),a+'|'+b);}
 });
 t('a decision on a possible value is not used when the value becomes clear',()=>{
  const id=text=>{c.fileQueue=pdf([text]);const [f]=divided();return [f.severity,f.id];};const [s1,a]=id('call xyz 2190\n99999 now'),[s2,b]=id('call SSN 2190\n99999 now');
  assert.deepEqual([s1,s2],['medium','high']);assert.notEqual(a,b);
 });
 t('the layout gives the line ends of searchable PDF pages; rows of tables and sheets are not wrapped lines',()=>{
  const text='Some text 219-09-99 99 and more';const line=(start,end,extra)=>({start,end,confidence:null,bbox:null,block:0,paragraph:0,edited:false,...extra});
  c.fileQueue=pdf([text]);assert.deepEqual(divided(),[]);
  c.fileQueue[0].layout={kind:'pdf_text',lines:[line(0,19),line(20,text.length)]};assert.deepEqual(divided().map(f=>f.parts.map(p=>p.match)),[['219-09-99','99']]);
  const csv='name,2190\n99999,x';c.fileQueue=[{id:'c',name:'a.csv',status:'completed',text:csv,layout:{kind:'csv'}}];assert.deepEqual(divided(),[]);
  c.fileQueue=[{id:'t',name:'a.txt',status:'completed',text:'mail jane.roe@exam\nple.com now'}];assert.deepEqual(divided().map(f=>[f.type,f.severity,f.file]),[['EMAIL','high','a.txt']]);
 });
 t('500 pages of ordinary text: no new blocking finding, and few possible values',()=>{
  let s=7;const R=n=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)%n;},P=a=>a[R(a.length)],D=n=>Array.from({length:n},(_,i)=>i?R(10):1+R(9)).join(''),two=n=>String(n).padStart(2,'0');
  const words='the participant of plan benefit pension claim amount year annuity account date paid records under IM section page letter monthly value payment to is for and service total lump sum age at retirement in with a by office'.split(' ');
  const number=()=>P([()=>'$'+D(1)+','+D(3)+'.'+D(2),()=>D(3)+'.'+D(2),()=>String(1940+R(85)),()=>D(1+R(3)),()=>`${two(1+R(12))}/${two(1+R(28))}/${1990+R(35)}`,()=>`${two(1+R(12))}-${two(1+R(28))}-${1990+R(35)}`,()=>'IM '+two(R(20))+'-'+two(R(20)),()=>D(5),()=>D(4)+'-'+D(2),()=>D(1)+'.'+D(1),()=>R(99)+'%',()=>D(1+R(2))+'-'+D(1+R(2)),()=>'Section '+D(1)+'.'+D(2)+'(a)'])();
  const kinds={prose:[()=>{const all=[];for(let l=0;l<45;l++){let line='';while(line.length<80)line+=(line?' ':'')+(R(7)?P(words):number());all.push(line);}return all;},60],
   list:[()=>Array.from({length:45},(_,i)=>`${i+1}. ${P(words)} ${P(words)} ${number()} ${R(2)?number():P(words)}`),5],table:[()=>Array.from({length:45},()=>[P(words)+' '+P(words),number(),number(),number()].join('   ')),5]};
  for(const [kind,[lines,most]] of Object.entries(kinds)){
   c.fileQueue=pdf(Array.from({length:500},(_,i)=>['Plan records department',...lines(),`Page ${i+1} of 500`].join('\n')));
   const found=divided();assert.deepEqual(found.filter(f=>f.severity==='high').map(f=>f.parts.map(p=>p.match)),[],kind);assert(found.length<=most,`${kind}: ${found.length}`);
  }
 });
}
