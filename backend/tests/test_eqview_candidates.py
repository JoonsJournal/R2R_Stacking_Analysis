"""7단계 차례 6 (S7_차례6_걸음0_실험후보): 실험 후보의 표 — the join adds no number: every row's values are its sources'
fields (rank = /compare's effects · phenomena = map A's cells · split = map B's rows), the order is the ranking's, and
'다음에 확인할 것' is the missing facts' codes in a fixed order."""
from __future__ import annotations

import re
from pathlib import Path

from app.eqview.candidates import PH_WORD, RANK_KEYS, join, next_words, sheets

LV = {"judge_min_bars": 50, "judge_min_rolls": 5}


def _eff(eq, cls="보통", trend="안정", **k):
    return {"equip": eq, "cls": cls, "effect": k.get("effect", -1.0), "ci_lo": -2.0, "ci_hi": 0.5, "q": 0.1, "raw": -1.1, "bad_ratio": 0.1,
            "bad_observed": 3, "trend": trend, "n_bars": k.get("n_bars", 120), "n_rolls": k.get("n_rolls", 6), "p": 0.02, "mean": 90.0}


def _rank(effs):
    return {"available": True, "cut": "C", "levels": LV, "effects": effs}


def _map(cells, rows):
    return {"name": {"analysis": "eqview.map"}, "l1": {"state": "done"}, "map": {"rows": [{"id": r} for r in rows],
            "cols": [{"id": p} for p in ("settle", "radius", "sway")], "cells": cells}}


def _some(v, seen=10):
    return {"state": "some", "v": v, "lo": v / 2, "hi": min(1, v * 2), "hit": round(v * seen), "seen": seen, "n": seen, "trend": False}


def test_rows_are_the_rankings_order_with_its_fields_and_the_maps_cells():
    rank = _rank([_eff("EQ2", cls="문제", trend="악화"), _eff("EQ1"), _eff("EQ3", cls="표본 적음", n_bars=20, n_rolls=2)])
    cells = {"EQ2|settle": _some(0.2), "EQ2|radius": _some(0.5), "EQ2|sway": _some(0.1), "EQ1|settle": {"state": "zero", "v": 0.0, "lo": 0, "hi": 0.3, "hit": 0, "seen": 8, "n": 8},
             "EQ3|settle": {"state": "short", "n": 2, "seen": 2, "hit": 0}, "EQ9|settle": {"state": "pending", "n": 4, "seen": 1, "hit": 0}}
    split = {"name": {"analysis": "eqview.map"}, "split": {"rows": {"EQ1": {"word": "cannot", "why": "one_model", "more": 3}, "EQ2": {"word": "eq_only", "effect": 0.1, "lo": 0.05, "hi": 0.2}},
                                                        "cols": {}, "groups": 1}}
    d = join(rank, _map(cells, ["EQ1", "EQ2", "EQ3", "EQ9"]), split, None, "settle")
    assert [r["equip"] for r in d["rows"]] == ["EQ2", "EQ1", "EQ3", "EQ9"]  # the ranking's order · a map-only equipment after
    e2 = d["rows"][0]
    assert e2["rank"] == {k: rank["effects"][0][k] for k in RANK_KEYS}  # its fields as they are — no other number
    assert [(p["ph"], p["v"], p["hit"], p["seen"]) for p in e2["phen"]] == [("radius", 0.5, 5, 10), ("settle", 0.2, 2, 10)]  # the two largest
    assert e2["split"] == split["split"]["rows"]["EQ2"] and e2["next"] == [{"k": "trend", "dir": "악화"}]
    assert d["rows"][1]["next"] == [{"k": "split_cannot", "why": "one_model", "more": 3}] and d["rows"][1]["phen"] == []
    # ① the sample before ② the marks · EQ9: not in the ranking (no rank) and its marks still pending
    assert d["rows"][2]["next"] == [{"k": "sample", "bars": 20, "rolls": 2, "min_bars": 50, "min_rolls": 5}, {"k": "phen_short", "read": 2}]
    assert d["rows"][3]["rank"] is None and [x["k"] for x in d["rows"][3]["next"]] == ["sample", "phen_pending"]
    assert (d["n_all"], d["judged"], d["split_can"], d["split_n"], d["split_groups"]) == (3, 2, 1, 2, 1)
    assert (d["n_bars"], d["n_rolls"]) == (120 + 120 + 20, 6 + 6 + 2)


def test_the_target_narrows_the_rows_and_a_ranking_not_available_says_its_note():
    rank = _rank([_eff("EQ2"), _eff("EQ1")])
    d = join(rank, _map({}, ["EQ1", "EQ2"]), None, ["EQ1"], "settle")
    assert [r["equip"] for r in d["rows"]] == ["EQ1"] and d["n_all"] == 2 and d["rows"][0]["ph_state"] == "none" and d["rows"][0]["split"] is None
    off = join({"available": False, "note": "최종 MARGIN 이 있는 bar 가 없습니다"}, _map({}, ["EQ1"]), None, None, "settle")
    assert off["available"] is False and off["note"].startswith("최종 MARGIN") and off["rows"][0]["rank"] is None



