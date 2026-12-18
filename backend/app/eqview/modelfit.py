"""모델 맞춤 보기 (시험 · U-215 · 걸음 0 `S8_rc9_step0_modelfit` §2): one product model — who stacks it well (① ranking),
how the two groups' margins and grades differ (② ), through which shape factors (③ the between-groups waterfall) and next
to which phenomena (④ read only). Nothing new is reckoned: the bars' final margin · grade · the twelve factors' margin use
(the bar table), the sample levels (`quality.state` with rc8's two levels), the median polish over the data set
(`split.split` — the polish with its roll draws, called), the waterfall's rules (`impact.fall.fall_groups` → `_capped` · the
check), the phenomenon map's rows. Pure: tables in, numbers out (main.py reads the tables and keeps them).

The bars table (`bars`): one row per usable bar (in_stats · a final margin · a grade) — uid · equip · model · roll · t (start)
· margin (%p) · grade (1 … 5) · G {group: %p} · F {factor: %p} (dicts, may be empty) · the index columns of IDX.
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

from ..impact.fall import fall_groups
from .measure import FAMILIES
from .quality import CUTS, state
from .stats import boot

METRICS = ("mid", "b", "c")
N_BOOT = 400
K = 2                   # (the default groups: the top two · the bottom two — four or more comparable; one each for two ~ three)
MAX_GROUP = 4           # (a group holds 1 ~ 4 equipments — §4)
BIN = 0.5               # (② the histogram's bin, %p)
TOP = 5                 # (③ the five largest factors, the rest summed)
LOUD = 0.5              # (③ |closure| over this many %p is said under the waterfall — §2-3; fall's OFF)
CAM = ("cam_flip", "cam_noise", "cam_step")
# (§2-3: the factor's index — its middle good → low in µm; the jitters · local · measurement have none)
IDX = {"f_datum": "b_rel_norm_um", "f_tilt": "tilt_um_per_layer", "f_bow": "bow_um", "f_zigzag": "zigzag_um_per_100",
       "f_scale_drift": "scale_drift_um_per_100", "f_scale_profile": "scale_profile_um", "f_twist": "twist_um_per_100",
       "f_envelope": "envelope_rms_um"}
IMPACT_PH = ("settle", "radius", "sway")  # (the phenomena 영향 보기 has of the map's seven — restart is not a map family)


def _r(x, k: int = 4):
    return None if x is None or not np.isfinite(x) else round(float(x), k)


def select(bars: pd.DataFrame, model: str, eqs: list[str] | None = None, frm: pd.Timestamp | None = None,
           to: pd.Timestamp | None = None) -> pd.DataFrame:
    """The model's usable bars (of `eqs` if given) inside the period — by the bar's start (quality.select's way)."""
    m = bars[bars["model"] == str(model)]
    if eqs:
        m = m[m["equip"].isin(eqs)]
    if frm is not None:
        m = m[m["t"] >= frm]
    if to is not None:
        m = m[m["t"] <= to]
    return m


# ── the median polish over the data set (tag ◆ base · ◇ fit) ───────────────────────────────────────────────────────────

def polish_cells(bars: pd.DataFrame) -> dict[tuple[str, str], list[float]]:
    """Every equipment × model cell → its rolls' margin middles (the polish's values: a cell = the mean of its rolls'
    middles · the draws take its rolls again — split.split's way)."""
    rm = bars.groupby(["equip", "model", "roll"], sort=True)["margin"].median()
    out: dict = {}
    for (e, m, _), v in rm.items():
        out.setdefault((str(e), str(m)), []).append(float(v))
    return out


def polish(bars: pd.DataFrame, stamp: str) -> dict:
    """The data set's margin polish — `split.split` called on the margin cells (rows = equipment effects · cells = what is
    left, each with its 2.5 ~ 97.5 % interval by the cells' rolls drawn again, seed = the stamp)."""
    from .split import split
    return split(polish_cells(bars), stamp)


def tag(eq: str, model: str, mid: float | None, model_mid: float | None, pol: dict | None) -> str | None:
    """'base' — the equipment effect's interval off 0 and on the same side as its place in this model · 'fit' — the effect's
    interval holds 0 but this cell's left part is off 0 · None — no other model polished with it, or neither."""
    if not pol or mid is None or model_mid is None:
        return None
    r = (pol.get("rows") or {}).get(eq) or {}
    if r.get("effect") is None or r.get("lo") is None:
        return None
    if (r["lo"] > 0 and mid >= model_mid) or (r["hi"] < 0 and mid <= model_mid):
        return "base"
    if r["lo"] <= 0 <= r["hi"]:
        c = (pol.get("cells") or {}).get(f"{eq}|{model}") or {}
        if c.get("lo") is not None and (c["lo"] > 0 or c["hi"] < 0):
            return "fit"
    return None


# ── ① ranking ───────────────────────────────────────────────────────────────────────────────────────────────────────────

def cam_eqs(ph: pd.DataFrame | None, model: str) -> set[str]:
    """The equipments with a camera phenomenon (cam_flip · cam_noise · cam_step) hit on a roll of this model."""
    if ph is None or ph.empty:
        return set()
    p = ph[ph["product"].astype(str) == str(model)]
    cols = [f"{k}_hit" for k in CAM if f"{k}_hit" in p]
    if p.empty or not cols:
        return set()
    hit = p[cols].fillna(False).astype(bool).any(axis=1)
    return {str(e) for e in p.loc[hit, "eq"]}


def _share(g: pd.Series) -> dict:
    n = len(g)
    if not n:
        return {"A": None, "B": None, "C": None}
    return {"A": round(100.0 * float((g < CUTS["b"]).mean()), 2), "B": round(100.0 * float(((g >= CUTS["b"]) & (g < CUTS["c"])).mean()), 2),
            "C": round(100.0 * float((g >= CUTS["c"]).mean()), 2)}


def _level(nb: int, nr: int, lv: dict) -> str:
    """quality.state's two levels: 'judge' (견줄 수 있음) · 'trend' (경향만) · 'cannot' (가를 수 없음)."""
    if state(nb, nr, lv) != "some":
        return "cannot"
    return "trend" if nb < lv["judge_min_bars"] or nr < lv["judge_min_rolls"] else "judge"


def rank(m: pd.DataFrame, lv: dict, metric: str, stamp: str, pol: dict | None = None, cams: set[str] | None = None) -> list[dict]:
    """The model's bars → one row per equipment, ordered by `metric` from the good side (mid: higher · b · c: lower); the
    equipments that cannot be told apart last (in the same order among themselves)."""
    if metric not in METRICS:
        raise ValueError(f"metric: {metric}")
    cams = cams or set()
    model = str(m["model"].iloc[0]) if len(m) else ""
    model_mid = float(m["margin"].median()) if len(m) else None
    rows = []
    for e, x in m.groupby("equip", sort=True):
        rolls = [g["margin"].to_numpy(float) for _, g in x.groupby("roll", sort=True)]
        mid = float(x["margin"].median())
        ci = boot(rolls, lambda gs: float(np.median(np.concatenate(gs))), f"{stamp}|{e}", N_BOOT)
        sh = _share(x["grade"])
        rows.append({"eq": str(e), "n_rolls": len(rolls), "n_bars": int(len(x)), "mid": round(mid, 4),
                     "lo": None if ci is None else round(ci[0], 4), "hi": None if ci is None else round(ci[1], 4),
                     "roll_mids": [{"roll": str(r), "mid": round(float(g["margin"].median()), 4), "n": int(len(g))} for r, g in x.groupby("roll", sort=True)],
                     "share": sh, "bad_b": round(sh["B"] + sh["C"], 2), "bad_c": sh["C"],
                     "level": _level(int(len(x)), len(rolls), lv), "tag": tag(str(e), model, mid, model_mid, pol), "cam": str(e) in cams})
    val = {"mid": lambda r: -r["mid"], "b": lambda r: r["bad_b"], "c": lambda r: r["bad_c"]}[metric]
    rows.sort(key=lambda r: (r["level"] == "cannot", val(r), -r["mid"], r["eq"]))
    for i, r in enumerate(rows, start=1):
        r["rank"] = i
    return rows


def default_groups(rows: list[dict]) -> dict | None:
    """The first groups (REVIEW S8-24 §3 사 — replaces step 0 §2-1): among the comparable, non-camera equipments four or more
    → the top two = good · the bottom two = low; two or three → the top one · the bottom one; fewer → the trend ones too (the
    same rule over them). Still under two → None. `loose` = a trend one is in a group. `rows` in ranking order."""
    lv = {r["eq"]: r["level"] for r in rows}
    for levels in (("judge",), ("judge", "trend")):
        pool = [r["eq"] for r in rows if r["level"] in levels and not r["cam"]]
        k = K if len(pool) >= 2 * K else 1 if len(pool) >= 2 else 0
        if k:
            good, low = pool[:k], pool[-k:]
            return {"good": good, "low": low, "loose": any(lv[e] == "trend" for e in good + low)}
    return None


# ── ② margin → grade ────────────────────────────────────────────────────────────────────────────────────────────────────

def one_limit(lim: pd.DataFrame | None) -> dict:
    """The grade limits (the engine's per-layer grade_a · b · c of the model's bars): one set for all → {A, B, C} · else none
    and why ('many' — they differ · 'none' — the data set has none)."""
    if lim is None or lim.empty:
        return {"limits": None, "why": "none"}
    sets = set()
    for a, b, c in lim[["grade_a", "grade_b", "grade_c"]].itertuples(index=False):
        t = tuple(None if v is None or not np.isfinite(v) else round(float(v), 3) for v in (a, b, c))
        if any(v is not None for v in t):
            sets.add(t)
    if not sets:
        return {"limits": None, "why": "none"}
    if len(sets) > 1:
        return {"limits": None, "why": "many", "n_sets": len(sets)}
    a, b, c = next(iter(sets))
    return {"limits": {"A": a, "B": b, "C": c}, "why": None}


def margins(m: pd.DataFrame, good: list[str], low: list[str]) -> dict:
    """Each group's margin histogram (BIN %p on one grid) · mean · grade shares · B or worse."""
    sides = {"good": m[m["equip"].isin(good)], "low": m[m["equip"].isin(low)]}
    allv = pd.concat([s["margin"] for s in sides.values()])
    if allv.empty:
        return {"step": BIN, "lo": None, "good": None, "low": None}
    lo = math.floor(float(allv.min()) / BIN) * BIN
    nb = max(1, int(math.floor((float(allv.max()) - lo) / BIN)) + 1)
    out: dict = {"step": BIN, "lo": lo}
    for k, s in sides.items():
        cnt = np.bincount(np.clip(((s["margin"].to_numpy(float) - lo) // BIN).astype(int), 0, nb - 1), minlength=nb) if len(s) else np.zeros(nb, int)
        sh = _share(s["grade"])
        out[k] = {"n": int(len(s)), "mean": _r(float(s["margin"].mean())) if len(s) else None, "counts": [int(v) for v in cnt],
                  "share": sh, "bad_b": None if sh["B"] is None else round(sh["B"] + sh["C"], 2)}
    return out


# ── ③ shape → margin (the between-groups waterfall) ───────────────────────────────────────────────────────────────────

def _rolls(x: pd.DataFrame) -> list[dict]:
    return [{"roll": f"{e}|{r}", "groups": list(g["G"]), "factors": list(g["F"]), "margin": g["margin"].astype(float).tolist()}
            for (e, r), g in x.groupby(["equip", "roll"], sort=True)]


def waterfall(m: pd.DataFrame, good: list[str], low: list[str], key: str) -> dict:
    """fall_groups over the two groups → the five largest factors · 'others' summed · the factors used less (negative —
    cancelling) apart · closure and the mismatching bars · each factor's index middle good → low (µm, |value|)."""
    G, L = m[m["equip"].isin(good)], m[m["equip"].isin(low)]
    has = lambda x: bool(len(x)) and any(bool(f) for f in x["F"])  # noqa: E731
    if not has(G) or not has(L):
        return {"why": "no_factors"}
    a = fall_groups(_rolls(G), _rolls(L), key)
    for f in a["factors"]:
        c = IDX.get(f["key"])
        if c and c in m:
            g_, l_ = pd.to_numeric(G[c], errors="coerce").abs(), pd.to_numeric(L[c], errors="coerce").abs()
            f["index"] = {"col": c, "good": _r(float(g_.median()), 3) if g_.notna().any() else None, "low": _r(float(l_.median()), 3) if l_.notna().any() else None}
        else:
            f["index"] = None
    pos = sorted([f for f in a["factors"] if f["d"] > 0], key=lambda f: -f["d"])
    neg = sorted([f for f in a["factors"] if f["d"] < 0], key=lambda f: f["d"])
    rest = pos[TOP:]
    off = a["good"]["off"] + a["low"]["off"]
    loud = a["closure"] is not None and abs(a["closure"]) > LOUD
    return {"why": None, "total": a["total"], "lo": a["lo"], "hi": a["hi"], "top": pos[:TOP],
            "others": {"n": len(rest), "d": round(sum(f["d"] for f in rest), 4), "keys": [f["key"] for f in rest]},
            "less": neg, "factors": a["factors"], "groups": a["groups"], "closure": a["closure"], "loud": loud,
            "off_bars": off, "capped": a["capped"], "n_bars": a["check"]["n_bars"], "good": a["good"], "low": a["low"], "paired": False,
            "parts": a.get("parts")}  # (REVIEW S8-24 §3 아 · S8-24b §1-1: the closure split — capped · after · other · round, fall.closure_parts)


# ── ④ cause → shape (read only) ────────────────────────────────────────────────────────────────────────────────────────

def phenomena(ph: pd.DataFrame | None, m: pd.DataFrame, good: list[str], low: list[str], impact: dict[str, dict | None] | None = None) -> dict:
    """Per phenomenon of the map's seven: each group's rolls hit / seen and the hit rolls' middle size (|v|) — the rows of
    the model's rolls in the bars (the period's) · the impact marks of the low group's equipments when already made."""
    if ph is None or ph.empty:
        return {"why": "no_phenom", "rows": []}
    keep = {(str(e), str(r)) for e, r in m[["equip", "roll"]].drop_duplicates().itertuples(index=False)}
    p = ph[ph["product"].astype(str) == str(m["model"].iloc[0])] if len(m) else ph.iloc[0:0]
    p = p[[(str(e), str(r)) in keep for e, r in zip(p["eq"], p["roll"], strict=True)]] if len(p) else p
    rows = []
    for f in FAMILIES:
        row: dict = {"key": f}
        for side, eqs in (("good", good), ("low", low)):
            s = p[p["eq"].astype(str).isin(eqs)] if len(p) else p
            seen = s[s[f"{f}_seen"].fillna(False).astype(bool)] if f"{f}_seen" in s and len(s) else s.iloc[0:0]
            hit = seen[seen[f"{f}_hit"].fillna(False).astype(bool)] if len(seen) else seen
            v = pd.to_numeric(hit[f"{f}_v"], errors="coerce").abs().dropna() if f"{f}_v" in hit and len(hit) else pd.Series(dtype=float)
            row[side] = {"hit": int(len(hit)), "seen": int(len(seen)), "pct": round(100.0 * len(hit) / len(seen), 2) if len(seen) else None,
                         "size": _r(float(v.median()), 3) if len(v) else None}
        row["impact"] = {e: _mark((impact or {}).get(e), f) for e in low} if f in IMPACT_PH else None
        rows.append(row)
    return {"why": None, "rows": rows}


def _mark(summ: dict | None, ph: str) -> str | None:
    """The kept impact summary's margin cell state for that phenomenon (big · small · none · cannot) — None: not made."""
    if not summ:
        return None
    for c in summ.get("cells") or []:
        if c.get("ph") == ph and c.get("y") == "margin":
            return c.get("state")
    return None


# ── the model picker (REVIEW S8-24 §3 자) ─────────────────────────────────────────────────────────────────────────────

def models(bars: pd.DataFrame, lv: dict, eqs: list[str] | None = None, frm: pd.Timestamp | None = None, to: pd.Timestamp | None = None,
           ph: pd.DataFrame | None = None) -> dict:
    """Every model of the bars table (the period's · of `eqs` if given) counted by the same level rules the answer uses — its
    equipments · comparable (judge) · trend only · cannot · 'top − bottom' = the best comparable equipment's margin middle − the
    worst one's (None under two comparable) · the equipments' names. Nothing new reckoned: counts and middles of the same table.
    `judge_cam` (REVIEW S8-24b §2 ③): how many of the comparable ones are camera-marked (cam_eqs over `ph` — the answer's own
    camera rule; 0 without phenomenon rows) — `judge` includes them. `bad_b` (REVIEW S8-25 §3 나): the share (%) of the model's
    bars (all its equipments — the period's · of `eqs`) graded B or worse, read as the answer's bad_b (_share: B + C); None with
    no bar. Ordered by comparable (most first), then trend only, then equipments, then the name."""
    m = bars
    if eqs:
        m = m[m["equip"].isin(eqs)]
    if frm is not None:
        m = m[m["t"] >= frm]
    if to is not None:
        m = m[m["t"] <= to]
    rows = []
    if len(m):
        g = m.groupby(["model", "equip"], sort=True).agg(nb=("margin", "size"), nr=("roll", "nunique"), mid=("margin", "median")).reset_index()
        shares = {str(k): _share(v) for k, v in m.groupby("model", sort=True)["grade"]}
        for model, x in g.groupby("model", sort=True):
            sh = shares.get(str(model)) or {"B": None, "C": None}
            lvl = [_level(int(nb), int(nr), lv) for nb, nr in zip(x["nb"], x["nr"], strict=True)]
            mids = [float(v) for v, k in zip(x["mid"], lvl, strict=True) if k == "judge"]
            cams = cam_eqs(ph, str(model))
            jc = sum(1 for e, k in zip(x["equip"], lvl, strict=True) if k == "judge" and str(e) in cams)
            rows.append({"model": str(model), "n_eq": int(len(x)), "judge": lvl.count("judge"), "judge_cam": int(jc), "trend": lvl.count("trend"), "cannot": lvl.count("cannot"),
                         "n_bars": int(x["nb"].sum()), "spread": round(max(mids) - min(mids), 4) if len(mids) >= 2 else None,
                         "bad_b": None if sh["B"] is None else round(sh["B"] + sh["C"], 2),
                         "eqs": [str(e) for e in x["equip"]]})
    rows.sort(key=lambda r: (-r["judge"], -r["trend"], -r["n_eq"], r["model"]))
    return {"name": {"analysis": "eqview.modelfit.models"}, "rows": rows, "levels": {k: lv[k] for k in ("judge_min_bars", "judge_min_rolls", "show_min_bars", "show_min_rolls") if k in lv}}


# ── the answer ──────────────────────────────────────────────────────────────────────────────────────────────────────────

def _names(x: str | list[str] | None) -> list[str]:
    if x is None:
        return []
    if isinstance(x, str):
        return [v for v in x.split(",") if v]
    return [str(v) for v in x]


def groups_of(rows: list[dict], good: list[str] | None, low: list[str] | None) -> tuple[dict | None, str | None]:
    """The asked groups (each 1 ~ MAX_GROUP of the ranked equipments, not both) else the default ones. → (groups, why none)."""
    known = {r["eq"] for r in rows}
    d = default_groups(rows)
    g = [e for e in dict.fromkeys(_names(good)) if e in known][:MAX_GROUP]
    lo = [e for e in dict.fromkeys(_names(low)) if e in known and e not in g][:MAX_GROUP]
    if g or lo:
        g = g or [e for e in (d or {}).get("good", []) if e not in lo]
        lo = lo or [e for e in (d or {}).get("low", []) if e not in g]
        if g and lo:
            return {"good": g, "low": lo, "loose": any(r["level"] != "judge" for r in rows if r["eq"] in g + lo), "asked": True}, None
    if d is not None:
        return {**d, "asked": False}, None
    return None, ("one_eq" if len(rows) <= 1 else "few")


def answer(bars: pd.DataFrame, model: str, lv: dict, set_stamp: str, metric: str = "mid", eqs: list[str] | None = None,
           frm: pd.Timestamp | None = None, to: pd.Timestamp | None = None, good=None, low=None, pol: dict | None = None,
           ph: pd.DataFrame | None = None, limits: dict | None = None, impact=None) -> dict:
    """The whole answer (§2-1 ~ §2-4). `impact`: a callable eq → its kept impact summary of this model (or None) — asked only
    for the low group's equipments."""
    if metric not in METRICS:
        raise ValueError(f"metric: {metric}")
    m = select(bars, model, eqs, frm, to)
    stamp = f"{set_stamp}|modelfit|{model}|{','.join(sorted(eqs or []))}|{frm}|{to}"
    head = {"model": str(model), "n_eq": 0, "judge": 0, "trend": 0, "cannot": 0, "n_rolls": 0, "n_bars": int(len(m)),
            "frm": None, "to": None, "mid": None, "basis": "model_only"}
    out: dict = {"name": {"analysis": "eqview.modelfit", "model": str(model), "metric": metric, "stamp": {"set": set_stamp}},
                 "head": head, "rows": [], "groups": None, "why": None, "margins": None, "waterfall": None, "phenomena": None,
                 "limits": limits or {"limits": None, "why": "none"}}
    if m.empty:
        out["why"] = "no_bars"
        return out
    rows = rank(m, lv, metric, stamp, pol, cam_eqs(ph, model))
    head.update(n_eq=len(rows), n_rolls=int(m.groupby(["equip", "roll"]).ngroups), mid=_r(float(m["margin"].median())),
                frm=str(m["t"].min()) if m["t"].notna().any() else None, to=str(m["t"].max()) if m["t"].notna().any() else None,
                **{k: sum(r["level"] == k for r in rows) for k in ("judge", "trend", "cannot")})
    out["rows"] = rows
    grp, why = groups_of(rows, good, low)
    out["groups"], out["why"] = grp, why
    if grp is None:
        return out
    out["margins"] = margins(m, grp["good"], grp["low"])
    out["waterfall"] = waterfall(m, grp["good"], grp["low"], f"{stamp}|{','.join(grp['good'])}|{','.join(grp['low'])}|fall")
    imp = {}
    for e in grp["low"]:  # (read only — a summary that cannot be read is '—')
        try:
            imp[e] = impact(e) if callable(impact) else (impact or {}).get(e)
        except Exception:  # noqa: BLE001
            imp[e] = None
    out["phenomena"] = phenomena(ph, m, grp["good"], grp["low"], imp)
    return out


def bars_table(bf: pd.DataFrame, final: pd.Series, final_margin: pd.Series) -> pd.DataFrame:
    """The data set's bar table + the summary's final grade · margin → the usable bars (in_stats · margin · grade) with the
    groups · factors parsed once (the table main.py keeps per data set)."""
    import json
    v = bf[bf["in_stats"].astype(bool)] if "in_stats" in bf else bf[bf["status"] == "valid"]
    d = pd.DataFrame({"uid": v["uid"].astype(str).to_numpy(), "equip": v["equip_id"].astype(str).to_numpy(), "model": v["product"].astype(str).to_numpy(),
                      "roll": v["roll_id"].astype(str).to_numpy()})
    d["t"] = pd.to_datetime(v["start_time"], errors="coerce").to_numpy() if "start_time" in v else pd.NaT
    d["margin"] = pd.to_numeric(d["uid"].map(final_margin), errors="coerce").to_numpy(float)
    d["grade"] = pd.to_numeric(d["uid"].map(final), errors="coerce").to_numpy(float)
    js = lambda s: json.loads(s) if isinstance(s, str) and s else {}  # noqa: E731
    d["G"] = [js(s) for s in v["margin_groups"]] if "margin_groups" in v else [{} for _ in range(len(v))]
    d["F"] = [js(s) for s in v["margin_factors"]] if "margin_factors" in v else [{} for _ in range(len(v))]
    for c in IDX.values():
        if c in v:
            d[c] = pd.to_numeric(v[c], errors="coerce").to_numpy(float)
    d = d[np.isfinite(d["margin"]) & np.isfinite(d["grade"])]
    return d.reset_index(drop=True)


__all__ = ["answer", "bars_table", "models", "polish", "one_limit", "rank", "default_groups", "waterfall", "margins", "phenomena"]
