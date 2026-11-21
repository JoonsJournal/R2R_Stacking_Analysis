"""RC6 4-1 롤 경향 탭 (docs/RC6_MULTIWINDOW.md 3, design 9.2): what the tab draws per bar — for each row (the modes, or
the cameras' signals) the growth slope g (µm/100층) with its error and the start value D (µm, against the roll's
median), the row's trend and change point over the bars used, ρ at each bar boundary, the jitter, the parity
difference, and a type cell per bar (the band: what that bar does). From the kept features only (the light step)."""
from __future__ import annotations

import warnings

import numpy as np

from . import margin as mg
from .light import _arr, bar_levels, bar_modes, trends
from .modes import MODES
from .roll import change_point, trend

# the tab's mode rows (MULTIWINDOW 3: 이동 MD·CD, 간격 Δx·Δy, 회전·전단, 사다리꼴) — rot / shear from the shears (rot = By − Ax, shear = Ax + By)
ROWS = ("Tx", "Ty", "Sx", "Sy", "rot", "shear", "Kx", "Ky")


def _clean(v) -> list:
    return [None if not np.isfinite(x) else round(float(x), 4) for x in np.asarray(v, float)]


def _line(y: np.ndarray, used: np.ndarray) -> dict:
    """The row's trend (slope per bar, p) and one change point, over the used bars; positions are of all bars."""
    idx = np.flatnonzero(used)
    yy = np.where(used, y, np.nan)
    t = trend(yy[idx]) if len(idx) else {"slope": None, "p": None}
    cp = change_point(yy[idx]) if len(idx) else None
    a = None
    if t.get("slope") is not None and len(idx):
        mid = float(np.nanmedian(yy[idx] - t["slope"] * np.arange(len(idx))))
        a = {"from": int(idx[0]), "to": int(idx[-1]), "y0": mid, "y1": mid + t["slope"] * (len(idx) - 1)}
    return {"slope": t.get("slope"), "p": t.get("p"), "line": a,
            "cp": None if cp is None else {"at": int(idx[cp["at"]]), "before": cp["before"], "after": cp["after"]}}


def series(feat: dict, s: dict, analysis: dict, exclude: set[str] | None = None, part: tuple[int, int] | None = None) -> dict:
    exclude = exclude or set()
    bars = [b for b in feat["bars"] if "f" in b and not b.get("skip")]
    if not bars:  # (RC7: the same shape as below — a roll whose bars are all skipped emptied ③'s screen)
        return {"uids": [], "labels": [], "used": [], "rows": {}, "cams": {}, "main": "Tx", "rho": [], "jitter": [], "parity": [], "cell": []}
    n = len(bars)
    pos = np.arange(n)
    used = np.array([b["uid"] not in exclude for b in bars]) & ((pos >= part[0]) & (pos <= part[1]) if part else True)
    bm = bar_modes(feat, bars)
    g, D, se = bm["g"], bm["D"], bm["se_g"]
    se_m = {m: se for m in MODES}  # (every mode weighs each signal by ±1/4: one error per bar)
    rows: dict[str, dict] = {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        for m in ROWS:
            if m == "rot":
                gv, dv, sv = g["By"] - g["Ax"], D["By"] - D["Ax"], np.sqrt(2) * se
            elif m == "shear":
                gv, dv, sv = g["Ax"] + g["By"], D["Ax"] + D["By"], np.sqrt(2) * se
            else:
                gv, dv, sv = g[m], D[m], se_m[m]
            dv = dv - np.nanmedian(dv[used]) if used.any() else dv
            rows[m] = {"g": _clean(gv), "se": _clean(sv), "d": _clean(dv), "g_line": _line(gv, used), "d_line": _line(dv, used)}
        G, Dc, SE = _arr(bars, "g"), _arr(bars, "D"), _arr(bars, "se_g")
        ch = feat["channels"]
        cams = {}
        for j in range(G.shape[1]):
            name = f"{ch[j % len(ch)]} {'X' if j < len(ch) else 'Y'}"
            dv = Dc[:, j] - np.nanmedian(Dc[used, j]) if used.any() else Dc[:, j]
            cams[name] = {"g": _clean(G[:, j]), "se": _clean(SE[:, j]), "d": _clean(dv), "g_line": _line(G[:, j], used), "d_line": _line(dv, used)}
        # ρ at each boundary b → b+1 for the main mode (the wording's largest share; else the largest median |E|)
        sh = (analysis.get("wording") or {}).get("shares") or {}
        main = max(sh, key=sh.get) if sh else max(MODES, key=lambda m: float(np.nanmedian(np.abs(bm["E"][m]))) if np.isfinite(bm["E"][m]).any() else -1)
        main = main if main in MODES else "Tx"
        e = bm["E"][main]
        rho = [None] * n
        for b in range(1, n):
            if np.isfinite(e[b - 1]) and abs(e[b - 1]) >= s["min_effect_um"] * 0.5 and np.isfinite(D[main][b]) and np.isfinite(D[main][b - 1]):
                rho[b] = round(float(np.clip(1 - (D[main][b] - D[main][b - 1]) / e[b - 1], -0.5, 1.5)), 3)
        jit = np.nanmedian(_arr(bars, "sigma"), axis=1)
        # the parity difference against the roll's own (the design stagger is the same in every bar): per signal the
        # odd − even Datum minus its median over the used bars, then the median size over the signals
        Z = _arr(bars, "z") if "z" in bars[0]["f"] else np.full((n, 1), np.nan)
        par = np.nanmedian(np.abs(Z - np.nanmedian(Z[used], axis=0)), axis=1) if used.any() else np.full(n, np.nan)
        # the band: per bar what it does — one bar (an outlier), grows (with its largest mode), or nothing
        tr = trends(bars, s, feat)
        lvl = bar_levels(feat, bars, s)  # (RC8 U-16: the margin the growth uses, beside its µm)
        out_by = {o["uid"]: o for o in analysis.get("outlier_bars", [])}
        cell = []
        for i, b in enumerate(bars):
            if b["uid"] in out_by:
                cell.append({"kind": "bar", "what": out_by[b["uid"]]["kinds"]})
            elif tr[i].any():
                mm = max(MODES, key=lambda m: abs(bm["E"][m][i]) if np.isfinite(bm["E"][m][i]) else -1)
                cell.append({"kind": "grow", "mode": mm, "E": round(float(bm["E"][mm][i]), 3), "pct": lvl["pct"][i], "level": lvl["level"][i]})
            else:
                cell.append({"kind": "none"})
    return {"uids": [b["uid"] for b in bars], "labels": [b["label"] for b in bars], "used": used.tolist(), "rows": rows, "cams": cams,
            "main": main, "rho": rho, "jitter": _clean(jit), "parity": _clean(par), "cell": cell, "bounds": list(mg.bounds(s))}  # (U-34: the legend's)
