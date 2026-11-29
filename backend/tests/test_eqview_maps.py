"""7단계 차례 1 걸음 2 — the maps (S7_차례1_걸음0 §3 ① ② · §5).

The answers come from gen_synthetic's eqview plan (each roll's truth, drawn from the seed) and are summed by hand here
(plain dicts). ① cells · row sums · column sums — a short cell's rolls ARE in its row and column (a map that leaves them
out fails). ② the states: none · pending · short · zero · some (+ trend at 3 ~ 4)."""
from __future__ import annotations

import importlib.util
from collections import defaultdict

import pandas as pd

from app.eqview import maps, target
from app.eqview.measure import FAMILIES
from conftest import ROOT

spec = importlib.util.spec_from_file_location("gen_synthetic", ROOT / "scripts" / "gen_synthetic.py")
gs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gs)
PLAN = gs.eqview_plan()


def tables(plan=PLAN, drop: set[str] = frozenset()):
    rolls, rows = [], []
    for i, x in enumerate(plan["rolls"]):
        t0 = f"2026-11-{1 + i % 28:02d}T{i % 24:02d}:00:00"
        rolls.append({"eq": x["eq"], "product": x["model"], "roll": x["roll"], "t0": t0, "n_bars": 12, "row_fp": f"fp{i}"})
        if x["roll"] in drop:
            continue
        r = {"eq": x["eq"], "product": x["model"], "roll": x["roll"], "row_fp": f"fp{i}", "t0": t0}
        for ph in FAMILIES:
            r[f"{ph}_seen"], r[f"{ph}_hit"] = True, bool(x["truth"].get(ph))
        rows.append(r)
    return pd.DataFrame(rolls), pd.DataFrame(rows)


def test_map_b_cells_and_sums_by_hand():
    rolls, rows = tables()
    got = maps.map_b(rolls, rows, "settle")
    cell, eq, mo = defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0])
    for x in PLAN["rolls"]:
        h = int(x["truth"]["settle"])
        for d, k in ((cell, f"{x['eq']}|{x['model']}"), (eq, x["eq"]), (mo, x["model"])):
            d[k][0] += 1
            d[k][1] += h
    for k, (n, h) in cell.items():
        c = got["cells"][k]
        assert c["n"] == n and c["hit"] == h, (k, c)
        if n >= 3:
            assert abs(c["v"] - h / n) < 1e-12
        else:
            assert c["state"] == "short" and "v" not in c
    for r in got["rows"]:
        assert (r["seen"], r["hit"]) == tuple(eq[r["id"]]), r  # (short cells' rolls included)
    for c in got["cols"]:
        assert (c["seen"], c["hit"]) == tuple(mo[c["id"]]), c


def test_map_a_by_hand():
    rolls, rows = tables()
    got = maps.map_a(rolls, rows)
    for ph in FAMILIES:
        for e in PLAN["eqs"]:
            mine = [x for x in PLAN["rolls"] if x["eq"] == e]
            if not mine:
                continue
            c = got["cells"][f"{e}|{ph}"]
            assert c["n"] == len(mine) and c["hit"] == sum(x["truth"][ph] for x in mine)
    assert {c["id"]: c["hit"] for c in got["cols"]} == {ph: sum(x["truth"][ph] for x in PLAN["rolls"]) for ph in FAMILIES}


def test_the_states():
    rolls, rows = tables()
    c = maps.map_b(rolls, rows, "jig")["cells"]
    n = PLAN["cells"]
    assert "EQ04|M03" not in c  # (no roll — nothing)
    one = next(k for k, v in n.items() if 1 <= v <= 2)
    assert c[one]["state"] == "short" and c[one]["n"] == n[one]
    few = next((k for k, v in n.items() if 3 <= v <= 4), None)
    if few:
        assert c[few]["state"] in ("zero", "some") and c[few]["trend"]
    assert c["EQ03|M04"]["state"] == "some" and not c["EQ03|M04"]["trend"]
    zero = maps.cell(5, 5, 0, False)
    assert zero["state"] == "zero" and zero["v"] == 0 and zero["hi"] > 0  # (Wilson: 0 / 5 is not certain)
    # pending: a roll of a cell in reach with no row yet
    first = next(x["roll"] for x in PLAN["rolls"] if x["eq"] == "EQ03" and x["model"] == "M04")
    rolls2, rows2 = tables(drop={first})
    assert maps.map_b(rolls2, rows2, "jig")["cells"]["EQ03|M04"]["state"] == "pending"
    assert maps.cell(0, 0, 0, False) == {"state": "none", "n": 0}


