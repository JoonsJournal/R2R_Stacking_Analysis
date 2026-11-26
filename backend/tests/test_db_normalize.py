"""DB rows → RawFile (barshape.dbsource.normalize) against the seeded ground truth: roll instances,
camera layouts and off channels, AB stacking correction, LAYER_NAME reading, NG / still stacking."""

from __future__ import annotations

from datetime import datetime, timedelta

import numpy as np
import pytest

from barshape import segments
from barshape.dbsource import conn, fetch, normalize, query, timing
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
    pieces = normalize.roll_pieces(raws, normalize.gap_minutes())
    assert len(pieces) == len(truth["rolls"])
    assert sum(1 for p in pieces if p[0].equip == "SEQ4" and p[0].roll == "1") == 3  # Roll '1' on three days = three rolls
    assert all(r.roll and "@" not in r.roll for r in raws)  # the bar carries the roll code; the roll id comes later
    by_eq = {e: v["cams"] for e, v in truth["equipments"].items()}
    assert all(r.src["layout"] == by_eq[r.equip] for r in raws)
    assert rep["layouts"] == {4: 24, 5: 15, 6: 12}
    # still stacking is judged against the wall clock (the seed is in the past → none; see the test below)
    assert rep["head_cut"] == [] and rep["in_progress"] == []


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
    from barshape import nominal as _nominal
    for r in raws:
        # rc5: FP stored as in the DB (odd layers low by AB_STACK_Y on Y stacking) with the odd column;
        # the engine removes the stagger as the odd layers' design offset (Nominal.with_ab_stack)
        assert r.src["fp_raw"] and r.extra["odd"].dtype == bool
        ch = r.channels.index(r.active[0])
        odd = r.extra["odd"]
        raw_gap = np.median(r.fp[odd, ch, 1]) - np.median(r.fp[~odd, ch, 1])
        aby = r.src["ab_stack"][1] if r.src["stacking"] == "Y" else 0.0
        assert abs(raw_gap + aby) < 3, (r.name, raw_gap, r.src["stacking"])
        nom = _nominal.Nominal(name="t", a=5000, b=5000, channels={}, extra_xy={}, parity_even=np.zeros(2), parity_odd=np.zeros(2)).with_ab_stack(r.src["stacking"], r.src["ab_stack"])
        fixed = r.fp[:, ch] - nom.parity_offset(r.layer, odd)
        assert abs(np.median(fixed[odd, 1]) - np.median(fixed[~odd, 1])) < 3  # ≈ 0 after the engine's correction
    # unreadable = the bar with LAYER_NAME NULL + '' on ≈ 10 % of the layers → LAYER_NO parity
    assert rep["parity_name_unreadable"] == truth["layer_name_unreadable"] and rep["parity_name_disagrees"] == 0


@needs_db
def test_layers_keep_grade_margins_limits_and_point_rates(loaded):
    """11/7: the design margins (L/W_MARGIN), grade limits (A / B / C), MARGIN and the point rates
    L/W_Margin1~6 are kept per layer (company margin reproduction, ④ layer detail); FIRST_LAYER only kept."""
    raws, _, _, _ = loaded
    r = raws[0]
    assert set(r.extra) == {"db_index", "time_utc", "first_layer", "odd", *normalize.MARGIN_COLUMNS}
    assert r.grade is not None
    # ours next to them are computed per segment by the analysis (dataset.segment_margin, layer_disp)
    assert {"grade_a", "grade_b", "grade_c", "l_margin1", "w_margin6"} <= set(r.extra)
    assert (r.time - r.extra["time_utc"] == np.timedelta64(9, "h")).all()


@needs_db
def test_restart_short_bar_and_still_stacking_become_ng_segments(loaded):
    raws, _, _, _ = loaded
    segs = [s for r in raws for s in segments.split(r)]
    restarted = [s for s in segs if s.equip == "SEQ4" and s.bar_no == 3 and s.roll == "1" and str(s.file_ts).startswith("2026-11-02")]
    assert [s.status for s in restarted] == ["ng", "valid"]
    short = [s for s in segs if s.flags.get("short_of_total")]
    assert sorted((s.equip, s.flags["short_of_total"][0]) for s in short) == [("SEQ5", 87), ("SEQ6", 64)]
    assert all(s.status == "ng" and s.label.endswith("-미완") for s in short)
    assert all(s.roll and s.src["source"] == "db" for s in segs)


