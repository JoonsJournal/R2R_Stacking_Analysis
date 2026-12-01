"""7단계 차례 6 (S7_차례6_걸음0_관계보기 §6 · D2 §8.7): 관계 보기 — each rule here fails its test if it is taken out:
the state thresholds · the cell medians taken off · cells of 3 rolls · no spread within cells = cannot · units drawn
whole · the layer bands · BH · the 0.6 width · a phenomenon's ≥ 5 / ≥ 5 seen rolls · a seed per pair."""
from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from app.eqview.relation import spearman, table


def _pts(cells: int, per: int, seed: int, make):
    """cells × per rolls: columns cell · t · layers · and what make(rng, cell index, roll index) gives."""
    rng = np.random.default_rng(seed)
    rows = []
    for c in range(cells):
        base = {"cell": f"EQ{c:03d}|M1"}
        for r in range(per):
            rows.append({**base, "t": float(c * per + r), "layers": float(rng.integers(200, 400)), **make(rng, c, r)})
    return pd.DataFrame(rows)


def _row(d, k="x"):
    return next(r for r in d["rows"] if r["x"] == k)


def test_1_the_states_strong_none_weak():
    strong = _pts(40, 5, 1, lambda g, c, r: (lambda x: {"x": x, "y": 0.8 * x + g.normal()})(g.normal()))
    none = _pts(40, 5, 2, lambda g, c, r: {"x": g.normal(), "y": g.normal()})
    weak = _pts(200, 6, 3, lambda g, c, r: (lambda x: {"x": x, "y": 0.16 * x + g.normal()})(g.normal()))
    st = lambda p: _row(table(p, "y", [{"key": "x"}], "t", "s"))["views"]["all"]["state"]  # noqa: E731
    assert (st(strong), st(none), st(weak)) == ("strong", "none", "weak")


def test_2_only_the_cells_differ_between_cells_note():
    def mk(g, c, r):
        cx = (c % 10) / 3.0
        return {"x": cx + 0.3 * g.normal(), "y": cx + 0.3 * g.normal()}
    d = _row(table(_pts(30, 6, 4, mk), "y", [{"key": "x"}], "t", "s"))
    assert d["views"]["all"]["state"] in ("strong", "weak") and d["views"]["within"]["state"] == "none" and d["note"] == "between_cells"


def test_3_cells_of_two_rolls_cannot_within():
    d = _row(table(_pts(40, 2, 5, lambda g, c, r: {"x": g.normal(), "y": g.normal()}), "y", [{"key": "x"}], "t", "s"))
    assert d["views"]["within"]["state"] == "cannot" and d["views"]["within"]["why"] == "cells:0/40"


def test_4_no_spread_within_cells_is_cannot_not_none():
    d = _row(table(_pts(30, 5, 6, lambda g, c, r: {"x": float(c), "y": g.normal()}), "y", [{"key": "x"}], "t", "s"))
    assert d["views"]["within"]["why"] == "no_spread" and d["views"]["within"]["state"] == "cannot"


def test_5_a_roll_repeated_in_its_cell_does_not_make_a_relation():
    rng = np.random.default_rng(7)
    cx, cy = rng.normal(size=12), rng.normal(size=12)
    p = _pts(12, 10, 8, lambda g, c, r: {"x": cx[c] + 1e-6 * r, "y": cy[c] + 1e-6 * r})
    v = _row(table(p, "y", [{"key": "x"}], "t", "s"))["views"]["all"]
    assert v["n"] == 120 and v["n_eff"] < 40 and v["state"] not in ("strong", "weak")


def test_6_the_layer_count_pushing_both_layers_mixed():
    def mk(g, c, r):  # (three layer counts with a little jitter — the bands take the layer count off; within a band it barely moves)
        lay = float(g.choice([150, 250, 350]) + g.integers(-5, 6))
        return {"layers": lay, "x": lay / 100 + 0.3 * g.normal(), "y": lay / 100 + 0.3 * g.normal()}
    d = _row(table(_pts(40, 5, 9, mk), "y", [{"key": "x"}], "t", "s"))
    assert d["views"]["all"]["state"] == "strong" and d["views"]["layers"]["state"] == "none" and d["note"] == "layers_mixed"
    assert len(d["views"]["layers"]["bands"]) == 3 and d["layers_rho"] > 0.5


