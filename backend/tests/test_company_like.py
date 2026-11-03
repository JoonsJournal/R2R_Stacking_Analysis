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


# ---- loading along the single path (A-3 / A-4 regressions)

from barshape import formats  # noqa: E402


def _member(members, file):
    for mem in members.values():
        if file in mem:
            return mem[file]
    raise KeyError(file)


def test_bom_0_1_2_give_the_same_header_rows_and_hash(company):
    _, m, members = company
    b = next(x for x in m["bars"] if x["n_bom"] == 2 and len(x["runs"]) == 1)
    data = _member(members, b["file"])
    body = data[6:]  # strip the two BOMs
    raws = [formats.read_bytes(b["file"], b"\xef\xbb\xbf" * k + body) for k in (0, 1, 2, 3)]
    assert len({r.content_hash for r in raws}) == 1
    assert all(len(r.layer) == b["n_layers"] and r.active == ["FP1", "FP2", "FP3", "FP4"] for r in raws)
    assert all(r.time_format == "YYYY-MM-DD HH:mm:ss(.fff)" for r in raws)
    assert formats.decode_text(data, ["utf-8-sig"])[2] == 2


def test_every_data_row_is_read_after_the_header_check(company):
    """A-4: the header passes AND all data rows are values (rows = layers), also with a trailing comma."""
    _, m, members = company
    for b in m["bars"]:
        raw = formats.read_bytes(b["file"], _member(members, b["file"]))
        assert len(raw.layer) == sum(b["runs"]), b["file"]
        assert raw.n_dropped_blank == 1  # the ',,,…' end row
        assert not any("제외" in w for w in raw.warnings), (b["file"], raw.warnings)
    tc = next(b for b in m["bars"] if b["trailing_comma"])
    assert tc["n_layers"] == len(formats.read_bytes(tc["file"], _member(members, tc["file"])).layer)


def test_header_variants_order_spaces_nbsp_case():
    names = ["StackTime", " layernumber ", "LayerGrade ", *[f"FP{i}_D{a}" for i in range(1, 7) for a in "XY"]]
    spec = formats.formats()["stacker_fpvalue_v1"]
    idx, missing, unknown = formats.map_header(spec, ["﻿﻿" + names[0], *names[1:]])
    assert not missing and not unknown and idx["layer"] == 1 and idx["time"] == 0 and idx["FP2_y"] == 6


def test_messages_name_the_cause():
    name = "StackerLayerData_3E18_CL05A405MA5EU9B_2026-10-21 08:00:00_Bar1_FPValue.csv"
    with pytest.raises(formats.QuarantineError) as e:
        formats.read_bytes(name, "﻿﻿LayerNo,LayerGrade,StackTime\r\n1,A,x\r\n".encode())
    msg = str(e.value)
    assert "layer = LayerNumber|LayerNum" in msg and "'\\ufeffLayerNo'" not in msg and "'LayerNo'" in msg
    head = "LayerNumber,LayerGrade," + ",".join(f"FP{i}_D{a}" for i in range(1, 7) for a in "XY") + ",StackTime"
    rows = "\r\n".join(f"x{i},A,1,1,1,1,1,1,1,1,0,0,0,0,2026-10-21 08:00:0{i}" for i in range(3))
    with pytest.raises(formats.QuarantineError) as e:
        formats.read_bytes(name, (head + "\r\n" + rows + "\r\n").encode())
    assert "유효한 데이터 행 없음" in str(e.value) and "층 번호 숫자 변환 실패 3개" in str(e.value) and "2행" in str(e.value)


def test_colon_member_names_identity_and_overlap_dedup(company):
    out, m, members = company
    from barshape import dedup
    raws, seen = [], 0
    for z in sorted(out.glob("*.zip")):
        for member, data, note in formats.walk_zip(z.read_bytes(), f"{z.name}!/"):
            if data is None:
                continue
            seen += 1
            try:
                raws.append(formats.read_bytes(member, data, source=member))
            except formats.QuarantineError:
                pass
    assert seen == m["expected"]["csv_entries_before_dedup"]
    assert all(":" in r.source and r.name.endswith("_FPValue.csv") for r in raws)
    assert all(r.file_ts is not None and r.file_ts.second == int(r.name.split(":")[2][:2]) for r in raws)
    ids = [r.identity for r in raws]
    assert len(ids) - len(set(ids)) == m["expected"]["duplicates_identical"]
    assert {len({r.content_hash for r in raws if r.identity == i}) for i in set(ids)} == {1}
    assert dedup is not None


