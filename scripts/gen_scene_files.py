"""Scenes → files (rc7 ② · 검토 S7-160 §4-1): the cause-analysis test scenes (backend/tests/rolltrend_cases.py SCENES) written
as real StackerLayerData *_FPValue files, so a scratch copy carries them and the screen checks (cam_card · fp_guide · lang_card ·
cam_grid · anim_turn) run on a camera turned 90° · 180° · mirrored · not to be told apart.

Each scene → one equipment named after it (X16 → SCX16), one product, one day per scene roll (bar numbers restart at 1 every
day = a new roll, D1 §5). The layer values are the scene's own (rolltrend_synth.scene_rolls → bars' layers.v, FP1 ~ FP4 ×
X · Y) — no new shape model; to them: a camera offset per equipment (the camera centre is not at its design place) and the
design even-layer offset (−1100 µm in X), as gen_stacker_like.py. Times: a bar every 40 min from 06:00, 1.5 s a layer.

rc9 (검토 S8-13a §5 · S8-13b §2-2 · 걸음 0 사행 셈 §3): X23 · X24 (meander 38.4 · 3.4) · X25 (1,200 layers) · X26 (210 bars) · X27 (no usable bar) ·
X33 (검토 S8-21 §4 ② — X33A · X33B · X33C: one model on three equipments for the cards' compare row).
Usage (backend's python — the scenes import app.*):
  cd backend && env -u VIRTUAL_ENV uv run python ../scripts/gen_scene_files.py --out DIR [--scenes X16,X17,X20,X21,X22] [--seed N]
Then load DIR's zips into a scratch copy (POST /load · new_dataset_name). Ground truth: DIR/scene_files_manifest.json
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "backend" / "tests"), str(ROOT / "scripts")]

import gen_stacker_like as G  # noqa: E402  (render · csv_name · zip_name · _zip — the real format)
import rolltrend_cases as rc  # noqa: E402
import rolltrend_synth as sy  # noqa: E402

DEFAULT_SCENES = ("X16", "X17", "X20", "X21", "X22")
PRODUCT = "CL05A405MA5EU9B"
DAY0 = datetime(2026, 11, 2)
BAR_GAP_MIN = 40
C_RANGE_UM = 300.0


def write(out: Path, scenes=DEFAULT_SCENES, seed: int = 20261210, size: float = 10.0) -> dict:
    out = Path(out)
    (out / "upload").mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed)
    man = {"version": 1, "seed": seed, "size_um": size, "product": PRODUCT, "scenes": []}
    for sid in scenes:
        eq = f"SC{sid}"
        cam = rng.uniform(-C_RANGE_UM, C_RANGE_UM, (4, 2))  # (FP1 ~ FP4 × X · Y — this equipment's camera centres)
        rolls = sy.scene_rolls(sid, size=size, seed=seed % 1000)
        days = []
        for r, roll in enumerate(rolls):
            day = DAY0 + timedelta(days=r)
            members = []
            t = day + timedelta(hours=6)
            for b, bar in enumerate(roll["bars"]):
                keep = rc.SCENES[sid].get("file_layers")  # (X27: the bar ends early — the engine's too_short)
                lay = np.asarray(bar["layers"]["layer"])[:keep]
                v = np.asarray(bar["layers"]["v"], float)[:keep]  # [layers × FP1..FP4 × X · Y]
                fp = v + cam[None] + np.where((lay % 2 == 0)[:, None, None], np.array([G.DESIGN_EVEN_DX, 0.0]), 0.0)
                times = [t + timedelta(seconds=G.LAYER_S * (k + 1)) for k in range(len(lay))]
                members.append((G.csv_name(eq, PRODUCT, t, b + 1), G.render([(lay, fp, times)], rng)))
                t += timedelta(minutes=min(BAR_GAP_MIN, max(6, 1200 // len(roll['bars']))))  # (X26's 210 bars: a roll in one day — 40 min each ran into the next rolls)
            zname = G.zip_name(eq, PRODUCT, day)
            (out / "upload" / zname).write_bytes(G._zip(dict(members)))
            days.append({"day": day.date().isoformat(), "zip": zname, "bars": len(members)})
        sc = rc.SCENES[sid]
        man["scenes"].append({"scene": sid, "equip": eq, "name": sc["name"], "expect": {k: v for k, v in sc["expect"].items() if isinstance(v, (str, int, float, dict))},
                              "camera_offset_um": cam.round(3).tolist(), "rolls": days})
    (out / "scene_files_manifest.json").write_text(json.dumps(man, indent=1, ensure_ascii=False), encoding="utf-8")
    return man


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--scenes", default=",".join(DEFAULT_SCENES))
    ap.add_argument("--seed", type=int, default=20261210)
    a = ap.parse_args()
    want = [x.strip() for x in a.scenes.split(",") if x.strip()]
    want = [y for x in want for y in (("X33A", "X33B", "X33C") if x == "X33" else (x,))]  # (검토 S8-21 §4 ②: X33 = one model on three equipments)
    m = write(a.out, tuple(want), a.seed)
    for s in m["scenes"]:
        print(f"{s['equip']}: {len(s['rolls'])} rolls · {sum(d['bars'] for d in s['rolls'])} bars — {s['name']}")
    print(f"→ {a.out / 'upload'}")


if __name__ == "__main__":
    main()
