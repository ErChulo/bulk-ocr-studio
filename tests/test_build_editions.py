"""Regression tests: both editions are generated from src/ and cannot drift."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_editions import COPIES, EDITIONS, ROOT, build, render


class BuildEditionsTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        shutil.copytree(ROOT / 'src', self.root / 'src')
        shutil.copytree(ROOT / 'schema', self.root / 'schema')
        shutil.copyfile(ROOT / 'KNOWN_LIMITATIONS.md', self.root / 'KNOWN_LIMITATIONS.md')
        shutil.copyfile(ROOT / 'VERSION', self.root / 'VERSION')
        for path in EDITIONS.values():
            (self.root / path).parent.mkdir(parents=True)
            shutil.copyfile(ROOT / path, self.root / path)
        for path in COPIES.values():
            shutil.copyfile(ROOT / path, self.root / path)

    def snapshot(self):
        return [(self.root / path).read_bytes() for path in EDITIONS.values()]

    def replace(self, name, old, new):
        file = self.root / name
        data = file.read_bytes()
        self.assertEqual(data.count(old), 1)
        file.write_bytes(data.replace(old, new))

    def test_committed_editions_match_source(self):
        self.assertEqual(build(ROOT, check=True), [])
        for path in EDITIONS.values():
            self.assertNotRegex((ROOT / path).read_bytes(), rb'@@(include:|[A-Z_]+@@)')

    def test_generation_is_idempotent(self):
        before = self.snapshot()
        self.assertEqual(build(self.root), [])
        self.assertEqual(self.snapshot(), before)

    def test_edit_of_any_generated_part_is_rejected_then_repaired(self):
        before = self.snapshot()
        for path in EDITIONS.values():
            for old in (b'function exportAsJson()', b'<title>', b'::-webkit-scrollbar {', b"let piiScanState = 'not_scanned'"):
                self.replace(path, old, old + b' ')
                edited = self.snapshot()
                with self.assertRaisesRegex(ValueError, path):
                    build(self.root, check=True)
                self.assertEqual(self.snapshot(), edited, 'check mode must not write')
                self.assertEqual(build(self.root), [path])
                self.assertEqual(self.snapshot(), before)

    def test_changed_copy_is_rejected(self):
        self.assertEqual(set(COPIES), {'schema/bulk-ocr-export.schema.json', 'KNOWN_LIMITATIONS.md'})
        for path in COPIES.values():
            (self.root / path).write_bytes(b'{}')
            with self.assertRaisesRegex(ValueError, path):
                build(self.root, check=True)
            self.assertEqual(build(self.root), [path])

    def test_source_change_reaches_both_editions(self):
        self.replace('src/app.js', b'function exportAsJson()', b'function exportAsJson(/* edited */)')
        with self.assertRaisesRegex(ValueError, 'differ from src'):
            build(self.root, check=True)
        self.assertEqual(build(self.root), list(EDITIONS.values()))
        for data in self.snapshot():
            self.assertIn(b'function exportAsJson(/* edited */)', data)

    def test_source_errors_write_nothing(self):
        (self.root / EDITIONS['cdn']).write_bytes(b'stale')
        before = self.snapshot()
        cases = (
            ('src/app.js', b'@@VERSION@@', b'@@NO_SUCH@@', 'Unknown token'),
            ('src/app.html', b'// @@include:app.js', b'x // @@include:app.js', 'Malformed include'),
            ('src/app.html', b'@@include:app.js', b'@@include:missing.js', 'missing.js'),
            ('src/app.css', b'::-webkit-scrollbar {', b'/* @@include:app.css */\n{', 'Include cycle'),
        )
        for name, old, new, message in cases:
            original = (self.root / name).read_bytes()
            self.replace(name, old, new)
            with self.assertRaisesRegex((ValueError, OSError), message):
                build(self.root)
            self.assertEqual(self.snapshot(), before)
            (self.root / name).write_bytes(original)

    def test_second_edition_error_writes_nothing(self):
        (self.root / EDITIONS['cdn']).write_bytes(b'stale')
        (self.root / 'src/editions/offline/libs.html').unlink()
        with self.assertRaises(OSError):
            build(self.root)
        self.assertEqual((self.root / EDITIONS['cdn']).read_bytes(), b'stale')


if __name__ == '__main__':
    unittest.main(verbosity=2)
