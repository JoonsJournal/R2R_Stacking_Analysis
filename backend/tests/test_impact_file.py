"""걸음 0 영향보기 ② ④ §1-3: the impact summary kept per equipment × model — written whole beside the cause answers' way · what it
is of in the index · only the plane's parts (no pairs · bins · size) · pruned past MAX · [계산 파일 정리] clears its own folder."""
from __future__ import annotations

from app import causefile, impactfile


def test_the_summary_is_kept_and_read_back(tmp_path):
    ans = {"state": "ready", "cells": [{"ph": "settle", "y": "margin", "effect": -1.0}], "n_rolls": 6, "n_bars": 120, "fall": {"settle": {}},
           "order": ["settle"], "ys": ["margin"], "marks": {"margin": 2.0}, "pairs": {"x": 1}, "size": {"y": 2}}
    k = impactfile.key("c0ffee", "rt1")
    assert k != impactfile.key("c0ffee", "rt2") and len(k) == 16
    impactfile.write(tmp_path, k, ans, {"eq": "EQA", "product": "P1", "rolls": ["R1"]})
    got = impactfile.read(tmp_path, k)
    assert got["n_rolls"] == 6 and got["cells"][0]["effect"] == -1.0 and "pairs" not in got and "size" not in got
    assert impactfile.index(tmp_path)[k]["eq"] == "EQA"
    assert causefile.index(tmp_path) == {}  # (its own folder — the cause answers untouched)
    assert impactfile.clear(tmp_path) == 2 and impactfile.read(tmp_path, k) is None  # (the file and the index)
