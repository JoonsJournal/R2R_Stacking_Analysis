"""RC7 검토 R5-4: the analyzer's settings are read once per change of the files (heavy.key() asks per roll — reading two
small files thousands of times was slow on Windows); an override written later is seen at once, a caller's copy is its own."""
from __future__ import annotations

import json
import os

from app.rolltrend import settings as st


def test_settings_follow_the_override_file_and_copies_are_independent(tmp_path, monkeypatch):
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    base = st.settings()
    d0 = st.digest()
    a = st.settings()
    a["changed_by_a_caller"] = 1
    assert "changed_by_a_caller" not in st.settings() and st.digest() == d0
    key, sub = next((k, j) for k, v in base.items() if isinstance(v, dict)
                    for j, x in v.items() if isinstance(x, (int, float)) and not isinstance(x, bool))
    p = tmp_path / "rolltrend_overrides.json"
    p.write_text(json.dumps({key: {sub: base[key][sub] + 1}}), encoding="utf-8")
    os.utime(p, ns=(1, 1_000_000_000))  # (a stamp of its own even within one clock tick)
    assert st.settings()[key][sub] == base[key][sub] + 1 and st.digest() != d0
    p.unlink()
    assert st.settings() == base and st.digest() == d0 and st.digest({}) == d0


def test_settings_are_not_read_again_while_the_files_stay(tmp_path, monkeypatch):
    monkeypatch.setenv("R2R_CONFIG_DIR", str(tmp_path))
    st.settings()
    n = 0
    real = st._load
    def count():
        nonlocal n
        n += 1
        return real()
    monkeypatch.setattr(st, "_load", count)
    for _ in range(200):
        st.settings(); st.digest()
    assert n == 0
