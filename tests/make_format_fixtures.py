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
