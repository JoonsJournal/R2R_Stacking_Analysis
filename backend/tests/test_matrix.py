"""② roll matrix API: column alignment, normalisation, cumulative layers, period-filter bounds, roll
re-estimation and persistent overrides (D1 §11)."""

import os
import time
from datetime import timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app import matrix as mx
from app.main import app
from conftest import DatasetClient
from app.store import Settings, store
from barshape import dataset, io
from test_dataset import T0, _ingest, _raw, _series

ROOT = Path(__file__).resolve().parents[2]


def _raws():
    r1 = _series("EQM", "P1", 6)  # roll 1: 6 files, 12 min apart
    r1[2] = _raw("EQM", "P1", 3, T0 + timedelta(minutes=24), runs=(37, 100))  # restart: NG(37) + valid(100)
    r2 = _series("EQM", "P1", 4, start=T0 + timedelta(hours=4), first_bar=1)  # bar 1 again → new roll
    r3 = _series("EQM", "P1", 3, start=T0 + timedelta(hours=8), first_bar=1)
    return r1 + r2 + r3


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    meta_dir = ROOT / "data" / "meta"
    ds_dir = tmp_path_factory.mktemp("ds")
    store.settings = Settings(raw_dir=tmp_path_factory.mktemp("raw_empty"), meta_dir=meta_dir, datasets_dir=ds_dir,
                              incoming_dir=tmp_path_factory.mktemp("inc"), n_workers=1)
    data = _ingest(_raws(), io.load_meta(meta_dir))
    dataset.save(data, ds_dir)
    dataset.Registry(ds_dir).activate(data.info["id"])
    store.data = None
    with TestClient(app) as c:
        store.startup(preload=True)  # these tests read store.* outside a request (the default dataset answers)
        yield DatasetClient(c)


def _m(client, **kw):
    r = client.get("/equipments/EQM/matrix", params={"product": "P1", **kw})
    assert r.status_code == 200, r.text
    return r.json()


def _row_cells(res, row):
    c = res["cells"]
    idx = [i for i, r in enumerate(c["row"]) if r == row]
    return {k: [c[k][i] for i in idx] for k in c}


def test_bar_mode_alignment_and_ng_attachment(client):
    res = _m(client, col_mode="bar")
    assert [r["roll_id"] for r in res["rows"]] == ["R1", "R2", "R3"] and res["roll_source"] == "estimated"
    assert [r["n_valid"] for r in res["rows"]] == [6, 4, 3] and res["rows"][0]["n_ng"] == 1
    c = _row_cells(res, 0)
    # roll start at x0 = 0 (drawn on the right by the client), positions in time order, NG takes no slot
    assert c["x0"] == [0, 1, 2, 3, 4, 5] and all(x1 - x0 == 1 for x0, x1 in zip(c["x0"], c["x1"]))
    assert c["time"] == sorted(c["time"]) and not any(f & mx.NG for f in c["flags"])
    host = c["label"].index("Bar3")
    assert c["flags"][host] & mx.RESTARTS and c["aborted"][host] >= 0
    ab = res["aborted"][c["aborted"][host]]
    assert ab == [{"label": "Bar3-NG1", "n_layers": 37, "end_time": ab[0]["end_time"]}] and ab[0]["end_time"]
    assert sum(1 for a in c["aborted"] if a >= 0) == 1
    assert res["axis"]["unit"] == "bar" and res["n_bars"] == 13


def _patch_settings(monkeypatch, **kw):
    base = mx.settings()
    monkeypatch.setattr(mx, "settings", lambda: {**base, **kw})


def test_norm_mode(client, monkeypatch):
    _patch_settings(monkeypatch, norm_bins=4)
    res = _m(client, col_mode="norm")
    for k, row in enumerate(res["rows"]):
        c = _row_cells(res, k)
        n = row["n_valid"]
        assert c["x0"] == pytest.approx([p / n for p in range(n)]) and c["x1"][-1] == pytest.approx(1.0)
    assert res["axis"]["unit"] == "frac" and all(p["n"] >= 3 for p in res["profile"])
    assert all(0 <= p["x0"] < p["x1"] <= 1 for p in res["profile"])
    assert res["profile"] and {round(p["x1"] - p["x0"], 9) for p in res["profile"]} == {0.25}


