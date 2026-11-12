"""③ 품질 사슬 (PLAN H9): the rule-based conclusion."""

from app import chain


def test_conclusion_rules():
    assert chain.conclusion(None, None, {"B": None, "C": None}) == "모든 bar 최종 등급 A — 등급 하락 없음"
    assert chain.conclusion("f_tilt", 0.8, {"B": 8, "C": 12}) == "경사 (Tilt) 이(가) 커지며 bar 8부터 B 이하, bar 12부터 C 이하"
    assert chain.conclusion("f_bow", -0.5, {"B": 3, "C": None}) == "휨 (Bow) 이(가) 작아지며 bar 3부터 B 이하"
    assert chain.conclusion("f_bow", 0.1, {"B": 3, "C": None}) == "휨 (Bow) bar 3부터 B 이하"
    assert chain.conclusion(None, None, {"B": None, "C": None}, graded=False).startswith("등급 없음")
