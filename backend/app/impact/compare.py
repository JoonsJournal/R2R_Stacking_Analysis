"""§3 견줌 — inside each roll its bars that went through much against little (the exposure's top third against its bottom
third · settling: before its settled bar against after); a roll with fewer than 3 bars on a side is left out. The roll's
difference d = middle Y(much) − middle Y(little); the effect = the rolls' middle d, its interval = the rolls drawn again
400 times (a roll is the unit — the seed from the material's key, as relation.py). '클수록 큰가': the rank relation of
exposure and Y with each roll's middle taken off (rolls pooled · the same draws) and Y per 1 µm (Theil–Sen).
State: 판단 불가 (rolls < 5 · no interval) · 영향 있음 큼 / 작음 (q < 5 % · the interval off 0 · |effect| at or over the
Y's mark) · 영향 없음 (the interval inside ± the mark) · else 판단 불가. The shape indices (no mark): the relation view's rule on ρ."""
from __future__ import annotations

import numpy as np
from scipy.stats import spearmanr, theilslopes

from ..eqview.stats import bh, seed_of

N_BOOT = 400
MIN_SIDE = 3
MIN_ROLLS = 5
ALPHA = 0.05
STRONG = 0.3  # (|ρ| of a strong relation — relation.py)
WIDE = 0.6    # (a ρ interval wider than this cannot say 'none' — relation.py)


def split(e: list, y: list, settled_at: int | None = None) -> tuple[list[int], list[int]] | None:
    """(little, much) bar places with both values finite — settling: after / before its settled bar; else the bottom / top third."""
    ok = [j for j in range(min(len(e), len(y))) if e[j] is not None and y[j] is not None and np.isfinite(e[j]) and np.isfinite(y[j])]
    if settled_at:
        much, little = [j for j in ok if j < settled_at - 1], [j for j in ok if j >= settled_at - 1]
    else:
        o = sorted(ok, key=lambda j: e[j])
        k = len(o) // 3
        little, much = o[:k], o[len(o) - k:] if k else []
    return (little, much) if len(little) >= MIN_SIDE and len(much) >= MIN_SIDE else None


def effect(rolls: list[dict], key: str, share: bool = False) -> dict:
    """rolls: [{roll, e, y, settled_at?}] · key: the material's key (the seed) · share: Y is 0 / 100 per bar (B 이하) — each side
    its share (the mean), not its middle → {effect, lo, hi, p, n_rolls, pairs, dose, bins}."""
    mid = np.mean if share else np.median
    pairs, ds, pooled = [], [], []
    for r in rolls:
        sp = split(r["e"], r["y"], r.get("settled_at"))
        if sp is None:
            continue
        little, much = sp
        yl, ym = np.array([r["y"][j] for j in little], float), np.array([r["y"][j] for j in much], float)
        d = float(mid(ym) - mid(yl))
        ds.append(d)
        pairs.append({"roll": r["roll"], "few": round(float(mid(yl)), 4), "many": round(float(mid(ym)), 4), "n_few": len(little), "n_many": len(much)})
        ok = [j for j in range(min(len(r["e"]), len(r["y"]))) if r["e"][j] is not None and r["y"][j] is not None and np.isfinite(r["e"][j]) and np.isfinite(r["y"][j])]
        ev, yv = np.array([r["e"][j] for j in ok], float), np.array([r["y"][j] for j in ok], float)
        pooled.append((ev - np.median(ev), yv - np.median(yv), ev))
    out: dict = {"n_rolls": len(ds), "pairs": pairs, "effect": None, "lo": None, "hi": None, "p": None, "dose": None, "bins": None}
    if not ds:
        return out
    D = np.array(ds)
    out["effect"] = round(float(np.median(D)), 4)
    if len(D) < MIN_ROLLS:
        return out
    rng = np.random.default_rng(seed_of(key))
    idx = rng.integers(0, len(D), size=(N_BOOT, len(D)))
    bs = np.median(D[idx], axis=1)
    out["lo"], out["hi"] = round(float(np.quantile(bs, 0.025)), 4), round(float(np.quantile(bs, 0.975)), 4)
    out["p"] = float(max(1.0 / N_BOOT, 2 * min((bs <= 0).mean(), (bs >= 0).mean())))
    ex, yy = np.concatenate([p[0] for p in pooled]), np.concatenate([p[1] for p in pooled])
    if len(ex) >= 8 and np.ptp(ex) > 0 and np.ptp(yy) > 0:
        rho = float(spearmanr(ex, yy).statistic)
        rb = []
        for row in idx[:N_BOOT]:
            e2, y2 = np.concatenate([pooled[i][0] for i in row]), np.concatenate([pooled[i][1] for i in row])
            if np.ptp(e2) > 0 and np.ptp(y2) > 0:
                rb.append(spearmanr(e2, y2).statistic)
        rb = np.asarray(rb, float)
        rb = rb[np.isfinite(rb)]
        out["bins"] = bins(np.concatenate([p[2] for p in pooled]), yy)
        out["axis"] = [round(float(np.quantile(yy, 0.05)), 4), round(float(np.quantile(yy, 0.95)), 4)]  # (검토 S7-152 §3-1: the boxes' axis = 5 ~ 95 % of all bars — beyond: ◀ ▶)
        out["dose"] = {"rho": round(rho, 3), "lo": round(float(np.quantile(rb, 0.025)), 3) if len(rb) else None, "hi": round(float(np.quantile(rb, 0.975)), 3) if len(rb) else None,
                       "per_um": round(float(theilslopes(yy, ex).slope), 4)}
    return out


