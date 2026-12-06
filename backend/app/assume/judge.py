"""만약 보기 걸음 1 (§1): one bar judged again — the camera values → the Datum again (layers 1 ~ 20 change with an assumption) →
the displacements → the point rates → MARGIN → the grade. barshape's public functions only (margin · whatif). 'Now' is the
same pipeline on the bar's own values (our margin, the same rule), so an empty assumption changes nothing (1e-9)."""
from __future__ import annotations

import numpy as np
from barshape import margin, whatif

GR = "ABCD"


def _final(g: np.ndarray) -> str | None:
    ok = np.isfinite(g)
    return GR[int(g[ok][-1]) - 1] if ok.any() else None


def _last(m: np.ndarray) -> float | None:
    ok = np.isfinite(m)
    return float(m[ok][-1]) if ok.any() else None


def _first_drop(g: np.ndarray, z: np.ndarray) -> int | None:
    """The first layer where the grade leaves A (the place the grade went down — None when it stays A)."""
    i = np.flatnonzero(np.isfinite(g) & (g > 1))
    return int(z[i[0]]) if len(i) else None


def rejudge(x: dict, actual: np.ndarray) -> dict:
    """The margin and grade of camera values `actual` (the bar's rows · points · axes) under the bar's design and limits."""
    z, odd = np.asarray(x["z"]), np.asarray(x["odd"], dtype=bool)
    lp0, wp0 = np.asarray(x["lp"], float), np.asarray(x["wp"], float)
    cam_on = (np.isfinite(lp0) | np.isfinite(wp0)).any(axis=0)  # (a camera with no rate of ours — off: as cause_inputs left it)
    enable = np.isfinite(actual).all(axis=2) & cam_on[None, :]
    dat = margin.datum(actual, odd, z, enable)
    d = actual - np.where(odd[:, None, None], dat[0][None], dat[1][None])
    on = np.isfinite(lp0) | np.isfinite(wp0)
    lp, wp = whatif.rates(d, x["L"], x["W"], x["variant"], on)
    m = margin.layer_margin(lp, wp)
    g = margin.grade(m, x["A"], x["B"], x["C"])
    return {"d": d, "lp": lp, "wp": wp, "margin": m, "grade": g}


def judge(x: dict, actual1: np.ndarray | None = None) -> dict:
    """A bar now and under the assumption (actual1 — None: the empty assumption). The row of the results file."""
    now = rejudge(x, np.asarray(x["actual"], float))
    after = now if actual1 is None else rejudge(x, np.asarray(actual1, float))
    z = np.asarray(x["z"])
    g0, g1 = _final(now["grade"]), _final(after["grade"])
    m0, m1 = _last(now["margin"]), _last(after["margin"])
    return {"grade0": g0, "grade1": g1, "margin0": m0, "margin1": m1,
            "drop0": _first_drop(now["grade"], z), "drop1": _first_drop(after["grade"], z),
            "changed": g0 != g1 or (m0 is not None and m1 is not None and abs(m1 - m0) > 1e-9), "_now": now, "_after": after}
