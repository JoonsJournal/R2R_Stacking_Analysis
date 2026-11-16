"""RC5 3: the value kinds are named 측정값 · 보정값 · Datum 상대값 everywhere — no screen (frontend/src) and no export
(backend/app) uses the old names any more, and the dictionary has the three in that order."""

from __future__ import annotations

from pathlib import Path

from app import ui_names

ROOT = Path(__file__).resolve().parents[2]
OLD = ("DB 원값", "실제 좌표", "Datum 상대 좌표", "Datum 상대좌표", "실제값")


def _files():
    yield from (ROOT / "frontend" / "src").rglob("*.ts*")
    yield from (ROOT / "backend" / "app").rglob("*.py")
    yield from (ROOT / "backend" / "app").glob("*.json")


def test_no_old_value_names_on_screens_or_exports():
    hits = [f"{p.relative_to(ROOT)}: {o}" for p in _files() for o in OLD if o in p.read_text(encoding="utf-8")]
    assert not hits, hits


def test_the_three_names_in_their_order():
    t = ui_names.table()
    assert [t[k]["ko"] for k in ("value_measured", "value_corrected", "value_rel")] == ["측정값", "보정값", "Datum 상대값"]
