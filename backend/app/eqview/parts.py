"""검토 S7-59a · NOTE_1201e (U-171) — 성분 비교: the FP run chart's 'repeat' and 'flow' gathered over groups
(equipment x model) and rolls, from the roll-trend's kept values only (rolltrend/heavy — per roll: R(k) per signal, per bar
D and its ~40-bin trace). Outside the engine (barshape 0 lines); pure — the caller hands the kept roll features in.

value(bar b, layer k) = D(b) + R(k) + ε(b, k) — R: the median over the roll's bars of the Datum-relative value at layer k.

- signals 'cam': the eight kept signals (4 cameras × X · Y) — R on layer numbers as kept.
- signals 'mode': each bar's trace (minus its D) made into the eight modes first, then the median over the bars per bin
  (the median of a sum is not the sum of medians — the cameras' R are never added up); D's modes as light.bar_modes.
- repeat per roll (R and an odd · even moving average) · its band (the bars' 25 · 75 % per bin) · agreement (the share of
  bars whose trace follows R: r ≥ 0.5; none under 5 bars) · per group the median of its rolls' R (mean with ≤ 2 rolls).
- flow per bar: one point = D + the bar's lean (the median over its bins of trace − D − R) · whisker = its 25 · 75 % ·
  four x axes (cumulative layers · roll position % · bar number · start time) · the stop before it · a moving median line.
- V1 the spread's shares (R over the bar length · D over the bars · what is left in a bar — not independent, said) ·
  V2 agreement · V3 RMS distance of R curves (rolls of one group / groups of one model / groups of one equipment) ·
  V4 (≥ 3 rolls) the share of the flow common to the rolls by roll position (20 bins) and the bars' lag-1 correlation.
Words never say a cause (U-131): '공통 모양' · '롤 사이의 차'.
"""
from __future__ import annotations

import math
import warnings

import numpy as np

MODES = ("Tx", "Ty", "Sx", "Sy", "Ax", "By", "Kx", "Ky")
MIN_AGREE_BARS = 5
AGREE_R = 0.5
POS_BINS = 20
MIN_V4_ROLLS = 3


def _quiet(f, *a, **k):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        with np.errstate(all="ignore"):
            return f(*a, **k)


def _fin(x) -> float | None:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def _arr(x) -> list[float | None]:
    return [_fin(v) for v in np.asarray(x, float).ravel()]


def _modes(u: np.ndarray, v: np.ndarray, xi: np.ndarray, eta: np.ndarray) -> np.ndarray:
    """The eight modes of 4 DX (u [4 × n]) and 4 DY (v [4 × n]) — rolltrend.modes, vectorised over n → [8 × n]."""
    return np.stack([u.mean(0), v.mean(0), (xi[:, None] * u).mean(0), (eta[:, None] * v).mean(0), (eta[:, None] * u).mean(0),
                     (xi[:, None] * v).mean(0), ((xi * eta)[:, None] * u).mean(0), ((xi * eta)[:, None] * v).mean(0)])