def test_the_file_rows_are_the_screens_and_an_unjudged_value_is_empty_with_its_state():
    rank = _rank([_eff("EQ2", cls="문제", trend="악화"), _eff("EQ3", cls="자료 부족", n_bars=4, n_rolls=1)])
    d = join(rank, _map({"EQ2|radius": _some(0.5), "EQ3|settle": {"state": "short", "n": 2, "seen": 2, "hit": 0}}, ["EQ2", "EQ3"]), None, None, "settle")
    (name, head, rows), (name2, _, cond) = sheets(d, [("데이터 세트", "x")])
    assert (name, name2, cond) == ("후보", "조건", [["데이터 세트", "x"]])
    assert [r[0] for r in rows] == [r["equip"] for r in d["rows"]] and len(head) == len(rows[0])
    e2 = rows[0]
    assert e2[1:9] == ["문제", -1.0, -2.0, 0.5, 0.1, 0.1, 3, "악화"] and e2[11] == "간격 변화 5 / 10" and e2[14] is None
    e3 = rows[1]
    assert e3[1:9] == [None] * 8 and e3[9:11] == [4, 1]  # not judged: empty — never 0
    assert e3[14] == "자료 부족 · 현상 — 읽은 롤 2" and e3[13].startswith("표본 — bar 4 · 롤 1")


def test_the_files_words_are_the_windows():
    """The xlsx's phenomenon · next words = the window's terms (frontend baro/terms.ts) — one wording."""
    terms = (Path(__file__).resolve().parents[2] / "frontend/src/baro/terms.ts").read_text(encoding="utf-8")
    for k, v in PH_WORD.items():
        assert f"'baro.eqmap.ph.{k}': '{v}'" in terms
    fe = dict(re.findall(r"'baro\.eqcand\.next\.(\w+)': '([^']*)'", terms))
    say = lambda s, **kw: re.sub(r"\{(\w+)\}", lambda m: str(kw[m.group(1)]), s)  # noqa: E731
    assert next_words([{"k": "sample", "bars": 3, "rolls": 1, "min_bars": 50, "min_rolls": 5}]) == [say(fe["sample"], b=3, r=1, mb=50, mr=5)]
    assert next_words([{"k": "phen_short", "read": 2}, {"k": "phen_pending"}]) == [say(fe["phenShort"], n=2), fe["phenPending"]]
    assert next_words([{"k": "split_cannot", "why": "x", "more": 4}, {"k": "split_cannot", "why": "x"}, {"k": "split_trend"}, {"k": "trend", "dir": "악화"}]) == \
        [say(fe["splitMore"], n=4), fe["split"], fe["splitTrend"], fe["trend"]]


def test_ep_rows_are_the_quality_cells_under_their_equipment():
    """걸음 4: by ep — each EP cell of the quality answer under its equipment's row (the ranking's order) · its C share as it
    is · the model's split word · the EP's own sample first when its rolls are under the threshold."""
    rank = _rank([_eff("EQ2", cls="문제"), _eff("EQ1")])
    q = {"map": {"cells": {"EQ1|MA": {"state": "some", "v": 0.2, "lo": 0.1, "hi": 0.3, "hit": 4, "n": 20, "rolls": 6, "trend": False},
                           "EQ2|MB": {"state": "zero", "v": 0.0, "lo": 0.0, "hi": 0.2, "hit": 0, "n": 12, "rolls": 2, "trend": False},
                           "EQ2|MA": {"state": "some", "v": 0.5, "lo": 0.3, "hi": 0.7, "hit": 6, "n": 12, "rolls": 5, "trend": False}}}}
    split = {"split": {"rows": {}, "cols": {"MA": {"word": "any_eq"}}, "groups": 1}}
    d = join(rank, _map({}, ["EQ1", "EQ2"]), split, None, "settle", q)
    assert d["by"] == "ep" and [(r["equip"], r["model"]) for r in d["rows"]] == [("EQ2", "MA"), ("EQ2", "MB"), ("EQ1", "MA")]
    assert d["rows"][0]["q"]["v"] == 0.5 and d["rows"][0]["split_col"] == {"word": "any_eq"} and d["rows"][1]["split_col"] is None
    assert d["rows"][1]["next"][0] == {"k": "sample", "bars": 12, "rolls": 2, "min_bars": 50, "min_rolls": 5}
    assert (d["n_bars"], d["n_rolls"]) == (12 + 12 + 20, 5 + 2 + 6)
