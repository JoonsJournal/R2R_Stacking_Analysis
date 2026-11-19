"""Connections to SQL Server: pymssql first (FreeTDS + OpenSSL in the wheel, no driver install),
python-tds (pure Python, TLS through pyOpenSSL) as the fallback.

TLS (sites.yaml `encrypt:`, default prefer):
  require  pymssql FreeTDS 'require' (no session without TLS); python-tds needs `cafile` (refused without one)
  prefer   pymssql 'request' (TLS whenever the server offers or forces it); python-tds encrypts with a cafile
  off      pymssql 'off'; python-tds ignores cafile — a server that forces TLS then refuses the login
`test()` reports driver, latency, server version and whether the session is encrypted. Errors never
carry the password.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field, replace
from typing import Any

DRIVERS = ("pymssql", "pytds")


@dataclass(frozen=True)
class Target:
    host: str
    port: int = 1433
    database: str = "master"
    user: str = ""
    password: str = field(default="", repr=False)
    driver: str = "auto"  # auto (pymssql → pytds) | pymssql | pytds
    cafile: str | None = None  # CA certificate for python-tds TLS (pymssql: negotiated automatically)
    validate_host: bool = True  # python-tds: check the certificate name against host
    encrypt: str = "prefer"  # require | prefer | off (see the module note)
    login_timeout: float = 5.0
    query_timeout: float = 120.0  # site setting query_timeout (s)
    appname: str = "R2R-Stacking-Analysis"


ENCRYPT = ("require", "prefer", "off")
FREETDS_ENCRYPTION = {"require": "require", "prefer": "request", "off": "off"}


def server_name(version: str | None) -> str | None:
    """'15.0.4430.1 Developer' → 'SQL Server 2019' (16 = 2022, 17 = 2025); None when unknown."""
    try:
        major = int(str(version).split(".")[0])
    except (TypeError, ValueError):
        return None
    return {13: "SQL Server 2016", 14: "SQL Server 2017", 15: "SQL Server 2019", 16: "SQL Server 2022",
            17: "SQL Server 2025"}.get(major)


class ConnectError(RuntimeError):
    """Every driver failed; the message lists each driver's reason (password removed)."""


def _scrub(msg: str, t: Target) -> str:
    return msg.replace(t.password, "***") if t.password else msg


def _pymssql(t: Target):
    import pymssql
    return pymssql.connect(server=t.host, port=str(t.port), user=t.user, password=t.password, database=t.database,
                           login_timeout=int(max(1, t.login_timeout)), timeout=int(max(1, t.query_timeout)),
                           appname=t.appname, tds_version="7.4", charset="UTF-8",
                           encryption=FREETDS_ENCRYPTION.get(t.encrypt, "request"))


def _pytds(t: Target):
    import pytds
    if t.encrypt == "require" and not t.cafile:
        raise ValueError("encrypt: require 인데 cafile 이 없음 — python-tds 는 서버 인증서(CA) 파일이 있어야 암호화합니다 "
                         "(sites.yaml 의 cafile, 또는 encrypt: prefer)")
    return pytds.connect(dsn=t.host, port=t.port, user=t.user, password=t.password, database=t.database,
                         login_timeout=t.login_timeout, timeout=t.query_timeout, appname=t.appname,
                         cafile=None if t.encrypt == "off" else t.cafile, validate_host=t.validate_host, autocommit=True)


OPENERS = {"pymssql": _pymssql, "pytds": _pytds}


def reachable(t: Target, timeout: float = 2.0) -> bool:
    """TCP reach of host:port — tells "connection" from "login refused" when connecting fails (FreeTDS can
    report a stale earlier message, e.g. a Login failed from another session, on any connect error)."""
    import socket
    try:
        with socket.create_connection((t.host, t.port), timeout=timeout):
            return True
    except OSError:
        return False


def connect(t: Target) -> tuple[Any, str]:
    """(DB-API connection, driver name). auto tries pymssql, then python-tds."""
    order = DRIVERS if t.driver == "auto" else (t.driver,)
    errors = []
    for name in order:
        try:
            return OPENERS[name](t), name
        except Exception as e:  # noqa: BLE001 — collected and reported per driver
            errors.append(f"{name}: {type(e).__name__}: {_scrub(str(e), t)[:300]}")
    raise ConnectError(" | ".join(errors))


def test(t: Target) -> dict:
    """Connect and run one round trip: {ok, driver, latency_ms, server_version, encrypted, error}.

    The server version is asked alone; whether the session is encrypted comes from
    sys.dm_exec_connections, which a plain read account may not see (error 297 on the 부산 server) —
    then encrypted = None ("확인 불가") and the connection is still ok (company fix, 2026-11-06)."""
    t0 = time.perf_counter()
    try:
        conn, driver = connect(t)
    except ConnectError as e:
        return {"ok": False, "driver": None, "latency_ms": None, "server_version": None, "encrypted": None,
                "error": str(e)}
    try:
        cur = conn.cursor()
        q0 = time.perf_counter()
        cur.execute("SELECT CAST(SERVERPROPERTY('ProductVersion') AS nvarchar(64)), "
                    "CAST(SERVERPROPERTY('Edition') AS nvarchar(128))")
        version, edition = cur.fetchone()
        latency = (time.perf_counter() - q0) * 1000
    except Exception as e:  # noqa: BLE001
        conn.close()
        return {"ok": False, "driver": driver, "latency_ms": None, "server_version": None, "encrypted": None,
                "error": f"{type(e).__name__}: {_scrub(str(e), t)[:300]}"}
    encrypted = None
    try:
        cur = conn.cursor()
        cur.execute("SELECT encrypt_option FROM sys.dm_exec_connections WHERE session_id = @@SPID")
        row = cur.fetchone()
        encrypted = None if row is None else str(row[0]).upper() == "TRUE"
    except Exception:  # noqa: BLE001 — no VIEW SERVER STATE: unknown, not a failure
        encrypted = None
    finally:
        conn.close()
    return {"ok": True, "driver": driver, "latency_ms": round(latency, 1), "connect_ms": round((q0 - t0) * 1000, 1),
            "server_version": f"{version} {edition}", "server_name": server_name(version), "encrypted": encrypted,
            "encrypt": t.encrypt, "error": None}


def with_driver(t: Target, driver: str) -> Target:
    return replace(t, driver=driver)
