"""The variation's split (7단계 차례 5 걸음 3 · Sankey A · A′ — S7_차례5_걸음3_걸음0_AA · 검토 S7-56a · D2 §8.8).

Over the picked rolls' usable bars (the cause step's own features — no layer value read again):
- each bar's straight picture per mode m (the eight of rolltrend.modes, orthogonal — µm add): x(u) = D + E·u, u = 0 … 1
  (D = the start value — the first 20 layers' mean · E = the growth) → its centre c = D + E/2 · its mean square inside E²/12;
- per mode, sums of squares in order: between rolls Σ_b (c̄_roll − c̄)² → between bars in a roll Σ_b (c − c̄_roll)² →
  inside the bar, grown straight Σ_b E²/12; the three of all modes = 100 % (A — where);
- what a found phenomenon explains (A′): its own fit taken out of c (settling A·e^(−j/τ) · the roll position's shape) —
  the drop of the in-roll sum of squares, in the answer's order, from what is left; only in the rolls where it was found ·
  the shape the cause step chose (never chosen again); the share a fit removes by chance (p × rolls ÷ bars) said with it;
- what this split leaves out — the layers' jitter (each bar's σ per signal) — as a size: R = Σ_bar ¼ Σ σ² → covered =
  T / (T + R) (σ is the steps between neighbouring layers — an estimate of the jitter around the straight line);
- intervals by drawing the rolls again (400 · the seed = the material) — the per-roll sums drawn, no fit made again;
  A folds in two steps (rolls vs bars first, then all) when an interval's width passes its share; a phenomenon's band folds
  when its q (its share of the mode's between-bar sum) does.
Pure (I/O 0) · the engine (barshape) untouched · together ≠ because of.
"""
from __future__ import annotations

import numpy as np

from ..rolltrend.features import share_sigma  # (U-194)
from ..eqview.stats import seed_of
from ..rolltrend.light import bar_modes
from ..rolltrend.modes import MODES

N_BOOT = 400
MIN_ROLLS = 5        # (144 · PRECHECK_7 I′ 5a — the shares are drawn from five rolls)
MIN_LAYERS = 40      # (S7-56a §2-5 가: D is the first 20 layers' mean — a bar of fewer than 40 has no straight picture to speak of)
SIZED = ("settle", "radius")  # (the phenomena with a fit to take out — the others measure no size: no band)
DOF = {"settle": 2, "radius": 1}  # (the fit's free numbers per roll — A · τ / the slope; the level goes with the roll's mean)


def _bars(feat: dict) -> list[dict]:
    return [b for b in feat["bars"] if "f" in b and not b.get("skip")]


def _fits(rolls: list[dict], fams: list[dict], cfg: dict) -> dict[str, list[np.ndarray | None]]:
    """Each sized phenomenon's fit f̂ per roll over the roll's usable bars (None: not found in that roll), in the answer's
    order — a later one on the same mode fitted to what the earlier left."""
    from . import analyze as ca
    out: dict[str, list[np.ndarray | None]] = {}
    left: dict[tuple[int, str], np.ndarray] = {}  # (roll, mode) → the start values with the earlier fits taken out
    dims = cfg.get("roll_dims") or {}
    C = 1 - (dims["core_mm"] / dims["outer_mm"]) ** 2 if dims.get("core_mm") and dims.get("outer_mm") else None
    for f in fams:
        k, m = f.get("key"), f.get("mode")
        if k not in SIZED or m not in MODES:
            continue
        per = f.get("per_roll") or []
        fl: list[np.ndarray | None] = []
        for i, r in enumerate(rolls):
            bars = _bars(r["feat"])
            got = per[i] if i < len(per) else None
            if got is None or (k == "settle" and not got) or len(bars) < (6 if k == "settle" else 8):
                fl.append(None)
                continue
            y = left.get((i, m))
            if y is None:
                y = np.asarray(bar_modes(r["feat"], bars)["D"][m], float)
            if k == "settle":
                k0, ap = ca._settle_fit(bars, y, cfg)
                fh = None if not ap else ap["A"] * np.exp(-np.arange(len(y), dtype=float) / ap["tau"])
            else:
                s_ = (np.arange(len(y)) + 0.5) / len(y)
                g = ca._shape_basis(s_, C).get(f.get("tests", {}).get("shape") or "linear")
                if g is None:
                    g = s_
                X = np.column_stack([np.ones(len(y)), g])
                ok = np.isfinite(y)
                coef = np.linalg.lstsq(X[ok], y[ok], rcond=None)[0] if ok.sum() >= 3 else np.zeros(2)
                fh = coef[1] * g
            if fh is not None:
                left[(i, m)] = y - fh
            fl.append(fh)
        out[k] = fl
    return out


