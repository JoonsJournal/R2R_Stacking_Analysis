"""PLAN G1 · G2 · G4 · G7 · D2 (5.8; D2 2.17): comparing equipments fairly on a bar outcome y (the final MARGIN, %).

Model:  y_bar = μ_model + u_equipment + v_roll(equipment) + e_bar   — two stages, numpy / scipy only:
  1. r = y − the mean of its model (the model mix differs by equipment).
  2. Per equipment the effect from its rolls' mean residuals: û = mean over rolls, SE = sd(roll means) / √n_rolls.
     τ² (between equipments) by moments: var(û) − mean(SE²) (≥ 0); shrinkage B = τ² / (τ² + SE²), effect = B · û,
     95 % CI = B · û ± 1.96 · √B · SE.
  3. p = 2 Φ(−|û / SE|), Benjamini–Hochberg at FDR 5 % over the equipments with enough data: significant and < 0 →
     문제 (problem), > 0 → 우수 (good), else 보통 — only with MIN_BARS bars and MIN_ROLLS rolls. Between SHOW_BARS /
     SHOW_ROLLS and that → 표본 적음: the unshrunk û ± 1.96 SE shown faintly, not judged, outside τ² and the FDR set;
     below → 자료 부족 (no value).
Funnel (G2): per equipment the C-or-worse count O against its expectation E = Σ over its bars of the model's overall
  C-or-worse rate; ratio O / E; limits around 1 for n bars at the overall rate p: 1 ± z √(p(1−p)/n) / p, z = 1.96, 3.09.
Grid (G4): model × equipment mean of the adjusted outcome (r + the overall mean) and its bar count.
Variance shares (D2): sums of squares of y — model (between model means), equipment (between equipment means of r),
  roll (between roll means of r within equipment), bar (the rest) — as fractions of the total.
Factor profile (G7): per factor the mean margin used (%p) of the equipment's bars minus the overall mean, both after
  the model means are taken off (the same model mix), ± 1.96 SE.
Trend (G3): daily means, their EWMA (λ 0.2) and the Mann–Kendall test → 악화 · 개선 · 안정 (p < 0.05).
Within an equipment (G5 · G6 · G8): one-way F tests of model · roll · roll position; the adjusted outcome by relative
  roll position ± CI and the first bars after a pause against the rest (Welch); the tilt directions' rose, mean
  direction, R and Rayleigh's p.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats

MIN_BARS = 50
MIN_ROLLS = 5
SHOW_BARS = 15
SHOW_ROLLS = 2
FDR = 0.05


def adjust(df: pd.DataFrame, y: str = "y") -> pd.Series:
    """y − its model's mean."""
    return df[y] - df.groupby("model")[y].transform("mean")


