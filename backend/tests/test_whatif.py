"""④ 완성 (PLAN A8 · A7 · F2 · F4 · F5; D2 2.12): the per-layer factor split closes on every layer, point and axis;
what-if with nothing dropped = the original margin, with everything = 100 %, without the tilt a tilted bar keeps A;
the arrows of a layer add up to the point's displacement; an initial offset is undone by another reference (the
grade improves); the Datum quality and the point cloud of the first 20 layers; under 0.5 s on a 700-layer bar."""

from __future__ import annotations

import time

import numpy as np
import pytest

from barshape import cause, whatif
from test_cause import _bar


def test_components_close_on_every_layer_point_and_axis():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar()
    comp = whatif.components(z, odd, d, params, xi)
    assert set(comp) == set(cause.SHAPE_FACTORS)
    assert np.allclose(sum(comp.values()), d, atol=1e-9)
    # the decisive layer's value = cause.analyze's factor
    r = cause.analyze(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi)
    j, ax, row = r["decisive"]["index"], "xy".index(r["decisive"]["axis"]), r["row"]
    for f in r["factors"]:
        assert comp[f["key"]][row, j, ax] == pytest.approx(f["um"], abs=1e-9), f["key"]


def test_whatif_none_all_and_without_the_tilt():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar()
    none = whatif.whatif(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi, [])
    _, m0 = cause.margins(lp, wp)
    assert np.allclose(np.array(none["margin"], float), m0, atol=1e-6)  # rounded to 1e-6 in the answer
    assert none["final_grade"] == none["final_grade_orig"] and none["drops"] == none["drops_orig"]
    allx = whatif.whatif(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi, cause.GROUPS)
    assert np.allclose(np.array(allx["margin"], float), 100.0, atol=1e-9) and allx["final_grade"] == "A" and allx["drops"] == []
    no_tilt = whatif.whatif(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi, ["f_tilt"])
    assert none["final_grade"] in ("C", "D") and no_tilt["final_grade"] in ("A", "B")
    assert no_tilt["final_margin"] > none["final_margin"] + 20
    with pytest.raises(ValueError):
        whatif.expand(["nope"])


def test_arrows_add_up_to_the_displacement():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar()
    comp = whatif.components(z, odd, d, params, xi)
    a = whatif.arrows(comp, 250, 2)
    assert a["x"] == pytest.approx(d[250, 2, 0], abs=1e-9) and a["y"] == pytest.approx(d[250, 2, 1], abs=1e-9)
    for g in a["groups"]:
        assert g["x"] == pytest.approx(sum(f["x"] for f in g["factors"]), abs=1e-12)
    p = whatif.path(comp, 2)
    assert sum(p[g][250][0] for g in cause.GROUPS) == pytest.approx(d[250, 2, 0], abs=1e-3)  # rounded to 1e-4


def test_another_reference_undoes_an_initial_offset():
    """The first 20 layers 8 µm off the later (flat) position: the standard Datum makes every later layer use 8 µm;
    the mean of 21–40 or the trend intercept gives the margin back."""
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar(tilt=0.0, settle=8.0, seed=5)
    r = whatif.rebase(z, odd, d, lp, wp, L, L, A, B, C, "Y")
    assert r["company"]["final_grade"] in ("B", "C", "D")
    assert r["mid"]["final_grade"] == "A" and r["trend"]["final_grade"] == "A"
    assert r["mid"]["final_margin"] > r["company"]["final_margin"] + 10
    short = whatif.rebase(z[:35], odd[:35], d[:35], lp[:35], wp[:35], L[:35], L[:35], A[:35], B[:35], C[:35], "Y")
    assert short["mid"]["status"] == "no_layers" and short["mid"]["note"] == "계산 불가 (40층 미만)"


def test_datum_quality_and_cloud():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar(tilt=0.0, settle=0.0, seed=7)
    actual = d + 5.0
    q = whatif.datum_quality(z, odd, actual[:, 0], d[:, 0], params, 0, 30.0)
    assert q["status"] == "ok" and q["n"] == 20
    assert 0.1 < q["sd_odd_um"] < 1.0 and q["datum_se_um"] == pytest.approx(max(q["sd_odd_um"], q["sd_even_um"]) / np.sqrt(10))
    assert q["datum_se_pp"] == pytest.approx(100 * q["datum_se_um"] / 30.0)
    c = whatif.cloud(z, odd, actual[:, 0], d[:, 0])
    assert len(c["points"]) == 20 and sum(p["odd"] for p in c["points"]) == 10
    assert c["datum"]["odd"] is not None and c["stable"] is not None


def test_whatif_is_fast():
    z, odd, d, lp, wp, L, A, B, C, params, xi = _bar(n=700)
    t = time.perf_counter()
    whatif.whatif(z, odd, d, lp, wp, L, L, A, B, C, "Y", params, xi, ["group_trend"])
    assert time.perf_counter() - t < 0.5
