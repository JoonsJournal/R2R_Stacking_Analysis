"""Why a bar's grade changed (PLAN A3·A4·A5·A9, F1·F3; D2 2.11): the layer where MARGIN first falls below a
grade limit, the point (camera · L/W) that made it, and that point's displacement split into factors, in µm
and in %p of the design margin. Pure numpy; the screens (app.store.bar_margin_cause) and the load (bar_features
margin_* columns) call `analyze` on the same arrays.

Inputs per layer (rows in time order, the margin's order) and point (the standard margin's cameras):
  d       (N, m, 2) the point's displacement from the standard Datum of its parity — what the margin rate uses
  lp, wp  (N, m)    our L% / W% per point (NaN = camera off), L, W (N,) design margins µm, A, B, C (N,) limits
  variant           'Y' (L ← |dy|, W ← |dx|) or 'X' (the reverse)
  params            the layer decomposition (decompose.layer_params on the Datum displacements): tx, ty, dx, dy,
                    rot, shear (µm)
  xi      (m, 2)    normalised design position of each point (corners ±1, middle (±1, 0)); NaN = no position
  z (N,), odd (N,)  layer numbers and the odd column; db_grade (N,) the DB GRADE (1–5) or NaN

1. m(k) = min over points of min(L%, W%), MARGIN(k) = running minimum; a drop = the first layer below A, B, C.
   The target layer: the one asked, else the last drop, else the layer using the most margin (no change).
2. The decisive point = the (point, L/W) with the smallest rate at that layer (ties: the larger |d|).
3. Layer split of its displacement d on that axis (x: d = t_x + (Δx/2)ξ − (rot/2)η + (shear/2)η + r;
   y: d = t_y + (Δy/2)η + (rot/2)ξ + (shear/2)ξ + r) — r closes the sum exactly.
4. Shape split of each part over the whole bar (fits in z̃ = (z − Datum centre) / half span, layer order):
     이동 → 초기 (Datum offset) const + 경사 (z̃) + 휨 (z̃²) + 엇갈림 (odd) + 이동 흔들림 (Envelope, the rest)
     배율 → 초기 + 간격 추세 (z̃) + 간격 프로파일 (z̃²) + 간격 흔들림 (the rest)
     회전 → 초기 + 비틀림 (z̃) + 회전 흔들림,   전단 → 초기 + 전단 흔들림
     the layer split's r → 국부 변형·측정 (Residual)   (keys and groups: labels.json, PLAN A11)
   the constants together = 초기(Datum) (F3). Every factor's value at the target layer; the sum = d (1e-9).
5. Contribution = c·sign(d) (µm that moved the point towards its edge; negative = gave margin back),
   share = contribution / |d|, margin %p = 100 · contribution / L (or W) — 100 − Σ %p = the point's rate.
F1 Datum bias of the decisive point and axis: the layers after the Datum (z > 20) fitted with const, z̃, z̃² and
odd (HAC), extrapolated to the Datum centre: β = −fit(z̃_D) ± 1.96 SE (the Datum sits β off the later trend).
"""

from __future__ import annotations

import numpy as np

from . import labels
from .indices import _coef_cov

GRADES = "ABCDE"
DATUM_LAYERS = 20
# factors (keys of barshape/labels.json) and their three groups (PLAN A11): 형상·추세 (Trend) · 층별 흔들림 (Jitter) ·
# 초기 (Datum offset). The calculation is the split above; only the names and the grouping are for the screens.
SHAPE_FACTORS = ["f_datum", "f_tilt", "f_bow", "f_zigzag", "f_scale_drift", "f_scale_profile", "f_twist",
                 "f_envelope", "f_scale_jitter", "f_rotation_jitter", "f_shear_jitter", "f_residual"]
FACTOR_GROUP = {"f_datum": "group_datum", "f_tilt": "group_trend", "f_bow": "group_trend", "f_zigzag": "group_trend",
                "f_scale_drift": "group_trend", "f_scale_profile": "group_trend", "f_twist": "group_trend",
                "f_envelope": "group_jitter", "f_scale_jitter": "group_jitter", "f_rotation_jitter": "group_jitter",
                "f_shear_jitter": "group_jitter", "f_residual": "group_jitter"}
GROUPS = ["group_trend", "group_jitter", "group_datum"]
# the profile column of ④ each factor belongs to (the panel highlights it)
FACTOR_COLUMN = {"f_datum": "margin", "f_tilt": "t", "f_bow": "t", "f_zigzag": "t", "f_envelope": "t", "f_scale_drift": "s",
                 "f_scale_profile": "s", "f_scale_jitter": "s", "f_twist": "theta", "f_rotation_jitter": "theta",
                 "f_shear_jitter": "theta", "f_residual": "margin"}


