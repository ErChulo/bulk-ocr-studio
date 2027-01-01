#!/usr/bin/env python3
import hashlib,json,sys,zipfile
from verify_offline_notices import verify_archive_notices
p=sys.argv[1]
with zipfile.ZipFile(p) as z:
 files={n for n in z.namelist() if n!='o-bulk-ocr-studio/RELEASE-MANIFEST.json'}
 m=json.loads(z.read('o-bulk-ocr-studio/RELEASE-MANIFEST.json'))
 expected=set(m['files'])
 assert files==expected, f'missing={sorted(expected-files)} extra={sorted(files-expected)}'
 for name,digest in m['files'].items():
  actual=hashlib.sha256(z.read(name)).hexdigest()
  assert actual==digest, f'checksum mismatch: {name}'
 notice_count, unresolved_count = verify_archive_notices(z)
print(f'PASS archive source-backed notices: {notice_count}; unresolved provenance records: {unresolved_count}')
print(f'PASS archive manifest: {len(files)} files verified')