def test_the_target():
    rolls, _ = tables()
    t = target.select(rolls, eqs=["EQ01", "EQ03"], models=["M04"])
    assert set(t["eq"]) <= {"EQ01", "EQ03"} and set(t["product"]) == {"M04"}
    assert target.key(None, None, None, None) == "all" and target.key(["EQ03", "EQ01"], None, None, None) == target.key(["EQ01", "EQ03"], None, None, None)


def test_the_period_as_times_not_text():
    """Review S7-20 ③: a roll at the period's very start ('2026-11-09 10:00:00' in the file, '2026-11-09T10:00' from the
    filter) is inside; an end given as a date covers that day; a NaN start (the 11/29 bug) is no filter."""
    r = pd.DataFrame([{"eq": "E", "product": "M", "roll": f"r{i}", "t0": t, "t1": t, "n_bars": 1, "row_fp": "x"} for i, t in
                      enumerate(["2026-11-09 09:59:00", "2026-11-09 10:00:00", "2026-11-20 23:30:00", "2026-11-21 00:00:00"])])
    assert list(target.select(r, frm="2026-11-09T10:00")["roll"]) == ["r1", "r2", "r3"]
    assert list(target.select(r, frm="2026-11-09T10:00", to="2026-11-20")["roll"]) == ["r1", "r2"]
    assert list(target.select(r, to="2026-11-20T23:30:00")["roll"]) == ["r0", "r1", "r2"]
    assert len(target.select(r, frm="NaN")) == 4 and len(target.select(r, frm="")) == 4


def test_a_period_with_a_zone_is_refused_not_shifted():
    """Review S7-22 ④: the screen sends the wall clock without a zone (lib/brush formatLocal); a zoned value (…Z — a
    browser's toISOString — or …+09:00) would shift by 9 hours if converted, so it is refused (the route says 422)."""
    r = pd.DataFrame([{"eq": "E", "product": "M", "roll": "r1", "t0": "2026-11-09 10:00:00", "n_bars": 1, "row_fp": "x"}])
    assert list(target.select(r, frm="2026-11-09T10:00:00")["roll"]) == ["r1"]  # (formatLocal's form)
    for bad in ("2026-11-09T01:00:00Z", "2026-11-09T10:00:00+09:00"):
        try:
            target.select(r, frm=bad)
        except ValueError:
            continue
        raise AssertionError(f"{bad} not refused")


def test_the_period_keeps_the_rolls_that_overlap_it():
    """Review S7-23: a roll begun before the period and running into it is in (as the roll matrix shows its bars there);
    a roll begun after the period's end, or ended before its start, is out."""
    r = pd.DataFrame([{"eq": "E", "product": "M", "roll": k, "t0": a, "t1": b, "n_bars": 2, "row_fp": "x"} for k, a, b in [
        ("into", "2026-11-08 20:00:00", "2026-11-09 12:00:00"), ("inside", "2026-11-10 08:00:00", "2026-11-10 18:00:00"),
        ("before", "2026-11-07 08:00:00", "2026-11-08 09:00:00"), ("after", "2026-11-21 00:10:00", "2026-11-21 09:00:00"),
        ("out_of", "2026-11-20 22:00:00", "2026-11-21 04:00:00")]])
    assert list(target.select(r, frm="2026-11-09T10:00:00", to="2026-11-20")["roll"]) == ["into", "inside", "out_of"]
