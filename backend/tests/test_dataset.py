"""Dataset ingest: NG exclusion, layer-count consistency, roll estimation, epoch propagation,
dedup, persistence and incremental loads (D1 §5–10)."""

from datetime import datetime, timedelta
from pathlib import Path

import json
import numpy as np
import pandas as pd
import pytest

from barshape import dataset, dedup, formats, io
from stacker_fixtures import fname, stacker_csv

ROOT = Path(__file__).resolve().parents[2]
T0 = datetime(2026, 10, 23, 8, 0, 0)
DT_S = 6.0


@pytest.fixture(scope="module")
def meta(tmp_path_factory):
    d = tmp_path_factory.mktemp("meta")
    import shutil
    shutil.copytree(ROOT / "data" / "meta" / "pattern_nominal", d / "pattern_nominal")
    return io.load_meta(d)


def _raw(equip="EQA", product="P1", bar=1, start=T0, runs=(100,), cam=None, seed=None):
    """One stacker file; cam: (4, 2) constant camera offsets for FP1..FP4."""
    rng = np.random.default_rng(seed if seed is not None else bar * 7 + hash(product) % 97)
    cam = np.zeros((4, 2)) if cam is None else np.asarray(cam, float)

    def fp(lay):
        stag = np.where(lay % 2 == 0, -1100.0, 0.0)[:, None, None] * np.array([1.0, 0.0])
        return cam[None] + stag + rng.normal(0, 1.5, (len(lay), 4, 2))
    name = fname(equip=equip, product=product, ts=start, bar=bar)
    data = stacker_csv(runs=runs, start=start, fp=fp, seed=bar, dt_s=DT_S)
    return formats.read_bytes(name, data, source=name)


def _series(equip, product, n, start=T0, every_min=12, first_bar=1, cam_fn=None, gap_after=None, gap_h=3.0):
    out, t = [], start
    for i in range(n):
        if gap_after is not None and i == gap_after:
            t += timedelta(hours=gap_h)
        cam = cam_fn(i) if cam_fn else None
        out.append(_raw(equip, product, first_bar + i, t, cam=cam))
        t += timedelta(minutes=every_min)
    return out


def _ingest(raws, meta, data=None, **kw):
    data = data or dataset.empty("t", "stacker_fpvalue_v1")
    return dataset.ingest(data, raws, meta, n_workers=1, **kw)


def test_ng_segments_excluded_from_stats(meta):
    raws = _series("EQA", "P1", 8)
    raws[3] = _raw("EQA", "P1", 4, T0 + timedelta(minutes=36), runs=(37, 100))
    # an aborted attempt with a wild camera offset must never create an epoch
    raws[5] = _raw("EQA", "P1", 6, T0 + timedelta(minutes=60), runs=(50, 100))
    d = _ingest(raws, meta)
    bf = d.bar_features
    ng = bf[bf.status == "ng"]
    assert sorted(ng.label) == ["Bar4-NG1", "Bar6-NG1"]
    assert not ng.in_stats.any() and not ng.in_pooling.any()
    assert np.isfinite(ng.tilt_um_per_layer).all()  # diagnostic indices still computed
    v = bf[(bf.status == "valid") & (bf.bar_id == 4)].iloc[0]
    assert json.loads(v["flags"])["restarts"] == 1 and v.n_layers == 100
    assert d.epoch_table.empty
    assert d.info["n_bars"] == 8


def test_layer_mismatch(meta):
    raws = _series("EQA", "P1", 6)
    raws[2] = _raw("EQA", "P1", 3, T0 + timedelta(minutes=24), runs=(98,))
    bf = _ingest(raws, meta).bar_features
    r = bf[bf.bar_id == 3].iloc[0]
    assert r.layer_mismatch and r.ref_layers == 100 and not r.in_pooling and r.in_stats
    assert bf[bf.bar_id != 3].layer_mismatch.sum() == 0


def test_roll_starts_at_bar_1_not_at_a_stop_or_a_day_change(meta):
    """Default rule (D1 §5): a new roll at every bar-1 file. A 3 h stop inside a roll and a day
    change do not split it; back to bar 1 is a new roll, not a 'bar reset'."""
    raws = _series("EQA", "P1", 10, gap_after=5)  # 3 h pause after 5 bars, numbers keep counting
    raws += _series("EQA", "P1", 3, start=T0 + timedelta(hours=5, minutes=10), first_bar=1)  # bar 1 again
    raws += _series("EQA", "P1", 2, start=T0 + timedelta(days=1, hours=1), first_bar=4)  # next day, no bar 1
    data = _ingest(raws, meta)
    bf = data.bar_features.sort_values("start_time")
    assert list(bf.roll_id) == ["R1"] * 10 + ["R2"] * 5
    assert bf.roll_estimated.all() and not bf.bar_reset.any()


