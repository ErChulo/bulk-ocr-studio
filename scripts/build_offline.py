#!/usr/bin/env python3
"""Build a deterministic, self-contained offline folder archive."""
import hashlib, json, os, pathlib, sys, zipfile
sys.dont_write_bytecode = True
from build_editions import build

ROOT = pathlib.Path(__file__).resolve().parents[1]
build(ROOT, check=True)  # Reject an edition that differs from src/ before packaging.
SOURCE = ROOT / 'o-bulk-ocr-studio'
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'dist')
OUT.mkdir(parents=True, exist_ok=True)
files = sorted(p for p in SOURCE.rglob('*') if p.is_file())
version = (ROOT / 'VERSION').read_text().strip()
entries = {p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest() for p in files}
manifest = json.dumps({'name':'Bulk OCR Studio Offline Distribution','version':version,'files':entries}, ensure_ascii=False, indent=2) + '\n'
archive = OUT / 'Bulk-OCR-Studio-Offline.zip'
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for p in files:
        name = p.relative_to(ROOT).as_posix()
        info = zipfile.ZipInfo(name, (1980,1,1,0,0,0)); info.compress_type=zipfile.ZIP_DEFLATED; info.external_attr=0o100644<<16
        z.writestr(info, p.read_bytes())
    info = zipfile.ZipInfo('o-bulk-ocr-studio/RELEASE-MANIFEST.json', (1980,1,1,0,0,0)); info.compress_type=zipfile.ZIP_DEFLATED; info.external_attr=0o100644<<16
    z.writestr(info, manifest.encode())
digest=hashlib.sha256(archive.read_bytes()).hexdigest()
(OUT/'Bulk-OCR-Studio-Offline.zip.sha256').write_text(f'{digest}  {archive.name}\n')
print(f'{archive} {archive.stat().st_size} bytes sha256={digest}')
