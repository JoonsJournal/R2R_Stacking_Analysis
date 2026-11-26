"""U-133 (review S5-11 §3 (나) ①): dummy bars on a real SQL Server — their own table (log.BarsData_dummy; the seed and the
874 stay as they are): the optional column found and read, the dummy layers split off in every piece, the product renumbered,
TOTAL − n (no bar "미완" for its dummies), odd / even from the site's number, restarts (after the dummies · inside them),
NULL / 0 = no dummy."""

from __future__ import annotations

import dataclasses
from datetime import datetime

from barshape import segments
from barshape.dbsource import columns, conn, fetch, normalize, query
from dbtest import needs_db, seed_module, seeded
from test_db_conn import HOST, PORT


@needs_db
def test_dummy_bars_from_the_db():
    mod = seed_module()
    rows, truth = mod.generate_dummy()
    mod.seed(rows, HOST, PORT, mod.DUMMY_TABLE)
    site = dataclasses.replace(seeded()[0], id="test_dummy", table=mod.DUMMY_TABLE)
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    sql, args = columns.probe_sql(site)
    cur.execute(sql, tuple(args))
    columns.remember(site.id, columns.found(site, [r[0] for r in cur.fetchall()]))
    assert "additional_datum" in columns.present(site.id)  # (the optional column found in this table)
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59), boundary="time")
    names, got = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    assert "additional_datum" in names
    raws, rep = normalize.normalize(names, got, site.id, f)
    want = {(r["roll"], b["bar_no"]): (b["dummy"] or 0, b["runs"]) for r in truth["rolls"] for b in r["bars"]}
    by = {(r.roll, r.bar_no): r for r in raws}
    for key, (n, runs) in want.items():
        r = by[key]
        # the dummies left out of every run (a restart: LAYER_NO goes back to 1 — the segments split it below), the product
        # renumbered from 1 in each run; a run aborted inside the dummies leaves nothing
        assert list(r.layer) == [k for run in runs if run > n for k in range(1, run - n + 1)], (key, n, runs)
        assert r.src["total_layer"] == mod.N_LAYERS - n and (r.src.get("dummy") or {}).get("n", 0) == n
        assert bool(r.extra["odd"][0]) == ((n + 1) % 2 == 1), (key, n)  # (odd / even from the site's number n + 1)
    assert rep["additional_datum_read"] is True and rep["dummy_bars"] == sum(1 for n, _ in want.values() if n)
    assert rep["dummy_unknown"] == 1 and by[("D1", 6)].src.get("dummy_unknown") is True  # (D1 bar 6: NULL — unknown, not "no dummy")
    # the segments: a full bar with dummies is valid (not "미완" — TOTAL − n), a restart after the dummies is ng + valid,
    # one inside the dummies is a single valid bar
    segs = {}
    for r in raws:
        segs.setdefault((r.roll, r.bar_no), []).extend(x.status for x in segments.split(r))
    assert segs[("D1", 3)] == ["valid"] and segs[("D2", 1)] == ["valid"]  # (n 5)
    assert segs[("D3", 4)] == ["ng", "valid"] and segs[("D3", 2)] == ["valid"]
    assert all(st == ["valid"] for k, st in segs.items() if k not in (("D3", 4),)), segs


