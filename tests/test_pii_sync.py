"""Regression tests for the shared PII generation and read-only release gate."""
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from sync_pii import BLOCKS, EDITIONS, ROOT, sync


class PiiSyncTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        for path in (*EDITIONS, *(block[0] for block in BLOCKS)):
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / path, target)

    def test_repository_is_current_and_generation_is_idempotent(self):
        self.assertEqual(sync(ROOT, check=True), [])
        self.assertEqual(sync(self.root), [])
        self.assertEqual(sync(self.root, check=True), [])
        for path in EDITIONS:
            html = (self.root / path).read_bytes()
            for name in (b'currentPiiFingerprint', b'piiScanIsCurrent'):
                self.assertEqual(html.count(b'function ' + name + b'('), 1)

    def test_identical_drift_in_both_editions_is_rejected(self):
        for path in EDITIONS:
            file = self.root / path
            file.write_bytes(file.read_bytes().replace(b"let piiScanState = 'not_scanned'", b"let piiScanState = 'done'"))
        before = [(self.root / path).read_bytes() for path in EDITIONS]
        with self.assertRaisesRegex(ValueError, 'Shared PII source differs'):
            sync(self.root, check=True)
        self.assertEqual(before, [(self.root / path).read_bytes() for path in EDITIONS])
        self.assertEqual(sync(self.root), list(EDITIONS))
        self.assertEqual(sync(self.root, check=True), [])

    def test_broken_boundary_fails_without_writing_other_edition(self):
        first = self.root / EDITIONS[0]
        first.write_bytes(first.read_bytes().replace(b"let piiScanState = 'not_scanned'", b"let piiScanState = 'done'"))
        before = first.read_bytes()
        second = self.root / EDITIONS[1]
        second.write_bytes(second.read_bytes().replace(BLOCKS[1][1], b'    <!-- Missing marker'))
        with self.assertRaisesRegex(ValueError, 'Missing or duplicate'):
            sync(self.root)
        self.assertEqual(first.read_bytes(), before)

    def test_modal_drift_is_rejected(self):
        file = self.root / EDITIONS[1]
        start = BLOCKS[1][1]
        file.write_bytes(file.read_bytes().replace(start, start + b' altered'))
        with self.assertRaisesRegex(ValueError, 'Shared PII source differs'):
            sync(self.root, check=True)
        self.assertEqual(sync(self.root), [EDITIONS[1]])


if __name__ == '__main__':
    unittest.main(verbosity=2)
