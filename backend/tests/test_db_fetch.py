"""Download (barshape/dbsource/fetch.py + pool.py): PK range read with 1 / 2 / 3 pooled connections gives
the same rows, 4 connections are refused, a failing page is retried on a fresh connection (3 times),
per-equipment seek = range read, every statement NOLOCK, pings and pages reuse pooled logins."""

from __future__ import annotations

import json
from datetime import datetime

import pymssql
import pytest

from barshape.dbsource import errors, fetch, pool, query, sites
from dbtest import needs_db, seeded, site_yaml

pytestmark = needs_db
F = query.Filter(datetime(2026, 11, 2), datetime(2026, 11, 4, 23, 59, 59))


@pytest.fixture
def sp():
    site, truth = seeded()
    p = pool.for_site("fetch-test", site.target)
    yield site, truth, p
    p.close()


def _preview(p, site, f=F):
    with p.cursor() as cur:
        return query.preview(cur, site, f)


@pytest.mark.parametrize("k", [1, 2, 3])
def test_parallel_range_read_gives_the_same_rows(sp, k):
    site, truth, p = sp
    pv = _preview(p, site)
    seen = []
    names, rows = fetch.fetch(p, site, F, pv, chunk=700, connections=k, progress=seen.append)
    assert len(rows) == truth["n_rows"] == pv.rows
    idx = [r[names.index("index")] for r in rows]
    assert idx == sorted(idx) and len(set(idx)) == len(idx)  # index order, no duplicates across parts
    assert seen[-1].method.startswith(f"PK 범위 읽기 — 연결 {k}개") and seen[-1].rows == pv.rows


def test_four_connections_are_refused(tmp_path):
    seeded()
    site_yaml(tmp_path)
    d = json.loads((tmp_path / "sites.yaml").read_text(encoding="utf-8"))
    d["sites"]["test"]["download_connections"] = 4
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    with pytest.raises(sites.SiteError, match="1~3 만 허용"):
        sites.load(tmp_path)
    d["sites"]["test"]["download_connections"] = 3
    (tmp_path / "sites.yaml").write_text(json.dumps(d), encoding="utf-8")
    assert sites.load(tmp_path)[0][0].connections == 3 and sites.load(tmp_path)[0][0].chunk_rows == 50_000


def test_a_failing_page_is_retried_on_a_fresh_connection(sp, monkeypatch):
    site, truth, p = sp
    pv = _preview(p, site)
    real = p.cursor
    calls = {"n": 0}

    class Flaky:
        def __init__(self, ctx):
            self.ctx = ctx

        def __enter__(self):
            cur = self.ctx.__enter__()
            calls["n"] += 1
            if calls["n"] in (2, 3):  # the 2nd and 3rd page attempts break like a dropped session
                raise pymssql.OperationalError(20006, b"Write to the server failed")
            return cur

        def __exit__(self, *a):
            return self.ctx.__exit__(*a)
    monkeypatch.setattr(p, "cursor", lambda: Flaky(real()))
    names, rows = fetch.fetch(p, site, F, pv, chunk=2000, connections=1)
    assert len(rows) == truth["n_rows"]
    calls["n"] = -100  # every attempt fails from now on → after 3 retries a classified 연결 끊김

    class Dead(Flaky):
        def __enter__(self):
            self.ctx.__enter__()
            raise pymssql.OperationalError(20006, b"Write to the server failed")
    monkeypatch.setattr(p, "cursor", lambda: Dead(real()))
    with pytest.raises(pymssql.OperationalError) as ei:
        fetch.fetch(p, site, F, pv, chunk=2000, connections=1)
    import time
    assert errors.classify(ei.value, "조회·다운로드", time.perf_counter()).kind == "connection"


def test_per_equipment_seek_equals_the_range_read(sp):
    site, _, p = sp
    f = query.Filter(F.t_from, F.t_to, equips=("SEQ5",))
    pv = _preview(p, site, f)
    seen = []
    _, seek = fetch.fetch(p, site, f, pv, n_equips_all=155, progress=seen.append)  # 1 of 155 < 10 % → seek
    assert seen[-1].method.startswith("설비별 seek")
    _, rng = fetch.fetch(p, site, f, pv, n_equips_all=3)  # 1 of 3 → range read
    assert seek == rng and len(seek) == pv.rows > 0
    for sql, _ in (query.range_rows_sql(site, f, 0, 10, 5), query.equip_rows_sql(site, f, "SEQ5", 0, 5)):
        query.assert_nolock(sql)
        assert "[EquipmentId]" not in sql.split("WHERE", 1)[1]  # equipment conditions use EquipmentName


def test_pages_and_pings_reuse_pooled_logins(sp):
    site, _, p = sp
    pv = _preview(p, site)
    fetch.fetch(p, site, F, pv, chunk=500, connections=2)
    before = p.logins
    for _ in range(3):
        assert p.ping()["ok"]
    fetch.fetch(p, site, F, pv, chunk=500, connections=2)
    assert p.logins == before  # no new login for the pings and the second download
