"""Sites: one SQL Server per site, from config/sites.yaml (git-ignored; template sites.example.yaml).

The password of a site is read from config/secrets.yaml (`<site id>: <password>`, git-ignored) or
the environment variable R2R_DB_PW_<SITE ID IN CAPITALS> — never from sites.yaml, never logged and
never returned by the API (Site.public()).

`columns:` maps logical names to the site's column names with a type hint; a plain string is a
column name with the default type. The FP channels follow a pattern (`fp:`).
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field, replace
from pathlib import Path

import yaml

from . import schema
from .conn import ENCRYPT, Target


@dataclass(frozen=True)
class Column:
    name: str
    type: str  # SQL Server type hint: bigint, int, nvarchar(100), datetime2, float, bit …


# logical name -> default (column, type): the site log.BarsData, measured types (schema.TABLE)
DEFAULT_COLUMNS: dict[str, Column] = {c.key: Column(c.name, c.type) for c in schema.read_columns()}
DEFAULT_FP = dict(schema.FP_PATTERN)


@dataclass(frozen=True)
class Site:
    id: str
    name: str
    country: str
    tz: str
    target: Target
    table: str = "log.BarsData"
    columns: dict[str, Column] = field(default_factory=lambda: dict(DEFAULT_COLUMNS))
    fp: dict = field(default_factory=lambda: dict(DEFAULT_FP))
    has_password: bool = False
    warn_rows: int = 500_000  # preview: above this many rows "설비를 나눠 로드 권장" (sites.yaml preview_warn_rows)
    connections: int = 2  # parallel download connections (sites.yaml download_connections, 1–3; 4 and more refused)
    chunk_rows: int = 50_000  # rows per page (부산: 50 k fastest, 2026-11-06)
    rows_per_s: float | None = None  # download speed for the time estimate (sites.yaml rows_per_s; else site_stats.json)
    cache: bool = True  # server-side cache of DB rows in 10-min slices (sites.yaml cache: {enabled, days})
    cache_days: float = 14.0
    collect: dict = field(default_factory=lambda: dict(COLLECT_DEFAULT))  # sites.yaml auto_collect (5-2)

    def col(self, logical: str) -> str:
        return self.columns[logical].name

    def fp_columns(self) -> list[tuple[int, str, str, str]]:
        """(channel number, dx column, dy column, enable column) for FP1…FPn."""
        return [(i, self.fp["dx"].format(i=i), self.fp["dy"].format(i=i), self.fp["enable"].format(i=i))
                for i in range(1, int(self.fp["count"]) + 1)]

    def public(self) -> dict:
        """The server's own console (dbcheck · the logs) — no user name, no password. Never sent to a browser: that is screen()."""
        return {"id": self.id, "name": self.name, "country": self.country, "tz": self.tz, "host": self.target.host,
                "port": self.target.port, "database": self.target.database, "table": self.table,
                "driver": self.target.driver, "encrypt": self.target.encrypt, "has_password": self.has_password, "warn_rows": self.warn_rows,
                "query_timeout_s": self.target.query_timeout, "cache": self.cache, "cache_days": self.cache_days,
                "auto_collect": {k: self.collect[k] for k in ("enabled", "every_minutes", "quiet_hours")}}

    def screen(self) -> dict:
        """What the browser may see (U-198 ② · 8단계 §3-1): the site's name · country · time zone and whether it can be used — no
        address · port · database · table · driver · user · password (the server keeps them; the screen picks a site only)."""
        p = self.public()
        return {"id": p["id"], "name": p["name"], "country": p["country"], "tz": p["tz"], "usable": p["has_password"], "warn_rows": p["warn_rows"],
                "query_timeout_s": p["query_timeout_s"], "cache": p["cache"], "cache_days": p["cache_days"], "auto_collect": p["auto_collect"]}


# periodic collection into the cache (app/collector.py): off unless the site turns it on — agree the load
# with IT / DBA first. quiet_hours "22-06" = no collection from 22:00 to 06:00 (site local).
COLLECT_DEFAULT = {"enabled": False, "every_minutes": 10, "connections": 1, "chunk_rows": 50_000, "quiet_hours": None}


