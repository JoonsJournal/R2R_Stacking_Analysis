"""걸음 0 견줌줄 §4: sway — the same model's four (period 38 · 38 · 38 · 24): only the 24 orange · radius — usual three · reverse one ·
none one: the reverse orange ↘ · the none '—' (another way than this usual one — orange too) · the same equipment's other models · none to compare."""
from __future__ import annotations

import pandas as pd

from app.eqview.cardcmp import cardcmp, way


def _rows(groups):
    rows = []
    for eq, prod, n, extra in groups:
        for i in range(n):
            rows.append({"eq": eq, "product": prod, "roll": f"R{i}", **extra})
    return pd.DataFrame(rows)


def test_sway_period_out_of_the_fixed_band_is_orange():
    sw = lambda p: {"sway_seen": True, "sway_hit": True, "sway_v": 2.0, "sway_x": str(p)}  # noqa: E731
    P = _rows([("E0", "M", 6, sw(38)), ("E1", "M", 5, sw(38)), ("E2", "M", 4, sw(38)), ("E3", "M", 3, sw(38)), ("E4", "M", 7, sw(24)),
               ("E0", "M2", 4, sw(38)), ("E9", "M9", 9, sw(10))])
    a = cardcmp(P, "sway", "E0", "M", 1.0)
    assert a["me"]["period"] == 38.0 and a["me"]["n_hit"] == 6
    got = {(c["eq"], c["product"]): c["other"] for c in a["others"]}
    assert got == {("E4", "M"): True, ("E1", "M"): False, ("E2", "M"): False, ("E3", "M"): False, ("E0", "M2"): False}  # (E9 · M9: neither — not shown)
    assert [c["eq"] for c in a["others"][:4]] == ["E4", "E1", "E2", "E3"]  # (the most hit rolls first)


def test_radius_way_and_nothing_to_compare():
    rd = lambda dx, dy: {"radius_seen": True, "radius_hit": True, "radius_dx": dx, "radius_dy": dy}  # noqa: E731
    P = _rows([("E0", "M", 5, rd(-3.0, 1.0)), ("E1", "M", 5, rd(-2.0, 1.5)), ("E2", "M", 5, rd(-4.0, 2.0)), ("E3", "M", 5, rd(3.0, -1.0)), ("E4", "M", 5, rd(0.1, 0.1))])
    a = cardcmp(P, "radius", "E0", "M", 1.0)
    w = {c["eq"]: (c["way"], c["other"]) for c in a["others"]}
    assert a["me"]["way"] == "usual" and w["E3"] == ("reverse", True) and w["E1"] == ("usual", False) and w["E4"] == ("none", True)
    assert way(None, 1.0, 1.0) is None
    b = cardcmp(_rows([("E0", "M", 5, rd(-3.0, 1.0))]), "radius", "E0", "M", 1.0)
    assert b["none"] and b["others"] == []