def test_cum_mode_widths_ng_and_pitch(client, monkeypatch):
    res = _m(client, col_mode="cum")
    c = _row_cells(res, 0)
    widths = [x1 - x0 for x0, x1 in zip(c["x0"], c["x1"])]
    assert widths == c["n_layers"] and c["x0"][0] == 0
    assert all(b == a for a, b in zip(c["x1"], c["x0"][1:]))  # contiguous
    ng = [i for i, f in enumerate(c["flags"]) if f & mx.NG]
    assert len(ng) == 1 and c["n_layers"][ng[0]] == 37 and c["value"][ng[0]] is None and not c["use"][ng[0]]
    assert res["rows"][0]["x_max"] == 5 * 100 + 37 + 100 and res["axis"]["unit"] == "layers"
    assert all(p["x1"] - p["x0"] == 2000 for p in res["profile"])
    # NG sheets not counted as consumed web: no NG cell, shorter axis, marker on the host bar
    _patch_settings(monkeypatch, count_ng_layers_as_consumed=False)
    res2 = _m(client, col_mode="cum")
    c2 = _row_cells(res2, 0)
    assert not any(f & mx.NG for f in c2["flags"]) and res2["rows"][0]["x_max"] == 600
    assert sum(1 for a in c2["aborted"] if a >= 0) == 1
    monkeypatch.undo()
    # pattern pitch → axis in metres (display only)
    nom = store.nominal_for("P1")
    monkeypatch.setitem(nom.raw, "pattern_pitch_mm", 2.5)
    res3 = _m(client, col_mode="cum")
    assert res3["axis"]["unit"] == "m" and res3["axis"]["pitch_mm"] == 2.5


def test_period_filter_bounds_keep_positions(client):
    full = _m(client, col_mode="bar")
    first_r2 = full["rows"][1]["start"]
    res = _m(client, col_mode="bar", **{"from": first_r2})
    assert [r["roll_id"] for r in res["rows"]] == ["R2", "R3"]
    before = (pd.Timestamp(first_r2) - pd.Timedelta(seconds=1)).isoformat()
    res = _m(client, col_mode="bar", to=before)
    assert [r["roll_id"] for r in res["rows"]] == ["R1"]
    # the x axis is the longest roll of the product before filtering: it never moves with the filter
    res_r3 = _m(client, col_mode="bar", **{"from": full["rows"][2]["start"]})
    assert [r["roll_id"] for r in res_r3["rows"]] == ["R3"] and res_r3["axis"]["max"] == full["axis"]["max"] == 6
    assert _m(client, col_mode="cum", **{"from": full["rows"][2]["start"]})["axis"]["max"] == _m(client, col_mode="cum")["axis"]["max"]
    # from = time of bar 4 of R1: earlier cells drop, the rest keeps its position
    t4 = _row_cells(full, 0)["time"][3]
    res = _m(client, col_mode="bar", **{"from": t4})
    assert _row_cells(res, 0)["x0"] == [3, 4, 5]
    assert res["ranges"]["all"] == full["ranges"]["all"] and res["hist"] == full["hist"]
    # only rolls that are displayed enter the column means; n < 3 columns are omitted
    assert all(p["n"] >= 3 for p in res["profile"]) and not any(p["x0"] >= 4 for p in res["profile"])
    r = client.get("/equipments/EQM/matrix", params={"product": "P1", "from": "yesterday"})
    assert r.status_code == 422


