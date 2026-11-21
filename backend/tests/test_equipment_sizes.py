"""Optional design size per equipment (v0.6, PLAN I6): exact names, then rules; absent → None (µm only)."""

from __future__ import annotations

from app import equipment_sizes as es


def test_exact_then_rule_then_none():
    cfg = {"equipments": {"EQ01": 220, "3E95": "330"}, "rules": [{"match": "3E*", "size_mm": 440}, {"match": "*", "size_mm": 0}]}
    assert es.size_mm("EQ01", cfg) == 220.0
    assert es.size_mm("3E95", cfg) == 330.0  # exact before the rule
    assert es.size_mm("3E10", cfg) == 440.0
    assert es.size_mm("ZZ", cfg) is None  # 0 / invalid = not configured
    assert es.size_mm(None, cfg) is None
    assert es.size_mm("EQ01", {}) is None


def test_file_from_the_config_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    assert es.load() == {} and es.size_mm("EQ01") is None  # no file: µm only
    (tmp_path / es.FILE).write_text("equipments: {EQ01: 220}\nrules: [{match: 'EQ1*', size_mm: 440}]\n", encoding="utf-8")
    assert es.size_mm("EQ01") == 220.0 and es.size_mm("EQ12") == 440.0
    (tmp_path / es.FILE).write_text("{: broken", encoding="utf-8")
    assert es.size_mm("EQ01") is None  # unreadable: never breaks a screen

