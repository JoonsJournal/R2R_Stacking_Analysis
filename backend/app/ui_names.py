"""RC5 5.4: the screens' name dictionary — barshape/labels.json (engine terms, part of the engine key) with
app/labels_ui.json on top (screen-only names: chart tools, value kinds, window places), so naming a button never
recomputes a dataset. `table()` is what GET /settings serves as `names`."""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from barshape import labels

PATH = Path(__file__).with_name("labels_ui.json")


@lru_cache(maxsize=1)
def ui_table() -> dict[str, dict]:
    return {k: v for k, v in json.loads(PATH.read_text(encoding="utf-8")).items() if not k.startswith("_")}


def table() -> dict[str, dict]:
    return {**labels.table(), **ui_table()}


def name(key: str) -> str:
    """"측정값 (Measured)"; the key itself when unknown."""
    e = table().get(key)
    return f"{e['ko']} ({e['en']})" if e else key
