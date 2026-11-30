"""7단계 차례 1 걸음 6 — one map cell's rolls (app/eqview/api.cell_rolls · the detail card). The same rolls and counts as the
map's cell (map B: equipment × model · map A: equipment, every model) · newest first · a roll whose bars changed (its
row_fp no longer the file's) is 'not read' · the period keeps the overlapping rolls · an unknown phenomenon refused."""
from __future__ import annotations

import pytest

from app.eqview import api, maps
from test_eqview_maps import PLAN, tables


def test_the_cards_counts_are_the_maps_cell():
    rolls, rows = tables()
    eq, model = PLAN["rolls"][0]["eq"], PLAN["rolls"][0]["model"]
    for ph in ("settle", "radius", "jig"):
        b = maps.map_b(rolls, rows, ph)["cells"][f"{eq}|{model}"]
        c = api.cell_rolls(rolls, rows, eq, model, ph, None, None)
        assert (c["n"], c["seen"], c["hit"]) == (b["n"], b["seen"], b["hit"])
        a = maps.map_a(rolls[rolls["eq"] == eq], rows, (ph,))["cells"][f"{eq}|{ph}"]
        ca = api.cell_rolls(rolls, rows, eq, None, ph, None, None)  # (map A: every model of the equipment)
        assert (ca["n"], ca["seen"], ca["hit"]) == (a["n"], a["seen"], a["hit"])
    t0s = [x["t0"] for x in c["rolls"]]
    assert t0s == sorted(t0s, reverse=True)  # (newest first)


def test_a_changed_roll_is_not_read_and_the_period_keeps_overlaps():
    rolls, rows = tables()
    eq = PLAN["rolls"][0]["eq"]
    mine = rolls[rolls["eq"] == eq]
    one = mine.iloc[0]["roll"]
    stale = rows.copy()
    stale.loc[stale["roll"] == one, "row_fp"] = "old"  # (its bars changed since it was read)
    c = api.cell_rolls(rolls, stale, eq, None, "settle", None, None)
    x = next(r for r in c["rolls"] if r["roll"] == one)
    assert x["read"] is False and x["seen"] is False and x["hit"] is False
    day = mine.iloc[0]["t0"][:10]
    inside = api.cell_rolls(rolls, rows, eq, None, "settle", day, day)
    assert inside["n"] >= 1 and all(r["t0"][:10] == day for r in inside["rolls"])
    with pytest.raises(ValueError):
        api.cell_rolls(rolls, rows, eq, None, "other", None, None)


def test_roll_marks_agree_with_the_map_and_the_card():
    """차례 3 걸음 3: the timeline's marks — per equipment the map A cell's counts · per roll the card's state."""
    rolls, rows = tables()
    eqs = sorted(rolls["eq"].unique())
    for ph in ("settle", "radius"):
        m = api.roll_marks(rolls, rows, ph, None, None, None, None)
        assert len(m["rolls"]) == len(rolls)
        for eq in eqs[:3]:
            a = maps.map_a(rolls[rolls["eq"] == eq], rows, (ph,))["cells"][f"{eq}|{ph}"]
            e = m["eqs"][eq]
            assert (e["n"], e["seen"], e["hit"]) == (a["n"], a["seen"], a["hit"])
            c = {x["roll"]: x for x in api.cell_rolls(rolls, rows, eq, None, ph, None, None)["rolls"]}
            for x in (r for r in m["rolls"] if r["eq"] == eq):
                y = c[x["roll"]]
                assert (x["state"] == "hit") == y["hit"] and (x["state"] in ("hit", "none")) == y["seen"] and (x["state"] != "pending") == y["read"]
    with pytest.raises(ValueError):
        api.roll_marks(rolls, rows, "other", None, None, None, None)
