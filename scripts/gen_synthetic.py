"""Synthetic camera data generator (design v0.3 §3.3).

Simulates  FP_i(e, m, n, k) = C_i(e, m) + B_i(e, m, n) + L_i(e, m, n, k) + eps
for 4 equipments × 60 bars × 600 layers and writes one CSV per bar
(9 columns, `EQ01_BAR0001.csv` ...), plus roll_map.csv, maintenance.csv and
synthetic_manifest.json (ground truth for index validation).

L is built from per-layer affine parameters (t, θ, s_x, s_y, γ) on the design
lever arms and projected to the corners (inverse of the §4.2 closed form),
then centred per bar by the per-corner/axis layer median (L has zero median).

Usage:  python scripts/gen_synthetic.py [--raw DIR] [--meta DIR] [--seed N] [--eqview]
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
GENERATOR_VERSION = "0.3.0"
DEFAULT_SEED = 20261029

EQUIPMENTS = ["EQ01", "EQ02", "EQ03", "EQ04"]
N_BARS = 60
N_LAYERS = 600
ROLLS = [("R1", 1, 30), ("R2", 31, 60)]
NOISE_SIGMA_UM = 1.5

C_RANGE_UM = 300.0
# EQ03 camera re-alignment epoch starting at bar 31: per-corner (dx, dy) jump in µm.
# >= 2 corners (>= 4 channels) with |jump| >= 80 µm.
EPOCH_JUMPS = {
    "EQ03": {
        "bar_after": 31,
        "date": "2026-09-15",
        "jump_um": {"FP1": [120.0, -80.0], "FP2": [3.0, -2.0], "FP3": [-95.0, 110.0], "FP4": [-4.0, 5.0]},
    }
}
B_SLOPE_RANGE = (0.1, 0.6)  # µm/bar, roll-progress drift, direction random per equipment
B_ROLL_RESET_MAX = 10.0  # µm, per-channel discontinuity at each new roll
B_JITTER_SIGMA = 2.0  # µm, bar placement jitter

PERIODIC_PERIOD_LAYERS = 31.4  # 314 mm roller / 10 mm layer pitch
PERIODIC_AMP_UM = 3.0

PRIMITIVES = ["tilt", "bow", "waist", "barrel", "zigzag", "parity", "twist", "periodic"]
CASES = ["normal"] + PRIMITIVES + ["mixed"]

# Case probabilities per equipment (equipment fingerprint).
_OTHERS_EQ12 = {c: 0.30 / 9 for c in CASES if c != "normal"}
CASE_PROBS = {
    "EQ01": {"normal": 0.70, **_OTHERS_EQ12},
    "EQ02": {"normal": 0.70, **_OTHERS_EQ12},
    "EQ03": {"normal": 0.25, "tilt": 0.40, "mixed": 0.15, "bow": 0.04, "waist": 0.04,
             "barrel": 0.03, "zigzag": 0.03, "twist": 0.03, "periodic": 0.03},
    "EQ04": {"normal": 0.25, "zigzag": 0.25, "parity": 0.15, "mixed": 0.10, "tilt": 0.05, "bow": 0.04,
             "waist": 0.04, "barrel": 0.04, "twist": 0.04, "periodic": 0.04},
}
# Fixed bars (acceptance criterion: EQ03 › Bar 44 shows tilt+waist).
# Sub-threshold waist episode (pooled-profile validation): a run of consecutive bars in one
# roll/epoch gets an extra waist of 20-30 ppm, below the single-bar detection limit (~44 ppm).
# Drawn from a separate RNG so the main stream (all other bars) is unchanged.
WAIST_EPISODES = {"EQ03": {"bar_from": 46, "bar_to": 55, "amp_ppm": (20.0, 30.0)}}

FORCED = {
    ("EQ03", 44): [("tilt", {"rate_um_per_100": 15.0, "dir_deg": 35.0}),
                   ("waist", {"amp_ppm": 45.0})],
}


def corner_arms(a: float, b: float) -> np.ndarray:
    """Design lever arms p_i (4×2) for FP1..FP4 = TL, TR, BR, BL."""
    return np.array([[-a, b], [a, b], [a, -b], [-a, -b]], dtype=float)


def draw_primitive(rng: np.random.Generator, kind: str) -> dict:
    if kind == "tilt":
        return {"rate_um_per_100": float(rng.uniform(5, 20)), "dir_deg": float(rng.uniform(0, 360))}
    if kind == "bow":
        return {"amp_um": float(rng.uniform(3, 8)), "dir_deg": float(rng.uniform(0, 360))}
    if kind in ("waist", "barrel"):
        return {"amp_ppm": float(rng.uniform(20, 50))}
    if kind == "zigzag":  # even−odd difference drifts linearly by 2-5 µm, centred on 0 (mean stagger 0)
        span = float(rng.uniform(2, 5))
        return {"start_um": -span / 2, "end_um": span / 2, "dir_deg": float(rng.uniform(0, 360))}
    if kind == "parity":  # constant even−odd stagger error (design offset 0 → Parity offset error)
        return {"offset_um": float(rng.uniform(2, 5)), "dir_deg": float(rng.uniform(0, 360))}
    if kind == "twist":
        return {"rate_urad_per_layer": float(rng.uniform(0.5, 2.0) * rng.choice([-1, 1]))}
    if kind == "periodic":
        return {"amp_um": PERIODIC_AMP_UM, "period_layers": PERIODIC_PERIOD_LAYERS,
                "phase_rad": float(rng.uniform(0, 2 * np.pi)), "dir_deg": float(rng.uniform(0, 360))}
    raise ValueError(kind)


def draw_case(rng: np.random.Generator, eq: str) -> tuple[str, list[tuple[str, dict]]]:
    probs = CASE_PROBS[eq]
    names = list(probs)
    p = np.array([probs[c] for c in names])
    case = str(rng.choice(names, p=p / p.sum()))
    if case == "normal":
        return case, []
    if case == "mixed":
        first = "tilt" if eq == "EQ03" else str(rng.choice(PRIMITIVES))
        pool = [k for k in PRIMITIVES if k != first and {k, first} != {"waist", "barrel"}]
        second = str(rng.choice(pool))
        return case, [(first, draw_primitive(rng, first)), (second, draw_primitive(rng, second))]
    return case, [(case, draw_primitive(rng, case))]


def layer_params(components: list[tuple[str, dict]], n_layers: int) -> dict[str, np.ndarray]:
    """Per-layer affine parameters. t in µm; theta, gamma in µrad; s_x, s_y in ppm."""
    k = np.arange(n_layers, dtype=float)  # 0-based layer index
    u = k / (n_layers - 1)
    mid = 1.0 - (2.0 * u - 1.0) ** 2  # 0 at ends, 1 at middle layer
    out = {name: np.zeros(n_layers) for name in ("tx", "ty", "theta", "sx", "sy", "gamma")}
    for kind, p in components:
        d = np.deg2rad(p.get("dir_deg", 0.0))
        dirv = np.array([np.cos(d), np.sin(d)])
        if kind == "tilt":
            mag = p["rate_um_per_100"] / 100.0 * k
        elif kind == "bow":
            mag = p["amp_um"] * mid
        elif kind == "zigzag":
            # even LayerNum (= odd 0-based k) gets +half, odd −half: even − odd along dir_deg
            amp = p["start_um"] + (p["end_um"] - p["start_um"]) * u
            mag = 0.5 * amp * np.where(k % 2 == 1, 1.0, -1.0)
        elif kind == "parity":
            mag = 0.5 * p["offset_um"] * np.where(k % 2 == 1, 1.0, -1.0)
        elif kind == "periodic":
            mag = p["amp_um"] * np.sin(2 * np.pi * k / p["period_layers"] + p["phase_rad"])
        else:
            mag = None
        if mag is not None:
            out["tx"] += mag * dirv[0]
            out["ty"] += mag * dirv[1]
        if kind == "waist":
            out["sx"] -= p["amp_ppm"] * mid
            out["sy"] -= p["amp_ppm"] * mid
        elif kind == "barrel":
            out["sx"] += p["amp_ppm"] * mid
            out["sy"] += p["amp_ppm"] * mid
        elif kind == "twist":
            out["theta"] += p["rate_urad_per_layer"] * k
    return out


def project_to_corners(lp: dict[str, np.ndarray], arms: np.ndarray) -> np.ndarray:
    """d_i = t + E p_i with E = [[s_x, γ−θ], [γ+θ, s_y]]  →  (n_layers, 4, 2) µm."""
    sx, sy = lp["sx"] * 1e-6, lp["sy"] * 1e-6
    th, ga = lp["theta"] * 1e-6, lp["gamma"] * 1e-6
    px, py = arms[:, 0][None, :], arms[:, 1][None, :]
    dx = lp["tx"][:, None] + sx[:, None] * px + (ga - th)[:, None] * py
    dy = lp["ty"][:, None] + (ga + th)[:, None] * px + sy[:, None] * py
    return np.stack([dx, dy], axis=-1)


def generate(raw_dir: Path, meta_dir: Path, seed: int = DEFAULT_SEED,
             n_bars: int = N_BARS, n_layers: int = N_LAYERS) -> dict:
    rng = np.random.default_rng(seed)
    nominal = json.loads((meta_dir / "pattern_nominal" / "synthetic_v0.json").read_text(encoding="utf-8"))
    arms = corner_arms(nominal["a_um"], nominal["b_um"])
    raw_dir.mkdir(parents=True, exist_ok=True)
    for old in raw_dir.glob("EQ*_BAR*.csv"):
        old.unlink()

    rolls = [(r, lo, min(hi, n_bars)) for r, lo, hi in ROLLS if lo <= n_bars]
    episode_rng = np.random.default_rng(seed + 1)
    eq_meta: dict[str, dict] = {}
    bars: list[dict] = []
    fp_all: dict[tuple[str, int], np.ndarray] = {}

    for eq in EQUIPMENTS:
        C0 = rng.uniform(-C_RANGE_UM, C_RANGE_UM, size=(4, 2))
        jump = EPOCH_JUMPS.get(eq)
        C1 = C0 + np.array([jump["jump_um"][f"FP{i + 1}"] for i in range(4)]) if jump else None
        slope_mag = rng.uniform(*B_SLOPE_RANGE)
        slope_dir = rng.uniform(0, 2 * np.pi)
        slope = slope_mag * np.array([np.cos(slope_dir), np.sin(slope_dir)])
        roll_resets = {r: (np.zeros((4, 2)) if j == 0 else rng.uniform(-B_ROLL_RESET_MAX, B_ROLL_RESET_MAX, (4, 2)))
                       for j, (r, _, _) in enumerate(rolls)}
        eq_meta[eq] = {
            "C_epoch0_um": C0.round(3).tolist(),
            "C_epoch1_um": C1.round(3).tolist() if C1 is not None else None,
            "epoch_bar_after": jump["bar_after"] if jump else None,
            "B_slope_um_per_bar": slope.round(4).tolist(),
            "B_roll_reset_um": {r: v.round(3).tolist() for r, v in roll_resets.items()},
        }

        cum_reset = np.zeros((4, 2))
        for n in range(1, n_bars + 1):
            roll_id = next(r for r, lo, hi in rolls if lo <= n <= hi)
            roll_lo = next(lo for r, lo, hi in rolls if r == roll_id)
            if n == roll_lo:
                cum_reset = cum_reset + roll_resets[roll_id]
            C = C1 if (jump and n >= jump["bar_after"]) else C0
            B = slope[None, :] * (n - 1) + cum_reset + rng.normal(0, B_JITTER_SIGMA, (4, 2))

            if (eq, n) in FORCED:
                components = FORCED[(eq, n)]
                case = "mixed"
            else:
                case, components = draw_case(rng, eq)
            episode = WAIST_EPISODES.get(eq)
            in_episode = bool(episode) and episode["bar_from"] <= n <= episode["bar_to"] and (eq, n) not in FORCED
            if in_episode:
                components = [c for c in components if c[0] not in ("waist", "barrel")]
                components.append(("waist", {"amp_ppm": float(episode_rng.uniform(*episode["amp_ppm"]))}))
                case = "waist" if len(components) == 1 else "mixed"
            lp = layer_params(components, n_layers)
            L = project_to_corners(lp, arms)
            L = L - np.median(L, axis=0, keepdims=True)  # centre: per corner/axis layer median = 0
            eps = rng.normal(0, NOISE_SIGMA_UM, L.shape)
            fp = C[None] + B[None] + L + eps
            fp_all[(eq, n)] = fp
            bars.append({
                "equip_id": eq, "bar_id": n, "roll_id": roll_id,
                "epoch": 1 if (jump and n >= jump["bar_after"]) else 0,
                "case": case,
                "components": [{"kind": k_, **p} for k_, p in components],
                "B_um": B.round(3).tolist(),
                "waist_episode": in_episode,
                "disturbances": [],
            })

    # Data-quality disturbances (never on the forced acceptance bar).
    bar_index = {(b["equip_id"], b["bar_id"]): b for b in bars}
    normal_bars = [k for k, b in bar_index.items() if b["case"] == "normal" and k not in FORCED]
    pick = rng.choice(len(normal_bars), size=2, replace=False)
    spike_key, missing_key = normal_bars[pick[0]], normal_bars[pick[1]]
    spike_layer = int(rng.integers(n_layers // 10, n_layers - n_layers // 10)) + 1
    spike_corner = int(rng.integers(0, 4))
    spike_axis = int(rng.integers(0, 2))
    fp_all[spike_key][spike_layer - 1, spike_corner, spike_axis] += 200.0
    bar_index[spike_key]["disturbances"].append({
        "kind": "mark_misdetect", "stacking_num": spike_layer,
        "fp": f"FP{spike_corner + 1}_{'XY'[spike_axis]}", "delta_um": 200.0})
    missing_layers = sorted(int(x) + 1 for x in rng.choice(np.arange(10, n_layers - 10), size=2, replace=False))
    bar_index[missing_key]["disturbances"].append({"kind": "missing_layers", "stacking_num": missing_layers})

    header = ["Stacking_num"] + [f"FP{i}_{ax}" for i in range(1, 5) for ax in "XY"]
    for (eq, n), fp in fp_all.items():
        skip = set()
        if (eq, n) == missing_key:
            skip = set(missing_layers)
        path = raw_dir / f"{eq}_BAR{n:04d}.csv"
        with path.open("w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(header)
            for k in range(n_layers):
                if k + 1 in skip:
                    continue
                w.writerow([k + 1] + [f"{v:.2f}" for v in fp[k].reshape(-1)])

    with (meta_dir / "roll_map.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["equip_id", "roll_id", "bar_from", "bar_to"])
        for eq in EQUIPMENTS:
            for r, lo, hi in rolls:
                w.writerow([eq, r, lo, hi])
    with (meta_dir / "maintenance.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["equip_id", "date", "bar_after", "note"])
        for eq, j in EPOCH_JUMPS.items():
            if j["bar_after"] <= n_bars:
                w.writerow([eq, j["date"], j["bar_after"], "camera re-alignment (synthetic)"])

    manifest = {
        "_comment": "Ground truth for synthetic data. Component params are the pre-centring generative parameters.",
        "generator": "scripts/gen_synthetic.py",
        "generator_version": GENERATOR_VERSION,
        "seed": seed,
        "n_bars_per_equipment": n_bars,
        "n_layers": n_layers,
        "model": "FP_i = C_i(e,m) + B_i(n) + L_i(k) + eps; L from (t, theta, s_x, s_y, gamma) on lever arms, median-centred per bar",
        "noise_sigma_um": NOISE_SIGMA_UM,
        "lever_arms_um": arms.tolist(),
        "case_probs": CASE_PROBS,
        "param_ranges": {
            "tilt": "rate 5-20 µm/100 layers, random direction",
            "bow": "mid-layer amplitude 3-8 µm, random direction",
            "waist": "s_x = s_y = -amp_ppm·(1-(2u-1)²), u = layer/(N-1): mid-layer minus end layers = -amp (20-50 ppm); same definition as index scale_profile_ppm",
            "barrel": "s_x = s_y = +amp_ppm·(1-(2u-1)²): mid-layer minus end layers = +amp (20-50 ppm)",
            "zigzag": "even−odd difference drifting linearly −span/2 → +span/2 (span 2-5 µm, mean 0) over the stack, random direction; Zigzag = (end−start)/(N−1)·100 µm/100층",
            "parity": "constant even−odd difference 2-5 µm (±offset/2), random direction; design offset 0 → Parity offset error",
            "twist": "theta rate ±0.5-2 µrad/layer",
            "periodic": f"{PERIODIC_AMP_UM} µm sine, period {PERIODIC_PERIOD_LAYERS} layers (314 mm / 10 mm)",
            "mixed": "two primitives combined (EQ03: tilt + one other)",
            "C": f"U(±{C_RANGE_UM}) µm per equipment/corner/axis",
            "B": f"linear drift {B_SLOPE_RANGE} µm/bar + per-roll reset U(±{B_ROLL_RESET_MAX}) + jitter σ={B_JITTER_SIGMA}",
        },
        "epoch_jumps": EPOCH_JUMPS,
        "waist_episodes": WAIST_EPISODES,
        "acceptance_bars": [{"equip_id": eq, "bar_id": n, "components": [{"kind": k_, **p} for k_, p in comps]}
                            for (eq, n), comps in FORCED.items()],
        "rolls": [{"roll_id": r, "bar_from": lo, "bar_to": hi} for r, lo, hi in rolls],
        "equipments": eq_meta,
        "bars": bars,
    }
    old = meta_dir / "synthetic_manifest.json"
    if old.exists():  # (review S7-21: the equipment-view plan (--eqview) is kept when the bars are made again)
        try:
            kept = json.loads(old.read_text(encoding="utf-8")).get("eqview")
        except ValueError:
            kept = None
        if kept is not None:
            manifest["eqview"] = kept
    old.write_text(json.dumps(manifest, indent=1, ensure_ascii=False), encoding="utf-8")
    return manifest


# ── 7단계 차례 1 (S7_차례1_걸음0 §3): the equipment-view plan — no files. The raw CSVs carry no product model (9 columns ·
# EQ··_BAR····), so the maps' independently computed answers are planned here and recorded in the manifest: each cell's
# roll count (an empty cell · 1 ~ 2 · 3 ~ 4 · 5 or more · one past 30, on purpose), each phenomenon's base share + an
# equipment effect + a model effect + a combination-specific effect (shares), and each roll's truth drawn from the seed.
# The layer values for such a roll come from the tests' scenes (tests/rolltrend_synth) — no new generator.
EQVIEW_PHENOMENA = ("settle", "radius", "sway", "cam_noise", "jig", "cam_flip", "cam_step")
EQVIEW_EFFECTS = {"base": 0.10, "eq": {"EQ01": {"settle": 0.40}}, "model": {"M02": {"radius": 0.30}},
                  "combo": {"EQ03|M04": {"jig": 0.60}}}  # (tests ④ ⑤: +40 %p one equipment · +30 %p one model · +60 %p one cell)
EQVIEW_SIZES = (0, 1, 2, 3, 4, 5, 8, 12)  # (the cells' roll counts, drawn; one cell is set past 30 — §1-4's cap)


def eqview_plan(seed: int = DEFAULT_SEED, n_eq: int = 8, n_model: int = 6, bars_per_roll: int = 12,
                effects: dict | None = None, cell_rolls: dict[str, int] | None = None) -> dict:
    """The plan of the equipment view's synthetic answer (pure — the same seed, the same plan)."""
    rng = np.random.default_rng(seed)
    eff = effects or EQVIEW_EFFECTS
    eqs = [f"EQ{i + 1:02d}" for i in range(n_eq)]
    models = [f"M{i + 1:02d}" for i in range(n_model)]
    cells = dict(cell_rolls or {})
    if not cells:
        for e in eqs:
            for m in models:
                cells[f"{e}|{m}"] = int(rng.choice(EQVIEW_SIZES))
        for k in ("EQ01|M01", "EQ01|M02", "EQ03|M04", "EQ02|M02"):  # (the planted ones have enough rolls to be read)
            cells[k] = max(cells[k], 8)
        cells["EQ02|M01"] = 33  # (past the cap of 30)
        cells["EQ04|M03"] = 0  # (an empty cell)

    def share(e: str, m: str, ph: str) -> float:
        p = eff["base"] + eff["eq"].get(e, {}).get(ph, 0.0) + eff["model"].get(m, {}).get(ph, 0.0) + eff["combo"].get(f"{e}|{m}", {}).get(ph, 0.0)
        return float(min(1.0, max(0.0, p)))
    rolls = []
    for key, n in cells.items():
        e, m = key.split("|")
        for i in range(n):
            rolls.append({"eq": e, "model": m, "roll": f"R{e[2:]}{m[1:]}{i:03d}",
                          "truth": {ph: bool(rng.random() < share(e, m, ph)) for ph in EQVIEW_PHENOMENA}})
    return {"version": 1, "seed": seed, "eqs": eqs, "models": models, "bars_per_roll": bars_per_roll, "effects": eff,
            "cells": cells, "share": {f"{e}|{m}|{ph}": share(e, m, ph) for e in eqs for m in models for ph in EQVIEW_PHENOMENA}, "rolls": rolls}


