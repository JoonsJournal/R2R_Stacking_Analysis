"""FEEDBACK_1127 F9 ① (review S5-23 §0): the group step (`dataset.group` — rolls · epochs · R1 · layer reference) given
odd shapes — to see whether one fails today (rc2's field failure turned out to be a MemoryError in the adding path,
not these). Probes only: a calculation file is never changed from here (U-93)."""

from datetime import timedelta

import pandas as pd

from barshape import dataset
from test_dataset import T0, _ingest, _raw, _series, meta  # noqa: F401  (fixture)


def _group(d, meta, **kw):
    bf, ep = dataset.group(d.bar_features, meta, **kw)
    return bf, ep


def test_one_roll_one_bar(meta):
    d = _ingest([_raw("EQA", "P1", 1)], meta)
    bf, _ = _group(d, meta)
    assert len(bf) == 1 and bf.iloc[0].roll_id


def test_number_like_equipment_and_model_names(meta):
    d = _ingest(_series("1", "2", 3), meta)  # (names "1" · "2": a key looked up by position would find another)
    bf, _ = _group(d, meta)
    assert set(bf.equip_id.astype(str)) == {"1"} and bf.roll_id.notna().all()


def test_equipments_filter_with_one_not_there(meta):
    d = _ingest(_series("EQA", "P1", 3), meta)
    bf, _ = _group(d, meta, equips=["EQA", "EQZ"])
    assert len(bf) == 3


def test_every_bar_unusable(meta):
    d = _ingest(_series("EQA", "P1", 3), meta)
    bf0 = d.bar_features.copy()
    bf0["usable"] = False  # (as a model of dummy-only bars: nothing defines rolls' references)
    bf, _ = dataset.group(bf0, meta)
    assert len(bf) == 3


def test_two_pieces_of_one_bar(meta):
    raws = _series("EQA", "P1", 2) + [_raw("EQA", "P1", 2, T0 + timedelta(minutes=30))]  # (bar 2 again: a restart)
    d = _ingest(raws, meta)
    bf, _ = _group(d, meta)
    assert len(bf) >= 3 and bf.roll_id.notna().all()


def test_an_empty_frame(meta):
    d = _ingest(_series("EQA", "P1", 2), meta)
    empty = d.bar_features.iloc[0:0]
    try:
        bf, ep = dataset.group(empty, meta)
        assert len(bf) == 0
    except Exception as e:  # noqa: BLE001 — what an empty group does today: written down, not fixed here
        raise AssertionError(f"group() on an empty frame: {type(e).__name__}: {e}") from None
