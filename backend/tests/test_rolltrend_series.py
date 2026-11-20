"""RC6 4-1 롤 경향 탭: the series the tab draws (app/rolltrend/series.py) — per mode / camera signal a value per bar with
its error, the row's trend and change point over the used bars, ρ per boundary, jitter, the parity change against the
roll's own, the type cell per bar; the API carries it per roll."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.series import ROWS, series  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}  # (RC8 Q41: the scenes are at the rc6 scale — growth 5 µm, σ 1.5 µm, no design margin — with that scale's µm floor; the margin rule (U-12 ~ U-19) is test_rolltrend_margin.py)


def test_rows_cells_and_lines():
    f = sy.roll("C3", seed=2)
    a = analyse(f, S)
    r = series(f, S, a)
    n = len(r["uids"])
    assert list(r["rows"]) == list(ROWS) and len(r["cams"]) == 8
    for row in list(r["rows"].values()) + list(r["cams"].values()):
        assert len(row["g"]) == len(row["se"]) == len(row["d"]) == n
    assert [c["kind"] for c in r["cell"]].count("bar") == len(a["outlier_bars"])
    assert len(r["rho"]) == len(r["jitter"]) == len(r["parity"]) == n and r["rho"][0] is None


def test_a_growing_roll_has_grow_cells_and_a_trend_on_its_mode():
    """A1 (MD shift grows in every bar): most cells say "grow" on Tx; the start value's row is centred on the roll."""
    f = sy.roll("A1", seed=2)
    r = series(f, S, analyse(f, S))
    grow = [c for c in r["cell"] if c["kind"] == "grow"]
    assert len(grow) >= 0.8 * len(r["cell"]) and {c["mode"] for c in grow} == {"Tx"}
    assert abs(np.nanmedian([x for x in r["rows"]["Tx"]["d"] if x is not None])) < 1e-6


def test_left_out_bars_do_not_make_the_lines():
    f = sy.roll("B5", seed=2)
    r_all = series(f, S, analyse(f, S))
    uids = r_all["uids"]
    ex = set(uids[:5])
    r = series(f, S, analyse(f, S, ex), ex)
    assert r["used"][:5] == [False] * 5 and all(r["used"][5:])
    ln = r["rows"]["Tx"]["d_line"]["line"]
    assert ln is None or ln["from"] >= 5
    cp = r["rows"]["Tx"]["d_line"]["cp"]
    assert cp is None or cp["at"] > 5


def test_the_parity_change_leaves_the_design_stagger_out():
    """The design's odd/even stagger is the same in every bar — the row shows only its change (about 0 µm here)."""
    f = sy.roll("A1", seed=2)
    r = series(f, S, analyse(f, S))
    assert np.nanmedian([x for x in r["parity"] if x is not None]) < 1.0


def test_a_roll_without_usable_bars_has_the_full_shape():
    """RC7 (bundle 1 Chrome check): a roll whose bars are all skipped (too few layers) — the same keys as any roll, so
    ③'s roll-trend tab does not break on it (it emptied the whole screen on the 1100-roll seed)."""
    full = {"uids", "labels", "used", "rows", "cams", "main", "rho", "jitter", "parity", "cell"}
    out = series({"bars": [{"uid": "u1", "label": "Bar1", "skip": "층 부족"}]}, settings(), {"enough": False})
    assert set(out) == full and out["uids"] == [] and out["used"] == []
