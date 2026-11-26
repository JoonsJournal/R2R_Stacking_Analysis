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
