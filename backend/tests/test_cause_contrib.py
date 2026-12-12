"""The variation's split (causeanalysis/contrib — S7_차례5_걸음3_걸음0_AA §4 ① ~ ⑪ · 검토 S7-56a §3 ⑫ ~ ⑮ · D2 §8.8).
Each test fails when what it guards is taken out."""
from __future__ import annotations

import json
import sys
import warnings
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_synth as sy  # noqa: E402

from app.causeanalysis import analyze as ca  # noqa: E402
from app.causeanalysis import contrib as ct  # noqa: E402
from app.rolltrend.cases import analyse  # noqa: E402
from app.rolltrend.modes import DEFAULT_ETA, DEFAULT_XI, MODES, modes  # noqa: E402
from app.rolltrend.settings import settings  # noqa: E402

S = {**settings(), "min_effect_um": 1.0}
C = {**ca.settings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}
XI, ETA = DEFAULT_XI, DEFAULT_ETA


def signals(md: dict) -> list[float]:
    """Eight camera signals (4 DX · 4 DY) whose modes are md (the modes are orthogonal — exact)."""
    g = lambda k: md.get(k, 0.0)  # noqa: E731
    u = g("Tx") + XI * g("Sx") + ETA * g("Ax") + XI * ETA * g("Kx")
    v = g("Ty") + ETA * g("Sy") + XI * g("By") + XI * ETA * g("Ky")
    return [*map(float, u), *map(float, v)]


def bar(D: dict, E: dict, n: int = 200, sigma: float = 0.0, gap: float = 0.0) -> dict:
    Es = signals(E)
    return {"n_layers": n, "gap_before_min": gap, "f": {"D": signals(D), "E": Es, "g": [e * 100 / n for e in Es], "se_g": [0.01] * 8, "sigma": [sigma] * 8}}


def roll(name: str, bars: list[dict]) -> dict:
    return {"roll": name, "model": "M", "feat": {"roll": name, "xi": XI.tolist(), "eta": ETA.tolist(), "bars": bars}, "analysis": {}}


def scene(roll_sd=0.0, bar_sd=1.0, grow=0.0, n_rolls=6, n_bars=12, seed=1, sigma=0.0) -> list[dict]:
    rng = np.random.default_rng(seed)
    out = []
    for i in range(n_rolls):
        off = rng.normal(0, roll_sd)
        out.append(roll(f"R{i}", [bar({"Tx": off + rng.normal(0, bar_sd)}, {"Sx": grow}, sigma=sigma) for _ in range(n_bars)]))
    return out


def direct_T(rolls: list[dict], k: int = 4001) -> float:
    """Σ_bars Σ_modes mean_u (D + E·u − c̄_m)² on a fine grid — the layers' own sum (the straight picture)."""
    from app.rolltrend.light import bar_modes
    u = np.linspace(0, 1, k)
    allc = {m: [] for m in MODES}
    xs = []
    for r in rolls:
        bm = bar_modes(r["feat"], ct._bars(r["feat"]))
        for j in range(len(ct._bars(r["feat"]))):
            xs.append({m: bm["D"][m][j] + bm["E"][m][j] * u for m in MODES})
            for m in MODES:
                allc[m].append(bm["D"][m][j] + bm["E"][m][j] / 2)
    cbar = {m: float(np.mean(allc[m])) for m in MODES}
    return float(sum(np.mean((x[m] - cbar[m]) ** 2) for x in xs for m in MODES))


def real(sid: str) -> list[dict]:
    warnings.simplefilter("ignore")
    fs = sy.scene_rolls(sid, size=10, seed=0)
    return [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in fs]


def test_01_parts_add_up_and_equal_the_layers():
    rolls = scene(roll_sd=3, bar_sd=1, grow=2)
    out = ct.contribution(rolls, [], S, C)
    for md in out["modes"]:
        assert md["share"] == pytest.approx(md["roll"] + md["bar"] + md["layer"], abs=0.03)
    assert sum(md["share"] for md in out["modes"]) == pytest.approx(100, abs=0.05)
    assert out["where"]["roll"] + out["where"]["bar"] + out["where"]["layer"] == pytest.approx(100, abs=0.05)
    T = sum(v["roll"] + v["bar"] + v["layer"] for v in ct.parts(ct.stats(rolls, [], C))["modes"].values())
    assert T == pytest.approx(direct_T(rolls), rel=1e-3)


