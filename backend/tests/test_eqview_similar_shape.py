"""rc9 '비슷한 것 찾기 (시험)' §4 공통 모양 3D on made-up shapes: a twisted group (the four corners turn about the centre as the
bin goes up) comes back as [40][4][2] corners that turn the same way · the corners are the signals (camera c's X · Y) · the
band · the middle layer count · a chosen roll's own shape · no common shape → None; the answer (GET /eqview/base/shape) on
kept files never makes a base."""
from __future__ import annotations

import numpy as np

from test_eqview_similar import bar, group, roll
from test_partsbase import kept  # noqa: F401 — the fixture (kept roll files · the layers never read)

from app import main, partsbase
from app.eqview import base as B
from app.eqview import similar as SM

ARM = {"TL": (-1.0, 1.0), "BL": (-1.0, -1.0), "TR": (1.0, 1.0), "BR": (1.0, -1.0)}  # (the cameras FP1 ~ FP4 — the signals' order)
TURN = 0.05  # (µm of turn per µm of arm, per bin: the twist grows with the cell)


def twisted(scale: float = 1.0) -> np.ndarray:
    """[8 × 40]: each corner moves as a small turn of the bar about its centre, growing with the bin — (dx, dy) = θ(k) × (−y, x)."""
    th = scale * TURN * np.arange(B.BINS) * 20.0
    sh = np.zeros((B.S, B.BINS))
    for c, name in enumerate(SM.CORNER_ORDER):
        x, y = ARM[name]
        sh[c], sh[4 + c] = -y * th, x * th
    return sh


def tw_group(n_rolls=4, n_bars=8, scale=1.0, n_layers=400) -> dict:
    return group([roll(f"R{i}", [bar(f"R{i}B{k:02d}", twisted(scale if i < n_rolls - 1 else 2 * scale), 0.2, n_layers=n_layers) for k in range(n_bars)]) for i in range(n_rolls)])


def turn_of(corners: list) -> np.ndarray:
    """Per bin the bar's turn read from the corners: mean of (x·dy − y·dx) / |arm|² over the four."""
    a = np.asarray(corners, float)  # [40][4][2]
    out = np.zeros(len(a))
    for c, name in enumerate(SM.CORNER_ORDER):
        x, y = ARM[name]
        out += (x * a[:, c, 1] - y * a[:, c, 0]) / (x * x + y * y)
    return out / 4


def test_twisted_shape_comes_back_twisted():
    base = tw_group()
    o = SM.shape3d(base)
    assert o["bins"] == 40 and o["cams"] == ["TL", "BL", "TR", "BR"]
    c = np.asarray(o["corners"], float)
    assert c.shape == (40, 4, 2)
    t = turn_of(o["corners"])
    assert t[0] < 0.5 and t[-1] > 30 and np.all(np.diff(t) > 0)  # (the turn grows with the bin — one way)
    # the corners are the common shape's signals: camera c's X = signal c · its Y = signal 4 + c
    pe = np.asarray(base["P_ep"], float).reshape(8, 40)
    assert np.allclose(c[:, 2, 0], pe[2], atol=1e-3) and np.allclose(c[:, 1, 1], pe[5], atol=1e-3)
    assert len(o["band"]) == 2 and np.asarray(o["band"]).shape == (2, 40, 4, 2)
    lo, hi = np.asarray(o["band"][0]), np.asarray(o["band"][1])
    assert np.all(lo <= c + 1e-6) and np.all(c <= hi + 1e-6)
    assert o["n_layers"] == 400.0 and o["n_bars"] == 32 and o["uid"].startswith("R")
    assert "roll" not in o


def test_a_roll_overlaid_and_the_missing_roll_said():
    base = tw_group()
    o = SM.shape3d(base, "R3")  # (the last roll turns twice as far)
    assert o["roll_name"] == "R3" and o["roll_n"] == 8
    assert turn_of(o["roll"])[-1] > 1.6 * turn_of(o["corners"])[-1]
    assert SM.shape3d(base, "R9")["roll"] is None and SM.shape3d(base, "R9")["roll_why"] == "none"


def test_no_common_shape_is_none_and_layers_are_the_middle():
    assert SM.shape3d(None) is None
    assert SM.shape3d(group([roll("Z", [bar(f"ZB{k:02d}", twisted(), 0.2) for k in range(6)])])) is None  # (under 20 bars)
    rs = [roll(f"R{i}", [bar(f"R{i}B{k:02d}", twisted(), 0.2, n_layers=300 + 10 * k) for k in range(7)]) for i in range(3)]
    assert SM.shape3d(group(rs))["n_layers"] == 330.0


def test_shape_answer_reads_the_kept_base_only(kept):  # noqa: F811
    v0 = partsbase.version()
    assert main.eqview_base_shape("EQ1", "M1")["state"] == "missing" and partsbase.version() == v0
    main._base_make("EQ1", "M1")
    s = main.eqview_base_shape("EQ1", "M1", roll="R1")
    assert s["state"] == "ready" and s["eq"] == "EQ1" and len(s["corners"]) == 40 and len(s["corners"][0]) == 4
    assert s["roll_name"] == "R1" and (s["roll"] is None or len(s["roll"]) == 40)
