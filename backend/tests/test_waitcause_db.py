"""DB wait causes on the test SQL Server (PLAN E5a): a download page that the server holds (WAITFOR) reads
'DB 처리 중' with a normal ping after 10 s; the server paused (docker pause) reads '연결 끊김' once the ping on a
separate connection fails; the remaining time says 계산 중지 meanwhile; the summary counts the waits."""

from __future__ import annotations

import shutil
import subprocess
import time

import pytest

from test_cancel_db import MORE, BASE, _slow, _wait, client  # noqa: F401 — the same server and sites.yaml
from dbtest import needs_db

pytestmark = needs_db  # (the imported fixture does not carry the module mark)

CONTAINER = "r2r-mssql"  # 127.0.0.1:11433 (tests/test_db_conn.py)


def _until(c, job, pred, timeout=40):
    t = time.time()
    while time.time() - t < timeout:
        s = c.get(f"/load/{job}").json()
        if pred(s):
            return s
        time.sleep(0.25)
    raise TimeoutError


def test_a_held_query_reads_db_busy(client, monkeypatch):  # noqa: F811
    c, drv = client
    if drv != "pymssql":
        pytest.skip("one driver is enough for the wording")
    _slow(monkeypatch, "range_rows_sql", "window_rows_sql", "equip_rows_sql", slow="WAITFOR DELAY '00:00:20';\n")
    job = c.post("/sites/test/load", json={**MORE, "new_dataset": True}).json()["job_id"]
    s = _until(c, job, lambda s: ((s.get("wait") or {}).get("cause") or {}).get("code") == "db_busy")
    w = s["wait"]
    assert w["phase"] == "first_row" and w["waited_s"] >= 6 and w["lights"]["network"] == "ok" and w["lights"]["db"] == "slow"
    assert w["cause"]["text"].startswith("DB 가 조회를 처리하는 중") and "네트워크 정상(핑" in w["cause"]["text"]
    assert s["eta_s"] is None and s["eta_stopped"]
    c.post(f"/load/{job}/cancel")
    done = _wait(c, f"/load/{job}")
    assert done["summary"]["waits"]["n"] >= 1 and done["summary"]["waits"]["main"] == "DB 처리 중"


def _e2e_running() -> bool:
    """O10: an e2e server on this machine (ports.json e2e_api) — pausing the shared SQL Server would break it."""
    import json
    import socket
    from pathlib import Path
    try:
        port = int(json.loads((Path(__file__).resolve().parents[2] / "ports.json").read_text(encoding="utf-8"))["e2e_api"])
    except (OSError, ValueError, KeyError):
        port = 18011
    with socket.socket() as so:
        so.settimeout(0.3)
        return so.connect_ex(("127.0.0.1", port)) == 0


@pytest.mark.skipif(not shutil.which("docker"), reason="docker CLI needed to pause the server")
def test_a_paused_server_reads_disconnected(client, monkeypatch):  # noqa: F811
    if _e2e_running():
        pytest.skip("an e2e run uses the same SQL Server now (O10: no pause under it)")
    c, drv = client
    if drv != "pymssql":
        pytest.skip("one driver is enough")
    _slow(monkeypatch, "range_rows_sql", "window_rows_sql", "equip_rows_sql", slow="WAITFOR DELAY '00:00:20';\n")
    job = c.post("/sites/test/load", json={**MORE, "new_dataset": True}).json()["job_id"]
    _until(c, job, lambda s: s["stage"] == "fetch" and (s.get("wait") or {}).get("phase") == "first_row")
    subprocess.run(["docker", "pause", CONTAINER], check=True, capture_output=True)
    try:
        s = _until(c, job, lambda s: ((s.get("wait") or {}).get("cause") or {}).get("code") == "disconnected", timeout=30)
        assert s["wait"]["lights"]["network"] == "bad" and "연결이 끊겼을 가능성이 큼" in s["wait"]["cause"]["text"]
    finally:
        subprocess.run(["docker", "unpause", CONTAINER], check=True, capture_output=True)
    c.post(f"/load/{job}/cancel")
    assert _wait(c, f"/load/{job}")["status"] == "cancelled"
