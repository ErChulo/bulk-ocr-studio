import pathlib, pyzipper
p=pathlib.Path('test-results/synthetic-aes.zip')
with pyzipper.AESZipFile(p) as z:
    info=z.infolist()
    assert info and all(i.wz_aes_strength==3 for i in info), 'not all entries use AES-256'
    z.setpassword(b'Synthetic-Test-Password-93!')
    assert z.read(info[0].filename)==b'Synthetic export content 24680'
    z.setpassword(b'wrong')
    try: z.read(info[0].filename)
    except (RuntimeError, pyzipper.BadZipFile): pass
    else: raise AssertionError('incorrect password unexpectedly extracted entry')
    z.setpassword(None)
    try: z.read(info[0].filename)
    except (RuntimeError, pyzipper.BadZipFile): pass
    else: raise AssertionError('unencrypted extraction unexpectedly succeeded')
print('PASS independent AES-256 ZIP encryption, correct/wrong/no password, content')
