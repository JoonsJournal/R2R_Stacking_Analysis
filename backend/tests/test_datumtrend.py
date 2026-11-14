"""PLAN roll 3.4: a Datum moved (known size and first bar) or scaled is found back in its component and as a change
point; a constant Datum has no change point; the ranks correlate."""

from __future__ import annotations

import numpy as np
import pytest

from barshape import datumtrend as dt

P = np.array([[-500.0, 400.0], [500.0, 400.0], [500.0, -400.0], [-500.0, -400.0]])  # TL TR BR BL


def _roll(n=30, seed=1):
    rng = np.random.default_rng(seed)
    off = rng.normal(0, 800, (4, 2))  # the cameras' own offsets (cancel)
    return off[None] + rng.normal(0, 0.15, (n, 4, 2))


def test_a_translation_from_bar_12_is_found():
    D = _roll()
    D[12:, :, 1] += 2.0  # +CD for every camera
    c = dt.components(dt.relative(D, np.zeros(len(D))), P)
    cp = dt.change_points(c["translation_cd"])
    assert cp["starts"] == [12]
    assert cp["means"][1] - cp["means"][0] == pytest.approx(2.0, abs=0.2)
    assert dt.change_points(c["translation_md"])["starts"] == []


def test_a_scale_change_is_found_in_scale_not_translation():
    D = _roll(seed=2)
    D[8:] += (P / np.abs(P).max(axis=0)) * 0.8  # outwards
    c = dt.components(dt.relative(D, np.zeros(len(D))), P)
    assert dt.change_points(c["scale_x"])["starts"] == [8]
    assert dt.change_points(c["translation_md"])["starts"] == []


def test_constant_datum_no_change_point_and_epochs_apart():
    D = _roll(seed=3)
    assert all(dt.change_points(v)["starts"] == [] for v in dt.components(dt.relative(D, np.zeros(len(D))), P).values())
    ep = np.array([0] * 15 + [1] * 15)
    D[15:] += 5.0  # a new epoch (maintenance): its own median
    r = dt.relative(D, ep)
    assert abs(np.nanmedian(r[15:])) < 0.2


def test_outlying_bars_do_not_make_change_points():
    """Fix 17: a flat Datum with three bars far below (≈ −14 µm, as a bar with a big tilt) — the plain split finds
    steps around them; the bars are flagged and, left out, no change point remains; a real step stays found and
    its edge bars are not flagged."""
    from app.datumtrend import outliers
    rng = np.random.default_rng(3)
    y = rng.normal(0, 0.2, 30)
    y[[5, 14, 22]] = -14.0
    assert dt.change_points(y)["starts"]  # the spikes alone make steps
    o = outliers(y)
    assert set(np.flatnonzero(o)) == {5, 14, 22}
    assert dt.change_points(np.where(o, np.nan, y))["starts"] == []
    step = np.r_[rng.normal(0, 0.2, 15), rng.normal(4.0, 0.2, 15)]
    assert not outliers(step).any() and dt.change_points(step)["starts"] == [15]


def test_spearman():
    a = np.arange(10.0)
    assert dt.spearman(a, a ** 2)[0] == pytest.approx(1.0)
    assert dt.spearman(a, -a)[0] == pytest.approx(-1.0)
    assert dt.spearman(a[:3], a[:3])[0] is None


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    yield from fx.__wrapped__(tmp_path_factory)


def test_api_datum_trend_and_the_run_chart_agree(client):
    """PLAN roll 3.4: the trend's Datum = the run chart's dashed Datum of the same bar and camera (actual values);
    the components, quality rows, relation and conclusion are there; the camera map between two bars."""
    c, ds = client
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll, prod = bars[0]["roll_id"], bars[0]["product"]
    q = f"product={prod}&rolls={roll}&dataset={ds}"
    r = c.get(f"/equipments/EQA/datum-trend?{q}").json()
    run = c.get(f"/equipments/EQA/fp-run?{q}&value=actual").json()
    assert [b["uid"] for b in r["bars"]] == [b["uid"] for b in run["bars"]]
    for s in run["series"]:
        j = r["cams"].index(s["cam"])
        a = "xy".index(s["axis"])
        for dd in s["datum"]:
            assert r["datum"]["odd"][dd["bar"]][j][a] == pytest.approx(dd["odd"], abs=1e-3)
            assert r["datum"]["even"][dd["bar"]][j][a] == pytest.approx(dd["even"], abs=1e-3)
    assert set(r["components"]) >= {"translation_md", "translation_cd", "scale_x", "rotation", "parity_x"}
    assert all(len(v) == len(r["bars"]) for v in r["components"].values())
    assert set(r["quality"]) == {"sigma_um", "slope_um_per_layer", "bias_x_um", "bias_y_um"}
    assert {"move", "stability", "effect", "text"} <= set(r["conclusion"])
    assert all("events" in cp for cp in r["change_points"].values())
    assert {"restart", "pause_before_min", "cam_off"} <= set(r["bars"][0])
    m = c.get(f"/equipments/EQA/datum-map?{q}&a=0&b={len(r['bars']) - 1}").json()
    assert len(m["cams"]) == len(r["cams"]) and m["pattern"]
    assert c.get(f"/equipments/EQA/datum-map?{q}&a=0&b=99").status_code == 422
    assert c.get(f"/equipments/EQA/datum-trend?product={prod}&rolls=&dataset={ds}").status_code == 422