def effects(df: pd.DataFrame, min_bars: int = MIN_BARS, min_rolls: int = MIN_ROLLS, fdr: float = FDR,
            show_bars: int = SHOW_BARS, show_rolls: int = SHOW_ROLLS) -> pd.DataFrame:
    """df: equip, model, roll, y → per equipment n_bars, n_rolls, raw (û), se, tau2, shrink, effect, ci_lo, ci_hi, p, q, cls
    (문제 · 보통 · 우수 judged; 표본 적음 shown, not judged; 자료 부족 no value)."""
    d = df.dropna(subset=["y"]).copy()
    d["r"] = adjust(d)
    rm = d.groupby(["equip", "roll"])["r"].mean().rename("rm").reset_index()
    g = rm.groupby("equip")["rm"]
    out = pd.DataFrame({"n_rolls": g.size(), "raw": g.mean(), "sd": g.std(ddof=1)})
    out["n_bars"] = d.groupby("equip").size()
    out["se"] = out["sd"] / np.sqrt(out["n_rolls"])
    enough = (out["n_bars"] >= min_bars) & (out["n_rolls"] >= min_rolls) & np.isfinite(out["se"]) & (out["se"] > 0)
    e = out[enough]
    tau2 = max(float(e["raw"].var(ddof=1) - (e["se"] ** 2).mean()), 0.0) if len(e) >= 3 else 0.0
    out["tau2"] = tau2
    out["shrink"] = tau2 / (tau2 + out["se"] ** 2) if tau2 > 0 else 0.0
    out["effect"] = out["shrink"] * out["raw"]
    half = 1.96 * np.sqrt(out["shrink"]) * out["se"]
    out["ci_lo"], out["ci_hi"] = out["effect"] - half, out["effect"] + half
    out["p"] = 2 * stats.norm.sf(np.abs(out["raw"] / out["se"]))
    out["q"] = np.nan
    if enough.any():
        out.loc[enough, "q"] = _bh(out.loc[enough, "p"].to_numpy())
    out["cls"] = "자료 부족"
    sig = enough & (out["q"] <= fdr)
    out.loc[enough, "cls"] = "보통"
    out.loc[sig & (out["raw"] < 0), "cls"] = "문제"
    out.loc[sig & (out["raw"] > 0), "cls"] = "우수"
    few = ~enough & (out["n_bars"] >= show_bars) & (out["n_rolls"] >= show_rolls) & np.isfinite(out["se"]) & (out["se"] > 0)
    out.loc[few, "cls"] = "표본 적음"
    out.loc[few, "effect"] = out.loc[few, "raw"]
    out.loc[few, "ci_lo"] = out.loc[few, "raw"] - 1.96 * out.loc[few, "se"]
    out.loc[few, "ci_hi"] = out.loc[few, "raw"] + 1.96 * out.loc[few, "se"]
    out.loc[few, ["shrink", "p"]] = np.nan
    none = ~enough & ~few
    out.loc[none, ["effect", "ci_lo", "ci_hi", "shrink", "p"]] = np.nan
    out["_lvl"] = np.where(enough, 0, np.where(few, 1, 2))
    return out.sort_values(["_lvl", "effect", "n_bars"], ascending=[True, True, False]).drop(columns="_lvl")


def _bh(p: np.ndarray) -> np.ndarray:
    n = len(p)
    o = np.argsort(p)
    q = p[o] * n / np.arange(1, n + 1)
    q = np.minimum.accumulate(q[::-1])[::-1]
    out = np.empty(n)
    out[o] = np.minimum(q, 1.0)
    return out


def funnel(df: pd.DataFrame, bad: str = "bad") -> dict:
    """df: equip, model, bad (bool) → per equipment n, observed, expected, ratio; the overall rate and the limits."""
    d = df.dropna(subset=[bad]).copy()
    d[bad] = d[bad].astype(float)
    p = float(d[bad].mean()) if len(d) else 0.0
    d["exp"] = d.groupby("model")[bad].transform("mean")
    g = d.groupby("equip")
    t = pd.DataFrame({"n": g.size(), "observed": g[bad].sum(), "expected": g["exp"].sum()})
    t["ratio"] = t["observed"] / t["expected"].where(t["expected"] > 0)
    ns = np.unique(np.linspace(1, max(int(t["n"].max()) if len(t) else 1, 2), 60).astype(int))
    lim = {}
    for name, z in (("95", 1.96), ("99.8", 3.09)):
        w = z * np.sqrt(p * (1 - p) / ns) / p if 0 < p < 1 else np.zeros(len(ns))
        lim[name] = {"lo": (1 - w).clip(min=0).tolist(), "hi": (1 + w).tolist()}
    return {"rate": p, "n": ns.tolist(), "limits": lim, "equipments": t.reset_index()}


def grid(df: pd.DataFrame) -> pd.DataFrame:
    d = df.dropna(subset=["y"]).copy()
    d["adj"] = adjust(d) + d["y"].mean()
    return d.groupby(["model", "equip"]).agg(mean=("adj", "mean"), n=("adj", "size")).reset_index()


