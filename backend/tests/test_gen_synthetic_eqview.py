"""7단계 차례 1 (S7_차례1_걸음0 §3): gen_synthetic's equipment-view plan — the same seed, the same plan; the cells of
every size on purpose; the planted effects in the rolls' truth (counted here by hand); --eqview writes the manifest only."""
from __future__ import annotations

import importlib.util
import json
import shutil
import sys

from conftest import ROOT

spec = importlib.util.spec_from_file_location("gen_synthetic", ROOT / "scripts" / "gen_synthetic.py")
gs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gs)


def test_the_same_seed_the_same_plan():
    assert gs.eqview_plan(7) == gs.eqview_plan(7) and gs.eqview_plan(7)["rolls"] != gs.eqview_plan(8)["rolls"]


def test_cells_of_every_size():
    c = gs.eqview_plan()["cells"].values()
    assert 0 in c and any(1 <= n <= 2 for n in c) and any(3 <= n <= 4 for n in c) and any(n >= 5 for n in c) and any(n > 30 for n in c)


def share(rolls, ph, **where):
    r = [x for x in rolls if all(x[k] == v for k, v in where.items())]
    return sum(x["truth"][ph] for x in r) / len(r), len(r)


def test_the_planted_effects_are_in_the_truth():
    p = gs.eqview_plan()
    rolls = p["rolls"]
    eq1, n1 = share(rolls, "settle", eq="EQ01")
    other = [x for x in rolls if x["eq"] != "EQ01"]
    rest = sum(x["truth"]["settle"] for x in other) / len(other)
    assert n1 >= 20 and eq1 - rest >= 0.25, (eq1, rest, n1)  # (+40 %p planted)
    cell, nc = share(rolls, "jig", eq="EQ03", model="M04")
    assert nc >= 8 and cell >= 0.45, (cell, nc)  # (+60 %p in that one cell)
    assert p["share"]["EQ03|M04|jig"] == 0.70 and p["share"]["EQ03|M01|jig"] == 0.10


def test_eqview_writes_the_manifest_only(tmp_path, monkeypatch):
    raw, meta = tmp_path / "raw", tmp_path / "meta"
    meta.mkdir()
    (meta / "synthetic_manifest.json").write_text(json.dumps({"seed": 1, "bars": []}), encoding="utf-8")
    monkeypatch.setattr(sys, "argv", ["gen_synthetic.py", "--raw", str(raw), "--meta", str(meta), "--eqview"])
    gs.main()
    m = json.loads((meta / "synthetic_manifest.json").read_text(encoding="utf-8"))
    assert m["seed"] == 1 and m["bars"] == [] and m["eqview"]["rolls"] and not raw.exists() and sorted(p.name for p in meta.iterdir()) == ["synthetic_manifest.json"]


def test_generate_keeps_the_eqview_plan(tmp_path, monkeypatch):
    """Review S7-21: making the bars again must not drop the manifest's eqview field."""
    raw, meta = tmp_path / "raw", tmp_path / "meta"
    monkeypatch.setattr(sys, "argv", ["gen_synthetic.py", "--raw", str(raw), "--meta", str(meta), "--eqview"])
    gs.main()
    plan = json.loads((meta / "synthetic_manifest.json").read_text(encoding="utf-8"))["eqview"]
    shutil.copytree(ROOT / "data" / "meta" / "pattern_nominal", meta / "pattern_nominal")
    m = gs.generate(raw, meta, seed=3)
    assert m["eqview"] == plan and json.loads((meta / "synthetic_manifest.json").read_text(encoding="utf-8"))["eqview"] == plan