def ma_parity(k: np.ndarray, y: np.ndarray, w: int) -> np.ndarray:
    """A centred moving average over the same parity (odd layers with odd · even with even — the stagger stays out)."""
    out = np.full(len(y), np.nan)
    if w <= 1:
        return y.astype(float)
    for par in (1, 0):
        idx = np.flatnonzero((k % 2) == par)
        if not len(idx):
            continue
        vals = y[idx]
        h = max(1, w // 2 // 2)  # (w layers ≈ w/2 of one parity)
        for j, i in enumerate(idx):
            seg = vals[max(0, j - h): j + h + 1]
            out[i] = _quiet(np.nanmean, seg) if np.isfinite(seg).any() else np.nan
    return out


# ---------------------------------------------------------------- one roll
def roll_parts(h: dict, kind: str = "cam", ma: int = 31) -> dict:
    """One roll's kept features (heavy.features) → its repeat (R · moving average · band · agreement) and per bar its flow
    point, in the signal kind asked ('cam' | 'mode')."""
    bars = [b for b in h.get("bars", []) if b.get("f") and not b.get("skip")]
    xi, eta = np.asarray(h.get("xi") or [-1, -1, 1, 1], float), np.asarray(h.get("eta") or [1, -1, 1, -1], float)
    S = 8
    rel, kk, D = [], [], []
    for b in bars:
        tr = np.asarray(b["f"]["trace"], float)  # [S × bins] — start + Datum-relative
        d = np.asarray(b["f"]["D"], float)
        r = tr - d[:, None]
        if kind == "mode":
            r = _modes(r[:4], r[4:], xi, eta)
            d = _modes(d[:4, None], d[4:, None], xi, eta)[:, 0]
        rel.append(r); kk.append(np.asarray(b["f"]["trace_k"], float)); D.append(d)
    names = list(MODES) if kind == "mode" else list(h.get("signals") or [f"s{i}" for i in range(S)])
    if kind == "cam":
        k = np.asarray(h.get("repeat", {}).get("k") or [], float)
        R = np.asarray(h.get("repeat", {}).get("R") or np.zeros((S, 0)), float).reshape(S, -1) if len(k) else np.zeros((S, 0))
    else:  # (the bars' mode traces, median per bin; the bin's place = the median of the bars' bin middles)
        if rel:
            nb = min(r.shape[1] for r in rel)
            R = _quiet(np.nanmedian, np.stack([r[:, :nb] for r in rel]), axis=0)
            k = _quiet(np.nanmedian, np.stack([z[:nb] for z in kk]), axis=0)
        else:
            k, R = np.zeros(0), np.zeros((S, 0))

    def r_at(s: int, z: np.ndarray, j: int | None = None) -> np.ndarray:
        if kind == "mode" and j is not None:
            nb = R.shape[1]
            return R[s, :len(z)] if len(z) <= nb else np.concatenate([R[s], np.full(len(z) - nb, np.nan)])
        if not len(k):
            return np.full(len(z), np.nan)
        ok = np.isfinite(R[s])
        if ok.sum() < 2:
            return np.full(len(z), np.nan)
        # (a bar's trace is a bin MEAN over ~n/40 layers — R is taken the same way: its mean over the bin's layers, not its
        #  value at the bin's middle layer, which would bring in the layer-to-layer noise)
        w = float(np.median(np.diff(z))) if len(z) > 1 else 1.0
        kk_, rr = k[ok], R[s][ok]
        out = np.full(len(z), np.nan)
        for i, m in enumerate(z):
            sel = (kk_ >= m - w / 2) & (kk_ < m + w / 2)
            if sel.any() and m <= kk_.max():
                out[i] = rr[sel].mean()
        return out

    # repeat: the band (the bars' Datum-relative 25 · 75 % per bin) · agreement per signal
    band, agree = [], []
    if rel:
        nb = min(r.shape[1] for r in rel)
        st = np.stack([r[:, :nb] for r in rel])  # [bars × S × nb]
        xb = _quiet(np.nanmedian, np.stack([z[:nb] for z in kk]), axis=0)
        lo, hi = _quiet(np.nanpercentile, st, 25, axis=0), _quiet(np.nanpercentile, st, 75, axis=0)
        for s in range(S):
            band.append({"x": _arr(xb), "lo": _arr(lo[s]), "hi": _arr(hi[s])})
            if len(rel) < MIN_AGREE_BARS:
                agree.append(None)
                continue
            hit = n = 0
            for bi, r in enumerate(rel):
                ref = r_at(s, kk[bi], bi)
                ok = np.isfinite(ref) & np.isfinite(r[s])
                if ok.sum() < 5 or np.std(r[s][ok]) == 0 or np.std(ref[ok]) == 0:
                    continue
                n += 1
                hit += float(np.corrcoef(r[s][ok], ref[ok])[0, 1]) >= AGREE_R
            agree.append(round(100.0 * hit / n, 1) if n >= MIN_AGREE_BARS else None)
    else:
        band, agree = [None] * S, [None] * S

    # flow: one point a bar · whisker · the x axes
    cum = 0
    pts = []
    n_tot = sum(int(b.get("n_layers") or 0) for b in bars) or 1
    for bi, b in enumerate(bars):
        n = int(b.get("n_layers") or 0)
        resid = [rel[bi][s] - r_at(s, kk[bi], bi) for s in range(S)]
        lean = [_quiet(np.nanmedian, x) if np.isfinite(x).any() else np.nan for x in resid]
        q = [(_quiet(np.nanpercentile, x, 25), _quiet(np.nanpercentile, x, 75)) if np.isfinite(x).any() else (np.nan, np.nan) for x in resid]
        mid = cum + n / 2
        pts.append({"uid": b.get("uid"), "label": b.get("label"), "x_cum": mid, "x_pos": round(100.0 * mid / n_tot, 2), "x_bar": bi + 1, "t0": b.get("t0"),
                    "gap": b.get("gap_before_min"), "D": _arr(D[bi]), "v": _arr(np.asarray(D[bi]) + np.asarray(lean)),
                    "lo": _arr(np.asarray(D[bi]) + np.array([a for a, _ in q])), "hi": _arr(np.asarray(D[bi]) + np.array([c for _, c in q])),
                    "_resid": resid})
        cum += n

    # V1 per signal: R over the bar length · D over the bars · what is left inside a bar
    v1 = []
    for s in range(S):
        vr = _quiet(np.nanvar, R[s]) if R.shape[1] else np.nan
        vd = _quiet(np.nanvar, np.array([d[s] for d in D])) if len(D) >= 2 else np.nan
        ve = _quiet(np.nanmean, np.array([_quiet(np.nanvar, p["_resid"][s]) for p in pts])) if pts else np.nan
        v1.append({"R": _fin(vr), "D": _fin(vd), "e": _fin(ve)})
    for p in pts:
        p.pop("_resid")
    return {"roll": h.get("roll"), "eq": h.get("equip_id"), "product": h.get("product"), "signals": names, "n_bars": len(bars),
            "repeat": {"k": _arr(k), "R": [_arr(R[s]) for s in range(S)], "ma": [_arr(ma_parity(np.round(k).astype(int), R[s], ma)) if len(k) else [] for s in range(S)],
                       "band": band, "agree": agree},
            "flow": {"bars": pts}, "_v1": v1}


def moving_median(y: list[float | None], w: int) -> list[float | None]:
    a = np.array([np.nan if v is None else v for v in y], float)
    if w <= 1:
        return _arr(a)
    h = w // 2
    return _arr([_quiet(np.nanmedian, a[max(0, i - h): i + h + 1]) if np.isfinite(a[max(0, i - h): i + h + 1]).any() else np.nan for i in range(len(a))])


def _shares(v: dict) -> dict:
    vals = {k: v[k] for k in ("R", "D", "e") if v.get(k) is not None}
    tot = sum(vals.values())
    if not vals or tot <= 0:
        return {"R": None, "D": None, "e": None}
    return {k: (round(100.0 * vals[k] / tot, 1) if k in vals else None) for k in ("R", "D", "e")}


def _rms(a: dict, b: dict, s: int) -> float | None:
    """RMS distance (µm) of two R curves over their common x range (whole layers)."""
    ka, kb = np.asarray(a["k"], float), np.asarray(b["k"], float)
    ya, yb = np.array([np.nan if v is None else v for v in a["R"][s]], float), np.array([np.nan if v is None else v for v in b["R"][s]], float)
    if len(ka) < 2 or len(kb) < 2:
        return None
    lo, hi = max(np.nanmin(ka), np.nanmin(kb)), min(np.nanmax(ka), np.nanmax(kb))
    if not hi > lo:
        return None
    z = np.arange(math.ceil(lo), math.floor(hi) + 1, dtype=float)
    oa, ob = np.isfinite(ya), np.isfinite(yb)
    if oa.sum() < 2 or ob.sum() < 2:
        return None
    d = np.interp(z, ka[oa], ya[oa]) - np.interp(z, kb[ob], yb[ob])
    return _fin(np.sqrt(np.mean(d ** 2))) if len(d) else None


# ---------------------------------------------------------------- the groups
def compare(groups: list[dict], kind: str = "cam", ma: int = 31, line: int = 5) -> dict:
    """groups: [{id, eq, product, rolls: [kept roll features]}] → per roll the repeat · flow, per group the repeat's median ·
    one line, and V1 ~ V4."""
    S = 8
    out_groups = []
    for g in groups:
        rolls = [roll_parts(h, kind, ma) for h in g["rolls"]]
        for r in rolls:
            for s in range(S):
                r["flow"].setdefault("line", [])
                r["flow"]["line"].append(moving_median([p["v"][s] for p in r["flow"]["bars"]], line))
        # the group's repeat: the median over its rolls per layer (mean with ≤ 2 rolls — said with n_rolls)
        gk, gR = [], [[] for _ in range(S)]
        ks = [np.asarray(r["repeat"]["k"], float) for r in rolls if len(r["repeat"]["k"])]
        if ks:
            if kind == "mode":
                nb = min(len(k) for k in ks)
                gk = _arr(_quiet(np.nanmedian, np.stack([k[:nb] for k in ks]), axis=0))
                grid = np.asarray(gk, float)
            else:
                grid = np.arange(1, int(max(np.nanmax(k) for k in ks)) + 1, dtype=float)
                gk = _arr(grid)
            for s in range(S):
                st = []
                for r in rolls:
                    k = np.asarray(r["repeat"]["k"], float)
                    y = np.array([np.nan if v is None else v for v in r["repeat"]["R"][s]], float)
                    if len(k) < 2 or np.isfinite(y).sum() < 2:
                        continue
                    ok = np.isfinite(y)
                    st.append(np.interp(grid, k[ok], y[ok], left=np.nan, right=np.nan))
                if st:
                    a = np.stack(st)
                    gR[s] = _arr(_quiet(np.nanmean if len(st) <= 2 else np.nanmedian, a, axis=0))
        # V1 · V2 per group (pooled over its rolls)
        v1 = []
        for s in range(S):
            parts = [r["_v1"][s] for r in rolls]
            pooled = {key: (_fin(_quiet(np.nanmean, np.array([p[key] for p in parts if p[key] is not None], float))) if any(p[key] is not None for p in parts) else None) for key in ("R", "D", "e")}
            v1.append(_shares(pooled))
        n_bars = sum(r["n_bars"] for r in rolls)
        v2 = []
        for s in range(S):
            num = sum((r["repeat"]["agree"][s] or 0) * r["n_bars"] for r in rolls if r["repeat"]["agree"][s] is not None)
            den = sum(r["n_bars"] for r in rolls if r["repeat"]["agree"][s] is not None)
            v2.append(round(num / den, 1) if den >= MIN_AGREE_BARS else None)
        # the group's moving average and band: the rolls' (on the group's grid) — median per point
        gma, gband = [[] for _ in range(S)], [None] * S
        if ks:
            for s in range(S):
                st = []
                for r in rolls:
                    k = np.asarray(r["repeat"]["k"], float)
                    y = np.array([np.nan if v is None else v for v in (r["repeat"]["ma"][s] or [])], float)
                    if len(k) >= 2 and len(y) == len(k) and np.isfinite(y).sum() >= 2:
                        ok = np.isfinite(y)
                        st.append(np.interp(grid, k[ok], y[ok], left=np.nan, right=np.nan))
                if st:
                    gma[s] = _arr(_quiet(np.nanmedian, np.stack(st), axis=0))
                bs = [r["repeat"]["band"][s] for r in rolls if r["repeat"]["band"][s]]
                if bs:
                    nb = min(len(b["x"]) for b in bs)
                    col = lambda key: np.stack([np.array([np.nan if v is None else v for v in b[key][:nb]], float) for b in bs])  # noqa: E731
                    gband[s] = {"x": _arr(_quiet(np.nanmedian, col("x"), axis=0)), "lo": _arr(_quiet(np.nanmedian, col("lo"), axis=0)), "hi": _arr(_quiet(np.nanmedian, col("hi"), axis=0))}
        out_groups.append({"id": g["id"], "eq": g["eq"], "product": g["product"], "n_rolls": len(rolls), "n_bars": n_bars,
                           "repeat": {"k": gk, "R": gR, "ma": gma, "band": gband}, "v1": v1, "v2": v2, "v4": v4(rolls), "rolls": rolls})
    for g in out_groups:
        for r in g["rolls"]:
            r.pop("_v1", None)
    return {"kind": kind, "signals": list(MODES) if kind == "mode" else (out_groups[0]["rolls"][0]["signals"] if out_groups and out_groups[0]["rolls"] else []),
            "groups": out_groups, "v3": v3(out_groups)}


def v3(groups: list[dict]) -> dict:
    """RMS distance (µm) between R curves — rolls of one group / groups of one model (other equipment) / groups of one
    equipment (other model): the median over the pairs and the signals · none without pairs."""
    S = 8
    rolls, models, eqs = [], [], []
    for g in groups:
        rs = g["rolls"]
        for i in range(len(rs)):
            for j in range(i + 1, len(rs)):
                rolls += [_rms(rs[i]["repeat"], rs[j]["repeat"], s) for s in range(S)]
    for i in range(len(groups)):
        for j in range(i + 1, len(groups)):
            a, b = groups[i], groups[j]
            if not a["repeat"]["k"] or not b["repeat"]["k"]:
                continue
            d = [_rms(a["repeat"], b["repeat"], s) for s in range(S)]
            if a["product"] == b["product"] and a["eq"] != b["eq"]:
                models += d
            elif a["eq"] == b["eq"] and a["product"] != b["product"]:
                eqs += d

    def med(x):
        x = [v for v in x if v is not None]
        return round(float(np.median(x)), 3) if x else None
    return {"rolls": med(rolls), "eqs_same_model": med(models), "models_same_eq": med(eqs)}


def v4(rolls: list[dict]) -> dict:
    """The flow's share common to the group's rolls by roll position (20 bins: per bin the rolls' median = common;
    share = 1 − var(rest) / var(all)) · the bars' lag-1 correlation (median over rolls) — per signal; ≥ 3 rolls."""
    S = 8
    if len(rolls) < MIN_V4_ROLLS:
        return {"judged": False, "why": f"롤 {len(rolls)}개 — {MIN_V4_ROLLS}개부터 판단", "common": [None] * S, "lag1": [None] * S}
    common, lag1 = [], []
    for s in range(S):
        cells = np.full((len(rolls), POS_BINS), np.nan)
        lags = []
        for i, r in enumerate(rolls):
            pts = r["flow"]["bars"]
            x = np.array([p["x_pos"] for p in pts], float)
            y = np.array([np.nan if p["v"][s] is None else p["v"][s] for p in pts], float)
            y = y - _quiet(np.nanmedian, y) if np.isfinite(y).any() else y  # (each roll about its own middle — the levels' difference is not the flow's shape)
            bi = np.clip((x / 100.0 * POS_BINS).astype(int), 0, POS_BINS - 1)
            for b in range(POS_BINS):
                m = (bi == b) & np.isfinite(y)
                if m.any():
                    cells[i, b] = np.median(y[m])
            ok = np.isfinite(y)
            if ok.sum() >= 4 and np.std(y[ok][:-1]) > 0 and np.std(y[ok][1:]) > 0:
                lags.append(float(np.corrcoef(y[ok][:-1], y[ok][1:])[0, 1]))
        com = _quiet(np.nanmedian, cells, axis=0)
        rest = cells - com[None, :]
        tot = _quiet(np.nanvar, cells)
        share = 1.0 - _quiet(np.nanvar, rest) / tot if tot and np.isfinite(tot) and tot > 0 else np.nan
        common.append(_fin(round(100.0 * share, 1)) if np.isfinite(share) else None)
        lag1.append(round(float(np.median(lags)), 2) if lags else None)
    return {"judged": True, "why": None, "common": common, "lag1": lag1}


def sheets(d: dict, cond: list[tuple[str, object]], anon: bool = False) -> list[tuple[str, list[str], list[list]]]:
    """The answer → [('결과', …), ('반복', …), ('흐름', …), ('조건', …)] — anon: '묶음 1' · '롤 1-1' for the names."""
    sig = d.get("signals") or []
    gname = {g["id"]: (f"묶음 {i + 1}" if anon else f"{g['eq']} · {g['product']}") for i, g in enumerate(d.get("groups", []))}
    rname = {}
    for i, g in enumerate(d.get("groups", [])):
        for j, r in enumerate(g["rolls"]):
            rname[(g["id"], r["roll"])] = f"롤 {i + 1}-{j + 1}" if anon else str(r["roll"])
    res = []
    for g in d.get("groups", []):
        for s, nm in enumerate(sig):
            v1, v4 = g["v1"][s], g["v4"]
            res.append([gname[g["id"]], nm, g["n_rolls"], g["n_bars"], v1["R"], v1["D"], v1["e"], g["v2"][s],
                        v4["common"][s] if v4["judged"] else None, v4["lag1"][s] if v4["judged"] else None, None if v4["judged"] else v4["why"]])
    v3 = d.get("v3") or {}
    res.append(["V3 (µm)", "롤 사이", None, None, None, None, None, None, None, None, v3.get("rolls")])
    res.append(["V3 (µm)", "설비 사이(같은 모델)", None, None, None, None, None, None, None, None, v3.get("eqs_same_model")])
    res.append(["V3 (µm)", "모델 사이(같은 설비)", None, None, None, None, None, None, None, None, v3.get("models_same_eq")])
    head = ["묶음", "신호", "롤", "bar", "V1 반복 %", "V1 시작값 %", "V1 bar 안 %", "V2 일치도 %", "V4 공통 %", "V4 이웃 상관", "말 · V3"]
    rep = []
    for g in d.get("groups", []):
        for r in g["rolls"]:
            k = r["repeat"]["k"]
            for i, kk in enumerate(k):
                rep.append([gname[g["id"]], rname[(g["id"], r["roll"])], kk] + [r["repeat"]["R"][s][i] if i < len(r["repeat"]["R"][s]) else None for s in range(len(sig))])
    flw = []
    for g in d.get("groups", []):
        for r in g["rolls"]:
            for b in r["flow"]["bars"]:
                flw.append([gname[g["id"]], rname[(g["id"], r["roll"])], b["x_bar"], b["x_cum"], b["x_pos"], None if anon else b.get("t0")] + list(b["v"]))
    return [("결과", head, res), ("반복", ["묶음", "롤", "층", *sig], rep), ("흐름", ["묶음", "롤", "bar 번호", "누적 층수", "롤 위치 %", "시작 시각", *sig], flw),
            ("조건", ["항목", "값"], [[a, b] for a, b in cond])]
