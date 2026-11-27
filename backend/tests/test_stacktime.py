"""U-130 적층 시간 (5단계 차례 7 걸음 1): the table equals the separate count — docs/v070_review/tools/field_time_check.py's
lines, run here on the same layer table (S5-4b: no rc8 numbers exist for it, so the gate is a second count)."""

from datetime import datetime, timedelta

import numpy as np
import pandas as pd

from app import stacktime


def _dataset(tmp_path):
    rows, t0 = [], datetime(2026, 11, 3, 8, 0, 0)
    rng = np.random.default_rng(7)
    for b, (n, pause_at, late_at) in enumerate([(120, 60, (30, 90)), (80, None, ()), (100, 10, ())]):
        t = t0 + timedelta(hours=b)
        for k in range(1, n + 1):
            step = 6 + int(rng.integers(-1, 2))  # (a 1-second clock: 5 · 6 · 7 s)
            if k == pause_at:
                step = 240  # a pause (≥ 5 × and ≥ 30 s)
            elif k in late_at:
                step = 20  # late (≥ 3 ×), not a pause
            elif k % 25 == 0:
                step = 15  # 2.5 ×: not late (the rule's 3 ×) — a rule of 2 × would take it out of the cycle
            t += timedelta(seconds=step)
            rows.append({"uid": f"EQ1|P1|R1|Bar{b + 1}|S1", "layer_idx": k, "time": t.strftime("%Y-%m-%d %H:%M:%S")})
    p = tmp_path / "parts" / "EQ1"
    p.mkdir(parents=True)
    pd.DataFrame(rows).to_parquet(p / "layers.parquet")
    return tmp_path, sorted({r["uid"] for r in rows})


def _reference(f):
    """field_time_check.py's per-bar lines (PAUSE_K 5 · PAUSE_MIN_S 30 · AFTER_K 3), as written there."""
    d = pd.read_parquet(f, columns=["uid", "layer_idx", "time"])
    d["t"] = pd.to_datetime(d["time"], errors="coerce")
    d = d.dropna(subset=["t"]).sort_values(["uid", "layer_idx"])
    d["dt"] = d.groupby("uid", sort=False)["t"].diff().dt.total_seconds()
    med = d.groupby("uid", sort=False)["dt"].transform("median")
    d["ratio"] = d["dt"] / med.where(med > 0)
    pause = (d["ratio"] >= 5.0) & (d["dt"] >= 30.0)
    late = d["ratio"] >= 3.0
    g = d.groupby("uid", sort=False)
    norm = d["dt"].where(~late & (d["dt"] > 0))
    return pd.DataFrame({"takt": norm.groupby(d["uid"], sort=False).mean(), "med": g["dt"].median(), "n": g["dt"].count(),
                         "pauses": pause.groupby(d["uid"], sort=False).sum()})


def test_the_table_equals_the_separate_count(tmp_path):
    ds, uids = _dataset(tmp_path)
    ours = stacktime.bar_rows(stacktime.layer_times(ds, uids)).set_index("uid")
    ref = _reference(ds / "parts" / "EQ1" / "layers.parquet")
    assert sorted(ours.index) == sorted(ref.index) == uids
    for u in uids:
        assert abs(ours.loc[u, "cycle_s"] - ref.loc[u, "takt"]) < 1e-9, u
        assert ours.loc[u, "median_s"] == ref.loc[u, "med"] and ours.loc[u, "n_intervals"] == ref.loc[u, "n"]
        assert ours.loc[u, "pauses"] == ref.loc[u, "pauses"], u
    assert list(ours.loc[uids, "pauses"]) == [1, 0, 1]  # (the made pauses — and the late layers are not pauses)
    assert ours.loc[uids[0], "late"] >= 3 and ours.loc[uids[0], "longest_pause_s"] == 240


def test_one_bars_layers_and_no_times(tmp_path):
    ds, uids = _dataset(tmp_path)
    b = stacktime.bar_layers(stacktime.layer_times(ds, [uids[0]]))
    assert b["layers"][:3] == [1, 2, 3] and b["dt_s"][0] is None and b["pause"][59] and sum(b["late"]) >= 3
    empty = tmp_path / "files_ds"
    empty.mkdir()
    pd.DataFrame({"uid": ["u"], "layer_idx": [1]}).to_parquet(empty / "layers.parquet")  # (a file data set: no times)
    assert stacktime.layer_times(empty, ["u"]).empty and stacktime.bar_rows(stacktime.layer_times(empty, ["u"])).empty


def test_kept_in_the_folder_and_dropped_when_the_data_set_changes(tmp_path, monkeypatch):
    """S5-26 Q3: stacktime.parquet in the data set's folder — read back without the layer table; a data set changed since
    (its stamp) deletes it and counts again."""
    import json
    ds, uids = _dataset(tmp_path)
    (ds / "dataset.json").write_text(json.dumps({"updated": "2026-11-27T10:00:00", "n_bars": 3}), encoding="utf-8")
    first = stacktime.cached_rows(ds, uids)
    assert (ds / stacktime.CACHE).exists() and len(first) == 3
    real = stacktime.layer_times
    monkeypatch.setattr(stacktime, "layer_times", lambda *a, **k: (_ for _ in ()).throw(AssertionError("read the layers")))
    again = stacktime.cached_rows(ds, uids[:2])
    assert list(again["uid"]) == uids[:2] and list(again["pauses"]) == list(first.set_index("uid").loc[uids[:2], "pauses"])
    (ds / "dataset.json").write_text(json.dumps({"updated": "2026-11-27T11:00:00", "n_bars": 4}), encoding="utf-8")  # (added to)
    calls = []
    monkeypatch.setattr(stacktime, "layer_times", lambda *a, **k: (calls.append(a[1]), real(*a, **k))[1])
    fresh = stacktime.cached_rows(ds, uids)
    assert calls == [uids] and len(fresh) == 3  # (every bar counted again — the old file was dropped)


def test_a_bars_late_layers_are_listed(tmp_path):
    ds, uids = _dataset(tmp_path)
    r = stacktime.bar_rows(stacktime.layer_times(ds, uids)).set_index("uid")
    first = [z.split(":") for z in r.loc[uids[0], "late_at"].split()]
    assert {int(z[0]) for z in first} >= {30, 60, 90}  # (the made late layers and the pause)
    assert [int(z[0]) for z in first if z[3] == "1"] == [60] and r.loc[uids[1], "late_at"] == ""
