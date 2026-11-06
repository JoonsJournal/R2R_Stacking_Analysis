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


# logical name -> default (column, type): the company log.BarsData, measured types (schema.TABLE)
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

    def col(self, logical: str) -> str:
        return self.columns[logical].name

    def fp_columns(self) -> list[tuple[int, str, str, str]]:
        """(channel number, dx column, dy column, enable column) for FP1…FPn."""
        return [(i, self.fp["dx"].format(i=i), self.fp["dy"].format(i=i), self.fp["enable"].format(i=i))
                for i in range(1, int(self.fp["count"]) + 1)]

    def public(self) -> dict:
        """What the screen may see: no user name, no password."""
        return {"id": self.id, "name": self.name, "country": self.country, "tz": self.tz, "host": self.target.host,
                "port": self.target.port, "database": self.target.database, "table": self.table,
                "driver": self.target.driver, "encrypt": self.target.encrypt, "has_password": self.has_password, "warn_rows": self.warn_rows,
                "query_timeout_s": self.target.query_timeout}


class SiteError(ValueError):
    pass


MAX_CONNECTIONS = 3  # 부산: 2 connections 1.04 s, 4 connections 3.84 s (slower) per hour of rows


def _connections(sid: str, v) -> int:
    n = int(v)
    if not 1 <= n <= MAX_CONNECTIONS:
        raise SiteError(f"sites.{sid}.download_connections = {n}: 1~{MAX_CONNECTIONS} 만 허용 (4 이상은 회사 DB 에 부담·오히려 느림)")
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
                        rows_per_s=float(s["rows_per_s"]) if s.get("rows_per_s") else None))
    default = data.get("default_site")
    return out, (str(default) if default else (out[0].id if out else None))


def with_password(site: Site, config_dir: Path) -> Site:
    """The site's Target with its password filled in (only for connecting — never stored or returned)."""
    pw = password_for(site.id, Path(config_dir))
    if pw is None:
        raise SiteError(f"{site.name}: 비밀번호가 없습니다 — config/secrets.yaml 의 '{site.id}:' 또는 환경변수 "
                        f"R2R_DB_PW_{site.id.upper()}")
    return replace(site, target=replace(site.target, password=pw))
