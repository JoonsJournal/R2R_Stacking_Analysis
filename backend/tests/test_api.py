import time

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.store import Settings, store


@pytest.fixture(scope="module")
def client(synth, tmp_path_factory):
    store.settings = Settings(raw_dir=synth["raw"], meta_dir=synth["meta"],
                              processed_dir=tmp_path_factory.mktemp("processed"))
    with TestClient(app) as c:
        yield c


def test_equipments(client):
    eqs = client.get("/equipments").json()
    assert [e["equip_id"] for e in eqs] == ["EQ01", "EQ02", "EQ03", "EQ04"]
    eq03 = next(e for e in eqs if e["equip_id"] == "EQ03")
    assert [ep["bar_after"] for ep in eq03["epochs"]] == [31]
    assert eq03["epochs"][0]["confirmed_by_detection"]
    assert [r["roll_id"] for r in eq03["rolls"]] == ["R1", "R2"]


def test_bars(client):
    r = client.get("/equipments/EQ03/bars").json()
    assert len(r["bars"]) == 60
    b44 = next(b for b in r["bars"] if b["bar_id"] == 44)
    assert set(b44["shape_kinds"]) == {"tilt", "waist"}
    assert client.get("/equipments/EQ99/bars").status_code == 404


def test_bar_detail_and_reference(client):
    med = client.get("/bars/EQ03/44").json()
    early = client.get("/bars/EQ03/44?ref=early&n=20").json()
    assert len(med["layers"]["layer_idx"]) == 600
    assert med["reference"]["label"] == "기준 = bar 중앙값"
    assert early["reference"]["label"] == "기준 = 초반 20층 중앙값"
    # reference change shifts t by a constant only
    dx = [a - b for a, b in zip(early["layers"]["tx"], med["layers"]["tx"])]
    assert max(dx) - min(dx) < 1e-3
    assert med["features"]["tilt_um_per_layer"] == pytest.approx(0.15, rel=0.15)
    assert client.get("/bars/EQ03/999").status_code == 404


def test_ribbon(client):
    r = client.get("/equipments/EQ03/ribbon?metric=Tilt").json()
    assert r["unit"] == "µm/100층" and len(r["bars"]) == 60 and len(r["trend"]) == 60
    assert [e["bar_after"] for e in r["epochs"]] == [31]
    assert {s["roll_id"] for s in r["roll_summary"]} == {"R1", "R2"}
    assert client.get("/equipments/EQ03/ribbon?metric=Nope").status_code == 422


def test_heatmap(client):
    h = client.get("/equipments/EQ01/heatmap?param=t").json()
    assert len(h["bar_ids"]) == 60 and len(h["layer_bins"]) == 30


def test_cached_latency(client):
    client.get("/bars/EQ02/10")
    for path in ["/bars/EQ02/10", "/equipments/EQ02/ribbon?metric=Bow", "/equipments/EQ02/bars"]:
        t = time.perf_counter()
        assert client.get(path).status_code == 200
        assert time.perf_counter() - t < 0.1, path


def test_scan_uses_cache(client):
    r = client.post("/datasets/scan").json()
    assert r["n_bars"] == 240 and r["elapsed_s"] < 2.0


def test_pooled(client):
    r = client.get("/equipments/EQ03/pooled?metric=scale_profile&k=10").json()
    assert r["unit"] == "ppm" and r["windows"]
    w = next(w for w in r["windows"] if (w["bar_from"], w["bar_to"]) == (46, 55))
    assert w["tier"] == "confirmed"
    assert client.get("/equipments/EQ03/pooled?metric=nope").status_code == 422
    t = time.perf_counter()
    client.get("/equipments/EQ03/pooled?metric=scale_profile&k=10")
    assert time.perf_counter() - t < 0.1
