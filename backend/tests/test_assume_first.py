"""판 7 ⑤ '무엇부터 고칠까' (검토 S8-6a §2-2 · §2-5): scenario.first — each candidate alone, one pass — gives for every candidate the
very numbers of run() + summary() of that candidate alone: n · left (its own — the denominators differ) · le_b · le_c [now, after] ·
up · down; the changed bars are those whose grade moved."""
from __future__ import annotations

import pytest

from app.assume import judge, scenario as sc, transforms as tf

from test_assume_m2m4 import _x


@pytest.fixture(scope="module")
def setup():
    xs = {f"u{i}": _x(n=n, own=own, seed=i, L=L, drift=dr) for i, (n, own, L, dr) in enumerate(
        [(600, 6.0, 12.0, 0.0), (600, 4.0, 14.0, 30.0), (600, 8.0, 10.0, 0.0), (30, 6.0, 12.0, 0.0), (600, 2.0, 20.0, 40.0), (600, 7.0, 11.0, 10.0)])}
    xs["u6"] = dict(xs["u0"], P=None)  # (M2: no_design)
    bars = [{"uid": u, "roll": "R1" if i < 4 else "R2", "eq": "E", "product": "M"} for i, u in enumerate(xs)]
    mine = {u: judge.judge(x)["grade0"] for u, x in xs.items()}
    es = sc.eq_sigma(bars, xs.get, 0, 0)["sigma"]
    cands = [{"steps": [{"kind": "M2", "cam": 0, "axis": 0, "target": round(es / 3, 1), "eq_sigma": es}]},
             {"steps": [{"kind": "M4", "base": "mid"}]}, {"steps": [{"kind": "M1", "cam": 0, "turn": 180}]},
             {"steps": [{"kind": "M1", "cam": 1, "turn": 90}]}, {"steps": [{"kind": "P4", "keep": 0.5}]}]
    return xs, bars, mine.get, cands


def test_each_candidate_is_run_alone(setup):
    xs, bars, ours, cands = setup
    got = sc.first(bars, cands, xs.get, ours)
    assert len(got) == len(cands)
    for c, g in zip(cands, got):
        rows, left = sc.run(bars, c, xs.get, ours)
        s = sc.summary(rows, left)
        assert (g["n"], g["left"], g["le_b"], g["le_c"], g["up"], g["down"]) == (s["n"], s["left"], s["le_b"], s["le_c"], s["up"], s["down"]), c
        assert sorted(g["changed"]) == sorted(r["uid"] for r in rows if r["grade1"] != r["grade0"])


def test_the_denominators_differ_and_nothing_moves_for_180_or_p4(setup):
    xs, bars, ours, cands = setup
    m2, m4, m1, _, p4 = sc.first(bars, cands, xs.get, ours)
    assert m4["left"].get("under_40") == 1 and m2["left"].get("no_design") == 1 and m4["left"] != m2["left"]  # (each its own bars — another bar left out)
    for r in (m1, p4):  # ('0 — 등급 그대로')
        assert r["up"] == r["down"] == 0 and r["le_c"][0] == r["le_c"][1] and r["changed"] == []


def test_a_bar_read_once_and_stop(setup):
    xs, bars, ours, cands = setup
    seen = []
    sc.first(bars, cands, lambda u: (seen.append(u), xs[u])[1], ours)
    assert sorted(seen) == sorted(xs)  # (one pass — every bar's inputs read once for all candidates)
    assert all(r["n"] == 0 for r in sc.first(bars, cands, xs.get, ours, stop=lambda: True))
    with pytest.raises(ValueError):
        sc.first(bars, [{"steps": [{"kind": "M9"}]}], xs.get, ours)
    assert tf.KINDS  # (the kinds the canonical form knows)
