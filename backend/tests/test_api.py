import os
import time

import pytest
from fastapi.testclient import TestClient

from conftest import DatasetClient
from app.main import app
from app.store import Settings, store


@pytest.fixture(scope="module")
def client(synth, tmp_path_factory):
    store.settings = Settings(raw_dir=synth["raw"], meta_dir=synth["meta"],
                              datasets_dir=tmp_path_factory.mktemp("datasets"),
                              incoming_dir=tmp_path_factory.mktemp("incoming"))
    store.data = None
    with TestClient(app) as c:
        yield DatasetClient(c)


def test_equipments(client, epoch_bars, manifest):
    eqs = client.get("/equipments").json()
    assert [e["equip_id"] for e in eqs] == sorted(epoch_bars)
    for e in eqs:
        assert [ep["bar_after"] for ep in e["epochs"]] == epoch_bars[e["equip_id"]]
        assert all(ep["confirmed_by_detection"] for ep in e["epochs"])
        assert [r["roll_id"] for r in e["rolls"]] == [r["roll_id"] for r in manifest["rolls"]]


def test_bars(client, acceptance, manifest):
    eq, bar, kinds = acceptance
    r = client.get(f"/equipments/{eq}/bars").json()
    assert len(r["bars"]) == manifest["n_bars_per_equipment"]
    b = next(b for b in r["bars"] if b["bar_id"] == bar)
    assert set(b["shape_kinds"]) == kinds
    assert client.get("/equipments/EQ99/bars").status_code == 404


def test_bar_detail_and_reference(client, acceptance, manifest):
    eq, bar, _ = acceptance
    med = client.get(f"/bars/{eq}/{bar}").json()
    early = client.get(f"/bars/{eq}/{bar}?ref=early&n=20").json()
    assert len(med["layers"]["layer_idx"]) == manifest["n_layers"]
    assert med["reference"]["label"] == "기준 = 기존 (bar 중앙값)"
    # synthetic_v0 layout: FP1..FP4 = TL, TR, BR, BL (engine order l1..l4)
    assert [(c["channel"], c["corner"]) for c in med["nominal"]["corners"]] == [("FP1", "TL"), ("FP2", "TR"), ("FP3", "BR"), ("FP4", "BL")]
    assert early["reference"]["label"] == "기준 = 초반 20층 중앙값"
    # reference change shifts t by a constant only
    dx = [a - b for a, b in zip(early["layers"]["tx"], med["layers"]["tx"])]
    assert max(dx) - min(dx) < 1e-3
    tilt = next(c for c in manifest["acceptance_bars"][0]["components"] if c["kind"] == "tilt")
    assert med["features"]["tilt_um_per_layer"] == pytest.approx(tilt["rate_um_per_100"] / 100, rel=0.15)
    assert client.get(f"/bars/{eq}/9999").status_code == 404


def test_ribbon(client, epoch_bars, manifest):
    n = manifest["n_bars_per_equipment"]
    for eq, starts in epoch_bars.items():
        r = client.get(f"/equipments/{eq}/ribbon?metric=Tilt").json()
        assert r["unit"] == "µm/100층" and len(r["bars"]) == n and len(r["trend"]) == n
        assert [e["bar_after"] for e in r["epochs"]] == starts
        assert {s["roll_id"] for s in r["roll_summary"]} == {r_["roll_id"] for r_ in manifest["rolls"]}
    assert client.get(f"/equipments/{eq}/ribbon?metric=Nope").status_code == 422


