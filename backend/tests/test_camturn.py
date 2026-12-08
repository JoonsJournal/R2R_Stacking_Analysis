"""U-196 걸음 1 (S7_rc6_걸음0_카메라_회전 §6): a camera turned 90 · 180 · 270° moves both axes — the eight installations told
apart by their own names; a sheet that only stretches in X (two cameras rightly opposite) is no family; one axis readable →
'cannot tell 180° from X alone'; the axes moving together → no judgement; an installation is a stretch in time (since ·
until · K) — a camera that changes every other roll is no installation; X alone opposite (a mirror) is its own line."""
from __future__ import annotations

import numpy as np
import pytest

from app.causeanalysis import camturn as T
from app.rolltrend.light import _arr

S = {"min_effect_um": 1.0}
CAM = {"read_k": 1.0, "flip_se": 2.0}
A, B = 20000.0, 10000.0
XI, ETA = [-1, -1, 1, 1], [1, -1, 1, -1]  # (heavy.py's order TL · BL · TR · BR)
P = np.array([[x * A, y * B] for x, y in zip(XI, ETA)])
TF = {"ok": lambda x, y: (x, y), "r180": lambda x, y: (-x, -y), "r90": lambda x, y: (y, -x), "r270": lambda x, y: (-y, x),
      "mirror_x": lambda x, y: (-x, y), "mirror_y": lambda x, y: (x, -y), "swap": lambda x, y: (y, x), "swap_neg": lambda x, y: (-y, -x)}


def _sheet(rng, n, t=3.0, turn=1e-4, stretch=1e-4, sx=0.0, ty_scale=1.0, together=False):
    """n moves × 4 cameras × 2: shift · turn · even stretch (and an X-only stretch sx) seen at the corners + a little noise."""
    tx = rng.normal(0, t, n)
    ty = tx.copy() if together else rng.normal(0, t * ty_scale, n)
    th, s, ex = rng.normal(0, turn, n), rng.normal(0, stretch, n), rng.normal(0, sx, n) if sx else np.zeros(n)
    M = np.empty((n, 4, 2))
    for c in range(4):
        px, py = P[c]
        M[:, c, 0] = tx + s * px - th * py + ex * px
        M[:, c, 1] = ty + s * py + th * px
    return M + rng.normal(0, 0.2, M.shape)


def _roll(name, rng, turned=None, n=40, flow_turned="same", **kw):
    """A roll file's bars whose growth E and start steps ΔD carry the moves — camera `turned` = (c, hypothesis)."""
    M1, M2 = _sheet(rng, n, **kw), _sheet(rng, n - 1, **kw)
    if turned:
        c, h = turned
        for M in (M1, M2):
            x, y = TF[h](M[:, c, 0].copy(), M[:, c, 1].copy())
            M[:, c, 0], M[:, c, 1] = x, y
    D = np.vstack([np.zeros((1, 4, 2)), np.cumsum(M2, axis=0)])
    flat = lambda M: np.concatenate([M[..., 0], M[..., 1]], axis=-1)  # noqa: E731  (X four · Y four)
    # (the slow flow — the trace: a drift of the sheet inside each bar, 40 bins; turned with the camera unless told otherwise)
    T = np.cumsum(_sheet(rng, n * 40, t=0.5, turn=2e-5, stretch=2e-5), axis=0)
    fh = turned[1] if turned and flow_turned == "same" else flow_turned if turned and flow_turned not in ("same", None) else None
    if turned and fh:
        x, y = TF[fh](T[:, turned[0], 0].copy(), T[:, turned[0], 1].copy())
        T[:, turned[0], 0], T[:, turned[0], 1] = x, y
    Tf = flat(T)
    bars = [{"f": {"E": flat(M1)[i].tolist(), "D": flat(D)[i].tolist(), "sigma": [0.2] * 8,
                   "trace": [Tf[i * 40:(i + 1) * 40, s].tolist() for s in range(8)]}} for i in range(n)]
    return {"roll": name, "feat": {"bars": bars, "channels": ["FP1", "FP2", "FP3", "FP4"], "xi": XI, "eta": ETA, "a": A, "b": B}}


def _bars(feat):
    return [b for b in feat["bars"] if "f" in b]


def _judge(rolls):
    return T.judge(rolls, S, CAM, _bars, _arr)