def test_stop_rule_is_an_option_on_top_of_bar_1(meta):
    raws = _series("EQA", "P1", 10, gap_after=5)
    raws += _series("EQA", "P1", 3, start=T0 + timedelta(hours=5, minutes=10), first_bar=1)
    data = _ingest(raws, meta)
    on = dataset.regroup(data, meta, {"gap_enabled": True}).bar_features.sort_values("start_time")
    assert list(on.roll_id) == ["R1"] * 5 + ["R2"] * 5 + ["R3"] * 3  # the 3 h stop splits too
    old = dataset.regroup(data, meta, {"gap_minutes": 60}).bar_features.sort_values("start_time")
    assert list(old.roll_id) == list(on.roll_id)  # an override from before the bar-1 rule keeps its meaning


def test_bar_number_decrease_other_than_to_1_is_flagged(meta):
    raws = _series("EQA", "P1", 6)
    raws += _series("EQA", "P1", 2, start=T0 + timedelta(minutes=80), first_bar=3)  # 6 → 3: not a new roll
    bf = _ingest(raws, meta).bar_features.sort_values("start_time")
    assert list(bf.roll_id) == ["R1"] * 8
    assert bf.bar_reset.sum() == 1 and bf.iloc[6].bar_reset


def _jump_cam(i, at=6):
    return np.array([[120, -80], [3, -2], [-95, 110], [-4, 5]]) if i >= at else np.zeros((4, 2))


def test_epoch_detected_in_one_product_propagates(meta):
    p1 = _series("EQA", "P1", 12, cam_fn=_jump_cam)  # re-alignment before bar 7 (t = 72 min)
    p2 = _series("EQA", "P2", 12, start=T0 + timedelta(minutes=6))  # no visible jump in P2
    other = _series("EQB", "P1", 12)
    d = _ingest(p1 + p2 + other, meta)
    et = d.epoch_table
    assert len(et) == 1 and et.iloc[0].equip_id == "EQA"
    assert json.loads(et.iloc[0].detected_in) == ["P1"] and et.iloc[0].source == "auto"
    bf = d.bar_features
    t_b = pd.Timestamp(et.iloc[0].boundary_time)
    # P2 shows no step of its own → propagated; only the bar overlapping the interval is uncertain
    assert json.loads(et.iloc[0].evidence) == {"P1": "detected", "P2": "propagated"}
    assert bf[bf["product"] == "P2"].epoch_uncertain.sum() == 1
    for _, r in bf[(bf.equip_id == "EQA") & ~bf.epoch_uncertain].iterrows():
        assert r.epoch_id == ("EQA-E1" if pd.Timestamp(r.start_time) >= t_b else "EQA-E0")
    assert (bf[bf.equip_id == "EQB"].epoch_id == "EQB-E0").all()
    # R1 / placement drift is computed inside (product, epoch): no 100 µm residual after the jump
    assert bf[bf.equip_id == "EQA"].b_rel_norm_um.max() < 10


def test_epoch_seen_in_two_products_merges(meta):
    p1 = _series("EQA", "P1", 12, cam_fn=_jump_cam)
    p2 = _series("EQA", "P2", 12, start=T0 + timedelta(minutes=6), cam_fn=lambda i: _jump_cam(i) * 0.9)
    et = _ingest(p1 + p2, meta).epoch_table
    assert len(et) == 1 and sorted(json.loads(et.iloc[0].detected_in)) == ["P1", "P2"]


def test_maintenance_time_boundary(meta, tmp_path):
    m = io.Meta(meta.nominals, meta.roll_map,
                pd.DataFrame([{"equip_id": "EQA", "date": "2026-10-23 09:13:00", "bar_after": None, "note": "x"}]))
    d = _ingest(_series("EQA", "P1", 12, cam_fn=_jump_cam), m)
    et = d.epoch_table
    assert len(et) == 1 and et.iloc[0].source == "maintenance" and et.iloc[0].confirmed_by_detection