def test_heatmap(client, manifest, clean_bar):
    h = client.get(f"/equipments/{clean_bar[0]}/heatmap?param=t&bin_layers=20").json()
    assert len(h["bar_ids"]) == manifest["n_bars_per_equipment"]
    assert len(h["layer_bins"]) == -(-manifest["n_layers"] // 20)


def test_cached_latency(client, clean_bar):
    eq, bar = clean_bar
    client.get(f"/bars/{eq}/{bar}")
    for path in [f"/bars/{eq}/{bar}", f"/equipments/{eq}/ribbon?metric=Bow", f"/equipments/{eq}/bars"]:
        t = time.perf_counter()
        assert client.get(path).status_code == 200
        # 0.1 s target locally; shared CI runners (Windows: 0.105 s seen) only guard against blow-ups
        assert time.perf_counter() - t < (0.3 if os.environ.get("CI") else 0.1), path


def test_scan_uses_cache(client, manifest):
    r = client.post("/datasets/scan").json()
    assert r["n_bars"] == len(manifest["bars"]) and r["elapsed_s"] < 2.0


def test_pooled(client, episode):
    eq, b_from, b_to = episode
    k = b_to - b_from + 1
    r = client.get(f"/equipments/{eq}/pooled?metric=scale_profile&k={k}").json()
    assert r["unit"] == "ppm" and r["windows"]
    w = next(w for w in r["windows"] if (w["bar_from"], w["bar_to"]) == (b_from, b_to))
    assert w["tier"] == "confirmed"
    assert client.get(f"/equipments/{eq}/pooled?metric=nope").status_code == 422
    t = time.perf_counter()
    client.get(f"/equipments/{eq}/pooled?metric=scale_profile&k={k}")
    assert time.perf_counter() - t < 0.1


# ---- calculation reference (D2 §2.1): median = 기존, mean 1…N, raw (vs layer 1), early first N ----

def test_reference_choices_keep_the_invariant_indices(client, acceptance):
    import numpy as np
    from barshape.indices import REFERENCE_INVARIANT
    eq, bar, _ = acceptance
    base = client.get(f"/bars/{eq}/{bar}").json()
    assert base["reference"]["kind"] == "median" and base["reference"]["label"] == "기준 = 기존 (bar 중앙값)"
    keys = [k for k in REFERENCE_INVARIANT if base["features"].get(k) is not None]
    assert len(keys) >= 12
    for ref, n in [("mean", None), ("mean", 50), ("raw", None), ("early", 20)]:
        q = f"?ref={ref}" + (f"&n={n}" if n else "")
        r = client.get(f"/bars/{eq}/{bar}{q}").json()
        assert r["reference"]["kind"] == ref
        for k in keys:
            # overlap / union: the per-corner constant deforms every layer's quadrilateral alike → ~1e-4 only
            tol = dict(rel=1e-3) if k in ("overlap_ratio", "union_to_nominal") else dict(rel=1e-6, abs=1e-6)
            assert r["features"][k] == pytest.approx(base["features"][k], **tol), (ref, k)
        assert r["shape_label"] == base["shape_label"] and r["shape_kinds"] == base["shape_kinds"], ref
    # raw: indices relative to layer 1, shown in camera coordinates (d = d_median + R0, a constant per corner)
    raw = client.get(f"/bars/{eq}/{bar}?ref=raw").json()
    assert abs(raw["layers"]["tx"][0]) < 1e-3 and abs(raw["layers"]["ty"][0]) < 1e-3
    for c in base["layers"]["d"]:
        delta = np.array(raw["layers"]["d"][c]) - np.array(base["layers"]["d"][c])
        assert delta.std() < 1e-3, c
    # mean 1…N: the first N layers average to zero; N beyond the bar = all layers
    m50 = client.get(f"/bars/{eq}/{bar}?ref=mean&n=50").json()
    assert m50["reference"]["n_layers"] == 50 and m50["reference"]["label"] == "기준 = 1~50층 평균"
    assert abs(np.mean(m50["layers"]["tx"][:50])) < 1e-3 and abs(np.mean(m50["layers"]["d"]["l1_x"][:50])) < 1e-3
    nl = len(base["layers"]["layer_idx"])
    big = client.get(f"/bars/{eq}/{bar}?ref=mean&n=99999").json()
    assert big["reference"]["n_layers"] == nl and big["reference"]["label"] == "기준 = 1~전체층 평균"
    assert client.get(f"/bars/{eq}/{bar}?ref=mean").json()["reference"]["n_layers"] == nl
    assert client.get(f"/bars/{eq}/{bar}?ref=nope").status_code == 422


def test_heatmap_uses_the_same_reference(client, acceptance):
    eq, _, _ = acceptance
    m = client.get(f"/equipments/{eq}/matrix").json()
    roll = m["rows"][0]["roll_id"]
    med = client.get(f"/equipments/{eq}/roll_layers", params={"roll": roll, "param": "tx"}).json()
    mean = client.get(f"/equipments/{eq}/roll_layers", params={"roll": roll, "param": "tx", "ref": "mean", "n": 10}).json()
    assert med["reference"] == "기준 = 기존 (bar 중앙값)" and mean["reference"] == "기준 = 1~10층 평균"
    v = [x for x in mean["values"][0][:10] if x is not None]
    assert abs(sum(v) / len(v)) < 0.01 and mean["values"][0] != med["values"][0]
    raw = client.get(f"/equipments/{eq}/roll_layers", params={"roll": roll, "param": "tx", "ref": "raw"}).json()
    assert raw["reference"].startswith("기준 = 측정값 그대로") and abs(raw["values"][0][0]) < 1e-3  # layer 1 = 0


def test_view_settings_are_a_dataset_default_saved_only_on_request(client):
    from app.store import store
    ds = store.default()
    assert client.get(f"/datasets/{ds}/view_settings").json() == {"ref": "median", "n": None, "ma": 31}
    r = client.put(f"/datasets/{ds}/view_settings", json={"ref": "mean", "n": 40, "ma": 51})
    assert r.status_code == 200
    assert client.get(f"/datasets/{ds}/view_settings").json() == {"ref": "mean", "n": 40, "ma": 51}
    assert client.put(f"/datasets/{ds}/view_settings", json={"ref": "mean", "ma": 4}).status_code == 422
    assert client.get("/datasets/nope/view_settings").status_code == 404
    client.put(f"/datasets/{ds}/view_settings", json={})
