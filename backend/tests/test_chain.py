"""③ 품질 사슬 (PLAN H9): the rule-based conclusion."""

from app import chain


def test_conclusion_rules():
    assert chain.conclusion(None, None, {"B": None, "C": None}) == "모든 bar 최종 등급 A — 등급 하락 없음"
    assert chain.conclusion("f_tilt", 0.8, {"B": 8, "C": 12}) == "경사 (Tilt) · 경사 이(가) bar 순서로 커짐 (ρ +0.80) · bar 8부터 B 이하, bar 12부터 C 이하"
    assert chain.conclusion("f_bow", -0.5, {"B": 3, "C": None}) == "휨 (Bow) · 휨 이(가) bar 순서로 작아짐 (ρ -0.50) · bar 3부터 B 이하"
    assert chain.conclusion("f_bow", 0.1, {"B": 3, "C": None}) == "휨 (Bow) · bar 3부터 B 이하"
    # fix 20: the main group → its factor; the same first bar for B and C said once; a weak group share
    assert chain.conclusion("f_tilt", None, {"B": 2, "C": 2}, group="group_trend") == "형상·추세 (Trend) → 경사 (Tilt) · bar 2부터 C 이하"
    assert "가능성" in chain.conclusion("f_tilt", None, {"B": 2, "C": 5}, group="group_trend", share=0.4)
    assert chain.conclusion(None, None, {"B": None, "C": None}, graded=False).startswith("등급 없음")