# ---------------------------------------------------------------- dedup (four directions)

def test_dedup_rules():
    a = _raw(bar=1)
    a_copy = formats.read_bytes("x/" + a.name, stacker_csv(runs=(100,), start=T0, seed=1), source="zip!/" + a.name)
    a_copy.content_hash = a.content_hash  # same normalised rows (zip ↔ csv copy)
    b_long = _raw(bar=2, runs=(120,), seed=5)
    b_short = _raw(bar=2, runs=(100,), seed=6)
    c = _raw(bar=3)
    existing = [dedup.ExistingFile(c.content_hash, dedup.identity_key(c.identity), 100, "old.csv")]
    other = {b_long.content_hash: ["다른셋"]}
    res = dedup.dedup([a, a_copy, b_short, b_long, c], existing, other)
    assert [x["source"] for x in res.duplicates] == [a_copy.source]
    assert [x["source"] for x in res.already_loaded] == [c.source]
    assert len(res.conflicts) == 1 and res.conflicts[0]["chosen"] == b_long.content_hash
    assert {r.source for r in res.accepted} == {a.source, b_long.source}
    assert res.also_in_other == [{"source": b_long.source, "datasets": ["다른셋"]}]
    # user override keeps the shorter one
    ident = res.conflicts[0]["identity"]
    res2 = dedup.dedup([b_short, b_long], overrides={ident: b_short.content_hash})
    assert [r.source for r in res2.accepted] == [b_short.source]
    # conflict against the active dataset: the longer new file replaces the existing one
    ex = [dedup.ExistingFile(b_short.content_hash, ident, 100, "old")]
    res3 = dedup.dedup([b_long], ex)
    assert res3.replace_hashes == {b_short.content_hash} and res3.accepted == [b_long]


# ---------------------------------------------------------------- persistence, incremental, refresh

def test_save_load_incremental_refresh(meta, tmp_path):
    reg = dataset.Registry(tmp_path / "ds")
    first = _series("EQA", "P1", 6)
    d1 = _ingest(first, meta)
    dataset.save(d1, reg.root)
    reg.activate(d1.info["id"])
    back = dataset.load(reg.path(d1.info["id"]))
    assert len(back.bar_features) == 6 and back.info["cache_key"] == d1.info["cache_key"]
    seen = []
    more = _series("EQA", "P1", 3, start=T0 + timedelta(minutes=80), first_bar=7)
    d2 = dataset.ingest(back, more, meta, n_workers=1, progress=lambda i, n, lab: seen.append(lab))
    assert seen == ["Bar7", "Bar8", "Bar9"]  # only new segments computed
    old = back.bar_features.set_index("uid")
    new = d2.bar_features.set_index("uid")
    for u in old.index:
        assert new.loc[u, "tilt_um_per_layer"] == old.loc[u, "tilt_um_per_layer"]
    dataset.save(d2, reg.root)  # atomic replace of the same id
    assert len(dataset.load(reg.path(d1.info["id"])).bar_features) == 9
    assert [p.name for p in reg.root.iterdir() if p.name.startswith(".")] == []
    # cache key change (e.g. engine/nominal edit) → full recompute from the normalised tables
    d2.info["cache_key"] = "stale"
    seen.clear()
    d3 = dataset.refresh(d2, meta, n_workers=1, progress=lambda i, n, lab: seen.append(lab))
    assert len(seen) == 9 and d3.info["cache_key"] != "stale"
    pd.testing.assert_series_equal(d3.bar_features.tilt_um_per_layer, d2.bar_features.tilt_um_per_layer)
    # remove a file (conflict replacement path)
    h = first[0].content_hash
    gone = set(d3.segments.loc[d3.segments["content_hash"] == h, "uid"])
    assert gone and d3.bar_segments["uid"].isin(gone).any()
    # the only trend rows were the removed file's (no events at all): empty tables, not a failure (CI 43500287760)
    d3.bar_segments = d3.bar_segments[d3.bar_segments["uid"].isin(gone)]
    d3.bar_events = d3.bar_events.iloc[0:0]
    d4 = dataset.ingest(d3, [], meta, remove_hashes={h}, n_workers=1)
    assert len(d4.bar_features) == 8 and h not in {f["content_hash"] for f in d4.info["files"]}
    assert len(d4.bar_segments) == 0 and len(d4.bar_events) == 0
    reg.delete(d1.info["id"])
    assert reg.active is None and reg.list() == []


