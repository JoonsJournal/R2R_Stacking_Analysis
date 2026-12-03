"""The split (가름 — S7_차례1_걸음0 §5-5 · U-156 · NOTE_1124b 4.2): map B of one phenomenon → per equipment and per model,
is it the equipment, the model, that one combination — or can it not be told.

value = the share of a cell with ≥ 3 rolls read (no transform) → rows · columns with fewer than 2 values dropped again
and again → each connected group polished (overall + equipment effect + model effect + left) → intervals by drawing the
cells' ROLLS again (n = 400 · seed = the answer's stamp — review S7-21: 400 kept) → p from the draws → BH 5 % per family
(rows · columns · cells) → the words.

Row words: eq_only '제품 모델과 상관없음' · model_only '특정 제품 모델에서만' · both '상관없이 높고 그 모델에서 더' ·
unclear '뚜렷하지 않음' · trend '경향만' (its values only from cells of 3 ~ 4 rolls) · cannot '가를 수 없음' (+ why).
Column words: any_eq '그 제품 모델이면 어느 설비나' · unclear · cannot."""
from __future__ import annotations

import numpy as np

from .maps import MIN_READ, TREND_MAX
from .polish import groups, median_polish, prune
from .stats import bh, seed_of

N_BOOT = 400
ALPHA = 0.05


def _p(est: np.ndarray, draws: np.ndarray) -> np.ndarray:
    """Two-sided p of 'not 0': the estimate against the draws' spread (z = est / sd → the normal tail). Counting the draws
    instead floors p at 2 / (n + 1) — with 400 draws and 48 cells BH could then never go under 0.24 (found 11/29). Draws
    that never move say nothing (p = 1) — with them read as certain, 7.2 % of rows · columns were flagged with nothing planted."""
    import warnings
    from scipy.stats import norm
    with np.errstate(all="ignore"), warnings.catch_warnings():  # (S7-84b §2: one draw — 'Degrees of freedom <= 0' is a warning, not an FP error)
        warnings.simplefilter("ignore", RuntimeWarning)
        sd = np.nanstd(draws, axis=0, ddof=1)
        z = np.where(sd > 0, np.abs(est) / sd, 0.0)  # (draws that never move — e.g. a cell of all 0 — tell nothing: p = 1)
    return 2 * norm.sf(z)


def split(cells: dict[tuple[str, str], list[int]], stamp: str, n_boot: int = N_BOOT, alpha: float = ALPHA) -> dict:
    """cells: (eq, model) → each read roll's 0 / 1 (found or not). → {rows: {eq: {...}}, cols: {model: {...}}, cells: {...}}."""
    eqs = sorted({e for e, _ in cells})
    models = sorted({m for _, m in cells})
    val = {k: v for k, v in cells.items() if len(v) >= MIN_READ}
    M = np.full((len(eqs), len(models)), np.nan)
    for (e, m), v in val.items():
        M[eqs.index(e), models.index(m)] = float(np.mean(v))
    pr, pc, P = prune(eqs, models, M)
    kept = [(e, m) for e in pr for m in pc if np.isfinite(P[pr.index(e), pc.index(m)])]
    gs = groups(kept)
    rows: dict[str, dict] = {}
    cols: dict[str, dict] = {}
    cell_out: dict[str, dict] = {}
    rng = np.random.default_rng(seed_of(stamp))
    fam_r, fam_c, fam_x = [], [], []  # (the families for BH: (where, p))
    for gi, g in enumerate(gs):
        ge, gm = sorted(g["eq"]), sorted(g["model"])
        G = np.full((len(ge), len(gm)), np.nan)
        for i, e in enumerate(ge):
            for j, m in enumerate(gm):
                if (e, m) in val and e in pr and m in pc:
                    G[i, j] = float(np.mean(val[(e, m)]))
        ov, re, ce, res = median_polish(G)
        dr, dc, dx = np.zeros((n_boot, len(ge))), np.zeros((n_boot, len(gm))), np.full((n_boot,) + G.shape, np.nan)
        for b in range(n_boot):
            B = np.full(G.shape, np.nan)
            for i, e in enumerate(ge):
                for j, m in enumerate(gm):
                    if np.isfinite(G[i, j]):
                        v = np.asarray(val[(e, m)], float)
                        B[i, j] = float(v[rng.integers(0, len(v), len(v))].mean())
            _, r_, c_, x_ = median_polish(B)
            dr[b], dc[b], dx[b] = r_, c_, x_
        pr_, pc_ = _p(re, dr), _p(ce, dc)
        for i, e in enumerate(ge):
            lo, hi = np.percentile(dr[:, i], [2.5, 97.5])
            rows[e] = {"group": gi, "effect": float(re[i]), "lo": float(lo), "hi": float(hi), "p": float(pr_[i])}
            fam_r.append((e, float(pr_[i])))
        for j, m in enumerate(gm):
            lo, hi = np.percentile(dc[:, j], [2.5, 97.5])
            cols[m] = {"group": gi, "effect": float(ce[j]), "lo": float(lo), "hi": float(hi), "p": float(pc_[j])}
            fam_c.append((m, float(pc_[j])))
        for i, e in enumerate(ge):
            for j, m in enumerate(gm):
                if np.isfinite(G[i, j]):
                    d = dx[:, i, j]
                    lo, hi = np.nanpercentile(d, [2.5, 97.5])
                    p = float(_p(np.array([res[i, j]]), d[np.isfinite(d)][:, None])[0])
                    cell_out[f"{e}|{m}"] = {"group": gi, "left": float(res[i, j]), "lo": float(lo), "hi": float(hi), "p": p}
                    fam_x.append((f"{e}|{m}", p))
    for fam, out in ((fam_r, rows), (fam_c, cols), (fam_x, cell_out)):
        if fam:
            q = bh([p for _, p in fam])
            for (k, _), qq in zip(fam, q, strict=True):
                o = out[k]
                o["q"] = float(qq)
                # (§5-5: the interval leaves 0 AND BH 5 % — a row of near-zero cells sat at [−0.106, 0.0] with a small p:
                #  39 of the 40 flags with nothing planted were such lows)
                o["sig"] = bool(qq < alpha and (o["lo"] > 0 or o["hi"] < 0))
    # the words
    for e in eqs:
        r = rows.get(e)
        mine = [m for (e2, m) in cells if e2 == e]
        if r is None:
            read = [m for m in mine if (e, m) in val]
            why = "one_model" if len(mine) == 1 else "one_model_read" if len(read) <= 1 else "not_joined"
            rows[e] = {"word": "cannot", "why": why, "more": max(0, MIN_READ - max((len(cells[(e, m)]) for m in mine if (e, m) not in val), default=0))}
            continue
        vals = [len(val[(e, m)]) for m in mine if (e, m) in val]
        # (the words speak of MORE of the phenomenon — a lower equipment · cell is not a finding of its own)
        up = bool(r.get("sig")) and r["effect"] > 0
        left = any(cell_out.get(f"{e}|{m}", {}).get("sig") and cell_out[f"{e}|{m}"]["left"] > 0 for m in mine)
        if all(n <= TREND_MAX for n in vals):
            r["word"] = "trend"
        else:
            r["word"] = "both" if up and left else "eq_only" if up else "model_only" if left else "unclear"
    for m in models:
        c = cols.get(m)
        if c is None:
            cols[m] = {"word": "cannot"}
            continue
        c["word"] = "any_eq" if c.get("sig") and c["effect"] > 0 else "unclear"
    return {"rows": rows, "cols": cols, "cells": cell_out, "groups": len(gs), "n_boot": n_boot}