def variance_shares(df: pd.DataFrame) -> dict:
    d = df.dropna(subset=["y"]).copy()
    if len(d) < 3:
        return {}
    tot = float(((d["y"] - d["y"].mean()) ** 2).sum()) or 1e-12
    mm = d.groupby("model")["y"].transform("mean")
    ss_model = float(((mm - d["y"].mean()) ** 2).sum())
    r = d["y"] - mm
    em = r.groupby(d["equip"]).transform("mean")
    ss_equip = float(((em - r.mean()) ** 2).sum())
    rm = r.groupby([d["equip"], d["roll"]]).transform("mean")
    ss_roll = float(((rm - em) ** 2).sum())
    ss_bar = float(((r - rm) ** 2).sum())
    return {"model": ss_model / tot, "equipment": ss_equip / tot, "roll": ss_roll / tot, "bar": ss_bar / tot}


def factor_profile(df: pd.DataFrame, factors: list[str], equip: str) -> list[dict]:
    """df: equip, model and one column per factor (%p) → the equipment's mean − the overall mean (model-adjusted) ± CI."""
    out = []
    for f in factors:
        d = df.dropna(subset=[f])
        if d.empty:
            continue
        r = d[f] - d.groupby("model")[f].transform("mean")
        mine = r[d["equip"] == equip]
        if len(mine) < 2:
            continue
        diff = float(mine.mean() - r.mean())
        se = float(mine.std(ddof=1) / np.sqrt(len(mine)))
        out.append({"factor": f, "diff_pp": diff, "ci_lo": diff - 1.96 * se, "ci_hi": diff + 1.96 * se,
                    "mean_pp": float(d.loc[d["equip"] == equip, f].mean()), "all_pp": float(d[f].mean()), "n": int(len(mine))})
    return sorted(out, key=lambda x: -x["diff_pp"])


# ---- PLAN G3 · G5 · G6 · G8 (5.8; D2 2.17, rc4 묶음 12) --------------------------------------------------------

EWMA_LAMBDA = 0.2
MK_ALPHA = 0.05
POS_BINS = 5


def mann_kendall(y: np.ndarray) -> tuple[float, float]:
    """Mann–Kendall trend test (no tie correction beyond the variance's) → (S / pairs = Kendall's τ, two-sided p)."""
    y = np.asarray(y, float)
    y = y[np.isfinite(y)]
    n = len(y)
    if n < 4:
        return 0.0, 1.0
    s = float(np.sum(np.sign(y[None, :] - y[:, None])[np.triu_indices(n, 1)]))
    _, counts = np.unique(y, return_counts=True)
    var = (n * (n - 1) * (2 * n + 5) - np.sum(counts * (counts - 1) * (2 * counts + 5))) / 18.0
    z = 0.0 if var <= 0 else (s - np.sign(s)) / np.sqrt(var)
    return s / (n * (n - 1) / 2), float(2 * stats.norm.sf(abs(z)))


def ewma(y: np.ndarray, lam: float = EWMA_LAMBDA) -> np.ndarray:
    out = np.empty(len(y))
    acc = np.nan
    for i, v in enumerate(np.asarray(y, float)):
        acc = v if not np.isfinite(acc) else (lam * v + (1 - lam) * acc if np.isfinite(v) else acc)
        out[i] = acc
    return out


def trend(df: pd.DataFrame, higher_is_better: bool = True, alpha: float = MK_ALPHA) -> dict:
    """G3: df with day, y (and bad) of one equipment → daily means, their EWMA, Mann–Kendall τ and p and the call:
    악화 (worse) · 개선 (better) · 안정 (stable), 자료 부족 under 4 days."""
    d = df.dropna(subset=["y"]).groupby("day").agg(y=("y", "mean"), n=("y", "size"),
                                                   bad=("bad", "mean") if "bad" in df else ("y", "size")).reset_index()
    if len(d) < 4:
        return {"days": d["day"].astype(str).tolist(), "mean": d["y"].tolist(), "ewma": d["y"].tolist(), "tau": None, "p": None, "call": "자료 부족"}
    tau, p = mann_kendall(d["y"].to_numpy())
    call = "안정"
    if p < alpha:
        call = "개선" if (tau > 0) == higher_is_better else "악화"
    return {"days": d["day"].astype(str).tolist(), "mean": d["y"].round(4).tolist(), "ewma": np.round(ewma(d["y"].to_numpy()), 4).tolist(),
            "n": d["n"].astype(int).tolist(), "tau": float(tau), "p": float(p), "call": call}


