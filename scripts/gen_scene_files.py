"""Scenes → files (rc7 ② · 검토 S7-160 §4-1): the cause-analysis test scenes (backend/tests/rolltrend_cases.py SCENES) written
as real StackerLayerData *_FPValue files, so a scratch copy carries them and the screen checks (cam_card · fp_guide · lang_card ·
cam_grid · anim_turn) run on a camera turned 90° · 180° · mirrored · not to be told apart.

Each scene → one equipment named after it (X16 → SCX16), one product, one day per scene roll (bar numbers restart at 1 every
day = a new roll, D1 §5). The layer values are the scene's own (rolltrend_synth.scene_rolls → bars' layers.v, FP1 ~ FP4 ×
X · Y) — no new shape model; to them: a camera offset per equipment (the camera centre is not at its design place) and the
design even-layer offset (−1100 µm in X), as gen_stacker_like.py. Times: a bar every 40 min from 06:00, 1.5 s a layer.

rc9 (검토 S8-13a §5 · S8-13b §2-2 · 걸음 0 사행 셈 §3): X23 · X24 (meander 38.4 · 3.4) · X25 (1,200 layers) · X26 (210 bars) · X27 (no usable bar) ·
X33 (검토 S8-21 §4 ② — X33A · X33B · X33C: one model on three equipments for the cards' compare row).
rc10 (검토 S8-27c ②): --db X34 — the scene as DB rows (log.BarsData columns: margins · grades · limits as the company system
writes them, seed_mssql.company_margins) → DIR/db/db_rows.parquet + dataset.json: put the folder into a scratch copy's datasets and
POST /datasets/{id}/rebuild (the load's own steps, no DB). The zip scenes above are not touched (their bytes stay the same).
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
import seed_mssql as sm  # noqa: E402  (company_margins — the margins · grades as the company system computes them)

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


DB_MODEL = "CM-MIRROR"
DB_DESIGN = {"L_MARGIN": 120, "W_MARGIN": 100}  # (µm · L ≠ W: a 90° camera moves grades, 180° none — whatif_m1_check ① ②)
DB_LIMITS = {"A": 85.0, "B": 83.0, "C": 81.5}  # (near this scene's margins: the grades differ bar to bar)
DB_AB_STACK_X = 1100  # (X stacking — the values already corrected: no even-layer offset in the rows)


def write_db(out: Path, sid: str = "X34", seed: int = 20261210, size: float = 10.0) -> dict:
    """검토 S8-27c ②: one scene as DB rows (log.BarsData: margins · grades · limits) → out/db/{db_rows.parquet, dataset.json}.
    The layer values are the scene's own (as write()); a camera offset per equipment; X stacking (AB_STACK_X — already
    corrected). Margins and grades: seed_mssql.company_margins (the company system's rule, written on its own)."""
    import hashlib

    import pandas as pd
    from barshape.dbsource import schema
    out = Path(out) / "db"
    out.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(seed)
    eq = f"SC{sid}"
    cam = rng.uniform(-C_RANGE_UM, C_RANGE_UM, (4, 2))
    rows, idx, days = [], 0, []
    for r, roll in enumerate(sy.scene_rolls(sid, size=size, seed=seed % 1000)):
        day = DAY0 + timedelta(days=r)
        t = day + timedelta(hours=6)
        code = f"MR{r + 1:02d}"
        for b, bar in enumerate(roll["bars"]):
            lay = np.asarray(bar["layers"]["layer"])
            fp = np.asarray(bar["layers"]["v"], float) + cam[None]  # [layers × FP1..FP4 × X · Y]
            bar_rows = []
            for k, ln in enumerate(lay):
                idx += 1
                row = {"BarsDataIndex": idx, "EquipmentId": 34, "EquipmentName": eq, "Model": DB_MODEL, "Time": t + timedelta(seconds=G.LAYER_S * k),
                       "OccurredAtUtc": t + timedelta(seconds=G.LAYER_S * k, minutes=5), "Roll": code, "BAR_NO": b + 1, "LAYER_NO": int(ln),
                       "LAYER_NAME": "true" if ln % 2 else "false", "FIRST_LAYER": int(ln == 1), "TOTAL_LAYER": len(lay), "SAME_LAYER": 0,
                       "AB_STACK_X": DB_AB_STACK_X, "AB_STACK_Y": 0, **DB_DESIGN, **DB_LIMITS}
                for ch in range(1, 7):
                    on = ch <= 4
                    row[f"FP{ch}_DX"] = int(round(float(fp[k, ch - 1, 0]))) if on else 0
                    row[f"FP{ch}_DY"] = int(round(float(fp[k, ch - 1, 1]))) if on else 0
                    row[f"FP{ch}_ENABLE"] = int(on)
                bar_rows.append(row)
            sm.company_margins(bar_rows, "X")
            rows += bar_rows
            t += timedelta(minutes=BAR_GAP_MIN)
        days.append({"day": day.date().isoformat(), "roll": code, "bars": len(roll["bars"])})
    keys = {c.name: c.key for c in schema.TABLE if c.key and c.key not in schema.OPTIONAL}
    df = pd.DataFrame(rows)[list(keys)].rename(columns=keys)
    for c in df:
        if c.endswith("_enable") or c == "first_layer":
            df[c] = df[c].astype(bool)
    for c in ("grade_a", "grade_b", "grade_c", *[f"{lw}_margin{i}" for i in range(1, 7) for lw in ("l", "w")]):
        df[c] = df[c].astype(float)
    df.to_parquet(out / "db_rows.parquet", index=False)
    ds_id = hashlib.sha1(f"scene-db-{sid}-{seed}".encode()).hexdigest()[:10]
    t0, t1 = df["time"].min(), df["time"].max()
    info = {"id": ds_id, "name": f"장면 {sid} — 거울 롤(DB 꼴 · 마진)", "format": "mssql_barsdata_v1", "created": t0.isoformat(timespec="seconds"),
            "updated": t1.isoformat(timespec="seconds"), "files": [], "schema_version": 3, "n_bars": 0, "period": [t0.isoformat(), t1.isoformat()],
            "source": "db", "site": "scene", "tz": "Asia/Seoul", "needs_reload": False,
            "uploads": [{"at": t1.isoformat(timespec="seconds"), "n_files": 0, "n_new": 0, "source": "db", "rows": len(df),
                         "filter": {"from": f"{t0.date()}T00:00:00", "to": f"{t1.date()}T23:59:59", "equips": [], "models": [], "boundary": "time"}}],
            "storage": 3}
    (out / "dataset.json").write_text(json.dumps(info, indent=1, ensure_ascii=False), encoding="utf-8")
    g = df.groupby(["roll", "bar_no"])
    man = {"version": 1, "seed": seed, "size_um": size, "scene": sid, "equip": eq, "model": DB_MODEL, "dataset_id": ds_id, "rows": len(df),
           "design_um": DB_DESIGN, "grade_limits": DB_LIMITS, "camera_offset_um": cam.round(3).tolist(), "rolls": days,
           "bar_margin": {"min": int(g["margin"].last().min()), "max": int(g["margin"].last().max())},
           "bar_grade": {str(k): int(v) for k, v in g["grade"].last().value_counts().sort_index().items()}}
    (out / "scene_db_manifest.json").write_text(json.dumps(man, indent=1, ensure_ascii=False), encoding="utf-8")
    return man


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--scenes", default=",".join(DEFAULT_SCENES))
    ap.add_argument("--seed", type=int, default=20261210)
    ap.add_argument("--db", default="", help="a scene written as DB rows (X34) instead of zips — 검토 S8-27c ②")
    a = ap.parse_args()
    if a.db:
        m = write_db(a.out, a.db, a.seed)
        print(f"{m['equip']}: {len(m['rolls'])} rolls · {m['rows']} rows · margin {m['bar_margin']} · grades {m['bar_grade']} → {a.out / 'db'} ({m['dataset_id']})")
        return
    want = [x.strip() for x in a.scenes.split(",") if x.strip()]
    want = [y for x in want for y in (("X33A", "X33B", "X33C") if x == "X33" else (x,))]  # (검토 S8-21 §4 ②: X33 = one model on three equipments)
    m = write(a.out, tuple(want), a.seed)
    for s in m["scenes"]:
        print(f"{s['equip']}: {len(s['rolls'])} rolls · {sum(d['bars'] for d in s['rolls'])} bars — {s['name']}")
    print(f"→ {a.out / 'upload'}")


if __name__ == "__main__":
    main()
