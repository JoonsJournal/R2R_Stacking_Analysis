"""RC6 3-3b — the factors as physical quantities and the discrimination tests (docs/RC6_DESIGN_ROLL_TREND.md 7.4 · 7.5) on
synthetic rolls: T1 the CD ÷ MD strain (iso, MD only, a pull), T2 the still edge, T9 height vs time, T4 · T7 · T8 · T10
"판정 불가" with what is missing, and the design's own example of 7.4."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402
from app.rolltrend.tests import physics  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}  # (RC8 Q41: the scenes are at the rc6 scale — growth 5 µm, σ 1.5 µm, no design margin — with that scale's µm floor; the margin rule (U-12 ~ U-19) is test_rolltrend_margin.py)


def _t(cid, **kw):
    r = analyse(sy.roll(cid, seed=2, **kw), S)
    return r, {t["id"]: t for t in r["tests"]}


@pytest.mark.parametrize("cid,result", [("A5", "고르게 팽창"), ("A3", "MD 에만 작용")])
def test_t1_the_strain_ratio(cid, result):
    _, t = _t(cid)
    assert t["T1"]["result"] == result


def test_t1_a_pull_is_negative():
    _, t = _t("A6")
    assert t["T1"]["value"] < 0


def test_t2_the_still_edge():
    """A17: the back edge moves → the front edge stays (the alignment holds the front)."""
    _, t = _t("A17")
    assert t["T2"]["result"] == "앞쪽 변"


@pytest.mark.parametrize("cid,result", [("A1", "높이를 따라감"), ("B2", "시간을 따라감")])
def test_t9_height_or_time(cid, result):
    _, t = _t(cid)
    assert t["T9"]["result"] == result


def test_what_cannot_be_decided_says_what_is_missing():
    _, t = _t("A3")
    assert t["T4"]["result"] is None and "정지" in t["T4"]["unknown"]
    assert t["T7"]["result"] is None and "필름" in t["T7"]["need"]
    assert t["T10"]["result"] is None and "기록" in t["T10"]["need"]
    assert t["T5"]["result"] is None and "롤" in t["T5"]["unknown"]


def test_physics_the_designs_example():
    """7.4: the back edge 12 µm with marks 100 mm apart → 120 ppm; with a film of 4.5 GPa · 37 µm about 20 N/m."""
    st = {"md_ppm": 6.0 / 50_000 * 1e6, "cd_ppm": 0.0, "md_um": 6.0, "cd_um": 0.0, "se_um": 0.1, "a_um": 50_000, "b_um": 50_000, "source": "롤 방향"}
    assert st["md_ppm"] == pytest.approx(120)
    s = {**S, "physics": {**S["physics"], "film_modulus_gpa": 4.5, "film_thickness_um": 37, "cte_ppm_per_c": 17}}
    v = physics(st, s)["values"]
    assert v["tension_n_per_m"] == pytest.approx(20, abs=0.5) and v["temperature_c"] == pytest.approx(7.06, abs=0.1)
    assert "흡습 팽창 계수" in physics(st, s)["need"]
