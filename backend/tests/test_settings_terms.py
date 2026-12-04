"""U-184 (검토 S7-94d): the field's word file — config/terms.json: none → no data · a good file → its data · a broken file → not
read, said (the app keeps its own words)."""
from __future__ import annotations

from app import main, paths


def test_none_good_broken(tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "config_dir", lambda: tmp_path)
    assert main.settings_terms()["data"] is None
    (tmp_path / "terms.json").write_text('{"version": 1, "en": {"baro.card.check": "Check needed"}}', encoding="utf-8")
    a = main.settings_terms()
    assert a["ok"] is True and a["data"]["en"]["baro.card.check"] == "Check needed"
    (tmp_path / "terms.json").write_text('{"version": 1, "en": {', encoding="utf-8")
    b = main.settings_terms()
    assert b["ok"] is False and b["why"]
