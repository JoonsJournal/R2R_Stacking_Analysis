"""PLAN B5 · B9 (rc4 0-1, D2 2.14): decisive layers — leaving out a layer marked as an edge of the intersection
widens it on that side; the MARGIN layers are where its running minimum dropped; the influence picks a planted
outlier; the API answers a bar's layers and an index card's conclusion."""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import Settings, store
from barshape import dataset, decisive, indices, io
from test_dataset import _ingest, _series

ROOT = Path(__file__).resolve().parents[2]


def test_overlap_edges_bound_the_intersection():
    rng = np.random.default_rng(4)
    n = 120
    z = np.arange(1, n + 1)
    d = rng.normal(0, 1.0, (n, 4, 2))
    d[57, :, 0] += 6.0  # layer 58 shifted to +MD: it bounds the −MD side
    a, b = 1000.0, 800.0
    marks = decisive.overlap_layers(z, d, a, b)
    assert {m["side"] for m in marks} == {"MD+", "MD−", "CD+", "CD−"}
    assert next(m for m in marks if m["side"] == "MD−")["layer"] == 58
    full = indices.overlap_indices(d, a, b)
    for m in marks:  # every marked layer, left out: the intersection is wider on that axis
        keep = np.ones(n, bool)
        keep[m["layer"] - 1] = False
        part = indices.overlap_indices(d[keep], a, b)
        ax = "overlap_loss_md_um" if m["side"].startswith("MD") else "overlap_loss_cd_um"
        assert part[ax] < full[ax], m


def test_overlap_polygon_edges_and_area():
    """B7: the intersection polygon — every vertex inside every layer's quad (1e-6), the edge owners include the
    planted layer on the −MD side, the area kept < 1; no overlap → None; the API answers it for a bar."""
    from shapely.geometry import Point, Polygon
    rng = np.random.default_rng(4)
    n = 120
    z = np.arange(1, n + 1)
    d = rng.normal(0, 1.0, (n, 4, 2))
    d[57, :, 0] += 6.0
    a, b = 1000.0, 800.0
    r = decisive.overlap_polygon(z, d, a, b)
    assert r is not None and 0 < r["area_kept"] < 1 and len(r["polygon"]) >= 4
    xs, ys = decisive._quads(d, a, b)
    for v in r["polygon"]:
        for k in range(n):
            assert Polygon(np.stack([xs[k], ys[k]], axis=1)).buffer(1e-6).contains(Point(v))
    left = [e for e in r["edges"] if min(r["polygon"][e["from"]][0], r["polygon"][e["to"]][0]) < -a + 10]
    assert 58 in {e["layer"] for e in left}
    assert sum(e["length_um"] for e in r["edges"]) == pytest.approx(Polygon(r["polygon"]).length, rel=1e-6)
    far = d.copy()
    far[10, :, 0] += 3 * a
    assert decisive.overlap_polygon(z, far, a, b) is None


def test_api_overlap(client):
    c, ds = client
    b = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"][0]
    r = c.get(f"/bars/u/{b['uid']}/overlap?dataset={ds}").json()
    assert r["edges"] and all(1 <= e["layer"] for e in r["edges"]) and len(r["design"]) == 4


def test_margin_drops_and_influence():
    z = np.arange(1, 11)
    m = np.array([100, 99, 99, 95, 96, 94, 94, 94, 90, 92], float)
    out = decisive.margin_layers(z, m)
    by = {r["layer"]: r for r in out}
    assert {4, 9} <= set(by) and len(out) == 3 and by[9]["final"] and by[4]["drop_pp"] == pytest.approx(4.0)  # 3 largest drops
    rng = np.random.default_rng(2)
    zz = np.arange(1, 101)
    tx, ty = rng.normal(0, 0.1, 100) + 0.01 * zz, rng.normal(0, 0.1, 100)
    tx[70] += 4.0
    inf = decisive.influence_layers(zz, tx, ty)
    assert inf[0]["kind"] == "tilt" and inf[0]["layer"] == 71


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    meta = io.load_meta(ROOT / "data" / "meta")
    root = tmp_path_factory.mktemp("ds")
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw"), meta_dir=ROOT / "data" / "meta", datasets_dir=root,
                              incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    d = _ingest(_series("EQA", "P1", 4), meta, data=dataset.empty("D", "stacker_fpvalue_v1"))
    dataset.save(d, root)
    store.data = None
    with TestClient(app) as c:
        yield c, d.info["id"]
    store.data = None


