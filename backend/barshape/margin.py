"""Standard margin rates, MARGIN and GRADE reproduced from the fiducial values (부산, 2026-11-06).

Per point i (camera FPi, ENABLE = 1) and layer k, with the displacement from the standard Datum of the
layer's parity (mean of the odd / even layers among LAYER_NO 1…20, per point and axis):
  Y stacking:  L%_i = 100 (L − |dy_i|) / L,   W%_i = 100 (W − |dx_i|) / W
  X stacking:  L%_i = 100 (L − |dx_i|) / L,   W%_i = 100 (W − |dy_i|) / W
  L, W = the row's L_MARGIN / W_MARGIN (design margins, µm)
  no stacking information: both are computed and the one closer to the DB values is used ("자동 판정")
MARGIN_k = min over the layers so far (time order) of min_i(L%_i, W%_i)   [확인필요: rounding of the int]
GRADE_k  = 1 (A) if MARGIN_k ≥ A, 2 (B) if ≥ B, 3 (C) if ≥ C, else 4 (D) — A / B / C = the row's grade
           limits; 5 (E, slope fail) has no stated rule and is left out of the comparison.
"""

from __future__ import annotations

import warnings

import numpy as np

DATUM_LAYERS = 20


def datum(fp: np.ndarray, odd: np.ndarray, layer_no: np.ndarray, enable: np.ndarray, n: int = DATUM_LAYERS) -> np.ndarray:
    """(2, ch, 2): [odd Datum, even Datum] per point and axis — mean over enabled rows with LAYER_NO ≤ n; all NaN
    when layer 1 is not among the rows (a bar without layers 1…20 in the period: no rate of ours, left out of
    the comparison — D2 2.2), NaN where a point has no such row."""
    out = np.zeros((2, fp.shape[1], 2))
    if not np.any(np.asarray(layer_no) == 1):  # the bar's start is outside the period: its 1…20 are not all here
        return np.full_like(out, np.nan)
    first = layer_no <= n
    for j, par in enumerate((odd, ~odd)):
        m = (first & par)[:, None] & enable  # (rows, ch)
        cnt = m.sum(axis=0)
        s = (fp * m[:, :, None]).sum(axis=0)
        with np.errstate(invalid="ignore", divide="ignore"):
            out[j] = np.where(cnt[:, None] > 0, s / np.maximum(cnt, 1)[:, None], np.nan)
    return out


def point_rates(fp: np.ndarray, odd: np.ndarray, layer_no: np.ndarray, enable: np.ndarray, L: np.ndarray,
                W: np.ndarray, stacking: str) -> tuple[np.ndarray, np.ndarray]:
    """(L%, W%) per row and point (NaN where the camera is off or L / W is missing)."""
    dat = datum(fp, odd, layer_no, enable)
    d = fp - np.where(odd[:, None, None], dat[0][None], dat[1][None])
    ax_l, ax_w = (1, 0) if stacking == "Y" else (0, 1)
    L, W = np.asarray(L, float)[:, None], np.asarray(W, float)[:, None]
    with np.errstate(invalid="ignore", divide="ignore"):
        lp = np.where(L > 0, 100.0 * (L - np.abs(d[:, :, ax_l])) / L, np.nan)
        wp = np.where(W > 0, 100.0 * (W - np.abs(d[:, :, ax_w])) / W, np.nan)
    lp[~enable], wp[~enable] = np.nan, np.nan
    return lp, wp


def layer_margin(lp: np.ndarray, wp: np.ndarray) -> np.ndarray:
    """MARGIN per row (time order): cumulative minimum of the smallest point rate."""
    with np.errstate(all="ignore"), warnings.catch_warnings():  # a row without any rate (cameras off): NaN, said once by the screens
        warnings.simplefilter("ignore", RuntimeWarning)
        m = np.nanmin(np.concatenate([lp, wp], axis=1), axis=1)
    m = np.where(np.isfinite(m), m, np.inf)
    out = np.minimum.accumulate(m)
    return np.where(np.isfinite(out), out, np.nan)


def grade(margin: np.ndarray, a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    """1–4 = A–D from the grade limits (NaN when a limit is missing)."""
    m, a, b, c = (np.asarray(x, float) for x in (margin, a, b, c))
    g = np.where(m >= a, 1, np.where(m >= b, 2, np.where(m >= c, 3, 4))).astype(float)
    g[~(np.isfinite(m) & np.isfinite(a) & np.isfinite(b) & np.isfinite(c))] = np.nan
    return g


def compare(fp, odd, layer_no, enable, L, W, stacking, db_l, db_w, db_margin=None, db_grade=None,
            limits=None) -> dict:
    """Our rates against the DB's (db_l / db_w: rows × points, NaN = none). stacking 'none' → both ways,
    the closer one wins. Returns {variant, auto, errors (|ours − DB|, %p, flat), margin_err, grade_match, n_grade}
    and our values per row: lp / wp (rows × points), margin, grade (1–4)."""
    variants = ["Y", "X"] if stacking not in ("Y", "X") else [stacking]
    best = None
    for v in variants:
        lp, wp = point_rates(fp, odd, layer_no, enable, L, W, v)
        err = np.concatenate([np.abs(lp - db_l)[np.isfinite(db_l) & np.isfinite(lp)],
                              np.abs(wp - db_w)[np.isfinite(db_w) & np.isfinite(wp)]])
        score = float(np.median(err)) if err.size else np.inf
        if best is None or score < best[0]:
            best = (score, v, lp, wp, err)
    _, v, lp, wp, err = best
    m = layer_margin(lp, wp)
    out = {"variant": v, "auto": len(variants) > 1, "errors": err, "lp": lp, "wp": wp, "margin": m}
    if db_margin is not None:
        dm = np.asarray(db_margin, float)
        ok = np.isfinite(dm) & np.isfinite(m)
        mm = np.round(m) if ok.any() and np.all(dm[ok] == np.round(dm[ok])) else m  # MARGIN is an int column
        out["margin_err"] = np.abs(mm[ok] - dm[ok])
    if limits is not None:
        out["grade"] = grade(m, *limits)
    if db_grade is not None and limits is not None:
        g = out["grade"]
        dg = np.asarray(db_grade, float)
        ok = np.isfinite(dg) & np.isfinite(g) & (dg != 5)  # 5 = E (slope fail): no stated rule
        out["grade_match"] = int((g[ok] == dg[ok]).sum())
        out["n_grade"] = int(ok.sum())
    return out


def summary(errors: list[np.ndarray], grade_match: int, n_grade: int, margin_err: list[np.ndarray] | None = None) -> dict | None:
    """Median / p95 of |ours − DB| (%p) and the GRADE agreement over many bars."""
    e = np.concatenate(errors) if errors else np.array([])
    if not e.size:
        return None
    me = np.concatenate(margin_err) if margin_err else np.array([])
    return {"n_points": int(e.size), "median_pp": round(float(np.median(e)), 4), "p95_pp": round(float(np.percentile(e, 95)), 4),
            "margin_median_pp": round(float(np.median(me)), 4) if me.size else None,
            "grade_match": round(grade_match / n_grade, 4) if n_grade else None, "n_grade": n_grade}
