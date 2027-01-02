#!/usr/bin/env python3
"""Download each pinned CDN library and compare its bytes with the vendored file. Needs a network."""
import base64
import hashlib
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = json.loads((ROOT / 'tests/cdn-assets.json').read_text())


def fetch(url):
    for attempt in range(4):
        try:
            request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except OSError as exc:
            error = exc
            time.sleep(2 ** attempt)
    raise error


def vendored(file):
    data = (ROOT / 'o-bulk-ocr-studio/vendor' / file).read_bytes()
    return base64.b64decode(data.split(b'"')[1], validate=True) if file.startswith('ocr/') else data


def check(item):
    url, file = item
    try:
        actual = hashlib.sha256(fetch(url)).hexdigest()
    except OSError as exc:
        return f'FAIL {url}: {exc}'
    expected = hashlib.sha256(vendored(file)).hexdigest()
    return f'{"PASS" if actual == expected else "FAIL"} {url} sha256={actual}' + ('' if actual == expected else f' expected={expected}')


with ThreadPoolExecutor(4) as pool:
    results = list(pool.map(check, ASSETS.items()))
print('\n'.join(results))
sys.exit(any(line.startswith('FAIL') for line in results))
