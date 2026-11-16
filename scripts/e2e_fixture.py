"""Build the small, fixed dataset the Playwright e2e tests run against (frontend/e2e).

Equipment E2E, product P1, stacker_fpvalue_v1 format, naive local times; every roll numbers its
bars from 1 (the bar-1 roll rule):
  R1  2026-10-23 08:00 + 12 min × 6 bars   (bar 3 restarted once → 1 NG segment)
  R2  2026-10-23 11:00 + 12 min × 6 bars
  R3  2026-10-24 08:00 + 12 min × 6 bars
plus a second dataset 'e2e-b' (equipment E2F, product P2, 4 bars) for the per-viewer tests; 'e2e'
is the first-visit default.
Usage: uv run python ../scripts/e2e_fixture.py <datasets_dir>   (run from backend/)
"""

from __future__ import annotations

import shutil
import sys
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "backend" / "tests")]

from barshape import dataset, formats, io  # noqa: E402
from stacker_fixtures import fname, stacker_csv  # noqa: E402

ROLL_STARTS = [datetime(2026, 10, 23, 8), datetime(2026, 10, 23, 11), datetime(2026, 10, 24, 8)]


def raws():
    out = []
    for r, start in enumerate(ROLL_STARTS):
        for i in range(6):
            bar = i + 1
            t = start + timedelta(minutes=12 * i)
            runs = (40, 120) if (r, bar) == (0, 3) else (120,)
            name = fname(equip="E2E", product="P1", ts=t, bar=bar)
            # first layer exactly at the bar start: StackTime of layer 1 = t
            data = stacker_csv(runs=runs, start=t - timedelta(seconds=2), seed=6 * r + bar, dt_s=2.0)
            out.append(formats.read_bytes(name, data, source=name))
    return out


def raws_b():
    out = []
    for i in range(4):
        t = datetime(2026, 10, 25, 9) + timedelta(minutes=12 * i)
        name = fname(equip="E2F", product="P2", ts=t, bar=i + 1)
        out.append(formats.read_bytes(name, stacker_csv(runs=(80,), start=t - timedelta(seconds=2), seed=50 + i, dt_s=2.0),
                                      source=name))
    return out


def main(out_dir: str) -> None:
    root = Path(out_dir)
    shutil.rmtree(root, ignore_errors=True)
    meta = io.load_meta(ROOT / "data" / "meta")
    b = dataset.ingest(dataset.empty("e2e-b", "stacker_fpvalue_v1"), raws_b(), meta, n_workers=1)
    dataset.save(b, root)
    data = dataset.ingest(dataset.empty("e2e", "stacker_fpvalue_v1"), raws(), meta, n_workers=1)
    dataset.save(data, root)
    dataset.Registry(root).activate(data.info["id"])
    print(f"e2e dataset {data.info['id']}: {len(data.bar_features)} segments → {root}")
    db_site(root / "_config")


def db_site(cfg: Path) -> None:
    """sites.yaml for the seeded test SQL Server (make db-up && make db-seed) when it runs; the password
    comes from the environment (R2R_DB_PW_TEST, set by playwright.config.ts from docker/.env)."""
    import json
    import socket
    cfg.mkdir(parents=True, exist_ok=True)
    with socket.socket() as s:
        s.settimeout(0.5)
        if s.connect_ex(("127.0.0.1", 11433)) != 0:
            print("test SQL Server not running — DB e2e skipped")
            return
    ca = ROOT / "docker" / "tls" / "mssql.pem"
    # O10: the e2e sites read their own copy of the seed (pytest re-seeds log.BarsData while an e2e may run)
    import importlib.util
    table = "log.BarsData_e2e_base"
    try:
        spec = importlib.util.spec_from_file_location("seed_mssql", ROOT / "scripts" / "seed_mssql.py")
        seedmod = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = seedmod  # (its dataclasses look their module up)
        spec.loader.exec_module(seedmod)
        table = seedmod.E2E_BASE
        seedmod.e2e_base()
    except (Exception, SystemExit) as e:  # noqa: BLE001 — no seed script / password / server: the DB e2e skip on their own
        print(f"e2e base table not seeded ({type(e).__name__}) — DB e2e may fail")
    base = {"name": "테스트DB", "country": "KR", "tz": "Asia/Seoul", "host": "127.0.0.1", "port": 11433, "database": "R2R_TEST",
            "table": table, "user": "sa", "cafile": str(ca) if ca.exists() else None, "validate_host": False,
            "cache": {"enabled": True, "days": 36500}}  # the seed's fixed days stay in the row cache (14 days by default)
    # merge e2e: "merge" reads the copy it appends to, "test2" plays another site (same server)
    (cfg / "sites.yaml").write_text(json.dumps({"default_site": "test", "sites": {
        "test": base, "merge": {**base, "name": "병합테스트DB", "table": "log.BarsData_e2e", "cache": False},  # rows appended with old times
        "test2": {**base, "name": "다른사이트DB", "country": "PH", "tz": "Asia/Manila"},
        # error messages: nothing listens on port 1 (a dead server)
        "closed": {**base, "name": "닫힌포트DB", "port": 1, "login_timeout": 2}}}), encoding="utf-8")
    print(f"DB site → {cfg / 'sites.yaml'}")


if __name__ == "__main__":
    main(sys.argv[1])
