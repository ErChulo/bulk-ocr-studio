from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from docx import Document
from openpyxl import Workbook
import xlwt
out=Path('tests/fixtures');out.mkdir(parents=True,exist_ok=True)
for ext,fmt,mode in [('png','PNG','RGB'),('jpg','JPEG','RGB'),('webp','WEBP','RGB'),('bmp','BMP','RGB')]:
 im=Image.new('RGB',(1200,240),'white');d=ImageDraw.Draw(im);d.text((30,70),'SYNTHETIC IMAGE 24680',fill='black',font=ImageFont.truetype('DejaVuSans-Bold.ttf',48));im.save(out/f'image.{ext}',format=fmt)
im1=Image.new('RGB',(1200,240),'white');ImageDraw.Draw(im1).text((30,70),'GIF FIRST FRAME 13579',fill='black',font=ImageFont.truetype('DejaVuSans-Bold.ttf',48))
im2=Image.new('RGB',(1200,240),'white');ImageDraw.Draw(im2).text((30,70),'GIF SECOND FRAME 99999',fill='black',font=ImageFont.truetype('DejaVuSans-Bold.ttf',48));im1.save(out/'image.gif',save_all=True,append_images=[im2],duration=250,loop=0)
for name,lines in [('clean.txt',['SYNTHETIC TEXT 12345']),('notes.md',['# Synthetic Markdown','Benefit value 67890']),('table.csv',['name,amount','Synthetic,$123.45'])]: (out/name).write_text('\n'.join(lines),encoding='utf-8')
doc=Document();doc.add_paragraph('Synthetic DOCX content 34567');doc.save(out/'sample.docx')
(out/'sample.docm').write_bytes((out/'sample.docx').read_bytes());(out/'sample.dotm').write_bytes((out/'sample.docx').read_bytes())
wb=Workbook();ws=wb.active;ws.append(['label','value']);ws.append(['Synthetic',98765]);wb.save(out/'sample.xlsx');(out/'sample.xlsm').write_bytes((out/'sample.xlsx').read_bytes())
w=xlwt.Workbook();s=w.add_sheet('Data');s.write(0,0,'Synthetic');s.write(0,1,98765);w.save(str(out/'sample.xls'))
p=canvas.Canvas(str(out/'two-page.pdf'),pagesize=(612,792));p.drawString(72,720,'Synthetic PDF page one printed benefit 11111');p.showPage();p.drawString(72,720,'Synthetic PDF page two printed benefit 22222');p.showPage();p.save()
# A scanned, image-only single-page PDF exercises the PDF-to-OCR path.
from reportlab.lib.utils import ImageReader
scanned=canvas.Canvas(str(out/'scanned.pdf'),pagesize=(612,792));scanned.drawImage(ImageReader(str(out/'image.png')),56,580,width=500,height=100);scanned.showPage();scanned.save()
# PDF pages for the completeness tests. The scanned parts are JPEG images of synthetic text.
import io
sans=lambda size:ImageFont.truetype('DejaVuSans.ttf',size)
def scan(lines,size=(1000,600),font=36,start=60,step=110):
 im=Image.new('RGB',size,'white');d=ImageDraw.Draw(im)
 for i,line in enumerate(lines): d.text((40,start+i*step),line,fill='black',font=sans(font))
 data=io.BytesIO();im.save(data,format='JPEG',quality=92);data.seek(0);return ImageReader(data)
BODY=['The participant retired in the year 1998','Monthly benefit amount is 1250 dollars','SSN: 219-09-9999 on the scanned form']
HEADER='PLAN RECORDS DEPARTMENT - PAGE HEADER 2024'
def native(p,tag='searchable'):
 for i in range(6): p.drawString(60,700-i*24,f'Ordinary {tag} sentence number {i+1} of this page.')
def hybrid(p,lines=BODY):
 p.drawString(60,740,HEADER);p.drawImage(scan(lines),50,380,width=500,height=300);p.drawString(60,60,'Footer of the plan document')
def pdf(name,*pages):
 p=canvas.Canvas(str(out/name),pagesize=(612,792),invariant=1)
 for page in pages: page(p);p.showPage()
 p.save()
def hidden(lines):
 def page(p):
  p.drawImage(scan(BODY),50,380,width=500,height=300)
  for line,y in zip(lines,(640,585,530)):
   t=p.beginText(70,y);t.setFont('Helvetica',18);t.setTextRenderMode(3);t.textOut(line);p.drawText(t)
 return page
