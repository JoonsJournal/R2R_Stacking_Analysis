"""U-183 C (검토 S7-94a §2-C): how much each camera shakes — from the kept files' sigma only: one camera 3 × → the top · its
others' ratio 3 · an equipment whose four are 2 × → 'all four large' (not on the map — the ranking) · bars without `f` · skipped
are not used · a roll's ratio = the cause answer's own jitter ratio (_noise_ratio) · the layers never read · off → not read."""
from __future__ import annotations

import numpy as np
import pandas as pd

from app.causeanalysis.analyze import _noise_ratio
from app.eqview import camsigma


def kept(eq: str, roll: str, sig: list[float], n: int = 8, noise: float = 0.05, seed: int = 0) -> dict:
    rng = np.random.default_rng(seed)
    bars = [{"uid": f"{eq}|M|{roll}|Bar{i}|S1", "f": {"sigma": list(np.asarray(sig) * (1 + noise * rng.standard_normal(8)))}} for i in range(n)]
    bars.append({"uid": "x", "skip": "NG", "f": {"sigma": [99.0] * 8}})  # (skipped — not used)
    bars.append({"uid": "y"})  # (no f — not used)
    return {"equip_id": eq, "product": "M", "roll": roll, "channels": ["FP1", "FP2", "FP3", "FP4"], "bars": bars}


BASE = [3.0, 3.0, 3.0, 3.0, 3.2, 3.2, 3.2, 3.2]


def setup():
    files, rows = {}, []
    for k in range(10):  # (ten equipments · two rolls each)
        eq = f"EQ{k:02d}"
        sig = list(BASE)
        if k == 0:
            sig[2] *= 3  # (EQ00 · FP3 X three times)
        if k == 1:
            sig = [v * 2 for v in sig]  # (EQ01 · all four twice)
        for j in range(2):
            roll = f"R{k}{j}"
            files[(eq, roll)] = kept(eq, roll, sig, seed=k * 10 + j)
            rows.append({"eq": eq, "product": "M", "roll": roll, "t0": f"2026-11-0{j + 1}T08", "t1": f"2026-11-0{j + 1}T12"})
    return pd.DataFrame(rows), (lambda eq, m, r: files.get((eq, r)))


def test_one_camera_three_times_is_the_top_and_all_four_twice_is_said():
    t, rd = setup()
    a = camsigma.read(t, rd, series="EQ00")
    fp3x = next(c for c in a["eqs"]["EQ00"]["cams"] if c["camera"] == "FP3" and c["axis"] == "X")
    assert fp3x["rank"] == 1 and abs(fp3x["sigma"] / fp3x["others"] - 3) < 0.3 and fp3x["of"] == 40 and a["n"] == 80  # (검토 S7-96 §2-3: the place inside the axis — 10 × 4)
    assert a["eqs"]["EQ01"]["all4"] is True and a["eqs"]["EQ02"]["all4"] is False
    assert all(x["sigma"] < 50 for e in a["eqs"].values() for x in e["cams"])  # (the skipped bar's 99 never used)
    assert [r["roll"] for r in fp3x["rolls"]] == ["R00", "R01"]
    assert all("rolls" not in c for c in a["eqs"]["EQ02"]["cams"])  # (the rolls' σ only for the equipment asked — the answer small)


def test_a_rolls_ratio_is_the_cause_answers_jitter_ratio():
    _t, rd = setup()
    h = rd("EQ00", "M", "R00")
    sig, nb = camsigma.roll_sigma(h)
    feat = {"bars": [{"f": b["f"]} for b in h["bars"] if b.get("f") and not b.get("skip")]}
    import app.causeanalysis.analyze as an
    S = np.vstack([b["f"]["sigma"] for b in feat["bars"]])
    orig = an._arr
    an._arr = lambda bars, k: S if k == "sigma" else orig(bars, k)  # (the same values the cause reads)
    an_bars = an._bars
    an._bars = lambda f: f["bars"]
    try:
        cause = _noise_ratio([{"feat": feat}])
    finally:
        an._arr, an._bars = orig, an_bars
    assert nb == 8 and np.allclose(camsigma.roll_ratio(sig), cause)


def test_off_reads_nothing(monkeypatch):
    from app import main
    monkeypatch.setattr(camsigma, "ON", False)
    assert main.eqview_camsigma(None, None, None) == {"off": True, "eqs": {}}


def test_the_place_is_inside_one_axis_and_rows_are_kept_without_the_equipment():
    """검토 S7-96 §2-3 · §2-4: X 5 µm beside Y 6 µm everywhere — first of X (mixed with Y it would be ninth) · rows() + summarise()
    = read() (the rows kept once — another equipment asks summarise only)."""
    rs = [{"eq": "E0", "roll": "r0", "t0": "2026-11-01", "sigma": np.array([5.0, 3, 3, 3, 6, 6, 6, 6]), "bars": 4},
          {"eq": "E1", "roll": "r1", "t0": "2026-11-01", "sigma": np.array([3.0, 3, 3, 3, 6, 6, 6, 6]), "bars": 4}]
    a = camsigma.summarise(rs)
    fp1x = next(c for c in a["eqs"]["E0"]["cams"] if c["camera"] == "FP1" and c["axis"] == "X")
    assert (fp1x["rank"], fp1x["of"]) == (1, 8)
    t, rd = setup()
    got, missing, old = camsigma.rows(t, rd)
    b = camsigma.summarise(got, "EQ03")
    b["missing"] = missing
    assert b == camsigma.read(t, rd, series="EQ03") and missing == 0 and len(got) == 20
