"""걸음 0 사행 셈 (U-210 · rc9) §3: the meander's period and amplitude on synthetic rolls (no names) — 5 rolls × 20 bars ·
bar layers 150 ~ 400 · jitter 2.1 µm. S-1 the first positive lobe's top · S-2 a sine per window (its own period · phase) ·
S-3 P1's wave per window. Before (the reviewer's numbers): true ±5 → '물결 ±' 0.3 ~ 1.2 · period 150 → 133 ~ 140."""
from __future__ import annotations

import numpy as np
import pytest

from app.causeanalysis import analyze as ca
from app.rolltrend.settings import settings


def _roll(P=38.4, A=5.0, nb=20, L=None, dummy=0, unwind=None, growth=0.0, jit=2.1, seed=0, sway=True):
    rng = np.random.default_rng(seed)
    bars, ph = [], 0.0
    for i in range(nb):
        n = L or int(rng.integers(150, 400))
        p = P if unwind is None else P + (unwind - P) * i / (nb - 1)
        idx = np.arange(n)
        if sway:
            ang = ph + 2 * np.pi * np.arange(1, n + 1) / p
            y = A * np.sin(ang)
            ph = ang[-1] + 2 * np.pi * dummy / p  # (dummy layers between the bars: the sheet went on, unmeasured)
        else:
            y = np.zeros(n)
        y = y + growth * idx / n + rng.normal(0, jit, n)
        v = np.zeros((n, 4, 2))
        v[:, :, 1] = y[:, None] + rng.normal(0, 0.01, (n, 4))
        bars.append({"uid": f"b{seed}_{i}", "v": v, "odd": idx % 2 == 0, "layer": idx + 1})
    return {"roll": f"R{seed}", "layers": bars, "feat": {}}


def _sway(**k):
    return ca._sway([_roll(seed=s, **k) for s in range(5)], settings(), ca.settings())


@pytest.mark.parametrize("P, lo, hi", [(38.4, 37.2, 39.6), (150.0, 145.0, 155.0)])
@pytest.mark.parametrize("clean", [False, True])
def test_a_decimal_and_a_long_period_with_their_amplitude(P, lo, hi, clean, monkeypatch):
    """Off: S-1 · S-2 alone · on: the long branch apart (검토 S8-15h §3 — the flow as it is under a 4-layer mean) — both find them."""
    monkeypatch.setattr(ca, "SWAY_CLEAN", clean)
    f = _sway(P=P)
    assert f is not None and f["v"] == ca.sway_v() and lo <= f["period"] <= hi
    if clean:
        assert f["kind"] == "long"
    assert all(4.0 <= a <= 6.0 for a in f["per_roll"]) and all(8.0 <= pp <= 12.0 for pp in f["pp"])  # ('물결 ±' = pp ÷ 2 · 80 ~ 120 %)
    w = f["windows"][0]
    assert all({"a", "b", "P", "A", "ph"} <= set(x) for x in w if x)
    med = np.asarray([np.nan if x is None else x for x in f["wave"][0]["med"]], float)
    assert int(np.nanargmax(med)) == 6  # (each window folded on its own phase — the top at 90°)


def test_dummy_layers_between_the_bars_keep_the_amplitude():
    f = _sway(P=38.0, dummy=3)
    assert f is not None and min(f["per_roll"]) >= 4.0


def test_an_unwinding_period_is_said_and_its_amplitude_kept():
    f = _sway(P=38.0, unwind=13.0)
    assert f is not None and f["tests"]["T12"] == "unwind" and all(f["approx"]) and min(f["per_roll"]) >= 3.0


@pytest.mark.parametrize("k", [{"growth": 20.0}, {"L": 1000}])
def test_no_meander_is_not_made(k):
    assert _sway(sway=False, **k) is None


def test_period_top_not_the_first_bump():
    rng = np.random.default_rng(3)
    x = 5 * np.sin(2 * np.pi * np.arange(1500) / 150) + rng.normal(0, 2.1, 1500)
    k, h = ca._period_top(x, 2, 400)
    assert k is not None and 145 <= k <= 155 and h >= 0.3
    assert ca._period_top(5 * np.sin(2 * np.pi * np.arange(900) / 400), 2, 300) == (None, 0.0)  # (the lobe cut by the range's end)