def test_api_decisive_and_story(client):
    c, ds = client
    b = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"][0]
    r = c.get(f"/bars/u/{b['uid']}/decisive?dataset={ds}").json()["layers"]
    assert r and {x["kind"] for x in r} >= {"overlap", "tilt", "bow"} and r == sorted(r, key=lambda x: (x["layer"], x["kind"]))
    s = c.get(f"/bars/u/{b['uid']}/story?index=overlap&dataset={ds}").json()
    assert "교집합의 변을 만든 층" in s["sentence"] and s["decisive"] and all(x["kind"] == "overlap" for x in s["decisive"])
    t = c.get(f"/bars/u/{b['uid']}/story?index=tilt&dataset={ds}").json()
    assert t["sentence"] and {x["kind"] for x in t["decisive"]} <= {"tilt"}
    assert c.get(f"/bars/u/{b['uid']}/story?index=nope&dataset={ds}").status_code == 422
    assert c.get(f"/bars/u/nope/decisive?dataset={ds}").status_code == 404


def test_api_result_bundle(client):
    """PLAN K1: one answer with every part; the parts are the same as the separate APIs."""
    c, ds = client
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    b = bars[1]
    r = c.get(f"/bars/u/{b['uid']}/results?dataset={ds}").json()
    assert {"layers", "datum", "events", "segments", "grade", "cause", "decisive", "indices", "flags", "context_keys"} <= set(r)
    seg = c.get(f"/bars/u/{b['uid']}/segments?dataset={ds}").json()
    assert r["segments"] == seg["segments"] and r["events"] == seg["events"]
    assert r["decisive"] == c.get(f"/bars/u/{b['uid']}/decisive?dataset={ds}").json()["layers"]
    assert len(r["layers"]["layer_idx"]) == len(r["layers"]["tx"]) > 0
    k = r["context_keys"]
    assert k["roll_id"] == b["roll_id"] and 1 <= k["position"] <= k["n_in_roll"] and r["indices"]["shape_label"]
    assert "cam_segments" in c.get(f"/bars/u/{b['uid']}/results?cams=true&dataset={ds}").json()


def test_api_fp_series_and_xlsx(client):
    """PLAN W (bar 3.10 · 3.9): per camera rel = actual − the Datum of its parity, raw = the stored values (flag 0
    where unchanged), the xlsx holds every camera × layer with the camera as text."""
    from app import xlsx
    c, ds = client
    b = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"][0]
    u = b["uid"]
    rel = c.get(f"/bars/u/{u}/fp-series?value=rel&dataset={ds}").json()
    both = c.get(f"/bars/u/{u}/fp-series?value=both&dataset={ds}").json()
    raw = c.get(f"/bars/u/{u}/fp-series?value=raw&dataset={ds}").json()
    n = len(rel["layers"])
    assert n > 0 and len(rel["cams"]) >= 4 and rel["layers"] == raw["layers"]
    for j, cam in enumerate(both["cams"]):
        for i in range(n):
            datum = cam["datum"]["odd" if both["parity"][i] else "even"]
            for a, k in ((0, "x"), (1, "y")):
                if cam[f"a{k}"][i] is not None and cam[f"d{k}"][i] is not None:
                    assert cam[f"a{k}"][i] - datum[a] == pytest.approx(cam[f"d{k}"][i], abs=2e-3)
        assert len(raw["cams"][j]["flag"]) == n and set(raw["cams"][j]["flag"]) <= {0, 1, 2}
    assert c.get(f"/bars/u/{u}/fp-series?value=nope&dataset={ds}").status_code == 422
    r = c.get(f"/bars/u/{u}/fp-series.xlsx?dataset={ds}")
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/vnd.openxmlformats")
    rows = xlsx.read_back(r.content)
    assert rows[0][:5] == ["층", "시각", "홀짝", "등급", "카메라"] and len(rows) == 1 + n * len(raw["cams"])
    assert rows[1][4] == raw["cams"][0]["cam"]


