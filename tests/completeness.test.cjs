// A page is complete only if all of its visible text content is read.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const file of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']){
 const html=fs.readFileSync(file,'utf8');const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>0&&j>i,a);return html.slice(i,j);};
 const c=vm.createContext({console});vm.runInContext(part('const LOW_CONFIDENCE','// Move the layout after text edits.')+part('const REVIEW_REASONS','async function readPage(')+';globalThis.REASONS=REVIEW_REASONS;',c);
 const js=x=>JSON.parse(JSON.stringify(x));
 const page=(w=640,h=800)=>{const data=new Uint8ClampedArray(w*h*4).fill(255);return {pixels:(y,n)=>data.subarray(y*w*4,(y+n)*w*4),width:w,height:h,rect(x0,y0,x1,y1,v=0){for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*w+x)*4;data[i]=data[i+1]=data[i+2]=v;}return this;},
  // Strokes with the density of printed text.
  text(x0,y0,width,height=20,v=0){for(let x=x0;x<x0+width;x+=7)this.rect(x,y0,x+2,y0+height,v);return this;}};};
 const t=(name,f)=>test(`${file}: ${name}`,f);
 t('blank page, lines, borders and dots are not text',()=>{
  const p=page().rect(40,100,600,102).rect(40,100,42,700).rect(598,100,600,700).rect(0,0,640,30,60);for(let x=50;x<590;x+=6)p.rect(x,300,x+2,302);
  assert.deepEqual(js(c.visibleContent(p,[])),[]);assert.deepEqual(js(c.visibleContent(page(),[])),[]);
 });
 t('text outside the known boxes is found, also light on dark; text inside is not',()=>{
  assert.equal(c.visibleContent(page().text(100,200,200),[]).length,1);assert.equal(c.visibleContent(page().text(100,200,200),[[95,195,310,225]]).length,0);
  assert.equal(c.visibleContent(page().rect(0,100,640,300,30).text(100,200,200,20,240),[]).length,1);assert.equal(c.visibleContent(page().text(300,400,30,16),[]).length,1,'a short word');
 });
 t('not read: a text line or a large area; not a small mark',()=>{
  const v=p=>c.contentNotRead(c.visibleContent(p,[]),p);
  assert.equal(v(page().text(100,200,200)),true);assert.equal(v(page().text(100,200,300,300)),true);assert.equal(v(page().text(20,20,60,60)),false);assert.equal(v(page()),false);
 });
 t('vertical text is a text line; large pages are examined in bands',()=>{
  const v=p=>c.contentNotRead(c.visibleContent(p,[]),p);
  const up=page();for(let y=100;y<400;y+=7)up.rect(100,y,120,y+2);for(let y=100;y<400;y+=14)up.rect(104,y,106,y+9).rect(110,y,112,y+9).rect(116,y,118,y+9);assert.equal(v(up),true);
  assert.equal(v(page(640,2300).text(100,1015,200,20)),true,'text across the edge of a band');
 });
 t('normal sentences look normal; text of a wrong character map does not',()=>{
  assert.equal(c.textLooksNormal('This is the amount of the benefit that we pay to you for each month of the year'),true);
  assert.equal(c.textLooksNormal('El pago mensual de la pensión es para el participante y su cónyuge en el año'),true);
  assert.equal(c.textLooksNormal('Uijt qbhf ibt uif psejobsz ufyu pg b mfuufs up uif qbsujdjqbou boe ju'),false);
  assert.equal(c.textLooksNormal('Total 1,250.00 2,300.00'),true);assert.equal(c.textLooksNormal('Synthetic PDF page one'),true);assert.equal(c.textLooksNormal('Dmbjn sfdpse TTO; 32:-1:'),false,'a very short text');assert.equal(c.textLooksNormal('1,250.00 2,300.00'),true);assert.equal(c.textLooksNormal('Total \uFFFD\uFFFD'),false);
 });
 t('a vertical row of short uncertain words is vertical text; bullets, numbers and a table border are not',()=>{
  const row=(n,step,conf,text,w=20)=>Array.from({length:n},(_,i)=>({text,confidence:conf,bbox:{x0:100,y0:100+i*step,x1:100+w,y1:118+i*step}}));
  assert.equal(c.verticalWords(row(5,20,50,'~N')),true);assert.equal(c.verticalWords(row(5,20,95,'12')),false);assert.equal(c.verticalWords(row(5,80,50,'o')),false);assert.equal(c.verticalWords(row(5,20,50,'|',4)),false);
 });
 t('a row of dots that OCR reads as letters is not lost text; a value of normal height is',()=>{
  const line=Object.assign([100,100,400,133,0,10],{notRead:'line'});const w=(text,h)=>({text,confidence:5,bbox:{x0:110,y0:130-h,x1:390,y1:130}});
  assert.equal(c.leaderNoise(w('....ccevicc..',12),[line]),true);assert.equal(c.leaderNoise(w('overran',4),[line]),true);assert.equal(c.leaderNoise(w('Jane Roe....',18),[line]),false);assert.equal(c.leaderNoise(w('219099999',12),[line]),false);
 });
 t('a group of uncertain words is found, also on a page with good words; single uncertain words are not a group',()=>{
  const w=(text,confidence,x,y)=>({text,confidence,bbox:{x0:x,y0:y,x1:x+text.length*12,y1:y+20}});const good=Array.from({length:30},(_,i)=>w('benefit',96,100,i*40));
  assert.equal(c.uncertainGroup([...good,w('ReCE',31,400,100),w('710-09',16,410,125),w('0324',50,460,100)]),true);assert.equal(c.uncertainGroup([...good,w('ReCE',31,400,100),w('710-09',16,410,500),w('0324',50,460,900)]),false);assert.equal(c.uncertainGroup(good),false);
 });
 t('an image or field on native text must show the same text',()=>{
  const text='SSN: XXX-XX-XXXX State TX';const boxes=[[100,100,300,130,0,16],[100,200,250,230,17,25]];const w=(t,x,y,confidence=30)=>({text:t,confidence,bbox:{x0:x,y0:y,x1:x+t.length*10,y1:y+20}});
  const differs=(area,...words)=>c.overlayDiffers(text,boxes,[area],words);
  assert.equal(differs([150,100,300,130],w('219-09-9999',160,105)),true);assert.equal(differs([150,100,300,130],w('XXX-XX-XXXX',160,105)),false);
  assert.equal(differs([180,200,250,230],w('OH',190,205,80)),true);assert.equal(differs([180,200,250,230],w('TX',190,205,80)),false);
  assert.equal(differs([150,100,300,130,1]),true,'a field with a value that OCR does not see');assert.equal(differs([150,100,300,130]),false);assert.equal(differs([400,400,500,430,1]),false,'not on native text');
 });
 t('fill-in lines and diagonal text do not hide other text',()=>{
  const viewport={convertToViewportPoint:(x,y)=>[x,800-y]};const item=(str,x,y,width,t=[12,0,0,12])=>({str,transform:[...t,x,y],width,height:12});
  const text='SSN: ________ Date: ........ end DRAFT';const b=c.pdfTextBoxes([item('SSN: ________ Date: ........ end',50,700,320),item('DRAFT',200,200,200,[40,40,-40,40])],viewport,text);
  assert.deepEqual(js(b.map(x=>[text.slice(x[4],x[5]),x.notRead||null])),[['SSN:',null],['________','line'],['Date:',null],['........','line'],['end',null],['DRAFT','diagonal']]);
  assert.equal(c.onBox({x0:b[1][0]+5,y0:b[1][1]+2,x1:b[1][2]-5,y1:b[1][3]-2},b),false);assert.equal(c.onBox({x0:b[0][0]+3,y0:b[0][1]+2,x1:b[0][2]-3,y1:b[0][3]-2},b),true);
 });
 const box=(x0,y0,x1,y1)=>({x0,y0,x1,y1});
 const word=(text,x0,y,confidence=95)=>({text,confidence,bbox:box(x0,y,x0+text.length*10,y+20)});
 const ocr=(...lines)=>[{bbox:box(0,0,600,800),paragraphs:[{lines:lines.map(words=>({words}))}]}];
 const native=(...items)=>{let text='';const lines=[],boxes=[];for(const [s,x,y] of items){if(text)text+=' ';const start=text.length;text+=s;const b=box(x,y,x+s.length*10,y+20);boxes.push([b.x0,b.y0,b.x1,b.y1,start,text.length]);const l=lines.at(-1);if(l&&l.bbox.y1===b.y1){l.end=text.length;l.bbox.x1=b.x1;}else lines.push({start,end:text.length,confidence:null,bbox:b,block:lines.length,paragraph:0,edited:false});}return [text,{kind:'pdf_text',lines},boxes];};
 const check=r=>{let at=0;for(const l of r.layout.lines){assert(l.start>=at&&l.end>l.start);assert.equal(r.text.slice(at,l.start).trim(),'');at=l.end;}assert.equal(r.text.slice(at).trim(),'');for(const w of r.lowConfidenceWords)assert.equal(r.text.slice(w.start,w.start+w.text.length),w.text);return r;};
 t('merge: no duplicate header, scanned lines between header and footer',()=>{
  const r=check(c.mergeOcr(...native(['Plan header',100,20],['Page footer',100,760]),ocr([word('Plan',100,20),word('header',150,20)],[word('scanned',100,200),word('one',200,200,60)],[word('scanned',100,240),word('two',200,240)],[word('Page',100,760),word('footer',150,760)])));
  assert.equal(r.text,'Plan header\nscanned one\nscanned two\nPage footer');assert.equal(r.added,4);assert.deepEqual(js(r.lowConfidenceWords).map(w=>[w.text,w.confidence]),[['one',60]]);assert.equal(r.layout.kind,'hybrid');
 });
 t('merge: scanned labels and typed values of one row are in order',()=>{
  const r=check(c.mergeOcr(...native(['Person',160,100],['04/12/1951',460,100]),ocr([word('Name:',100,100),word('Person',160,100),word('DOB:',410,100),word('04/12/1951',460,100)])));
  assert.equal(r.text,'Name: Person DOB: 04/12/1951');
 });
 t('merge: a scanned column beside native text does not go between its lines',()=>{
  const r=check(c.mergeOcr(...native(['left one',20,100],['left two',20,130]),[{bbox:box(400,90,600,160),paragraphs:[{lines:[{words:[word('right',400,100),word('A',470,100)]},{words:[word('right',400,130),word('B',470,130)]}]}]}]));
  assert.equal(r.text,'left one left two\nright A\nright B');
 });
 t('merge: a text layer that is narrower than the scan gives no duplicate; a real second value stays',()=>{
  const [text,layout,boxes]=native(['retired 1998',100,100]);
  assert.equal(c.mergeOcr(text,layout,boxes,ocr([word('retired',100,100),word('1998',230,100)])).added,0);
  assert.equal(check(c.mergeOcr(text,layout,boxes,ocr([word('retired',100,100),word('1998',180,100),word('1998',240,100)]))).text,'retired 1998 1998');
  assert.equal(check(c.mergeOcr(text,layout,boxes,ocr([word('retired',100,100)],[word('1998',100,300)]))).text,'retired 1998\n1998');
 });
 t('merge: an edited or missing native layout keeps all text',()=>{
  const [text,layout,boxes]=native(['Plan header',100,20],['Page footer',100,760]);const scanned=ocr([word('body',100,200)]);
  layout.lines[0].edited=true;assert.equal(check(c.mergeOcr(text,layout,boxes,scanned)).text,'Plan header\nbody\nPage footer');
  assert.equal(check(c.mergeOcr(text,null,boxes,scanned)).text,'Plan header Page footer\nbody');
 });
 t('the text layer must agree with the visible text',()=>{
  const seen=(...w)=>w.map((x,i)=>word(x,100*i,100));const all=[[0,90,900,130]];
  assert.equal(c.textLayerAgrees('Benefit amount dollars year',all,seen('Benefit','amount','dollars')),true);
  assert.equal(c.textLayerAgrees('Qzx wvk jjq pplm',all,seen('Benefit','amount','dollars')),false);
  assert.equal(c.textLayerAgrees('one two three four five six seven eight nine',all,[]),false,'the layer has much text and OCR sees none');
  assert.equal(c.textLayerAgrees('Header 2024',all,[]),true,'not enough words to decide');
 });
 t('each review reason has a text',()=>{for(const r of ['ocr_failed','no_text_found','content_not_read','low_confidence','text_layer_differs','older_version','form_value_not_shown'])assert(c.REASONS[r]);});
}
