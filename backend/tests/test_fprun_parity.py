"""RC6 4.2 · 4.8: a thinned fp-run column carries the odd and the even layers' min / max (and moving average) apart, so the
odd / even view's value fit never takes the other parity's values; the value-fit settings (4.7) are checked."""

from __future__ import annotations

import numpy as np
import pytest

from app import display_settings


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    yield from fx.__wrapped__(tmp_path_factory)


def _q(c, ds):
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    return f"product={bars[0]['product']}&rolls={bars[0]['roll_id']}&dataset={ds}&value=actual"


def test_thinned_columns_keep_odd_and_even_apart(client):
    c, ds = client
    q = _q(c, ds)
    full = c.get(f"/equipments/EQA/fp-run?{q}&max_points=1000000").json()
    thin = c.get(f"/equipments/EQA/fp-run?{q}&max_points=50").json()
    assert full["step"] == 1 and thin["step"] > 1
    step, odd = thin["step"], np.asarray(full["layer_of"]["odd"], bool)
    for s_full, s in zip(full["series"], thin["series"], strict=True):
        v = np.array([np.nan if x is None else x for x in s_full["v"]])
        for j in range(len(s["lo"])):
            sl = slice(j * step, (j + 1) * step)
            for name, k in (("odd", odd[sl]), ("even", ~odd[sl])):
                vv = v[sl][k]
                vv = vv[np.isfinite(vv)]
                lo, hi = s[f"lo_{name}"][j], s[f"hi_{name}"][j]
                if not len(vv):
                    assert lo is None and hi is None
                else:
                    assert lo == pytest.approx(vv.min(), abs=1e-3) and hi == pytest.approx(vv.max(), abs=1e-3)
            # all = the two together
            both = [x for x in (s["lo_odd"][j], s["lo_even"][j]) if x is not None]
            if both:
                assert s["lo"][j] == pytest.approx(min(both), abs=1e-3)


def test_unthinned_answer_has_no_parity_columns(client):
    c, ds = client
    full = c.get(f"/equipments/EQA/fp-run?{_q(c, ds)}&max_points=1000000").json()
    assert "lo_odd" not in full["series"][0] and "v" in full["series"][0]


@pytest.mark.parametrize("ov, ok", [
    ({"interaction": {"fit_fill": 0.8}}, True),
    ({"interaction": {"fit_fill": 0.9, "fit_min_span_um": 2, "fit_trim": True, "equal_scale": False, "axis_keys": "screen"}}, True),
    ({"interaction": {"fit_fill": 1.5}}, False),
    ({"interaction": {"fit_fill": True}}, False),
    ({"interaction": {"fit_min_span_um": 0}}, False),
    ({"interaction": {"axis_keys": "x"}}, False),
])
def test_value_fit_settings_are_checked(ov, ok):
    assert (display_settings.validate(ov) == []) is ok


def test_value_fit_defaults():
    it = display_settings.display()["interaction"]
    assert it["fit_fill"] == 0.8 and it["fit_min_span_um"] == 2 and it["equal_scale"] is False and it["axis_keys"] == "role"
