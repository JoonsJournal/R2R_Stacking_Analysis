"""Company-format fixture (scripts/gen_company_like.py): byte-level format of the company files (D1 §2).

The fixture is generated into tmp (zip / StackerLayerData_* never enter git); its first bytes must
equal the bytes measured on the company PC so that home tests exercise exactly that format.
"""

import importlib.util
import io
import json
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
FIRST16_COMPANY = bytes.fromhex("efbbbfefbbbf4c617965724e756d6265")  # measured 2026-11-02


def _gen():
    spec = importlib.util.spec_from_file_location("gen_company_like", ROOT / "scripts" / "gen_company_like.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(scope="session")
def company(tmp_path_factory):
    out = tmp_path_factory.mktemp("company_like")
    manifest = _gen().generate(out)
    members = {}
    for z in sorted(out.glob("*.zip")):
        with zipfile.ZipFile(io.BytesIO(z.read_bytes())) as zf:
            members[z.name] = {n: zf.read(n) for n in zf.namelist()}
    return out, manifest, members


def test_fixture_bytes_match_the_company_files(company):
    _, m, members = company
    bars = {b["file"]: b for b in m["bars"]}
    seen = {0: 0, 1: 0, 2: 0}
    for zname, mem in members.items():
        for name, data in mem.items():
            if name not in bars:
                continue
            b = bars[name]
            seen[b["n_bom"]] += 1
            if b["n_bom"] == 2:
                assert data[:16] == FIRST16_COMPANY, name
            assert data.startswith(b"\xef\xbb\xbf" * b["n_bom"] + b"LayerNumber,LayerGrade,")
            assert b"\r\n" in data and b"\n" not in data.replace(b"\r\n", b"")  # CRLF only
            lines = data.split(b"\r\n")
            assert lines[-2] == b"," * 14 and lines[-1] == b""  # ",,,…" row + final CRLF
            assert lines[1].split(b",")[0] == str(b["n_layers"]).encode()  # newest layer first
            assert lines[-3].split(b",")[0] == b"1"
            assert b"," + b"0,0,0,0," in lines[1]  # FP5/FP6 = 0
    assert seen[2] > seen[1] > 0 and seen[0] > 0


def test_fixture_names_and_manifest(company):
    out, m, members = company
    e = m["expected"]
    names = list(members)
    assert sum(1 for n in names if n.count("_2026") == 2) == 2  # two period zips …_YYYYMMDD_YYYYMMDD_…
    assert all(":" in n for mem in members.values() for n in mem if n.endswith(".csv"))  # colon times
    assert e["csv_entries_before_dedup"] == 57 and e["valid_bars"] == 44 and e["duplicates_identical"] == 12
    a, b = (members[n] for n in names[:2])
    overlap = set(a) & set(b)
    assert len(overlap) == 12 and all(a[n] == b[n] for n in overlap)  # identical bars in both period zips
    assert json.loads((out / "company_like_manifest.json").read_text(encoding="utf-8"))["seed"] == m["seed"]
