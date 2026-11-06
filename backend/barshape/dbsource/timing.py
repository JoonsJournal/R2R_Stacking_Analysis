"""Site time: Time is the site's local wall clock (부산 = KST); OccurredAtUtc is the DB write time
(Time + 2–14 min) and is not used. "Still stacking" = the roll's last layer is newer than
now − roll_in_progress_minutes (loader.json, 20: the DB shows rows up to 15 min late)."""

from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pandas as pd


def site_now(tz: str) -> datetime:
    """Current wall-clock time at the site, naive (same form as the Time column)."""
    return datetime.now(ZoneInfo(tz)).replace(tzinfo=None)


def in_progress_minutes() -> float:
    from ..dataset import loader_settings
    return float(loader_settings().get("roll_in_progress_minutes", 20))


def in_progress(last, tz: str, now: datetime | None = None, minutes: float | None = None) -> bool:
    """The roll whose last layer is at `last` (site local) is still stacking at `now`."""
    if last is None or (isinstance(last, float) and pd.isna(last)):
        return False
    last = pd.Timestamp(last).to_pydatetime()
    now = now or site_now(tz)
    return last >= now - timedelta(minutes=in_progress_minutes() if minutes is None else minutes)
