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
