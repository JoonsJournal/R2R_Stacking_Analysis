"""Preview / load timings on the company-scale test table (2-11) — test only, Docker SQL Server.

    cd backend && uv run python ../scripts/seed_mssql.py --scale 1d     (once, ≈ 85 s)
    cd backend && uv run python ../scripts/bench_db.py [--out FILE]

Runs the real API in-process (preview jobs, load jobs) for 1 hour / 1 day × 시각으로 자르기 / 롤 완결 ×
1 / 2 download connections against log.BarsData_scale, and prints a table with the 부산 measurements
(2026-11-06) next to it. The SA password is read from docker/.env into this process only.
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

T0 = "2026-11-05T08:00:00"
WINDOWS = {"1시간": (T0, "2026-11-05T08:59:59"), "1일": (T0, "2026-11-06T07:59:59")}
# 부산 (2026-11-06): 1 h ≈ 54–63 k rows; download 1 h: 1 connection 1.53 s (50 k pages), 2 connections 1.04 s;
# 1 h aggregation 0.01–0.05 s; a day-long index scan 13–35 s; login 155 ms
BUSAN = {"preview 1시간": 0.05, "download 1시간 c1": 1.53, "download 1시간 c2": 1.04}


def _password() -> str:
    for line in (ROOT / "docker" / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("MSSQL_SA_PASSWORD="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("docker/.env 에 MSSQL_SA_PASSWORD 가 없습니다")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", default=None, help="write the table (markdown) and the raw numbers (json) here")
    ap.add_argument("--skip-day-load", action="store_true", help="previews only for the day (loads take minutes)")
    a = ap.parse_args()
    tmp = Path(tempfile.mkdtemp(prefix="r2r_bench_"))
    cfg = tmp / "config"
    cfg.mkdir()
    base = {"name": "bench", "tz": "Asia/Seoul", "host": "127.0.0.1", "port": 11433, "database": "R2R_TEST", "user": "sa",
            "validate_host": False, "table": "log.BarsData_scale", "query_timeout": 600}
    (cfg / "sites.yaml").write_text(json.dumps({"sites": {"b1": {**base, "download_connections": 1},
                                                          "b2": {**base, "download_connections": 2}}}), encoding="utf-8")
    os.environ["R2R_CONFIG_DIR"] = str(cfg)
    os.environ["R2R_DB_PW_B1"] = os.environ["R2R_DB_PW_B2"] = _password()
    from fastapi.testclient import TestClient

    from app.main import app
    from app.store import Settings, store
    store.settings = Settings(raw_dir=tmp / "raw", meta_dir=ROOT / "data" / "meta", datasets_dir=tmp / "datasets",
                              incoming_dir=tmp / "inc")
    store.data = None

    def wait(c, path, key="status", running=("running", "queued"), timeout=1800):
        t = time.time()
        while time.time() - t < timeout:
            s = c.get(path).json()
            if s[key] not in running:
                return s
            time.sleep(0.05)
        raise TimeoutError(path)

    out = []
    with TestClient(app) as c:
        c.get("/sites/b1/ping"), c.get("/sites/b2/ping")  # logins out of the timings
        for wname, (fr, to) in WINDOWS.items():
            for boundary in ("time", "roll_complete"):
                body = {"from": fr, "to": to, "boundary": boundary}
                t = time.perf_counter()
                pj = wait(c, f"/preview_jobs/{c.post('/sites/b1/preview_jobs', json=body).json()['job_id']}")
                prev_s = time.perf_counter() - t
                r = pj["result"] or {}
                st = {x["key"]: x["elapsed_s"] for x in pj["stages"]}
                for site in ("b1", "b2"):
                    row = {"window": wname, "boundary": boundary, "connections": int(site[1]), "preview_s": round(prev_s, 2),
                           "rows": r.get("rows"), "rows_time": r.get("rows_time"), "rolls": r.get("n_rolls"),
                           "stages": st, "estimate_s": (r.get("estimate") or {}).get("expected_s")}
                    if wname == "1일" and a.skip_day_load:
                        out.append(row)
                        continue
                    t = time.perf_counter()
                    job = c.post(f"/sites/{site}/load", json={**body, "new_dataset": True}).json()["job_id"]
                    s = wait(c, f"/load/{job}")
                    row["load_s"] = round(time.perf_counter() - t, 1)
                    tr = s.get("transfer") or {}
                    row["status"] = s["status"]
                    row["error"] = s.get("error")
                    row["download_s"] = round(tr["rows"] / tr["rows_per_s"], 2) if tr.get("rows_per_s") else None
                    row["rows_per_s"] = tr.get("rows_per_s")
                    row["method"] = tr.get("method")
                    ds = (s.get("summary") or {}).get("dataset_id")
                    row["bars"] = (s.get("summary") or {}).get("n_valid_bars")
                    if ds:
                        c.delete(f"/datasets/{ds}")
                    out.append(row)
                    print(json.dumps(row, ensure_ascii=False), flush=True)
    lines = ["| 범위 | 경계 | 연결 | 미리보기 s | 행 | 롤 | 예상 s | 다운로드 s | 행/s | 로드 전체 s | bar |", "|---|---|---|---|---|---|---|---|---|---|---|"]
    for r in out:
        lines.append(f"| {r['window']} | {'시각으로 자르기' if r['boundary'] == 'time' else '롤 완결'} | {r['connections']} | "
                     f"{r['preview_s']} | {r['rows']:,} | {r['rolls']} | {r.get('estimate_s')} | {r.get('download_s', '-')} | "
                     f"{r.get('rows_per_s', '-')} | {r.get('load_s', '-')} | {r.get('bars', '-')} |")
    table = "\n".join(lines)
    print(table)
    if a.out:
        Path(a.out).write_text(table + "\n\n" + json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
