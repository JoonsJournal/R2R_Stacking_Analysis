"""PLAN X1 · X3 · X4 (bar 2.5): the components close each camera's change (1e-9); the pattern rule on synthetic
changes (one camera / every camera the same / outwards / turning); the chain API answers five steps for an event, a
trend segment, an index card (file bar: margin and grade say so) and refuses what it cannot explain."""

from __future__ import annotations

import numpy as np
import pytest

from barshape import chain, segments_trend

XI = np.array([[-1.0, 1.0], [1.0, 1.0], [1.0, -1.0], [-1.0, -1.0]])  # TL TR BR BL
NAMES = ["FP1", "FP3", "FP4", "FP2"]


def _params(d: np.ndarray, xi: np.ndarray) -> dict:
    """A least-squares layer fit (t, Δ, R, S) like the engine's, per layer."""
    n = d.shape[0]
    out = {k: np.zeros(n) for k in ("tx", "ty", "dx", "dy", "rot", "shear")}
    for i in range(n):
        rows, y = [], []
        for j in range(len(xi)):
            x, e = xi[j]
            rows.append([1, 0, x / 2, 0, -e / 2, e / 2])
            y.append(d[i, j, 0])
            rows.append([0, 1, 0, e / 2, x / 2, x / 2])
            y.append(d[i, j, 1])
        c, *_ = np.linalg.lstsq(np.array(rows), np.array(y), rcond=None)
        for k, v in zip(("tx", "ty", "dx", "dy", "rot", "shear"), c):
            out[k][i] = v
    return out


def _case(after_vec: np.ndarray, seed: int = 0):
    rng = np.random.default_rng(seed)
    n = 60
    d = rng.normal(0, 0.02, (n, 4, 2))
    d[30:] += after_vec[None]
    p = _params(d, XI)
    parts = chain.split(d, p, XI)
    before, after = np.arange(n) < 30, np.arange(n) >= 30
    return d, p, parts, chain.change(d, parts, p, before, after, NAMES)


def test_components_close_the_camera_change():
    d, p, parts, ch = _case(np.array([[1.0, 0.2], [0.3, -0.5], [2.0, 1.0], [-0.4, 0.1]]))
    total = sum(parts[k] for k in chain.COMPONENTS)
    assert np.allclose(total, d, atol=1e-12)
    for c in ch["cams"]:
        sx = sum(v[0] for v in c["components"].values())
        sy = sum(v[1] for v in c["components"].values())
        assert sx == pytest.approx(c["dx_um"], abs=1e-9) and sy == pytest.approx(c["dy_um"], abs=1e-9)


@pytest.mark.parametrize("vec,want", [
    (np.array([[0, 0], [0, 0], [3.0, 0], [0, 0]]), "single_cam"),
    (np.array([[1.5, 0.5]] * 4), "translation"),
    (XI * 1.0, "scale"),
    (np.column_stack([-XI[:, 1], XI[:, 0]]) * 1.0, "rotation"),
])
def test_pattern_of_a_change(vec, want):
    *_, ch = _case(vec)
    pat = segments_trend.pattern(ch["vec"], XI, NAMES)
    assert pat["pattern"] == want
    if want == "single_cam":
        assert pat["pattern_cam"] == "FP4"


def test_layer_view_reads_the_parameters():
    *_, ch = _case(np.array([[1.5, 0.5]] * 4))
    v = ch["layer"]
    assert v["translation_md"] == pytest.approx(1.5, abs=0.05) and v["translation_cd"] == pytest.approx(0.5, abs=0.05)
    assert abs(v["rotation"]) < 0.05 and v["local"] < 0.1


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the same small file dataset (4 bars of EQA)
    yield from fx.__wrapped__(tmp_path_factory)


def test_chain_api(client):
    c, ds = client
    b = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"][0]
    u = b["uid"]
    r = c.get(f"/bars/u/{u}/results?dataset={ds}").json()
    idx = c.get(f"/bars/u/{u}/chain?of=index&index=tilt&dataset={ds}").json()
    assert [s["key"] for s in idx["steps"]] == ["fp", "layer", "shape", "margin", "grade"] and idx["conclusion"].startswith("bar 전체")
    fp = idx["steps"][0]
    assert len(fp["cams"]) >= 4 and fp["pattern"] and fp["main_cam"]
    for cam in fp["cams"]:
        if cam["dx_um"] is not None:
            assert sum(v[0] for v in cam["components"].values()) == pytest.approx(cam["dx_um"], abs=1e-9)
    assert idx["steps"][3]["available"] is False and "파일 bar" in idx["steps"][3]["note"]
    segs = r["segments"]
    if segs:
        s = segs[0]
        sg = c.get(f"/bars/u/{u}/chain?of=segment&metric={s['metric']}&k0={s['k_start']}&k1={s['k_end']}&dataset={ds}").json()
        assert sg["focus"] == [s["k_start"], s["k_end"]] and sg["steps"][2]["segment"]["metric"] == s["metric"]
    mid = int(np.median(r["layers"]["layer_idx"]))
    ev = c.get(f"/bars/u/{u}/chain?of=event&layer={mid}&dataset={ds}").json()
    assert ev["window"]["before"][1] < mid <= ev["window"]["after"][0]
    assert c.get(f"/bars/u/{u}/chain?of=grade&dataset={ds}").status_code == 422  # a file bar has no grade change
    other = c.get(f"/bars/u/{u}/chain?of=segment&metric=tilt_md&k0=30&k1=50&dataset={ds}").json()  # not a stored one
    assert other["focus"] == [30, 50] and other["steps"][2]["segment"] is None
    assert c.get(f"/bars/u/{u}/chain?of=segment&metric=tilt_md&k0=50&k1=30&dataset={ds}").status_code == 422
    assert c.get(f"/bars/u/{u}/chain?of=nope&dataset={ds}").status_code == 422
    assert c.get(f"/bars/u/nope/chain?of=index&index=tilt&dataset={ds}").status_code == 404
