"""SQL Server connections (barshape.dbsource.conn) against the test server of docker/compose.yml
(make db-up: forced TLS, self-signed CN=localhost). Skipped when that server is not running.

Settings: R2R_TEST_MSSQL_HOST/PORT (default 127.0.0.1:11433), password from MSSQL_SA_PASSWORD or
docker/.env (git-ignored), CA file docker/tls/mssql.pem.
"""

from __future__ import annotations

import os
import socket
from pathlib import Path

import pytest

from barshape.dbsource import conn

ROOT = Path(__file__).resolve().parents[2]


def _password() -> str | None:
    if os.environ.get("MSSQL_SA_PASSWORD"):
        return os.environ["MSSQL_SA_PASSWORD"]
    env = ROOT / "docker" / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.startswith("MSSQL_SA_PASSWORD="):
                return line.split("=", 1)[1].strip()
    return None


HOST = os.environ.get("R2R_TEST_MSSQL_HOST", "127.0.0.1")
PORT = int(os.environ.get("R2R_TEST_MSSQL_PORT", "11433"))
CAFILE = os.environ.get("R2R_TEST_MSSQL_CAFILE", str(ROOT / "docker" / "tls" / "mssql.pem"))


def _up() -> bool:
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex((HOST, PORT)) == 0


if os.environ.get("R2R_REQUIRE_DB") and not (_up() and _password()):  # CI job "pytest DB": never skip silently
    raise RuntimeError(f"R2R_REQUIRE_DB=1 but the test SQL Server {HOST}:{PORT} is not reachable or has no password")
pytestmark = pytest.mark.skipif(not (_up() and _password()), reason="test SQL Server not running (make db-up)")


@pytest.fixture
def target():
    return conn.Target(host=HOST, port=PORT, user="sa", password=_password(),
                       cafile=CAFILE if Path(CAFILE).exists() else None, validate_host=False)


@pytest.mark.parametrize("driver", conn.DRIVERS)
def test_both_drivers_connect_encrypted(target, driver):
    r = conn.test(conn.with_driver(target, driver))
    assert r["ok"], r["error"]
    assert r["driver"] == driver and r["server_version"].split(".")[0] in ("15", "16") and r["latency_ms"] >= 0
    assert r["server_name"] in ("SQL Server 2019", "SQL Server 2022") and r["encrypt"] == "prefer"
    assert r["encrypted"] is True  # the test server forces TLS


def test_wrong_password_fails_without_echoing_it(target):
    bad = conn.Target(host=target.host, port=target.port, user="sa", password="Wr0ng-Pw-Never-Shown",
                      cafile=target.cafile, validate_host=False)
    r = conn.test(bad)
    assert not r["ok"] and "Wr0ng-Pw-Never-Shown" not in r["error"]
    assert "pymssql:" in r["error"] and "pytds:" in r["error"]  # both tried, both reported
    assert "Wr0ng-Pw-Never-Shown" not in repr(bad)


def test_auto_falls_back_to_python_tds(target, monkeypatch):
    def broken(_t):
        raise OSError("simulated pymssql failure")
    monkeypatch.setitem(conn.OPENERS, "pymssql", broken)
    r = conn.test(target)
    assert r["ok"] and r["driver"] == "pytds", r["error"]


def test_python_tds_needs_a_ca_file_on_a_forced_tls_server(target):
    r = conn.test(conn.Target(host=target.host, port=target.port, user="sa", password=target.password,
                              driver="pytds"))
    assert not r["ok"] and "encryption" in r["error"].lower()


def test_encrypt_require_and_off_on_a_forced_tls_server(target):
    """encrypt: require → an encrypted session; off → the server (forceencryption = 1) refuses it."""
    from dataclasses import replace
    r = conn.test(replace(target, driver="pymssql", encrypt="require"))
    assert r["ok"] and r["encrypted"] is True, r["error"]
    off = conn.test(replace(target, driver="pymssql", encrypt="off"))
    assert not off["ok"]
    r = conn.test(replace(target, driver="pytds", encrypt="require"))  # with the CA file: encrypted
    assert r["ok"] and r["encrypted"] is True, r["error"]