def stats(rolls: list[dict], fams: list[dict], cfg: dict) -> dict:
    """The per-roll sums the split and its intervals are made of: per mode n · Σc · Σc² · ΣE²/12 · the jitter R · and per
    sized phenomenon the in-roll sum of squares its fit removed (X_r). Rolls with fewer than two usable bars are left out."""
    fits = _fits(rolls, fams, cfg)
    per = []
    for i, r in enumerate(rolls):
        bars = _bars(r["feat"])
        keep = np.array([(b.get("n_layers") or 0) >= MIN_LAYERS for b in bars], bool)
        if keep.sum() < 2:
            continue
        bm = bar_modes(r["feat"], bars)
        sig = share_sigma(np.array([[np.nan if v is None else v for v in (b["f"]["sigma"] if b["f"].get("sigma") is not None else [np.nan] * 8)] for b in bars], float)[keep])  # (U-194: SIGMA_SHARE)
        row = {"roll": r["roll"], "n": int(keep.sum()), "R": float(np.nansum(0.25 * np.nansum(sig ** 2, axis=1))), "m": {}, "x": {}}
        for m in MODES:
            c = (np.asarray(bm["D"][m], float) + np.asarray(bm["E"][m], float) / 2)[keep]
            E = np.asarray(bm["E"][m], float)[keep]
            row["m"][m] = (float(np.nansum(c)), float(np.nansum(c ** 2)), float(np.nansum(E ** 2) / 12))
        cur: dict[str, np.ndarray] = {}  # (mode → the centres with the earlier fits taken out — the answer's order)
        ss = lambda v: float(np.nansum((v - np.nanmean(v)) ** 2))  # noqa: E731 — around the roll's mean
        for k, fl in fits.items():
            fh = fl[i]
            if fh is None:
                row["x"][k] = 0.0
                continue
            m = next(f["mode"] for f in fams if f.get("key") == k)
            before = cur.get(m)
            if before is None:
                before = (np.asarray(bm["D"][m], float) + np.asarray(bm["E"][m], float) / 2)[keep]
            after_ = before - fh[keep]
            row["x"][k] = ss(before) - ss(after_)
            cur[m] = after_
            row.setdefault("fit", {})[k] = True
        per.append(row)
    return {"rolls": per, "fams": [{"key": f["key"], "mode": f.get("mode")} for f in fams if f.get("key")]}


def parts(st: dict, idx: list[int] | None = None) -> dict:
    """The sums of squares from the per-roll sums (idx: the rolls drawn — again with repeats; None: as they are)."""
    rows = [st["rolls"][i] for i in (idx if idx is not None else range(len(st["rolls"])))]
    n = np.array([r["n"] for r in rows], float)
    out = {"modes": {}, "R": float(sum(r["R"] for r in rows)), "n_bars": int(n.sum())}
    for m in MODES:
        s1 = np.array([r["m"][m][0] for r in rows]); s2 = np.array([r["m"][m][1] for r in rows]); w = np.array([r["m"][m][2] for r in rows])
        cbar = s1.sum() / n.sum()
        sr = float((n * (s1 / n - cbar) ** 2).sum())
        sb = float((s2 - s1 ** 2 / n).sum())
        out["modes"][m] = {"roll": sr, "bar": max(0.0, sb), "layer": float(w.sum())}
    out["x"] = {f["key"]: float(sum(r["x"].get(f["key"], 0.0) for r in rows)) for f in st["fams"] if f["key"] in SIZED}
    return out


def _shares(p: dict) -> dict:
    T = sum(v["roll"] + v["bar"] + v["layer"] for v in p["modes"].values())
    if T <= 0:
        return {"T": 0.0}
    out = {"T": T, "roll": 100 * sum(v["roll"] for v in p["modes"].values()) / T, "bar": 100 * sum(v["bar"] for v in p["modes"].values()) / T,
           "layer": 100 * sum(v["layer"] for v in p["modes"].values()) / T,
           "modes": {m: {k: 100 * v[k] / T for k in ("roll", "bar", "layer")} for m, v in p["modes"].items()}, "q": {}, "x": {}}
    return out


