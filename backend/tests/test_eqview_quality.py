"""7단계 차례 1 걸음 4-1 — the grid's quality colours (app/eqview/quality · S7_차례1_걸음4_걸음0 §2 · review S7-19 condition 3).

⑫ the MARGIN's middle of the whole, unfiltered frame is rc8 설비 비교's own grid value (old frame `app.compare._compare`
— its `grid.cells` mean · n), cell by cell; MINUS: a different clean-bar filter (NG bars let in) no longer matches.
And: rc8's two sample levels give the states · the shares (C · B or worse) with Wilson's interval and 'zero' · the
target's equipment kept without changing their colour · the period by the bar's start time."""
from __future__ import annotations

import types

import numpy as np
import pandas as pd
import pytest

from app import compare as old
from app.eqview import quality as q

LV = {"judge_min_bars": 50, "judge_min_rolls": 5, "show_min_bars": 15, "show_min_rolls": 2}


def _frame(n_eq: int = 12, seed: int = 0) -> pd.DataFrame:
    """rc8 test_compare's _seed, with a grade (1 … 5 from the MARGIN) and a day — the columns compare.frame() gives."""
    rng = np.random.default_rng(seed)
    models = {"M1": 95.0, "M2": 92.0, "M3": 97.0}
    rows, uid = [], 0
    for e in range(n_eq):
        eq = f"EQ{e:02d}"
        mix = rng.permutation(list(models))[: rng.integers(1, 4)]
        n_roll = int(rng.integers(1, 9))
        for r in range(n_roll):
            v, m = rng.normal(0, 0.6), mix[r % len(mix)]
            for _b in range(int(rng.integers(3, 14))):
                y = models[m] + v + rng.normal(0, 1.0)
                grade = 1 + int(np.clip((models[m] + 1.0 - y) // 0.8, 0, 4))
                rows.append({"uid": f"u{uid}", "equip": eq, "model": m, "roll": f"{eq}|R{r}", "y": y, "grade": float(grade),
                             "day": pd.Timestamp("2026-11-01") + pd.Timedelta(days=r)})
                uid += 1
    return pd.DataFrame(rows)


@pytest.fixture
def old_on(monkeypatch):
    """The old frame's comparison on a given frame (no DB data set): its frame() and its store's NG count."""
    def run(df: pd.DataFrame) -> dict:
        monkeypatch.setattr(old, "frame", lambda: df)
        monkeypatch.setattr(old, "store", types.SimpleNamespace(bf=pd.DataFrame({"status": ["valid"] * len(df)}), view=None))
        return old._compare("C", LV)
    return run


def test_12_the_middle_is_rc8s_grid_cell_by_cell(old_on):
    df = _frame()
    got = q.cells(df, LV, "mid")
    rc8 = {f"{c['equip']}|{c['model']}": c for c in old_on(df)["grid"]["cells"]}
    assert set(rc8) == set(got["cells"])
    for k, c in rc8.items():
        mine = got["cells"][k]
        assert mine["n"] == c["n"]
        if mine["state"] != "short":
            assert mine["v"] == pytest.approx(c["mean"], abs=5e-7)  # (rc8's answer is rounded to 6 places — app/compare._f)


def test_12_minus_a_different_clean_filter_does_not_match(old_on):
    df = _frame()
    rc8 = {f"{c['equip']}|{c['model']}": c for c in old_on(df)["grid"]["cells"]}
    ng = df.sample(40, random_state=1).assign(y=lambda x: x["y"] - 6.0, uid=lambda x: x["uid"] + "ng")  # (NG bars let in)
    got = q.cells(pd.concat([df, ng], ignore_index=True), LV, "mid")
    differ = [k for k, c in rc8.items() if got["cells"][k]["n"] != c["n"]
              or (got["cells"][k].get("v") is not None and abs(got["cells"][k]["v"] - c["mean"]) > 5e-7)]
    assert differ  # (the test sees a filter that is not rc8's)


def test_two_levels_give_the_states():
    assert q.state(0, 0, LV) == "none"
    assert q.state(14, 5, LV) == "short" and q.state(30, 1, LV) == "short"  # (under show: bars or rolls)
    assert q.state(15, 2, LV) == "some"
    df = _frame()
    c = q.cells(df, LV, "mid")["cells"]
    for k, x in c.items():
        e, m = k.split("|")
        g = df[(df["equip"] == e) & (df["model"] == m)]
        nb, nr = len(g), g["roll"].nunique()
        assert x["state"] == ("short" if nb < 15 or nr < 2 else "some")
        if x["state"] == "some":
            assert x["trend"] == (nb < 50 or nr < 5)  # (under judge: pale)


def test_shares_with_wilson_and_zero():
    df = _frame()
    c = q.cells(df, LV, "c")["cells"]
    some = [x for x in c.values() if x["state"] in ("some", "zero")]
    assert some
    for x in some:
        assert 0 <= x["lo"] <= x["v"] <= x["hi"] <= 1
        assert (x["state"] == "zero") == (x["hit"] == 0)
    b = q.cells(df, LV, "b")["cells"]
    for k, x in c.items():
        if x["state"] == "some" and b[k]["state"] in ("some", "zero"):
            assert b[k]["v"] >= x["v"]  # (B or worse holds C or worse)
    with pytest.raises(ValueError):
        q.cells(df, LV, "x")


def test_the_targets_equipment_keep_their_colour():
    df = _frame()
    whole = q.cells(df, LV, "mid")["cells"]
    two = q.cells(df, LV, "mid", eqs=["EQ01", "EQ02"])
    assert {r["id"] for r in two["rows"]} <= {"EQ01", "EQ02"}
    for k, x in two["cells"].items():
        assert x == whole[k]  # (the adjustment is over every equipment of the frame — picking does not move it)


def test_the_period_is_the_bars_start_time_and_models():
    df = _frame()
    starts = pd.Series(df["day"].to_numpy(), index=df["uid"])
    d = q.select(df, starts, ["M1"], pd.Timestamp("2026-11-02"), pd.Timestamp("2026-11-03"))
    assert set(d["model"]) <= {"M1"}
    assert d["day"].between(pd.Timestamp("2026-11-02"), pd.Timestamp("2026-11-03")).all()
    assert len(q.select(df, starts, None, None, None)) == len(df)


def test_the_answer_is_named_as_the_maps_and_reads_the_period_as_they_do():
    df = _frame()
    starts = pd.Series(df["day"].to_numpy(), index=df["uid"])
    a = q.answer(df, starts, LV, "c", ["EQ01"], None, "2026-11-02", "2026-11-03", "50|5|15|2")
    assert a["name"]["analysis"] == "eqview.quality" and a["name"]["metric"] == "c" and a["name"]["stamp"] == {"set": "50|5|15|2"}
    assert len(a["name"]["target"]) == 12 and a["levels"] == LV  # (the server's target key — never the screen's)
    assert {r["id"] for r in a["map"]["rows"]} <= {"EQ01"}
    assert q.answer(df, starts, LV, "mid", None, None, None, None, "s")["name"]["target"] == "all"
    with pytest.raises(ValueError):
        q.answer(df, starts, LV, "c", None, None, "2026-11-02T00:00:00Z", None, "s")  # (a zone refused — S7-22 ④)