@needs_db
def test_roll_complete_keeps_whole_rolls_touching_the_period():
    site, truth = seeded()
    w = truth["window_day2"]
    f = query.Filter(datetime.fromisoformat(w["from"]), datetime.fromisoformat(w["to"]), boundary="roll_complete")
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    names, rows = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    raws, rep = normalize.normalize(names, rows, "test", f)
    pieces = normalize.roll_pieces(raws, normalize.gap_minutes())
    got = sorted((p[0].equip, p[0].roll, f"{min(r.time.min() for r in p).astype('datetime64[m]').item():%Y%m%dT%H%M}")
                 for p in pieces)
    want = sorted((k.split("|")[0], k.split("|")[1], datetime.fromisoformat(k.split("|")[2]).strftime("%Y%m%dT%H%M"))
                  for k in w["rolls_complete"])
    # one seek per (equipment, roll code) finds the pieces touching the period: other days are not read
    assert got == want and rep["dropped_outside_period"] == 0
    across = [r for r in raws if r.equip == "SEQ4" and r.roll == "2"]
    assert sorted(r.bar_no for r in across) == [1, 2, 3, 4, 5, 6]  # from bar 1 although it began on day 1


@needs_db
def test_still_stacking_is_judged_against_the_site_wall_clock(loaded):
    """Still stacking = the roll's last layer is newer than now − roll_in_progress_minutes (20 by
    default: the DB shows rows up to 15 min late); 'now' is the site wall clock, injected here."""
    site, truth = seeded()
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59), boundary="time")
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    names, rows = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    newest = max(r[names.index("time")] for r in rows)  # SEQ6 roll 23, its last bar stops at layer 64
    assert timing.in_progress_minutes() == 20
    for now, minutes, n in ((newest + timedelta(minutes=10), None, 1), (newest + timedelta(minutes=19), None, 1),
                            (newest + timedelta(minutes=21), None, 0), (newest + timedelta(minutes=30), 40, 1)):
        got = normalize.normalize(names, rows, "test", f, in_progress_minutes=minutes, now=now)[1]["in_progress"]
        assert len(got) == n, (now, minutes, got)
        assert all(g.startswith("SEQ6 23@") for g in got)
    # without an injected clock (today is long after the seed): nothing is still stacking
    assert normalize.normalize(names, rows, "test", f)[1]["in_progress"] == []


def test_site_time_zone_conversion():
    """time_utc = Time read in the site time zone (OccurredAtUtc is not UTC and is not read)."""
    df = normalize.frame(["time"] + [k for k in ("equip_id", "equip_name", "roll", "bar_no", "layer_no", "total_layer",
                                                  "first_layer", "index")],
                         [(datetime(2026, 11, 1, 0, 30), 1, "E", "R", 1, 1, 1, 0, 1),
                          (datetime(2026, 12, 31, 23, 59), 1, "E", "R", 1, 2, 1, 0, 2)], tz="Asia/Seoul")
    assert list(df["time_utc"]) == [datetime(2026, 10, 31, 15, 30), datetime(2026, 12, 31, 14, 59)]
    ph = normalize.frame(["time", "equip_id", "equip_name", "roll", "bar_no", "layer_no", "total_layer", "first_layer", "index"],
                         [(datetime(2026, 11, 1, 0, 30), 1, "E", "R", 1, 1, 1, 0, 1)], tz="Asia/Manila")
    assert ph["time_utc"].iloc[0] == datetime(2026, 10, 31, 16, 30)