def test_02_rolls_planted_then_names_shuffled():
    rolls = scene(roll_sd=6, bar_sd=0.5)
    out = ct.contribution(rolls, [], S, C)
    assert out["where"]["roll"] > out["where"]["bar"] > out["where"]["layer"] - 1e-9
    rng = np.random.default_rng(7)
    allb = [b for r in rolls for b in r["feat"]["bars"]]
    rng.shuffle(allb)
    mixed = [roll(f"R{i}", allb[i * 12:(i + 1) * 12]) for i in range(6)]
    out2 = ct.contribution(mixed, [], S, C)
    assert out2["where"]["bar"] > out2["where"]["roll"]  # (the order: a roll's mean first, then the bars around it)


def test_03_growth_planted_inside_the_bar():
    rolls = scene(roll_sd=0.0, bar_sd=0.2, grow=8)
    out = ct.contribution(rolls, [], S, C)
    assert out["where"]["layer"] > out["where"]["roll"] and out["where"]["layer"] > out["where"]["bar"]


def test_04_settling_planted_its_mode_explained():
    rolls = real("X1")  # (X1: settling planted)
    res = ca.analyze(rolls, S, C)
    fam = next(f for f in res["contrib"]["families"] if f["key"] == "settle")
    assert fam["sized"] and fam["x"] > 0 and 0 <= fam["q"] <= 1
    none = ca.analyze(real("X14"), S, C)["contrib"]  # (X14: nothing planted)
    assert not any(f.get("x") for f in none["families"])


def test_05_two_on_one_mode_from_what_is_left():
    rolls = real("X1")
    settle = ca._settle(rolls, S, C)
    m = settle["mode"]
    fake = {"key": "radius", "mode": m, "per_roll": [1.0] * len(rolls), "tests": {"shape": "linear"}}
    out = ct.contribution(rolls, [settle, fake], S, C)
    xs = {f["key"]: f["x"] for f in out["families"]}
    share = next(md["roll"] + md["bar"] for md in out["modes"] if md["mode"] == m)
    assert xs["settle"] >= 0 and xs["radius"] >= 0 and xs["settle"] + xs["radius"] <= share + 1e-6
    assert sum(xs.values()) + out["rest"] == pytest.approx(100, abs=0.05)
    alone = ct.contribution(rolls, [fake], S, C)  # (radius first: it takes what settling would have — the order matters)
    assert next(f["x"] for f in alone["families"]) >= xs["radius"] - 1e-6


def test_06_four_rolls_no_interval():
    out = ct.contribution(scene(roll_sd=2, n_rolls=4), [], S, C)
    assert out["enough"] is False and out["why"] == "rolls" and "ci" not in out["where"] and out["fold"]["A"] == "all"


def test_07_same_material_same_interval():
    a = ct.contribution(scene(roll_sd=2, bar_sd=1), [], S, C)
    b = ct.contribution(scene(roll_sd=2, bar_sd=1), [], S, C)
    assert json.dumps(a, sort_keys=True) == json.dumps(b, sort_keys=True)
    other = scene(roll_sd=2, bar_sd=1)
    other[2] = scene(roll_sd=2, bar_sd=1, seed=99)[2]
    c = ct.contribution(other, [], S, C)
    assert c["where"]["ci"] != a["where"]["ci"]


def test_08_fold_follows_the_widths():
    for seed in range(6):
        out = ct.contribution(scene(roll_sd=3, bar_sd=1.5, grow=1, seed=seed, n_rolls=5), [], S, C)
        w = out["where"]["ci"]["roll"][1] - out["where"]["ci"]["roll"][0]
        assert (out["fold"]["A"] != "none") == (w > out["where"]["roll"])


def test_09_unsized_have_no_band():
    fams = [{"key": k, "mode": "Ty"} for k in ("sway", "cam_flip", "cam_noise", "cam_step", "jig")]
    out = ct.contribution(scene(roll_sd=2), fams, S, C)
    assert all(f["sized"] is False and "x" not in f for f in out["families"]) and out["rest"] == pytest.approx(100)
    assert out["cam_step"] is True


def test_10_modes_orthogonal():
    rng = np.random.default_rng(3)
    for _ in range(20):
        u, v = rng.normal(0, 5, 4), rng.normal(0, 5, 4)
        md = modes(u, v, XI, ETA)
        assert sum(x ** 2 for x in md.values()) == pytest.approx(0.25 * (u ** 2).sum() + 0.25 * (v ** 2).sum())


