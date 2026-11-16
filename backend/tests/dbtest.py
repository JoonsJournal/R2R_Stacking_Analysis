"""Shared helpers for the DB-source tests: the seeded test SQL Server as a Site (make db-up, the
seed is (re)loaded once per test session)."""

from __future__ import annotations

import importlib.util
import json
import sys
from functools import lru_cache
from pathlib import Path

import pytest

from barshape.dbsource import conn, sites
from test_db_conn import CAFILE, HOST, PORT, _password, _up

ROOT = Path(__file__).resolve().parents[2]
needs_db = pytest.mark.skipif(not (_up() and _password()), reason="test SQL Server not running (make db-up)")


def seed_module():
    spec = importlib.util.spec_from_file_location("seed_mssql", ROOT / "scripts" / "seed_mssql.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


@lru_cache(maxsize=1)
def seeded() -> tuple[sites.Site, dict]:
    """(Site with password, ground truth) of a freshly seeded R2R_TEST.log.BarsData."""
    mod = seed_module()
    rows, truth = mod.generate()
    mod.seed(rows, HOST, PORT)
    t = conn.Target(host=HOST, port=PORT, database=mod.DATABASE, user="sa", password=_password(),
                    cafile=CAFILE if Path(CAFILE).exists() else None, validate_host=False)
    return sites.Site(id="test", name="테스트", country="KR", tz="Asia/Seoul", target=t, has_password=True), truth


def site_yaml(config_dir: Path) -> None:
    """config/sites.yaml for the seeded server (password through R2R_DB_PW_TEST), its row cache keeping the seed's days."""
    s, _ = seeded()
    (config_dir / "sites.yaml").write_text(json.dumps({"default_site": "test", "sites": {"test": {
        "name": s.name, "country": "KR", "tz": "Asia/Seoul", "host": HOST, "port": PORT, "database": s.target.database,
        "user": "sa", "cafile": s.target.cafile, "validate_host": False,
        # the seed's days are fixed (2026-11-02 … 04): a row cache that keeps 14 days (the default) would drop them as the
        # calendar moves on — the tests' cache keeps them (found 11/16: test_cache failed from that morning)
        "cache": {"enabled": True, "days": 36500}}}}), encoding="utf-8")
