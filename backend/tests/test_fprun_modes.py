"""RC6 4-2 (design 9.1): the FP run chart's [카메라별 | 모드별] and [전체 | 반복 | 흐름] — the mode rows are the roll-trend
analyzer's modes of the four corner cameras, made on the full columns before thinning; 반복 is R(k) (the median over the
bars at each layer number — the same in every bar), 흐름 = the value − R(k); 흐름 needs start values (not Datum-relative)."""

from __future__ import annotations

import numpy as np
import pytest


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    yield from fx.__wrapped__(tmp_path_factory)


def _q(c, ds):
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    return f"product={bars[0]['product']}&rolls={bars[0]['roll_id']}&dataset={ds}&value=actual&max_points=1000000"


def _a(x):
    return np.array([np.nan if v is None else v for v in x], float)


def test_mode_rows_are_the_corner_cameras_combined(client):
    c, ds = client
    q = _q(c, ds)
    cams = c.get(f"/equipments/EQA/fp-run?{q}").json()
    modes = c.get(f"/equipments/EQA/fp-run?{q}&rows=modes").json()
    assert [s["cam"] for s in modes["series"]] == ["Tx", "Ty", "Sx", "Sy", "rot", "shear", "Kx", "Ky"] and {s["axis"] for s in modes["series"]} == {"m"}
    by = {(s["cam"], s["axis"]): _a(s["v"]) for s in cams["series"]}
    corners = [k for k in ("FP1", "FP2", "FP3", "FP4") if (k, "x") in by][:4]
    tx = np.mean([by[(k, "x")] for k in corners], axis=0)  # Tx = the mean DX of the four corners
    np.testing.assert_allclose(_a(modes["series"][0]["v"]), tx, atol=2e-4)  # (the answer is rounded to 0.1 nm)
    assert modes["layer_of"] == cams["layer_of"]


def test_repeat_is_the_same_in_every_bar_and_flow_is_the_rest(client):
    c, ds = client
    q = _q(c, ds)
    al = c.get(f"/equipments/EQA/fp-run?{q}").json()
    rep = c.get(f"/equipments/EQA/fp-run?{q}&part=repeat").json()
    flo = c.get(f"/equipments/EQA/fp-run?{q}&part=flow").json()
    layer = np.asarray(al["layer_of"]["layer"])
    for s_al, s_rep, s_flo in zip(al["series"], rep["series"], flo["series"], strict=True):
        r, v, f = _a(s_rep["v"]), _a(s_al["v"]), _a(s_flo["v"])
        for k in np.unique(layer)[:20]:  # the same layer number: one value in every bar
            vals = r[layer == k]
            vals = vals[np.isfinite(vals)]
            assert len(vals) == 0 or np.ptp(vals) < 2e-4
        ok = np.isfinite(r) & np.isfinite(v)
        np.testing.assert_allclose(f[ok], v[ok] - r[ok], atol=2e-4)  # (the answer is rounded to 0.1 nm)


def test_flow_needs_start_values(client):
    c, ds = client
    q = _q(c, ds).replace("value=actual", "value=rel")
    assert c.get(f"/equipments/EQA/fp-run?{q}&part=flow").status_code == 422
    assert c.get(f"/equipments/EQA/fp-run?{q}&rows=x").status_code == 422


def test_fp_layers_every_layer_three_kinds(client):
    """RC6 5-1 · D31: every layer of the rolls at once — the three value kinds agree with fp-run's, parity flags, each
    bar's Datum, the cameras' design places; a second ask with the mark → 304."""
    c, ds = client
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    q = f"product={bars[0]['product']}&rolls={bars[0]['roll_id']}&dataset={ds}"
    r = c.get(f"/equipments/EQA/fp-layers?{q}")
    assert r.status_code == 200
    d = r.json()
    assert d["cams"] and all(len(cm["xy"]) == 2 for cm in d["cams"])
    b = d["bars"][0]
    n = len(b["layer"])
    assert len(b["odd"]) == n and len(b["raw"]) == n and len(b["actual"]) == n and len(b["rel"]) == n and len(b["off"]) == len(d["cams"])
    run = c.get(f"/equipments/EQA/fp-run?{q}&value=actual&max_points=1000000").json()
    s0 = run["series"][0]
    cam = next(i for i, cm in enumerate(d["cams"]) if cm["name"] == s0["cam"])
    np.testing.assert_allclose(_a([row[cam][0] for row in b["actual"]]), _a(s0["v"][:n]), atol=2e-3)
    assert c.get(f"/equipments/EQA/fp-layers?{q}", headers={"If-None-Match": r.headers["etag"]}).status_code == 304
