"""Display names (PLAN A12): barshape/labels.json — key → ko, en, short, tip. `name(key)` = "한글 (English)"."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

PATH = Path(__file__).with_name("labels.json")


@lru_cache(maxsize=1)
def table() -> dict[str, dict]:
    return {k: v for k, v in json.loads(PATH.read_text(encoding="utf-8")).items() if not k.startswith("_")}


def name(key: str) -> str:
    """"경사 (Tilt)"; the key itself when unknown."""
    e = table().get(key)
    return f"{e['ko']} ({e['en']})" if e else key
