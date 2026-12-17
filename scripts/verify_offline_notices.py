#!/usr/bin/env python3
"""Verify source-backed license notice bytes in the offline archive.

This checks inclusion/integrity, not the completeness of upstream bundle metadata.
Unresolved provenance is recorded separately in NOTICE_INDEX.json.
"""
import hashlib
import json
from pathlib import Path

PREFIX = "o-bulk-ocr-studio/third-party-licenses/"
INDEX = PREFIX + "NOTICE_INDEX.json"
INVENTORY = "o-bulk-ocr-studio/VENDOR_INVENTORY.md"
ROOT = Path(__file__).resolve().parents[1]

def verify_notices(archive, expected_index):
    index_bytes = archive.read(INDEX)
    if index_bytes != expected_index:
        raise AssertionError("Archive notice index differs from source")
    index = json.loads(index_bytes)
    if index["format"] != 1 or not index["notices"]:
        raise AssertionError("Missing notice records")
    inventory = archive.read(INVENTORY).decode("utf-8")
    section = inventory.split("### Source-backed notice index")[-1].split("### Unresolved notice and provenance items")[0]
    listed = {tuple(line.strip("| ").split(" | ")) for line in section.splitlines()
              if line.startswith("| ") and line.endswith(" |") and not line.startswith("| Component")}
    expected = {tuple(str(record[key]).replace("|", "\\|").replace("\n", " ")
                      for key in ("component", "license", "file", "qualification"))
                for record in index["notices"]}
    if listed != expected:
        raise AssertionError("Inventory component list and source-backed notice index differ")
    for record in index["notices"]:
        file = record["file"]
        if Path(file).name != file:
            raise AssertionError(f"Invalid notice file path: {file}")
        try:
            contents = archive.read(PREFIX + file)
        except KeyError as err:
            raise AssertionError(f"Missing notice for {record['component']}: {file}") from err
        start, length = record["offset"], record["length"]
        data = contents[start:start + length]
        if start < 0 or length <= 0 or len(data) != length or not data.strip():
            raise AssertionError(f"Empty or truncated notice for {record['component']}")
        if hashlib.sha256(data).hexdigest() != record["sha256"]:
            raise AssertionError(f"Notice checksum mismatch for {record['component']}")
    return len(index["notices"]), len(index["unresolved"])

def verify_archive_notices(archive):
    return verify_notices(archive, (ROOT / INDEX).read_bytes())
