"""Synthetic rolls for the analyzer (docs/RC6_DESIGN_ROLL_TREND.md 12): a case of rolltrend_cases.py with a size (µm),
layer jitter σ, a layer count and a bar count → the heavy step's roll (bar features + repeat component), as the real
heavy step gives — the same light step and decision run on it."""
from __future__ import annotations

import numpy as np

import rolltrend_cases as rc
from app.rolltrend.features import bar_features
from app.rolltrend.repeat import repeat_component

TRACE_BINS = 40


def roll(cid: str, size: float = 5.0, sigma: float = 1.5, layers: int = 300, nb: int = 20, seed: int = 0, zig: float = 0.3,
         integer: bool = False, gap_min: float = 1.0) -> dict:
    """zig: the design odd/even offset (× size, constant); a case's own odd/even difference (zig) and jitter (jit) are
    evaluated at every layer (× size); C7 gets bars of different layer counts (its _LEN), B6 a 30-minute stop before
    its jump (its condition "정지 기록과 일치")."""
    rc.set_nb(nb)
    c = next(x for x in rc.CASES if x["id"] == cid)
    rng = np.random.default_rng(seed)
    stops = {int(round(rc._at(3))): 30.0} if cid == "B6" else {}
    bars, rels, lays = [], [], []
    for b in range(nb):
        L = int(round(layers * rc._LEN[b % len(rc._LEN)])) if cid == "C7" else layers
        z = np.arange(1, L + 1)
        odd = z % 2 == 1
        u = (z - 1) / (L - 1)
        dx, dy = zip(*[rc.value(c, b, x) for x in u])
        v = np.stack([np.array(dx), np.array(dy)], axis=2) * size
        ex = [rc.extras(c, b, x) for x in u]
        zg = np.array([e[0] for e in ex], float).reshape(L, 2, 4).transpose(0, 2, 1)  # [L × cams × axis]
        jt = np.array([e[1] for e in ex], float).reshape(L, 2, 4).transpose(0, 2, 1)
        sgn = np.where(odd, 1.0, -1.0)[:, None, None]
        v = v + rng.normal(0, 1, (L, 4, 2)) * (sigma + jt * size) + sgn * (zig * size + zg * size / 2)
        if integer:
            v = np.round(v)
        do, de = v[:20][odd[:20]].mean(0), v[:20][~odd[:20]].mean(0)
        rel = v - np.where(odd[:, None, None], do[None], de[None])
        f = bar_features(z, odd, rel, do, de)
        full = np.concatenate([rel[:, :, 0], rel[:, :, 1]], axis=1) + f["D"][None, :]
        edges = np.linspace(0, L, TRACE_BINS + 1).round().astype(int)
        f["trace"] = np.array([(full[a:b_][odd[a:b_]].mean(axis=0) + full[a:b_][~odd[a:b_]].mean(axis=0)) / 2 for a, b_ in zip(edges[:-1], edges[1:], strict=True)]).T
        f["trace_k"] = z[np.clip((edges[:-1] + edges[1:]) // 2, 0, L - 1)]
        f["events"] = []
        mins = int(b * 40 + sum(m for k, m in stops.items() if k <= b))
        bars.append({"uid": f"{cid}-{b}", "label": f"Bar{b + 1}", "n_layers": L, "gap_before_min": (stops.get(b, gap_min)) if b else None,
                     "t0": f"2026-11-0{1 + mins // 1440}T{(mins % 1440) // 60:02d}:{mins % 60:02d}:00", "f": f})
        rels.append(np.concatenate([rel[:, :, 0], rel[:, :, 1]], axis=1))
        lays.append(z)
    k, R = repeat_component(rels, lays)
    return {"roll": cid, "channels": ["FP1", "FP2", "FP3", "FP4"], "xi": rc.XI, "eta": rc.ETA, "a": 1.0, "b": 0.5, "bars": bars,
            "repeat": {"k": k.tolist(), "R": R.T.tolist()}}