def _close(a, b, rel=1e-9, abs_=1e-12) -> bool:
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(_close(a[k], b[k], rel, abs_) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(_close(x, y, rel, abs_) for x, y in zip(a, b, strict=True))
    if isinstance(a, float) or isinstance(b, float):
        if a is None or b is None:
            return a is b
        return a == pytest.approx(b, rel=rel, abs=abs_, nan_ok=True)
    return a == b


def test_11_settle_radius_answers_as_before(monkeypatch):
    monkeypatch.setattr(ca, "SETTLE_CARD", False)  # (걸음 0 S7 자리 잡기: the switch off → the answer exactly as before)
    monkeypatch.setattr(ca, "RADIUS_CARD", False)  # (걸음 0 S7 변하는 모양: the same)
    exp = json.loads((Path(__file__).parent / "data" / "contrib_settle_radius_before.json").read_text(encoding="utf-8"))
    for sid, want in exp.items():
        rolls = real(sid)
        got = json.loads(json.dumps({"settle": ca._settle(rolls, S, C), "radius": ca._radius(rolls, S, C)}, sort_keys=True, default=float))
        assert _close(got, want), sid  # (to 1e-9 — the answers were kept on macOS; Linux · Windows differ in the last bits: release CI 12/12)


def test_12_covered_share_equals_the_layers(monkeypatch):
    from app.rolltrend import features as _F  # (U-194: the scene's σ is the true one — the shares are right with SIGMA_SHARE 'true'; 'old' keeps the old numbers)
    monkeypatch.setattr(_F, "SIGMA_SHARE", "true")
    rng = np.random.default_rng(5)
    sig = 1.5
    rolls = scene(roll_sd=2, bar_sd=1, grow=3, sigma=sig)
    out = ct.contribution(rolls, [], S, C)
    # the layers themselves: the straight picture + jitter of σ in every signal → per mode ¼ · 4 · σ²/4 … = ¼ Σ σ²
    from app.rolltrend.light import bar_modes
    n_l, tot, straight = 400, 0.0, 0.0
    u = np.linspace(0, 1, n_l)
    cb = {m: np.mean([np.mean(bar_modes(r["feat"], ct._bars(r["feat"]))["D"][m] + bar_modes(r["feat"], ct._bars(r["feat"]))["E"][m] / 2) for r in rolls]) for m in MODES}
    W = np.array([[modes(e[:4], e[4:], XI, ETA)[m] for m in MODES] for e in np.eye(8)])  # (signals → modes: linear)
    for r in rolls:
        bm = bar_modes(r["feat"], ct._bars(r["feat"]))
        for j in range(len(ct._bars(r["feat"]))):
            nm = rng.normal(0, sig, (n_l, 8)) @ W  # (jitter of σ in every signal, as modes)
            for k, m in enumerate(MODES):
                line = bm["D"][m][j] + bm["E"][m][j] * u - cb[m]
                straight += float(np.mean(line ** 2))
                tot += float(np.mean((line + nm[:, k]) ** 2))
    assert out["covered_pct"] == pytest.approx(100 * straight / tot, abs=2.0)


def test_13_radius_only_where_found_shape_as_answered():
    rolls = real("X7")
    rad = ca._radius(rolls, S, C)
    assert rad is not None
    some = {**rad, "per_roll": [x if i % 2 == 0 else None for i, x in enumerate(rad["per_roll"])], "tests": {**rad["tests"], "shape": "end_only"}}
    out = ct.contribution(rolls, [some], S, C)
    f = out["families"][0]
    assert f["shape"] == "end_only" and f["n_fit"] == sum(1 for i, x in enumerate(rad["per_roll"]) if x is not None and i % 2 == 0)
    lin = ct.contribution(rolls, [{**some, "tests": {**some["tests"], "shape": "linear"}}], S, C)
    assert lin["families"][0]["x"] != f["x"]  # (the shape is the answer's — not chosen again per roll)
    assert f["chance_q"] == pytest.approx(1 * f["n_fit"] / out["n_bars"], abs=1e-4)


def test_14_rolls_alone_unsure_merge_keeps_inside():
    hits = 0
    for seed in range(12):
        out = ct.contribution(scene(roll_sd=0.4, bar_sd=1.0, grow=4, seed=seed, n_rolls=5, n_bars=10), [], S, C)  # (rolls barely apart · five)
        if out["fold"]["A"] == "merge":
            hits += 1
            lo, hi = out["where"]["ci"]["layer"]
            assert hi - lo <= out["where"]["layer"]  # (the inside stands — only rolls vs bars is folded)
    assert hits >= 6


def test_15_small_variation_not_drawn():
    out = ct.contribution(scene(roll_sd=0.05, bar_sd=0.05, grow=0.05), [], S, C)
    assert out["enough"] is False and out["why"] == "small"
