"""Timings guarded by the screen-consistency work (2단계 regression limits) — test only, Docker SQL Server.

    cd backend && uv run python ../scripts/bench_consistency.py [--port 11433] [--out FILE]

Runs the real API in-process against the company-scale test table log.BarsData_scale (1 day,
2026-11-05 08:00 …, `seed_mssql.py --scale 1d`) with the server cache off:
  load_1h       1-hour load (09:00–09:59, 시각으로 자르기, 2 connections), twice — the faster one counts
  bar_open      ④ GET /bar of one bar, first request (official N = 20)
  bar_explore   ④ GET /bar?n=40, first request (exploration N)
  heat_explore  ③ GET /roll_layers?param=tx&n=40 of the roll with the most bars of one equipment's day
                (--heat-equip, default EQ091: roll R09107543 has 31 bars inside the day)
  prefix        ④ GET /bar/prefix (cumulative indices for playback), first request — when the API exists
Limits (2026-11-08, user): load ≤ baseline + 10 %, bar_open ≤ 0.5 s, bar_explore ≤ 1.5 s,
heat_explore (≈ 30 bars) ≤ 2 s, prefix ≤ 2 s. The SA password is read from docker/.env into this process only.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

HOUR = ("2026-11-05T09:00:00", "2026-11-05T09:59:59")
DAY = ("2026-11-05T08:00:00", "2026-11-06T07:59:59")


def _password() -> str:
    for line in (ROOT / "docker" / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("MSSQL_SA_PASSWORD="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("docker/.env 에 MSSQL_SA_PASSWORD 가 없습니다")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--port", type=int, default=11433)
    ap.add_argument("--out", default=None)
    ap.add_argument("--heat-equip", default="EQ091")
    a = ap.parse_args()
    tmp = Path(tempfile.mkdtemp(prefix="r2r_bench_cons_"))
    cfg = tmp / "config"
    cfg.mkdir()
    site = {"name": "bench", "tz": "Asia/Seoul", "host": "127.0.0.1", "port": a.port, "database": "R2R_TEST", "user": "sa",
            "validate_host": False, "table": "log.BarsData_scale", "query_timeout": 600, "download_connections": 2,
            "cache": {"enabled": False}}
    (cfg / "sites.yaml").write_text(json.dumps({"sites": {"b": site}}), encoding="utf-8")
    os.environ["R2R_CONFIG_DIR"] = str(cfg)
    os.environ["R2R_CACHE_DIR"] = str(tmp / "cache")
    os.environ["R2R_DB_PW_B"] = _password()
    from fastapi.testclient import TestClient

    from app.main import app
    from app.store import Settings, store
    store.settings = Settings(raw_dir=tmp / "raw", meta_dir=ROOT / "data" / "meta", datasets_dir=tmp / "datasets",
                              incoming_dir=tmp / "inc")
    store.data = None

    def wait(c, path, timeout=1800):
        t = time.time()
        while time.time() - t < timeout:
            s = c.get(path).json()
            if s["status"] not in ("running", "queued"):
                return s
            time.sleep(0.05)
        raise TimeoutError(path)

    def load(c, fr, to, equips=()):
        t = time.perf_counter()
        job = c.post("/sites/b/load", json={"from": fr, "to": to, "boundary": "time", "equips": list(equips),
                                            "new_dataset": True}).json()["job_id"]
        s = wait(c, f"/load/{job}")
        if s["status"] != "done":
            raise SystemExit(f"load failed: {s.get('error')}")
        return time.perf_counter() - t, s["summary"]["dataset_id"]

    def timed(c, path):
        t = time.perf_counter()
        r = c.get(path)
        return time.perf_counter() - t, r

    out: dict = {}
    with TestClient(app) as c:
        c.get("/sites/b/ping")  # login out of the timings
        runs = []
        for _ in range(2):
            s, ds = load(c, *HOUR)
            runs.append(s)
        out["load_1h_s"] = round(min(runs), 2)
        out["load_1h_runs"] = [round(x, 2) for x in runs]
        # ④: a valid bar of the last 1-hour dataset, first requests
        eqs = c.get(f"/equipments?dataset={ds}").json()
        bar = None
        for e in eqs:
            bars = [b for b in c.get(f"/equipments/{e['equip_id']}/bars?dataset={ds}").json()["bars"] if b["status"] == "valid" and b["usable"]]
            if bars:
                bar = bars[len(bars) // 2]
                break
        s, r = timed(c, f"/bar?dataset={ds}&uid={bar['uid']}")
        out["bar_open_s"] = round(s, 3)
        s, r = timed(c, f"/bar?dataset={ds}&uid={bar['uid']}&n=40")
        out["bar_explore_s"] = round(s, 3)
        s, r = timed(c, f"/bar/prefix?dataset={ds}&uid={bar['uid']}")
        out["prefix_s"] = round(s, 3) if r.status_code == 200 else None
        # ③: the roll with the most bars of one equipment's day
        eq = a.heat_equip
        _, dsd = load(c, *DAY, equips=[eq])
        m = c.get(f"/equipments/{eq}/matrix?dataset={dsd}").json()
        row = max(m["rows"], key=lambda r: r["n_valid"])
        out["heat_roll_bars"] = row["n_valid"]
        s, r = timed(c, f"/equipments/{eq}/roll_layers?dataset={dsd}&roll={row['roll_id']}&param=tx&n=40")
        out["heat_explore_s"] = round(s, 3)
        s, r = timed(c, f"/equipments/{eq}/roll_layers?dataset={dsd}&roll={row['roll_id']}&param=tx")
        out["heat_official_s"] = round(s, 3)
    print(json.dumps(out, ensure_ascii=False))
    if a.out:
        Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
