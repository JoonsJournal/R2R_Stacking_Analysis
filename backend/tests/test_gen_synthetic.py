import csv
import re
import shutil

import numpy as np

from conftest import ROOT

HEADER = ["Stacking_num", "FP1_X", "FP1_Y", "FP2_X", "FP2_Y", "FP3_X", "FP3_Y", "FP4_X", "FP4_Y"]


def test_files_and_shape(synth):
    m = synth["manifest"]
    files = sorted(synth["raw"].glob("*.csv"))
    assert len(files) == len(m["bars"])
    pat = re.compile(r"^(EQ\d{2})_BAR(\d{4})\.csv$")
    row_counts = []
    for f in files:
        assert pat.match(f.name)
        with f.open(encoding="utf-8", newline="") as fh:
            rows = list(csv.reader(fh))
        assert rows[0] == HEADER
        assert all(len(r) == 9 for r in rows)
        row_counts.append(len(rows) - 1)
    n = m["n_layers"]
    n_missing = [len(d["stacking_num"]) for b in m["bars"] for d in b["disturbances"] if d["kind"] == "missing_layers"]
    assert sorted(set(row_counts)) == sorted({n} | {n - k for k in n_missing})
    assert row_counts.count(n) == len(files) - len(n_missing)


def test_manifest_contents(synth, gen):
    m = synth["manifest"]
    assert len(m["bars"]) == len(gen.EQUIPMENTS) * m["n_bars_per_equipment"]
    for a in m["acceptance_bars"]:
        b = next(b for b in m["bars"] if (b["equip_id"], b["bar_id"]) == (a["equip_id"], a["bar_id"]))
        assert b["components"] == a["components"]
        assert [c["kind"] for c in b["components"]] == ["tilt", "waist"]
    kinds = [d["kind"] for b in m["bars"] for d in b["disturbances"]]
    assert sorted(kinds) == ["mark_misdetect", "missing_layers"]
    # camera epoch jumps: >= 2 corners, >= 4 channels with |jump| >= 80 µm
    for ej in m["epoch_jumps"].values():
        jump = np.array(list(ej["jump_um"].values()))
        assert (np.abs(jump) >= 80).sum() >= 4
        assert ((np.abs(jump) >= 80).any(axis=1)).sum() >= 2


def test_meta_files(synth):
    m = synth["manifest"]
    rolls = list(csv.DictReader((synth["meta"] / "roll_map.csv").open(encoding="utf-8", newline="")))
    assert len(rolls) == len({b["equip_id"] for b in m["bars"]}) * len(m["rolls"])
    maint = list(csv.DictReader((synth["meta"] / "maintenance.csv").open(encoding="utf-8", newline="")))
    assert maint == [{"equip_id": eq, "date": j["date"], "bar_after": str(j["bar_after"]),
                      "note": "camera re-alignment (synthetic)"} for eq, j in m["epoch_jumps"].items()]


def test_deterministic(tmp_path, gen):
    outs = []
    for name in ("a", "b"):
        meta = tmp_path / name / "meta"
        meta.mkdir(parents=True)
        shutil.copytree(ROOT / "data" / "meta" / "pattern_nominal", meta / "pattern_nominal")
        gen.generate(tmp_path / name / "raw", meta, n_bars=40, n_layers=50)
        outs.append("".join(f.read_text(encoding="utf-8") for f in sorted((tmp_path / name / "raw").glob("*.csv"))))
    assert outs[0] == outs[1]
