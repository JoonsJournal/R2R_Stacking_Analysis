"""PLAN 5.8 / test table (설비 비교): on a synthetic company-scale set with model, roll and bar variation, the planted
equipments are found (≥ 90 %) with the right sign, and without a planted effect the "problem" class is rare (≤ 5 %);
the variance shares add to 1 and find the model part; the funnel's expectation follows the model mix; the factor
profile names the planted factor."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from barshape import compare as cp


def _seed(n_eq=40, planted=None, seed=0, factor=None):
    rng = np.random.default_rng(seed)
    planted = planted or {}
    rows = []
    models = {"M1": 95.0, "M2": 92.0, "M3": 97.0}
    for e in range(n_eq):
        eq = f"EQ{e:02d}"
        mix = rng.permutation(list(models))[: rng.integers(1, 4)]
        for r in range(8):
            v = rng.normal(0, 0.6)  # roll
            m = mix[r % len(mix)]
            for _b in range(10):
                y = models[m] + planted.get(eq, 0.0) + v + rng.normal(0, 1.0)
                row = {"equip": eq, "model": m, "roll": f"{eq}-R{r}", "y": y, "bad": y < models[m] - 1.5 - 0.0}
                if factor:
                    row["f_tilt"] = rng.normal(2, 0.5) + (1.5 if eq in factor else 0.0)
                    row["f_bow"] = rng.normal(1, 0.5)
                rows.append(row)
    return pd.DataFrame(rows)


def test_planted_equipments_are_found():
    planted = {"EQ03": -2.5, "EQ11": -2.0, "EQ25": 2.0}
    found = 0
    for s in range(5):
        e = cp.effects(_seed(planted=planted, seed=s))
        found += sum((e.at[k, "cls"] == ("문제" if v < 0 else "우수")) for k, v in planted.items())
        assert (e["cls"] == "문제").sum() <= len([v for v in planted.values() if v < 0]) + 2
    assert found / (5 * len(planted)) >= 0.9


def test_no_effect_rarely_a_problem():
    wrong = total = 0
    for s in range(10):
        e = cp.effects(_seed(seed=100 + s))
        wrong += int((e["cls"] == "문제").sum())
        total += len(e)
    assert wrong / total <= 0.05


def test_too_few_bars_is_not_judged():
    d = _seed(n_eq=10, seed=7)
    d = d[~((d["equip"] == "EQ00") & (d["roll"] > "EQ00-R2"))]  # 3 rolls left
    e = cp.effects(d)
    assert e.at["EQ00", "cls"] == "표본 적음"  # 3 rolls · 30 bars: shown, not judged (A-3)
    assert cp.effects(d, show_rolls=4).at["EQ00", "cls"] == "자료 부족"


def test_two_sample_levels():
    """A-3: 3 rolls · 30 bars = 표본 적음 (raw ± 1.96 SE, not judged, outside the FDR set); 1 roll = 자료 부족 (no
    value); the FDR set is the judged equipments only."""
    d = _seed(n_eq=12, seed=3, planted={"EQ01": -2.5})
    few = d[~((d["equip"] == "EQ00") & (d["roll"] > "EQ00-R2"))]  # 3 rolls, 30 bars
    few = few[~((few["equip"] == "EQ02") & (few["roll"] > "EQ02-R0"))]  # 1 roll, 10 bars
    e = cp.effects(few)
    a = e.loc["EQ00"]
    assert a["cls"] == "표본 적음" and np.isnan(a["q"]) and np.isnan(a["p"])
    assert a["effect"] == pytest.approx(a["raw"]) and a["ci_hi"] - a["ci_lo"] == pytest.approx(2 * 1.96 * a["se"])
    b = e.loc["EQ02"]
    assert b["cls"] == "자료 부족" and np.isnan(b["effect"]) and np.isnan(b["ci_lo"])
    assert e.at["EQ01", "cls"] == "문제"
    judged = e[e["cls"].isin(["문제", "보통", "우수"])]
    assert judged["q"].to_numpy() == pytest.approx(cp._bh(judged["p"].to_numpy()))
    assert list(e["cls"].iloc[-2:]) == ["표본 적음", "자료 부족"]  # judged first, then the small ones
    strict = cp.effects(few, show_bars=40)
    assert strict.at["EQ00", "cls"] == "자료 부족"


def test_variance_shares_and_grid():
    d = _seed(seed=3)
    v = cp.variance_shares(d)
    assert sum(v.values()) == pytest.approx(1.0, abs=1e-9)
    assert v["model"] > v["equipment"]  # the model means differ by 2–5 %, no equipment effect planted
    g = cp.grid(d)
    assert set(g.columns) == {"model", "equip", "mean", "n"} and g["n"].sum() == len(d)


def test_funnel_expectation_follows_the_model_mix():
    d = _seed(seed=4)
    f = cp.funnel(d)
    t = f["equipments"].set_index("equip")
    rates = d.groupby("model")["bad"].mean()
    for eq, g in d.groupby("equip"):
        assert t.at[eq, "expected"] == pytest.approx(g["model"].map(rates).sum())
    assert all(lo <= 1 <= hi for lo, hi in zip(f["limits"]["95"]["lo"], f["limits"]["95"]["hi"]))


def test_factor_profile_names_the_planted_factor():
    d = _seed(seed=5, factor={"EQ07"})
    p = cp.factor_profile(d, ["f_tilt", "f_bow"], "EQ07")
    assert p[0]["factor"] == "f_tilt" and p[0]["ci_lo"] > 0
    assert abs(next(x for x in p if x["factor"] == "f_bow")["diff_pp"]) < 0.3


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # a file dataset: no final MARGIN
    yield from fx.__wrapped__(tmp_path_factory)


def test_api_on_a_file_dataset_says_why(client):
    c, ds = client
    r = c.get(f"/compare?dataset={ds}").json()
    assert r["available"] is False and "DB" in r["note"]
    assert c.get(f"/compare/equip/EQA?dataset={ds}").json()["available"] is False
    assert c.get(f"/compare?cut=X&dataset={ds}").status_code == 422


# ---- G3 · G5 · G6 · G8 (rc4 묶음 12) ----

def test_trend_calls_a_planted_worsening_and_a_flat_one_stable():
    rng = np.random.default_rng(11)
    days = pd.date_range("2026-11-01", periods=14).date
    worse = pd.DataFrame({"day": np.repeat(days, 10), "y": np.repeat(95 - 0.3 * np.arange(14), 10) + rng.normal(0, 0.5, 140)})
    flat = pd.DataFrame({"day": np.repeat(days, 10), "y": 95 + rng.normal(0, 0.5, 140)})
    t = cp.trend(worse)
    assert t["call"] == "악화" and t["tau"] < 0 and len(t["ewma"]) == 14
    assert cp.trend(flat)["call"] == "안정"
    assert cp.trend(worse.iloc[:25])["call"] == "자료 부족"


def test_variance_tests_find_the_model_and_the_position():
    rng = np.random.default_rng(12)
    rows = []
    for r in range(10):
        for i in range(12):
            m = "M1" if r % 2 else "M2"
            pos = i / 11
            rows.append({"model": m, "roll": f"R{r}", "pos": pos, "y": (95 if m == "M1" else 92) - 2.0 * pos + rng.normal(0, 0.5)})
    v = {x["part"]: x for x in cp.variance_tests(pd.DataFrame(rows))}
    assert v["모델"]["p"] < 1e-6 and v["롤 위치"]["p"] < 1e-3
    assert sum(x["share"] for x in v.values()) == pytest.approx(1.0, abs=0.05)


def test_roll_position_curve_and_the_pause():
    rng = np.random.default_rng(13)
    n = 400
    pos = rng.uniform(0, 1, n)
    after = rng.uniform(0, 1, n) < 0.1
    d = pd.DataFrame({"model": "M1", "pos": pos, "after_pause": after, "y": 95 - 1.5 * pos - 1.0 * after + rng.normal(0, 0.4, n)})
    r = cp.roll_position(d)
    assert r["curve"][0]["mean"] > r["curve"][-1]["mean"] + 1.0
    assert r["pause"]["diff"] == pytest.approx(-1.0, abs=0.3) and r["pause"]["p"] < 1e-3


def test_direction_concentrated_or_not():
    rng = np.random.default_rng(14)
    tight = cp.direction(rng.normal(90, 15, 60))
    loose = cp.direction(rng.uniform(0, 360, 60))
    assert tight["R"] > 0.8 and tight["p"] < 1e-6 and abs(tight["mean_deg"] - 90) < 10 and sum(tight["counts"]) == 60
    assert loose["p"] > 0.01
    assert cp.direction([10, 20]) is None


def test_early_power_is_honest(monkeypatch):
    """F7: the first 20 layers' indicators predict a MARGIN that depends on them (LOO R² high, AUC high) and not one
    that does not (LOO R² ≤ ~0); fewer than 20 bars → 자료 부족."""
    import types

    from app import compare as appcmp
    rng = np.random.default_rng(5)
    n = 60
    uids = [f"u{i}" for i in range(n)]
    X = rng.normal(0, 1, (n, 8))
    bf = pd.DataFrame(X, columns=appcmp.EARLY_COLS)
    bf["uid"] = uids
    monkeypatch.setattr(appcmp, "store", types.SimpleNamespace(bf=bf))
    y = 95 - 1.5 * X[:, 0] + 0.8 * X[:, 3] + rng.normal(0, 0.5, n)
    r = appcmp.early_power(uids, y, y < 94)
    assert r["available"] and r["r2_loo"] > 0.7 and r["auc"] > 0.9
    z = appcmp.early_power(uids, rng.normal(95, 1, n), rng.random(n) < 0.3)
    assert z["r2_loo"] < 0.1 and 0.2 < z["auc"] < 0.8
    assert appcmp.early_power(uids[:10], y[:10], y[:10] < 94)["available"] is False
