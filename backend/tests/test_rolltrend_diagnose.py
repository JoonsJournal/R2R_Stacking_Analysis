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

S = {**settings(), "min_effect_um": 1.0}  # (RC8 Q41: the scenes are at the rc6 scale — growth 5 µm, σ 1.5 µm, no design margin — with that scale's µm floor; the margin rule (U-12 ~ U-19) is test_rolltrend_margin.py)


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


def test_requests_name_hypotheses_and_hold_no_work_in_progress():
    """검토 R4-1 · R4-2: what the equipment · material people read — the request's why by names (numbers only in pairs),
    no "단계 n" in any place, a place not there yet marked (the screen says "(준비 중)", the letter leaves it out)."""
    import re
    f = sy.roll("C8", seed=2)
    d = diagnose("X", "P", [{**analyse(f, S), "roll": "S"}], [f], S)
    assert d["requests"]
    for r in d["requests"]:
        assert not re.search(r"\b[REM][0-9]+\b", r["why"]), r["why"]
        assert "단계" not in r["where"] and "ready" in r
    assert any(not r["ready"] for r in d["requests"]) or all(r["link"] in ("rolls", "settings", "data") for r in d["requests"])  # (7-5': the data tables are there)


def test_ruled_out_nearby_factors_with_their_reason():
    """검토 R4-5: on the settling roll (C8), the tension change (E5) is shown ruled out — the change stops early."""
    f = sy.roll("C8", seed=2)
    d = diagnose("X", "P", [{**analyse(f, S), "roll": "S"}], [f], S)
    e5 = next((x for x in d["factors"] if x["id"] == "E5"), None)
    assert e5 and e5["excluded"] and any("초반" in t for t in e5["against"])
    assert "E5" not in {c["id"] for c in d["candidates"]}


@pytest.mark.parametrize("cid,want", [("A6", "당겨서 늘어남"), ("A5", "고르게 팽창"), ("A3", "MD 에만 작용")])
def test_t1_says_its_case_or_cannot_tell(cid, want):
    """검토 R4-3: CD ÷ MD — the case put in, or "판정 불가" when CD would hide under its limit; never another case."""
    for size in (2, 5, 10):
        t1 = next(t for t in analyse(sy.roll(cid, size=size, seed=3), S)["tests"] if t["id"] == "T1")
        assert t1["result"] in (want, None), (size, t1)
    t1 = next(t for t in analyse(sy.roll(cid, size=10, seed=3), S)["tests"] if t["id"] == "T1")
    assert t1["result"] == want


def test_strain_and_tension_at_company_scale():
    """검토 R4-4: the synthetic lever arms are company-sized (50,000 µm), so ppm and the tension are checked: ppm = µm ÷ a,
    tension = strain × E × t (design 7.4)."""
    f = sy.roll("B12", size=6, seed=2)
    s2 = {**S, "physics": {**S.get("physics", {}), "film_thickness_um": 40, "film_modulus_gpa": 4}}
    a = analyse(f, s2)
    st = a["strain"]
    assert st["md_ppm"] == pytest.approx(st["md_um"] / 50000 * 1e6) and 30 <= abs(st["md_ppm"]) <= 200
    assert a["physics"]["values"]["tension_n_per_m"] == pytest.approx(abs(st["md_ppm"]) * 1e-6 * 4e9 * 40e-6)


def test_no_work_in_progress_words_in_user_strings():
    """검토 R4-2 · 수신함 #31: no "단계 n" in the strings of the server and the screens (comments aside)."""
    import re
    root = Path(__file__).resolve().parents[2]
    bad = []
    for p in list((root / "backend" / "app").rglob("*.py")) + [q for q in (root / "frontend" / "src").rglob("*.ts*") if ".test." not in q.name]:
        for i, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            code = line.split("#")[0] if p.suffix == ".py" else line.split("//")[0]
            if re.search(r"""['"`][^'"`]*단계 ?[0-9]""", code):
                bad.append(f"{p.name}:{i}")
    assert not bad, bad


def test_the_verdict_says_how_many_rolls():
    """RC8 5장: two rolls cannot split the sides either — the words say two ("롤 1개" was written for every level-1 case)."""
    c = [{"id": "R13", "side": "roll", "score": 1}, {"id": "E14", "side": "equip", "score": 1}]
    r = probability(c, 1)
    assert verdict(r, 1, 2) == "가를 수 없음 (롤 2개)" and verdict(r, 1) == "가를 수 없음 (롤 1개)"


def test_no_roll_to_stand_on_says_what_is_short():
    """Review S5-20 §2 ①: a roll shown but too few bars to judge — not "롤 0개" (read as no roll) but what is short."""
    from app.causeanalysis.prob import verdict
    r = {"side": {"equip": 0.5, "roll": 0.5}, "side_range": {}, "other": 0.0}
    why = "쓸 수 있는 bar 가 5개 — 20개 이상이어야 판정"
    assert verdict(r, 1, 0, why) == f"견줄 롤이 모자람 — {why}"
    assert verdict(r, 1, 0) == "견줄 롤이 모자람 — 판정할 수 있는 롤이 없음"
    assert verdict(r, 1, 2, why) == "가를 수 없음 (롤 2개)"  # (rolls to stand on: as before)
    assert "롤 0개" not in verdict(r, 1, 0, why)


def test_the_margin_line_and_its_numbers_say_the_same():
    """rc10 #31: the answer's margin_parts are the very numbers its margin_line says (the line is built from them)."""
    from app.rolltrend.diagnose import _margin_line, _margin_parts
    s = settings()
    ok = [{"levels": {"n": 30, "none": 0.3, "small": 0.5, "big": 0.2, "grade": 0.0, "no_margin": 0.0, "margin_um_p50": 12.0}},
          {"levels": {"n": 10, "none": 0.0, "small": 0.4, "big": 0.4, "grade": 0.2, "no_margin": 0.0}}]
    m, line = _margin_parts(ok, s), _margin_line(ok, s)
    assert (m["none"], m["small"], m["big"], m["grade"]) == (22, 48, 25, 5)
    assert f"없음(< {m['bounds'][0]:g} %p) 22 % · 작음" in line and "등급 한 칸" in line and line.endswith("설계 마진 약 12 µm")
    assert _margin_parts([], s) is None and _margin_line([], s) is None


def test_family_title_never_the_key():
    """rc10 S8-27d ④: a family without a title is said by the cause analysis' word, an unknown key by '—' — never the key."""
    from app.rolltrend.diagnose import family_title
    assert family_title({"key": "radius", "title": "t"}) == "t"
    assert family_title({"key": "radius"}) == "롤을 따라 변하는 간격 (내경 · 외경)"
    assert family_title({"key": "zz_new"}) == "—" and family_title({"key": "sway", "title": ""}) == "사행"
