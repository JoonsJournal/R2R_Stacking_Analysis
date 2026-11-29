"""7단계 차례 1 걸음 5 — the split (S7_차례1_걸음0 §3 ④ ⑤ ⑥ ⑧ · §5-5). The answers: gen_synthetic's eqview plan (each
roll's truth drawn from the seed — the planted equipment · model · combination effects), with cells of 20 rolls for the
planted ones (fewer rolls cannot tell +30 %p — a probe 11/29: from 12 rolls a cell) and the plan's own small cells for
the null.
④ the equipment effect (+40 %p EQ01 settle) and the model effect (+30 %p M02 radius) come back (± 10 %p · mean of three
   seeds) with their words · ⑤ the one combination (+60 %p EQ03|M04 jig): the largest left there, EQ03's own effect
   ± 10 %p of 0, the word 'that model only' · ⑥ nothing planted (20 seeds): no row · column flagged (≤ 5 %) · ⑧ an
   equipment of one model / of one model read → cannot (+ why)."""
from __future__ import annotations

import importlib.util
from collections import defaultdict
from functools import cache

import numpy as np

from app.eqview.split import split
from conftest import ROOT

spec = importlib.util.spec_from_file_location("gen_synthetic", ROOT / "scripts" / "gen_synthetic.py")
gs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gs)
NULL = {"base": 0.10, "eq": {}, "model": {}, "combo": {}}
TWENTY = {f"EQ{e:02d}|M{m:02d}": 20 for e in range(1, 9) for m in range(1, 7)}


def cells(plan, ph):
    c = defaultdict(list)
    for x in plan["rolls"]:
        c[(x["eq"], x["model"])].append(int(x["truth"][ph]))
    return dict(c)


@cache
def planted(seed: int, ph: str) -> dict:
    return split(cells(gs.eqview_plan(seed, cell_rolls=TWENTY), ph), f"s{seed}")


def test_the_equipment_and_the_model_come_back():  # ④
    eq = [planted(s, "settle")["rows"]["EQ01"] for s in (1, 2, 3)]
    mo = [planted(s, "radius")["cols"]["M02"] for s in (1, 2, 3)]
    assert abs(np.mean([r["effect"] for r in eq]) - 0.40) <= 0.10 and all(r["word"] == "eq_only" for r in eq), eq
    assert abs(np.mean([c["effect"] for c in mo]) - 0.30) <= 0.10 and all(c["word"] == "any_eq" for c in mo), mo


def test_the_one_combination():  # ⑤
    for s in (1, 2, 3):
        a = planted(s, "jig")
        top = max(a["cells"].items(), key=lambda kv: abs(kv[1]["left"]))[0]
        assert top == "EQ03|M04" and abs(a["rows"]["EQ03"]["effect"]) <= 0.10 and a["rows"]["EQ03"]["word"] == "model_only", (s, top, a["rows"]["EQ03"])


def test_nothing_planted_nothing_said():  # ⑥
    flagged = total = 0
    for seed in range(20):
        p = gs.eqview_plan(seed, effects=NULL)
        for ph in ("settle", "jig"):
            a = split(cells(p, ph), f"n{seed}")
            words = [r["word"] for r in a["rows"].values()] + [c["word"] for c in a["cols"].values()]
            total += sum(w != "cannot" for w in words)
            flagged += sum(w in ("eq_only", "model_only", "both", "any_eq") for w in words)
    assert flagged / total <= 0.05, (flagged, total)


def test_cannot_be_told():  # ⑧
    c = {("A", "x"): [1, 0, 1, 1], ("A", "y"): [0, 0, 1], ("B", "x"): [0, 1, 0], ("B", "y"): [1, 1, 0, 0],
         ("C", "x"): [1, 1, 1, 1, 1],  # (one model)
         ("D", "x"): [0, 0, 0, 1], ("D", "y"): [1]}  # (two models — one read)
    a = split(c, "u")
    assert a["rows"]["C"]["word"] == "cannot" and a["rows"]["C"]["why"] == "one_model"
    assert a["rows"]["D"]["word"] == "cannot" and a["rows"]["D"]["why"] == "one_model_read" and a["rows"]["D"]["more"] == 2
    assert a["rows"]["A"]["word"] != "cannot" and a["groups"] == 1
