"""P6 · P7 — outlier bars and the case decision for one roll (docs/RC6_DESIGN_ROLL_TREND.md 4.6 · 4.7 · 5).

From the kept bar features only. The order matters (4.7): enough bars → a camera's own measurement (D5 · D6, marked as
suspect) → outlier bars (C3 · C6, C7 kept) → inside the bars (A) → along the roll (B) → both together by ρ per mode (C).
The result is a list of findings: case id, level (bar / roll / one bar / camera), the numbers it was judged on, the bars
it covers. D1 – D4 need several rolls (stage 6). A case listed false in show (settings) is computed but not shown.

Along the roll, a drift can be well under the per-bar detection limit (0.2 µm a bar) and still be clear over the roll:
ρ there comes from the growth over all bars together (the median E against the start values' slope per bar), not from
bar pairs.
"""
from __future__ import annotations

import warnings

import numpy as np

from .features import SIGMA_R  # (U-194)
from . import margin as rtmargin
from .light import _arr, bar_levels, bar_modes, growth_wording, trends
from .modes import MODES, describe, modes
from .repeat import reset_ratio
from .roll import approach, change_point, outliers, period, trend


def _nanmed(x, axis=None):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        return np.nanmedian(x, axis=axis)


def _rse(x) -> float:
    """The robust error of a median over bars: 1.4826 · MAD / √n."""
    x = np.asarray(x, float)
    x = x[np.isfinite(x)]
    return float(1.4826 * np.median(np.abs(x - np.median(x))) / np.sqrt(len(x))) if len(x) >= 3 else np.inf


def _bends(y: np.ndarray, min_seg: int = 4) -> dict:
    """The best kink (two lines meeting) and the best step (a line with a jump) against one line, on y over 0 … 1:
    → {line_sse, kink: (sse, at, change of slope), step: (sse, at, jump)}."""
    y = np.asarray(y, float)
    m = np.isfinite(y)
    y = y[m]
    n = len(y)
    x = np.linspace(0, 1, n)
    out = {"line_sse": np.inf, "kink": (np.inf, None, 0.0), "step": (np.inf, None, 0.0)}
    if n < 3 * min_seg:
        return out
    A = np.column_stack([np.ones(n), x])
    out["line_sse"] = float(((y - A @ np.linalg.lstsq(A, y, rcond=None)[0]) ** 2).sum())
    for k in range(min_seg, n - min_seg):
        h = np.maximum(0, x - x[k])
        Ak = np.column_stack([np.ones(n), x, h])
        ck = np.linalg.lstsq(Ak, y, rcond=None)[0]
        sk = float(((y - Ak @ ck) ** 2).sum())
        if sk < out["kink"][0]:
            out["kink"] = (sk, k / n, float(ck[2]))
        st = (x >= x[k]).astype(float)
        As = np.column_stack([np.ones(n), x, st])
        cs = np.linalg.lstsq(As, y, rcond=None)[0]
        ss = float(((y - As @ cs) ** 2).sum())
        if ss < out["step"][0]:
            out["step"] = (ss, k / n, float(cs[2]))
    return out


def _f_better(line_sse: float, sse: float, n: int, p: int = 3) -> float:
    """How much a model with one more term beats the line: (SSE_line − SSE) ÷ (SSE ÷ (n − p))."""
    return (line_sse - sse) / (sse / max(1, n - p)) if sse > 0 and np.isfinite(line_sse) else 0.0


def _flow(feat: dict, bars: list[dict]) -> np.ndarray:
    """The values along the roll (each bar's ~40 binned points per signal) less the repeat component at those layers."""
    k = np.asarray(feat["repeat"]["k"], int)
    R = np.asarray(feat["repeat"]["R"], float)
    cols = []
    for b in bars:
        tr = np.asarray(b["f"]["trace"], float)
        km = np.asarray(b["f"]["trace_k"], float).astype(int)
        rep = np.zeros_like(tr)
        if len(k) and R.size:  # R at the bin's middle layer and the next (one odd, one even: R carries the odd/even difference)
            j, j2 = np.clip(km - 1, 0, len(k) - 1), np.clip(km, 0, len(k) - 1)
            rr = (R[:, j] + R[:, j2]) / 2
            rep = np.where(np.isfinite(rr), rr, 0.0)
        cols.append(tr - rep)
    return np.concatenate(cols, axis=1) if cols else np.zeros((8, 0))