def drawing(p):
 native(p);p.setLineWidth(1)
 for i in range(6): p.line(60,500-i*25,550,500-i*25)
 for i in range(4): p.line(60+i*163,500,60+i*163,375)
 p.setFillColorRGB(.1,.3,.6);p.circle(520,750,24,fill=1,stroke=0);p.rect(480,722,80,4,fill=1,stroke=0);p.setFillColorRGB(0,0,0)
 for r in range(5):
  for c in range(3): p.drawString(66+c*163,482-r*25,f'Cell {r+1}{c+1}')
def form(p):
 # A scanned form with typed values: labels are in the image, values are text.
 im=Image.new('RGB',(1000,200),'white');d=ImageDraw.Draw(im)
 d.text((40,70),'Name:',fill='black',font=sans(32));d.text((500,70),'Date of birth:',fill='black',font=sans(32))
 data=io.BytesIO();im.save(data,format='PNG');data.seek(0);p.drawImage(ImageReader(data),50,600,width=500,height=100)
 p.setFont('Helvetica',16);p.drawString(125,650,'Synthetic Person');p.drawString(422,650,'04/12/1951')
def shapes(p):
 for i in range(14):
  for j in range(10):
   if (i*7+j*3)%4: p.circle(120+i*26,300+j*26,(i*5+j*3)%9+3,fill=(i+j)%2,stroke=1)
pdf('searchable.pdf',native);pdf('hybrid.pdf',hybrid);pdf('mixed.pdf',native,lambda p:p.drawImage(scan(BODY[:2]),50,380,width=500,height=300),lambda p:hybrid(p,BODY[:2]))
pdf('hidden-wrong.pdf',hidden(['Qzx wvk jjq pplm rrt','Bbnm ghtt yyuo llkk','Ccvb sdff wwer ttyy']));pdf('hidden-good.pdf',hidden(BODY))
pdf('blank.pdf',lambda p:None);pdf('drawing.pdf',drawing);pdf('form.pdf',form);pdf('no-text.pdf',shapes)
# Text inside the box of other text, vertical text, small text on a large page, pale text, and a font with a wrong character map.
SSN='219-09-9999'
def label(p,text,y): p.setFont('Helvetica',12);p.drawString(60,y,text)
def value(p,x,y): p.acroForm.textfield(name=f'v{y}',value=SSN,x=x,y=y-3,width=110,height=16,borderWidth=0,fontSize=11,forceBorder=False)
def filled(p): native(p);label(p,'SSN: ____________________  Date: ______________',500);value(p,95,500)
def dotted(p): native(p);label(p,'Name: ..............................  SSN: ..............................',500);value(p,270,500)
def typed(line):
 def page(p): native(p);label(p,line,500);p.drawImage(scan([SSN],(360,50),36,4),98,499,120,16.7)
 return page
def watermark(p,word): p.saveState();p.translate(300,400);p.rotate(50);p.setFont('Helvetica',80);p.setFillGray(.85);p.drawCentredString(0,0,word);p.restoreState()
def stamped(p): native(p);watermark(p,'CONFIDENTIAL');p.drawImage(scan(['Name Jane Roe','SSN '+SSN,'Amount 1250'],(700,220),40,10,65),150,350,280,88)
def draft(p): p.drawImage(scan(['SSN '+SSN,'Jane Roe'],(1700,2200),44,1000,70),200,0,612,792);watermark(p,'DRAFT')
def upright(text,font=36):
 im=Image.new('RGB',(560,50),'white');ImageDraw.Draw(im).text((5,2),text,fill='black',font=sans(font));data=io.BytesIO();im.rotate(90,expand=True).save(data,format='PNG');data.seek(0);return ImageReader(data)
def margin(p): native(p);p.drawImage(upright(f'SSN {SSN} FORM A'),30,300,16,179)
def pale(p):
 native(p);im=Image.new('RGB',(600,60),'white');ImageDraw.Draw(im).text((20,8),'SSN '+SSN,fill=(216,216,216),font=sans(40));data=io.BytesIO();im.save(data,format='PNG');data.seek(0);p.drawImage(ImageReader(data),60,400,200,20)
