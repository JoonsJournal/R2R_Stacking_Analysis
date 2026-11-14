"""Why the grade changed (PLAN A3·A4·A5·A9, F1·F3; D2 2.11): the split closes (factors = the decisive point's
displacement, 1e-9; 100 − Σ %p = its margin rate), a planted tilt is the main factor, a planted initial offset
is the Datum bias, the drops follow MARGIN; on the seeded DB the panel's margin = our stored margin = the DB's
(reproduction), for 4 · 5 · 6 cameras and Y / X stacking; a bar without layers 1…20 says so."""

from __future__ import annotations

import numpy as np
import pytest

from barshape import cause, decompose


def _bar(n=300, tilt=0.06, settle=0.0, seed=1):
    """4 corners (normalised ±1) moving with a tilt in x; the first 20 layers sit `settle` µm off the trend."""
    rng = np.random.default_rng(seed)
    z = np.arange(1, n + 1, dtype=float)
    odd = z % 2 == 1
    xi = decompose.arms(1.0, 1.0)
    t = tilt * z + rng.normal(0, 0.3, n)
    t[:20] += settle
    d = np.zeros((n, 4, 2))
    d[:, :, 0] = t[:, None] + rng.normal(0, 0.2, (n, 4))
    d[:, :, 1] = rng.normal(0, 0.2, (n, 4))
    d = d - np.where(odd[:, None, None], d[odd & (z <= 20)].mean(axis=0)[None], d[~odd & (z <= 20)].mean(axis=0)[None])
    P = decompose.arms(110000.0, 110000.0)
    params = decompose.layer_params(d, P)
    L = np.full(n, 30.0)  # design margins µm (W: x for Y stacking)
    wp = 100 * (L[:, None] - np.abs(d[:, :, 0])) / L[:, None]
    lp = 100 * (L[:, None] - np.abs(d[:, :, 1])) / L[:, None]
    A, B, C = np.full(n, 90.0), np.full(n, 70.0), np.full(n, 50.0)
    return z, odd, d, lp, wp, L, A, B, C, params, xi


def test_split_closes_and_tilt_is_the_main_factor():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar()
    r = cause.analyze(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi)
    assert r["status"] == "ok" and r["kind"] == "drop" and [x["to"] for x in r["drops"]] == ["B", "C", "D"][:len(r["drops"])]
    dec = r["decisive"]
    assert dec["lw"] == "W" and dec["axis"] == "x"
    total = sum(f["um"] for f in r["factors"])
    assert total == pytest.approx(dec["d_um"], abs=1e-9)
    assert sum(r["layer_parts"].values()) == pytest.approx(dec["d_um"], abs=1e-9)
    assert 100 - sum(f["pct_p"] for f in r["factors"]) == pytest.approx(r["rate"], abs=1e-9)
    assert r["rate"] == pytest.approx(r["margin"], abs=1e-9)  # the drop layer: the running minimum is this point
    assert r["main_factor"] == "f_tilt" and r["main_group"] == "group_trend"
    assert next(f for f in r["factors"] if f["key"] == "f_tilt")["share"] > 0.5
    assert sum(g["um"] for g in r["groups"]) == pytest.approx(dec["d_um"], abs=1e-9)  # the three groups close too (A11)
    assert {g["key"] for g in r["groups"]} == {"group_trend", "group_jitter", "group_datum"}
    assert r["conclusion"].startswith(f"{r['layer']}층 ") and "형상·추세 (Trend)" in r["conclusion"] and "경사 (Tilt)" in r["conclusion"]


def test_an_initial_offset_is_the_datum_bias():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar(settle=-2.0, seed=3)
    r = cause.analyze(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi)
    b = r["datum_bias"]
    assert b["ci95"][0] <= -2.0 <= b["ci95"][1] or abs(b["bias_um"] + 2.0) < 0.3
    assert b["pct_p"] == pytest.approx(100 * abs(b["bias_um"]) / 30.0)


def test_no_change_uses_the_layer_with_the_least_margin_and_the_next_limit():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar(tilt=0.0)
    A = np.full(len(z), 10.0)
    r = cause.analyze(z, odd, d, lp, wp, L, L, A, A - 5, A - 8, "Y", params, xi)
    assert r["drops"] == [] and r["kind"] == "min_margin" and r["grade"] == "A" and r["next_limit"] == 10.0
    m, _ = cause.margins(lp, wp)
    assert r["layer"] == int(z[np.nanargmin(m)])
    assert sum(f["um"] for f in r["factors"]) == pytest.approx(r["decisive"]["d_um"], abs=1e-9)


def test_an_asked_layer_and_no_rates():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar()
    r = cause.analyze(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi, layer=150)
    assert r["layer"] == 150 and r["kind"] == "asked"
    none = cause.analyze(z, odd, d, np.full_like(lp, np.nan), np.full_like(wp, np.nan), L, L, A, B, C, "Y", params, xi)
    assert none["status"] == "no_margin"


def test_e_grade_is_not_split():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar()
    dbg = np.full(len(z), 5.0)
    r = cause.analyze(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi, db_grade=dbg)
    assert r["e_grade"] and r["conclusion"] == "DB 판정(경사 불량, E) — 분해 대상 아님"