@pytest.mark.parametrize("h", T.HYP)
def test_each_installation_by_its_own_name(h):
    rng = np.random.default_rng(1)
    out = _judge([_roll("R1", rng, (1, h)), _roll("R2", rng, (1, h))])
    st = [r["cams"]["FP2"] for r in out["per_roll"]]
    assert st == [h, h], out["detail"]
    assert all(r["cams"][k] == "ok" for r in out["per_roll"] for k in ("FP1", "FP3", "FP4"))  # (the right ones are right)
    if h in T.TURN:
        assert [(x["camera"], x["turn"]) for x in out["turn"]] == [("FP2", T.TURN[h])] and not out["mirror"]
    elif h in T.MIRROR:
        assert not out["turn"] and [x["state"] for x in out["mirror"]] == [h]
    else:
        assert not out["turn"] and not out["mirror"]


def test_a_sheet_stretching_in_x_only_is_no_family():
    rng = np.random.default_rng(2)
    out = _judge([_roll(f"R{i}", rng, sx=3e-4) for i in range(3)])
    assert not out["turn"] and not out["mirror"] and not out["only_axis"], out["per_roll"]
    # (the old reference — the others' median per axis — reads two cameras opposite here; the fit does not)
    M = T.moves(_bars(_roll("Rm", np.random.default_rng(3), sx=3e-4, t=0.3)["feat"]), _arr)
    med, fit = T.reference(M, None), T.reference(M, P)
    worst = lambda R: min(T.scores(M[:, c], R[:, c])["ok"] for c in range(4))  # noqa: E731
    assert worst(fit) > worst(med)


def test_one_axis_readable_cannot_tell_180_and_moving_together_no_judgement():
    rng = np.random.default_rng(4)
    out = _judge([_roll(f"R{i}", rng, (2, "r180"), ty_scale=0.1, turn=0.0, stretch=0.0) for i in range(2)])
    assert [r["cams"]["FP3"] for r in out["per_roll"]] == ["axis:x_opp", "axis:x_opp"]
    assert not out["turn"] and [x["group"] for x in out["only_axis"]] == ["x_opp"]
    tog = _judge([_roll("R1", rng, (2, "r180"), together=True, turn=0.0, stretch=0.0)])
    assert tog["per_roll"][0]["cams"]["FP3"] == "together" and not tog["turn"]


