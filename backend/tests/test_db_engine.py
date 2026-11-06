"""DB source through the unchanged engine: dataset.ingest of normalised rows — rolls from the DB
Roll, camera layouts 4 / 5 / 6, an off corner estimated from ≥ 3 cameras, AB stacking corrected
(odd/even residual ≈ 0), short bars NG, and everything survives save → load → full recompute."""

from __future__ import annotations

import dataclasses
from datetime import datetime
from pathlib import Path

import numpy as np
import pytest

from barshape import dataset, io
from barshape.dbsource import conn, fetch, normalize, query
from dbtest import needs_db, seeded

ROOT = Path(__file__).resolve().parents[2]
pytestmark = needs_db


@pytest.fixture(scope="module")
def ds():
    site, truth = seeded()
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59), boundary="time")
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    names, rows = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    raws, _ = normalize.normalize(names, rows, "test", f)
    meta = io.load_meta(ROOT / "data" / "meta")
    data = dataset.ingest(dataset.empty("db", normalize.FMT), raws, meta, n_workers=1)
    return data, raws, truth, meta


def test_rolls_are_the_db_rolls(ds):
    data, raws, truth, _ = ds
    bf = data.bar_features
    # roll id = <roll code>@<first bar start of the roll piece> (pieces split by idle gaps > 180 min)
    assert bf.apply(lambda r: r["roll_id"].startswith(f"{r['roll_db']}@"), axis=1).all() and not bf["roll_estimated"].any()
    assert bf.groupby("equip_id")["roll_id"].nunique().sum() == len(truth["rolls"])
    seq4 = sorted(bf[bf.equip_id == "SEQ4"].roll_id.unique())
    assert sum(r.startswith("1@") for r in seq4) == 3  # same Roll value, three rolls


def test_layouts_fit_and_find_the_tilted_bars(ds):
    data, _, truth, _ = ds
    bf = data.bar_features
    v = bf[(bf.status == "valid") & bf.usable.astype(bool)]
    assert set(v.equip_id) == {"SEQ4", "SEQ5", "SEQ6"}
    assert (v["residual_rms_um"] < 3).all()  # 5- and 6-point least squares fit the synthetic layers
    tilted = v[v.bar_id == 2]
    assert len(tilted) == len(truth["rolls"]) and all("tilt" in k.split(",") for k in tilted.shape_kinds)
    assert (v[v.bar_id != 2]["tilt_um_per_layer"] * 100 < 2.5).all()


def test_ab_stacking_leaves_no_odd_even_offset(ds):
    data, _, _, _ = ds
    v = data.bar_features[data.bar_features.status == "valid"]
    assert (v["parity_offset_error_um"] < 1.0).all(), v["parity_offset_error_um"].max()


def test_short_bars_are_ng_and_camera_flags_are_kept(ds):
    data, _, _, _ = ds
    bf = data.bar_features
    short = bf[bf.label.str.endswith("-미완")]
    assert sorted(short.equip_id) == ["SEQ5", "SEQ6"] and (short.status == "ng").all()
    q = [__import__("json").loads(x) for x in bf["quality"] if isinstance(x, str)]
    assert any(d.get("cam_off") == ["FP2"] for d in q) and any(d.get("cam_off_layers") for d in q)


def test_an_off_corner_camera_is_estimated_from_the_other_three(ds):
    data, raws, _, meta = ds
    base = next(r for r in raws if r.equip == "SEQ4" and r.bar_no == 2 and r.roll == "1"
                and str(r.time.min()).startswith("2026-11-03T08"))
    off = dataclasses.replace(base, active=[c for c in base.active if c != "FP3"],  # FP3 = TR in the 4-camera layout
                              src={**base.src, "cam_off": ["FP3"]}, content_hash="x" + base.content_hash[1:])
    one = dataset.ingest(dataset.empty("a", normalize.FMT), [base], meta, n_workers=1).bar_features.iloc[0]
    est = dataset.ingest(dataset.empty("b", normalize.FMT), [off], meta, n_workers=1).bar_features.iloc[0]
    assert bool(est.usable) and "tilt" in est.shape_kinds
    assert est.tilt_um_per_layer * 100 == pytest.approx(one.tilt_um_per_layer * 100, abs=0.5)
    assert np.isnan(est["r0_fp2_x"]) and np.isfinite(one["r0_fp2_x"])  # TR = canonical corner 2: no reference of its own


def test_save_load_and_full_recompute_keep_the_db_fields(ds, tmp_path):
    data, _, _, meta = ds
    dataset.save(data, tmp_path)
    back = dataset.load(tmp_path / data.info["id"])
    assert set(back.segments["roll_db"]) == set(data.segments["roll_db"])
    assert {"db_index", "time_utc", "margin", "w_margin", "l_margin"} <= set(back.layers.columns)
    back.info["cache_key"] = "stale"
    again = dataset.refresh(back, meta, n_workers=1)  # rebuilds segments from the stored tables
    a = data.bar_features.set_index("uid").sort_index()
    b = again.bar_features.set_index("uid").sort_index()
    assert (a["roll_id"] == b["roll_id"]).all() and (a["status"] == b["status"]).all()
    assert np.allclose(a["tilt_um_per_layer"].astype(float), b["tilt_um_per_layer"].astype(float), equal_nan=True)


def test_layer_count_reference_is_the_bar_total_layer(ds):
    data, raws, _, _ = ds
    bf = data.bar_features
    assert (bf["ref_layers"].astype(int) == 120).all()  # TOTAL_LAYER of every seeded bar (not a roll mode)
    valid = bf[bf.status == "valid"]
    mism = valid[valid["layer_mismatch"].astype(bool)]
    # only the SEQ5 bar whose FP4 was off on 10 layers: 110 layers kept vs TOTAL_LAYER 120
    assert len(mism) == 1 and mism.iloc[0]["equip_id"] == "SEQ5" and int(mism.iloc[0]["n_layers"]) == 110


def test_ng_when_the_last_layer_differs_from_total_layer(ds):
    from barshape import segments
    _, raws, _, _ = ds
    base = next(r for r in raws if r.src.get("total_layer") == 120 and len(r.layer) == 120)
    over = dataclasses.replace(base, src={**base.src, "total_layer": 100})  # overran: last 120 ≠ 100
    seg = segments.split(over)[-1]
    assert seg.status == "ng" and seg.flags["short_of_total"] == [120, 100] and seg.label.endswith("-미완")
    assert segments.split(base)[-1].status == "valid"