def state(r: dict, q: float | None, mark: float | None) -> str:
    """big · small · none · cannot. With a mark (마진 · B 이하 · bar 크기): the effect against it. Without (the shape indices —
    검토 S7-152 §1-2): the relation view's rule on ρ ('클수록 큰가' · the rolls drawn again) — its interval off 0 → seen (● when
    |ρ| ≥ 0.3 · else ◐) · across 0 and no wider than 0.6 → none · else cannot. No new threshold."""
    if r["n_rolls"] < MIN_ROLLS or r["lo"] is None:
        return "cannot"
    if mark is None:
        d = r.get("dose") or {}
        lo, hi, rho = d.get("lo"), d.get("hi"), d.get("rho")
        if lo is None or hi is None or rho is None:
            return "cannot"
        if not lo <= 0 <= hi:
            return "big" if abs(rho) >= STRONG else "small"
        return "none" if hi - lo <= WIDE else "cannot"
    across = r["lo"] <= 0 <= r["hi"]
    if q is not None and q < ALPHA and not across:
        return "big" if abs(r["effect"]) >= mark else "small"
    if -mark <= r["lo"] and r["hi"] <= mark:
        return "none"
    return "cannot"


def cells(results: list[dict], marks: dict[str, float | None]) -> list[dict]:
    """results: [{ph, y, …effect}] → with q (BH 5 % over the table) and state."""
    q = bh([r["p"] if r.get("p") is not None else np.nan for r in results])
    return [{**r, "q": None if not np.isfinite(qq) else round(float(qq), 4), "state": state(r, None if not np.isfinite(qq) else float(qq), marks.get(r["y"]))} for r, qq in zip(results, q)]


QS = (("q05", 0.05), ("q25", 0.25), ("q50", 0.5), ("q75", 0.75), ("q95", 0.95))


def bins(e: np.ndarray, y: np.ndarray, k: int = 5) -> list[dict] | None:
    """'클수록 큰가' — the bars pooled, their exposure (µm) in k equal-count bins, each bin's Y (each roll's middle taken off) as
    the five numbers (numpy linear — lib/box's BoxSum, no points outside listed)."""
    ok = np.isfinite(e) & np.isfinite(y)
    e, y = e[ok], y[ok]
    if len(e) < 2 * k:
        return None
    o = np.argsort(e, kind="stable")
    out = []
    for part in np.array_split(o, k):
        v = y[part]
        out.append({"lo": round(float(e[part].min()), 4), "hi": round(float(e[part].max()), 4),
                    "sum": {**{n: round(float(np.quantile(v, q)), 4) for n, q in QS}, "n": int(len(v)), "out": [], "outMore": 0}})
    return out
