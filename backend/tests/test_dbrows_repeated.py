"""U-177 (검토 S7-87c §3): rows the DB holds twice (BarsDataIndex only differs) are dropped before the bars are made —
① a bar's rows all put in again → the same bars · pieces · statuses as without them (and without the drop: NG pieces, as on
site) ② a few layers twice → the same ③ the same place with other values → kept · counted · the cut as before ④ joined with
held rows (stitch.union) → the same as one load ⑥ speed — the drop on many rows."""
from __future__ import annotations

import time
from datetime import datetime, timedelta

import numpy as np
import pandas as pd

from app.dbrows import drop_repeated
from barshape import segments
from barshape.dbsource import normalize, stitch

COLS = ["index", "equip_id", "equip_name", "model", "time", "roll", "bar_no", "layer_no", "layer_name", "total_layer", "ab_stack_x", "ab_stack_y", "grade"] + \
    [f"fp{i}_{k}" for i in range(1, 5) for k in ("dx", "dy", "enable")]
T0 = datetime(2026, 11, 20, 8, 0, 0)


def rows(n_bars: int = 3, n_layers: int = 60) -> pd.DataFrame:
    # (gate u204h: one generator per call and values to 3 places — the module's shared generator made the values depend on the
    #  tests run before (test_align_check imports this), and a value near a 6th-place edge let +3e-7 round apart)
    rng = np.random.default_rng(1)
    out, idx = [], 1000
    for b in range(1, n_bars + 1):
        for k in range(1, n_layers + 1):
            t = T0 + timedelta(minutes=(b - 1) * (n_layers + 5) + k)
            r = [idx, 1, "EQA", "M1", t, "R7", b, k, "true" if k % 2 else "false", n_layers, 0, 0, "A"]
            for _i in range(4):
                r += [round(float(rng.normal(0, 3)), 3), round(float(rng.normal(0, 3)), 3), 1]
            out.append(r)
            idx += 1
    return pd.DataFrame(out, columns=COLS)


def bars_of(df: pd.DataFrame) -> list[tuple]:
    raws, _rep = normalize.normalize(COLS, df, "test", n_channels=4, now=T0 + timedelta(days=2), gap_min=180.0)
    out = []
    for r in sorted(raws, key=lambda x: (x.bar_no, x.time.min())):
        segs = segments.split(r, "last_valid", 20)
        out.append((r.bar_no, len(r.time), tuple((s.status, int(s.n_layers) if hasattr(s, "n_layers") else len(getattr(s, "layers", []))) for s in segs)))
    return out


def again(df: pd.DataFrame, where) -> pd.DataFrame:
    extra = df[where].copy()
    extra["index"] = extra["index"] + 100_000  # (put in again — new numbers, the rest the same)
    return pd.concat([df, extra], ignore_index=True)


def test_a_bar_put_in_again_gives_the_same_bars():
    clean = rows()
    twice = again(clean, clean["bar_no"] == 2)
    want = bars_of(clean)
    assert bars_of(twice) != want  # (without the drop — the bar breaks into pieces, as on site)
    kept, rep = drop_repeated(twice)
    assert {k: rep[k] for k in ("duplicate_rows", "duplicate_bars", "same_place_other_values", "dup_a", "dup_b")} == {"duplicate_rows": 60, "duplicate_bars": 1, "same_place_other_values": 0, "dup_a": 60, "dup_b": 0}
    assert bars_of(kept) == want
    assert sorted(kept["index"]) == sorted(clean["index"])  # (the first ones — the smallest numbers — kept)


def test_a_few_layers_twice_and_spaces():
    clean = rows()
    twice = again(clean, (clean["bar_no"] == 1) & clean["layer_no"].between(10, 14))
    twice.loc[twice["index"] >= 100_000, "equip_name"] = " EQA "  # (words: their outer spaces cut)
    kept, rep = drop_repeated(twice)
    assert rep["duplicate_rows"] == 5 and bars_of(kept) == bars_of(clean)


def test_the_same_place_with_other_values_is_kept_and_counted():
    clean = rows()
    other = again(clean, (clean["bar_no"] == 3) & (clean["layer_no"] == 30))
    other.loc[other["index"] >= 100_000, "fp1_dx"] += 5.0  # (another value at the same place — not ours to choose)
    kept, rep = drop_repeated(other)
    assert rep["duplicate_rows"] == 0 and rep["same_place_other_values"] == 2 and len(kept) == len(other)
    assert bars_of(kept) == bars_of(other)  # (the cut as before)


def test_joined_with_held_rows_is_one_load():
    clean = rows()
    twice = again(clean, clean["bar_no"] >= 2)
    first, second = twice[twice["time"] < T0 + timedelta(minutes=90)], twice[twice["time"] >= T0 + timedelta(minutes=90)]
    work, rest = stitch.union(second, first)  # (to normalise: the new rows ∪ the held rows of the bars they touch · rest: held as it is)
    kept, _rep = drop_repeated(work)
    touched = set(kept["bar_no"])
    assert touched == {2, 3} and set(rest["bar_no"]) == {1}
    assert bars_of(kept) == [b for b in bars_of(clean) if b[0] in touched]  # (the same as one load of those bars)


