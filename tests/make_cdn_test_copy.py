#!/usr/bin/env python3
"""Make a local copy of the CDN edition, so that the unchanged file:// specs can run on it.

Only the pinned library URLs are replaced, with paths to the same bytes in vendor/.
Any other external library URL stays, and the specs then fail on the request.
"""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1])
assets = json.loads((ROOT / 'tests/cdn-assets.json').read_text())
html = (ROOT / 'bulk-ocr-app/index.html').read_text(encoding='utf-8')
# A file:// page cannot read a CDN worker, engine or model from disk. Thus the copy uses the offline OCR loader.
# editions.spec.cjs tests the real CDN loader.
loaders = [(ROOT / f'src/editions/{edition}/tesseract-paths.js').read_text(encoding='utf-8') for edition in ('cdn', 'offline')]
if html.count(loaders[0]) != 1:
    sys.exit('The CDN OCR loader is not in the CDN edition')
html = html.replace(*loaders)
worker = (ROOT / 'src/editions/offline/worker.html').read_text(encoding='utf-8')
at = html.rindex('</body>')
html = html[:at] + worker + html[at:]
urls = {url: './vendor/' + file for url, file in assets.items()}
count = 0
for url in sorted(urls, key=len, reverse=True):
    count += html.count(url)
    html = html.replace(url, urls[url])
if count != 8 or '//cdn' in html.replace(worker, ''):
    sys.exit(f'Unexpected library URLs in the CDN edition ({count} replaced)')
out.mkdir(parents=True, exist_ok=True)
shutil.copytree(ROOT / 'o-bulk-ocr-studio/vendor', out / 'vendor', dirs_exist_ok=True)
(out / 'index.html').write_text(html, encoding='utf-8')
print(f'CDN test copy: {out}/index.html, {count} URLs replaced')
