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
BIG = 1.0  # (%p — REVIEW S8-24 §3 아 · S8-24b §1-1: fall_groups' closure split — an uncapped bar off by more than this is 'after' / 'other', else 'round')
PARTS = ("capped", "after", "other", "round")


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


def fall_groups(good: list[dict], low: list[dict], key: str) -> dict:
    """모델 맞춤 보기 ③ (걸음 0 U-215 §2-3): the same split between two groups of bars that are NOT paired (two groups of
    equipment of one model) — rolls of each side: [{roll, groups [{group: %p}], factors [{factor: %p}], margin [final margin %p]}].

      d_k      mean_k(low) − mean_k(good) over each side's bars (k a group · a factor; 'used more' by low is positive)
      total    mean margin(good) − mean margin(low) — the margin the low side lost (positive = low is worse)
      closure  total − Σ_k d_k (factors) — 0 when each bar's 100 − Σ groups meets its final margin
      capped · check   as fall(): a bar that used more than 100 scaled (_capped) · the bars off by more than OFF %p
      off_big · off_big_pct   per side: the bars off by more than BIG %p (capped ones too, after scaling) · their share of
               the side's bars in % (None with no bar) — REVIEW S8-24a §1
      interval each side's rolls drawn again N_BOOT times (seed_of(key)) — the total and every group · factor
    A bar without groups · factors or a finite margin is left out (counted in `left_out`). No trimming (no pairs to trim)."""
    G, F = list(_cause.GROUPS), list(_cause.SHAPE_FACTORS)
    keys = G + F

    def side(rolls: list[dict]) -> tuple[np.ndarray, np.ndarray, dict]:
        S, N = [], []  # (per roll: the sums of [margin, groups…, factors…] and its bar count)
        info = {"n_bars": 0, "off": 0, "capped": 0, "left_out": 0, "n_rolls": 0, "off_sum": 0.0, "off_big": 0}
        part = {k: [0, 0.0] for k in PARTS}  # (REVIEW S8-24 §3 아: per kind of bar — its count and Σ miss; popped below)
        for r in rolls:
            gr, fr, mg = r.get("groups") or [], r.get("factors") or [], r.get("margin") or []
            s, n = np.zeros(1 + len(keys)), 0
            for j in range(len(mg)):
                m = mg[j]
                g0 = gr[j] if j < len(gr) else None
                f0 = fr[j] if j < len(fr) else None
                if m is None or not np.isfinite(m) or not g0 or not f0:
                    info["left_out"] += 1
                    continue
                g, f, c = _capped(g0, f0)
                info["capped"] += c
                miss = (100.0 - sum(float(v or 0.0) for v in g.values())) - float(m)
                info["off"] += abs(miss) > OFF
                info["off_big"] += abs(miss) > BIG  # (REVIEW S8-24a §1: capped bars too — after the scaling)
                info["off_sum"] += miss
                # (S8-24b §1-1: miss > BIG — the bar lost more margin after its grade was decided (cause.analyze splits at the last
                #  grade-drop layer, the final margin is the last layer's) · miss < −BIG — other · |miss| ≤ BIG — the integer's rounding)
                pk = "capped" if c else "after" if miss > BIG else "other" if miss < -BIG else "round"
                part[pk][0] += 1
                part[pk][1] += miss
                s += np.array([float(m)] + [float(g.get(k, 0.0) or 0.0) for k in G] + [float(f.get(k, 0.0) or 0.0) for k in F])
                n += 1
            if n:
                S.append(s)
                N.append(n)
        info["n_bars"], info["n_rolls"] = int(sum(N)), len(N)
        info["off_big"] = int(info["off_big"])
        # (REVIEW S8-24a §1: the side's share of bars whose |(100 − Σ groups) − margin| > BIG %p — count ÷ bars, %)
        info["off_big_pct"] = round(100.0 * info["off_big"] / info["n_bars"], 2) if info["n_bars"] else None
        info["parts"] = part
        return np.asarray(S, float).reshape(-1, 1 + len(keys)), np.asarray(N, float), info

    Sg, Ng, ig = side(good)
    Sl, Nl, il = side(low)
    pg, pl = ig.pop("parts"), il.pop("parts")
    out: dict = {"total": None, "lo": None, "hi": None, "closure": None, "groups": [], "factors": [],
                 "good": ig, "low": il, "check": {"n_bars": ig["n_bars"] + il["n_bars"], "off": ig["off"] + il["off"]},
                 "capped": ig["capped"] + il["capped"], "paired": False, "parts": None}
    if not len(Ng) or not len(Nl):
        return out
    mg, ml = Sg.sum(0) / Ng.sum(), Sl.sum(0) / Nl.sum()
    d = ml - mg  # [margin, groups…, factors…]
    total = -float(d[0])
    dF = d[1 + len(G):]
    out["total"] = round(total, 4)
    out["closure"] = round(total - float(dF.sum()), 4)
    lo = hi = None
    if len(Ng) >= MIN_ROLLS and len(Nl) >= MIN_ROLLS:
        rng = np.random.default_rng(seed_of(key))
        ia = rng.integers(0, len(Ng), size=(N_BOOT, len(Ng)))
        ib = rng.integers(0, len(Nl), size=(N_BOOT, len(Nl)))
        bd = Sl[ib].sum(1) / Nl[ib].sum(1)[:, None] - Sg[ia].sum(1) / Ng[ia].sum(1)[:, None]  # [boot × (1 + keys)]
        bd[:, 0] = -bd[:, 0]
        lo, hi = np.quantile(bd, 0.025, axis=0), np.quantile(bd, 0.975, axis=0)
        out["lo"], out["hi"] = round(float(lo[0]), 4), round(float(hi[0]), 4)
    for i, k in enumerate(keys, start=1):
        row = {"key": k, "name": _labels.name(k), "d": round(float(d[i]), 4), "good": round(float(mg[i]), 4), "low": round(float(ml[i]), 4),
               "lo": None if lo is None else round(float(lo[i]), 4), "hi": None if hi is None else round(float(hi[i]), 4)}
        if k in _cause.FACTOR_GROUP:
            row["group"] = _cause.FACTOR_GROUP[k]
            out["factors"].append(row)
        else:
            out["groups"].append(row)
    for s in (ig, il):
        s["off_mean"] = round(s.pop("off_sum") / s["n_bars"], 4) if s["n_bars"] else None  # (the side's mean of (100 − Σ) − margin)
    out["parts"] = closure_parts(pg, pl, ig["n_bars"], il["n_bars"], out["closure"])
    return out


