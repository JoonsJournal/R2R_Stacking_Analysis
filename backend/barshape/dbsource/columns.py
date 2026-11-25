"""Optional columns (schema.OPTIONAL — U-133 · review S5-5 B1): a site's table may lack them (ADDITIONAL_DATUM is there from
2026-11-25 on the site; older tables · other sites · the test DB have none). An optional column is read only where it is
known to be there: the server looks once when it tests the connection (`probe`) and remembers it per site (in memory and,
given a file, across restarts). Not known → not read, so a SELECT never names a column the table lacks.
"""
from __future__ import annotations

import json
import threading
from pathlib import Path

from . import schema
from .sites import Site

_lock = threading.Lock()
_seen: dict[str, frozenset[str]] = {}  # site id → the optional logical names its table has
_file: Path | None = None


def present(site_id: str) -> frozenset[str]:
    """The optional logical names known to be in the site's table (none until looked)."""
    with _lock:
        return _seen.get(site_id, frozenset())


def known(site_id: str) -> bool:
    with _lock:
        return site_id in _seen


def remember(site_id: str, names) -> bool:
    """Keep what was seen; True when it changed (the row cache's key changes with it — one refetch)."""
    names = frozenset(n for n in names if n in schema.OPTIONAL)
    with _lock:
        changed = _seen.get(site_id) != names
        _seen[site_id] = names
        if changed and _file is not None:
            try:
                _file.write_text(json.dumps({k: sorted(v) for k, v in _seen.items()}, ensure_ascii=False), encoding="utf-8")
            except OSError:
                pass  # (remembered in memory — looked again after a restart)
    return changed


def use_file(path: Path) -> None:
    """Remember across restarts in `path` (read now — a broken file is ignored); what was known comes from that file only."""
    global _file
    with _lock:
        _file = Path(path)
        _seen.clear()
        try:
            raw = json.loads(_file.read_text(encoding="utf-8")) if _file.exists() else {}
            for k, v in (raw or {}).items():
                if isinstance(v, list):
                    _seen[str(k)] = frozenset(n for n in v if n in schema.OPTIONAL)
        except (OSError, ValueError):
            pass


def probe_sql(site: Site) -> tuple[str, list]:
    """The column names of the site's table (INFORMATION_SCHEMA — no rows of the table read)."""
    # (no NOLOCK: a catalogue view, not the site table — it takes no lock on the rows the site writes; review S5-6 ③)
    sch, name = site.table.split(".", 1) if "." in site.table else ("dbo", site.table)
    return ("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s", [sch, name])


def found(site: Site, column_names) -> frozenset[str]:
    """The optional logical names whose mapped column is among `column_names` (case as SQL Server compares: none)."""
    have = {str(c).lower() for c in column_names}
    return frozenset(k for k in schema.OPTIONAL if k in site.columns and site.columns[k].name.lower() in have)


def probe(site: Site, cur) -> dict[str, bool]:
    """Look (on an open cursor) and remember: {DB column name: there}."""
    sql, params = probe_sql(site)
    cur.execute(sql, params)
    got = found(site, [r[0] for r in cur.fetchall()])
    remember(site.id, got)
    return {site.columns[k].name: k in got for k in sorted(schema.OPTIONAL) if k in site.columns}
