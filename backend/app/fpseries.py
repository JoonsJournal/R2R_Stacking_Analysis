"""W FP chart window data (PLAN bar 3.10): one bar's FP values per camera — only that bar's rows (its equipment's part,
PLAN P2) — in the value kind asked for, with the Datum of each parity, the grade limits per axis and a flag per layer.

  rel     d = the cleaned value minus the Datum of its parity (the analysis core's displacement)
  actual  the cleaned actual coordinate = Datum + d (Y-stacking correction and measurement cleaning applied)
  raw     the FP as stored in the DB / file (raw_dx, raw_dy); flag 1 where cleaning changed it, 2 where it is missing
  both    rel and actual

limits: the allowed displacement from the Datum per grade, A / B / C = design margin × (1 − limit % / 100), on the
axis the margin belongs to (Y stacking: x → W, y → L; X stacking: x → L, y → W — barshape.margin).
"""

from __future__ import annotations

import numpy as np

from .store import bar_cams, bar_margin, store


def _l(a) -> list:
    return [None if not np.isfinite(v) else round(float(v), 4) for v in np.asarray(a, float)]


def _med(a) -> float | None:
    a = np.asarray(a, float)
    a = a[np.isfinite(a)]
    return float(np.median(a)) if len(a) else None


def fp_series(uid: str, value: str, key: str) -> dict | None:
    cams = bar_cams(uid, None, key)
    if cams is None:
        return None
    z = np.asarray(cams["layer_idx"])
    odd = np.asarray(cams["odd"], dtype=bool)
    raw = np.asarray(cams["actual"], float)  # (n, m, 2) as stored
    d = np.asarray(cams["d"], float)
    dat = np.where(odd[:, None, None], np.asarray(cams["datum_odd"], float)[None], np.asarray(cams["datum_even"], float)[None])
    actual = dat + d
    mg = bar_margin(uid, key)
    variant = cams.get("variant") or "Y"
    lim = None
    if mg is not None:
        L, W = _med(mg["L_um"]), _med(mg["W_um"])
        g = {k: _med(mg[k]) for k in ("A", "B", "C")}
        ax = {"x": W, "y": L} if variant == "Y" else {"x": L, "y": W}
        lim = {a: ({k: round(m * (1 - p / 100.0), 3) for k, p in g.items() if p is not None} if m else None) for a, m in ax.items()}
    v = store.view
    rows = v.rows(uid, "layers") if v is not None else None
    time = None
    if rows is not None and len(rows) and "time" in rows:
        t = rows.set_index("layer_idx")["time"].reindex(z)
        time = [None if not isinstance(x, (str,)) and (x is None or x != x) else str(x) for x in t.tolist()]
    lay = store.layers.get(uid) or {}
    grade = lay.get("grade")
    calc = lay.get("grade_calc")
    if grade is not None and calc is not None and v is not None and uid in v.dummy_uids:  # (U-133: a dummy bar — ours; the others as before)
        grade = [g if not (g is None or (isinstance(g, float) and not np.isfinite(g)) or g == "") else
                 (None if not np.isfinite(float(c)) else str(int(c))) for g, c in zip(grade, calc)]
    out_cams = []
    for j, ch in enumerate(cams["channels"]):
        changed = np.any(np.abs(raw[:, j, :] - actual[:, j, :]) > 1e-6, axis=1)
        missing = ~np.isfinite(raw[:, j, :]).all(axis=1)
        flag = np.where(missing, 2, np.where(changed, 1, 0))
        c = {"cam": ch, "pos": cams["corner"][j], "off": bool(cams["off"][j]) if len(cams["off"]) > j else False,
             "flag": [int(f) for f in flag],
             "datum": {"odd": _l(cams["datum_odd"][j]), "even": _l(cams["datum_even"][j])}, "limits": lim}
        if value in ("rel", "both"):
            c.update(dx=_l(d[:, j, 0]), dy=_l(d[:, j, 1]))
        if value in ("actual", "both"):
            c.update(ax=_l(actual[:, j, 0]), ay=_l(actual[:, j, 1]))
        if value == "raw":
            c.update(raw_dx=_l(raw[:, j, 0]), raw_dy=_l(raw[:, j, 1]), ax=_l(actual[:, j, 0]), ay=_l(actual[:, j, 1]))
        out_cams.append(c)
    return {"value": value, "layers": [int(k) for k in z], "parity": [1 if o else 0 for o in odd], "time": time,
            "grade": [None if g is None or (isinstance(g, float) and not np.isfinite(g)) else str(g) for g in grade] if grade is not None else None,
            "variant": variant, "datum_layers": [1, int(cams.get("n") or 20)], "cams": out_cams}
