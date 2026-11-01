"""Format detection, encodings, time parsing, row order, restart splitting, inspect CLI (D1 §2–4, §8)."""

import io
import zipfile
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest

from barshape import formats, inspect, segments
from stacker_fixtures import fname, stacker_csv

ROOT = Path(__file__).resolve().parents[2]


def test_filename_patterns():
    spec, g = formats.match_name(fname(equip="R2R 01_A"))
    assert spec.name == "stacker_fpvalue_v1"
    assert g == {"equip": "R2R 01_A", "product": "CL05A405MA5EU9B", "ts": "2026-10-23 03_31_30", "bar": "8"}
    assert formats.match_name("EQ03_BAR0044.csv")[0].name == "synthetic_v0"
    assert formats.match_name("random.csv") is None
    zre = formats.formats()["stacker_fpvalue_v1"].container_re
    assert zre.match("StackerLayerData_XXXX_CL05A405MA5EU9B_20261023_FPValue.zip")


def test_read_desc_utf8():
    raw = formats.read_bytes(fname(), stacker_csv(runs=(50,)))
    assert raw.fmt == "stacker_fpvalue_v1" and raw.encoding == "utf-8-sig"
    assert raw.row_order == "desc" and raw.n_dropped_blank == 2
    assert raw.active == ["FP1", "FP2", "FP3", "FP4"]
    assert raw.time_format == "YYYY-MM-DD HH:mm:ss(.fff)"
    assert raw.file_ts == datetime(2026, 10, 23, 3, 31, 30) and raw.bar_no == 8
    assert raw.grade is not None and set(raw.grade) <= set("ABCD")
    seg, = segments.split(raw, min_layers=20)
    assert seg.status == "valid" and seg.label == "Bar8"
    assert (seg.layer_idx == np.arange(1, 51)).all()
    assert (np.diff(seg.time.astype("int64")) > 0).all()


def test_cp949_ampm():
    raw = formats.read_bytes(fname(), stacker_csv(runs=(30,), ampm=True, encoding="cp949",
                                                  start=datetime(2026, 10, 23, 11, 59, 0)))
    assert raw.encoding == "cp949"
    assert raw.time_format == "YYYY-MM-DD 오전/오후 h:mm:ss"
    t = np.sort(raw.time)
    assert t[0].astype(datetime).hour == 11 and t[-1].astype(datetime).hour == 12


def test_quarantine_reasons():
    with pytest.raises(formats.QuarantineError, match="헤더"):
        formats.read_bytes(fname(), b"a,b,c\n1,2,3\n")
    with pytest.raises(formats.QuarantineError, match="파일명"):
        formats.read_bytes("foo.csv", stacker_csv(runs=(5,)))
    bad_time = stacker_csv(runs=(5,)).replace(b"2026-10-23 ", b"23/10/2026T")
    with pytest.raises(formats.QuarantineError, match="StackTime"):
        formats.read_bytes(fname(), bad_time)


def test_time_warning():
    raw = formats.read_bytes(fname(), stacker_csv(runs=(10,), start=datetime(2026, 10, 23, 6, 0, 0)))
    assert any("시각 차이" in w for w in raw.warnings)


@pytest.mark.parametrize("runs", [(137, 600), (40, 80, 600)])
def test_restart_split(runs):
    raw = formats.read_bytes(fname(), stacker_csv(runs=runs))
    segs = segments.split(raw, "last_valid")
    assert [s.n_layers for s in segs] == list(runs)
    assert [s.label for s in segs] == [f"Bar8-NG{i + 1}" for i in range(len(runs) - 1)] + ["Bar8"]
    assert [s.status for s in segs] == ["ng"] * (len(runs) - 1) + ["valid"]
    assert segs[-1].flags["restarts"] == len(runs) - 1
    assert segs[0].flags["aborted_at_layer"] == runs[0]
    assert len({s.uid for s in segs}) == len(runs)
    assert all(segs[i].start_time < segs[i + 1].start_time for i in range(len(segs) - 1))
    all_ng = segments.split(raw, "all_ng")
    assert all(s.status == "ng" for s in all_ng) and all_ng[-1].label == f"Bar8-NG{len(runs)}"


