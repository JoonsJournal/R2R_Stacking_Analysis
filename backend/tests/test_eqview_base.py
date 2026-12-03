"""rc6 '성분 바탕' 걸음 1 (S7_rc6_걸음0_성분_바탕 §6 ① ③): the base of one equipment × model on made-up shapes —
the representative bar is the one with the least noise · two shapes 50 : 50 → 'split' · a restarted bar · a size off ·
a layer count off · a minority verdict are not candidates · LOO (a roll of six: a bar's correlation falls when its own is
left out) · ★ ◆ ◇ · two rolls → no marks · cameras = modes (correlation · 'n 배' the same, distance ½)."""
from __future__ import annotations

import numpy as np

from app.eqview import base as B
from app.rolltrend.modes import DEFAULT_ETA, DEFAULT_XI, modes

RNG = np.random.default_rng(7)
SHAPE = np.sin(np.linspace(0, 3 * np.pi, B.BINS))[None, :] * np.array([3, -2, 1.5, -1, 2.5, -1.5, 1, -0.5])[:, None]  # [8 × 40]
OTHER = np.cos(np.linspace(0, 2 * np.pi, B.BINS))[None, :] * np.array([-1, 2, 3, -2.5, 1, 1.5, -3, 2])[:, None]  # (another shape)


def bar(uid: str, shape: np.ndarray, noise: float, scale: float = 1.0, gap: float | None = 1.0, n_layers: int = 400, status: str = "valid", skip: str | None = None) -> dict:
    D = RNG.normal(0, 5, 8)
    tr = D[:, None] + scale * shape + RNG.normal(0, noise, shape.shape)
    return {"uid": uid, "label": uid, "status": status, "n_layers": n_layers, "t0": f"2026-11-01T{uid[-2:]}", "gap_before_min": gap, "skip": skip,
            "f": {"trace": tr.tolist(), "D": D.tolist(), "n_layers": n_layers}}


def roll(name: str, bars: list[dict]) -> dict:
    return {"roll": name, "equip_id": "EQ1", "product": "M1", "bars": bars}


def group(rolls: list[dict]) -> dict:
    return B.build([B.reduce(r) for r in rolls], gap_minutes=30.0)


def make_rolls(n_rolls=4, n_bars=8, shapes=None) -> list[dict]:
    out = []
    for i in range(n_rolls):
        sh = (shapes or [SHAPE])[i % len(shapes or [SHAPE])]
        out.append(roll(f"R{i}", [bar(f"R{i}B{k:02d}", sh, noise=0.4 + 0.1 * ((i * n_bars + k) % 5)) for k in range(n_bars)]))
    return out


def test_representative_is_the_quietest_bar_and_split_when_two_shapes():
    rolls = make_rolls()
    rolls[2]["bars"][3] = bar("R2B03", SHAPE, noise=0.05)  # (the quietest)
    out = B.rep(group(rolls))
    assert out["why"] is None and out["bar"]["uid"] == "R2B03" and out["bar"]["r"] > 0.95 and not out["bar"]["weak"]
    split = B.rep(group(make_rolls(shapes=[SHAPE, -SHAPE])))  # (two branches 50 : 50 — their median is near nothing)
    assert split["why"] == "split" and "bar" not in split


