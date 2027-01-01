#!/usr/bin/env python3
"""Generate both index.html editions from src/ and copy the shared files, or check them without writes.

Markers in src/ (an include marker must be alone on its line):
  @@include:PATH      contents of src/PATH; edition/PATH reads src/editions/<edition>/PATH
  @@NAME@@            value from src/editions/<edition>/edition.json, or VERSION
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EDITIONS = {'cdn': 'bulk-ocr-app/index.html', 'offline': 'o-bulk-ocr-studio/index.html'}
COPIES = {'schema/bulk-ocr-export.schema.json': 'o-bulk-ocr-studio/bulk-ocr-export.schema.json',
          'KNOWN_LIMITATIONS.md': 'o-bulk-ocr-studio/KNOWN_LIMITATIONS.md'}
TEMPLATE = 'app.html'
INCLUDE = re.compile(rb'^[ \t]*(?:<!--|//|/\*)[ \t]*@@include:([^\s*]+)[ \t]*(?:-->|\*/)?\n', re.M)
TOKEN = re.compile(rb'@@([A-Z][A-Z_]*)@@')


def expand(path, edition, root, tokens, active=()):
    """Return the file contents with includes and tokens replaced. Reject cycles and unknown names."""
    name = f'editions/{edition}/{path[8:]}' if path.startswith('edition/') else path
    if name in active:
        raise ValueError(f'Include cycle: {name}')
    data = (root / 'src' / name).read_bytes()
    if b'\r' in data or (data and not data.endswith(b'\n')):
        raise ValueError(f'Source must use LF line ends and end with one: src/{name}')

    def token(match):
        key = match[1].decode()
        if key not in tokens:
            raise ValueError(f'Unknown token {key} in src/{name}')
        return tokens[key].encode()

    # Replace tokens before includes, so that an included file is expanded once only.
    data = TOKEN.sub(token, data)
    data = INCLUDE.sub(lambda m: expand(m[1].decode(), edition, root, tokens, (*active, name)), data)
    if b'@@include:' in data:
        raise ValueError(f'Malformed include marker in src/{name}')
    return data


def render(edition, root=ROOT):
    tokens = json.loads((root / 'src/editions' / edition / 'edition.json').read_text(encoding='utf-8'))
    tokens['VERSION'] = (root / 'VERSION').read_text(encoding='utf-8').strip()
    return expand(TEMPLATE, edition, root, tokens)


def build(root=ROOT, check=False):
    """Render both editions before any write. Return the paths that differ from src/."""
    outputs = [(root / path, path, render(edition, root)) for edition, path in EDITIONS.items()]
    outputs += [(root / path, path, (root / source).read_bytes()) for source, path in COPIES.items()]
    stale = [(file, path, data) for file, path, data in outputs if not file.is_file() or file.read_bytes() != data]
    if check and stale:
        raise ValueError('Generated editions differ from src/: ' + ', '.join(path for _, path, _ in stale) +
                         '. Run python3 scripts/build_editions.py and commit the result.')
    for file, _, data in stale:
        file.write_bytes(data)
    return [path for _, path, _ in stale]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--check', action='store_true', help='Fail if a committed edition differs from src/. Write nothing.')
    args = parser.parse_args()
    try:
        changed = build(check=args.check)
    except (OSError, ValueError) as exc:
        sys.exit(f'Edition build failed: {exc}')
    print('Regenerated: ' + ', '.join(changed) if changed else 'PASS both editions match src/')