@needs_db
def test_null_dummy_bars_guessed_from_the_db():
    """U-135 (review S5-14a §2 ②): the same dummy bars with ADDITIONAL_DATUM NULL on every row (log.BarsData_dummy_null) —
    the dummies guessed from the FP and split as recorded ones (every piece · product renumbered · TOTAL − m · odd / even by
    the site's number), marked estimated. The seed stacks the dummies at the even place, so the last of an even n reads as
    the product's first (the measuring's limit — tests/test_dummy_guess): m = n − 1 for an even n · n for an odd n; n 0 —
    from layer 1 it alternates: not split, 'unknown' with that reason."""
    mod = seed_module()
    rows, truth = mod.generate_dummy(null=True)
    mod.seed(rows, HOST, PORT, mod.DUMMY_NULL_TABLE)
    site = dataclasses.replace(seeded()[0], id="test_dummy_null", table=mod.DUMMY_NULL_TABLE)
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    sql, args = columns.probe_sql(site)
    cur.execute(sql, tuple(args))
    columns.remember(site.id, columns.found(site, [r[0] for r in cur.fetchall()]))
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59), boundary="time")
    names, got = fetch.fetch(cur, site, f, query.preview(cur, site, f))
    c.close()
    col = [r[names.index("additional_datum")] for r in got] if isinstance(got, list) else list(got["additional_datum"])
    assert col and all(v is None or v != v for v in col)  # (the column read · NULL on every row)
    raws, rep = normalize.normalize(names, got, site.id, f)
    want = {(r["roll"], b["bar_no"]): (b["dummy"] or 0, b["runs"]) for r in truth["rolls"] for b in r["bars"]}
    by = {(r.roll, r.bar_no): r for r in raws}
    n_est = 0
    for key, (n, runs) in want.items():
        r = by[key]
        m = n - 1 if n and n % 2 == 0 else n
        if m:
            n_est += 1
            assert (r.src["dummy"]["n"], r.src["dummy"]["estimated"], r.src.get("dummy_unknown")) == (m, True, None), (key, n, r.src.get("dummy"))
            assert r.src["total_layer"] == 120 - m, key
            assert list(r.layer) == [k for run in runs if run > m for k in range(1, run - m + 1)], (key, n, runs)
            assert bool(r.extra["odd"][0]) == ((m + 1) % 2 == 1), key  # (the product's first is the site's m + 1)
        else:
            assert "dummy" not in r.src and r.src["dummy_unknown"] is True and r.src["dummy_why"] == "alternates", (key, r.src)
    assert rep["dummy_estimated"] == n_est and rep["dummy_bars"] == 0 and rep["dummy_estimate_unconfirmed"] == 0


@needs_db
def test_the_seed_with_a_null_column_splits_nothing():
    """U-135 (review S5-14a §2 ①): the seed with ADDITIONAL_DATUM there and NULL on every row (log.BarsData_null) gives the
    same bars as the seed read without the column — nothing guessed, every layer the same; only 'unknown' said."""
    mod = seed_module()
    rows, _ = mod.generate_null()
    mod.seed(rows, HOST, PORT, mod.NULL_TABLE)
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59), boundary="time")
    out = {}
    for tid, table, drop in (("test_null", mod.NULL_TABLE, False), ("test_nocol", mod.NULL_TABLE, True)):
        site = dataclasses.replace(seeded()[0], id=tid, table=table)
        c, _ = conn.connect(site.target)
        cur = c.cursor()
        sql, args = columns.probe_sql(site)
        cur.execute(sql, tuple(args))
        found = [r[0] for r in cur.fetchall()]
        columns.remember(site.id, columns.found(site, [x for x in found if not (drop and x.upper() == "ADDITIONAL_DATUM")]))
        names, got = fetch.fetch(cur, site, f, query.preview(cur, site, f))
        c.close()
        out[tid] = normalize.normalize(names, got, site.id, f)
    (a, ra), (b, rb) = out["test_null"], out["test_nocol"]
    assert ra["dummy_estimated"] == 0 and ra["dummy_unknown"] == len(a) and rb["dummy_unknown"] == 0
    assert [(x.roll, x.bar_no, list(x.layer)) for x in a] == [(x.roll, x.bar_no, list(x.layer)) for x in b]
    for x, y in zip(a, b):
        assert (x.fp == y.fp).all() if hasattr(x, "fp") else True
        sa = {k: v for k, v in x.src.items() if k not in ("dummy_unknown", "dummy_why", "site")}
        assert sa == {k: v for k, v in y.src.items() if k != "site"} and x.src["dummy_unknown"] is True
