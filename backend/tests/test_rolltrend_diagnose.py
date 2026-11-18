"""RC6 4-4 · 4-5 진단: the evidence (P8), the hypotheses' scores (P9) and the estimated probabilities
(RC6_CAUSE_ANALYSIS.md 5) — the worked example 5.6, the bounds of evidence level 1, the candidates of synthetic rolls,
the words (8.2: no "원인은", one roll cannot tell equipment from roll), the data that would split the candidates (7.6)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.causeanalysis.prob import pct, probability, verdict  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.diagnose import diagnose  # noqa: E402
from app.rolltrend.hypotheses import H  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = settings()


def test_the_worked_example_of_5_6():
    """One roll: R13 +1 · R6 0 · E14 +1 · E5 −2 → 35 % · 18 % · 35 % · 4 %, the other causes 7 %; the verdict says one
    roll cannot split the sides."""
    c = [{"id": "R13", "side": "roll", "score": 1}, {"id": "R6", "side": "roll", "score": 0}, {"id": "E14", "side": "equip", "score": 1},
         {"id": "E5", "side": "equip", "score": -2}]
    r = probability(c, 1)
    assert [round(100 * r["p"][k]) for k in ("R13", "R6", "E14", "E5")] == [35, 18, 35, 4]
    assert round(100 * r["other"]) == 7
    assert verdict(r, 1) == "가를 수 없음 (롤 1개)"


def test_level_one_caps_a_lone_candidate_at_60_percent():
    r = probability([{"id": "E2", "side": "equip", "score": 2}], 1)
    assert r["p"]["E2"] == pytest.approx(0.60) and r["undecided"] > 0.2
    assert pct(0.03) == "5 % 미만" and pct(0.95) == "90 % 이상" and pct(0.42) == "40 %"


@pytest.mark.parametrize("cid", ["A1", "A17", "B3", "B6", "C8", "A10"])
def test_synthetic_rolls_get_candidates_of_their_case(cid):
    f = sy.roll(cid, seed=2)
    d = diagnose("X", "P", [{**analyse(f, S), "roll": "S"}], [f], S)
    assert d["level"] == 1 and d["verdict"].startswith("가를 수 없음")
    assert d["candidates"], d["found"]
    for c in d["candidates"]:  # each candidate shares a found case with the dictionary
        assert set(c["cases"]) <= H[c["id"]][1] and c["strength"] != "강함"  # (D21: level 1 says 보통 at most)
    assert any("롤 1개" in x for x in d["trust"]["limits"])
    assert 1 <= len(d["requests"]) <= 5 and d["requests"][0]["what"]
    txt = json.dumps(d, ensure_ascii=False)
    assert "원인은" not in txt and "불량이다" not in txt and "카메라 이상" not in txt  # (8.2)


def test_a_roll_without_a_trend_has_no_candidate():
    f = sy.roll("A16", size=0.0, seed=11)
    d = diagnose("X", "P", [{**analyse(f, S), "roll": "S"}], [f], S)
    assert d["candidates"] == [] and d["verdict"].startswith("후보 없음")


def test_position_words_not_camera_numbers():
    """8.2: "뒤쪽 변이 MD 로" — and a corner is "FP4 모서리(카메라 또는 시트)", never a camera fault."""
    f = sy.roll("A17", seed=2)
    d = diagnose("X", "P", [{**analyse(f, S), "roll": "S"}], [f], S)
    assert "뒤쪽 변만 MD 로" in d["head"]["inside"]
    f = sy.roll("A10", seed=2)
    d = diagnose("X", "P", [{**analyse(f, S), "roll": "S"}], [f], S)
    assert "모서리(카메라 또는 시트)" in d["head"]["inside"]


def test_a_short_roll_says_what_it_did_not_judge():
    """검토 R3-3: 10 bars — the roll-direction cases that need more (a step 12, a recovery 16, a change of case 12) are not
    judged and the diagnosis says so with the smallest change this roll can show; on 20 bars the step is found."""
    f = sy.roll("B5", nb=10, seed=2)
    a = analyse(f, S)
    assert "B5" in a["not_judged"] and "B5" not in {x["id"] for x in a["findings"]} and a["detect_um"] >= S["min_effect_um"]
    d = diagnose("X", "P", [{**a, "roll": "S"}], [f], S)
    assert any("판정하지 않은 것" in x and "계단" in x and "필요한 bar" in x for x in d["trust"]["limits"])
    assert any("가장 작은 변화" in x for x in d["trust"]["limits"])
    assert "B5" in {x["id"] for x in analyse(sy.roll("B5", nb=20, seed=2), S)["findings"]}


@pytest.mark.parametrize("cid,with_,without", [("B12", "B12", {"B4", "B1", "B2"}), ("B5", "B5", {"B1", "B2"}), ("B6", "B6", {"C3", "C6"})])
def test_what_one_case_explains_is_not_another(cid, with_, without):
    """검토 R3-1: B12 · B5 · B6 do not bring the cases they explain (a wrong case raises a wrong candidate)."""
    for seed in range(4):
        ids = {x["id"] for x in analyse(sy.roll(cid, seed=seed), S)["findings"]}
        assert with_ in ids and not (ids & without), (seed, ids)
