"""U-183 C (검토 S7-94a §2-C · W-8 · W-9): how much each camera shakes — from the roll trend's kept files only (every bar's
`f.sigma` [8]: a signal's layer-to-layer jitter, µm — X of cameras 1..4, then Y) · no layer read · barshape untouched.

  a roll's σ (camera c · axis a)       = the median over its usable bars (`f` · no `skip`) of sigma
  an equipment's σ (c, a)              = the median over its rolls (inside the period) of the roll's σ
  the whole                            = every equipment × camera × axis's σ of the data set (n_eq × 8)

Per equipment · camera · axis: σ · the same equipment's other three (same axis, their median) · the whole's median · its
place from the top (n / N) and percentile · the rolls' σ in time order · rolls · bars used. 'All four large': the equipment's
four cameras' median in the top 10 % of the equipments — said (the ranking), never raised on the map (the judgement as it is).
A roll's ratio σ_c ÷ the cameras' median (X · Y averaged) is the cause answer's own jitter ratio (_noise_ratio) for that roll.
One switch: ON (its own — the 성분 바탕's switch does not hold it); off → not read · not answered.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

ON = True  # (U-183 C: camOn — on in rc5; off: the answer says so, nothing read)
TOP_ALL4 = 0.10  # (the four cameras' median in the top 10 % of the equipments)


def roll_sigma(h: dict) -> tuple[np.ndarray, int]:
    """A kept roll → its σ [8] (median over the usable bars) and the bars used."""
    S = [np.asarray(b["f"]["sigma"], float) for b in (h.get("bars") or []) if b.get("f") and not b.get("skip") and len(b["f"].get("sigma") or []) == 8]
    if not S:
        return np.full(8, np.nan), 0
    with np.errstate(all="ignore"):
        return np.nanmedian(np.vstack(S), axis=0), len(S)


def roll_ratio(sig: np.ndarray) -> np.ndarray | None:
    """σ [8] → each camera's own jitter ÷ the cameras' median (X · Y averaged) — the cause answer's ratio for one roll."""
    per = np.array([np.nanmean([sig[c], sig[c + 4]]) for c in range(4)])
    med = np.nanmedian(per)
    return None if not np.isfinite(med) or med == 0 else per / med


def summarise(rolls: list[dict], series: str | None = None) -> dict:
    """rolls: [{eq, roll, t0, sigma [8], bars, channels}] (one kept file each, inside the period) → the answer. The rolls' σ in
    time order only for `series` (one equipment — the card's · the whole answer stays small: the places only)."""
    by: dict[str, list[dict]] = {}
    for r in rolls:
        by.setdefault(str(r["eq"]), []).append(r)
    eqs: dict[str, dict] = {}
    for eq, rs in by.items():
        rs = sorted(rs, key=lambda x: str(x.get("t0") or ""))
        M = np.vstack([r["sigma"] for r in rs])
        with np.errstate(all="ignore"):
            s = np.nanmedian(M, axis=0)
        eqs[eq] = {"sigma": s, "rolls": rs, "bars": int(sum(r["bars"] for r in rs)), "channels": rs[0].get("channels") or ["FP1", "FP2", "FP3", "FP4"]}
    # (검토 S7-96 §2-3: the place inside one axis — X and Y may differ in size: N = equipments × 4 per axis)
    axv = [np.array([e["sigma"][a * 4 + c] for e in eqs.values() for c in range(4) if np.isfinite(e["sigma"][a * 4 + c])]) for a in range(2)]
    N = int(sum(len(x) for x in axv))
    with np.errstate(all="ignore"):
        all_med = [float(np.nanmedian([e["sigma"][a * 4 + c] for e in eqs.values() for c in range(4)])) for a in range(2)] if eqs else [None, None]
        four = {eq: float(np.nanmedian(e["sigma"])) for eq, e in eqs.items()}
    fv = np.array([v for v in four.values() if np.isfinite(v)])
    cut = float(np.quantile(fv, 1 - TOP_ALL4)) if len(fv) >= 2 else np.inf
    out: dict[str, dict] = {}
    for eq, e in eqs.items():
        cams = []
        for c in range(4):
            for a in range(2):
                v = float(e["sigma"][a * 4 + c])
                others = [float(e["sigma"][a * 4 + k]) for k in range(4) if k != c]
                with np.errstate(all="ignore"):
                    om = float(np.nanmedian(others)) if np.isfinite(others).any() else None
                av = axv[a]
                rank = int((av > v).sum()) + 1 if np.isfinite(v) else None
                cams.append({"camera": e["channels"][c], "c": c, "axis": "XY"[a], "sigma": round(v, 3) if np.isfinite(v) else None,
                             "others": round(om, 3) if om is not None and np.isfinite(om) else None,
                             "all": round(all_med[a], 3) if all_med[a] is not None and np.isfinite(all_med[a]) else None,
                             "rank": rank, "of": len(av), "pct": round(100.0 * (av <= v).mean(), 1) if np.isfinite(v) and len(av) else None,
                             **({"rolls": [{"roll": r["roll"], "t0": r.get("t0"), "sigma": round(float(r["sigma"][a * 4 + c]), 3) if np.isfinite(r["sigma"][a * 4 + c]) else None} for r in e["rolls"]]} if series == eq else {})})
        out[eq] = {"cams": cams, "n_rolls": len(e["rolls"]), "n_bars": e["bars"], "all4": bool(np.isfinite(four[eq]) and four[eq] >= cut and len(fv) >= 2),
                   "four": round(four[eq], 3) if np.isfinite(four[eq]) else None}
    return {"eqs": out, "all_median": [round(x, 3) if x is not None and np.isfinite(x) else None for x in all_med], "n": N, "top_all4": TOP_ALL4}


