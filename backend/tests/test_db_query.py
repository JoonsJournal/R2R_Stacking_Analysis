"""SQL generation (NOLOCK on every table, named columns, filters, boundary options) and key-set
fetching against the seeded test server."""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest

from barshape.dbsource import conn, fetch, query, sites
from dbtest import needs_db, seeded

SITE = sites.Site(id="s", name="s", country="KR", tz="Asia/Seoul", target=conn.Target(host="h"))
F = query.Filter(t_from=datetime(2026, 11, 3), t_to=datetime(2026, 11, 3, 23, 59, 59), equips=("SEQ4", "SEQ5"),
                 models=("MODEL", "50%_x"))


def test_every_generated_statement_reads_with_nolock_and_names_its_columns():
    pairs = [(4, "1"), (5, "R-011")]
    stmts = [query.rolls_sql(SITE, F)[0], query.count_sql(SITE, F, pairs)[0], query.rows_sql(SITE, F, pairs, 0, 100)[0],
             query.catalog_sql(SITE, datetime(2026, 11, 1))[0],
             query.rows_sql(SITE, query.Filter(F.t_from, F.t_to, boundary="time"), None, 0, 100)[0]]
    for sql in stmts:
        query.assert_nolock(sql)
        assert "*" not in sql.replace("COUNT(*)", "")
        assert "[log].[BarsData] WITH (NOLOCK)" in sql
    rows = query.rows_sql(SITE, F, pairs, 0, 100)[0]
    assert "[FP6_ENABLE]" in rows and "[Model]" in rows and rows.rstrip().endswith("ORDER BY [BarsDataIndex]")


def test_nolock_guard_refuses_bad_statements():
    for bad in ("SELECT a FROM [log].[BarsData] WHERE 1=1", "SELECT a FROM x WITH (NOLOCK) JOIN y ON 1=1",
                "DELETE FROM [log].[BarsData] WITH (NOLOCK)", "UPDATE t SET a = 1"):
        with pytest.raises(ValueError):
            query.assert_nolock(bad)


def test_filters_and_like_escaping():
    sql, params = query.rolls_sql(SITE, F)
    assert "[EquipmentName] IN (%s, %s)" in sql and sql.count("[Model] LIKE %s") == 2
    assert params[2:] == ["SEQ4", "SEQ5", "%MODEL%", "%50[%][_]x%"]
    t0, t1 = query.window(F)
    assert t0 == F.t_from - timedelta(days=3) and t1 == F.t_to + timedelta(days=3)
    assert query.window(query.Filter(F.t_from, F.t_to, boundary="time")) == (F.t_from, F.t_to)
    with pytest.raises(ValueError):
        query.Filter(F.t_to, F.t_from)
    with pytest.raises(ValueError):
        query.Filter(F.t_from, F.t_to, boundary="nope")
    assert query.ident("a]b.c") == "[a]]b].[c]"


@needs_db
def test_roll_complete_reads_whole_rolls_and_time_cuts():
    site, truth = seeded()
    w = truth["window_day2"]
    f = query.Filter(datetime.fromisoformat(w["from"]), datetime.fromisoformat(w["to"]))
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    pv = query.preview(cur, site, f)
    names, rows = fetch.fetch(cur, site, f, pv, chunk=500)
    assert len(rows) == pv.rows and pv.est_bytes > 0
    t = names.index("time")
    assert min(r[t] for r in rows) < f.t_from  # the SEQ4 roll that began on day 1 at 23:10 comes in whole
    eq, roll, first = names.index("equip_name"), names.index("roll"), names.index("first_layer")
    starts = {(r[eq], r[roll]) for r in rows if r[first]}
    assert ("SEQ4", "2") in starts
    cut = query.Filter(f.t_from, f.t_to, boundary="time")
    pv2 = query.preview(cur, site, cut)
    _, rows2 = fetch.fetch(cur, site, cut, pv2)
    assert len(rows2) == pv2.rows < pv.rows and all(f.t_from <= r[t] <= f.t_to for r in rows2)
    c.close()


@needs_db
def test_progress_pages_and_cancel():
    site, truth = seeded()
    f = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59), boundary="time")
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    pv = query.preview(cur, site, f)
    assert pv.rows == truth["n_rows"]
    seen = []
    _, rows = fetch.fetch(cur, site, f, pv, chunk=1000, progress=seen.append)
    assert len(rows) == truth["n_rows"] and len(seen) == -(-truth["n_rows"] // 1000)
    assert [p.rows for p in seen] == sorted(p.rows for p in seen) and seen[-1].rows == pv.rows and seen[0].eta_s
    idx = rows and [r[0] for r in rows]
    assert idx == sorted(idx) and len(set(idx)) == len(idx)  # key-set paging: no row twice
    with pytest.raises(InterruptedError):
        fetch.fetch(cur, site, f, pv, chunk=1000, cancelled=lambda: True)
    c.close()
