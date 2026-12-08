"""상자 · 능선 · 밀도 걸음 3 (§5): the equipment ranking's five numbers — the same numbers as the screen's lib/box (numpy's
linear quantiles · the farthest 30 outside first · the rest counted)."""
import numpy as np

from app.compare import OUT_MAX, box_sum


def test_the_five_numbers_as_the_screen():
    s = box_sum(np.arange(1, 11, dtype=float), [f"b{i}" for i in range(10)])
    assert [round(s[k], 12) for k in ("q05", "q25", "q50", "q75", "q95")] == [1.45, 3.25, 5.5, 7.75, 9.55]  # (lib/box.test.ts)
    assert s["n"] == 10 and sorted(o["id"] for o in s["out"]) == ["b0", "b9"]  # (the two are equally far — numpy and the screen break that tie by a float) and s["outMore"] == 0


def test_the_points_outside_the_farthest_first_at_most_30():
    y = np.concatenate([np.arange(1000) / 1000, [-50, -40, 60, np.nan]])
    ids = [f"b{i}" for i in range(len(y))]
    s = box_sum(y, ids)
    far = int(((y < s["q05"]) | (y > s["q95"])).sum())
    assert len(s["out"]) == OUT_MAX and s["outMore"] == far - OUT_MAX and s["n"] == 1003
    assert [o["v"] for o in s["out"][:3]] == [60, -50, -40] and s["out"][0]["id"] == "b1002"


def test_nothing_to_say():
    assert box_sum(np.array([np.nan]), ["a"]) is None