def test_p1_takes_the_window_waves_to_half():
    """S-3: the roll's wave per window → P1 at half the amplitude: measured again, about half · a layer in no window: unchanged."""
    from app.assume import sway, transforms as T
    lay = _roll(P=38.4, seed=1)["layers"]
    m = sway.roll_wave(lay, 4)
    assert m is not None and 4.0 <= m["now"] <= 6.0 and 37.2 <= m["P"] <= 39.6
    new = [{**b, "v": T.p1_apply({"sway": {"model": m, "uid": b["uid"]}}, b["v"], m["now"] / 2)} for b in lay]
    m2 = sway.roll_wave(new, 4)
    assert m2 is not None and 0.35 * m["now"] <= m2["now"] <= 0.65 * m["now"]
    w = sway.wave_at({**m, "wins": [{"a": 0, "b": 10, "P": 20.0, "A": 1.0, "ph": 0.0}]}, lay[0]["uid"], 30)
    assert np.all(w[10:] == 0) and np.any(w[:10] != 0)


def test_scene_x23_reads_its_true_wave():
    """The screens' scene X23 (gen_scene_files — 사행 38.4층 · ±6 µm): the period 38.4 ± 3 % · '물결 ±' 80 ~ 120 % of 6."""
    import sys
    import warnings
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).parent))
    import rolltrend_synth as sy
    from app.rolltrend.cases import analyse
    warnings.simplefilter("ignore")
    S = {**settings(), "min_effect_um": 1.0}
    rolls = [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in sy.scene_rolls("X23", size=10, seed=0)]
    f = ca._sway(rolls, S, {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}})
    assert f is not None and 37.2 <= f["period"] <= 39.6 and all(4.8 <= a <= 7.2 for a in f["per_roll"])


def _scene_sway(sid: str):
    import sys
    import warnings
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).parent))
    import rolltrend_synth as sy
    from app.rolltrend.cases import analyse
    warnings.simplefilter("ignore")
    S = {**settings(), "min_effect_um": 1.0}
    rolls = [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in sy.scene_rolls(sid, size=10, seed=0)]
    return ca._sway(rolls, S, {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}})


def test_sway_clean_off_is_as_before_and_on_reads_the_short_ones(monkeypatch):
    """검토 S8-15 §3 (S-4 · S-6 ~ S-8 behind swayClean): off — the answers as now (X24 · X28 · X29 none · version 2). On — X24 (3.4
    layers ±1.5) found 3.3 ~ 3.5 · ± 1.2 ~ 1.8 · 'short' / X28 (a parity split growing in the bar, no meander) none / X29 (a 4-layer
    step) 4.0 / X23 · X5 as before ('long') · version 3."""
    monkeypatch.setattr(ca, "SWAY_CLEAN", False)
    assert _scene_sway("X24") is None and _scene_sway("X28") is None and _scene_sway("X29") is None and ca.sway_v() == 2
    off23 = _scene_sway("X23")
    monkeypatch.setattr(ca, "SWAY_CLEAN", True)
    f = _scene_sway("X24")
    assert f is not None and f["kind"] == "short" and 3.3 <= f["period"] <= 3.5 and all(1.2 <= a <= 1.8 for a in f["per_roll"]) and f["v"] == 7 and f["small_rolls"] == 0
    assert _scene_sway("X28") is None
    g = _scene_sway("X29")  # (the 4-layer step's sine ± 1.26 µm — each bar fitted on its own (short period): found)
    assert g is not None and not g.get("note") and abs(g["period"] - 4.0) <= 0.1 and all(1.0 <= a <= 1.5 for a in g["per_roll"])
    on23 = _scene_sway("X23")
    assert on23["kind"] == "long" and abs(on23["period"] - off23["period"]) <= 0.2 and abs(np.median(on23["per_roll"]) - np.median(off23["per_roll"])) <= 0.3


def test_the_share_table_is_white_noise_99():
    """검토 S8-15a §1 (다): the table made again — the same numbers (seed · draws · lengths) · the floor · interpolation between."""
    rng = np.random.default_rng(20261216)
    for n, want in ca.SHARE_TABLE:
        got = float(np.quantile([ca._spectrum_peak(rng.normal(0, 1, n))[1] for _ in range(2000)], 0.99))
        assert abs(got - want) < 5e-4, (n, got, want)
    assert ca.share_min(64) == pytest.approx(0.4357) and ca.share_min(4096) == 0.1 and 0.1749 > ca.share_min(240) > 0.1244