def test_left_out_candidates():
    rolls = make_rolls()
    rolls[0]["bars"][0] = bar("R0B00", SHAPE, noise=0.01)            # (a roll's first bar — restarted: never)
    rolls[1]["bars"][4] = bar("R1B04", SHAPE, noise=0.01, gap=45.0)  # (after a 45-minute stop)
    rolls[1]["bars"][5] = bar("R1B05", SHAPE, noise=0.01, scale=1.6) # (size 1.6 ×)
    rolls[2]["bars"][4] = bar("R2B04", SHAPE, noise=0.01, n_layers=300)  # (layers 25 % off)
    rolls[3]["bars"][4] = bar("R3B04", SHAPE, noise=0.01, status="ng")   # (the minority verdict)
    rolls[3]["bars"][5] = bar("R3B05", SHAPE, noise=0.02)                # (the one that may be picked)
    g = group(rolls)
    by = {b["uid"]: b for b in g["bars"]}
    assert by["R0B00"]["restart"] and by["R1B04"]["restart"] and by["R2B04"]["layers_off"] and by["R1B05"]["size_ep"] > B.SIZE_HI
    assert B.rep(g)["bar"]["uid"] == "R3B05"
    assert B.rep(g, excluded={"R3B05"})["bar"]["uid"] not in {"R0B00", "R1B04", "R1B05", "R2B04", "R3B04", "R3B05"}
    after_short = make_rolls(n_rolls=1, n_bars=8)[0]
    after_short["bars"][2] = {**after_short["bars"][2], "skip": "층 수 부족"}
    b2 = {b["order"]: b for b in group([after_short] + make_rolls()[1:])["bars"] if b["roll"] == "R0"}
    assert b2[3]["restart"] and b2[2]["why"] == "층 수 부족"  # (the bar after a short one restarted · the short one kept in order with its reason)


def test_loo_lowers_a_bars_own_correlation():
    rolls = make_rolls(n_rolls=4, n_bars=6)
    g = group(rolls)
    b = next(x for x in g["bars"] if x["roll"] == "R1" and x["order"] == 2)
    X = B.reduce(rolls[1])["X"].astype(float)
    with_own = float(B._r(X[2], np.median(X, axis=0)))
    assert b["r_roll"] < with_own  # (six bars — held against the other five's median)


def test_marks_star_diff_and_two_rolls_none():
    rolls = make_rolls(n_rolls=5, n_bars=8)
    rolls[4] = roll("R4", [bar(f"R4B{k:02d}", 0.6 * SHAPE + 0.6 * OTHER, noise=0.4) for k in range(8)])  # (a roll of another shape)
    out = B.rep(group(rolls))
    assert out["diff"]["roll"] == "R4" and out["diff"]["mark"] == "◆" and out["star"]["roll"] != "R4"
    mild = B.rep(group(make_rolls(n_rolls=5, n_bars=8)))
    assert mild["diff"]["mark"] in ("◆", "◇") and mild["diff"]["times"] is not None
    two = B.rep(group(make_rolls(n_rolls=2, n_bars=12)))
    assert "star" not in two and two["rank_why"].startswith("롤")


def test_few_bars():
    assert B.rep(group(make_rolls(n_rolls=2, n_bars=6)))["why"] == "few"


def test_cameras_equal_modes():
    """ξ · η = ±1: the modes are an orthogonal map of the cameras × ½ → correlation · 'n 배' the same, the distance ½."""
    def to_modes(sig: np.ndarray) -> np.ndarray:  # [8 × 40] cameras → modes
        return np.stack([np.array([modes(sig[:4, k], sig[4:, k], DEFAULT_XI, DEFAULT_ETA)[m] for m in ("Tx", "Ty", "Sx", "Sy", "Ax", "By", "Kx", "Ky")]) for k in range(B.BINS)], axis=1)
    rng = np.random.default_rng(3)
    a, b = rng.normal(0, 2, (8, 40)), rng.normal(0, 2, (8, 40))
    ca, cb = a.reshape(-1), b.reshape(-1)
    ma, mb = to_modes(a).reshape(-1), to_modes(b).reshape(-1)
    assert np.isclose(B._r(ca, cb), B._r(ma, mb), atol=1e-9)
    assert np.isclose(B._dist(ma, mb), B._dist(ca, cb) / 2, rtol=1e-9)
    c = rng.normal(0, 2, (8, 40)).reshape(-1)
    mc = to_modes(c.reshape(8, 40)).reshape(-1)
    assert np.isclose(B._dist(ca, cb) / B._dist(ca, c), B._dist(ma, mb) / B._dist(ma, mc), rtol=1e-9)