def rows(rolls_table: pd.DataFrame, read_kept, frm: str | None = None, to: str | None = None, is_stale=None) -> tuple[list[dict], int, list[dict]]:
    """The data set's rolls (inside the period) → each kept file's σ [8] (read_kept(eq, model, roll) → dict | None) and how many
    had no kept file (counted, not read again — the roll trend makes them). No equipment in it: kept once, every card reads it
    (검토 S7-96 §2-4 — an equipment changed: summarise only)."""
    t = rolls_table
    if len(t) and (frm or to):
        t1 = t["t1"].astype(str) if "t1" in t else t["t0"].astype(str)
        t = t[((t1 >= frm) if frm else True) & ((t["t0"].astype(str) <= to + "~") if to else True)]
    out, missing, old = [], 0, []
    for r in t.itertuples() if len(t) else []:
        h = read_kept(str(r.eq), str(r.product), str(r.roll))
        if h is None:
            if is_stale is not None and is_stale(str(r.eq), str(r.product), str(r.roll)):  # (U-194: an older version's file — '다시 셈 필요', no number)
                old.append({"eq": str(r.eq), "roll": str(r.roll), "t0": str(r.t0)})
            else:
                missing += 1
            continue
        sig, nb = roll_sigma(h)
        if nb:
            out.append({"eq": str(r.eq), "roll": str(r.roll), "t0": str(r.t0), "sigma": sig, "bars": nb, "channels": h.get("channels")})
    return out, missing, old


def with_stale(out: dict, old: list[dict]) -> dict:
    """U-194 (검토 S7-135 ①): the stale rolls counted per equipment and in all — the table says '다시 셈 필요' (never their old σ)."""
    out["stale"] = len(old)
    for o in old:
        e = out["eqs"].setdefault(o["eq"], {"cams": [], "n_rolls": 0, "n_bars": 0, "all4": False, "four": None})
        e.setdefault("stale", []).append({"roll": o["roll"], "t0": o["t0"]})
    return out


def read(rolls_table: pd.DataFrame, read_kept, frm: str | None = None, to: str | None = None, series: str | None = None) -> dict:
    """rows() → summarise() (the answer · `series`: that equipment's rolls' σ too)."""
    rs, missing, _old = rows(rolls_table, read_kept, frm, to)
    out = summarise(rs, series)
    out["missing"] = missing
    return out