def test_filter_response_time(client):
    mx.cell_table("EQM", "P1", "Tilt", "bar")
    key = next(k for k in store.agg if k[0] == "matrix-cells" and k[4] == "bar")
    tab = store.agg[key]
    # 200 rolls × 50 cells: replicate the cell table in place, then time filtered requests
    base = tab["cells"]
    rng = np.random.default_rng(0)
    big = pd.concat([base.assign(row=r, x0=base["x0"] + 0, t=base["t"] + pd.Timedelta(hours=8 * r))
                     for r in range(200)] * 4, ignore_index=True)
    big["value"] = rng.normal(5, 2, len(big))
    big["time"] = big["t"].map(pd.Timestamp.isoformat)
    tab_big = {**tab, "cells": big, "rows": [dict(tab["rows"][0], roll_id=f"R{r + 1}") for r in range(200)]}
    store.agg[key] = tab_big
    try:
        t_from = big["t"].min() + pd.Timedelta(days=10)
        t0 = time.perf_counter()
        res = mx.matrix("EQM", "P1", "Tilt", "bar", t_from, t_from + pd.Timedelta(days=30))
        dt = time.perf_counter() - t0
        assert len(big) >= 10000 and res["n_rolls"] > 50
        # 0.2 s target locally; shared CI runners (Windows: 0.225 s seen) only guard against blow-ups
        assert dt < (0.5 if os.environ.get("CI") else 0.2), f"{dt:.3f} s"
    finally:
        store.agg.pop(key)


def test_component_significance_matches_t(client):
    res = _m(client, metric="Tilt_MD")
    bf = store.bf.set_index("uid")
    c = res["cells"]
    for u, s, v in zip(c["uid"], c["sig"], c["value"]):
        t = bf.loc[u, "tilt_x_um_per_layer_t"]
        assert s == (2 if abs(t) > 3 else 1 if abs(t) > 2 else 0)
        assert v == pytest.approx(bf.loc[u, "tilt_x_um_per_layer"] * 100)
    assert res["kind"] == "diverging" and res["floor"] == 2.5
    assert _m(client, metric="Shape")["kind"] == "categorical"


def test_post_rolls_gap_split_merge_persist(client):
    ds = store.data.info["id"]
    res = _m(client)
    assert [x["n_valid"] for x in res["rows"]] == [6, 4, 3]  # bar 1 starts each roll
    assert res["roll_rule"] == "bar1" and not res["gap_enabled"] and not res["gap_overridden"]
    # the stop rule is an option on top: these rolls are 4 h apart, bars 12 min → no change at 300 min
    r = client.post(f"/datasets/{ds}/rolls", json={"gap_enabled": True, "gap_minutes": 300})
    assert r.status_code == 200, r.text
    res = _m(client)
    assert [x["n_valid"] for x in res["rows"]] == [6, 4, 3]
    assert res["gap_enabled"] and res["gap_minutes"] == 300 and res["gap_overridden"]
    client.post(f"/datasets/{ds}/rolls", json={"gap_minutes": 30})  # 30 min: still none (12 min apart)
    assert [x["n_valid"] for x in _m(client)["rows"]] == [6, 4, 3]
    client.post(f"/datasets/{ds}/rolls", json={"gap_enabled": False, "gap_minutes": 60})
    res = _m(client)
    assert not res["gap_enabled"] and not res["gap_overridden"]
    # merge R2 into R1, split inside R1
    uid_r2 = _row_cells(res, 1)["uid"][0]
    client.post(f"/datasets/{ds}/rolls", json={"merge_before": uid_r2})
    res = _m(client)
    assert [x["n_valid"] for x in res["rows"]] == [10, 3]
    assert [(s["kind"], s["applied"]) for s in res["overrides"]] == [("merge", True)]
    uid_split = _row_cells(res, 0)["uid"][3]
    client.post(f"/datasets/{ds}/rolls", json={"split_before": uid_split})
    assert [x["n_valid"] for x in _m(client)["rows"]] == [3, 7, 3]
    # reload the dataset from disk (server restart) → kept
    store.data = None
    store.startup(preload=True)
    res = _m(client)
    assert [x["n_valid"] for x in res["rows"]] == [3, 7, 3]
    assert dataset.load(store.registry.path(ds)).rolls_override["merge_before"] == [uid_r2]
    client.post(f"/datasets/{ds}/rolls", json={"undo": uid_split})
    assert [x["n_valid"] for x in _m(client)["rows"]] == [10, 3]
    r = client.post(f"/datasets/{ds}/rolls", json={"reset": True})
    assert r.json()["rolls_override"] == {}
    assert [x["n_valid"] for x in _m(client)["rows"]] == [6, 4, 3]
    assert client.post(f"/datasets/{ds}/rolls", json={"split_before": "nope"}).status_code == 404
    assert client.post("/datasets/other/rolls", json={"reset": True}).status_code == 404