def test_null_grade_and_values_do_not_break_the_bar():
    """Company-scale data has GRADE NULL on some layers: the bar still builds and hashes ("" for a missing grade)."""
    import pandas as pd
    rows = []
    for k in range(1, 31):
        r = {"index": k, "equip_id": 1, "equip_name": "E", "model": "M", "time": datetime(2026, 11, 5, 8) + timedelta(seconds=10 * k),
             "roll": "R", "bar_no": 1, "layer_no": k, "layer_name": "", "first_layer": 0, "total_layer": 30,
             "ab_stack_x": 0, "ab_stack_y": 0, "grade": None if k % 3 == 0 else 1}
        for i in range(1, 7):
            r[f"fp{i}_dx"], r[f"fp{i}_dy"], r[f"fp{i}_enable"] = (k + i, -k, 1) if i <= 4 else (0, 0, 0)
        rows.append(r)
    df = pd.DataFrame(rows)
    raws, _ = normalize.normalize(list(df.columns), df, "s")
    assert len(raws) == 1 and list(raws[0].grade[:3]) == ["1", "1", ""] and len(raws[0].content_hash) == 64


# ---------------------------------------------------------------- U-133 the dummy layers (review S5-5 · NOTE_1125d §9.1)
def _rows(total: int, nd, layers=None, off=None, name=""):
    """One bar's rows as the site writes them: LAYER_NO 1 … total (dummies 1 … n first), ADDITIONAL_DATUM n on every row
    (None: the column absent); `off`: original layers where FP4 is off."""
    import pandas as pd
    rows = []
    for k in (layers or range(1, total + 1)):
        r = {"index": k, "equip_id": 1, "equip_name": "E", "model": "M", "time": datetime(2026, 11, 26, 8) + timedelta(seconds=10 * k),
             "roll": "R", "bar_no": 1, "layer_no": k, "layer_name": name, "first_layer": 0, "total_layer": total,
             "ab_stack_x": 0, "ab_stack_y": 0, "grade": 1}
        if nd is not None:
            r["additional_datum"] = nd
        for i in range(1, 7):
            on = i <= 4 and not (i == 4 and off and k in off)
            r[f"fp{i}_dx"], r[f"fp{i}_dy"], r[f"fp{i}_enable"] = (k + i, -k, 1) if on else ((k + i, -k, 0) if i == 4 else (0, 0, 0))
        rows.append(r)
    df = pd.DataFrame(rows)
    return list(df.columns), df


def test_dummy_layers_are_split_off_and_the_product_renumbered():
    names, df = _rows(30, 3)
    raws, rep = normalize.normalize(names, df, "s")
    r = raws[0]
    assert list(r.layer) == list(range(1, 28))  # (product layers 4 … 30 → 1 … 27)
    assert r.src["total_layer"] == 27 and r.src["dummy"]["n"] == 3 and r.src["dummy"]["total_layer"] == 30 and r.src["dummy"]["rows"] == 3
    # odd / even from the original number: product layer 1 is the site's layer 4 — even (an odd n does not turn it over)
    assert [bool(x) for x in r.extra["odd"][:4]] == [False, True, False, True]
    assert r.extra["odd"].dtype == bool and len(r.extra["odd"]) == 27  # (never NaN · one per product layer)
    assert rep["dummy_bars"] == 1 and rep["dummy_rows"] == 3 and rep["dummy_only"] == 0
    # the product's layer count matches the carried TOTAL — the bar is not "미완" for its dummies (B2)
    assert len(r.layer) == r.src["total_layer"]


def test_no_column_null_or_zero_is_no_dummy():
    for nd in (None, 0, float("nan")):
        names, df = _rows(20, nd)
        r = normalize.normalize(names, df, "s")[0][0]
        assert list(r.layer) == list(range(1, 21)) and r.src["total_layer"] == 20 and "dummy" not in r.src, nd


def test_a_piece_of_dummies_only_and_camera_off_layers_renumbered():
    names, df = _rows(30, 5, layers=range(1, 4))  # (a restart while the dummies were stacked)
    raws, rep = normalize.normalize(names, df, "s")
    assert raws == [] and rep["dummy_only"] == 1
    names, df = _rows(30, 5, off={8, 9, 10})
    r = normalize.normalize(names, df, "s")[0][0]
    assert r.src["cam_off_layers"] == {"FP4": [3, 4, 5]} and not {3, 4, 5} & set(int(x) for x in r.layer)