def test_full_load_matches_manifest(company, tmp_path_factory):
    import time
    from fastapi.testclient import TestClient
    from app.main import app
    from app.store import Settings, store
    out, m, _ = company
    e = m["expected"]
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=ROOT / "data" / "meta",
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    files = [("files", (p.name, p.read_bytes(), "application/zip")) for p in sorted(out.glob("*.zip"))]
    from conftest import DatasetClient
    with TestClient(app) as c0:
        c = DatasetClient(c0)
        job = c.post("/load", files=files).json()["job_id"]
        while (s := c.get(f"/load/{job}").json())["status"] not in ("done", "failed", "cancelled"):
            time.sleep(0.1)
        assert s["status"] == "done", s["error"]
        sm = s["summary"]
        assert sm["n_valid_bars"] == e["valid_bars"]
        assert sm["n_ng_segments"] == e["ng_segments"] and sm["n_layer_mismatch"] == e["layer_mismatch"]
        assert sm["n_duplicates"] == e["duplicates_identical"] and sm["n_conflicts"] == 0
        assert sm["n_quarantined"] == 1 and sm["quarantined"][0]["source"].endswith(e["quarantined_broken"][0])
        assert len(sm["ignored"]) == e["non_csv_ignored"]
        got = {f"{t['equip_id']}|{t['product']}": t for t in sm["equip_products"]}
        assert {k: v["n_bars"] for k, v in got.items()} == e["by_equip_product"]
        assert {k.split("|")[0]: v["n_rolls"] for k, v in got.items()} == e["rolls_estimated"]
        assert all(t["active_fp"] == ["FP1", "FP2", "FP3", "FP4"] for t in got.values())
        # Parity +3 µm bar, found by its colon file name
        pb = next(b for b in m["bars"] if b["file"] == e["parity_error_bar"])
        bars = c.get(f"/equipments/{pb['equip']}/bars", params={"product": pb["product"]}).json()["bars"]
        hit = [b for b in bars if b["start_time"] and b["start_time"].startswith(pb["start"][:16]) and b["bar_id"] == pb["bar"]]
        assert len(hit) == 1 and abs(hit[0]["features"]["parity_offset_error_x_um"] - 3.0) < 0.5
        _rolls_follow_bar_1(c, m)


def _rolls_follow_bar_1(c, m):
    """The company sample layout (bars 1–12 a day, a 90+ min stop after bar 6): one roll per day, not
    two (D1 §5). Roll summary, layer-count reference and pooling follow those rolls; the stop rule is
    an option that brings the two blocks back."""
    e = m["expected"]
    eq_a = next(k for k in e["rolls_estimated"] if k.startswith("3E18"))
    prod = next(b["product"] for b in m["bars"] if b["equip"] == eq_a)
    bars = [b for b in c.get(f"/equipments/{eq_a}/bars", params={"product": prod}).json()["bars"] if b["status"] == "valid"]
    by_roll: dict = {}
    for b in bars:
        by_roll.setdefault(b["roll_id"], set()).add(b["bar_id"])
    assert len(by_roll) == e["rolls_estimated"][eq_a]
    assert all(ids == set(range(1, e["bars_per_roll"][eq_a] + 1)) for ids in by_roll.values()), by_roll
    days = {}
    for b in bars:
        days.setdefault(b["roll_id"], set()).add(b["start_time"][:10])
    assert all(len(d) == 1 for d in days.values())  # a roll is one day here
    mm = [b for b in bars if b["layer_mismatch"]]
    assert len(mm) == 1 and mm[0]["n_layers"] == 398 and mm[0]["ref_layers"] == 400  # reference = mode in its roll
    mx_rows = c.get(f"/equipments/{eq_a}/matrix", params={"product": prod}).json()["rows"]
    assert [r["n_valid"] for r in mx_rows] == [e["bars_per_roll"][eq_a]] * e["rolls_estimated"][eq_a]
    rb = c.get(f"/equipments/{eq_a}/ribbon", params={"metric": "Tilt", "product": prod}).json()
    for w in c.get(f"/equipments/{eq_a}/pooled", params={"metric": "tilt", "product": prod, "k": 4}).json()["windows"]:
        assert rb["bars"][w["index_from"]]["roll_id"] == rb["bars"][w["index_to"]]["roll_id"] == w["roll_id"]
    from app.store import store
    ds = store.default()
    r = c.post(f"/datasets/{ds}/rolls", json={"gap_enabled": True})
    assert r.status_code == 200, r.text
    rows = c.get(f"/equipments/{eq_a}/matrix", params={"product": prod}).json()["rows"]
    assert len(rows) == e["rolls_with_stop_rule"][eq_a] and {r["n_valid"] for r in rows} == {6}
    c.post(f"/datasets/{ds}/rolls", json={"reset": True})
