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
urls = {url: './vendor/' + file for url, file in assets.items()}
# Tesseract takes directories for the core and the language models.
urls['https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1'] = './vendor/core'
urls['https://cdn.jsdelivr.net/npm/@tesseract.js-data/${lang}@1.0.0/4.0.0'] = './vendor/langs'
count = 0
for url in sorted(urls, key=len, reverse=True):
    count += html.count(url)
    html = html.replace(url, urls[url])
if count != 11 or '//cdn' in html:
    sys.exit(f'Unexpected library URLs in the CDN edition ({count} replaced)')
out.mkdir(parents=True, exist_ok=True)
shutil.copytree(ROOT / 'o-bulk-ocr-studio/vendor', out / 'vendor', dirs_exist_ok=True)
(out / 'index.html').write_text(html, encoding='utf-8')
print(f'CDN test copy: {out}/index.html, {count} URLs replaced')
