import pathlib, pyzipper
p=pathlib.Path('test-results/synthetic-aes.zip')
expected={
 'document-0001.txt':b'Synthetic export content 24680',
 'document-0002.txt':'Duplicate path content Ω'.encode(),
 'document-0003.txt':'Unicode filename and text café'.encode(),
 'document-0004.txt':b''
}
with pyzipper.AESZipFile(p) as z:
 infos=z.infolist(); names=[i.filename for i in infos]
 assert len(infos)==5 and len(set(names))==5, names
 assert all(i.wz_aes_strength==3 for i in infos), 'not all entries use AES-256'
 assert not any('123-45-6789' in n or 'participant' in n for n in names), names
 z.setpassword(b'Synthetic-Test-Password-93!')
 for name,content in expected.items():
  entry=next(n for n in names if n.endswith('/'+name))
  assert z.read(entry)==content,(entry,z.read(entry))
 merged=next(n for n in names if n.endswith('/_merged_all_documents.txt'))
 data=z.read(merged).decode('utf-8')
 for needle in ['=== DOCUMENT 1 ===','Synthetic export content 24680','Duplicate path content Ω','Unicode filename and text café','=== DOCUMENT 4 ===']:
  assert needle in data, needle
 z.setpassword(b'wrong')
 try: z.read(merged)
 except (RuntimeError, pyzipper.BadZipFile): pass
 else: raise AssertionError('incorrect password unexpectedly extracted entry')
 z.setpassword(None)
 try: z.read(merged)
 except (RuntimeError, pyzipper.BadZipFile): pass
 else: raise AssertionError('unencrypted extraction unexpectedly succeeded')
print('PASS independent AES-256 multi-document ZIP, duplicate source names, Unicode, empty text, sanitized names, correct/wrong/no password')