def _collect(sid: str, raw) -> dict:
    c = {**COLLECT_DEFAULT, **(raw or {})} if isinstance(raw, dict) else {**COLLECT_DEFAULT, "enabled": bool(raw)}
    c["enabled"] = bool(c["enabled"])
    c["every_minutes"] = max(10, int(c["every_minutes"]) // 10 * 10)  # whole 10-min slices
    c["connections"] = max(1, min(int(c["connections"]), 3))
    c["chunk_rows"] = max(1000, int(c["chunk_rows"]))
    q = c.get("quiet_hours")
    if q:
        try:
            a, b = (int(x) for x in str(q).split("-"))
            assert 0 <= a <= 23 and 0 <= b <= 23
        except (ValueError, AssertionError):
            raise SiteError(f"sites.{sid}.auto_collect.quiet_hours: {q!r} — '22-06' 처럼 시작-끝 시(0–23)") from None
        c["quiet_hours"] = f"{a}-{b}"
    return c


class SiteError(ValueError):
    pass


MAX_CONNECTIONS = 3  # 부산: 2 connections 1.04 s, 4 connections 3.84 s (slower) per hour of rows


def _connections(sid: str, v) -> int:
    n = int(v)
    if not 1 <= n <= MAX_CONNECTIONS:
        raise SiteError(f"sites.{sid}.download_connections = {n}: 1~{MAX_CONNECTIONS} 만 허용 (4 이상은 운영 DB 에 부담·오히려 느림)")
    return n


def _columns(raw: dict | None) -> dict[str, Column]:
    cols = dict(DEFAULT_COLUMNS)
    for key, v in (raw or {}).items():
        base = cols.get(key, Column(str(key), "nvarchar(100)"))
        if isinstance(v, str):
            cols[key] = Column(v, base.type)
        elif isinstance(v, dict) and v.get("name"):
            cols[key] = Column(str(v["name"]), str(v.get("type") or base.type))
        else:
            raise SiteError(f"columns.{key}: 컬럼 이름(문자열) 또는 {{name, type}} 이어야 합니다")
    return cols


def _secrets(config_dir: Path) -> dict:
    f = config_dir / "secrets.yaml"
    if not f.exists():
        return {}
    data = yaml.safe_load(f.read_text(encoding="utf-8")) or {}
    return {str(k): str(v) for k, v in data.items() if v is not None}


def password_for(site_id: str, config_dir: Path) -> str | None:
    env = os.environ.get(f"R2R_DB_PW_{site_id.upper()}")
    if env:
        return env
    pw = _secrets(config_dir).get(site_id)
    return pw if pw and not pw.startswith("<") else None  # the example placeholder is not a password


def load(config_dir: Path) -> tuple[list[Site], str | None]:
    """(sites, default site id). No sites.yaml → no sites (file loading still works)."""
    f = Path(config_dir) / "sites.yaml"
    if not f.exists():
        return [], None
    data = yaml.safe_load(f.read_text(encoding="utf-8")) or {}
    out = []
    for sid, s in (data.get("sites") or {}).items():
        sid = str(sid)
        if not isinstance(s, dict) or not s.get("host"):
            raise SiteError(f"sites.{sid}: host 가 없습니다")
        if "password" in s:
            raise SiteError(f"sites.{sid}: 비밀번호는 sites.yaml 에 두지 않습니다 — config/secrets.yaml 또는 R2R_DB_PW_{sid.upper()}")
        enc = str(s.get("encrypt", "prefer")).strip().lower()
        if enc not in ENCRYPT:
            raise SiteError(f"sites.{sid}.encrypt: {enc!r} — require | prefer | off 중 하나 (기본 prefer)")
        t = Target(host=str(s["host"]), port=int(s.get("port", 1433)), database=str(s.get("database", "master")),
                   user=str(s.get("user", "")), driver=str(s.get("driver", "auto")), cafile=s.get("cafile"),
                   validate_host=bool(s.get("validate_host", True)), encrypt=enc,
                   login_timeout=float(s.get("login_timeout", 5)), query_timeout=float(s.get("query_timeout", 120)))
        fp = {**DEFAULT_FP, **(s.get("fp") or {})}
        out.append(Site(id=sid, name=str(s.get("name", sid)), country=str(s.get("country", "")),
                        tz=str(s.get("tz", "Asia/Seoul")), target=t, table=str(s.get("table", "log.BarsData")),
                        columns=_columns(s.get("columns")), fp=fp, has_password=password_for(sid, Path(config_dir)) is not None,
                        warn_rows=int(s.get("preview_warn_rows", 500_000)),
                        connections=_connections(sid, s.get("download_connections", 2)),
                        chunk_rows=max(1000, int(s.get("chunk_rows", 50_000))),
                        rows_per_s=float(s["rows_per_s"]) if s.get("rows_per_s") else None,
                        cache=bool((s.get("cache") or {}).get("enabled", True)) if isinstance(s.get("cache"), dict) else bool(s.get("cache", True)),
                        cache_days=float((s.get("cache") or {}).get("days", 14)) if isinstance(s.get("cache"), dict) else 14.0,
                        collect=_collect(sid, s.get("auto_collect"))))
    default = data.get("default_site")
    return out, (str(default) if default else (out[0].id if out else None))


def with_password(site: Site, config_dir: Path) -> Site:
    """The site's Target with its password filled in (only for connecting — never stored or returned)."""
    pw = password_for(site.id, Path(config_dir))
    if pw is None:
        raise SiteError(f"{site.name}: 비밀번호가 없습니다 — config/secrets.yaml 의 '{site.id}:' 또는 환경변수 "
                        f"R2R_DB_PW_{site.id.upper()}")
    return replace(site, target=replace(site.target, password=pw))
