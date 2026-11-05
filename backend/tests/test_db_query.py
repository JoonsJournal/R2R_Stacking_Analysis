"""SQL generation (NOLOCK on every table, named columns, filters, boundary options) and key-set
fetching against the seeded test server."""

from __future__ import annotations

import dataclasses
from datetime import datetime, timedelta

import pytest

from barshape.dbsource import conn, fetch, query, sites
from dbtest import HOST, PORT, needs_db, seed_module, seeded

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
    assert pv.rows == truth["n_rows"] and pv.n_rolls == len(truth["rolls"])  # roll instances, not Roll values
    seen = []
    _, rows = fetch.fetch(cur, site, f, pv, chunk=1000, progress=seen.append)
    assert len(rows) == truth["n_rows"] and len(seen) == -(-truth["n_rows"] // 1000)
    assert [p.rows for p in seen] == sorted(p.rows for p in seen) and seen[-1].rows == pv.rows and seen[0].eta_s
    idx = rows and [r[0] for r in rows]
    assert idx == sorted(idx) and len(set(idx)) == len(idx)  # key-set paging: no row twice
    with pytest.raises(InterruptedError):
        fetch.fetch(cur, site, f, pv, chunk=1000, cancelled=lambda: True)
    c.close()


def test_roll_count_adds_one_continued_roll_per_equipment():
    t = datetime(2026, 11, 3)
    m = timedelta(minutes=1)
    # (equip, roll, starts in period, MIN(Time), first start) — each equipment begins the period mid-roll
    rows = [(e, f"M{e}1", 0, t, None) for e in (4, 5, 6)] + [(e, f"M{e}2", 1, t + 60 * m, t + 60 * m) for e in (4, 5, 6)]
    assert query.rolls_in_period(rows) == 3 + 3
    # a Roll value seen twice on one equipment (two instances) and no continuation
    assert query.rolls_in_period([(4, "1", 2, t, t)]) == 2
    # one equipment continuing two pairs still counts one continued roll (its first row in the period)
    assert query.rolls_in_period([(4, "a", 0, t, None), (4, "b", 1, t + m, t + 2 * m)]) == 1 + 1


@needs_db
def test_preview_counts_rolls_across_midnight_on_every_equipment():
    site, _ = seeded()
    mod = seed_module()
    rows, truth = mod.generate(mod.plan_midnight(), special=False)
    mod.seed(rows, HOST, PORT, mod.MIDNIGHT_TABLE)
    site = dataclasses.replace(site, table=mod.MIDNIGHT_TABLE)
    day2 = datetime(2026, 11, 3)
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    for boundary in ("roll_complete", "time"):
        pv = query.preview(cur, site, query.Filter(day2, day2 + timedelta(days=1) - timedelta(seconds=1), boundary=boundary))
        starts = sum(1 for r in truth["rolls"] if datetime.fromisoformat(r["first_time"]) >= day2)
        assert pv.n_rolls == starts + 3 == len(truth["rolls"]) and pv.n_equips == 3
    c.close()


@needs_db
@pytest.mark.parametrize("day", [2, 3, 4])
def test_roll_complete_reads_only_the_touching_instances(day):
    """Preview rows = rows of the roll instances touching the day (no other day of a repeated Roll
    value), and every row fetched ends up in a bar."""
    from barshape.dbsource import normalize
    site, truth = seeded()
    t0 = datetime(2026, 11, day)
    f = query.Filter(t0, t0 + timedelta(days=1) - timedelta(seconds=1))
    touching = [r for r in truth["rolls"] if datetime.fromisoformat(r["first_time"]) <= f.t_to
                and datetime.fromisoformat(r["last_time"]) >= f.t_from]
    want_rows = sum(sum(b["runs"]) for r in touching for b in r["bars"])
    c, _ = conn.connect(site.target)
    cur = c.cursor()
    pv = query.preview(cur, site, f)
    names, rows = fetch.fetch(cur, site, f, pv)
    c.close()
    assert pv.rows == len(rows) == want_rows and pv.n_rolls == len(touching) == len(pv.pairs)
    assert pv.est_bytes == want_rows * query.row_bytes(site)
    raws, rep = normalize.normalize(names, rows, "test", f)
    assert rep["dropped_outside_period"] == 0 and len(raws) == sum(len(r["bars"]) for r in touching)
