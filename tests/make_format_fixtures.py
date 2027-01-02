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
