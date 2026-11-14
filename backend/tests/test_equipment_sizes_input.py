"""PLAN I7: the design sizes pasted as text — exact names and patterns, the separators people paste, comments; bad
lines named with their number; the file written (and read back the same); nothing written on a refused text."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app import equipment_sizes as es
from app.main import app


def test_parse_text_and_problems():
    cfg, bad = es.parse_text("EQ01\t330\nEQ02, 440 mm\n# 주석\nEQ1* : 220\nEQ03 330 # 끝\n")
    assert not bad and cfg == {"equipments": {"EQ01": 330.0, "EQ02": 440.0, "EQ03": 330.0}, "rules": [{"match": "EQ1*", "size_mm": 220.0}]}
    _, bad = es.parse_text("EQ01\nEQ02 abc\nEQ03 5\nEQ04 330\nEQ04 440")
    assert [b.split(":")[0] for b in bad] == ["1줄", "2줄", "3줄", "5줄"]


def test_api_writes_the_file_and_reads_it_back(tmp_path, monkeypatch):
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    with TestClient(app) as c:
        assert c.get("/settings/equipment-sizes").json() == {"text": "", "config": {}}
        r = c.put("/settings/equipment-sizes", json={"text": "EQ01 330\nEQ0* 220", "dry_run": True}).json()
        assert r["saved"] is False and not (tmp_path / "equipment_sizes.yaml").exists()
        assert c.put("/settings/equipment-sizes", json={"text": "EQ01 330\nEQ0* 220"}).json()["saved"]
        assert es.size_mm("EQ01") == 330.0 and es.size_mm("EQ05") == 220.0 and es.size_mm("XX") is None
        assert c.get("/settings/equipment-sizes").json()["text"] == "EQ01\t330\nEQ0*\t220"
        bad = c.put("/settings/equipment-sizes", json={"text": "EQ01 9999"})
        assert bad.status_code == 422 and "밖입니다" in bad.json()["detail"].split("\n")[0]
        assert es.size_mm("EQ01") == 330.0  # unchanged


@pytest.mark.parametrize("line", ["EQ 01 330", "EQ-01\t330"])
def test_names_with_spaces_and_dashes(line):
    cfg, bad = es.parse_text(line)
    assert not bad and list(cfg["equipments"].values()) == [330.0]