def _grade(v: float, a: float, b: float, c: float) -> int | None:
    if not all(np.isfinite([v, a, b, c])):
        return None
    return 1 if v >= a else 2 if v >= b else 3 if v >= c else 4


def margins(lp: np.ndarray, wp: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(m(k), MARGIN(k)): the layer's smallest rate and the running minimum (NaN where no rate)."""
    with np.errstate(all="ignore"):
        allr = np.concatenate([lp, wp], axis=1)
        m = np.where(np.isfinite(allr).any(axis=1), np.nanmin(np.where(np.isfinite(allr), allr, np.inf), axis=1), np.nan)
    run = np.minimum.accumulate(np.where(np.isfinite(m), m, np.inf))
    return m, np.where(np.isfinite(run), run, np.nan)


def drops(margin: np.ndarray, A, B, C) -> list[dict]:
    """The layers (row index) where MARGIN first falls below the A, B and C limits: [{i, from, to}]."""
    out, prev = [], None
    for i, v in enumerate(margin):
        g = _grade(v, A[i], B[i], C[i])
        if g is None:
            continue
        if prev is not None and g > prev:
            out.append({"i": i, "from": GRADES[prev - 1], "to": GRADES[g - 1]})
        prev = g if prev is None else max(prev, g)
    return out


def _fit_parts(y: np.ndarray, cols: dict[str, np.ndarray], at: int) -> dict[str, float]:
    """OLS of y on the named columns (layer order); each column's term at row `at`, the rest = y[at] − fit."""
    V = np.column_stack(list(cols.values()))
    ok = np.isfinite(y)
    coef, *_ = np.linalg.lstsq(V[ok], y[ok], rcond=None)
    parts = {k: float(coef[j] * V[at, j]) for j, k in enumerate(cols)}
    parts["_rest"] = float(y[at] - V[at] @ coef)
    return parts


def _datum_bias(y: np.ndarray, z: np.ndarray, zt: np.ndarray, odd: np.ndarray, zt_d: float) -> dict | None:
    """F1: the trend of the layers after the Datum (const, z̃, z̃², odd; HAC), extrapolated to the Datum centre."""
    late = (z > DATUM_LAYERS) & np.isfinite(y)
    if late.sum() < 12:
        return None
    V = np.column_stack([np.ones(late.sum()), zt[late], zt[late] ** 2, odd[late].astype(float) - 0.5])
    coef, cov = _coef_cov(V, y[late])
    x0 = np.array([1.0, zt_d, zt_d**2, 0.0])
    pred = float(x0 @ coef[:, 0])
    se = float(np.sqrt(max(x0 @ cov @ x0, 0.0)))
    return {"bias_um": -pred, "se_um": se, "ci95": [-pred - 1.96 * se, -pred + 1.96 * se]}


def analyze(z, odd, d, lp, wp, L, W, A, B, C, variant: str, params: dict, xi, db_grade=None, points=None,
            layer: int | None = None) -> dict:
    """The cause at one layer (see the module doc). `layer` = a layer number; None = the last drop, else the
    layer using the most margin. Returns {status, layer, drops, decisive, factors, layer_parts, conclusion …};
    status 'no_margin' (no rate of ours: layers 1…20 missing) or 'ok'."""
    z = np.asarray(z, dtype=float)
    odd = np.asarray(odd, dtype=bool)
    d = np.asarray(d, dtype=float)
    lp, wp = np.asarray(lp, dtype=float), np.asarray(wp, dtype=float)
    L, W, A, B, C = (np.asarray(x, dtype=float) for x in (L, W, A, B, C))
    xi = np.asarray(xi, dtype=float)
    n, mpts = lp.shape
    points = points or [f"P{j + 1}" for j in range(mpts)]
    m, margin = margins(lp, wp)
    dr = drops(margin, A, B, C)
    out: dict = {"drops": [{"layer": int(z[x["i"]]), "from": x["from"], "to": x["to"]} for x in dr]}
    if not np.isfinite(m).any():
        return {**out, "status": "no_margin"}
    if layer is not None:
        hit = np.nonzero(z == layer)[0]
        if not len(hit):
            raise ValueError(f"layer {layer} not in the bar")
        i = int(hit[0])
        kind = "asked"
    elif dr:
        i, kind = dr[-1]["i"], "drop"
    else:
        i, kind = int(np.nanargmin(np.where(np.isfinite(m), m, np.inf))), "min_margin"
    ax_l, ax_w = (1, 0) if variant == "Y" else (0, 1)
    # 2) the decisive point at that layer
    cand = []
    for j in range(mpts):
        for lw, rate, ax in (("L", lp[i, j], ax_l), ("W", wp[i, j], ax_w)):
            if np.isfinite(rate):
                cand.append((rate, -abs(d[i, j, ax]), j, lw, ax))
    if not cand:
        return {**out, "status": "no_margin"}
    rate, _, j, lw, ax = min(cand)
    design = float(L[i] if lw == "L" else W[i])
    g_layer = _grade(margin[i], A[i], B[i], C[i])
    dbg = None if db_grade is None or not np.isfinite(np.asarray(db_grade, float)[i]) else int(np.asarray(db_grade, float)[i])
    lims = [float(A[i]), float(B[i]), float(C[i])]
    nxt = None if g_layer is None or g_layer >= 4 else lims[g_layer - 1]  # the limit of the next grade down
    out.update(status="ok", kind=kind, layer=int(z[i]), row=i, margin=float(margin[i]), rate=float(rate),
               grade=GRADES[g_layer - 1] if g_layer else None, db_grade=GRADES[dbg - 1] if dbg else None,
               limits={"A": lims[0], "B": lims[1], "C": lims[2]}, next_limit=nxt,
               decisive={"point": points[j], "index": j, "lw": lw, "axis": "xy"[ax], "design_um": design,
                         "d_um": float(d[i, j, ax])},
               e_grade=dbg == 5)
    dv = float(d[i, j, ax])
    sgn = 1.0 if dv >= 0 else -1.0
    # 3) the layer split at the target layer (µm)
    xj, yj = xi[j] if np.isfinite(xi[j]).all() else (np.nan, np.nan)
    tx, ty = np.asarray(params["tx"], float), np.asarray(params["ty"], float)
    rot, shear = np.asarray(params["rot"], float), np.asarray(params["shear"], float)
    if ax == 0:
        series = {"이동": tx, "배율": np.asarray(params["dx"], float) / 2 * xj, "회전": -rot / 2 * yj, "전단": shear / 2 * yj}
    else:
        series = {"이동": ty, "배율": np.asarray(params["dy"], float) / 2 * yj, "회전": rot / 2 * xj, "전단": shear / 2 * xj}
    if not np.isfinite([xj, yj]).all():  # a point without a design position: all of it is 이동 + 나머지
        series = {"이동": tx if ax == 0 else ty}
    layer_parts = {k: float(v[i]) for k, v in series.items()}
    layer_parts["잔차"] = dv - sum(layer_parts.values())
    # 4) the shape split over the bar
    zd = z[z <= DATUM_LAYERS].mean() if (z <= DATUM_LAYERS).any() else z.min()
    half = max((z.max() - z.min()) / 2.0, 1.0)
    zt = (z - zd) / half
    one = np.ones(n)
    f: dict[str, float] = {k: 0.0 for k in SHAPE_FACTORS}
    if "이동" in series:
        p = _fit_parts(series["이동"], {"c": one, "t": zt, "b": zt**2, "z": odd.astype(float) - 0.5}, i)
        f["f_datum"] += p["c"]
        f["f_tilt"] += p["t"]
        f["f_bow"] += p["b"]
        f["f_zigzag"] += p["z"]
        f["f_envelope"] += p["_rest"]
    if "배율" in series:
        p = _fit_parts(series["배율"], {"c": one, "배율 drift": zt, "배율 profile": zt**2}, i)
        f["f_datum"] += p["c"]
        f["f_scale_drift"] += p["배율 drift"]
        f["f_scale_profile"] += p["배율 profile"]
        f["f_scale_jitter"] += p["_rest"]
    if "회전" in series:
        p = _fit_parts(series["회전"], {"c": one, "비틀림": zt}, i)
        f["f_datum"] += p["c"]
        f["f_twist"] += p["비틀림"]
        f["f_rotation_jitter"] += p["_rest"]
    if "전단" in series:
        p = _fit_parts(series["전단"], {"c": one}, i)
        f["f_datum"] += p["c"]
        f["f_shear_jitter"] += p["_rest"]
    f["f_residual"] += layer_parts["잔차"]  # the layer fit's residual (and the LOO cleaning): local deformation or measurement
    f["f_residual"] += dv - sum(f.values())  # numerical closure (≤ 1e-12)
    factors = []
    for k in SHAPE_FACTORS:
        c = f[k]
        contrib = c * sgn
        factors.append({"key": k, "name": labels.name(k), "group": FACTOR_GROUP[k], "um": c, "contrib_um": contrib,
                        "share": contrib / abs(dv) if dv else 0.0,
                        "pct_p": 100.0 * contrib / design if design else None, "column": FACTOR_COLUMN[k]})
    groups = []
    for gk in GROUPS:  # the three groups first (A11): their sums, the factors inside
        mem = [x for x in factors if x["group"] == gk]
        um = sum(x["um"] for x in mem)
        contrib = um * sgn
        groups.append({"key": gk, "name": labels.name(gk), "um": um, "contrib_um": contrib,
                       "share": contrib / abs(dv) if dv else 0.0, "pct_p": 100.0 * contrib / design if design else None,
                       "factors": [x["key"] for x in mem]})
    pos = [x for x in factors if x["contrib_um"] > 0]
    main = max(pos, key=lambda x: x["contrib_um"])["key"] if pos else None
    gpos = [x for x in groups if x["contrib_um"] > 0]
    main_group = max(gpos, key=lambda x: x["contrib_um"])["key"] if gpos else None
    bias = _datum_bias(d[:, j, ax], z, zt, odd, (zd - zd) / half)
    if bias is not None and design:
        bias["pct_p"] = 100.0 * abs(bias["bias_um"]) / design
    out.update(layer_parts=layer_parts, factors=factors, groups=groups, main_factor=main, main_group=main_group,
               datum_bias=bias, conclusion=conclusion(out, factors, groups, bias))
    return out


def conclusion(r: dict, factors: list[dict], groups: list[dict], bias: dict | None) -> str:
    """A10, rule based, the group first (A11): a group or factor is named alone when it carries ≥ 50 % of the
    displacement, otherwise the largest with "가능성"; E (DB slope fail) is not split."""
    if r.get("e_grade"):
        return "DB 판정(경사 불량, E) — 분해 대상 아님"
    dec = r["decisive"]
    head = (f"{r['layer']}층 {r['drops'][-1]['from']}→{r['drops'][-1]['to']}" if r["kind"] == "drop" and r["drops"]
            else f"{r['layer']}층 (MARGIN {r['margin']:.1f} %)")
    where = f"결정 점 (Decisive point) {dec['point']}·{dec['lw']}"
    gtop = sorted([x for x in groups if x["contrib_um"] > 0], key=lambda x: -x["contrib_um"])
    if not gtop:
        return f"{head}: {where} — 뚜렷한 요인 없음"
    g = gtop[0]
    ftop = sorted([x for x in factors if x["group"] == g["key"] and x["contrib_um"] > 0], key=lambda x: -x["contrib_um"])
    inner = f" — {ftop[0]['name']} {ftop[0]['share'] * 100:.0f} %" if ftop else ""
    if g["share"] >= 0.5:
        txt = f"{head}: {g['name']} {g['share'] * 100:.0f} %{inner} · {where}"
    else:
        txt = f"{head}: {g['name']} {g['share'] * 100:.0f} %(가장 큼, 단독 결정은 아님 — 여러 요인 가능성){inner} · {where}"
    if bias is not None and abs(bias["bias_um"]) > 1.96 * bias["se_um"] and bias.get("pct_p", 0) >= 1:
        txt += f" · 기준 치우침 (Datum bias) {bias['bias_um']:+.1f} µm(마진 {bias['pct_p']:.1f} %p)"
    return txt


def bar_summary(r: dict) -> dict:
    """bar_features columns (rc3 ③ 품질 사슬): drops, decisive point, factor %p, main factor."""
    import json
    if r.get("status") != "ok":
        return {"margin_drops": json.dumps(r.get("drops", [])), "margin_cause_status": r.get("status")}
    return {"margin_drops": json.dumps(r["drops"]), "margin_cause_status": "ok", "margin_cause_layer": r["layer"],
            "margin_decisive": f"{r['decisive']['point']}·{r['decisive']['lw']}",
            "margin_factors": json.dumps({x["key"]: round(x["pct_p"], 3) for x in r["factors"] if x["pct_p"] is not None}),
            "margin_groups": json.dumps({x["key"]: round(x["pct_p"], 3) for x in r["groups"] if x["pct_p"] is not None}),
            "margin_main_factor": r["main_factor"], "margin_main_group": r["main_group"]}
