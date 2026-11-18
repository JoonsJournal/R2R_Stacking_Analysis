"""RC5 2.7: the chart tools' use counts (counts only) and the interaction settings' checks."""

from __future__ import annotations

import pytest

from app import display_settings, paths, usage


@pytest.fixture()
def logs(tmp_path, monkeypatch):
    monkeypatch.setattr(paths, "logs_dir", lambda: tmp_path)
    return tmp_path


def test_counts_add_up_and_odd_keys_are_dropped(logs):
    usage.add({"tool.zoom": 2, "key.zoom+wheel": 1})
    usage.add({"tool.zoom": 3, "bad key": 5, "tool.pan": -1, "tool.bar": True, "x" * 80: 1})
    assert usage.counts() == {"key.zoom+wheel": 1, "tool.zoom": 5}


def test_interaction_settings_take_a_choice_from_the_list():
    assert display_settings.validate({"interaction": {"zoom_key": "ctrl", "auto_value_fit": False}}) == []
    bad = display_settings.validate({"interaction": {"zoom_key": "alt", "default_tool": "rotate", "auto_value_fit": 1, "other": "x"}})
    assert len(bad) == 4 and all(b.startswith("interaction.") for b in bad)
