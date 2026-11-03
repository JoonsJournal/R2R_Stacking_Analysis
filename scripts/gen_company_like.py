"""Synthetic files in the exact byte format seen on the company PC (2026-11-02, D1 §2) — no real values.

Format (company files, confirmed):
- period zips StackerLayerData_{EQUIP}_{PRODUCT}_{YYYYMMDD}_{YYYYMMDD}_FPValue.zip (periods may overlap,
  the same bar then sits identically in two zips) and single-date zips …_{YYYYMMDD}_FPValue.zip
- zip members named StackerLayerData_{EQUIP}_{PRODUCT}_{YYYY-MM-DD HH:MM:SS}_Bar{N}_FPValue.csv (colon
  time: not a valid Windows file name — the members must be read from memory)
- header LayerNumber,LayerGrade,FP1_DX…FP6_DY,StackTime; files start with TWO UTF-8 BOMs (first 16
  bytes ef bb bf ef bb bf 4c 61 79 65 72 4e 75 6d 62 65), some with one or none
- CRLF, newest layer first, StackTime (%Y-%m-%d %H:%M:%S) on every row, a ",,,…" row at the end,
  FP5/FP6 = 0, cameras FP1=TL FP2=BL FP3=TR FP4=BR, even layers shifted by −1100 µm in X

Traps: restart once / twice, a 398-layer bar, a bar with even offset −1097 (Parity +3 µm), a broken
csv, a non-csv member, the overlapping day's bars in two zips, one file whose data rows carry an
extra trailing comma (more fields than the header).

Usage: python scripts/gen_company_like.py [--out tests/fixtures/company_like] [--seed N]
Ground truth: OUT/company_like_manifest.json. The output is git-ignored (zip / StackerLayerData_*).
"""

from __future__ import annotations

import argparse
import importlib.util
import io
import json
import shutil
import sys
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
GENERATOR_VERSION = "0.2.0"
DEFAULT_SEED = 20261102
DEFAULT_OUT = ROOT / "tests" / "fixtures" / "company_like"

BOM = b"\xef\xbb\xbf"
FIRST16_BOM2 = bytes.fromhex("efbbbfefbbbf4c617965724e756d6265")  # measured on the company PC
HEADER = ("LayerNumber,LayerGrade,FP1_DX,FP1_DY,FP2_DX,FP2_DY,FP3_DX,FP3_DY,FP4_DX,FP4_DY,"
          "FP5_DX,FP5_DY,FP6_DX,FP6_DY,StackTime")
N_LAYERS = 400
LAYER_S = 1.5
NOISE_SIGMA_UM = 1.0
A_UM = B_UM = 5000.0
DESIGN_EVEN_DX = -1100.0
FILE_FROM_CANON = [0, 3, 1, 2]  # file FP1..FP4 = TL, BL, TR, BR ← canonical TL, TR, BR, BL
C_RANGE_UM = 300.0

EQ_A, PROD_A = "3E18", "CL05A405MA5EU9B"
EQ_B, PROD_B = "3E19", "CL10B106KP8NNNC"
DAYS_A = [datetime(2026, 10, 21), datetime(2026, 10, 22), datetime(2026, 10, 23)]
DAY_B = datetime(2026, 10, 22)
BLOCKS_A = [(8, 0), (10, 46)]  # (hour, minute) of each 6-bar block per day — 90+ min stop between
BLOCKS_B = [(8, 0), (10, 18)]  # 4 bars each
BAR_GAP_S = 12 * 60 + 38


