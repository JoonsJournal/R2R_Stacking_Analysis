"""Roll re-estimation and manual split/merge overrides (rolls_override.json, D1 §5)."""

from datetime import timedelta

import pandas as pd

from barshape import dataset, rolls
from test_dataset import T0, _ingest, _raw, _series, meta  # noqa: F401  (fixture)


def _rolls(bf):
    return list(bf.sort_values("start_time").roll_id)


def _base(meta):
    # roll 1: bars 1–5, 40 min pause, bars 6–10; roll 2 (bar 1 again, 3 h later): bars 1–3;
    # one 98-layer bar in the middle block
    raws = _series("EQA", "P1", 5)
    raws += _series("EQA", "P1", 5, start=T0 + timedelta(minutes=60 + 40), first_bar=6)
    raws += _series("EQA", "P1", 3, start=T0 + timedelta(hours=6), first_bar=1)
    raws[7] = _raw("EQA", "P1", 8, T0 + timedelta(minutes=100 + 24), runs=(98,))
    return _ingest(raws, meta)


def test_gap_change_reestimates_rolls_and_layer_reference(meta):
    d = _base(meta)
    assert _rolls(d.bar_features) == ["R1"] * 10 + ["R2"] * 3
    d30 = dataset.regroup(d, meta, {"gap_enabled": True, "gap_minutes": 30})  # stop rule on top of bar 1
    bf = d30.bar_features
    assert _rolls(bf) == ["R1"] * 5 + ["R2"] * 5 + ["R3"] * 3
    r = bf[bf.bar_id == 8].iloc[0]
    assert r.roll_id == "R2" and r.layer_mismatch and r.ref_layers == 100 and not r.in_pooling
    # back to the default gap: identical to the original grouping
    d60 = dataset.regroup(d30, meta, {})
    pd.testing.assert_series_equal(d60.bar_features.roll_id, d.bar_features.roll_id)
    assert d60.rolls_override == {}


def test_split_and_merge_survive_save_load_refresh_and_ingest(meta, tmp_path):
    d = _base(meta)
    bf = d.bar_features.sort_values("start_time")
    split_uid = bf.iloc[3].uid  # inside R1
    merge_uid = bf.iloc[10].uid  # first bar of R2 (3 h pause)
    ov = {"split_before": [split_uid], "merge_before": [merge_uid]}
    d2 = dataset.regroup(d, meta, ov)
    expect = ["R1"] * 3 + ["R2"] * 10
    assert _rolls(d2.bar_features) == expect
    st = {s["uid"]: s for s in rolls.override_status(d2.bar_features, d2.rolls_override)}
    assert st[split_uid]["applied"] and st[merge_uid]["applied"]

    dataset.save(d2, tmp_path)
    back = dataset.load(tmp_path / d2.info["id"])
    assert back.rolls_override == ov and _rolls(back.bar_features) == expect
    back.info["cache_key"] = "stale"
    d3 = dataset.refresh(back, meta, n_workers=1)  # full recompute keeps the overrides
    assert _rolls(d3.bar_features) == expect
    more = _series("EQA", "P1", 2, start=T0 + timedelta(hours=7), first_bar=4)
    d4 = dataset.ingest(d3, more, meta, n_workers=1)  # incremental load
    assert _rolls(d4.bar_features) == expect + ["R2"] * 2 and d4.rolls_override == ov


def test_override_not_applied_when_boundary_already_matches(meta):
    d = _base(meta)
    bf = d.bar_features.sort_values("start_time")
    # stop rule 30 min makes bar 6 a boundary by itself: a split there changes nothing; merge on a non-boundary neither
    ov = {"gap_enabled": True, "gap_minutes": 30, "split_before": [bf.iloc[5].uid], "merge_before": [bf.iloc[2].uid, "nope"]}
    d2 = dataset.regroup(d, meta, ov)
    assert _rolls(d2.bar_features) == ["R1"] * 5 + ["R2"] * 5 + ["R3"] * 3
    st = rolls.override_status(d2.bar_features, d2.rolls_override)
    assert [s["applied"] for s in st] == [False, False, False]
    assert [s["reason"] for s in st] == ["이미 경계", "경계 아님", "데이터에 없음"]


def test_roll_map_ignores_overrides(meta):
    d = _base(meta)
    rm = pd.DataFrame({"equip_id": ["EQA"], "roll_id": ["ROLL_X"], "bar_from": [1], "bar_to": [99]})
    g = d.bar_features.assign(pos_sort=d.bar_features["pos"])
    r = rolls.assign_rolls(g, rm, {}, {"split_before": [g.uid.iloc[3]]})
    assert set(r.roll_id) == {"ROLL_X"} and not r.roll_estimated.any() and (r.roll_manual == "").all()
