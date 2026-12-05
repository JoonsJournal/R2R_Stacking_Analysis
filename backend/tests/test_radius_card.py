"""걸음 0 S7 변하는 모양 §A-1 (switch radiusCard): Sx · Sy both — dx · dy (core − outside) · k (X down 1 → Y up k) · way · way_all.
The synthetic roll of the step 0: outside Sx + 8 · Sy − 6 → core 0 · 0 → dx ≈ −8 · dy ≈ +6 · usual · k ≈ 0.75; flipped → reverse."""
from __future__ import annotations

import numpy as np

from app.causeanalysis import analyze as ca


def _change(D, m):
    y = np.asarray(D[m], float)
    return float(np.nanmedian(y[-3:]) - np.nanmedian(y[:3]))


def _rolls(sign: float, n: int = 3) -> list[dict]:
    out = []
    for _ in range(n):
        out_ = np.r_[np.ones(10), np.zeros(10)]  # (the outside half at its size · the core half at 0)
        out.append({"Sx": (sign * 8 * out_).tolist(), "Sy": (-sign * 6 * out_).tolist()})
    return out


def test_usual_and_reverse(monkeypatch):
    D = _rolls(+1)
    monkeypatch.setattr(ca, "_bars", lambda feat: [0] * 20)
    monkeypatch.setattr(ca, "bar_modes", lambda feat, bars: {"D": feat})
    c = ca._radius_card([{"feat": d} for d in D], _change, 2.0)
    assert all(abs(x["dx"] + 8) < 0.01 and abs(x["dy"] - 6) < 0.01 for x in c["dxy"])
    assert c["way"] == ["usual"] * 3 and c["way_all"] == {"way": "usual", "n": 3, "of": 3}
    assert all(abs(k - 0.75) < 0.01 for k in c["k"])
    r = ca._radius_card([{"feat": d} for d in _rolls(-1)], _change, 2.0)
    assert r["way"] == ["reverse"] * 3


def test_small_change_one_or_none(monkeypatch):
    monkeypatch.setattr(ca, "_bars", lambda feat: [0] * 20)
    monkeypatch.setattr(ca, "bar_modes", lambda feat, bars: {"D": feat})
    u = np.linspace(0, 1, 20)
    c = ca._radius_card([{"feat": {"Sx": (8 * (1 - u)).tolist(), "Sy": [0.1] * 20}}, {"feat": {"Sx": [0.0] * 20, "Sy": [0.0] * 20}}], _change, 2.0)
    assert c["way"] == ["one", "none"] and c["k"] == [None, None]


def test_the_tension_scene_x7_on_the_real_radius():
    # (rolltrend_cases X7: the strain follows 1/r · X : Y = −0.35 — Sx and Sy move opposite ways along the roll)
    import sys
    import warnings
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).parent))
    import rolltrend_synth as sy
    from app.rolltrend.cases import analyse
    from app.rolltrend.settings import settings
    S = {**settings(), "min_effect_um": 1.0}
    C = {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}
    warnings.simplefilter("ignore")
    rolls = [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S)} for f in sy.scene_rolls("X7", size=10, seed=0)]
    f = ca._radius(rolls, S, C)
    assert f is not None and len(f["sx"]) == len(rolls) == len(f["way"])
    found = [w for w in f["way"] if w and w != "none"]
    assert found and f["way_all"]["n"] == found.count(f["way_all"]["way"])
    assert all((d is None) == (w is None) for d, w in zip(f["dxy"], f["way"]))
    for d, w in zip(f["dxy"], f["way"]):
        if w in ("usual", "reverse"):
            assert d["dx"] * d["dy"] < 0  # (opposite ways — X : Y negative)