def write_eqview(meta_dir: Path, seed: int) -> dict:
    """--eqview: the plan into synthetic_manifest.json's `eqview` (the rest of the manifest as it is · no other file)."""
    f = meta_dir / "synthetic_manifest.json"
    m = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
    m["eqview"] = eqview_plan(seed)
    meta_dir.mkdir(parents=True, exist_ok=True)
    f.write_text(json.dumps(m, indent=1, ensure_ascii=False), encoding="utf-8")
    return m["eqview"]


def main() -> None:
    for s in (sys.stdout, sys.stderr):  # a cp1252/cp949 console must not crash on Korean or symbols
        s.reconfigure(errors="backslashreplace")
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--raw", type=Path, default=ROOT / "data" / "raw")
    ap.add_argument("--meta", type=Path, default=ROOT / "data" / "meta")
    ap.add_argument("--seed", type=int, default=DEFAULT_SEED)
    ap.add_argument("--eqview", action="store_true", help="the equipment view's plan into the manifest only (no CSV)")
    args = ap.parse_args()
    if args.eqview:
        p = write_eqview(args.meta, args.seed)
        print(f"eqview plan: {len(p['rolls'])} rolls in {sum(1 for v in p['cells'].values() if v)} cells → {args.meta / 'synthetic_manifest.json'}")
        return
    m = generate(args.raw, args.meta, args.seed)
    from collections import Counter
    counts = Counter((b["equip_id"], b["case"]) for b in m["bars"])
    print(f"wrote {len(m['bars'])} bars to {args.raw}")
    for eq in EQUIPMENTS:
        print(" ", eq, {c: counts[(eq, c)] for c in CASES if counts[(eq, c)]})


if __name__ == "__main__":
    main()
