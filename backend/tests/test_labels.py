"""PLAN A12: one display-name dictionary (barshape/labels.json) — every key the engine and the screens use exists
with ko / en / short / tip, and name() gives "한글 (English)"."""

from __future__ import annotations

import re
from pathlib import Path

from app import ui_names
from barshape import cause, labels

FRONT = Path(__file__).resolve().parents[2] / "frontend" / "src"


def test_every_entry_is_complete():
    for k, e in ui_names.table().items():
        assert {"ko", "en", "short", "tip"} <= set(e), k
        assert e["ko"] and e["en"] and e["short"], k


def test_cause_keys_exist():
    t = labels.table()
    for k in [*cause.SHAPE_FACTORS, *cause.GROUPS, *cause.FACTOR_GROUP.values()]:
        assert k in t, k
    assert labels.name("f_tilt") == "경사 (Tilt)" and labels.name("group_jitter") == "층별 흔들림 (Jitter)"
    assert labels.name("no_such_key") == "no_such_key"


def test_keys_the_screens_ask_for_exist():
    """Every L('…') / Lshort / Ltip / Lko key in the frontend is in the dictionary."""
    used = set()
    for p in FRONT.rglob("*.ts*"):
        used |= set(re.findall(r"\bL(?:short|tip|ko)?\('([a-z0-9_]+)'\)", p.read_text(encoding="utf-8")))
    assert used, "no L() use found"
    missing = used - set(ui_names.table())  # engine terms + the screen-only names (RC5 5.4)
    assert not missing, missing


def test_glossary_has_the_dictionary():
    """docs/GLOSSARY.md "이름표 사전" lists every entry as **ko (en)**."""
    g = (Path(__file__).resolve().parents[2] / "docs" / "GLOSSARY.md").read_text(encoding="utf-8")
    for k, e in ui_names.table().items():
        assert f"| `{k}` | **{e['ko']} ({e['en']})** |" in g, k


def test_screen_names_stay_out_of_the_engine():
    """RC5 5.4: screen-only names live in app/labels_ui.json (not hashed into the engine key) and never shadow an
    engine term."""
    assert not set(ui_names.ui_table()) & set(labels.table())
    assert ui_names.name("value_measured") == "측정값 (Measured)"
