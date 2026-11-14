"""The server's DB row cache (barshape.dbsource.cache) for the API: where it lives (next to the datasets,
like the equipment catalog), when it is used (the site's `cache:` setting, the time-cut boundary — roll
complete reads the DB as before) and the preview that goes through it."""

from __future__ import annotations

import os
import time
from pathlib import Path

from barshape.dbsource import cache, query, timing

from .store import store


def root() -> Path:
    """R2R_CACHE_DIR, else next to the datasets (data/cache)."""
    env = os.environ.get("R2R_CACHE_DIR")
    return Path(env) if env else Path(store.settings.datasets_dir).parent / "cache"


def used(site, f: query.Filter) -> bool:
    return bool(site.cache) and f.boundary == "time"


_pruned: dict[str, float] = {}  # site → time.monotonic() of the last pruning


def open_(site) -> cache.SiteCache:
    """The site's cache; slices older than the site's cache days are dropped once a day."""
    c = cache.SiteCache.open(root(), site)
    if not c.ignored and time.monotonic() - _pruned.get(site.id, -1e9) > 86400:
        c.prune(site.cache_days, timing.site_now(site.tz))
        _pruned[site.id] = time.monotonic()
    return c


def status(site) -> dict:
    """GET /sites/{id}/cache: what is kept (slices, rows, MB, first / last slice) and whether it is used."""
    c = cache.SiteCache.open(root(), site)
    keys = sorted(c.manifest["slices"])
    return {"site": site.id, "enabled": bool(site.cache), "days": site.cache_days, "ignored": c.ignored,
            "slices": len(keys), "rows": sum(int(v.get("rows", 0)) for v in c.manifest["slices"].values()),
            "disk_bytes": c.disk_bytes(), "first": keys[0] if keys else None, "last": keys[-1] if keys else None}


def preview(cur, site, f: query.Filter, on_stage=None, cancelled=None) -> query.Preview:
    """query.preview, through the cache when the site uses it (counts of the missing slices only)."""
    if not used(site, f):
        return query.preview(cur, site, f, on_stage=on_stage, cancelled=cancelled)
    return cache.preview(cur, site, f, open_(site), timing.site_now(site.tz), on_stage=on_stage, cancelled=cancelled)
