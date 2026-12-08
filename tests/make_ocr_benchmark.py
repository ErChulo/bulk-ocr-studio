#!/usr/bin/env python3
"""Create fixed synthetic OCR pages for bounded regression measurement."""
import json, pathlib, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
out=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'tests/ocr-benchmark');out.mkdir(parents=True,exist_ok=True)
fontpath='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
font=ImageFont.truetype(fontpath,26)
refs={'eng':[],'spa':[],'degraded':[]}
for lang in ['eng','spa']:
 for page in range(5):
  lines=['SYNTHETIC BENEFIT STATEMENT']
  nums=[]
  for i in range(10):
   n=page*10+i
   date=f'06/{(n%28)+1:02d}/2025'
   amount=f'${1000+n*17:,}.25'
   ident=f'{700000000+n:09d}'
   tab=f'{(n%89)+11}.{(n%9)+1}'
   if lang=='eng': row=f'RECORD {n+1:03d} DATE {date} AMOUNT {amount} IDENTIFIER {ident} TABLE VALUE {tab}'
   else: row=f'REGISTRO {n+1:03d} FECHA {date} MONTO {amount} IDENTIFICADOR {ident} VALOR DE TABLA {tab}'
   lines.append(row);nums.extend([date,amount,ident,tab])
  text='\n'.join(lines)
  im=Image.new('RGB',(1800,1050),'white');d=ImageDraw.Draw(im)
  for j,line in enumerate(lines):d.text((48,32+j*94),line,font=font,fill='black')
  name=f'{lang}-{page+1}.png';im.save(out/name)
  refs[lang].append({'name':name,'text':text,'numbers':nums})
for i in range(3):
 text=f'DEGRADATED SYNTHETIC PAGE {i+1} DATE 06/15/2025 AMOUNT $12,345.67 IDENTIFIER {812340000+i} TABLE VALUE 65.25'
 im=Image.new('RGB',(1400,500),'white');d=ImageDraw.Draw(im);d.text((35,50),text,font=font,fill='black')
 im=im.filter(ImageFilter.GaussianBlur(1.2)).resize((700,250)).resize((1400,500))
 name=f'degraded-{i+1}.png';im.save(out/name);refs['degraded'].append({'name':name,'text':text,'numbers':[ '06/15/2025','$12,345.67',f'{812340000+i}','65.25']})
(out/'references.json').write_text(json.dumps(refs,ensure_ascii=False,indent=2)+'\n')
print('generated 10 clean pages with 100 numeric fields and 3 degraded pages')