def test_same_time_ties_keep_stacking_order():
    raw = formats.read_bytes(fname(), stacker_csv(runs=(30,), dt_s=0.0))  # every row same StackTime
    seg, = segments.split(raw)
    assert seg.n_layers == 30 and (seg.layer_idx == np.arange(1, 31)).all()


def test_gap_and_short_flags():
    data = stacker_csv(runs=(30,)).decode().split("\r\n")
    data = [l for l in data if not l.startswith(("12,", "13,"))]
    raw = formats.read_bytes(fname(), "\r\n".join(data).encode())
    seg, = segments.split(raw, min_layers=50)
    assert seg.flags["missing_layers"] == [12, 13] and seg.flags["too_short"]


def test_active_channels_with_fp5():
    def fp(lay):
        return np.ones((len(lay), 4, 2))
    data = stacker_csv(runs=(10,), fp=fp).decode().replace(",0,0,0,0,", ",3.5,0,0,0,")
    raw = formats.read_bytes(fname(), data.encode())
    assert raw.active == ["FP1", "FP2", "FP3", "FP4", "FP5"]


def test_content_hash_ignores_layout():
    a = stacker_csv(runs=(20,), blank_tail=0)
    lines = a.decode().split("\r\n")
    b = "\n".join([lines[0], *sorted(l for l in lines[1:] if l), "", ""]).encode()
    assert formats.read_bytes(fname(), a).content_hash == formats.read_bytes(fname(), b).content_hash
    c = stacker_csv(runs=(20,), seed=1)
    assert formats.read_bytes(fname(), c).content_hash != formats.read_bytes(fname(), a).content_hash


def _zip(members: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        for k, v in members.items():
            z.writestr(k, v)
    return buf.getvalue()


def test_walk_zip_nested_and_slip():
    inner = _zip({"deep/" + fname(bar=2): stacker_csv(runs=(10,))})
    outer = _zip({"day/" + fname(bar=1): stacker_csv(runs=(10,)), "readme.txt": b"x",
                  "../evil.csv": b"x", "nested.zip": inner})
    got = {n: note for n, _, note in formats.walk_zip(outer)}
    assert got[f"day/{fname(bar=1)}"] == ""
    assert got[f"nested.zip!/deep/{fname(bar=2)}"] == ""
    assert got["readme.txt"].startswith("무시")
    assert got["../evil.csv"].startswith("차단")


def test_inspect_cli(tmp_path, capsys):
    z = tmp_path / "StackerLayerData_XXXX_CL05A405MA5EU9B_20261023_FPValue.zip"
    z.write_bytes(_zip({fname(bar=1): stacker_csv(runs=(137, 600)), "broken.csv": b"x"}))
    c = tmp_path / fname(bar=3)
    c.write_bytes(stacker_csv(runs=(100,), encoding="cp949", ampm=True))
    before = sorted(p.name for p in tmp_path.iterdir())
    assert inspect.main([str(z), str(c), "--meta", str(ROOT / "data" / "meta")]) == 0
    out = capsys.readouterr().out
    assert sorted(p.name for p in tmp_path.iterdir()) == before  # nothing written
    rows = inspect.inspect_paths([z, c], ROOT / "data" / "meta")
    r1 = next(r for r in rows if r["file"] == fname(bar=1))
    assert r1["container"] == z.name
    assert r1["format"] == "stacker_fpvalue_v1" and r1["segments"] == "2" and r1["layers"] == "137+600"
    assert r1["active_fp"] == "FP1+FP2+FP3+FP4" and r1["row_order"] == "desc"
    assert abs(float(r1["even_odd_dx"]) + 1100) < 1 and abs(float(r1["even_odd_dy"])) < 1
    assert r1["design_dx"] == "-1100.0" and r1["nominal"] == "default (기본값)"
    r3 = next(r for r in rows if r["file"] == fname(bar=3))
    assert r3["encoding"] == "cp949" and "오전/오후" in r3["time_format"]
    assert next(r for r in rows if r["file"].endswith("broken.csv"))["note"].startswith("격리")
    for col in inspect.COLUMNS:
        assert col in out.splitlines()[0]
