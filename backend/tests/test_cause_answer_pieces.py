"""7단계 차례 4 걸음 1b (검토 S7-45 §1 · PRECHECK_7 F-14): the pieces of the verdict the screen used to count are in the
cause answer — the 근거 풀이's staircase (from the configured priors, not a copy on the screen) and the tabs' ✔."""
from __future__ import annotations

import math

from app.causeanalysis.analyze import stair_of, tab_marks, verdict_of
from app.causeanalysis.prob import PRIOR


def _cands():
    return [{"id": "R13", "side": "roll", "score": 2, "bundles": {"롤 경계": 1, "여러 롤": 1}},
            {"id": "E14", "side": "equip", "score": -1, "bundles": {"다시 시작": -1}},
            {"id": "E8", "side": "equip", "score": 0, "bundles": {}}]


def test_the_staircase_starts_at_the_sides_prior_and_ends_at_the_weight_the_probability_used():
    cs = _cands()
    s = stair_of(cs[0], cs, PRIOR)
    assert s["prior"] == 0.40 and s["n"] == 1 and math.isclose(s["w0"], 0.40)
    assert [x[:2] for x in s["steps"]] == [["롤 경계", 1], ["여러 롤", 1]]
    assert math.isclose(s["steps"][-1][2], 0.40 * 2 ** 2)  # = the weight probability() gives (score 2)
    e = stair_of(cs[1], cs, PRIOR)
    assert e["n"] == 2 and math.isclose(e["w0"], 0.20) and math.isclose(e["steps"][-1][2], 0.10)
    assert stair_of(cs[2], cs, PRIOR)["steps"] == []


def test_the_configured_priors_reach_the_staircase_and_every_candidate_has_one():
    cfg = {"prior": {"roll": 0.5, "equip": 0.3, "camera": 0.12, "other": 0.08},
           "level": {"rolls_judge": 5, "cap_trend": 0.7}, "verdict": {"side": 0.6, "side_low": 0.4, "camera": 0.4, "other": 0.5}}
    cs = _cands()
    verdict_of(cs, 2, cfg, 5)
    st = {c["id"]: c["stair"] for c in cs}
    assert math.isclose(st["R13"]["w0"], 0.5) and math.isclose(st["E14"]["w0"], 0.15)
    # the last weights are in the same order as the probabilities
    w = {k: (v["steps"][-1][2] if v["steps"] else v["w0"]) for k, v in st.items()}
    assert sorted(w, key=w.get) == sorted((c["id"] for c in cs), key=lambda k: next(c["p"] for c in cs if c["id"] == k))


def test_the_tabs_marks():
    d = {"level": 1, "rolls": [{}], "families": [{"key": "settle"}]}
    assert tab_marks(d) == {"eq_roll": False, "position": True, "sway": False, "camera": False, "timeline": False, "restart": True, "jig": False}
    d = {"level": 2, "rolls": [{}, {}, {}], "families": [{"key": "cam_step"}, {"key": "radius"}, {"key": "jig"}]}
    assert tab_marks(d) == {"eq_roll": True, "position": True, "sway": False, "camera": True, "timeline": True, "restart": False, "jig": True}


def test_the_shares_as_numbers_add_to_one_and_the_words_stay():
    """차례 5 걸음 2 (Sankey B): p_other · p_undecided · range_p are the numbers probability() made — Σ sides.p + p_other +
    p_undecided = 1 · a side's candidates add to the side · the words (other · undecided · pct · range) as before."""
    from app.causeanalysis.prob import pct
    cfg = {"prior": dict(PRIOR), "level": {"rolls_judge": 5, "cap_trend": 0.7}, "verdict": {"side": 0.6, "side_low": 0.4, "camera": 0.4, "other": 0.5}}
    for level, score in ((1, 2), (2, 4), (3, 4)):
        cs = [{"id": "R13", "side": "roll", "score": score, "bundles": {"a": score}}, {"id": "E14", "side": "equip", "score": 0, "bundles": {}},
              {"id": "M1", "side": "camera", "score": -1, "bundles": {"b": -1}}]
        v = verdict_of(cs, level, cfg, 5)
        assert math.isclose(sum(s["p"] for s in v["sides"].values()) + v["p_other"] + v["p_undecided"], 1.0, abs_tol=1e-9)
        for side, s in v["sides"].items():
            assert math.isclose(sum(c["p"] for c in cs if c["side"] == side), s["p"], abs_tol=1e-9)
        assert v["other"] == pct(v["p_other"]) and v["undecided"] == (pct(v["p_undecided"]) if v["p_undecided"] >= 0.05 else None)
        for c in cs:
            assert c["range"] == [pct(x) for x in c["range_p"]] and c["range_p"][0] <= c["p"] <= c["range_p"][1]
    assert v["p_undecided"] > 0  # (level 3 · score 4: over the cap — the share not told apart is a number even under 5 %)
