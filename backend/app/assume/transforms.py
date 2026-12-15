"""만약 보기 (§2): the assumptions applied to a COPY of a bar's arrays — the input is never changed.

  M1  a camera turned θ in a span of rolls (rc7 걸음 0 M1 §2): that camera's displacement about its own Datum (each parity — margin.datum
      of 'now') turned back by the screen's rule (lib/fpGuides.turnedSource · TURN_BACK here — tests/fixtures/turn_rule.json holds
      both to one table): 90° (x, y) → (−y, x) · 180° → (−x, −y) · 270° → (y, −x) · then judged as ever (the Datum taken again). A
      bar of a roll outside the span: unchanged (counted by the run). 180° changes no grade (the rates see the size of the move).

  M2  camera shake → a target σ (§2-1): the camera's own part = d − the leave-one-out prediction from the other three (that axis) ·
      slow = its moving median (9 layers, same parity) · fast = own − slow · per bar σ_now (that camera · axis, the card's rule:
      the mean over the parities of the cut step-σ) · σ_fast (the same of the fast part) · σ_c = σ(actual − fast) — what is left
      with no fast part (shaken together — not this assumption's; step 0's √(σ_now² − σ_fast²) is unstable when the own shake is large) · the bar's target = σ_now × (target ÷ the equipment's σ now) · g = √(max(0, target² − σ_c²) ÷ (σ_now² −
      σ_c²)) (0 ~ 1 — target = now → 1 exactly) · actual′ = actual − (1 − g) × fast (that camera · axis only). Below σ_c it stops (g = 0).
  M4  the Datum again (§2-2): the mean of layers 21 ~ 40 per parity taken off the layers after 20 (layers 1 ~ 20 judged as they are)
      — whatif.rebase's 'mid' in the same frame (the actual values) · bars under 40 layers: left out. (The trend intercept: scenario —
      barshape's public whatif.rebase gives its last grade · margin; no layer line — 검토 S7-127.)
  P2  factors by how much (§2-4): actual′ = actual − (1 − keep) × Σ the chosen factors' parts (barshape's public
      whatif.components on the bar's d — the 0 / 100 % of the what-if analysis made continuous) · the Datum is not taken again.
  P1  the meander → a target ± µm (§2-3): the roll's wave (assume.sway — the card's) on the bar's layers, (1 − target ÷ now)
      of it taken off all four cameras' Y (the CD moved together) · a roll with no period: as it is.
"""
from __future__ import annotations

import numpy as np
from barshape import cause as _cause, decompose, margin, whatif

from ..rolltrend.features import _jitter

KINDS = ("none", "M1", "M2", "M4", "P1", "P4", "P2")
ORDER = {"M1": 0, "M2": 1, "M4": 2, "P1": 3, "P4": 4, "P2": 5}  # (P4 · rc7: between the bars only — its inside share not built (U-209 ①, 검토 S8-13a §3); the bars as they are)  # (§2-5: measurement first, then process · rc7 M1 first of all)
# (rc7 M1: the value a turned camera shows once turned back — axis ← sign × (its own | its partner's) — the screen's turnedSource)
TURN_BACK = {90: {"x": ("partner", -1), "y": ("partner", 1)}, 180: {"x": ("own", -1), "y": ("own", -1)}, 270: {"x": ("partner", 1), "y": ("partner", -1)}}
SLOW_W = 9
MID = (21, 40)


class LeftOut(Exception):
    """This bar cannot take the assumption (its reason is the message) — the run counts it."""


def col(x: dict, cam: int) -> int:
    """The column of camera `cam` (the screen's number: 0 = FP1 … 3 = FP4) in this bar's values — the bar's cameras stand in the
    corners' order (TL · TR · BR · BL = FP1 · FP3 · FP4 · FP2 in the usual layout), not by number, so the name is looked up.
    Inputs without names (tests) are by place. A camera the bar has not: left out (cam_off)."""
    pts = x.get("points")
    if not pts:
        return int(cam)
    name = f"FP{int(cam) + 1}"
    if name not in pts:
        raise LeftOut("cam_off")
    return list(pts).index(name)


def sigma(y: np.ndarray, odd: np.ndarray) -> float:
    """A signal's layer-to-layer σ — the card's rule (rolltrend.features: the mean over the parities of the cut step σ)."""
    with np.errstate(all="ignore"):
        v = [_jitter(np.asarray(y, float)[odd]), _jitter(np.asarray(y, float)[~odd])]
    v = [x for x in v if np.isfinite(x)]
    return float(np.mean(v)) if v else float("nan")


def _moving_median(y: np.ndarray, odd: np.ndarray, w: int = SLOW_W) -> np.ndarray:
    out = np.full(len(y), np.nan)
    for par in (odd, ~odd):
        idx = np.flatnonzero(par)
        v = y[idx]
        h = w // 2
        for k in range(len(idx)):
            s = v[max(0, k - h):k + h + 1]
            s = s[np.isfinite(s)]
            out[idx[k]] = np.median(s) if len(s) else np.nan
    return out