def test_null_is_unknown_not_no_dummy():
    """review S5-13 §3 · the user 11/26: 0 = no dummy · n = n · NULL = written before the column — unknown (computed as n 0,
    counted and marked apart); a table without the column marks nothing (it was not read)."""
    for nd, unknown in (("NULL", True), (float("nan"), True), (0, False), (3, False)):
        names, df = _rows(30, 0 if nd == "NULL" else nd)
        if nd == "NULL":
            df["additional_datum"] = None  # (the column read · every row NULL — as the DB gives it)
        raws, rep = normalize.normalize(names, df, "s")
        assert bool(raws[0].src.get("dummy_unknown")) is unknown and rep["dummy_unknown"] == int(unknown), nd
    names, df = _rows(30, 0)
    raws, rep = normalize.normalize([c for c in names if c != "additional_datum"], df.drop(columns=["additional_datum"]), "s")
    assert "dummy_unknown" not in raws[0].src and rep["dummy_unknown"] == 0


def _staggered(m: int, n_product: int = 110, restart_at: int | None = None, nd="NULL"):
    """A bar as the DB gives it with AB stacking in Y (odd layers S lower) and m dummies first (between the places);
    `restart_at`: a first piece stopped after that many layers, then the whole bar again from 1."""
    import numpy as np
    import pandas as pd
    import test_dummy_guess as tg
    pieces = []
    if restart_at:
        lay, fp, en = tg._bar(m, n_product=n_product)
        pieces.append((lay[:restart_at], fp[:restart_at], en[:restart_at]))
    pieces.append(tg._bar(m, n_product=n_product, seed=3))
    rows, t, idx = [], datetime(2026, 11, 26, 8), 0
    for lay, fp, en in pieces:
        for k in range(len(lay)):
            idx += 1
            r = {"index": idx, "equip_id": 1, "equip_name": "E", "model": "M", "time": t + timedelta(seconds=10 * idx), "roll": "R",
                 "bar_no": 1, "layer_no": int(lay[k]), "layer_name": "", "first_layer": 0, "total_layer": m + n_product,
                 "ab_stack_x": 0, "ab_stack_y": int(tg.S), "grade": 1, "additional_datum": None if nd == "NULL" else nd}
            for i in range(1, 7):
                on = i <= 4
                r[f"fp{i}_dx"], r[f"fp{i}_dy"], r[f"fp{i}_enable"] = (int(round(fp[k, i - 1, 0])), int(round(fp[k, i - 1, 1])), 1) if on else (0, 0, 0)
            rows.append(r)
    df = pd.DataFrame(rows)
    return list(df.columns), df


def test_null_bar_dummies_guessed_and_split_as_recorded_ones():
    """U-135 (S5_U135_걸음0 §4 · §7 #4): a NULL bar whose start does not alternate — the guessed m split off in every piece
    as U-133 does (product layers renumbered · TOTAL − m · odd / even by the original number) · marked estimated · counted
    apart from the recorded dummies · not 'unknown'."""
    names, df = _staggered(5, restart_at=12)
    raws, rep = normalize.normalize(names, df, "s")
    r = raws[0]
    assert r.src["dummy"]["n"] == 5 and r.src["dummy"]["estimated"] is True and r.src["dummy"]["g_after"] < 50 <= r.src["dummy"]["g_before"]
    assert "dummy_unknown" not in r.src and r.src["total_layer"] == 110
    assert list(r.layer) == [*range(1, 8), *range(1, 111)]  # (the early piece's 6 … 12 → 1 … 7 · the whole one's 6 … 115 → 1 … 110)
    assert [bool(x) for x in r.extra["odd"][7:11]] == [False, True, False, True]  # (product layer 1 = the site's 6 — even)
    assert (rep["dummy_estimated"], rep["dummy_estimated_rows"], rep["dummy_bars"], rep["dummy_unknown"]) == (1, 10, 0, 0)


def test_recorded_dummies_are_not_guessed_over():
    """A recorded n (and a recorded 0) is taken as it is — the guess never replaces it."""
    for nd, want in ((3, 3), (0, None)):
        names, df = _staggered(5, nd=nd)
        raws, rep = normalize.normalize(names, df, "s")
        assert (raws[0].src.get("dummy") or {}).get("n") == want and rep["dummy_estimated"] == 0, nd