def contribution(rolls: list[dict], fams: list[dict], s: dict, cfg: dict) -> dict:
    """→ {enough, n_rolls, n_bars, why, rms_um, chance_roll, covered_pct, where {roll, bar, layer, ci}, modes [...],
    families [...], rest, fold {A, families}, n_boot, cam_step}."""
    st = stats(rolls, fams, cfg)
    nr = len(st["rolls"])
    base = {"n_rolls": nr, "n_boot": 0, "cam_step": any(f.get("key") == "cam_step" for f in fams)}
    if nr == 0:
        return {**base, "enough": False, "why": "no_bars", "n_bars": 0}
    p = parts(st)
    sh = _shares(p)
    nb = p["n_bars"]
    if sh["T"] <= 0:
        return {**base, "enough": False, "why": "flat", "n_bars": nb}
    T = sh["T"]
    rms = float(np.sqrt(T / nb))
    fam_rows = []
    for f in fams:
        k, m = f.get("key"), f.get("mode")
        if not k:
            continue
        if k not in SIZED or m not in MODES:
            fam_rows.append({"key": k, "mode": m, "sized": False})
            continue
        X = max(0.0, p["x"].get(k, 0.0))
        sb = p["modes"][m]["bar"]
        n_fit = sum(1 for r in st["rolls"] if r.get("fit", {}).get(k))
        cq = DOF[k] * n_fit / nb if nb else None
        fam_rows.append({"key": k, "mode": m, "sized": True, "x": round(100 * X / T, 2), "q": round(X / sb, 4) if sb > 0 else None,
                         "chance_q": round(cq, 4) if cq is not None else None, "chance_x": round(100 * cq * sb / T, 2) if cq is not None else None,
                         "shape": (f.get("tests") or {}).get("shape") or "linear" if k == "radius" else None, "n_fit": n_fit})
    rest = 100 - sum(r["x"] for r in fam_rows if r.get("sized"))
    out = {**base, "n_bars": nb, "rms_um": round(rms, 3), "chance_roll": round((nr - 1) / (nb - 1), 4) if nb > 1 else None,
           "covered_pct": round(100 * T / (T + p["R"]), 1) if T + p["R"] > 0 else None,
           "where": {k: round(sh[k], 2) for k in ("roll", "bar", "layer")},
           "modes": [{"mode": m, "share": round(sum(v.values()), 2), **{k: round(v[k], 2) for k in ("roll", "bar", "layer")}} for m, v in sh["modes"].items()],
           "families": fam_rows, "rest": round(rest, 2)}
    if rms < s["min_effect_um"]:
        return {**out, "enough": False, "why": "small", "fold": {"A": "all", "families": {}}}
    if nr < MIN_ROLLS:
        return {**out, "enough": False, "why": "rolls", "fold": {"A": "all", "families": {r["key"]: True for r in fam_rows if r.get("sized")}}}
    rng = np.random.default_rng(seed_of("cause.contrib|" + ",".join(f"{r['roll']}:{r['n']}" for r in st["rolls"])))
    draws = {"roll": [], "bar": [], "layer": [], "rb": [], "modes": {m: [] for m in MODES}, "q": {r["key"]: [] for r in fam_rows if r.get("sized")}}
    for _ in range(N_BOOT):
        idx = rng.integers(0, nr, nr).tolist()
        pb = parts(st, idx)
        sb_ = _shares(pb)
        if sb_["T"] <= 0:
            continue
        for k in ("roll", "bar", "layer"):
            draws[k].append(sb_[k])
        draws["rb"].append(sb_["roll"] + sb_["bar"])
        for m in MODES:
            draws["modes"][m].append(sum(sb_["modes"][m].values()))
        for r in fam_rows:
            if r.get("sized"):
                sbm = pb["modes"][r["mode"]]["bar"]
                draws["q"][r["key"]].append(max(0.0, pb["x"].get(r["key"], 0.0)) / sbm if sbm > 0 else 0.0)
    ci = lambda v: [round(float(np.percentile(v, 2.5)), 2), round(float(np.percentile(v, 97.5)), 2)] if v else None  # noqa: E731
    out["where"]["ci"] = {k: ci(draws[k]) for k in ("roll", "bar", "layer")}
    for row in out["modes"]:
        row["ci"] = ci(draws["modes"][row["mode"]])
    for r in fam_rows:
        if r.get("sized"):
            v = draws["q"][r["key"]]
            r["ci_q"] = [round(float(np.percentile(v, 2.5)), 4), round(float(np.percentile(v, 97.5)), 4)] if v else None
    w = lambda c: (c[1] - c[0]) if c else float("inf")  # noqa: E731
    rb_ci = ci(draws["rb"])
    fold_a = "none"
    if w(out["where"]["ci"]["roll"]) > out["where"]["roll"]:
        fold_a = "merge" if w(rb_ci) <= out["where"]["roll"] + out["where"]["bar"] else "all"
    fold_f = {r["key"]: bool(r.get("q") is None or w(r.get("ci_q")) > r["q"]) for r in fam_rows if r.get("sized")}
    return {**out, "enough": True, "why": None, "fold": {"A": fold_a, "families": fold_f}, "n_boot": N_BOOT, "ci_rb": rb_ci}
