"""Optional columns (barshape/dbsource/columns.py — U-133 ADDITIONAL_DATUM · review S5-5 B1): a column a site's table may
lack is read only where it was seen — not known → not in the SELECT (a table without it is read as before); seen →
read; what was seen is kept per site across restarts. Live: the seeded table (it has the column — NULL) and a copy of it
without the column, both read."""

from __future__ import annotations

import dataclasses
from datetime import datetime

import pymssql
import pytest

from barshape.dbsource import columns, pool, query, schema
from barshape.dbsource.sites import DEFAULT_COLUMNS, Site
from barshape.dbsource.conn import Target
from dbtest import needs_db, seeded

F = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59))


def _site(sid: str, **kw) -> Site:
    return Site(id=sid, name=sid, country="KR", tz="Asia/Seoul", target=Target(host="h", port=1, database="d", user="u"), **kw)


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    monkeypatch.setattr(columns, "_seen", {})
    monkeypatch.setattr(columns, "_file", None)


def test_not_known_is_not_read_and_seen_is():
    s = _site("a")
    assert "additional_datum" in schema.OPTIONAL and "additional_datum" in s.columns
    assert "ADDITIONAL_DATUM" not in [c for _, c in query.select_columns(s)]
    assert columns.remember("a", {"additional_datum"}) is True and columns.remember("a", {"additional_datum"}) is False
    assert ("additional_datum", "ADDITIONAL_DATUM") in query.select_columns(s)
    assert "ADDITIONAL_DATUM" not in [c for _, c in query.select_columns(_site("b"))]  # (per site)


def test_found_follows_the_sites_mapping_and_ignores_case():
    s = _site("a")
    assert columns.found(s, ["BarsDataIndex", "additional_datum"]) == {"additional_datum"}
    renamed = dataclasses.replace(s, columns={**DEFAULT_COLUMNS, "additional_datum": dataclasses.replace(DEFAULT_COLUMNS["additional_datum"], name="DUMMY_N")})
    assert columns.found(renamed, ["ADDITIONAL_DATUM"]) == frozenset() and columns.found(renamed, ["dummy_n"]) == {"additional_datum"}


def test_kept_across_restarts_and_a_broken_file_is_ignored(tmp_path):
    f = tmp_path / "site_columns.json"
    columns.use_file(f)
    columns.remember("a", {"additional_datum", "not_optional"})
    columns._seen.clear()
    columns.use_file(f)
    assert columns.present("a") == {"additional_datum"} and columns.known("a") and not columns.known("b")
    f.write_text("{not json", encoding="utf-8")
    columns._seen.clear()
    columns.use_file(f)
    assert not columns.known("a")


class _Cur:
    def __init__(self, names):
        self.names, self.sql = names, None

    def execute(self, sql, params=()):
        self.sql = (sql, list(params))

    def fetchall(self):
        return [(n,) for n in self.names]


def test_probe_asks_the_tables_columns_only():
    s = _site("a", table="log.BarsData")
    cur = _Cur(["BarsDataIndex", "ADDITIONAL_DATUM"])
    assert columns.probe(s, cur) == {"ADDITIONAL_DATUM": True} and columns.present("a") == {"additional_datum"}
    assert "INFORMATION_SCHEMA.COLUMNS" in cur.sql[0] and cur.sql[1] == ["log", "BarsData"]
    assert columns.probe(s, _Cur(["BarsDataIndex"])) == {"ADDITIONAL_DATUM": False} and columns.present("a") == frozenset()


@needs_db
def test_live_a_table_with_and_without_the_column():
    site, truth = seeded()
    p = pool.for_site("columns-test", site.target)
    try:
        with p.cursor() as cur:  # a copy of the seeded table without the column (an older table · another site)
            cur.execute("IF OBJECT_ID('log.BarsNoAD') IS NOT NULL DROP TABLE log.BarsNoAD")
            cur.execute("SELECT * INTO log.BarsNoAD FROM log.BarsData")
            cur.execute("ALTER TABLE log.BarsNoAD DROP COLUMN ADDITIONAL_DATUM")
        old = dataclasses.replace(site, id="columns-old", table="log.BarsNoAD")
        with p.cursor() as cur:
            assert columns.probe(site, cur) == {"ADDITIONAL_DATUM": True}
            assert columns.probe(old, cur) == {"ADDITIONAL_DATUM": False}
            pv_new, pv_old = query.preview(cur, site, F), query.preview(cur, old, F)
        assert pv_new.rows == pv_old.rows == truth["n_rows"]
        with p.cursor() as cur:  # the rows themselves: the old table read without naming the column (it would fail)
            for s, has in ((site, True), (old, False)):
                sql, params = query.range_rows_sql(s, F, 0, 10**12, 50)
                cur.execute(sql, params)
                rows = cur.fetchall()
                assert len(rows) == 50 and ("additional_datum" in [k for k, _ in query.select_columns(s)]) is has
        with p.cursor() as cur, pytest.raises(pymssql.Error):  # (what B1 prevents: naming it on the old table)
            cur.execute("SELECT TOP 1 ADDITIONAL_DATUM FROM log.BarsNoAD")
    finally:
        with p.cursor() as cur:
            cur.execute("IF OBJECT_ID('log.BarsNoAD') IS NOT NULL DROP TABLE log.BarsNoAD")
        p.close()
