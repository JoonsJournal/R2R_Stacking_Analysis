"""Review S7-85b — a bar whose cameras differ from the first bar's (one missing · another order): ① the old read by place
gives the site's line (IndexError 'index 3 is out of bounds for axis 1 with size 3') ② by name: the clean bars as before
(byte for byte) · a reordered bar reads its own cameras · a bar without all four left out and counted · an older answer
without per-bar names read as before ③ the L1 pass: one roll that cannot be read is that roll's '판단 못 함' and the rest
are measured (the site: the map stayed empty after it)."""
from __future__ import annotations

import numpy as np
import pytest

from app.eqview import phenom
from app.fprun import four_by_name

FOUR = ["FP1", "FP2", "FP3", "FP4"]


def bar(uid: str, names: list[str], base: float) -> dict:
    """Layers × cameras × (x, y): each camera's value = base + its number (so a camera can be told by its value)."""
    v = np.array([[[base + int(n[2:]), base + int(n[2:]) + 0.5] for n in names] for _ in range(5)])
    return {"uid": uid, "layer": list(range(5)), "odd": [True, False] * 2 + [True], "actual": v.tolist(), "channels": names}


def lay(bars: list[dict]) -> dict:
    return {"cams": [{"name": n} for n in bars[0]["channels"]], "bars": bars}


def test_old_read_by_place_gives_the_site_line():
    L = lay([bar("a", FOUR, 0), bar("b", FOUR[:3], 10)])
    names = [c["name"] for c in L["cams"]]
    idx = [names.index(ch) for ch in FOUR if ch in names]
    with pytest.raises(IndexError, match="index 3 is out of bounds for axis 1 with size 3"):
        [np.asarray(b["actual"], dtype=float)[:, idx, :] for b in L["bars"]]


def test_by_name_clean_as_before_reordered_own_missing_left_out():
    clean = [bar("a", FOUR, 0), bar("c", FOUR, 20)]
    L = lay(clean + [bar("r", ["FP2", "FP1", "FP4", "FP3"], 30), bar("m", ["FP1", "FP2", "FP3"], 40)])
    out, left = four_by_name(L, FOUR)
    assert left == 1 and [o["layer"] for o in out] == [list(range(5))] * 3
    names = [c["name"] for c in L["cams"]]
    idx = [names.index(ch) for ch in FOUR]
    for o, b in zip(out[:2], clean, strict=True):  # (the clean bars: the same arrays as the read by place)
        assert np.array_equal(o["v"], np.asarray(b["actual"], dtype=float)[:, idx, :])
    assert out[2]["v"][0, :, 0].tolist() == [31.0, 32.0, 33.0, 34.0]  # (FP1 … FP4 by name, not by place)


def test_excluded_and_older_answers():
    L = lay([bar("a", FOUR, 0), bar("b", FOUR, 10)])
    out, left = four_by_name(L, FOUR, frozenset({"b"}))
    assert len(out) == 1 and left == 0
    old = {"cams": L["cams"], "bars": [{k: v for k, v in b.items() if k != "channels"} for b in L["bars"]]}  # (no per-bar names)
    out2, left2 = four_by_name(old, FOUR)
    assert left2 == 0 and all(np.array_equal(a["v"], b["v"]) for a, b in zip(out2, four_by_name(L, FOUR)[0], strict=True))
    out3, _ = four_by_name(L, ["FP1", "FP2", "FP3", "FP9"])  # (the four not all among the cameras: every camera, as before)
    assert out3[0]["v"].shape[1] == 4


def test_l1_pass_goes_on_after_a_roll_it_cannot_read(tmp_path):
    import pandas as pd
    bf = pd.DataFrame([{"equip_id": eq, "product": "M1", "roll_id": f"{eq}-R{r}", "uid": f"{eq}-{r}-{b}", "status": "valid", "usable": True, "src": "",
                        "start_time": f"2026-11-01T{r:02d}:{b:02d}:00"} for eq in ("EQ01", "EQ02") for r in range(3) for b in range(4)])
    calls = []

    def labels(eq, prod, roll):
        calls.append(roll)
        if roll == "EQ01-R1":
            raise IndexError("index 3 is out of bounds for axis 1 with size 3")
        return {"settle": {"seen": True, "hit": False, "v": 1.0, "x": "Sx"}}

    def eq_pass(eq, rolls):
        return {r: {"cam_flip": {"seen": True, "hit": False}, "cam_step": {"seen": False, "hit": False}} for r in rolls}

    cfg = {"stop": {"min_minutes": 10}, "shape": {"min_r2": 0.5}, "sway": {"window_bars": 4}, "camera": {"flip": -0.6}, "level": {}, "show": {"x": 1}}
    out = phenom.run(tmp_path, phenom.file_stamp("ck", "sd", cfg), phenom.roll_table(bf), labels, eq_pass, front=["EQ01"])
    assert len(calls) == 6 and len(out) == 6  # (every roll measured — the bad one did not stop the pass)
    bad = out[out["roll"] == "EQ01-R1"].iloc[0]
    assert bad["err"] and not bad["settle_seen"]
    assert out[out["roll"] != "EQ01-R1"]["settle_seen"].all()
