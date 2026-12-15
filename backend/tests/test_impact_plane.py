"""걸음 0 영향보기 ② ④ §1 · §4: six groups — two with a large settling and −3 %p margin on the much side (→ '먼저' ● · y = +3 up) ·
two large with no effect (○ · y ≈ 0) · one of rolls 4 (→ the cannot band) · one with no answer (→ waiting) · x = the hit rolls'
median of settle_v · the marks."""
from __future__ import annotations

import pandas as pd

from app.impact.plane import plane


def _phenom():
    rows = []
    for g, v in (("G1", 8.0), ("G2", 9.0), ("G3", 8.5), ("G4", 7.5), ("G5", 3.0), ("G6", 2.0)):
        for i in range(6):
            rows.append({"eq": g, "product": "P", "roll": f"R{i}", "settle_hit": i < 4, "settle_v": v + (0 if i < 4 else 50)})
    return pd.DataFrame(rows)


def _sum(eq, product):
    big = {"ph": "settle", "y": "margin", "effect": -3.0, "lo": -4.0, "hi": -2.0, "state": "big"}
    zero = {"ph": "settle", "y": "margin", "effect": 0.1, "lo": -0.5, "hi": 0.6, "state": "none"}
    few = {"ph": "settle", "y": "margin", "effect": -1.0, "lo": None, "hi": None, "state": "cannot"}
    return {"G1": {"cells": [big], "n_rolls": 6}, "G2": {"cells": [big], "n_rolls": 6}, "G3": {"cells": [zero], "n_rolls": 6},
            "G4": {"cells": [zero], "n_rolls": 6}, "G5": {"cells": [few], "n_rolls": 4}}.get(eq)


def test_the_plane_places_the_six():
    ph = _phenom()
    a = plane(ph[["eq", "product"]], ph, _sum, "settle", "margin", {"margin": 2.0})
    p = {x["eq"]: x for x in a["points"]}
    assert set(p) == {"G1", "G2", "G3", "G4"} and [x["eq"] for x in a["cannot"]] == ["G5"] and [x["eq"] for x in a["waiting"]] == ["G6"]
    assert p["G1"]["y"] == 3.0 and p["G1"]["lo"] == 2.0 and p["G1"]["hi"] == 4.0 and p["G1"]["state"] == "big"  # (worse up)
    assert p["G3"]["state"] == "none" and abs(p["G3"]["y"]) < 0.2
    assert p["G1"]["x"] == 8.0 and p["G1"]["n_hit"] == 4  # (the hit rolls only — the other two's 58 left out)
    assert a["marks"]["y_mark"] == 2.0 and a["marks"]["y_kind"] == "effect" and a["marks"]["x_mid"] == 7.75
    s = plane(ph[["eq", "product"]], ph, lambda e, p_: {"cells": [{"ph": "settle", "y": "Twist", "dose": {"rho": -0.5, "lo": -0.7, "hi": -0.3}, "state": "big"}], "n_rolls": 6},
              "settle", "Twist", {})
    assert s["points"][0]["y"] == 0.5 and s["points"][0]["lo"] == 0.3 and s["marks"]["y_kind"] == "rho" and s["marks"]["y_mark"] == 0.3
