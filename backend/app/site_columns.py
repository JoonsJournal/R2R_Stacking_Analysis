"""A site's optional columns (U-133 ADDITIONAL_DATUM · review S5-5 B1) — looked at before the first read through any way in
(the connection test · a preview · a load · the collector) and remembered per site (config/site_columns.json), so every
read of a site names the same columns (the row cache's key does not change between two loads)."""
from __future__ import annotations

from barshape.dbsource import columns, pool, sites

from . import paths

FILE = "site_columns.json"
_file_used: str | None = None


def _use_file() -> None:
    global _file_used
    p = str(paths.config_dir() / FILE)
    if _file_used != p:  # (the config folder of this run — tests give each their own)
        _file_used = p
        columns.use_file(paths.config_dir() / FILE)


def look(s: sites.Site) -> dict[str, bool] | None:
    """Look now (the connection test) and remember; None when the look failed (nothing optional is read then)."""
    _use_file()
    try:
        with pool.for_site(s.id, s.target).cursor() as cur:
            return columns.probe(s, cur)
    except Exception:  # noqa: BLE001 — the connection test says what is wrong with the connection itself
        return None


def ensure(s: sites.Site) -> None:
    """Before a read: look once when the site is not known yet."""
    _use_file()
    if not columns.known(s.id):
        look(s)


def line(seen: dict[str, bool] | None) -> str:
    """The connection test's line: 'ADDITIONAL_DATUM 열: 있음 / 없음'."""
    return " · ".join(f"{c} 열: {'있음' if on else '없음'}" for c, on in seen.items()) if seen is not None else "선택 열: 확인하지 못함"