pdf('filled-lines.pdf',typed('SSN: ____________________  Date: ______________'),typed('SSN: ........................................  Date: ....................'),filled,dotted);pdf('watermark.pdf',stamped,draft);pdf('margin.pdf',margin);pdf('pale.pdf',pale)
sheet=canvas.Canvas(str(out/'large-sheet.pdf'),pagesize=(2384,3370),invariant=1);sheet.setFont('Helvetica',20);sheet.drawString(100,3000,'The title of this large drawing sheet is native text');sheet.drawImage(scan(['SSN '+SSN],(600,60),40,8),300,1500,110,11);sheet.showPage();sheet.save()
# The character map of this font moves each letter: the page shows normal text, but the PDF gives other characters.
def objects(*parts):
 data=b'%PDF-1.6\n';offsets=[]
 for i,part in enumerate(parts): offsets.append(len(data));data+=b'%d 0 obj\n'%(i+1)+part+b'\nendobj\n'
 at=len(data);data+=b'xref\n0 %d\n0000000000 65535 f \n'%(len(parts)+1)+b''.join(b'%010d 00000 n \n'%o for o in offsets)+b'trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF'%(len(parts)+1,at);return data
def stream(s): return b'<</Length %d>>\nstream\n'%len(s)+s+b'\nendstream'
cmap=b'/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 2 beginbfrange <20> <2F> <0020> <30> <7A> <0031> endbfrange endcmap end end'
lines=['This page has the ordinary text of a letter to the participant','and it shows the amount of the benefit for each month','SSN: '+SSN]
content=b'BT /F1 14 Tf 60 700 Td '+b' 0 -40 Td '.join(b'(%s) Tj'%l.encode() for l in lines)+b' ET'
(out/'wrong-map.pdf').write_bytes(objects(b'<</Type/Catalog/Pages 2 0 R>>',b'<</Type/Pages/Count 1/Kids[3 0 R]>>',b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>',b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding/ToUnicode 6 0 R>>',stream(content),stream(cmap)))
# A form value without an appearance (PDF viewers draw it, the PDF library does not), a short text with a wrong
# character map, and rotated column headers.
page=b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R'
font=b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding'
short=b'BT /F1 14 Tf 60 700 Td (This page has the usual text and it shows one number) Tj 0 -40 Td (SSN:) Tj ET'
(out/'form-value.pdf').write_bytes(objects(b'<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[6 0 R]/DA(/F1 12 Tf 0 g)/DR<</Font<</F1 4 0 R>>>>>>>>',b'<</Type/Pages/Count 1/Kids[3 0 R]>>',page+b'/Annots[6 0 R]>>',font+b'>>',stream(short),b'<</Type/Annot/Subtype/Widget/FT/Tx/T(ssn)/V('+SSN.encode()+b')/DA(/F1 12 Tf 0 g)/Rect[100 650 250 670]/F 4/P 3 0 R>>'))
(out/'wrong-map-short.pdf').write_bytes(objects(b'<</Type/Catalog/Pages 2 0 R>>',b'<</Type/Pages/Count 1/Kids[3 0 R]>>',page+b'>>',font+b'/ToUnicode 6 0 R>>',stream(short.replace(b'(SSN:)',b'(SSN: '+SSN.encode()+b')')),stream(cmap)))
def headers(p):
 im=Image.new('RGB',(1700,2200),'white');d=ImageDraw.Draw(im)
 for i in range(8): d.text((150,300+i*100),'The amount of the benefit is shown in the table below',fill='black',font=sans(40))
 for k in range(5):
  h=Image.new('RGB',(170,46),'white');ImageDraw.Draw(h).text((4,2),f'Year {2018+k}',fill='black',font=sans(34));im.paste(h.rotate(90,expand=True),(300+k*200,1500));d.text((290+k*200,1700),str(100+k*11),fill='black',font=sans(34))
 data=io.BytesIO();im.save(data,format='PNG');data.seek(0);p.drawImage(ImageReader(data),0,0,612,792)
pdf('rotated-headers.pdf',headers)
# Values on printed placeholders, tilted stamps, short isolated text, and very short pages with a wrong character map.
def placeholder(line,text=None,field=None):
 def page(p):
  native(p);label(p,line,500)
  if field: p.acroForm.textfield(name='value',value=field,x=95,y=497,width=110,height=16,borderWidth=0,fontSize=11,forceBorder=False)
  else: p.drawImage(scan([text],(360,50),34,4),98,499,120,16.7)
 return page
pdf('placeholders.pdf',placeholder('SSN: XXX-XX-XXXX',SSN),placeholder('SSN: XXX-XX-XXXX',field=SSN),placeholder('SSN: (    ) (    ) (    ) (    )',SSN),placeholder('Name: (print name here)','Jane Roe'),placeholder('Name: |       |       |       |',field='Jane Roe'),placeholder('State: [Select one]','Ohio'))
pdf('empty-field.pdf',lambda p:(native(p),label(p,'Name:',500),p.acroForm.textfield(name='empty',value='',x=62,y=497,width=110,height=16,borderWidth=0,forceBorder=False)))
def letter(paint):
 def page(p):
  im=Image.new('RGB',(1700,2200),'white');d=ImageDraw.Draw(im)
  for i in range(10): d.text((150,300+i*90),f'The amount of the benefit in line {i+1} is shown in the table below',fill='black',font=sans(40))
  paint(im,d);data=io.BytesIO();im.save(data,format='PNG');data.seek(0);p.drawImage(ImageReader(data),0,0,612,792)
 return page