def _mode_series(X: np.ndarray, xi, eta) -> dict[str, np.ndarray]:
    out = {m: np.empty(X.shape[1]) for m in MODES}
    for j in range(X.shape[1]):
        mm = modes(X[:4, j], X[4:, j], xi, eta)
        for m in MODES:
            out[m][j] = mm[m]
    return out


def _words(s: dict, a, b, xi, eta):
    return {"a": a, "b": b, "xi": xi, "eta": eta, "share_global": s["share_global"], "share_edge": s["share_edge"], "share_corner": s["share_corner"],
            "share_pair": s["share_pair"], "rot_angle_deg": s["rot_angle_deg"], "sig_k": s["sig_k"]}


def _explained(found: list[dict], use: list[dict], bm: dict, me: float) -> list[dict]:
    """검토 R3-1: what one roll-direction case already explains is not said as another (a wrong case raises a wrong
    candidate): B12 (settling early) — not B4 · B1 · B2 on its mode, the change stops early; B5 (a step) — not B1 · B2,
    unless a trend is left once the step is taken out; B6 (a jump at a stop) — not C3 · C6 on its bar; C5 (the case
    changes mid-roll) — not the whole roll's A cases (C5 carries the two parts' words)."""
    by = {f["id"]: f for f in found}
    drop: set[str] = set()
    if "B12" in by:
        m = by["B12"].get("mode")
        drop |= {f["id"] for f in found if f["id"] in ("B1", "B2") and f.get("mode") == m} | ({"B4"} if m == "Sx" else set())
    if "B5" in by:
        uids = [b["uid"] for b in use]
        at = uids.index(by["B5"]["at"]) if by["B5"]["at"] in uids else None
        for f in found:
            if f["id"] in ("B1", "B2") and at is not None:
                y = np.asarray(bm["D"][f.get("mode") or "Tx"], float)
                rest = y - np.where(np.arange(len(y)) >= at, _nanmed(y[at:]), _nanmed(y[:at]))
                t = trend(rest)
                if not (t["p"] is not None and t["p"] < 0.01 and abs(t["change"] or 0) >= me):
                    drop.add(f["id"])
    if "B6" in by:
        b6 = by["B6"]["at"]
        drop |= {f["id"] for f in found if f["id"] in ("C3", "C6") and b6 in (f.get("bars") or [])}
    if "C5" in by:
        drop |= {f["id"] for f in found if f["id"].startswith("A") or f["id"] in ("B1", "B2", "B4")}
    if "B12" in by:
        drop.add("C5")  # (the early settling makes the parts look different)
    if "A13" in by:
        drop.add("A19")  # (a bend at one layer: the early part departs by its shape)
    if "A19" in by:
        drop.add("A14")  # (a jump right after the start reads as a step)
    if {"A16", "B8"} & set(by):
        drop.add("A15")  # (a growing jitter makes the odd / even difference noisier)
    return [f for f in found if f["id"] not in drop]



def _level_shares(lv: dict) -> dict:
    """RC8 U-15 · U-18: the shares of the bars by the margin their growth uses, the median margin used, and the share
    without a design margin (the µm floor)."""
    n = len(lv["level"])
    if not n:
        return {"n": 0}
    out = {k: round(sum(x == k for x in lv["level"]) / n, 3) for k in ("none", "small", "big", "grade")}
    used = [m for m in lv["margin_um"] if m is not None]
    out.update({"n": n, "no_margin": round(sum(x is None for x in lv["level"]) / n, 3),
                "margin_um_p50": round(float(np.median(used)), 1) if used else None})
    return out

