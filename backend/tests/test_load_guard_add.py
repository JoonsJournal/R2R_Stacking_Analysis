"""FEEDBACK_1127 F9 (가) · (다): the preview's memory guard counts the rows of the data set a load is added to
(rc2's field load ran out of memory adding to a 3.46 GB data set — the guard counted only the new rows)."""

import pandas as pd

from app import ops


def _write(p, n):
    p.parent.mkdir(parents=True, exist_ok=True)
    pd.DataFrame({"uid": ["u"] * n, "k": range(n)}).to_parquet(p)


def test_the_rows_of_a_data_set_from_metadata(tmp_path):
    _write(tmp_path / "parts" / "EQ1" / "layers.parquet", 300)
    _write(tmp_path / "parts" / "EQ1" / "layer_disp.parquet", 300)
    _write(tmp_path / "parts" / "EQ2" / "layers.parquet", 200)
    _write(tmp_path / "layers.parquet", 50)  # (an older, not split data set)
    _write(tmp_path / "bar_features.parquet", 999)  # (not layer rows)
    assert ops.dataset_rows(tmp_path) == 850
    assert ops.dataset_rows(tmp_path / "none") == 0


def test_adding_to_a_big_data_set_warns_where_a_new_one_would_not(monkeypatch):
    monkeypatch.setattr(ops, "memory", lambda: {"avail_bytes": 4 * 2**30, "total_bytes": 16 * 2**30})
    lim = 4 * 2**30 * ops.LOAD_SHARE
    new = int((lim - ops.LOAD_BASE_BYTES) / ops.LOAD_BYTES_PER_ROW * 0.5)  # half the room: fine alone
    alone = ops.load_guard(new)
    added = ops.load_guard(new, add_rows=new * 3)
    assert not alone["warn"] and not alone["add_warn"]
    assert added["warn"] and added["add_warn"] and added["add_rows"] == new * 3 and added["new_rows"] == new
    huge = ops.load_guard(new * 4, add_rows=new)  # too much even alone: not the target's doing
    assert huge["warn"] and not huge["add_warn"]
