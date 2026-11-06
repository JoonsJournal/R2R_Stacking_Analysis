"""DB rows → RawFile (barshape.dbsource.normalize) against the seeded ground truth: roll instances,
camera layouts and off channels, AB stacking correction, LAYER_NAME reading, NG / still stacking."""

from __future__ import annotations

from datetime import datetime, timedelta

import numpy as np
import pytest

from barshape import segments
from barshape.dbsource import conn, fetch, normalize, query
from dbtest import needs_db, seeded


@pytest.mark.parametrize("v,want", [("true", True), ("True", True), ("TRUE", True), (" 1 ", True), (1, True),
                                    ("A", True), ("false", False), ("FALSE", False), ("0", False), (0, False),
                                    ("b", False), (None, None), ("", None), ("?", None), (float("nan"), None)])
def test_layer_name_is_read_leniently(v, want):
    assert normalize.parse_layer_name(v) is want


@pytest.fixture(scope="module")
def loaded():
    site, truth = seeded()
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59), boundary="time")
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    pv = query.preview(cur, site, f)
    names, rows = fetch.fetch(cur, site, f, pv)
    c.close()
    raws, rep = normalize.normalize(names, rows, "test", f)
    return raws, rep, truth, site


@needs_db
def test_roll_instances_layouts_and_counts(loaded):
    raws, rep, truth, _ = loaded
    assert rep["rows"] == truth["n_rows"] and rep["rolls"] == len(truth["rolls"])
    assert rep["bars"] == sum(len(r["bars"]) for r in truth["rolls"])
    keys = {(r.equip, r.roll) for r in raws}
    assert sum(1 for e, k in keys if e == "SEQ4" and k.startswith("1@")) == 3  # Roll '1' on three days = three rolls
    by_eq = {e: v["cams"] for e, v in truth["equipments"].items()}
    assert all(r.src["layout"] == by_eq[r.equip] for r in raws)
    assert rep["layouts"] == {4: 24, 5: 15, 6: 12}
    assert rep["head_cut"] == [] and rep["in_progress"] == [x for x in rep["in_progress"] if x.startswith("SEQ6 23@")]
    assert len(rep["in_progress"]) == 1


@needs_db
def test_cameras_off_for_a_bar_and_for_some_layers(loaded):
    raws, rep, _, _ = loaded
    off = [r for r in raws if r.src["cam_off"]]
    assert len(off) == 1 and off[0].src["cam_off"] == ["FP2"] and "FP2" not in off[0].active and len(off[0].active) == 4
    part = [r for r in raws if r.src["cam_off_layers"]]
    assert len(part) == 1 and part[0].src["cam_off_layers"] == {"FP4": list(range(51, 61))}
    assert len(part[0].layer) == 110 and not set(range(51, 61)) & set(part[0].layer)  # those layers left out
    assert rep["cam_off_bars"] == 1 and rep["cam_off_layers"] == 10


@needs_db
def test_ab_stacking_corrected_so_odd_and_even_line_up(loaded):
    raws, rep, truth, _ = loaded
    assert rep["stacking"] == {"Y": 36, "X": 15}
    for r in raws:
        ch = r.channels.index(r.active[0])
        odd = r.layer % 2 == 1
        gap = np.median(r.fp[odd, ch, 1]) - np.median(r.fp[~odd, ch, 1])
        assert abs(gap) < 3, (r.name, gap, r.src["stacking"])  # residual ≈ 0 µm after the correction
    # unreadable = the bar with LAYER_NAME NULL + '' on ≈ 10 % of the layers → LAYER_NO parity
    assert rep["parity_name_unreadable"] == truth["layer_name_unreadable"] and rep["parity_name_disagrees"] == 0


@needs_db
def test_layers_keep_grade_and_three_margins_only(loaded):
    raws, _, _, _ = loaded
    r = raws[0]
    assert set(r.extra) == {"db_index", "time_utc", "margin", "w_margin", "l_margin"} and r.grade is not None
    assert (r.time - r.extra["time_utc"] == np.timedelta64(9, "h")).all()


@needs_db
def test_restart_short_bar_and_still_stacking_become_ng_segments(loaded):
    raws, _, _, _ = loaded
    segs = [s for r in raws for s in segments.split(r)]
    restarted = [s for s in segs if s.equip == "SEQ4" and s.bar_no == 3 and s.roll.endswith("20261102T0800")]
    assert [s.status for s in restarted] == ["ng", "valid"]
    short = [s for s in segs if s.flags.get("short_of_total")]
    assert sorted((s.equip, s.flags["short_of_total"][0]) for s in short) == [("SEQ5", 87), ("SEQ6", 64)]
    assert all(s.status == "ng" and s.label.endswith("-미완") for s in short)
    assert all(s.roll and s.src["source"] == "db" for s in segs)


@needs_db
def test_roll_complete_keeps_whole_rolls_touching_the_period():
    site, truth = seeded()
    w = truth["window_day2"]
    f = query.Filter(datetime.fromisoformat(w["from"]), datetime.fromisoformat(w["to"]))
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    names, rows = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    raws, rep = normalize.normalize(names, rows, "test", f)
    got = sorted({(r.equip, r.roll.split("@")[0], r.roll.split("@")[1]) for r in raws})
    want = sorted((k.split("|")[0], k.split("|")[1], datetime.fromisoformat(k.split("|")[2]).strftime("%Y%m%dT%H%M"))
                  for k in w["rolls_complete"])
    # step 2 reads only the instance windows: other days of the same Roll value are never read
    assert got == want and rep["dropped_outside_period"] == 0
    across = [r for r in raws if r.equip == "SEQ4" and r.roll.startswith("2@")]
    assert sorted(r.bar_no for r in across) == [1, 2, 3, 4, 5, 6]  # from bar 1 although it began on day 1


@needs_db
def test_still_stacking_window_is_a_setting(loaded):
    site, truth = seeded()
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59), boundary="time")
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    names, rows = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    assert len(normalize.normalize(names, rows, "test", f, in_progress_minutes=30)[1]["in_progress"]) == 1
    # a newer row (another equipment, 60 min later) arrives: SEQ6's short last bar is then 60 min old
    ti, ei = names.index("time"), names.index("equip_name")
    newest = max(r[ti] for r in rows)
    later = list(next(r for r in rows if r[ei] == "SEQ4"))
    later[ti] = newest + timedelta(minutes=60)
    for k, v in (("equip_id", 99), ("equip_name", "SEQX"), ("roll", "X"), ("first_layer", 1), ("layer_no", 1),
                 ("bar_no", 1), ("total_layer", 1)):  # a complete one-layer bar of another equipment
        later[names.index(k)] = v
    more = rows + [tuple(later)]
    assert normalize.normalize(names, more, "test", f, in_progress_minutes=30)[1]["in_progress"] == []
    assert len(normalize.normalize(names, more, "test", f, in_progress_minutes=90)[1]["in_progress"]) == 1