def closure_parts(pg: dict, pl: dict, ng: int, nl: int, closure: float | None) -> dict | None:
    """REVIEW S8-24 §3 아 · S8-24b §1-1 — the closure told apart. With each bar's factors summing to its groups, closure =
    mean miss(low) − mean miss(good) (miss = (100 − Σ groups) − final margin); that mean split by the kind of bar:
      `capped`  used more than 100 (scaled — its miss is 0 − final margin)
      `after`   uncapped, miss > BIG %p — the margin lost after the grade was decided (cause.analyze splits the factors at the
                last grade-drop layer; the table's final margin is the last layer's, further down — so 100 − Σ ≥ final margin)
      `other`   uncapped, miss < −BIG %p (the sum of the factors more than the margin lost — not explained here)
      `round`   uncapped, |miss| ≤ BIG %p (the integer margin's rounding)
    Each part = Σ miss of its bars on the low side ÷ the low side's bars − the same on the good side (positive: the low side
    lost more that way); `rest` = closure − Σ parts (factors that do not sum to their groups — 0 when they do)."""
    if not ng or not nl or closure is None:
        return None
    out: dict = {}
    for k in PARTS:
        out[k] = {"d": round(pl[k][1] / nl - pg[k][1] / ng, 4), "n": int(pl[k][0] + pg[k][0]), "n_good": int(pg[k][0]), "n_low": int(pl[k][0])}
    out["rest"] = round(closure - sum(out[k]["d"] for k in PARTS), 4)
    return out
