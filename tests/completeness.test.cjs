// A page is complete only if all of its visible text content is read.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const file of ['bulk-ocr-app/index.html','o-bulk-ocr-studio/index.html']){
 const html=fs.readFileSync(file,'utf8');const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>0&&j>i,a);return html.slice(i,j);};
 const c=vm.createContext({console});vm.runInContext(part('const LOW_CONFIDENCE','// Move the layout after text edits.')+part('const REVIEW_REASONS','async function readPage(')+';globalThis.REASONS=REVIEW_REASONS;',c);
 const js=x=>JSON.parse(JSON.stringify(x));
 const page=(w=640,h=800)=>{const data=new Uint8ClampedArray(w*h*4).fill(255);return {data,width:w,height:h,rect(x0,y0,x1,y1,v=0){for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*w+x)*4;data[i]=data[i+1]=data[i+2]=v;}return this;},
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
 t('each review reason has a text',()=>{for(const r of ['ocr_failed','no_text_found','content_not_read','low_confidence','text_layer_differs','older_version'])assert(c.REASONS[r]);});
}
