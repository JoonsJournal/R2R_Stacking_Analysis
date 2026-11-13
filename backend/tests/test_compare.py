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
    assert e.at["EQ00", "cls"] == "자료 부족"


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