def test_split_on_restarted_bar_keeps_aborted_attempt_with_it(client):
    ds = store.data.info["id"]
    res = _m(client)
    c = _row_cells(res, 0)
    bar3 = c["uid"][c["label"].index("Bar3")]
    r = client.post(f"/datasets/{ds}/rolls", json={"split_before": bar3})
    st = r.json()["status"]
    assert len(st) == 1 and st[0]["label"] == "Bar3-NG1" and st[0]["applied"]
    res = _m(client)
    assert [x["n_valid"] for x in res["rows"]][:2] == [2, 4] and res["rows"][1]["n_ng"] == 1
    # merge clicked on any bar of a roll removes the boundary at that roll's first segment
    later = _row_cells(res, 1)["uid"][2]
    client.post(f"/datasets/{ds}/rolls", json={"merge_before": later})
    assert [x["n_valid"] for x in _m(client)["rows"]] == [6, 4, 3]
    client.post(f"/datasets/{ds}/rolls", json={"reset": True})


def _cells(counts, value=None, mode="norm"):
    """Synthetic displayed cells: one roll per entry of `counts` (number of valid bars)."""
    rng = np.random.default_rng(1)
    rows = []
    for r, n in enumerate(counts):
        for p in range(n):
            x0, x1 = (p / n, (p + 1) / n) if mode == "norm" else (p * 600, (p + 1) * 600)
            v = value if value is not None else 2 + 6 * (x0 + x1) / 2 + rng.normal(0, 0.1)
            rows.append({"row": r, "x0": x0, "x1": x1, "value": v})
    return pd.DataFrame(rows)


def test_norm_profile_counts_every_roll_in_every_bin():
    du = _cells([19, 20, 21])
    edges = np.linspace(0, 1, 21)
    prof = mx.column_profile(du, "norm", edges, 3)
    assert len(prof) == 20 and all(p["n"] == 3 for p in prof)
    # rising profile is preserved (interpolated, ends = nearest cell)
    assert prof[0]["mean"] < prof[10]["mean"] < prof[-1]["mean"]


def test_constant_roll_interpolates_to_the_constant():
    du = _cells([7, 13, 20], value=4.25)
    for mode, edges in (("norm", np.linspace(0, 1, 21)), ("cum", np.arange(0, 13000, 2000.0))):
        d = _cells([7, 13, 20], value=4.25, mode=mode) if mode == "cum" else du
        per = mx._roll_bin_values(d, mode, edges)
        vals = np.concatenate(list(per.values()))
        assert np.allclose(vals[np.isfinite(vals)], 4.25)
        prof = mx.column_profile(d, mode, edges, 1)
        assert all(p["mean"] == pytest.approx(4.25) for p in prof)


def test_cum_profile_overlap_weighting_one_contribution_per_roll():
    # one roll: cells [0,600)=1, [600,1200)=3, [1200,1800)=5 ; bin [0,1000) → (600·1 + 400·3)/1000 = 1.8
    du = pd.DataFrame({"row": [0, 0, 0], "x0": [0, 600, 1200], "x1": [600, 1200, 1800], "value": [1.0, 3.0, 5.0]})
    per = mx._roll_bin_values(du, "cum", np.array([0.0, 1000.0, 2000.0]))[0]
    assert per[0] == pytest.approx(1.8) and per[1] == pytest.approx((200 * 3 + 600 * 5) / 800)
    du3 = pd.concat([du.assign(row=r) for r in range(3)])
    prof = mx.column_profile(du3, "cum", np.array([0.0, 1000.0, 2000.0]), 3)
    assert [p["n"] for p in prof] == [3, 3]