def test_an_installation_is_a_stretch_in_time():
    rng = np.random.default_rng(5)
    late = _judge([_roll(f"R{i}", rng, (0, "r180") if i >= 3 else None) for i in range(8)])
    t = late["turn"]
    assert len(t) == 1 and t[0]["since"] == "R3" and t[0]["until"] is None and t[0]["changes"] == 1 and t[0]["rolls"] == [f"R{i}" for i in range(3, 8)]
    fixed = _judge([_roll(f"R{i}", rng, (0, "r180") if i < 4 else None) for i in range(8)])
    assert fixed["turn"][0]["since"] == "R0" and fixed["turn"][0]["until"] == "R4"
    every = _judge([_roll(f"R{i}", rng, (0, "r180") if i % 2 else None) for i in range(8)])
    assert not every["turn"]  # (each turned roll alone — strays · or the wobble)
    stray = _judge([_roll(f"R{i}", rng, (0, "r180") if i == 2 else None) for i in range(5)])
    assert not stray["turn"] and "R2" in next(iter([x for x in stray["per_roll"] if x["roll"] == "R2"]))["roll"]
    wob = _judge([_roll(f"R{i}", rng, (0, "r180") if (i // 2) % 2 else None) for i in range(8)])
    assert not wob["turn"] and [w["camera"] for w in wob["wobble"]] == ["FP1"] and wob["wobble"][0]["changes"] >= 3
    one = _judge([_roll("R1", rng, (0, "r90"))])
    assert one["turn"][0]["turn"] == 90 and one["turn"][0]["one_roll"]


def test_x_alone_opposite_is_a_mirror_line_not_a_turn():
    rng = np.random.default_rng(6)
    out = _judge([_roll(f"R{i}", rng, (3, "mirror_x")) for i in range(3)])
    assert not out["turn"] and out["mirror"][0]["camera"] == "FP4" and out["mirror"][0]["state"] == "mirror_x"


def test_two_cameras_turned_no_fit_stands_both_unsure_the_right_two_plain():
    # (검토 S7-139: FP1 180° and FP3 90° — the fit cannot stand; no false call on FP2 · FP4)
    rng = np.random.default_rng(8)
    rolls = []
    for i in range(2):
        r = _roll(f"R{i}", rng, (0, "r180"))
        M_bars = r["feat"]["bars"]
        for b in M_bars:  # (FP3 turned 90° as well: (x, y) → (y, −x) on E and D — X four · Y four)
            for k in ("E", "D"):
                v = b["f"][k]; x, y = v[2], v[6]; v[2], v[6] = y, -x
        rolls.append(r)
    out = _judge(rolls)
    st = [r["cams"] for r in out["per_roll"]]
    assert all(x["FP1"] == "unsure" and x["FP3"] == "unsure" for x in st), st
    assert all(x["FP2"] in ("ok", "unsure") and x["FP4"] in ("ok", "unsure") for x in st) and not out["turn"] and not out["mirror"]


def test_the_moves_turned_but_the_flow_right_is_unsure():
    # (검토 S7-140 §2: a turn must show in the slow flow too — the moves alone say 180°, the flow says right → unsure, no family)
    rng = np.random.default_rng(11)
    out = _judge([_roll(f"R{i}", rng, (1, "r180"), flow_turned="ok") for i in range(3)])
    assert not out["turn"], out["turn"]
    st = [d["cams"]["FP2"] for d in out["detail"]]
    assert all(x["state"] == "unsure" and x.get("why") == "flow_ok" and x.get("moves") == "r180" for x in st), st


# (검토 S7-144 §1: the camera replaced is the one whose other three agree best — a 90° · 270° camera scores 0 on 'ok', a
#  neighbour bent by it can score lower; replacing the neighbour mixed the turned camera's own values into its reference)
@pytest.mark.parametrize("h", ["r90", "r270"])
def test_one_camera_90_or_270_over_twenty_seeds(h):
    lost = []
    for seed in range(20):
        rng = np.random.default_rng(100 + seed)
        c = seed % 4
        out = _judge([_roll(f"R{i}", rng, (c, h)) for i in range(2)])
        cam = f"FP{c + 1}"
        for d in out["detail"]:
            st = d["cams"][cam]
            others = [d["cams"][f"FP{k + 1}"]["state"] for k in range(4) if k != c]
            if st["state"] != h or st.get("flow", {}) and st["flow"].get("best") not in (h, None) or any(o != "ok" for o in others):
                lost.append((seed, cam, st["state"], (st.get("flow") or {}).get("best"), others))
    assert not lost, lost


def test_two_cameras_180_and_90_no_false_call():
    for seed in range(10):
        rng = np.random.default_rng(300 + seed)
        rolls = []
        for i in range(2):
            r = _roll(f"R{i}", rng, (0, "r180"))
            for b in r["feat"]["bars"]:
                for k in ("E", "D"):
                    v = b["f"][k]; x, y = v[2], v[6]; v[2], v[6] = y, -x
                tr = b["f"]["trace"]; tx, ty = tr[2], tr[6]; tr[2], tr[6] = ty, [-v for v in tx]
            rolls.append(r)
        out = _judge(rolls)
        for d in out["per_roll"]:
            assert d["cams"]["FP2"] in ("ok", "unsure") and d["cams"]["FP4"] in ("ok", "unsure"), (seed, d)
            assert d["cams"]["FP1"] in ("r180", "unsure") and d["cams"]["FP3"] in ("r90", "unsure"), (seed, d)


def test_one_noisy_camera_all_right():
    for seed in range(10):
        rng = np.random.default_rng(500 + seed)
        rolls = []
        for i in range(2):
            r = _roll(f"R{i}", rng)
            for b in r["feat"]["bars"]:
                for k in ("E",):
                    v = b["f"][k]; v[1] += float(rng.normal(0, 3)); v[5] += float(rng.normal(0, 3))
            rolls.append(r)
        out = _judge(rolls)
        assert all(x == "ok" for d in out["per_roll"] for x in d["cams"].values()), (seed, out["per_roll"])


def test_small_moves_right_or_unread():
    rng = np.random.default_rng(700)
    out = _judge([_roll(f"R{i}", rng, t=0.05, turn=1e-7, stretch=1e-7) for i in range(3)])
    assert all(x in ("ok", "unread") or x.startswith("axis:") is False and x in ("ok", "unread") for d in out["per_roll"] for x in d["cams"].values()), out["per_roll"]