def test_speed_on_many_rows():
    big = rows(n_bars=40, n_layers=600)  # (24,000 rows)
    big = again(big, big["bar_no"] % 4 == 0)
    t = time.perf_counter()
    _kept, rep = drop_repeated(big)
    per_row = (time.perf_counter() - t) / len(big)
    assert rep["duplicate_rows"] == 6000
    print(f"drop: {per_row * 1e6:.2f} µs a row → 10,000,000 rows ≈ {per_row * 1e7:.0f} s")
    assert per_row * 1e7 < 120  # (ten million rows in two minutes at most)


# ---- 걸음 0-b §9-3 (rule 2 · the user's choice 12/11): 가 · 나 dropped · 다 · 라 counted — six


def _one_layer(df, bar=1, layer=10):
    return (df["bar_no"] == bar) & (df["layer_no"] == layer)


def test_the_four_kinds_planted_one_by_one_are_told_apart():
    clean = rows()
    a = again(clean, _one_layer(clean, 1, 10))                                   # 가 — all the same
    b = again(clean, _one_layer(clean, 1, 11)); b.loc[b["index"] >= 100_000, ["equip_id", "grade"]] = [9, "C"]  # 나 — other columns
    c = again(clean, _one_layer(clean, 1, 12)); c.loc[c["index"] >= 100_000, "time"] += timedelta(seconds=1)   # 다 — the time only
    d = again(clean, _one_layer(clean, 1, 13)); d.loc[d["index"] >= 100_000, "fp1_dx"] += 1.0               # 라 — a measured value
    for df, want in ((a, (1, 1, 0, 0, 0)), (b, (1, 0, 1, 0, 0)), (c, (0, 0, 0, 2, 0)), (d, (0, 0, 0, 0, 2))):
        kept, rep = drop_repeated(df)
        assert (rep["duplicate_rows"], rep["dup_a"], rep["dup_b"], rep["dup_c"], rep["same_place_other_values"]) == want
        assert rep["rule"] == 2


def test_a_kind_na_load_gives_the_same_bars_and_keeps_the_first_rows_columns():
    clean = rows()
    b = again(clean, clean["bar_no"] == 2); b.loc[b["index"] >= 100_000, ["equip_id", "grade"]] = [9, "C"]
    kept, rep = drop_repeated(b)
    assert rep["dup_b"] == 60 and bars_of(kept) == bars_of(clean)
    assert set(kept["grade"]) == {"A"} and sorted(kept["index"]) == sorted(clean["index"])  # (the smallest number · its own columns)


def test_one_measured_value_or_only_enable_different_is_kept():
    clean = rows()
    for col, add in (("fp3_dy", 0.5), ("fp2_enable", -1)):
        df = again(clean, _one_layer(clean, 2, 20)); df.loc[df["index"] >= 100_000, col] += add
        kept, rep = drop_repeated(df)
        assert rep["duplicate_rows"] == 0 and rep["same_place_other_values"] == 2 and len(kept) == len(df)


def test_three_times_in_leaves_one():
    clean = rows()
    three = again(clean, clean["bar_no"] == 3)  # (a second time)
    extra = clean[clean["bar_no"] == 3].copy(); extra["index"] += 200_000; extra["equip_id"] = 7  # (a third time · another column)
    three = pd.concat([three, extra], ignore_index=True)
    kept, rep = drop_repeated(three)
    assert rep["duplicate_rows"] == 120 and bars_of(kept) == bars_of(clean)


def test_the_end_digit_rounded_is_the_same_and_counted_apart():
    clean = rows()
    df = again(clean, _one_layer(clean, 1, 30)); df.loc[df["index"] >= 100_000, "fp4_dx"] += 3e-7
    kept, rep = drop_repeated(df)
    assert rep["dup_b"] == 1 and rep["dup_b_rounded"] == 1 and len(kept) == len(clean)


def test_the_load_and_the_rebuild_use_the_one_function():
    import inspect

    from app import jobs
    src = inspect.getsource(jobs)
    assert "drop_repeated" in src and src.count("def drop_repeated") == 0  # (the load calls app.dbrows — no copy)


def test_a_na_row_whose_dummy_record_differs_is_counted_apart():
    """S7-182a §2-7: dropped as 나, but its ADDITIONAL_DATUM · TOTAL_LAYER · model differ from the kept row — counted (the rule
    the same)."""
    clean = rows()
    clean["additional_datum"] = None
    b = again(clean, _one_layer(clean, 1, 15) | _one_layer(clean, 1, 16)); new = b["index"] >= 100_000
    b.loc[new, "grade"] = "C"  # (나)
    b.loc[new & (b["layer_no"] == 16), "additional_datum"] = "2"  # (one of them carries a dummy record the first did not)
    kept, rep = drop_repeated(b)
    assert rep["dup_b"] == 2 and rep["dup_b_dummy_diff"] == 1 and len(kept) == len(clean)
