"""Screen consistency (rc5, 불일치 #1–#9): the same value is the same number on every screen.

One analysis core (pipeline.analyze_fp / datum_view, official Datum N = 20) feeds the stored indices and
every view, so for a bar / roll / layer:
  (a) layer k t_x · t_y:      ③ layer heatmap = ④ chart / layer detail = the stored value
  (b) roll mean Tilt:         ② timeline = ③ right-hand bar = ③ summary (mean of the cells) = mean of the ④ cards
  (c) margin rate · GRADE:    ④ layer detail (ours) = ④ camera table = ③ heatmap (margin_min / grade) and the badge
  (d) playback:               the last prefix of /bar/prefix = the static cards
Internal values agree to 1e-9; API values to their display rounding. Run on the seeded DB (4 / 5 / 6
cameras, a camera OFF, Y and X stacking; the company-scale table adds bars without stacking when it is
seeded) — the file dataset is checked in test_api.py (test_file_dataset_screens_agree).
"""

from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import db as dbapi
from app.main import app
from app.store import Settings, store
from conftest import DatasetClient
from dbtest import needs_db, seeded, site_yaml
from test_db_conn import _password

pytestmark = needs_db
DAY1 = {"from": "2026-11-02T00:00:00", "to": "2026-11-02T23:59:59"}


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    seeded()
    cfg = tmp_path_factory.mktemp("cfg")
    site_yaml(cfg)
    mp = pytest.MonkeyPatch()
    mp.setenv("R2R_CONFIG_DIR", str(cfg))
    mp.setenv("R2R_DB_PW_TEST", _password())
    mp.setenv("R2R_CACHE_DIR", str(tmp_path_factory.mktemp("cache")))
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw0"), meta_dir=store.settings.meta_dir,
                              datasets_dir=tmp_path_factory.mktemp("ds"), incoming_dir=tmp_path_factory.mktemp("inc"),
                              n_workers=1)
    store.data = None
    dbapi._status.clear()
    with TestClient(app) as c:
        c = DatasetClient(c)
        job = c.post("/sites/test/load", json={**DAY1, "new_dataset": True}).json()["job_id"]
        for _ in range(1200):
            s = c.get(f"/load/{job}").json()
            if s["status"] not in ("running", "queued"):
                break
            import time
            time.sleep(0.1)
        assert s["status"] == "done", s.get("error")
        yield c, s["summary"]["dataset_id"]
    mp.undo()


def _bars(c, ds):
    out = []
    for e in c.get(f"/equipments?dataset={ds}").json():
        for b in c.get(f"/equipments/{e['equip_id']}/bars?dataset={ds}").json()["bars"]:
            if b["status"] == "valid" and b["usable"]:
                out.append((e["equip_id"], b))
    return out