def stamp(angle):
 def paint(im,d):
  s=Image.new('L',(460,130),0);t=ImageDraw.Draw(s);t.text((10,8),'RECEIVED 03 2024',fill=255,font=sans(42));t.text((10,68),SSN,fill=255,font=sans(42));s=s.rotate(angle,expand=True);im.paste((0,0,0),(900,1400),s)
 return letter(paint)
def dark(text):
 def paint(im,d): d.rectangle((300,1500,470,1570),fill='black');d.text((325,1512),text,fill='white',font=sans(40))
 return letter(paint)
def side(text):
 def paint(im,d): h=Image.new('RGB',(len(text)*26+10,46),'white');ImageDraw.Draw(h).text((4,2),text,fill='black',font=sans(36));im.paste(h.rotate(90,expand=True),(60,1500))
 return letter(paint)
pdf('tilted-stamps.pdf',stamp(15),stamp(30));pdf('short-isolated.pdf',dark('4031'),dark('$812'),side('9999'),side('FORM A'))
tiny=b'BT /F1 14 Tf 60 700 Td (Claim record) Tj 0 -40 Td (SSN: '+SSN.encode()+b') Tj ET'
(out/'wrong-map-tiny.pdf').write_bytes(objects(b'<</Type/Catalog/Pages 2 0 R>>',b'<</Type/Pages/Count 1/Kids[3 0 R]>>',page+b'>>',font+b'/ToUnicode 6 0 R>>',stream(tiny),stream(cmap)))
# Framed tilted stamps, one tilted line, mid-tone labels and upside-down labels.
def mark(text,angle,size=56,frame=True):
 def paint(im,d):
  f=sans(size);w=int(f.getlength(text))+50;h=size+44;s=Image.new('L',(w,h),0);t=ImageDraw.Draw(s);t.text((25,16),text,fill=255,font=f)
  if frame: t.rectangle((3,3,w-4,h-4),outline=255,width=6)
  s=s.rotate(angle,expand=True);im.paste((0,0,0),(850,1400),s)
 return letter(paint)
def label_box(text,back,fore,turn=0):
 def paint(im,d): b=Image.new('RGB',(190,70),back);ImageDraw.Draw(b).text((28,12),text,fill=fore,font=sans(40));im.paste(b.rotate(turn,expand=True),(300,1500))
 return letter(paint)
pdf('framed-stamps.pdf',mark('RECEIVED',6),mark('COPY',8),mark('SSN '+SSN,20,40,False),mark('SSN '+SSN,60,40,False))
pdf('tone-labels.pdf',label_box('Total',(120,120,120),'white'),label_box('4031',(235,130,130),'white'),label_box('4031','white','black',180),label_box('4031','black','white',180))
# Two complex graphics use many OCR calls of the second pass. The small label must not be lost without a warning.
import random
def codes(im,d):
 r=random.Random(7)
 for k in range(2):
  for i in range(29):
   for j in range(29):
    if r.random()<.5: d.rectangle((700+k*420+i*12,1350+j*12,711+k*420+i*12,1361+j*12),fill='black')
 d.rectangle((300,1500,470,1570),fill='black');d.text((325,1512),'4031',fill='white',font=sans(40))
pdf('two-codes.pdf',letter(codes))
# Values that a page break, a footer and a line end divide (searchable text, and the same as a scan).
RUNNING='Synthetic plan records';
def split_page(number,lines):
 def page(p):
  p.setFont('Helvetica',12)
  for i,line in enumerate([RUNNING,*lines,RUNNING+' department',f'Page {number} of 2']): p.drawString(60,720-i*24,line)
 return page
SPLIT=[['This synthetic page has ordinary words and a value at its end.','Write to jane.roe@exam','ple.com for the letter.','The number is 219-09-99'],['99 and the text continues on this page with ordinary words.','The phone is 212-555-0187 for questions about the plan.']]
pdf('divided.pdf',*[split_page(i+1,lines) for i,lines in enumerate(SPLIT)])
pdf('divided-scan.pdf',*[lambda p,lines=lines:p.drawImage(scan(lines,(1300,600),34,60,100),40,400,width=530,height=245) for lines in SPLIT])
