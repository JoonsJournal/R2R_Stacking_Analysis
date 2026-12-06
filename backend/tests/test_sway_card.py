"""걸음 0 S7 사행 §B-1 (switch swayCard): the card's pieces from the CD flow _sway already made — flow (≤ 1,500 bins) ·
ridge_x (as long as ridges) · wave (folded on the roll's period, 24 phase bins, top at 90°) · pp (top − bottom).
The step 0's synthetic: period 40 layers · ±6 µm sine + noise → pp ≈ 12 ± 1.5 · one top; no period → wave · pp None."""
from __future__ import annotations

import sys
import warnings
from pathlib import Path

import numpy as np

from app.causeanalysis import analyze as ca


def _ty(n_bars: int = 6, n: int = 400, P: int = 40, amp: float = 6.0, seed: int = 0) -> list[np.ndarray]:
    rng = np.random.default_rng(seed)
    i = np.arange(n_bars * n)
    y = amp * np.sin(2 * np.pi * i / P) + rng.normal(0, 0.5, len(i))
    return [y[k * n:(k + 1) * n] for k in range(n_bars)]


def test_the_wave_of_a_sine():
    ty = _ty()
    c = ca._sway_card([ty], [[40, 41]], 4)
    assert abs(c["pp"][0] - 12) <= 1.5
    med = np.asarray(c["wave"][0]["med"], float)
    assert len(med) == 24 and int(np.argmax(med)) == 6 and int(np.argmin(med)) in (17, 18, 19)  # (one top at 90° · its bottom half a turn on)
    assert all(a <= m <= b for a, m, b in zip(c["wave"][0]["q25"], med, c["wave"][0]["q75"]))
    assert len(c["flow"][0]) <= 1500 and len(c["ridge_x"][0]) == 2 and c["starts"][0] == [k * 400 for k in range(6)]


def test_a_long_roll_is_cut_to_1500_and_no_period_no_wave():
    long = [np.zeros(1000) for _ in range(5)]  # (5,000 layers → bins of 4)
    c = ca._sway_card([long], [[None, None]], 4)
    assert len(c["flow"][0]) <= 1500 and c["flow"][0][0]["x"] == 2
    assert c["wave"] == [None] and c["pp"] == [None]


def _scene(sid: str):
    sys.path.insert(0, str(Path(__file__).parent))
    import rolltrend_synth as sy
    from app.rolltrend.cases import analyse
    from app.rolltrend.settings import settings
    S = {**settings(), "min_effect_um": 1.0}
    warnings.simplefilter("ignore")
    rolls = [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in sy.scene_rolls(sid, size=10, seed=0)]
    return rolls, S, {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}


def test_the_meander_scene_x5_and_the_switch(monkeypatch):
    rolls, S, C = _scene("X5")
    f = ca._sway(rolls, S, C)
    assert f is not None and len(f["flow"]) == len(f["wave"]) == len(f["pp"]) == len(f["ridges"]) == len(rolls)
    assert all(len(rx) == len(rd) for rx, rd in zip(f["ridge_x"], f["ridges"]))
    assert any(p for p in f["pp"])
    monkeypatch.setattr(ca, "SWAY_CARD", False)
    g = ca._sway(rolls, S, C)
    assert g is not None and "flow" not in g and "wave" not in g


def test_main_places_to_the_matrix_cumulative_layers_all_or_none(monkeypatch):
    # (main._sway_cum: each bar's first cumulative layer (matrix.roll_cum) + the place inside it · NG per roll; one roll unplaced → none placed)
    import pandas as pd
    from app import main, matrix
    rolls = [{"roll": "R1", "model": "M", "layers": [{"uid": "a"}, {"uid": "b"}]}, {"roll": "R2", "model": "M", "layers": [{"uid": "c"}]}]
    fam = {"flow": [[{"x": 10, "y": 1.0}, {"x": 450, "y": 2.0}], [{"x": 5, "y": 0.5}]], "ridge_x": [[200], [5]], "starts": [[0, 400], [0]]}
    monkeypatch.setattr(main.agg, "ordered", lambda eq, m: pd.DataFrame({"roll_id": ["R1", "R1", "R2"]}))
    monkeypatch.setattr(matrix, "settings", lambda: {})
    monkeypatch.setattr(matrix, "roll_cum", lambda h, cfg, dmy=None: ({"a": 100, "b": 600, "c": 30}, 999))
    monkeypatch.setattr(main.quality, "bar_quality", lambda: pd.DataFrame({"final": [1.0, 3.0, 2.0]}, index=["a", "b", "c"]))
    f = {k: [list(v) for v in vs] for k, vs in fam.items()}
    main._sway_cum("EQ", rolls, f)
    assert f["x_kind"] == "cum" and [p["x"] for p in f["flow"][0]] == [110, 650] and f["ridge_x"][0] == [300] and f["flow"][1][0]["x"] == 35
    assert f["ng_roll"] == [{"ng": 1, "bars": 2}, {"ng": 1, "bars": 1}] and "starts" not in f
    monkeypatch.setattr(matrix, "roll_cum", lambda h, cfg, dmy=None: ({"a": 100, "b": 600}, 999))  # (c unplaced)
    g = {k: [list(v) for v in vs] for k, vs in fam.items()}
    main._sway_cum("EQ", rolls, g)
    assert g["x_kind"] == "place" and [p["x"] for p in g["flow"][0]] == [10, 450]
