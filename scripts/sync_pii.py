#!/usr/bin/env python3
"""Embed the shared PII blocks in both editions, or check them without writes."""
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EDITIONS = ('bulk-ocr-app/index.html', 'o-bulk-ocr-studio/index.html')
BLOCKS = (
    ('src/pii-engine.js', b'        // PBGC PII Detector & Redaction Engine',
     b'        // State management'),
    ('src/pii-modal.html', b'    <!-- PBGC PII Detection & Redaction Modal',
     b'    <!-- Password Protected ZIP Export Modal'),
)


def render(html, root=ROOT):
    """Replace only the known blocks; fail if any boundary is missing or ambiguous."""
    for source, start, end in BLOCKS:
        block = (root / source).read_bytes()
        if not block.startswith(start) or block.count(start) != 1 or end in block or not block.endswith(b'\n') or block.endswith(b'\n\n'):
            raise ValueError(f'Invalid shared block: {source}')
        if html.count(start) != 1 or html.count(end) != 1:
            raise ValueError(f'Missing or duplicate block boundary: {source}')
        first, last = html.index(start), html.index(end)
        if first >= last:
            raise ValueError(f'Invalid block order: {source}')
        html = html[:first] + block + b'\n' + html[last:]
    return html


def sync(root=ROOT, check=False):
    """Validate both outputs before any write; reject stale generated files in check mode."""
    outputs = []
    for path in EDITIONS:
        file = root / path
        original = file.read_bytes()
        generated = render(original, root)
        outputs.append((file, original, generated))
    stale = [str(file.relative_to(root)) for file, original, generated in outputs if original != generated]
    if check and stale:
        raise ValueError('Shared PII source differs from: ' + ', '.join(stale) +
                         '. Run python3 scripts/sync_pii.py and commit the generated HTML.')
    if not check:
        for file, original, generated in outputs:
            if original != generated:
                file.write_bytes(generated)
    return stale


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Fail if generated blocks differ from the shared source.')
    args = parser.parse_args()
    try:
        changed = sync(check=args.check)
    except (OSError, ValueError) as exc:
        parser.exit(1, f'PII synchronization failed: {exc}\n')
    print('PASS shared PII engine and modal match both editions' if not changed
          else 'Regenerated: ' + ', '.join(changed))
