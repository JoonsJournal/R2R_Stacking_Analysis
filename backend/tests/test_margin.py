"""Company margin rates / MARGIN / GRADE (barshape.margin) against values computed the company way —
by the seed's own implementation (scripts/seed_mssql.py company_margins) and synthetic arrays."""

from __future__ import annotations

from datetime import datetime

import numpy as np
import pytest

from barshape import margin
from dbtest import needs_db, seeded


def _bar(stacking: str, rng):
    n, ch = 60, 6
    layer_no = np.arange(1, n + 1, dtype=float)
    odd = layer_no % 2 == 1
    fp = rng.normal(0, 3, (n, ch, 2)) + np.where(odd[:, None, None], 0.0, np.array([0.0, -40.0]))  # a stagger
    fp[:, :, 0] += np.linspace(0, 15, n)[:, None]  # drift in x
    enable = np.ones((n, ch), bool)
    enable[:, 5] = False
    L, W = np.full(n, 120.0), np.full(n, 100.0)
    lp, wp = margin.point_rates(fp, odd, layer_no, enable, L, W, stacking)
    return fp, odd, layer_no, enable, L, W, lp, wp


def test_rates_use_the_datum_of_each_parity_and_swap_axes_for_x_stacking():
    rng = np.random.default_rng(5)
    fp, odd, layer_no, enable, L, W, lp, wp = _bar("Y", rng)
    assert np.isnan(lp[:, 5]).all() and np.isfinite(lp[:, :5]).all()  # off camera: no rate
    dat = margin.datum(fp, odd, layer_no, enable)
    d = fp - np.where(odd[:, None, None], dat[0][None], dat[1][None])
    assert lp[7, 2] == pytest.approx(100 * (120 - abs(d[7, 2, 1])) / 120)  # Y: L from |dy|
    assert wp[7, 2] == pytest.approx(100 * (100 - abs(d[7, 2, 0])) / 100)
    lx, wx = margin.point_rates(fp, odd, layer_no, enable, L, W, "X")
    assert lx[7, 2] == pytest.approx(100 * (120 - abs(d[7, 2, 0])) / 120)  # X: L from |dx|
    m = margin.layer_margin(lp, wp)
    assert (np.diff(m) <= 1e-12).all()  # running minimum
    g = margin.grade(np.array([99, 96, 92, 80.0]), *(np.full(4, v) for v in (97, 94, 90)))
    assert g.tolist() == [1, 2, 3, 4]


@pytest.mark.parametrize("truth", ["Y", "X"])
def test_no_stacking_information_picks_the_direction_that_matches_the_db(truth):
    rng = np.random.default_rng(7)
    fp, odd, layer_no, enable, L, W, lp, wp = _bar(truth, rng)
    out = margin.compare(fp, odd, layer_no, enable, L, W, "none", np.round(lp, 3), np.round(wp, 3))
    assert out["auto"] and out["variant"] == truth and np.median(out["errors"]) < 1e-3


@needs_db
def test_seed_margins_and_grades_are_reproduced():
    """The seed holds L/W_Margin1~6, MARGIN, GRADE computed by its own company implementation."""
    from barshape.dbsource import conn, fetch, normalize, query
    site, _ = seeded()
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59))
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    names, rows = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    raws, _ = normalize.normalize(names, rows, "test", f)
    # rc5: per segment by the analysis core (after the restart split; partly-OFF layers are not rows any more)
    from barshape import dataset, io
    from app import paths
    data = dataset.ingest(dataset.empty("t", "mssql_barsdata_v1"), raws, io.load_meta(paths.meta_dir()), n_workers=1)
    m = dataset.margin_summary(data)
    assert m["n_points"] > 50_000 and m["median_pp"] <= 0.0005 and m["p95_pp"] <= 0.0005  # decimal(7,3) rounding
    assert m["margin_median_pp"] == 0 and m["grade_match"] >= 0.99 and m["n_grade"] >= 0.97 * len(rows)


def test_a_bar_without_layers_1_to_20_has_no_rate_of_ours():
    """D2 2.2: the standard Datum is layers 1…20 — a segment that starts later (cut at the period start) gets no
    calculated rate, MARGIN or GRADE, and is left out of the comparison (rc5 regression: it was compared)."""
    rng = np.random.default_rng(0)
    n = 60
    for first in (2, 15, 40):
        z = np.arange(first, first + n)
        fp = rng.normal(0, 3, (n, 4, 2))
        odd = z % 2 == 1
        en = np.ones((n, 4), bool)
        L = W = np.full(n, 100.0)
        mc = margin.compare(fp, odd, z, en, L, W, "Y", np.full((n, 4), 90.0), np.full((n, 4), 90.0))
        assert np.isnan(mc["lp"]).all() and np.isnan(mc["margin"]).all() and mc["errors"].size == 0, first
    z = np.arange(1, n + 1)
    mc = margin.compare(rng.normal(0, 3, (n, 4, 2)), z % 2 == 1, z, np.ones((n, 4), bool), np.full(n, 100.0), np.full(n, 100.0),
                        "Y", np.full((n, 4), 90.0), np.full((n, 4), 90.0))
    assert np.isfinite(mc["lp"]).all() and mc["errors"].size == n * 8
