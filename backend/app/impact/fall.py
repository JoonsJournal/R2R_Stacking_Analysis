"""영향 보기 ④ 차이 폭포 (걸음 0 영향보기 ② ④ §2-1 · rc9): through what the bars that went through much of a phenomenon lost
their margin — the same split as ① · ③ (compare.split: much / little bars in each roll), the bar table's margin_groups ·
margin_factors (%p used at the deciding point — the G14 waterfall's numbers).

  per roll   d_k = mean_k(much) − mean_k(little)          (k a group · a factor)
  effect_k   the mean of the rolls' d_k
  total      the margin's difference = −Σ_k effect_k      (adds up by its definition — a split, not an estimate)
  interval   the rolls drawn again N_BOOT times (the same seed as ①) — the total and each group (factors: the number only)
  check      per bar 100 − Σ groups against its final margin (① 's Y — an integer, the DB's MARGIN): the bars off by more than OFF %p
  capped     a bar that used more than its margin (Σ groups > 100 — the margin stops at 0): its groups and factors scaled by
             100 ÷ Σ (검토 S8-15a §3) — the split still adds up and the total meets the deciding point's margin (0 ~ 100) difference

Pure: rolls in, numbers out. Margins in %p; 'used more' (worse) is positive in d (the margin is lower).
"""
from __future__ import annotations

import numpy as np

from barshape import cause as _cause
from barshape import labels as _labels

from .compare import MIN_ROLLS, N_BOOT, split
from ..eqview.stats import seed_of

TRIM = 0.2  # (검토 S8-15a → S8-15b §2: per roll and side, the bars ranked by their whole use (Σ groups, scaled) — the top and the
#  bottom 20 % left out; the same bars for every group and factor, so the split still adds up · a side that would keep under 3: not cut)
OFF = 0.5  # (%p — 검토 S8-15a §2: the final margin is an integer (the DB's MARGIN) — its rounding)


def _capped(g: dict, f: dict) -> tuple[dict, dict, bool]:
    """A bar's groups · factors scaled to Σ groups = 100 when it used more (the margin stops at 0)."""
    tot = sum(float(v or 0.0) for v in g.values())
    if tot <= 100.0:
        return g, f, False
    k = 100.0 / tot
    return {a: float(v or 0.0) * k for a, v in g.items()}, {a: float(v or 0.0) * k for a, v in f.items()}, True


def _mean(rows: list[dict], idx: list[int], k: str) -> float:
    v = [float(rows[j].get(k, 0.0) or 0.0) for j in idx]
    return float(np.mean(v)) if v else 0.0


def _trim(gr: list[dict], idx: list[int]) -> list[int]:
    """The side's bars less the TRIM share at each end of their whole use (Σ groups) — as they are when fewer than 3 would stay."""
    k = int(np.floor(len(idx) * TRIM))
    if k == 0 or len(idx) - 2 * k < 3:
        return idx
    o = sorted(idx, key=lambda j: sum(float(v or 0.0) for v in (gr[j] or {}).values()))
    return o[k:len(o) - k]


def fall(rolls: list[dict], key: str) -> dict:
    """rolls: [{roll, e (exposure per bar), y (①'s result per bar — the split's Y), settled_at?, groups [{group: %p}], factors
    [{factor: %p}], margin [final margin %p]}] → {total, lo, hi, n_rolls, groups [{key, d, lo, hi, factors [{key, d}]}], check}."""
    G, F = list(_cause.GROUPS), list(_cause.SHAPE_FACTORS)
    dg, df, n_bars, off, capped, names, raw, trimmed = [], [], 0, 0, 0, [], [], 0
    for r in rolls:
        sp = split(r["e"], r["y"], r.get("settled_at"))
        if sp is None:
            continue
        little, much = sp
        gr, fr = r.get("groups") or [], r.get("factors") or []
        if len(gr) < len(r["e"]) or len(fr) < len(r["e"]):
            continue
        gr, fr = list(gr), list(fr)
        for j in little + much:
            gr[j], fr[j], c = _capped(gr[j] or {}, fr[j] or {})
            capped += c
        names.append(str(r.get("roll")))
        raw.append(sum(_mean(gr, much, k) - _mean(gr, little, k) for k in G))  # (the untrimmed mean — said in the tooltip)
        tl, tm = _trim(gr, little), _trim(gr, much)
        trimmed += (len(little) - len(tl)) + (len(much) - len(tm))
        dg.append([_mean(gr, tm, k) - _mean(gr, tl, k) for k in G])
        df.append([_mean(fr, tm, k) - _mean(fr, tl, k) for k in F])
        for j in little + much:
            m = (r.get("margin") or [None] * len(r["e"]))[j]
            if m is None or not np.isfinite(m) or not gr[j]:
                continue
            n_bars += 1
            off += abs((100.0 - sum(float(v or 0.0) for v in gr[j].values())) - float(m)) > OFF
    out: dict = {"n_rolls": len(dg), "total": None, "lo": None, "hi": None, "groups": [], "check": {"n_bars": n_bars, "off": off}, "capped": capped, "trimmed": trimmed, "total_raw": None}
    if not dg:
        return out
    DG, DF = np.asarray(dg, float), np.asarray(df, float)
    eg, ef = DG.mean(axis=0), DF.mean(axis=0)
    out["total"] = round(float(-eg.sum()), 4)
    out["total_raw"] = round(float(-np.mean(raw)), 4)
    lo = hi = None
    if len(DG) >= MIN_ROLLS:
        idx = np.random.default_rng(seed_of(key)).integers(0, len(DG), size=(N_BOOT, len(DG)))
        bs = DG[idx].mean(axis=1)  # [boot × group]
        tot = -bs.sum(axis=1)
        out["lo"], out["hi"] = round(float(np.quantile(tot, 0.025)), 4), round(float(np.quantile(tot, 0.975)), 4)
        lo, hi = np.quantile(bs, 0.025, axis=0), np.quantile(bs, 0.975, axis=0)
    for i, g in enumerate(G):
        # (§2-2: a row pressed → the roll where it differs most · its rolls' d middle · range for the tooltip)
        top = lambda col: {"roll": names[int(np.argmax(np.abs(col)))], "mid": round(float(np.median(col)), 4), "min": round(float(col.min()), 4), "max": round(float(col.max()), 4)}  # noqa: E731
        out["groups"].append({"key": g, "name": _labels.name(g), "d": round(float(eg[i]), 4), "lo": None if lo is None else round(float(lo[i]), 4),
                              "hi": None if hi is None else round(float(hi[i]), 4), "by_roll": top(DG[:, i]),
                              "factors": [{"key": f, "name": _labels.name(f), "d": round(float(ef[j]), 4), "by_roll": top(DF[:, j])} for j, f in enumerate(F) if _cause.FACTOR_GROUP[f] == g]})
    return out