def test_7_bh_keeps_unrelated_pairs_quiet():
    hits = 0
    for s in range(3):
        cols = {f"x{i}": None for i in range(40)}
        p = _pts(30, 5, 100 + s, lambda g, c, r: {"y": g.normal(), **{k: g.normal() for k in cols}})
        d = table(p, "y", [{"key": k} for k in cols], f"t{s}", "s", n_boot=200)
        hits += sum(r["views"]["all"]["state"] in ("strong", "weak") for r in d["rows"])
    assert hits / 120 <= 0.05


def test_8_a_wide_interval_cannot_say_none():
    v = _row(table(_pts(12, 1, 10, lambda g, c, r: {"x": g.normal(), "y": g.normal()}), "y", [{"key": "x"}], "t", "s"))["views"]["all"]
    assert v["hi"] - v["lo"] > 0.6 and v["state"] == "cannot"


def test_9_a_phenomenon_needs_five_with_and_without_seen_only():
    def mk(g, c, r):
        i = c * 5 + r
        return {"ph:x": 1.0 if i < 3 else (np.nan if i % 7 == 0 else 0.0), "y": g.normal()}
    p = _pts(20, 5, 11, mk)
    d = _row(table(p, "y", [{"key": "ph:x", "kind": "flag"}], "t", "s"), "ph:x")
    assert d["flag"]["with"] == 3 and d["n"] == int(p["ph:x"].notna().sum()) and d["views"]["all"]["why"].startswith("flag:3/")
    assert d["views"]["all"]["state"] == "cannot"


def test_10_a_seed_per_pair_the_same_answer_and_a_row_added_changes_no_other():
    p = _pts(30, 5, 12, lambda g, c, r: {"x": g.normal(), "z": g.normal(), "y": g.normal()})
    a = _row(table(p, "y", [{"key": "x"}], "t", "s"))["views"]["all"]
    b = _row(table(p, "y", [{"key": "x"}, {"key": "z"}], "t", "s"))["views"]["all"]
    c = _row(table(p, "y", [{"key": "x"}], "t", "s"))["views"]["all"]
    assert (a["lo"], a["hi"], a["n_eff"]) == (b["lo"], b["hi"], b["n_eff"]) == (c["lo"], c["hi"], c["n_eff"])
    assert _row(table(p, "y", [{"key": "x"}], "t", "other"))["views"]["all"]["lo"] != a["lo"]  # (another stamp: other draws)


def test_spearman_ties_and_flat():
    assert spearman(np.array([1, 2, 2, 3.0]), np.array([1, 2, 2, 3.0])) == pytest.approx(1.0)
    assert np.isnan(spearman(np.ones(5), np.arange(5.0)))


def test_the_index_words_are_the_windows():
    import re
    from pathlib import Path

    from app.eqview.levels import INDICES
    from app.eqview.relation import INDEX_WORD
    terms = (Path(__file__).resolve().parents[2] / "frontend/src/baro/terms.ts").read_text(encoding="utf-8")
    fe = dict(re.findall(r"'baro\.eqlevels\.idx\.(\w+)': '([^']*)'", terms))
    assert set(INDEX_WORD) == set(INDICES) and all(fe[k] == v for k, v in INDEX_WORD.items())


def test_the_layer_count_as_x_has_no_layer_view():
    p = _pts(30, 5, 13, lambda g, c, r: {"y": g.normal()})
    d = _row(table(p, "y", [{"key": "layers"}], "t", "s"), "layers")
    assert d["n"] == 150 and d["views"]["layers"]["why"] == "x_is_layers" and d["layers_rho"] is None


def test_the_draws_at_once_equal_ranking_each_drawn_set():
    from app.eqview.relation import _boot_rho
    rng = np.random.default_rng(5)
    x, y = rng.integers(0, 6, 40).astype(float), rng.normal(size=40)  # (ties in x)
    units = [np.arange(i, min(i + 3, 40)) for i in range(0, 40, 3)]
    fast = _boot_rho(x, y, units, np.random.default_rng(9), 50)
    g = np.random.default_rng(9)
    pick = g.integers(0, len(units), (50, len(units)))
    slow = [spearman(x[np.concatenate([units[i] for i in row])], y[np.concatenate([units[i] for i in row])]) for row in pick]
    assert np.allclose(fast, slow, atol=1e-12)