def test_format_mismatch_rejected(meta):
    with pytest.raises(ValueError):
        dataset.ingest(dataset.empty("s", "synthetic_v0"), [_raw()], meta, n_workers=1)


def test_parallel_equals_serial(meta):
    raws = _series("EQA", "P1", 10)
    a = _ingest(raws, meta).bar_features
    b = dataset.ingest(dataset.empty("t", "stacker_fpvalue_v1"), raws, meta, n_workers=2).bar_features
    pd.testing.assert_series_equal(a.bsi, b.bsi)


def test_inactive_corner_is_unusable(meta):
    def fp(lay):
        v = np.random.default_rng(0).normal(0, 1.5, (len(lay), 4, 2))
        v[:, 1] = 0.0  # FP2 (BL) never measured
        return v
    name = fname(product="P1", ts=T0, bar=1)
    raw = formats.read_bytes(name, stacker_csv(runs=(60,), start=T0, fp=fp), source=name)
    assert "FP2" not in raw.active
    bf = _ingest([raw] + _series("EQA", "P1", 3, start=T0 + timedelta(minutes=20), first_bar=2), meta).bar_features
    r = bf[bf.bar_id == 1].iloc[0]
    assert not r.usable and r.shape_label == "unusable" and not r.in_stats
    assert json.loads(r["quality"])["inactive_corner"] == ["FP2"]


# ---------------------------------------------------------------- epoch boundary intervals

JUMP = np.array([[120, -80], [3, -2], [-95, 110], [-4, 5]], float)


def _p1_with_pause():
    """P1: 6 bars, 4 h pause (re-alignment somewhere inside), 6 bars with the camera jump."""
    a = _series("EQA", "P1", 6)
    b = _series("EQA", "P1", 6, start=T0 + timedelta(hours=5), first_bar=7, cam_fn=lambda i: JUMP)
    return a + b


def test_propagated_boundary_marks_bars_in_interval_uncertain(meta):
    # P2 only stacks inside P1's pause: too few bars on either side to decide itself
    p2 = _series("EQA", "P2", 5, start=T0 + timedelta(hours=1, minutes=30), every_min=30,
                 cam_fn=lambda i: JUMP if i >= 2 else np.zeros((4, 2)))
    d = _ingest(_p1_with_pause() + p2, meta)
    et = d.epoch_table.iloc[0]
    # [end of P1's last old bar (6th, 60 min + 100 layers), first layer of its first new bar]
    assert abs(pd.Timestamp(et.interval_lo) - (T0 + timedelta(minutes=70))) < timedelta(seconds=10)
    assert abs(pd.Timestamp(et.interval_hi) - (T0 + timedelta(hours=5))) < timedelta(seconds=10)
    assert json.loads(et.evidence) == {"P1": "detected", "P2": "propagated"}
    bf = d.bar_features
    g2 = bf[bf["product"] == "P2"]
    assert g2.epoch_uncertain.all() and not g2.in_pooling.any() and g2.in_stats.all()
    assert not bf[bf["product"] == "P1"].epoch_uncertain.any()
    # uncertain bars never define R1: P1's placement residuals stay small
    assert bf[bf["product"] == "P1"].b_rel_norm_um.max() < 10


def test_self_decided_boundary_when_both_sides_have_bars(meta):
    # P2: 4 bars before P1's pause, 4 inside (small jump from the 3rd: below the 50 µm detector),
    # 4 after → its own L1 split places the boundary, no uncertain bars
    before = _series("EQA", "P2", 4, start=T0 - timedelta(hours=3), every_min=30)
    inside = _series("EQA", "P2", 4, start=T0 + timedelta(hours=1, minutes=30), every_min=30, first_bar=5,
                     cam_fn=lambda i: 0.35 * JUMP if i >= 2 else np.zeros((4, 2)))
    after = _series("EQA", "P2", 4, start=T0 + timedelta(hours=6, minutes=30), first_bar=9, cam_fn=lambda i: 0.35 * JUMP)
    d = _ingest(_p1_with_pause() + before + inside + after, meta)
    assert json.loads(d.epoch_table.iloc[0].evidence)["P2"] == "self"
    g2 = d.bar_features[d.bar_features["product"] == "P2"].sort_values("start_time")
    assert not g2.epoch_uncertain.any()
    assert list(g2.epoch_id.str[-1].astype(int)) == [0] * 6 + [1] * 6
