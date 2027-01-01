"""Regression: missing or changed indexed notices cannot pass the archive test."""
import io
import json
from pathlib import Path
import sys
import unittest
import zipfile
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from verify_offline_notices import INDEX, INVENTORY, PREFIX, ROOT, verify_notices

class ArchiveNotices(unittest.TestCase):
    def test_missing_component_notice_fails(self):
        index = (ROOT / INDEX).read_bytes()
        entries = json.loads(index)["notices"]
        files = {r["file"] for r in entries}
        # Construct the same notice subset of the archive; omit one whole file.
        missing = next(r["file"] for r in entries if "Tesseract.js-5.1.1-bundled-components" in r["file"])
        def archive(omit=None, corrupt=None):
            data = io.BytesIO()
            with zipfile.ZipFile(data, "w") as z:
                z.writestr(INDEX, index)
                z.writestr(INVENTORY, (ROOT / INVENTORY).read_bytes())
                for file in sorted(files - {omit}):
                    content = (ROOT / PREFIX / file).read_bytes()
                    if file == corrupt:
                        content = b""
                    z.writestr(PREFIX + file, content)
            return zipfile.ZipFile(data)
        with archive(omit=missing) as z:
            with self.assertRaisesRegex(AssertionError, "Missing notice"):
                verify_notices(z, index)
        with archive(corrupt=missing) as z:
            with self.assertRaisesRegex(AssertionError, "Empty or truncated"):
                verify_notices(z, index)
        with archive() as z:
            self.assertEqual(verify_notices(z, index)[0], len(entries))

    def test_unresolved_records_are_documented(self):
        # Each open record has one entry in the inventory; no component is both open and supplied.
        index = json.loads((ROOT / INDEX).read_bytes())
        inventory = (ROOT / INVENTORY).read_text(encoding="utf-8")
        section = inventory.split("### Unresolved notice and provenance items")[-1]
        names = {record.split(":")[0] for record in index["unresolved"]}
        self.assertEqual(names, {"dlv@1.1.3"})
        for record in index["unresolved"]:
            self.assertIn("- " + record + "\n", section)
        self.assertFalse(names & {r["component"] for r in index["notices"]})


if __name__ == "__main__":
    unittest.main()
