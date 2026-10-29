import csv
import re
import shutil

import numpy as np

from conftest import ROOT

HEADER = ["Stacking_num", "FP1_X", "FP1_Y", "FP2_X", "FP2_Y", "FP3_X", "FP3_Y", "FP4_X", "FP4_Y"]


def test_files_and_shape(synth):
    files = sorted(synth["raw"].glob("*.csv"))
    assert len(files) == 240
    pat = re.compile(r"^(EQ\d{2})_BAR(\d{4})\.csv$")
    row_counts = []
    for f in files:
        assert pat.match(f.name)
        with f.open() as fh:
            rows = list(csv.reader(fh))
        assert rows[0] == HEADER
        assert all(len(r) == 9 for r in rows)
        row_counts.append(len(rows) - 1)
    assert sorted(set(row_counts)) == [598, 600]
    assert row_counts.count(598) == 1


def test_manifest_contents(synth):
    m = synth["manifest"]
    assert len(m["bars"]) == 240
    b44 = next(b for b in m["bars"] if b["equip_id"] == "EQ03" and b["bar_id"] == 44)
    assert [c["kind"] for c in b44["components"]] == ["tilt", "waist"]
    kinds = [d["kind"] for b in m["bars"] for d in b["disturbances"]]
    assert sorted(kinds) == ["mark_misdetect", "missing_layers"]
    # EQ03 epoch jump: >= 2 corners, >= 4 channels with |jump| >= 80 µm
    jump = np.array(list(m["epoch_jumps"]["EQ03"]["jump_um"].values()))
    assert (np.abs(jump) >= 80).sum() >= 4
    assert ((np.abs(jump) >= 80).any(axis=1)).sum() >= 2


def test_meta_files(synth):
    rolls = list(csv.DictReader((synth["meta"] / "roll_map.csv").open()))
    assert len(rolls) == 8
    maint = list(csv.DictReader((synth["meta"] / "maintenance.csv").open()))
    assert maint == [{"equip_id": "EQ03", "date": "2026-09-15", "bar_after": "31",
                      "note": "camera re-alignment (synthetic)"}]


def test_deterministic(tmp_path, gen):
    outs = []
    for name in ("a", "b"):
        meta = tmp_path / name / "meta"
        meta.mkdir(parents=True)
        shutil.copy(ROOT / "data" / "meta" / "pattern_nominal.json", meta)
        gen.generate(tmp_path / name / "raw", meta, n_bars=40, n_layers=50)
        outs.append((tmp_path / name / "raw" / "EQ03_BAR0035.csv").read_text())
    assert outs[0] == outs[1]