def test_settle_after_a_stop():
    """걸음 0 견줌줄 §3: the roll's start A 6 µm · after a long stop A 6 · after a short stop 0 → the long line lies on the start's ·
    the short near 0 · the minutes said · fewer than 3 starts: no line."""
    rng = np.random.default_rng(7)
    ys, gaps, settled = [], [], []
    for r in range(4):
        n = 40
        y = 6.0 * np.exp(-np.arange(n) / 2.0) + rng.normal(0, 0.05, n)
        g = [None] + [1.0] * (n - 1)
        g[15], g[28] = 60.0 + r, 12.0 + r  # (a long stop · a short one in each roll)
        y[15:] += 6.0 * np.exp(-np.arange(n - 15) / 2.0)  # (after the long stop: settles again)
        ys.append(y), gaps.append(g), settled.append(8)
    a = ca._settle_after(ys, gaps, settled, 10.0)
    assert a["start"]["n"] == 4 and a["long"]["n"] == 4 and a["short"]["n"] == 4
    assert abs(a["long"]["med"][0] - a["start"]["med"][0]) < 0.5 and a["start"]["med"][0] > 5 and a["short"]["med"][0] < 0.5
    assert a["long"]["min_from"] >= 60 and a["short"]["min_to"] <= 15
    b = ca._settle_after(ys[:2], gaps[:2], settled[:2], 10.0)
    assert b["long"]["n"] == 2 and b["long"]["med"] is None



def test_the_field_shapes_x30_x31_x32(monkeypatch):
    """검토 S8-15g §2-4 (swayClean on · min_effect 2): X30 4.6 → 3.6 layers ± 1.5 → short · end ÷ start 0.78 ± 0.05 · read 'unwind_roll' /
    X31 ± 0.6 · 4.3 → not a family · 'small' / X32 the odd − even difference jumps ± 20 mid bar → not a meander · 'parity' ± 20."""
    monkeypatch.setattr(ca, "SWAY_CLEAN", True)
    import sys
    import warnings
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).parent))
    import rolltrend_synth as sy
    from app.rolltrend.cases import analyse
    warnings.simplefilter("ignore")
    S = {**settings(), "min_effect_um": 2.0}
    run = lambda sid: ca._sway([{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]}  # noqa: E731
                                for f in sy.scene_rolls(sid, size=10, seed=0)], S, {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}})
    a = run("X30")
    assert a["kind"] == "short" and 0.73 <= a["end_ratio"] <= 0.83 and a["read"] == "unwind_roll" and all(1.2 <= x <= 1.8 for x in a["per_roll"])
    b = run("X31")
    assert b["note"] == "small" and b["amp"] < 1.0 and abs(b["period"] - 4.3) < 0.2
    c = run("X32")
    assert c["note"] == "parity" and 16 <= c["amp"] <= 24


def test_the_card_material_window_share_and_period_map(monkeypatch):
    """판 2 다시 §9 · 검토 S8-15g §2-5: each window has its spectrum share · per roll the period map (rows 2 ~ 400 log · ≤ 64 columns ·
    each column's shares) — X24's columns peak in the band holding 3.4 layers."""
    monkeypatch.setattr(ca, "SWAY_CLEAN", True)
    f = _scene_sway("X24")
    assert all("share" in w for roll in f["windows"] for w in roll if w)
    rows, cols = f["pmap"]["rows"], f["pmap"]["cols"]
    assert len(rows) == ca.PMAP_ROWS + 1 and len(cols) == len(f["per_roll"]) and all(len(c) <= 64 for c in cols)
    band = next(i for i in range(ca.PMAP_ROWS) if rows[i] <= 3.4 < rows[i + 1])
    assert all(int(np.argmax(col)) in (band - 1, band, band + 1) for col in cols[0])


def test_end_ratio_by_a_theil_sen_line():
    """검토 S8-17 §4: six windows or more → a Theil–Sen line's end ÷ start (4.6 → 3.6 with 7 % jitter reads ~0.78 · a steady period
    reads 'unwinding' in ≤ 3 of 100) · three to five → the last ÷ the first · under two → none."""
    rng = np.random.default_rng(3)
    w = lambda ps: [{"P": p, "A": 1.0} for p in ps]  # noqa: E731
    assert ca._end_ratio(w([4.0])) is None and ca._end_ratio([None, None]) is None
    assert ca._end_ratio(w([4.0, 5.0, 3.0])) == 0.75
    got = [ca._end_ratio(w(np.linspace(4.6, 3.6, 8) * rng.normal(1, 0.07, 8))) for _ in range(400)]
    assert 0.74 <= float(np.median(got)) <= 0.82 and np.mean(np.array(got) < 0.85) >= 0.8
    steady = [ca._end_ratio(w(4.2 * rng.normal(1, 0.07, 8))) for _ in range(100)]
    assert sum(r < 0.85 for r in steady) <= 3