def test_the_margins_parts_have_no_state_and_stay_out_of_bh():
    """S7-51 §3-1: Y = a margin index — a factor (its part) gets ρ only ('part'), no q, and is not in the BH family."""
    p = _pts(30, 5, 14, lambda g, c, r: (lambda f: {"f": f, "x": g.normal(), "y": 2 * f + 0.1 * g.normal()})(g.normal()))
    d = table(p, "y", [{"key": "f", "part_of": ["y"]}, {"key": "x"}], "t", "s")
    f, x = _row(d, "f"), _row(d, "x")
    assert f["part"] and f["views"]["all"]["state"] == "part" and f["views"]["all"]["q"] is None and f["views"]["all"]["rho"] > 0.9
    alone = _row(table(p, "y", [{"key": "x"}], "t", "s"), "x")
    assert x["views"]["all"]["q"] == alone["views"]["all"]["q"]  # (the part did not change the others' q)


def test_opposite_directions_are_said():
    """S7-51 §3-2: the whole and within cells both related, in opposite directions — 'opposite'."""
    def mk(g, c, r):
        cx = c / 10.0
        w = g.normal()
        return {"x": -3 * cx + w, "y": 3 * cx + w + 0.3 * g.normal()}
    d = _row(table(_pts(30, 6, 15, mk), "y", [{"key": "x"}], "t", "s"))
    assert d["views"]["all"]["rho"] < 0 < d["views"]["within"]["rho"] and d["note"] == "opposite"


def test_the_points_drawing():
    """차례 6 걸음 3: every roll with both values · the bins' counts add to n · within a cell of 3 rolls or more the middle is
    taken off (a cell of 2: none) · a phenomenon: two groups' quartiles instead of bins."""
    from app.eqview.relation import scatter
    p = _pts(10, 4, 16, lambda g, c, r: {"x": g.normal(), "y": g.normal(), "ph:x": float(r % 2)})
    p.loc[p.index[:2], "cell"] = "EQ999|M1"  # (a cell of 2)
    sc = scatter(p, "y", "x")
    assert sc["n"] == 40 and sum(b["n"] for b in sc["bins"]) == 40 and len(sc["bins"]) == 5
    two = [q for q in sc["points"] if q["cell"] == "EQ999|M1"]
    assert all(q["wx"] is None for q in two)
    import statistics
    sizes = p["cell"].value_counts()
    assert all(q["wx"] is None for q in sc["points"] if sizes[q["cell"]] < 3)  # (EQ000 kept 2 after two moved: none too)
    for c in [c for c in sizes.index if sizes[c] >= 3]:
        assert abs(statistics.median(q["wx"] for q in sc["points"] if q["cell"] == c)) < 1e-9
    fl = scatter(p, "y", "ph:x")
    assert set(fl["groups"]) == {"0", "1"} and "bins" not in fl


def test_the_file_rows_are_the_windows_order_and_words():
    """차례 8 걸음 3: parts last · by the whole view's state · larger |ρ| first; the states and notes in the window's words."""
    from app.eqview.relation import sheets
    v = lambda st, rho: {"state": st, "rho": rho, "lo": None, "hi": None, "q": None, "n": 9, "n_eff": 9.0, "units": 3, "dir": None}  # noqa: E731
    row = lambda x, st, rho, **k: {"x": x, "views": {"all": v(st, rho), "within": v("none", 0.1), "layers": v("cannot", None)}, "layers_rho": None, "note": None, **k}  # noqa: E731
    d = {"xs": [{"key": "a", "name": "가"}], "rows": [row("p", "part", 0.9, part=True), row("n", "none", 0.05), row("a", "weak", -0.3), row("s", "strong", 0.2),
                                                     row("w", "weak", 0.5, note="layers_mixed")]}
    name, head, rows = sheets(d, [("말", "x")])[0]
    assert [r[0] for r in rows] == ["s", "w", "가", "n", "p"] and rows[1][-1] == "층 수가 섞였을 수 있음" and rows[0][1] == "상관 있음(강)"
    assert len(head) == len(rows[0]) and rows[-1][1] == "마진의 성분"