def test_layer_values_are_the_same_on_every_screen(client):
    """(a) ③ heatmap = ④ chart = ④ layer detail (the same LayerSeries) = the stored layer value."""
    from app import matrix as mx
    from app.store import bar_layers
    c, ds = client
    n = 0
    for eq, b in _bars(c, ds):
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        li = d["layers"]["layer_idx"]
        for k in (0, len(li) // 2, len(li) - 1):
            heat = {p: c.get(f"/equipments/{eq}/roll_layers", params={"dataset": ds, "roll": b["roll_id"], "param": p}).json()
                    for p in ("tx", "ty")}
            pos = next(i for i, x in enumerate(heat["tx"]["bars"]) if x["uid"] == b["uid"])
            for p in ("tx", "ty"):
                assert heat[p]["values"][pos][li[k] - 1] == pytest.approx(d["layers"][p][k], abs=1e-3), (b["uid"], p, k)
        with store.using(store.get(ds)):
            lay = store.layers[b["uid"]]
            base = bar_layers(b["uid"], "datum", None, store.key)
            for p in ("tx", "ty", "sx", "sy", "theta"):
                assert np.abs(np.asarray(base["params"][p], float) - np.asarray(lay[p], float)).max() < 1e-9, p
            v = mx.roll_layers(eq, b.get("product") or d["product"], b["roll_id"], "tx")
            pos = next(i for i, x in enumerate(v["bars"]) if x["uid"] == b["uid"])
            got = np.array([x for x in v["values"][pos] if x is not None], float)
            assert np.abs(got - np.round(np.asarray(lay["tx"], float), 3)).max() < 1e-9
        n += 1
    assert n >= 6


def test_roll_means_are_the_same_on_every_screen(client):
    """(b) ② timeline roll mean = ③ matrix right-hand bar = ③ roll summary (mean of the cells) = mean of the ④ cards."""
    c, ds = client
    tl = c.get(f"/timeline?dataset={ds}&metric=Tilt").json()
    checked = 0
    for e in tl["equipments"]:
        eq = e["equip_id"]
        m = c.get(f"/equipments/{eq}/matrix?dataset={ds}&metric=Tilt").json()
        for r in e["rolls"]:
            if r.get("mean") is None:
                continue
            ri = next(i for i, x in enumerate(m["rows"]) if str(x["roll_id"]) == str(r["roll_id"]))
            row = m["rows"][ri]
            cells = [m["cells"]["value"][i] for i in range(len(m["cells"]["uid"])) if m["cells"]["row"][i] == ri and m["cells"]["value"][i] is not None]
            uids = [m["cells"]["uid"][i] for i in range(len(m["cells"]["uid"])) if m["cells"]["row"][i] == ri and m["cells"]["value"][i] is not None]
            cards = [c.get(f"/bar?dataset={ds}&uid={u}").json()["features"]["tilt_um_per_layer"] * 100 for u in uids]
            assert row["mean"] == pytest.approx(r["mean"], abs=1e-9), (eq, r["roll_id"])
            assert float(np.mean(cells)) == pytest.approx(r["mean"], abs=1e-9)
            assert float(np.mean(cards)) == pytest.approx(r["mean"], abs=1e-9)
            checked += 1
    assert checked >= 5


def test_margin_and_grade_are_the_same_on_every_screen(client):
    """(c) ④ layer detail (ours) = ④ camera table = ③ heatmap margin_min / grade; GRADE A–D (D3), E only from the DB."""
    c, ds = client
    n = 0
    for eq, b in _bars(c, ds):
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        mg, cams = d["margin"], d["cams"]
        if not mg:
            continue
        li = d["layers"]["layer_idx"]
        qm = c.get(f"/equipments/{eq}/roll_layers", params={"dataset": ds, "roll": b["roll_id"], "param": "margin_min"}).json()
        qg = c.get(f"/equipments/{eq}/roll_layers", params={"dataset": ds, "roll": b["roll_id"], "param": "grade"}).json()
        pos = next(i for i, x in enumerate(qm["bars"]) if x["uid"] == b["uid"])
        for k in range(0, len(li), 7):
            # the camera table's ours = the layer detail's ours (one store, official N = 20)
            for p in cams["points"]:
                if p["channel"] in mg["points"] and not p["off"]:
                    j = mg["points"].index(p["channel"])
                    assert p["l_pct"][k] == mg["l_calc"][k][j] and p["w_pct"][k] == mg["w_calc"][k][j], (b["uid"], k)
            db = [v for v in mg["l_db"][k] + mg["w_db"][k] if v is not None]
            ours = [v for v in mg["l_calc"][k] + mg["w_calc"][k] if v is not None]
            want = min(db) if db else (min(ours) if ours else None)
            got = qm["values"][pos][li[k] - 1]
            assert (got is None and want is None) or got == pytest.approx(want, abs=1e-3), (b["uid"], k)
            g_db = d["layers"]["grade"][k] if d["layers"]["grade"] else ""
            want_g = float(g_db) if g_db not in ("", None) else mg["grade_calc"][k]
            got_g = qg["values"][pos][li[k] - 1]
            assert (got_g is None and want_g is None) or got_g == pytest.approx(want_g), (b["uid"], k)
            if mg["grade_calc"][k] is not None:
                assert mg["grade_calc"][k] in (1, 2, 3, 4)  # ours: A–D, never E
        n += 1
    assert n >= 6


def test_explore_n_and_playback_use_the_same_core(client):
    """(d) the last playback prefix = the static cards; N = 20 explicitly = the stored values; another N moves the
    Datum but keeps Tilt / Bow; the parity offset error is the common reference's whatever N."""
    c, ds = client
    for eq, b in _bars(c, ds)[:6]:
        d = c.get(f"/bar?dataset={ds}&uid={b['uid']}").json()
        d20 = c.get(f"/bar?dataset={ds}&uid={b['uid']}&n=20").json()
        d40 = c.get(f"/bar?dataset={ds}&uid={b['uid']}&n=40").json()
        assert d20["layers"]["tx"] == d["layers"]["tx"] and d20["features"] == d["features"]
        pre = c.get(f"/bar/prefix?dataset={ds}&uid={b['uid']}").json()
        assert pre["k"][-1] == len(d["layers"]["layer_idx"])
        for k in ("tilt_um_per_layer", "bow_um", "scale_profile_ppm", "overlap_ratio"):
            assert pre[k][-1] == pytest.approx(d["features"][k], abs=1e-9), (b["uid"], k)
        for k in ("tilt_um_per_layer", "bow_um"):
            assert d40["features"][k] == pytest.approx(d["features"][k], abs=1e-6), (b["uid"], k)
        assert d40["features"]["parity_offset_error_um"] == d["features"]["parity_offset_error_um"]