def m2_parts(x: dict, cam: int, axis: int) -> dict:
    """The camera's own · slow · fast parts on one axis and the bar's σ_now · σ_fast · σ_c (computed once per bar — the curve's seven
    targets reuse them)."""
    d, odd = np.asarray(x["d"], float), np.asarray(x["odd"], bool)
    P = np.asarray(x.get("P"), float) if x.get("P") is not None else None
    if P is None or not np.isfinite(P).all() or d.shape[1] < 4:
        raise LeftOut("no_design")
    loo = decompose.leave_one_out(np.nan_to_num(d), 1.0, 1.0, P)
    own = d[:, cam, axis] - loo["pred"][:, cam, axis]
    own[~np.isfinite(d).all(axis=(1, 2))] = np.nan
    slow = _moving_median(own, odd)
    fast = np.where(np.isfinite(own - slow), own - slow, 0.0)
    s_now = sigma(np.asarray(x["actual"], float)[:, cam, axis], odd)
    s_fast = sigma(fast, odd)
    if not (np.isfinite(s_now) and np.isfinite(s_fast)) or s_fast <= 0:
        raise LeftOut("no_sigma")
    s_c = sigma(np.asarray(x["actual"], float)[:, cam, axis] - fast, odd)  # (the σ left with no fast part at all — the floor this assumption reaches;
    #  √(σ_now² − σ_fast²) is the step 0's form, but with a large own shake it is the difference of two large, noisy numbers: 1.1 for a true 1.7)
    if not np.isfinite(s_c):
        s_c = float(np.sqrt(max(0.0, s_now ** 2 - s_fast ** 2)))
    return {"fast": fast, "s_now": s_now, "s_fast": s_fast, "s_c": s_c}


def turn_back(v: np.ndarray, turn: int) -> np.ndarray:
    """(n × 2) X · Y of one camera turned back (TURN_BACK) — a new array."""
    rule, v = TURN_BACK[int(turn)], np.asarray(v, float)
    out = np.empty_like(v)
    for k, ax in ((0, "x"), (1, "y")):
        src, sign = rule[ax]
        out[:, k] = sign * (v[:, k] if src == "own" else v[:, 1 - k])
    return out


