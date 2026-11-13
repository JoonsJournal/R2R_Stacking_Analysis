"""PLAN G1 · G2 · G4 · G7 · D2 (5.8; D2 2.17): comparing equipments fairly on a bar outcome y (the final MARGIN, %).

Model:  y_bar = μ_model + u_equipment + v_roll(equipment) + e_bar   — two stages, numpy / scipy only:
  1. r = y − the mean of its model (the model mix differs by equipment).
  2. Per equipment the effect from its rolls' mean residuals: û = mean over rolls, SE = sd(roll means) / √n_rolls.
     τ² (between equipments) by moments: var(û) − mean(SE²) (≥ 0); shrinkage B = τ² / (τ² + SE²), effect = B · û,
     95 % CI = B · û ± 1.96 · √B · SE.
  3. p = 2 Φ(−|û / SE|), Benjamini–Hochberg at FDR 5 % over the equipments with enough data: significant and < 0 →
     문제 (problem), > 0 → 우수 (good), else 보통; fewer than MIN_BARS bars or MIN_ROLLS rolls → 자료 부족.
Funnel (G2): per equipment the C-or-worse count O against its expectation E = Σ over its bars of the model's overall
  C-or-worse rate; ratio O / E; limits around 1 for n bars at the overall rate p: 1 ± z √(p(1−p)/n) / p, z = 1.96, 3.09.
Grid (G4): model × equipment mean of the adjusted outcome (r + the overall mean) and its bar count.
Variance shares (D2): sums of squares of y — model (between model means), equipment (between equipment means of r),
  roll (between roll means of r within equipment), bar (the rest) — as fractions of the total.
Factor profile (G7): per factor the mean margin used (%p) of the equipment's bars minus the overall mean, both after
  the model means are taken off (the same model mix), ± 1.96 SE.
"""

from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats

MIN_BARS = 50
MIN_ROLLS = 5
FDR = 0.05


def adjust(df: pd.DataFrame, y: str = "y") -> pd.Series:
    """y − its model's mean."""
    return df[y] - df.groupby("model")[y].transform("mean")


def effects(df: pd.DataFrame, min_bars: int = MIN_BARS, min_rolls: int = MIN_ROLLS, fdr: float = FDR) -> pd.DataFrame:
    """df: equip, model, roll, y → per equipment n_bars, n_rolls, raw (û), se, tau2, shrink, effect, ci_lo, ci_hi, p, q, cls."""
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
    return out.sort_values("effect")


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