def analyse(feat: dict, s: dict, exclude: set[str] | None = None, part: tuple[int, int] | None = None) -> dict:
    """One roll → {enough, findings [...], outlier_bars, wording, reset, start_wording, numbers}. exclude: uids left out by
    the person; part: a range of bar positions (from, to) to analyse alone ("이 구간만 분석")."""
    exclude = exclude or set()
    allbars = [b for b in feat["bars"] if "f" in b and not b.get("skip")]
    if part:
        allbars = allbars[part[0]:part[1] + 1]
    use = [b for b in allbars if b["uid"] not in exclude]
    xi, eta = np.asarray(feat["xi"], float), np.asarray(feat["eta"], float)
    a_, b_ = (feat.get("a") or 1.0), (feat.get("b") or 1.0)
    W = _words(s, a_, b_, xi, eta)
    found: list[dict] = []
    if len(use) < s["min_bars"]:
        return {"enough": False, "n_bars": len(use), "findings": [], "why": f"쓸 수 있는 bar 가 {len(use)}개 — {s['min_bars']}개 이상이어야 판정"}
    me = s["min_effect_um"]
    frac = lambda m: float(np.mean(m)) if len(m) else 0.0  # noqa: E731

    # 2 — a camera's own measurement (one roll: "suspect", never certain)
    sig = _arr(use, "sigma")
    cam_sig = _nanmed(np.concatenate([sig[:, :4], sig[:, 4:]], axis=0), axis=0)
    for i in range(4):
        others = _nanmed(np.delete(cam_sig, i))
        if np.isfinite(cam_sig[i]) and others > 0 and cam_sig[i] >= s["cam_noise_ratio"] * others:
            found.append({"id": "D6", "level": "camera", "camera": feat["channels"][i], "ratio": float(cam_sig[i] / others), "suspect": True})
        if np.isfinite(cam_sig[i]) and others > 0 and cam_sig[i] <= 0.05 * others:
            found.append({"id": "D5", "level": "camera", "camera": feat["channels"][i], "ratio": float(cam_sig[i] / others), "suspect": True})

    # 3 — outlier bars against the local trend (on g, not E: another layer count is no outlier — C7)
    bm = bm_use = bar_modes(feat, use)
    g_tot = np.sqrt(sum(bm["g"][m] ** 2 for m in MODES))
    D_tot = np.sqrt(sum(bm["D"][m] ** 2 for m in MODES))
    rms = _nanmed(_arr(use, "fit_rms"), axis=1)
    jit = _nanmed(sig, axis=1)
    k = s["outlier_k"]
    fl = rtmargin.outlier_floors(feat, use, s, float(np.median([b["n_layers"] for b in use])))  # (U-33: a share of the margin)
    g_any = np.any(np.stack([outliers(bm["g"][m], k, floor=fl["slope"]) for m in ("Tx", "Ty", "Sx", "Sy")]), axis=0)  # (per mode: a slope turning over keeps its size)
    marks = {"start": outliers(D_tot, k, floor=fl["start"]), "slope": outliers(g_tot, k, floor=fl["slope"]) | g_any,
             "shape": outliers(rms, k, floor=fl["shape"]), "jitter": outliers(jit, k, floor=fl["jitter"])}
    out_any = np.any(np.stack(list(marks.values())), axis=0)
    out_bars = []
    E_use = _arr(use, "E")
    E_med = _nanmed(E_use, axis=0)
    for i in np.flatnonzero(out_any):
        tr = np.asarray(use[i]["f"]["trace"], float)
        dev = np.abs(E_use[i] - E_med)  # the signal where this bar departs most from the others (not the noisiest)
        dom = int(np.nanargmax(dev)) if np.isfinite(dev).any() else int(np.nanargmax(np.nanstd(tr, axis=1)))
        bd = _bends(tr[dom])
        nt = int(np.isfinite(tr[dom]).sum())
        kinked = max(_f_better(bd["line_sse"], bd["kink"][0], nt), _f_better(bd["line_sse"], bd["step"][0], nt)) >= 12
        out_bars.append({"uid": use[i]["uid"], "label": use[i]["label"], "kinds": [n for n, m in marks.items() if m[i]],
                         "events": len(use[i]["f"].get("events", [])), "kinked": bool(kinked), "stop": bool((use[i].get("gap_before_min") or 0) > s["gap_minutes"])})
    for ob in out_bars:
        if (ob["events"] or ob["kinked"]) and ("slope" in ob["kinds"] or "shape" in ob["kinds"]):
            found.append({"id": "C3", "level": "one bar", "bars": [ob["uid"]], "label": ob["label"], "kinds": ob["kinds"]})
    oi = np.flatnonzero(out_any)
    if len(oi) >= 3 and np.ptp(np.diff(oi)) <= 1:
        found.append({"id": "C6", "level": "roll", "bars": [use[i]["uid"] for i in oi], "every": float(np.mean(np.diff(oi)))})
    keep = [b for i, b in enumerate(use) if not out_any[i]] if len(use) - out_any.sum() >= s["min_bars"] else use
    n_l = np.array([b["n_layers"] for b in keep], float)
    if np.ptp(n_l) >= 0.15 * np.median(n_l):
        found.append({"id": "C7", "level": "roll", "layers": [int(n_l.min()), int(n_l.max())]})

    # 5 — inside the bars (A)
    bm = bar_modes(feat, keep)
    wording = growth_wording(feat, keep, s)
    gaps = np.array([np.nan if b.get("gap_before_min") is None else b["gap_before_min"] for b in keep], float)
    reset = {m: reset_ratio(bm["D"][m], bm["E"][m], gaps, s["gap_minutes"], me * 0.5) for m in MODES}
    rho = {m: reset[m]["rho"] for m in MODES}
    E = _arr(keep, "E")
    shp = np.array([b["f"]["shape"] for b in keep], float)  # [bars × signals × 4: line, curve, s, spike]
    dom_sig = int(np.nanargmax(np.abs(_nanmed(E, axis=0)))) if np.isfinite(E).any() else 0
    sh_med = _nanmed(shp, axis=0)  # [signals × 4]
    noise = float(_nanmed(sig)) if np.isfinite(sig).any() else 1.0
    # a growth that is really one up-and-down: the S part beats the line part of the same fit (A18, not A1)
    # a "growth" that is really one up-and-down or an early spike: that part beats the line part of the same fit (A18 /
    # A19, not A1 · A10)
    s_beats_line = max(abs(sh_med[dom_sig, 2]), abs(sh_med[dom_sig, 3])) > abs(sh_med[dom_sig, 0])
    grows = wording["kind"] != "none" and not s_beats_line
    words = wording.get("words", [])
    share = wording.get("share", 0.0)
    hi, lo = s["reset_high"], s["reset_low"]
    shares = wording.get("shares", {}) if grows else {}
    main_mode = max(shares, key=shares.get) if shares else None
    rho_main = rho.get(main_mode) if main_mode else None
    g_trend = {m: trend(bm["g"][m]) for m in MODES}
    n_med = float(np.median([b["n_layers"] for b in keep]))
    const_g = lambda m: not (g_trend[m]["p"] is not None and g_trend[m]["p"] < 0.01 and abs(g_trend[m]["change"] or 0) * n_med / 100 >= me)  # noqa: E731  (µm over a bar)
    saw = rho_main is not None and rho_main >= hi
    A_MAP = {"Tx": "A1", "Ty": "A2", "Sx": "A3", "Sy": "A4", "iso": "A5", "pull": "A6", "rot": "A7", "shear_md": "A8", "shear_cd": "A8", "Kx": "A9", "Ky": "A11"}
    if grows and wording["kind"] == "global" and words[0] in A_MAP:
        cid = A_MAP[words[0]]
        if cid in ("A1", "A2") and not const_g(words[0]) and saw:
            found.append({"id": "C2", "level": "bar+roll", "mode": words[0], "rho": rho_main, "change": g_trend[words[0]]["change"]})
        elif rho_main is not None and rho_main < hi:
            pass  # not a sawtooth: judged along the roll (B / C)
        else:
            found.append({"id": cid, "level": "bar", "mode": words[0], "share": share, "rho": rho_main})
    if grows and wording["kind"] == "edge":
        found.append({"id": "A17", "level": "bar", "edge": words[0], "share": share, "rho": rho_main})
    if grows and wording["kind"] == "corner":
        found.append({"id": "A10", "level": "bar", "camera": words[0], "share": share, "rho": rho_main})
    # A12 — fast first, slow after: the growing signal's front ÷ back slope, the median over the bars
    hr = _arr(keep, "half_ratio")[:, dom_sig]
    if grows and np.isfinite(hr).sum() >= 3 and _nanmed(hr) >= s["curve_ratio"] and abs(sh_med[dom_sig, 1]) > s["sig_k"] * max(_rse(shp[:, dom_sig, 1]), 1e-9) \
            and abs(sh_med[dom_sig, 1]) > abs(sh_med[dom_sig, 3]):  # (a curve, not an early spike — A19)
        found.append({"id": "A12", "level": "bar", "ratio": float(_nanmed(hr))})
    # A13 · A14 — every bar bends at the same layer: the repeat shape of the growing signal (or the events)
    R = np.asarray(feat["repeat"]["R"], float)
    if R.size:
        rdom = int(np.nanargmax(np.nanstd(R, axis=1)))
        bd = _bends(R[rdom])
        kinds = {"kink": ("A13", bd["kink"]), "step": ("A14", bd["step"])}
        best = min(kinds, key=lambda x: kinds[x][1][0])
        cid, (sse, at, size) = kinds[best]
        nr = int(np.isfinite(R[rdom]).sum())
        if at is not None and _f_better(bd["line_sse"], sse, nr) >= 50 and abs(size) >= me:
            other = kinds["step" if best == "kink" else "kink"][1][0]
            if sse < 0.85 * other:
                found.append({"id": cid, "level": "bar", "layer": int(round(at * len(feat["repeat"]["k"]))), "size": size})
    for kind, cid in (("kink", "A13"), ("step", "A14")):  # the engine's events, when present
        if any(f["id"] == cid for f in found):
            continue
        layers = [[e[0] for e in b["f"].get("events", []) if e[1] == kind] for b in keep]
        alll = [x for ls in layers for x in ls]
        if alll:
            centre = float(np.median(alll))
            hit = [any(abs(x - centre) <= s["recur_layer_tol"] for x in ls) for ls in layers]
            if frac(hit) >= s["recur_share"]:
                found.append({"id": cid, "level": "bar", "layer": int(round(centre)), "share_bars": frac(hit)})
    # A15 — the odd/even difference grows inside the bars, the mean does not
    zs = _arr(keep, "z_slope")
    zc = _nanmed(zs, axis=0) * float(np.median(n_l)) / 100  # µm over a bar
    zse = np.array([_rse(zs[:, j]) for j in range(zs.shape[1])]) * float(np.median(n_l)) / 100
    if not grows and np.any((np.abs(zc) > s["sig_k"] * zse) & (np.abs(zc) >= me)):
        found.append({"id": "A15", "level": "bar", "change_um": float(zc[np.nanargmax(np.abs(zc))])})
    # A16 — the jitter grows inside the bars
    sf, sb = _arr(keep, "sigma_front"), _arr(keep, "sigma_back")
    with np.errstate(all="ignore"):
        jr = _nanmed(sb / sf, axis=1)
    if frac(jr >= s["jitter_ratio"]) >= s["recur_share"]:
        found.append({"id": "A16", "level": "bar", "ratio": float(_nanmed(jr))})
    # A18 · A19 — one up-and-down, an early spike: the parts of the repeat component R(k) (the median over the bars —
    # far quieter than one bar), kept when large against R's own residual and of the same sign in most bars
    parts = np.zeros((0, 5))
    if R.size and np.isfinite(R).any():
        from .features import _basis
        kk = np.asarray(feat["repeat"]["k"], float)
        uu = (kk - kk.min()) / max(1.0, kk.max() - kk.min())
        Bk = np.column_stack([np.ones(len(uu)), _basis(uu)])
        parts, resid = [], []
        for j in range(R.shape[0]):
            ok = np.isfinite(R[j])
            if ok.sum() < 20:
                parts.append(np.full(5, np.nan)), resid.append(np.nan)
                continue
            cf = np.linalg.lstsq(Bk[ok], R[j][ok], rcond=None)[0]
            parts.append(cf), resid.append(float(np.std(R[j][ok] - Bk[ok] @ cf)))
        parts = np.array(parts)
        rn = float(_nanmed(resid)) if np.isfinite(resid).any() else noise
        # A19 (the design's words): the first 10 % departs from a line through the middle layers (30 … 60 %: the spike has died away)
        early = np.full(R.shape[0], np.nan)
        for j in range(R.shape[0]):
            ok = np.isfinite(R[j])
            near = ok & (uu >= 0.30) & (uu <= 0.60)
            first = ok & (uu < 0.10)
            if near.sum() >= 5 and first.sum() >= 3:
                cf = np.polyfit(uu[near], R[j][near], 1)
                early[j] = float(np.mean(R[j][first] - np.polyval(cf, uu[first])))
        if np.isfinite(early).any():
            j = int(np.nanargmax(np.abs(early)))
            sp_bar = []  # the same measure on each bar's own trace (its first 10 % against its 30 … 60 % line)
            for b in keep:
                tr = np.asarray(b["f"]["trace"], float)[j]
                tu = np.linspace(0, 1, len(tr))
                nb_, fb_ = (tu >= 0.30) & (tu <= 0.60) & np.isfinite(tr), (tu < 0.10) & np.isfinite(tr)
                sp_bar.append(float(np.mean(tr[fb_] - np.polyval(np.polyfit(tu[nb_], tr[nb_], 1), tu[fb_]))) if nb_.sum() >= 3 and fb_.any() else np.nan)
            sp_bar = np.array(sp_bar)
            if abs(early[j]) >= max(me, 3 * rn) and frac(np.sign(sp_bar) == np.sign(early[j])) >= s["recur_share"]:
                found.append({"id": "A19", "level": "bar", "signal": (feat.get("signals") or list(range(8)))[j], "size_um": float(early[j])})
        for col, cid, need in ((4, "A18", max(me, 3 * rn)),):
            j = int(np.nanargmax(np.abs(parts[:, col - 1]))) if np.isfinite(parts[:, col - 1]).any() else None
            if j is None:
                continue
            amp = float(parts[j, col - 1])
            same = frac(np.sign(shp[:, j, col - 2]) == np.sign(amp)) if shp.size else 0.0
            if abs(amp) >= need and same >= s["recur_share"] and not grows:
                found.append({"id": cid, "level": "bar", "signal": feat.get("signals", [None] * 8)[j] if feat.get("signals") else j, "size_um": amp})

    # 6 — along the roll (B)
    Dm = bm["D"]
    D_tr = {m: trend(Dm[m]) for m in MODES}
    sig_tr = lambda m: D_tr[m]["p"] is not None and D_tr[m]["p"] < 0.01 and abs(D_tr[m]["change"] or 0) >= me  # noqa: E731
    Dsig = np.array([b["f"]["D"] for b in keep], float)
    Dsig_use = np.array([b["f"]["D"] for b in use], float)  # (the steps: a stepped bar may be a start-value outlier)
    start_word = None
    sig_sig = [(lambda t: t["p"] is not None and t["p"] < 0.01 and abs(t["change"] or 0) >= me)(trend(Dsig[:, j])) for j in range(Dsig.shape[1])]
    if any(sig_tr(m) for m in MODES) or any(sig_sig):  # (a single camera's drift spreads over several modes)
        ch = np.array([trend(Dsig[:, j])["change"] or 0.0 for j in range(Dsig.shape[1])])
        start_word = describe(ch[:4], ch[4:], **W)
    # ρ from the growth over all bars together, per mode: 1 − (start value's slope per bar) ÷ (median growth); "continuous"
    # (B2 · B4) when the median growth is nearer the start values' slope per bar than 0 (each by its error) — a staircase
    # with no growth inside (B1) the other way
    rho_all, flowing = {}, {}
    for m in MODES:
        aggE = float(_nanmed(bm["E"][m]))
        seE = max(_rse(bm["E"][m]), 1e-6)
        sl = D_tr[m]["slope"]
        rho_all[m] = (1 - sl / aggE) if sl is not None and abs(aggE) > s["sig_k"] * seE and abs(aggE) > 0.05 else None
        if rho_all[m] is not None:  # 검토 R3-2: ρ only when its own error is small (±0.15) — else "계산 못 함", never a noisy number
            y = np.asarray(Dm[m], float)
            i = np.arange(len(y), dtype=float)
            ok_ = np.isfinite(y)
            if ok_.sum() >= 4:
                res_ = y[ok_] - np.polyval(np.polyfit(i[ok_], y[ok_], 1), i[ok_])
                se_sl = float(np.std(res_) / np.sqrt(max(1e-9, ((i[ok_] - i[ok_].mean()) ** 2).sum())))
                if np.hypot(se_sl / abs(aggE), sl * seE / aggE ** 2) > 0.15:
                    rho_all[m] = None
        flowing[m] = sl is not None and abs(sl) > 0 and abs(aggE - sl) / seE < abs(aggE) / seE
    t0 = np.array([np.datetime64(b["t0"]).astype("datetime64[s]").astype(float) / 60 if b.get("t0") else np.nan for b in keep])
    if start_word and start_word["kind"] != "none":
        sw, w0 = start_word["kind"], (start_word["words"] or [None])[0]
        mode_of = {"Tx": "Tx", "Ty": "Ty", "Sx": "Sx", "Sy": "Sy"}.get(w0)
        r_all = rho_all.get(mode_of) if mode_of else None
        cont = bool(flowing.get(mode_of)) if mode_of else False
        if sw == "global" and w0 in ("Tx", "Ty") and cont:
            found.append({"id": "B2", "level": "roll", "mode": w0, "rho": r_all})
        elif sw == "global" and w0 == "Sx" and cont:
            found.append({"id": "B4", "level": "roll", "rho": r_all})
        elif sw == "corner" and (any(flowing.values()) or not grows):
            found.append({"id": "B11", "level": "roll", "camera": w0})
        elif sw == "global" and w0 in ("Tx", "Ty") and not grows and sig_tr(w0):
            found.append({"id": "B1", "level": "roll", "mode": w0, "change": float(D_tr[w0]["change"] or 0)})
    # B6 — at a stop: the start values jump, then come back slowly (an approach fits better than a line). On every usable
    # bar: the jumped bar is itself an outlier of the start values and would leave `keep` with its stop
    Du = bm_use["D"]
    tu = np.array([np.datetime64(b["t0"]).astype("datetime64[s]").astype(float) / 60 if b.get("t0") else np.nan for b in use])
    for j in range(3, len(use) - 5):
        if (use[j].get("gap_before_min") or 0) <= s["gap_minutes"]:
            continue
        for m in ("Tx", "Ty", "Sx", "Sy"):
            before = _nanmed(Du[m][max(0, j - 4):j])
            jump = float(Du[m][j] - before)
            rec = approach(tu[j:], Du[m][j:])
            if abs(jump) >= me and rec and rec["better"] and np.sign(rec["A"]) == np.sign(jump) and abs(rec["L"] - before) < 0.5 * abs(jump):
                found.append({"id": "B6", "level": "roll", "at": use[j]["uid"], "label": use[j]["label"], "mode": m, "jump": jump, "tau_min": rec["tau"]})
                break
    # B5 — a step in the start values on several signals at once (clearly better than a line)
    cps = []
    for j in range(Dsig_use.shape[1]):
        c = change_point(Dsig_use[:, j], 4, 3.0)
        if c is None or abs(c["size"]) < me:
            continue
        y = Dsig_use[:, j]
        i = np.arange(len(y))
        ok = np.isfinite(y)
        lin = float(((y[ok] - np.polyval(np.polyfit(i[ok], y[ok], 1), i[ok])) ** 2).sum())
        st = float(((y[ok] - np.where(i[ok] >= c["at"], c["after"], c["before"])) ** 2).sum())
        if st < 0.6 * lin:
            cps.append(c)
    if len(cps) >= 2:
        at = int(_nanmed([c["at"] for c in cps]))
        if sum(abs(c["at"] - at) <= 1 for c in cps) >= 2:
            if not any(f["id"] == "B6" and abs([b["uid"] for b in use].index(f["at"]) - at) <= 1 for f in found):
                found.append({"id": "B5", "level": "roll", "at": use[at]["uid"], "label": use[at]["label"], "n_signals": len(cps)})
    # B12 — settling at the start of the roll (the start values approach their end level within the first third)
    for m in ("Sx", "Tx", "Ty", "Sy"):  # (on every usable bar: the first, steepest bars are start-value outliers)
        ap = approach(np.arange(len(use), dtype=float), Du[m])
        if ap and ap["better"] and ap["early"] and abs(ap["A"]) >= me and not any(f["id"] in ("B5", "B6") for f in found):
            found.append({"id": "B12", "level": "roll", "mode": m, "size": ap["A"], "tau_bars": ap["tau"]})
            break
    jt = trend(_nanmed(_arr(keep, "sigma"), axis=1))
    if jt["p"] is not None and jt["p"] < 0.01 and abs(jt["change"] or 0) >= 0.3 * max(noise, 0.1 * SIGMA_R):  # (검토 R3-2 섞음: the jitter is measured around the growth — a growth does not hide it · U-194: 0.1 µm moves with the σ constant)
        found.append({"id": "B8", "level": "roll", "change": jt["change"]})
    zt = trend(_nanmed(np.abs(_arr(keep, "z")), axis=1))
    if zt["p"] is not None and zt["p"] < 0.01 and abs(zt["change"] or 0) >= me:
        found.append({"id": "B10", "level": "roll", "change": zt["change"]})
    flow = _flow(feat, keep)
    if flow.shape[1] >= 12:
        fm = _mode_series(flow, xi, eta)
        pts_per_bar = flow.shape[1] / len(keep)
        for m, cid_long, cid_short in (("Ty", "B3", None), ("Tx", None, "B9")):
            pr = period(fm[m], 3, s["period_acf"])
            near_bar = pr is not None and min(abs(pr["lag"] - q * pts_per_bar) for q in range(1, 6)) <= 0.15 * pts_per_bar
            if pr and float(np.nanstd(fm[m])) >= me / 2 and not near_bar:  # (a lag of whole bars: what is left of the bars' own shape)
                long_ = pr["lag"] > pts_per_bar
                if long_ and cid_long:
                    pr_rot = period(fm["By"] - fm["Ax"], 3, s["period_acf"])
                    if pr_rot and abs(pr_rot["lag"] - pr["lag"]) <= 0.1 * pr["lag"] and float(np.nanstd(fm["By"] - fm["Ax"])) >= me / 2:
                        found.append({"id": "B7", "level": "roll", "period_bars": pr["lag"] / pts_per_bar})
                    else:
                        found.append({"id": cid_long, "level": "roll", "mode": m, "period_bars": pr["lag"] / pts_per_bar})
                if not long_ and cid_short:
                    found.append({"id": cid_short, "level": "roll", "mode": m, "period_layers": pr["lag"] / pts_per_bar * float(np.median(n_l))})

    # 7 — both together, by ρ per mode (C)
    if grows and wording["kind"] == "edge" and words[0].startswith("back") and saw and any(sig_tr(m) for m in ("Tx", "Sx")):
        found.append({"id": "C1", "level": "bar+roll", "edge": words[0], "rho": rho_main})
    rT, rY = rho.get("Tx"), rho_all.get("Ty")
    if rT is not None and rT >= hi and (rY is None or rY <= lo) and any(f["id"] in ("B3", "B7") for f in found):
        found.append({"id": "C4", "level": "bar+roll"})
    # C5 — the growth's words change part-way along the roll (judged per part)
    per = []
    for b in keep:
        e = np.asarray(b["f"]["E"], float)
        d = describe(e[:4], e[4:], **W)
        per.append(d["words"][0] if d["kind"] in ("global", "edge") and np.nanmax(np.abs(e)) >= me else None)
    labels = [p for p in per if p]
    if len(labels) >= 2 * 4:
        best = None
        for c in range(4, len(per) - 4):
            a_part = [p for p in per[:c] if p]
            b_part = [p for p in per[c:] if p]
            if not a_part or not b_part:
                continue
            wa, wb = max(set(a_part), key=a_part.count), max(set(b_part), key=b_part.count)
            pure = (a_part.count(wa) + b_part.count(wb)) / (len(a_part) + len(b_part))
            if wa != wb and (best is None or pure > best[0]):
                best = (pure, c, wa, wb)
        if best and best[0] >= 0.85:
            found.append({"id": "C5", "level": "bar+roll", "at": keep[best[1]]["uid"], "before": best[2], "after": best[3]})
    ids = {f["id"] for f in found}
    if "B12" in ids and ({"A18", "A19"} & ids):
        found.append({"id": "C8", "level": "bar+roll", "with": sorted({"B12", "A18", "A19"} & ids)})
    # what one case already explains is not said again (12: the wording in the dictionary's order) — C8 is decided first
    ids = {f["id"] for f in found}
    drop = set()
    a19 = next((f for f in found if f["id"] == "A19"), None)
    sigs = feat.get("signals") or list(range(8))
    if a19 is not None and "A12" in ids and a19.get("signal") == sigs[dom_sig]:
        # both on one signal: the repeat component's fit says which it is — a curve term or a spike term
        j = dom_sig
        curve_amp = abs(float(parts[j, 2])) if R.size and len(parts) > j else 0.0
        spike_amp = abs(float(parts[j, 4])) if R.size and len(parts) > j else 0.0
        drop |= {"A12"} if spike_amp >= curve_amp else {"A19", "A13"}
    elif "A12" in ids:
        drop |= {"A13", "A19"}  # the curve explains a bend and a fast start
    if "A18" in ids:
        drop |= {"A14", "A19"}  # one up-and-down explains a step and an early departure
    if a19 is not None and "A19" not in drop:
        cam = str(a19.get("signal", "")).split(" ")[0]
        drop |= {"A10"} if any(f["id"] == "A10" and f.get("camera") == cam for f in found) else set()
    found = [f for f in found if f["id"] not in drop]
    found = _explained(found, use, bm_use, me)
    # 검토 R3-3: a roll-direction case needs enough bars — on a shorter roll it is not judged (and said so), never "none"
    need = {k: v for k, v in (s.get("case_min_bars") or {}).items() if not k.startswith("_")}
    not_judged = sorted((k for k, v in need.items() if len(use) < v), key=lambda k: (k[0], int(k[1:])))
    found = [f for f in found if f["id"] not in not_judged]
    show = s.get("show", {})
    for f in found:
        f["show"] = bool(show.get(f["id"], True))
    tb = trends(keep, s, feat)
    lv = bar_levels(feat, keep, s)
    out = {"enough": True, "n_bars": len(use), "n_used": len(keep), "findings": found, "outlier_bars": out_bars, "wording": wording,
           "reset": reset, "rho_all": rho_all, "start_wording": start_word, "trend_bars": float(tb.any(axis=1).mean()) if tb.size else 0.0, "levels": _level_shares(lv),
           "none": not found and not grows, "not_judged": not_judged,
           "detect_um": float(max(me, s["sig_k"] * _nanmed(bm_use["se_E"])))}  # (the smallest change this roll can show)
    from . import tests as discrimination  # (7.4 · 7.5: on what was found)
    out["tests"] = discrimination.run(out, feat, s, keep, use)  # (T4 looks for the stops on every usable bar: the bar after one is often a start outlier)
    out["strain"] = discrimination.strain(out, feat, keep)
    out["physics"] = discrimination.physics(out["strain"], s)
    return out
