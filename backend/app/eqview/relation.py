"""7단계 차례 6 (S7_차례6_걸음0_관계보기 · PRECHECK_7 K · U-131 · 검토 S7-47 §2 · D2 §8.7): 관계 보기 — how a parameter X and an
index Y move together over the target's rolls, said with its interval and a state, never as a cause ('함께 나온다 ≠
때문이다'). Pure: tables in, dicts out (the route gives the tables).

  point      a roll (its valid bars' median — a share for the grade ratios; a phenomenon: the roll's L1 0 / 1, read rolls
             whose phenomenon could be seen only). Bars as points are rc5 (R1 · B several).
  ρ          Spearman (ties: mean ranks) — the pair's missing values left out of that pair only
  views      전체 (the values) · 같은 설비 × 모델 안 (each cell's median taken off — cells of 3 rolls or more only) · 층 수 맞춤
             (each layer-count band's median taken off — the target's tertiles of the layer count)
  interval   400 draws of the unit one level up (a roll → its equipment × model cell; fewer than 5 cells: blocks of the
             time order, ⌈n^(1/3)⌉ ≥ 2 long) · 2.5 – 97.5 % · seed per pair: seed_of(target|unit|y|x|view|stamp)
  n_eff      3 + 1.06 / Var(atanh ρ*) (≤ n) · chance band ± tanh(1.96 √(1.06 / (n_eff − 3)))
  p · q      p = 2 Φ(−|atanh ρ| / sd(atanh ρ*)) · q = BH 5 % over one table's one view
  state      판단 불가 (a condition not met · units < 5 · finite draws < 200 · not '있음' and the interval wider than 0.6)
             · 상관 있음(강) (q < 0.05 · the interval outside the chance band · |ρ| ≥ 0.3) · 상관 있음(약) (q < 0.05 · the
             interval not across 0) · 상관 없음 (the rest — the interval 0.6 wide or narrower)"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd
from scipy.stats import norm, rankdata

from .stats import bh, seed_of

N_BOOT = 400
ALPHA = 0.05
STRONG = 0.3       # |ρ| of a strong relation
WIDE = 0.6         # an interval wider than this cannot say 'none' (|ρ| 0.3 not seen — S7-47 §2 ①: accepted)
MIN_POINTS = 8     # 전체 (§5a K)
MIN_CELLS = 5      # 같은 설비 × 모델 안: cells of 3 rolls or more
MIN_CELL_ROLLS = 3
MIN_WITHIN = 8     # Σ (a cell's rolls − 1)
MIN_SPREAD = 0.05  # the within-cell share of X's rank spread
MIN_FLAG = 5       # a phenomenon: rolls with it and without it, each
MIN_UNITS = 5      # units drawn again
VIEWS = ("all", "within", "layers")
STATES = ("strong", "weak", "none", "cannot", "part")  # (part: the margin's own part — no state, no BH)


def _f(v) -> float | None:
    """A number for JSON (NaN · ±inf → None)."""
    return None if v is None or not np.isfinite(v) else float(v)


def spearman(x: np.ndarray, y: np.ndarray) -> float:
    if len(x) < 3:
        return float("nan")
    rx, ry = rankdata(x), rankdata(y)
    sx, sy = rx.std(), ry.std()
    if sx == 0 or sy == 0:
        return float("nan")
    return float(np.mean((rx - rx.mean()) * (ry - ry.mean())) / (sx * sy))


def _demean(v: np.ndarray, g: np.ndarray) -> np.ndarray:
    """Each group's median taken off (a 0 / 1 value: the group's share)."""
    out = v.astype(float).copy()
    flag = set(np.unique(v[np.isfinite(v)])) <= {0.0, 1.0}
    for k in np.unique(g):
        m = g == k
        out[m] = v[m] - (np.mean(v[m]) if flag else np.median(v[m]))
    return out


def _units(cell: np.ndarray, t: np.ndarray) -> tuple[list[np.ndarray], str]:
    """The units drawn again: the cells (a roll's equipment × model) · fewer than MIN_UNITS: blocks of the time order."""
    cells = [np.flatnonzero(cell == k) for k in pd.unique(cell)]
    if len(cells) >= MIN_UNITS:
        return cells, "cell"
    order = np.argsort(t, kind="stable")
    L = max(2, math.ceil(len(order) ** (1 / 3)))
    return [order[i:i + L] for i in range(0, len(order), L)], "block"


def _wranks(v: np.ndarray, W: np.ndarray) -> np.ndarray:
    """The mid-ranks each point would have in every draw (W: draws × points — how many times each point is drawn): a
    value's rank = the drawn points below it + (its copies + 1) / 2 (copies and equal values are ties — rankdata's mean)."""
    u, inv = np.unique(v, return_inverse=True)
    Wg = np.zeros((W.shape[0], len(u)))
    np.add.at(Wg.T, inv, W.T)
    rg = np.cumsum(Wg, axis=1) - Wg + (Wg + 1) / 2
    return rg[:, inv]


def _boot_rho(x: np.ndarray, y: np.ndarray, units: list[np.ndarray], rng: np.random.Generator, n_boot: int) -> np.ndarray:
    """ρ of n_boot draws of the units with replacement — at once (weights, not copies: the same values as ranking each
    drawn set — test)."""
    U = len(units)
    unit_of = np.empty(len(x), int)
    for i, idx in enumerate(units):
        unit_of[idx] = i
    pick = rng.integers(0, U, (n_boot, U))
    counts = np.zeros((n_boot, U))
    np.add.at(counts, (np.arange(n_boot)[:, None], pick), 1)
    W = counts[:, unit_of]
    rx, ry = _wranks(x, W), _wranks(y, W)
    S = W.sum(axis=1)
    mx, my = (W * rx).sum(axis=1) / S, (W * ry).sum(axis=1) / S
    dx, dy = rx - mx[:, None], ry - my[:, None]
    cov, vx, vy = (W * dx * dy).sum(axis=1), (W * dx * dx).sum(axis=1), (W * dy * dy).sum(axis=1)
    with np.errstate(invalid="ignore", divide="ignore"):
        return np.where((vx > 0) & (vy > 0) & (S >= 3), cov / np.sqrt(vx * vy), np.nan)


def pair(x: np.ndarray, y: np.ndarray, units: list[np.ndarray], seed: int, n_boot: int = N_BOOT) -> dict:
    """ρ · its interval · n_eff · the chance band · p — drawing whole units again."""
    n = len(x)
    rho = spearman(x, y)
    out = {"rho": _f(rho), "n": n, "units": len(units), "lo": None, "hi": None, "n_eff": None, "band": None, "p": None, "draws": 0}
    if not np.isfinite(rho) or len(units) < MIN_UNITS:
        return out
    rng = np.random.default_rng(seed)
    allr = _boot_rho(x, y, units, rng, n_boot)
    d = allr[np.isfinite(allr)]
    out["draws"] = int(len(d))
    if len(d) < n_boot // 2:
        return out
    z = np.arctanh(np.clip(d, -0.999999, 0.999999))
    var = float(np.var(z, ddof=1))
    n_eff = min(float(n), 3 + 1.06 / var) if var > 0 else float(n)
    sd = math.sqrt(var) if var > 0 else float("nan")
    band = math.tanh(1.96 * math.sqrt(1.06 / (n_eff - 3))) if n_eff > 3 else 1.0
    p = float(2 * norm.cdf(-abs(math.atanh(max(-0.999999, min(0.999999, rho)))) / sd)) if sd and np.isfinite(sd) and sd > 0 else (0.0 if rho != 0 else 1.0)
    out.update(lo=float(np.percentile(d, 2.5)), hi=float(np.percentile(d, 97.5)), n_eff=n_eff, band=band, p=p)
    return out


def _distinct_ok(v: np.ndarray) -> bool:
    u, c = np.unique(v, return_counts=True)
    return len(u) >= 4 and c.max() < 0.9 * len(v)


def view_values(x: np.ndarray, y: np.ndarray, cell: np.ndarray, layers: np.ndarray, view: str, x_is_layers: bool, flag: bool) -> tuple[dict | None, str | None]:
    """The values a view correlates (x, y, cell, mask) — or why it does not stand ('판단 불가' words' key · numbers)."""
    if view == "all":
        if len(x) < MIN_POINTS:
            return None, f"points:{len(x)}/{MIN_POINTS}"
        if not flag and (not _distinct_ok(x) or not _distinct_ok(y)):
            return None, "flat"
        return {"x": x, "y": y, "keep": np.ones(len(x), bool)}, None
    if view == "within":
        ks, cnt = np.unique(cell, return_counts=True)
        big = set(ks[cnt >= MIN_CELL_ROLLS])
        keep = np.array([c in big for c in cell])
        if len(big) < MIN_CELLS or int(sum(cnt[cnt >= MIN_CELL_ROLLS] - 1)) < MIN_WITHIN:
            return None, f"cells:{len(big)}/{len(ks)}"
        xs, ys, cs = x[keep], y[keep], cell[keep]
        rx = rankdata(xs)
        tot = float(np.sum((rx - rx.mean()) ** 2))
        within = float(sum(np.sum((rx[cs == k] - rx[cs == k].mean()) ** 2) for k in big))
        if tot == 0 or within / tot < MIN_SPREAD:
            return None, "no_spread"
        return {"x": _demean(xs, cs), "y": _demean(ys, cs), "keep": keep}, None
    # layers
    if x_is_layers:
        return None, "x_is_layers"
    ok = np.isfinite(layers)
    if ok.sum() < MIN_POINTS:
        return None, f"points:{int(ok.sum())}/{MIN_POINTS}"
    lv = layers[ok]
    u = np.unique(lv)
    if len(u) < 2:
        return None, "one_layer"
    if len(u) >= 3:
        cuts = np.unique(np.quantile(lv, [1 / 3, 2 / 3]))
        band = np.digitize(lv, cuts, right=True)
    else:
        band = np.searchsorted(u, lv)
    bk, bc = np.unique(band, return_counts=True)
    if len(bk) < 2 or bc.min() < 3:
        return None, "bands"
    return {"x": _demean(x[ok], band), "y": _demean(y[ok], band), "keep": ok, "bands": [[float(lv[band == k].min()), float(lv[band == k].max())] for k in bk]}, None


def state(r: dict, q: float | None, why: str | None) -> str:
    if why or r.get("lo") is None or r["units"] < MIN_UNITS or r["draws"] < N_BOOT // 2:
        return "cannot"
    lo, hi = r["lo"], r["hi"]
    across = lo <= 0 <= hi
    sig = q is not None and q < ALPHA
    if sig and not across:
        return "strong" if (lo > r["band"] or hi < -r["band"]) and abs(r["rho"]) >= STRONG else "weak"
    return "none" if hi - lo <= WIDE else "cannot"


def table(pts: pd.DataFrame, y: str, xs: list[dict], target: str, stamp: str, n_boot: int = N_BOOT) -> dict:
    """One index Y against the parameters xs ([{key, kind: num | flag}]) over the points (columns: cell · t · layers · y ·
    each x) → rows (one per x) with the three views, BH per view, the states, each x's own relation to the layer count."""
    rows = []
    for spec in xs:
        k, flag = spec["key"], spec.get("kind") == "flag"
        d = pts[list(dict.fromkeys(["cell", "t", "layers", y, k]))].dropna(subset=[y, k])  # (X = 층 수: the column once)
        x, yy = d[k].to_numpy(float), d[y].to_numpy(float)
        cell, t, lay = d["cell"].to_numpy(), d["t"].to_numpy(float), d["layers"].to_numpy(float)
        row = {"x": k, "kind": spec.get("kind", "num"), "n": len(d), "cells": int(len(pd.unique(cell))), "views": {}, "part": y in spec.get("part_of", ())}
        if flag:
            a, b = int((x == 1).sum()), int((x == 0).sum())
            row["flag"] = {"with": a, "without": b}
        for v in VIEWS:
            vals, why = view_values(x, yy, cell, lay, v, k == "layers", flag)
            if flag and not why and (row["flag"]["with"] < MIN_FLAG or row["flag"]["without"] < MIN_FLAG):
                vals, why = None, f"flag:{row['flag']['with']}/{row['flag']['without']}"
            if vals is None:
                row["views"][v] = {"why": why, "rho": None, "n": len(d)}
                continue
            m = vals["keep"]
            units, how = _units(cell[m], t[m])
            r = pair(vals["x"], vals["y"], units, seed_of(f"{target}|roll|{y}|{k}|{v}|{stamp}"), n_boot)
            row["views"][v] = {**r, "how": how, "why": None, **({"bands": vals["bands"]} if "bands" in vals else {})}
        lx = pts[["layers", k]].dropna()
        row["layers_rho"] = _f(spearman(lx[k].to_numpy(float), lx["layers"].to_numpy(float))) if k != "layers" and len(lx) >= MIN_POINTS else None
        rows.append(row)
    for v in VIEWS:  # BH over the table's one view (U-131 · rule 144) — the margin's parts left out (a relation by definition)
        tested = [r for r in rows if not r["part"]]
        ps = [r["views"][v].get("p") if r["views"][v].get("p") is not None else np.nan for r in tested]
        for r, q in zip(tested, bh(ps)):
            vv = r["views"][v]
            vv["q"] = None if not np.isfinite(q) else float(q)
            vv["state"] = state(vv, vv["q"], vv.get("why")) if vv.get("rho") is not None or vv.get("why") else "cannot"
            vv["dir"] = None if vv.get("rho") is None or vv["state"] in ("cannot", "none") else ("together" if vv["rho"] > 0 else "against")
        for r in rows:
            if r["part"]:
                vv = r["views"][v]
                vv.update(q=None, state="part" if vv.get("rho") is not None else "cannot", dir=None)
    for r in rows:  # the words beside two views that differ (S7-51 §3-2: opposite directions first)
        a, w, lay = (r["views"][v]["state"] for v in VIEWS)
        ra, rw = r["views"]["all"].get("rho"), r["views"]["within"].get("rho")
        yes = ("strong", "weak")
        r["note"] = ("opposite" if a in yes and w in yes and ra is not None and rw is not None and ra * rw < 0
                     else "between_cells" if a in yes and w == "none" else "layers_mixed" if a in yes and lay == "none" else None)
    ly = pts[["layers", y]].dropna()
    return {"y": y, "rows": rows, "y_layers_rho": _f(spearman(ly[y].to_numpy(float), ly["layers"].to_numpy(float))) if len(ly) >= MIN_POINTS else None,
            "n_points": int(pts[y].notna().sum()), "n_cells": int(pts.loc[pts[y].notna(), "cell"].nunique()),
            "cells_big": int((pts.loc[pts[y].notna(), "cell"].value_counts() >= MIN_CELL_ROLLS).sum())}


# ── the points and the registry (U-87: the dedicated layer's table — names · columns · how a roll's value is made) ──
GRADE_CUT = {"le_c": 3, "le_b": 2}
MARGIN_YS = ("final_margin", "le_c", "le_b")  # (the indices made from the margin — the factors are their parts)
# (the indices' words — the level window's (frontend baro/terms.ts 'baro.eqlevels.idx.*'); a test keeps them the same)
INDEX_WORD = {"tilt_x_um_per_layer": "경사 MD", "tilt_y_um_per_layer": "경사 CD", "bow_um": "휨", "s_shape_um": "S 자", "twist_um_per_100": "비틀림",
              "zigzag_um_per_100": "지그재그", "scale_profile_um": "간격 프로파일", "scale_drift_um_per_100": "간격 추세", "envelope_rms_um": "이동 흔들림",
              "residual_rms_um": "국부 변형 · 측정", "parity_offset_error_um": "홀짝 엇갈림", "n_events": "이벤트 수"}


def registry(cols: set[str]) -> tuple[list[dict], list[dict]]:
    """(Y the indices, X the parameters) present in the points' columns, each with its name (Korean — the app's labels)."""
    from barshape import labels  # (the one dictionary — read only)
    from ..compare import FACTOR_KO
    from .candidates import PH_WORD
    from .levels import INDICES
    ys = [{"key": "final_margin", "name": "최종 마진"}, {"key": "le_c", "name": "C 이하 몫"}, {"key": "le_b", "name": "B 이하 몫"}]
    ys += [{"key": k, "name": INDEX_WORD.get(k) or labels.name(k)} for k in INDICES]
    xs = [{"key": "layers", "name": "층 수", "kind": "num"}, {"key": "order", "name": "때의 차례", "kind": "num"}]
    # (검토 S7-51 §3-1: a factor's %p is the margin it used — a part of the margin indices: with those Y, a relation by definition)
    xs += [{"key": k, "name": f"요인 {v}", "kind": "num", "part_of": list(MARGIN_YS)} for k, v in FACTOR_KO.items()]
    xs += [{"key": f"datum_dev_l{j}_{a}", "name": f"Datum 편차 L{j} {a.upper()}", "kind": "num"} for j in range(1, 5) for a in "xy"]
    xs += [{"key": f"ph:{k}", "name": f"현상 {w}", "kind": "flag"} for k, w in PH_WORD.items()]
    return [y for y in ys if y["key"] in cols], [x for x in xs if x["key"] in cols]


def points(bf: pd.DataFrame, cf: pd.DataFrame, rows: pd.DataFrame, l1_rolls: pd.DataFrame) -> pd.DataFrame:
    """One row per roll of the bar table given (the target's): cell (equipment × model) · t (its first bar's start) ·
    layers · the indices' and the factors' medians · the grade shares · the final MARGIN's median · each phenomenon's 0 / 1
    (the current L1 row, seen only — else empty)."""
    from .levels import INDICES
    from .measure import FAMILIES
    v = bf[bf["status"] == "valid"] if "status" in bf else bf
    if v.empty:
        return pd.DataFrame(columns=["cell", "t", "layers"])
    key = v["equip_id"].astype(str) + "|" + v["roll_id"].astype(str)
    num = [c for c in (*INDICES, "n_layers", *[f"datum_dev_l{j}_{a}" for j in range(1, 5) for a in "xy"]) if c in v]
    g = v.assign(_k=key.to_numpy(), _t=pd.to_datetime(v["start_time"]).astype("int64") / 1e9).groupby("_k", sort=False)
    out = g[num].median()
    out["cell"] = g["equip_id"].first().astype(str) + "|" + g["product"].first().astype(str)
    out["t"] = g["_t"].min()
    out = out.rename(columns={"n_layers": "layers"}) if "n_layers" in out else out.assign(layers=np.nan)
    out["order"] = out["t"].rank(method="first")
    if len(cf):
        c = cf[cf["roll"].isin(out.index)]
        cg = c.groupby("roll")
        out["final_margin"] = cg["y"].median()
        for k, cut in GRADE_CUT.items():
            out[k] = c.assign(_b=(c["grade"] >= cut).astype(float).where(c["grade"].notna())).groupby("roll")["_b"].mean()
        from ..compare import FACTOR_KO
        for f in [f for f in FACTOR_KO if f in c]:
            out[f] = cg[f].median()
    if len(rows) and len(l1_rolls):
        r = rows.merge(l1_rolls[["roll", "row_fp"]], on=["roll", "row_fp"], how="inner")
        rk = r["eq"].astype(str) + "|" + r["roll"].astype(str)
        for ph in FAMILIES:
            s = pd.Series(np.where(r[f"{ph}_seen"].astype(bool), r[f"{ph}_hit"].astype(bool).astype(float), np.nan), index=rk.to_numpy())
            out[f"ph:{ph}"] = s[~s.index.duplicated()].reindex(out.index)
    return out


def scatter(pts: pd.DataFrame, y: str, x: str, bins: int = 5) -> dict:
    """The points' drawing of one pair (차례 6 걸음 3): every roll with both values — its cell, the values, and the values with
    its cell's middle taken off (같은 설비 × 모델 안 — cells of 3 rolls or more only, else none) · the medians of y in five bins
    of x (equal counts) · a phenomenon (0 / 1): the two groups' quartiles instead of bins."""
    d = pts[list(dict.fromkeys(["cell", y, x]))].dropna(subset=[y, x])
    xv, yv, cell = d[x].to_numpy(float), d[y].to_numpy(float), d["cell"].to_numpy()
    ks, cnt = np.unique(cell, return_counts=True)
    big = set(ks[cnt >= MIN_CELL_ROLLS])
    keep = np.array([c in big for c in cell])
    wx, wy = np.full(len(d), np.nan), np.full(len(d), np.nan)
    if keep.any():
        wx[keep], wy[keep] = _demean(xv[keep], cell[keep]), _demean(yv[keep], cell[keep])
    out = {"points": [{"roll": str(i), "cell": str(c), "x": float(a), "y": float(b), "wx": _f(e), "wy": _f(f)}
                      for i, c, a, b, e, f in zip(d.index, cell, xv, yv, wx, wy)], "n": int(len(d))}
    flag = set(np.unique(xv)) <= {0.0, 1.0}
    if flag:
        out["groups"] = {str(int(g)): [_f(q) for q in np.quantile(yv[xv == g], [0.25, 0.5, 0.75])] if (xv == g).any() else None for g in (0.0, 1.0)}
    elif len(d) >= bins:
        order = np.argsort(xv, kind="stable")
        out["bins"] = [{"x": float(np.median(xv[c])), "y": float(np.median(yv[c])), "n": int(len(c))} for c in np.array_split(order, bins) if len(c)]
    return out


# ── 7단계 차례 8 걸음 3 (S7_차례8_걸음0_보고서_옵션 §1-3 · 검토 S7-55 §2): the table as a file — the window's rows, order and words ──
STATE_WORD = {"strong": "상관 있음(강)", "weak": "상관 있음(약)", "none": "상관 없음", "cannot": "판단 불가", "part": "마진의 성분"}
DIR_WORD = {"together": "함께 움직임", "against": "반대로"}
NOTE_WORD = {"between_cells": "설비 · 제품 모델의 차이에서 온 관계", "opposite": "전체와 묶음 안의 방향이 다름 — 설비 · 제품 모델 사이의 차이가 전체의 관계를 만듦",
             "layers_mixed": "층 수가 섞였을 수 있음"}
VIEW_WORD = {"all": "전체", "within": "같은 설비 × 모델 안", "layers": "층 수 맞춤"}
_ORDER = {"strong": 0, "weak": 1, "none": 2, "cannot": 3, "part": 4}


def ordered(rows: list[dict]) -> list[dict]:
    """The window's order (baro/relationBody relOrder): the margin's parts last · by the whole view's state · the larger |ρ| first."""
    return sorted(rows, key=lambda r: (bool(r.get("part")), _ORDER[r["views"]["all"]["state"]], -abs(r["views"]["all"].get("rho") or 0.0)))


def sheets(d: dict, cond: list[tuple[str, object]]) -> list[tuple[str, list[str], list[list]]]:
    """The answer → [('관계', header, rows), ('조건', header, rows)] — one row a parameter, three views side by side."""
    name = {x["key"]: x["name"] for x in d.get("xs", [])}
    r3 = lambda v: None if v is None or v != v else round(float(v), 3)  # noqa: E731
    head = ["변수"]
    for w in VIEW_WORD.values():
        head += [f"{w} 상태", f"{w} 방향", f"{w} ρ", f"{w} 구간 낮음", f"{w} 구간 높음", f"{w} q", f"{w} n", f"{w} 유효 n", f"{w} 칸"]
    head += ["층 수와 ρ", "말"]
    out = []
    for r in ordered(d["rows"]):
        row = [name.get(r["x"], r["x"])]
        for k in VIEW_WORD:
            v = r["views"][k]
            row += [STATE_WORD.get(v["state"], v["state"]), DIR_WORD.get(v.get("dir") or "", None), r3(v.get("rho")), r3(v.get("lo")), r3(v.get("hi")), r3(v.get("q")),
                    v.get("n"), r3(v.get("n_eff")), v.get("units")]
        out.append([*row, r3(r.get("layers_rho")), NOTE_WORD.get(r.get("note") or "", None)])
    return [("관계", head, out), ("조건", ["항목", "값"], [[k, v] for k, v in cond])]
