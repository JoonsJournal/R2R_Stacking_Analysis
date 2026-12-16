"""영향 보기 ④ 차이 폭포 (걸음 0 영향보기 ② ④ §2-1 · §4): the bars that went through much used Twist 3 %p more → 형상·추세 ≈ +3 ·
Twist ≈ +3 · the total = −Σ groups (1e-9) · the check off 0 · no effect → all ≈ 0 and the interval holds 0 · the same seed twice →
the same answer · under 5 rolls: no interval."""
from __future__ import annotations

import numpy as np

from app.impact.fall import fall
from barshape import cause


def _roll(i: int, twist: float, rng, n: int = 30) -> dict:
    e = rng.uniform(0, 10, n)
    much = e > np.quantile(e, 2 / 3)
    groups, factors, margin, y = [], [], [], []
    for j in range(n):
        f = {k: abs(rng.normal(0.3, 0.1)) for k in cause.SHAPE_FACTORS}
        f["f_twist"] += twist if much[j] else 0.0
        g = {gk: sum(v for k, v in f.items() if cause.FACTOR_GROUP[k] == gk) for gk in cause.GROUPS}
        m = 100.0 - sum(g.values())
        factors.append(f), groups.append(g), margin.append(m), y.append(m)
    return {"roll": f"R{i}", "e": e.tolist(), "y": y, "groups": groups, "factors": factors, "margin": margin}


def test_the_waterfall_adds_up_to_the_margin_difference():
    rng = np.random.default_rng(1)
    rolls = [_roll(i, 3.0, rng) for i in range(6)]
    a = fall(rolls, "k1")
    g = {x["key"]: x for x in a["groups"]}
    assert a["n_rolls"] == 6 and abs(g["group_trend"]["d"] - 3.0) < 0.3
    tw = {f["key"]: f["d"] for f in g["group_trend"]["factors"]}
    assert abs(tw["f_twist"] - 3.0) < 0.3
    assert abs(a["total"] + sum(x["d"] for x in a["groups"])) < 1e-3  # (rounded to 4 — the sum by definition)
    assert a["check"]["off"] == 0 and a["check"]["n_bars"] > 0
    assert a["lo"] < a["total"] < a["hi"] and a["hi"] < 0  # (the much side lost margin)
    assert fall(rolls, "k1") == a  # (the same seed twice)


def test_no_effect_holds_zero_and_few_rolls_no_interval():
    rng = np.random.default_rng(2)
    a = fall([_roll(i, 0.0, rng) for i in range(6)], "k2")
    assert all(abs(x["d"]) < 0.15 for x in a["groups"]) and a["lo"] <= 0 <= a["hi"]
    b = fall([_roll(i, 3.0, rng) for i in range(4)], "k3")
    assert b["n_rolls"] == 4 and b["total"] is not None and b["lo"] is None and all(x["lo"] is None for x in b["groups"])


def test_a_bar_that_used_more_than_its_margin_is_scaled():
    """검토 S8-15a §3: two bars of Σ groups 150 → scaled to 100 (groups · factors × 100 ÷ 150) · counted · the sum = the total."""
    rng = np.random.default_rng(3)
    rolls = [_roll(i, 0.0, rng) for i in range(6)]
    r = rolls[0]
    much = sorted(range(len(r["e"])), key=lambda j: r["e"][j])[-2:]
    for j in much:
        f = {k: 0.0 for k in cause.SHAPE_FACTORS}
        f["f_twist"] = 150.0
        r["factors"][j] = f
        r["groups"][j] = {"group_trend": 150.0, "group_jitter": 0.0, "group_datum": 0.0}
        r["margin"][j] = 0.0
    a = fall(rolls, "k4")
    assert a["capped"] == 2 and a["check"]["off"] == 0
    assert abs(a["total"] + sum(x["d"] for x in a["groups"])) < 1e-3


def test_two_big_bars_pull_the_mean_not_the_trimmed_total():
    """검토 S8-15b §2: one side of each roll gets two bars that used 40 %p more — the plain mean is pulled · the 20 %-trimmed total stays
    near the median difference (± 0.5) · the sum = the total · the trimmed bars counted."""
    rng = np.random.default_rng(5)
    rolls = [_roll(i, 0.0, rng) for i in range(6)]
    for r in rolls:
        much = sorted(range(len(r["e"])), key=lambda j: r["e"][j])[-2:]
        for j in much:
            r["factors"][j]["f_envelope"] += 40.0
            r["groups"][j]["group_jitter"] += 40.0
            r["margin"][j] -= 40.0
    a = fall(rolls, "k5")
    assert a["total_raw"] < -5 and abs(a["total"]) < 0.5 and a["trimmed"] > 0
    assert abs(a["total"] + sum(x["d"] for x in a["groups"])) < 1e-3