def load_gen():
    spec = importlib.util.spec_from_file_location("gen_synthetic", ROOT / "scripts" / "gen_synthetic.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def csv_name(equip: str, product: str, ts: datetime, bar: int) -> str:
    return f"StackerLayerData_{equip}_{product}_{ts:%Y-%m-%d %H:%M:%S}_Bar{bar}_FPValue.csv"


def zip_name(equip: str, product: str, d0: datetime, d1: datetime | None = None) -> str:
    period = f"{d0:%Y%m%d}" + (f"_{d1:%Y%m%d}" if d1 else "")
    return f"StackerLayerData_{equip}_{product}_{period}_FPValue.zip"


def render(attempts, rng, n_bom: int = 2, trailing_comma: bool = False) -> bytes:
    """attempts: [(layer numbers, fp (n, 4, 2) in file order FP1..FP4, times)] in stacking order."""
    tail = "," if trailing_comma else ""
    rows = []
    for lay, fp, times in attempts:
        for k, v, t in zip(lay, fp, times):
            vals = ",".join(f"{x:.2f}" for x in v.reshape(-1))
            rows.append(f"{k},{'ABCD'[rng.integers(4)]},{vals},0,0,0,0,{t:%Y-%m-%d %H:%M:%S}{tail}")
    text = "\r\n".join([HEADER, *rows[::-1], "," * 14]) + "\r\n"
    return BOM * n_bom + text.encode("utf-8")


def generate(out: Path = DEFAULT_OUT, seed: int = DEFAULT_SEED) -> dict:
    gen = load_gen()
    rng = np.random.default_rng(seed)
    arms = gen.corner_arms(A_UM, B_UM)
    out = Path(out)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    cams = {EQ_A: rng.uniform(-C_RANGE_UM, C_RANGE_UM, (4, 2)), EQ_B: rng.uniform(-C_RANGE_UM, C_RANGE_UM, (4, 2))}
    bars: list[dict] = []
    files: dict[tuple[str, str], bytes] = {}  # (equip, csv name) → bytes

    def make_bar(equip, product, day, bar, start, *, runs=(N_LAYERS,), even=(DESIGN_EVEN_DX, 0.0), n_bom=2,
                 trailing_comma=False):
        case, comps = gen.draw_case(rng, "EQ02")
        n_layers = runs[-1]
        lp = gen.layer_params(comps, n_layers)
        L = gen.project_to_corners(lp, arms)
        L = L - np.median(L, axis=0, keepdims=True)
        even_v = np.array(even)
        attempts, t = [], start
        for nl in runs:
            lay = np.arange(1, nl + 1)
            fp = L[:nl][:, FILE_FROM_CANON] + cams[equip][None]
            fp = fp + np.where((lay % 2 == 0)[:, None], even_v, 0.0)[:, None, :]
            fp = fp + rng.normal(0, NOISE_SIGMA_UM, fp.shape)
            times = [t + timedelta(seconds=int(LAYER_S * k)) for k in range(nl)]
            attempts.append((lay, fp, times))
            t = times[-1] + timedelta(seconds=30)
        name = csv_name(equip, product, start, bar)
        files[(equip, name)] = render(attempts, rng, n_bom=n_bom, trailing_comma=trailing_comma)
        bars.append({"equip": equip, "product": product, "day": day.date().isoformat(), "bar": bar, "file": name,
                     "start": start.isoformat(), "case": case, "runs": list(runs), "n_layers": runs[-1],
                     "parity_error_um": (even_v - np.array([DESIGN_EVEN_DX, 0.0])).round(3).tolist(),
                     "n_bom": n_bom, "trailing_comma": trailing_comma})

    for di, day in enumerate(DAYS_A):
        n = 0
        for hh, mm in BLOCKS_A:
            t0 = day + timedelta(hours=hh, minutes=mm)
            for j in range(6):
                n += 1
                kw: dict = {}
                if di == 0 and n == 3:
                    kw["runs"] = (97, N_LAYERS)  # restart once
                if di == 2 and n == 5:
                    kw["runs"] = (50, 120, N_LAYERS)  # restart twice
                if di == 2 and n == 8:
                    kw["runs"] = (398,)  # layer-count mismatch
                if di == 0 and n == 10:
                    kw["even"] = (-1097.0, 0.0)  # Parity offset error +3 µm
                if di == 1 and n <= 3:
                    kw["n_bom"] = 1
                make_bar(EQ_A, PROD_A, day, n, t0 + timedelta(seconds=BAR_GAP_S * j), **kw)
    n = 0
    for hh, mm in BLOCKS_B:
        t0 = DAY_B + timedelta(hours=hh, minutes=mm)
        for j in range(4):
            n += 1
            kw = {"n_bom": 0} if n <= 2 else {}
            if n == 3:
                kw["trailing_comma"] = True  # data rows one field longer than the header
            make_bar(EQ_B, PROD_B, DAY_B, n, t0 + timedelta(seconds=BAR_GAP_S * j), **kw)
    broken = csv_name(EQ_B, PROD_B, DAY_B + timedelta(hours=20), 9)

    def members(equip, days):
        keep = {d.date().isoformat() for d in days}
        return {b["file"]: files[(equip, b["file"])] for b in bars if b["equip"] == equip and b["day"] in keep}

    zips = {
        zip_name(EQ_A, PROD_A, DAYS_A[0], DAYS_A[1]): members(EQ_A, DAYS_A[:2]),
        zip_name(EQ_A, PROD_A, DAYS_A[1], DAYS_A[2]): members(EQ_A, DAYS_A[1:]),
        zip_name(EQ_B, PROD_B, DAY_B): {**members(EQ_B, [DAY_B]),
                                         broken: BOM * 2 + "LayerNumber;Grade;Broken\r\n1;A;x\r\n".encode("utf-8"),
                                         "export_log.txt": b"export done\r\n"},
    }
    for zname, mem in zips.items():
        (out / zname).write_bytes(_zip(mem))

    valid_a = sum(1 for b in bars if b["equip"] == EQ_A)
    valid_b = sum(1 for b in bars if b["equip"] == EQ_B)
    expected = {
        "zips": {z: len(m) for z, m in zips.items()},
        "csv_entries_before_dedup": sum(1 for m in zips.values() for k in m if k.endswith(".csv")),
        "non_csv_ignored": 1,
        "duplicates_identical": sum(1 for b in bars if b["equip"] == EQ_A and b["day"] == DAYS_A[1].date().isoformat()),
        "quarantined_broken": [broken],
        "valid_bars": valid_a + valid_b,
        "by_equip_product": {f"{EQ_A}|{PROD_A}": valid_a, f"{EQ_B}|{PROD_B}": valid_b},
        "ng_segments": sum(len(b["runs"]) - 1 for b in bars),
        "restart_files": sum(1 for b in bars if len(b["runs"]) > 1),
        "layer_mismatch": 1,
        "parity_error_bar": next(b["file"] for b in bars if b["parity_error_um"][0] != 0),
        # bar-1 rule (D1 §5): one roll per day (bars 1–12 with a 90+ min stop inside), 3E19 one roll;
        # with the stop rule switched on each block would be its own roll
        "rolls_estimated": {EQ_A: len(DAYS_A), EQ_B: 1},
        "rolls_with_stop_rule": {EQ_A: len(DAYS_A) * len(BLOCKS_A), EQ_B: len(BLOCKS_B)},
        "bars_per_roll": {EQ_A: 6 * len(BLOCKS_A), EQ_B: 4 * len(BLOCKS_B)},
        "first16_bytes_bom2": FIRST16_BOM2.hex(" "),
    }
    manifest = {
        "generator": "gen_company_like.py", "version": GENERATOR_VERSION, "seed": seed,
        "format": "stacker_fpvalue_v1 (company 2026-11-02)", "header": HEADER, "n_layers": N_LAYERS,
        "layer_s": LAYER_S, "noise_sigma_um": NOISE_SIGMA_UM, "lever_arms_um": [A_UM, B_UM],
        "design_even_offset_um": [DESIGN_EVEN_DX, 0.0],
        "camera_mapping": {"FP1": "TL", "FP2": "BL", "FP3": "TR", "FP4": "BR"},
        "expected": expected, "bars": bars,
    }
    (out / "company_like_manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False), encoding="utf-8")
    return manifest


def _zip(members: dict) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in members.items():
            z.writestr(k, v)
    return buf.getvalue()


def main() -> None:
    for s in (sys.stdout, sys.stderr):  # a cp1252/cp949 console must not crash on Korean or symbols
        s.reconfigure(errors="backslashreplace")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--seed", type=int, default=DEFAULT_SEED)
    a = ap.parse_args()
    m = generate(a.out, a.seed)
    print(f"{a.out}: {m['expected']['valid_bars']} valid bars, {len(m['expected']['zips'])} zips")


if __name__ == "__main__":
    main()