def test_api_fp_run(client):
    """PLAN roll 2 (R1 ~ R13): the rolls' bars joined in time order, one column per layer; the moving average never
    crosses a bar; the raw values equal ④'s fp-series; a stitch range keeps only those layers; a window is asked
    again at full detail and a long run is thinned to min / max."""
    c, ds = client
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    roll = bars[0]["roll_id"]
    prod = bars[0]["product"]
    q = f"product={prod}&rolls={roll}&dataset={ds}"
    r = c.get(f"/equipments/EQA/fp-run?{q}&value=raw").json()
    b = r["bars"]
    assert b and b[0]["i0"] == 0 and all(x["i1"] == y["i0"] for x, y in zip(b, b[1:])) and b[-1]["i1"] == r["x"]
    assert r["step"] == 1 and len(r["layer_of"]["bar"]) == r["x"] and len(r["series"]) >= 8
    s0 = r["series"][0]
    one = c.get(f"/bars/u/{b[0]['uid']}/fp-series?value=raw&dataset={ds}").json()
    cam = next(x for x in one["cams"] if x["cam"] == s0["cam"])
    got = s0["v"][b[0]["i0"]:b[0]["i1"]]
    want = cam["ax" if s0["axis"] == "x" else "ay"]
    assert len(got) == len(want) and all(g is None or w is None or abs(g - w) < 2e-3 for g, w in zip(got, want))
    # the stitch range: layers 1 … 20 only, the same number of bars
    st = c.get(f"/equipments/EQA/fp-run?{q}&layers=1-20").json()
    assert set(st["layer_of"]["layer"]) <= set(range(1, 21)) and len(st["bars"]) == len(b)
    end = c.get(f"/equipments/EQA/fp-run?{q}&layers=e50").json()  # 끝 50층: every bar's last 50 layers
    assert all(b["i1"] - b["i0"] == min(50, b["n_layers"]) for b in end["bars"])
    pct = c.get(f"/equipments/EQA/fp-run?{q}&layers=40-60%25").json()
    assert pct["x"] < r["x"]
    # thinned: min ≤ max per column; a window at full detail
    th = c.get(f"/equipments/EQA/fp-run?{q}&max_points=200").json()
    if th["step"] > 1:
        s = th["series"][0]
        assert all(lo is None or hi is None or lo <= hi for lo, hi in zip(s["lo"], s["hi"]))
    w = c.get(f"/equipments/EQA/fp-run?{q}&x0=10&x1=60").json()
    assert w["window"] == [10, 60] and w["step"] == 1 and len(w["series"][0]["v"]) == 50
    # R14: a grade per column, the layer components on the same columns (the core's tx · ty · scale · rot of ④),
    # each bar's times; the grade limits only when asked (file bars: none)
    assert len(w["layer_of"]["grade"]) == 50 and [x["key"] for x in w["components"]] == ["tx", "ty", "scale", "rot"]
    assert all(len(x["v"]) == 50 for x in w["components"]) and all(x["t0"] and x["t1"] for x in r["bars"])
    lay0 = c.get(f"/bars/u/{b[0]['uid']}?dataset={ds}").json()
    tx = next(x for x in r["components"] if x["key"] == "tx")["v"][b[0]["i0"]:b[0]["i1"]]
    want_tx = lay0["layers"]["tx"] if "tx" in lay0.get("layers", {}) else None
    if want_tx is not None:
        assert all(g is None or v is None or abs(g - v) < 2e-3 for g, v in zip(tx, want_tx))
    assert "limits" not in r["bars"][0] and all(x["limits"] is None for x in c.get(f"/equipments/EQA/fp-run?{q}&limits=1").json()["bars"])
    assert c.get(f"/equipments/EQA/fp-run?{q}&value=nope").status_code == 422
    assert c.get(f"/equipments/EQA/fp-run?{q}&layers=abc").status_code == 422
    from app import xlsx
    x = c.get(f"/equipments/EQA/fp-run.xlsx?{q}")
    assert x.status_code == 200
    rows = xlsx.read_back(x.content)
    assert rows[0][:6] == ["롤", "bar", "층", "홀짝", "NG", "카메라"] and len(rows) == 1 + r["x"] * len({s["cam"] for s in r["series"]})