def variance_tests(df: pd.DataFrame) -> list[dict]:
    """G5 within one equipment: the share of each part (model · roll · roll position · bar) of y's sum of squares and
    a one-way F test of model (on y), roll (on r = y − the model's mean) and roll position (bins of pos, on r)."""
    d = df.dropna(subset=["y"]).copy()
    if len(d) < 6:
        return []
    tot = float(((d["y"] - d["y"].mean()) ** 2).sum()) or 1e-12
    d["r"] = d["y"] - d.groupby("model")["y"].transform("mean")
    out = []

    def one(name: str, key: str, col: str) -> None:
        groups = [g[col].to_numpy() for _, g in d.groupby(key) if len(g) >= 2]
        if len(groups) < 2:
            out.append({"part": name, "share": 0.0, "p": None, "k": len(groups)})
            return
        m = d.groupby(key)[col].transform("mean")
        ss = float(((m - d[col].mean()) ** 2).sum())
        p = float(stats.f_oneway(*groups).pvalue)
        out.append({"part": name, "share": ss / tot, "p": p if np.isfinite(p) else None, "k": len(groups)})
    one("모델", "model", "y")
    one("롤", "roll", "r")
    if "pos" in d:
        d["pos_bin"] = np.minimum((d["pos"].clip(0, 1) * POS_BINS).astype(int), POS_BINS - 1)
        one("롤 위치", "pos_bin", "r")
    out.append({"part": "bar", "share": max(0.0, 1 - sum(x["share"] for x in out)), "p": None, "k": int(len(d))})
    return out


def roll_position(df: pd.DataFrame, bins: int = POS_BINS) -> dict:
    """G6: the model-adjusted outcome by relative position in the roll (0 = first bar, 1 = last; bins) ± 95 % CI, and
    the first bars after a pause against the rest (difference, Welch t test)."""
    d = df.dropna(subset=["y", "pos"]).copy()
    d["r"] = d["y"] - d.groupby("model")["y"].transform("mean")
    d["b"] = np.minimum((d["pos"].clip(0, 1) * bins).astype(int), bins - 1)
    curve = []
    for k in range(bins):
        g = d.loc[d["b"] == k, "r"]
        se = float(g.std(ddof=1) / np.sqrt(len(g))) if len(g) >= 2 else np.nan
        curve.append({"from": k / bins, "to": (k + 1) / bins, "mean": float(g.mean()) if len(g) else None,
                      "ci": 1.96 * se if np.isfinite(se) else None, "n": int(len(g))})
    pause = None
    if "after_pause" in d and d["after_pause"].any() and (~d["after_pause"]).sum() >= 2 and d["after_pause"].sum() >= 2:
        a, b = d.loc[d["after_pause"], "r"], d.loc[~d["after_pause"], "r"]
        t = stats.ttest_ind(a, b, equal_var=False)
        pause = {"diff": float(a.mean() - b.mean()), "p": float(t.pvalue), "n_after": int(len(a))}
    return {"curve": curve, "pause": pause}


def direction(deg: np.ndarray, bins: int = 12) -> dict | None:
    """G8: tilt directions (°, 0 = +MD) → a rose (counts per 30°), the mean direction, R (0 … 1) and Rayleigh's p."""
    a = np.deg2rad(np.asarray(deg, float))
    a = a[np.isfinite(a)]
    n = len(a)
    if n < 5:
        return None
    C, S = np.cos(a).sum(), np.sin(a).sum()
    R = float(np.hypot(C, S) / n)
    z = n * R ** 2
    p = float(np.exp(np.sqrt(1 + 4 * n + 4 * (n ** 2 - (n * R) ** 2)) - (1 + 2 * n)))  # Zar (1999) Rayleigh approximation
    counts = np.histogram(np.mod(np.rad2deg(a), 360), bins=bins, range=(0, 360))[0]
    return {"counts": counts.astype(int).tolist(), "bin_deg": 360 / bins, "mean_deg": float(np.mod(np.rad2deg(np.arctan2(S, C)), 360)),
            "R": R, "z": float(z), "p": min(1.0, max(0.0, p)), "n": n}