def _datum(x: dict, actual: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The Datum of `actual` per parity (2 × cams × axes) and the cameras on — judge.rejudge's very rule."""
    z, odd = np.asarray(x["z"]), np.asarray(x["odd"], bool)
    lp0, wp0 = np.asarray(x["lp"], float), np.asarray(x["wp"], float)
    cam_on = (np.isfinite(lp0) | np.isfinite(wp0)).any(axis=0)
    enable = np.isfinite(actual).all(axis=2) & cam_on[None, :]
    return np.asarray(margin.datum(actual, odd, z, enable), float), cam_on


def m1_apply(x: dict, actual: np.ndarray, cam: int, turn: int) -> np.ndarray:
    """M1 — camera `cam` turned back by `turn` about its own Datum (each parity)."""
    if int(turn) not in TURN_BACK:
        raise ValueError("M1 의 각도는 90 · 180 · 270")
    dat, cam_on = _datum(x, actual)
    if not cam_on[cam]:
        raise LeftOut("cam_off")
    if not np.isfinite(dat[:, cam, :]).all():
        raise LeftOut("no_datum")
    odd = np.asarray(x["odd"], bool)
    c = np.where(odd[:, None], dat[0, cam][None], dat[1, cam][None])  # (layers × 2 — the camera's Datum of the layer's parity)
    out = np.array(actual, dtype=float, copy=True)
    out[:, cam, :] = c + turn_back(out[:, cam, :] - c, turn)
    return out


def m2_apply(actual: np.ndarray, parts: dict, cam: int, axis: int, target: float, eq_sigma: float) -> tuple[np.ndarray, float]:
    """actual′ for one target (µm, the equipment's scale) — (actual′, g)."""
    tb = parts["s_now"] * (target / eq_sigma) if eq_sigma > 0 else parts["s_now"]
    room = parts["s_now"] ** 2 - parts["s_c"] ** 2  # (what the fast part adds now — g² of it is kept: target = now → g = 1 exactly · ≤ σ_c → 0)
    g = float(np.clip(np.sqrt(max(0.0, tb ** 2 - parts["s_c"] ** 2) / room), 0.0, 1.0)) if room > 1e-12 else 1.0
    out = np.array(actual, dtype=float, copy=True)
    out[:, cam, axis] = out[:, cam, axis] - (1.0 - g) * parts["fast"]
    return out, g


def m4_apply(x: dict, actual: np.ndarray) -> np.ndarray:
    z, odd = np.asarray(x["z"], float), np.asarray(x["odd"], bool)
    if z.max() < MID[1] or not ((z >= MID[0]) & (z <= MID[1])).any():
        raise LeftOut("under_40")
    d = np.asarray(x["d"], float)
    win = (z >= MID[0]) & (z <= MID[1])
    out = np.array(actual, dtype=float, copy=True)
    after = z > MID[0] - 1
    for par in (odd, ~odd):
        with np.errstate(all="ignore"):
            mu = np.nanmean(np.where((win & par)[:, None, None], d, np.nan), axis=0)
        out[par & after] -= np.where(np.isfinite(mu), mu, 0.0)[None]
    return out


def p1_apply(x: dict, actual: np.ndarray, target: float) -> np.ndarray:
    """P1 — x["sway"] = {model, uid} (the run gives it once per roll); none or no period: unchanged."""
    from . import sway
    sw = x.get("sway")
    out = np.array(actual, dtype=float, copy=True)
    if not sw or not sw.get("model") or sw["model"]["now"] <= 0:
        return out
    n = out.shape[0]
    w = sway.wave_at(sw["model"], sw["uid"], n)
    if w is None:
        return out
    k = float(np.clip(1.0 - target / sw["model"]["now"], 0.0, 1.0))
    out[:, :4, 1] -= k * w[:, None]
    return out


def p2_apply(x: dict, actual: np.ndarray, factors: list[str], keep: float, cache: dict | None = None) -> np.ndarray:
    """P2 — the chosen factors' parts scaled to `keep` (0 … 1)."""
    bad = [f for f in factors if f not in _cause.SHAPE_FACTORS]
    if bad or not factors:
        raise ValueError(f"P2 의 요인: {bad or '없음'}")
    if x.get("params") is None or x.get("xi") is None:
        raise LeftOut("no_params")
    comp = (cache or {}).get("p2") or whatif.components(x["z"], x["odd"], x["d"], x["params"], x["xi"])
    if cache is not None:
        cache["p2"] = comp
    part = np.nansum([np.nan_to_num(comp[f]) for f in factors], axis=0)
    return np.array(actual, dtype=float, copy=True) - (1.0 - float(np.clip(keep, 0.0, 1.0))) * part


def outside(scenario: dict, roll: str | None) -> bool:
    """An M1 of a span of rolls and this bar's roll not in it — the bar is judged unchanged (rc7 M1 §2-1: '구간 밖 n')."""
    return any(s.get("kind") == "M1" and s.get("rolls") and str(roll) not in {str(r) for r in s["rolls"]} for s in scenario.get("steps") or [])


def apply(x: dict, scenario: dict, cache: dict | None = None, roll: str | None = None) -> np.ndarray:
    """The changed `actual` (a new array — x is never changed) · steps in the fixed order M1 → M2 → M4 → P1 → P2. `cache`: M2's parts
    (not with M1: M2's own part is reckoned on the turned values — a turned camera's own part is falsely large). `roll`: the bar's."""
    actual = np.array(x["actual"], dtype=float, copy=True)
    turned = False
    for a in sorted(scenario.get("steps") or [], key=lambda s: ORDER.get(s.get("kind"), 9)):
        k = a.get("kind")
        if k == "none":
            continue
        if k == "M1":
            if a.get("rolls") and str(roll) not in {str(r) for r in a["rolls"]}:
                continue  # (outside the span — as it is)
            actual = m1_apply(x, actual, col(x, a["cam"]), int(a["turn"]))
            turned = True
        elif k == "M2":
            j = col(x, a["cam"])
            if turned:
                dat, _ = _datum(x, actual)
                odd = np.asarray(x["odd"], bool)
                parts = m2_parts({**x, "actual": actual, "d": actual - np.where(odd[:, None, None], dat[0][None], dat[1][None])}, j, int(a["axis"]))
            else:
                parts = (cache or {}).get("m2") or m2_parts(x, j, int(a["axis"]))
                if cache is not None:
                    cache["m2"] = parts
            actual, _ = m2_apply(actual, parts, j, int(a["axis"]), float(a["target"]), float(a["eq_sigma"]))
        elif k == "M4":
            if a.get("base", "mid") != "mid":
                raise ValueError("M4 trend 은 scenario 에서(whatif.rebase)")
            actual = m4_apply(x, actual)
        elif k == "P1":
            actual = p1_apply(x, actual, float(a["target"]))
        elif k == "P4":
            continue  # (the between-bar share — the job's summary (flow.spread); the bars as they are until the inside share is decided)
        elif k == "P2":
            actual = p2_apply(x, actual, list(a.get("factors") or []), float(a.get("keep", 1.0)), cache)
        else:
            raise ValueError(f"가정 '{k}' 는 아직 없음(만약 보기 걸음 2 뒤 절반)")
    return actual
