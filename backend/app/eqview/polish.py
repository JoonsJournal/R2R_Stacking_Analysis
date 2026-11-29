"""Median polish and its preparation (S7_차례1_걸음0 §5-5 · U-156) — moved from the reviewer's survey tool
`docs/v070_review/tools/field_cause_survey.py` (median_polish · prune · separable); its --selftest numbers are test ⑪.

A share matrix (equipment × model, NaN = no value) → overall + equipment effect + model effect + what is left. Before it:
rows · columns with fewer than 2 values are dropped again and again (one cell cannot tell an equipment's effect from
its cell's own), and the rest falls into connected groups (equipment 2+ × model 2+ joined through cells) — each group is
polished on its own (two groups share no baseline)."""
from __future__ import annotations

import numpy as np


def median_polish(M, n_iter: int = 10) -> tuple[float, np.ndarray, np.ndarray, np.ndarray]:
    """Tukey's median polish — robust to empty cells (NaN stays NaN in what is left)."""
    R = np.array(M, dtype=float)
    overall = 0.0
    row = np.zeros(R.shape[0])
    col = np.zeros(R.shape[1])
    with np.errstate(all="ignore"):
        for _ in range(n_iter):
            rm = np.nanmedian(R, axis=1) if R.size else np.zeros(R.shape[0])
            rm = np.where(np.isfinite(rm), rm, 0.0)
            R -= rm[:, None]
            row += rm
            d = float(np.nanmedian(col)) if np.isfinite(col).any() else 0.0
            col -= d
            overall += d
            cm = np.nanmedian(R, axis=0) if R.size else np.zeros(R.shape[1])
            cm = np.where(np.isfinite(cm), cm, 0.0)
            R -= cm[None, :]
            col += cm
            d = float(np.nanmedian(row)) if np.isfinite(row).any() else 0.0
            row -= d
            overall += d
    return overall, row, col, R


def prune(rows: list[str], cols: list[str], M: np.ndarray, need: int = 2) -> tuple[list[str], list[str], np.ndarray]:
    """Drop rows · columns with fewer than `need` values, again and again (the survey tool's prune)."""
    r, c, A = list(rows), list(cols), np.array(M, dtype=float)
    while A.size:
        ok = np.isfinite(A)
        rk, ck = ok.sum(axis=1) >= need, ok.sum(axis=0) >= need
        if rk.all() and ck.all():
            break
        r = [x for x, k in zip(r, rk, strict=True) if k]
        c = [x for x, k in zip(c, ck, strict=True) if k]
        A = A[np.ix_(rk, ck)]
    if not A.size:
        return [], [], np.zeros((0, 0))
    return r, c, A


def groups(cells: list[tuple[str, str]]) -> list[dict]:
    """Cells (eq, model) → the connected groups of equipment 2+ × model 2+ ({eq: set, model: set, cells: n}) — the survey
    tool's `separable`, without its counting (the cells given are the ones with a value)."""
    par: dict = {}

    def find(x):
        while par.setdefault(x, x) != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    for e, p in cells:
        par[find(("e", e))] = find(("p", p))
    comp: dict = {}
    for e, p in cells:
        c = comp.setdefault(find(("e", e)), {"eq": set(), "model": set(), "cells": 0})
        c["eq"].add(e)
        c["model"].add(p)
        c["cells"] += 1
    return [c for c in comp.values() if len(c["eq"]) >= 2 and len(c["model"]) >= 2]