def test_roll_layers_positions_parity_and_restart(client):
    r = client.get("/equipments/EQM/roll_layers", params={"product": "P1", "roll": "R1", "param": "tx"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert [b["pos"] for b in d["bars"]] == list(range(6)) and d["n_cols"] == 6
    assert [b["label"] for b in d["bars"]][2] == "Bar3" and d["bars"][2]["restarts"]
    assert d["bars"][2]["aborted"][0]["label"] == "Bar3-NG1"
    assert all(len(v) == 100 for v in d["values"]) and d["max_layer"] == 100
    from app.store import bar_layers
    lay = bar_layers(d["bars"][0]["uid"], "datum", None, store.key)["params"]  # the Datum, as ④
    assert d["values"][0][0] == pytest.approx(float(lay["tx"][0]), abs=1e-3)
    odd = client.get("/equipments/EQM/roll_layers", params={"product": "P1", "roll": "R1", "param": "t", "mode": "odd"}).json()
    v = odd["values"][0]
    # parity view (#10): every layer is sent with its parity; the screen dims the other parity
    assert v[0] is not None and v[1] is not None and v[2] is not None
    assert odd["bars"][0]["odd"][:3] == [True, False, True]
    assert client.get("/equipments/EQM/roll_layers", params={"product": "P1", "roll": "R9"}).status_code == 404
    assert client.get("/equipments/EQM/roll_layers", params={"product": "P1", "roll": "R1", "param": "x"}).status_code == 422


def test_bar_detail_carries_the_fp_corner_mapping(client):
    uid = _m(client)["cells"]["uid"][0]
    nom = client.get("/bar", params={"uid": uid}).json()["nominal"]
    assert [(c["channel"], c["corner"]) for c in nom["corners"]] == [("FP1", "TL"), ("FP3", "TR"), ("FP4", "BR"), ("FP2", "BL")]
    assert nom["corners"][0]["xy_um"] == [-nom["a_um"], nom["b_um"]] and nom["layer_thickness_um"] is None


def test_cum_mode_takes_the_dummy_layers(client, monkeypatch):
    """U-133 · review S5-14 §3 (the user 11/25): the roll's layer count takes each bar's dummy layers — in [누적 층수] the
    axis grows by Σn and a bar's cell starts n further on (its width, value, use unchanged); bar / norm positions stay;
    a table without dummies is the same to the last value (no `dummy` sent)."""
    cfg = mx.settings()
    base = mx._cell_table("EQM", "P1", "Tilt", "cum", cfg, 0.0)
    b0 = base["cells"][base["cells"]["row"] == 0].reset_index(drop=True)
    bar0 = mx._cell_table("EQM", "P1", "Tilt", "bar", cfg, 0.0)["cells"]
    uids = b0.loc[~(b0["flags"] & mx.NG).astype(bool), "uid"].tolist()
    monkeypatch.setattr(mx, "_dummies", lambda: {uids[0]: 5, uids[2]: 3})
    got = mx._cell_table("EQM", "P1", "Tilt", "cum", cfg, 0.0)
    g0 = got["cells"][got["cells"]["row"] == 0].reset_index(drop=True)
    shift = g0["x0"] - b0["x0"]
    before = {u: sum(n for v, n in ((uids[0], 5), (uids[2], 3)) if b0.index[b0.uid == v][0] <= b0.index[b0.uid == u][0])
              for u in b0["uid"]}
    assert shift.tolist() == [before[u] for u in b0["uid"]]  # (each cell moves by the dummies up to and with it)
    assert ((g0["x1"] - g0["x0"]) == (b0["x1"] - b0["x0"])).all() and g0["value"].equals(b0["value"]) and g0["use"].equals(b0["use"])
    assert got["rows"][0]["x_max"] == base["rows"][0]["x_max"] + 8
    assert g0.set_index("uid").loc[[uids[0], uids[2]], "dummy"].tolist() == [5, 3]
    gb = mx._cell_table("EQM", "P1", "Tilt", "bar", cfg, 0.0)["cells"]
    assert gb["x0"].tolist() == bar0["x0"].tolist() and gb["x1"].tolist() == bar0["x1"].tolist()  # (bar positions do not move)
    monkeypatch.undo()
    assert "dummy" not in _m(client, col_mode="cum")["cells"]  # (no dummies → the payload as before)
