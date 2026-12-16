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
         integer: bool = False, gap_min: float = 1.0, mix: str | None = None, out: list[tuple[int, str]] | None = None,
         ng: int = 0, vary_len: bool = False) -> dict:
    """zig: the design odd/even offset (× size, constant); a case's own odd/even difference (zig) and jitter (jit) are
    evaluated at every layer (× size); C7 gets bars of different layer counts (its _LEN), B6 a 30-minute stop before
    its jump (its condition "정지 기록과 일치").
    검토 R3-2 (12 의 섞음): mix = a second case added (both shapes, both sizes); out = outlier bars [(bar, "start" |
    "slope")] — a start jump of 15 µm, or a growth of 10 µm inside that bar; ng = that many junk bars (a random
    walk, as a broken bar), at the end of the roll's middle; vary_len = every bar 60 ~ 100 % of the layers."""
    rc.set_nb(nb)
    c = next(x for x in rc.CASES if x["id"] == cid)
    c2 = next(x for x in rc.CASES if x["id"] == mix) if mix else None
    rng = np.random.default_rng(seed)
    stops = {int(round(rc._at(3))): 30.0} if "B6" in (cid, mix) else {}
    outs = dict(out or [])
    junk = set(range(nb // 2, nb // 2 + ng))
    bars, rels, lays = [], [], []
    for b in range(nb):
        L = int(round(layers * rc._LEN[b % len(rc._LEN)])) if cid == "C7" else int(round(layers * rng.uniform(0.6, 1.0))) if vary_len else layers
        z = np.arange(1, L + 1)
        odd = z % 2 == 1
        u = (z - 1) / (L - 1)
        dx, dy = zip(*[rc.value(c, b, x) for x in u])
        v = np.stack([np.array(dx), np.array(dy)], axis=2) * size
        if c2 is not None:
            dx2, dy2 = zip(*[rc.value(c2, b, x) for x in u])
            v = v + np.stack([np.array(dx2), np.array(dy2)], axis=2) * size
        if outs.get(b) == "start":  # (absolute sizes: an outlier bar is there even on a roll without a trend)
            v = v + 15.0 * np.array([1.0, 1.0])[None, None, :]
        elif outs.get(b) == "slope":
            v = v + 10.0 * u[:, None, None] * np.array([1.0, 0.0])[None, None, :]
        if b in junk:
            v = v + np.cumsum(rng.normal(0, 0.3 * size, (L, 4, 2)), axis=0)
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
    return {"roll": cid, "channels": ["FP1", "FP2", "FP3", "FP4"], "xi": rc.XI, "eta": rc.ETA, "a": 50000.0, "b": 50000.0, "bars": bars,  # (검토 R4-4: company-scale lever arms — a = b keeps P58)
            "repeat": {"k": k.tolist(), "R": R.T.tolist()}}


def scene_rolls(sid: str, size: float = 5.0, sigma: float = 1.5, seed: int = 0, n_rolls: int | None = None) -> list[dict]:
    """RC6 6 (원인 분석 10장): a multi-roll scene of rolltrend_cases.SCENES → one heavy-step roll per roll, in time order:
    the rolls follow each other (an hour apart), a scene's stops come before their bars (gap_before_min), each roll's
    jitter multipliers per signal (DX 4 + DY 4) and its model (X10 · X11)."""
    sc = rc.SCENES[sid]
    rc.set_nb(sc["nb"])
    rng = np.random.default_rng(seed)
    nb, layers = sc["nb"], sc["layers"]
    out = []
    t_roll = 0
    for r in range(n_rolls or sc["n_rolls"]):
        stops = dict(sc["stops"].get(r, []))
        jm = np.array(rc.scene_jitter(sid, r), float)  # [8]
        jit = np.stack([jm[:4], jm[4:]], axis=1)  # [cam × axis]
        bars, rels, lays = [], [], []
        mins = t_roll
        for b in range(nb):
            mins += stops.get(b, 0) + (40 if b else 0)
            z = np.arange(1, layers + 1)
            odd = z % 2 == 1
            u = (z - 1) / (layers - 1)
            dx, dy = zip(*[rc.scene_value(sid, r, b, x) for x in u])
            v = np.stack([np.array(dx), np.array(dy)], axis=2) * size
            sgn = np.where(odd, 1.0, -1.0)[:, None, None]
            v = v + rng.normal(0, 1, (layers, 4, 2)) * sigma * jit[None] + sgn * 0.3 * size
            if sc.get("parity_grow"):  # (X28: the parity split grows inside the bar — Y only)
                v[:, :, 1] += (sgn[:, :, 0] * sc["parity_grow"] * size * u[:, None])
            if sc.get("parity_step"):  # (X32: the parity split jumps at the bar's middle — Y only)
                v[:, :, 1] += (sgn[:, :, 0] * sc["parity_step"] * size * (u[:, None] >= 0.5))
            do, de = v[:20][odd[:20]].mean(0), v[:20][~odd[:20]].mean(0)
            rel = v - np.where(odd[:, None, None], do[None], de[None])
            f = bar_features(z, odd, rel, do, de)
            full = np.concatenate([rel[:, :, 0], rel[:, :, 1]], axis=1) + f["D"][None, :]
            edges = np.linspace(0, layers, TRACE_BINS + 1).round().astype(int)
            f["trace"] = np.array([(full[a:b_][odd[a:b_]].mean(axis=0) + full[a:b_][~odd[a:b_]].mean(axis=0)) / 2 for a, b_ in zip(edges[:-1], edges[1:], strict=True)]).T
            f["trace_k"] = z[np.clip((edges[:-1] + edges[1:]) // 2, 0, layers - 1)]
            f["events"] = []
            day, m = divmod(int(mins), 1440)
            bars.append({"uid": f"{sid}-r{r}-b{b}", "label": f"Bar{b + 1}", "n_layers": layers, "gap_before_min": (stops.get(b, 1.0)) if b else None,
                         "t0": f"2026-11-{1 + day:02d}T{m // 60:02d}:{m % 60:02d}:00", "f": f,
                         "layers": {"layer": z.tolist(), "odd": odd.tolist(), "v": v.round(3).tolist()}})  # (the layer values, as fp-layers gives them — 6.3 · 6.4)
            rels.append(np.concatenate([rel[:, :, 0], rel[:, :, 1]], axis=1))
            lays.append(z)
        t_roll = mins + 60
        k, R = repeat_component(rels, lays)
        out.append({"roll": f"{sid}-R{r + 1}", "model": (sc["models"] or [None] * 99)[r], "channels": ["FP1", "FP2", "FP3", "FP4"], "xi": rc.XI, "eta": rc.ETA,
                    "a": 50000.0, "b": 50000.0, "bars": bars, "repeat": {"k": k.tolist(), "R": R.T.tolist()}})
    return out
