"""Synthetic files in the real StackerLayerData *_FPValue format (D1 §2), with loader traps.

Shape cases reuse scripts/gen_synthetic.py (draw_case, layer_params, project_to_corners).
Layout: 2 equipments × 2 products × 3 days, 20 bars per equipment·product·day (one product
block after the other each day, 90 min changeover), 600 layers, 1.5 s per layer.

Real-format details: 15 columns, newest layer first, StackTime on every row, LayerGrad A–D,
FP5/FP6 = 0, cameras FP1=TL FP2=BL FP3=TR FP4=BR (+X = MD, +Y = up), even layers shifted by the
design offset −1100 µm in X (some bars by −1097 etc.: Parity offset error ground truth), blank
rows at the end, cp949 + "오전/오후" times on one equipment-day, one zip per equipment·product·day.

Format variants (company export, 2026-11-02), rotated over the files: header names LayerNum/LayerGrad
or LayerNumber/LayerGrade, shuffled column order, header names with spaces / U+00A0, 0–2 leading
UTF-8 BOMs, a trailing comma on every data row, zip member times with ':' (files written to disk keep
'_' — ':' is not a valid Windows file name), a space after an underscore, single-day zips named as a
one-day period (…_YYYYMMDD_YYYYMMDD_FPValue.zip).

Traps: restart (1→137 then 1→600), double restart, a 598-layer bar, a csv identical to a zip
member, a same-identity conflict (590 rows), a broken csv, non-csv files, nested folders and a
nested zip, one bar tilted on even layers only, a camera jump on one equipment detectable in one
product only (propagated to the other), a bar-number decrease that is not a new roll.

Bar numbers restart at 1 every day per equipment × product (each daily block is one roll, the bar-1
rule of D1 §5), except on BAR_RESET_DAY where R2R01 starts at bar 3: a decrease to something other
than 1 → flag 'bar_reset', no new roll (that day stays in the previous day's roll).

Usage:  python scripts/gen_stacker_like.py [--out DIR] [--seed N]
Ground truth: DIR/stacker_like_manifest.json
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
DEFAULT_SEED = 20261101

EQUIPMENTS = ["R2R01", "R2R_02"]  # free text; the underscore exercises the file-name regex
PRODUCTS = ["CL05A405MA5EU9B", "CL10B106KP8NNNC"]
DAYS = [datetime(2026, 10, 23), datetime(2026, 10, 24), datetime(2026, 10, 25)]
BARS_PER_BLOCK = 20
N_LAYERS = 600
LAYER_S = 1.5
IDLE_MIN = 2.0  # between bars inside a block
CHANGEOVER_MIN = 90.0  # between product blocks → new (estimated) roll
DAY_START_H = 6
A_UM = B_UM = 5000.0
DESIGN_EVEN_DX = -1100.0
NOISE_SIGMA_UM = 1.5
C_RANGE_UM = 300.0
CASE_EQ = {"R2R01": "EQ01", "R2R_02": "EQ04"}  # reuse the case mixes of gen_synthetic
# Camera re-alignment on R2R_02 overnight before day 3. On day 3 product 2 stacks a single bar:
# its 3-bar end window still has an old-epoch median, so the step is not detectable in product 2
# itself → the boundary detected in product 1 is propagated.
JUMP = {"equip": "R2R_02", "before_day": 2, "jump_um": [[120.0, -80.0], [3.0, -2.0], [-95.0, 110.0], [-4.0, 5.0]]}
SHORT_BLOCK = ("R2R_02", PRODUCTS[1], 2, 1)  # (equip, product, day index, n bars)
CP949_DAY = ("R2R_02", 1)  # this equipment-day: cp949 + 오전/오후 StackTime
BAR_RESET_DAY = ("R2R01", 2)  # day 3 of R2R01 starts at bar BAR_RESET_START instead of 1 (numbering glitch)
BAR_RESET_START = 3
PARITY_ERRORS = [(-1097.0, 0.0), (-1100.0, 1.5), (-1103.0, -1.0)]  # actual even (dx, dy) on some bars
# file order FP1..FP4 = TL, BL, TR, BR → indices into canonical TL, TR, BR, BL
FILE_FROM_CANON = [0, 3, 1, 2]
HEADER = ("LayerNum,LayerGrad,FP1_DX,FP1_DY,FP2_DX,FP2_DY,FP3_DX,FP3_DY,FP4_DX,FP4_DY,"
          "FP5_DX,FP5_DY,FP6_DX,FP6_DY,StackTime")
HEADER_COMPANY = HEADER.replace("LayerNum,LayerGrad", "LayerNumber,LayerGrade")
# per-file format variant, chosen by file counter % len(VARIANTS)
VARIANTS = [
    {"header": "legacy", "bom": 0},
    {"header": "company", "bom": 2, "colon": True},
    {"header": "company", "bom": 1, "shuffle": True},
    {"header": "spaced", "bom": 2, "trailing_comma": True, "colon": True},
    {"header": "company", "bom": 2, "space_after_underscore": True, "colon": True},
]


def load_gen():
    spec = importlib.util.spec_from_file_location("gen_synthetic", ROOT / "scripts" / "gen_synthetic.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def csv_name(equip: str, product: str, ts: datetime, bar: int, colon: bool = False, space: bool = False) -> str:
    t = f"{ts:%Y-%m-%d %H:%M:%S}" if colon else f"{ts:%Y-%m-%d %H_%M_%S}"
    return f"StackerLayerData_{equip}_{' ' if space else ''}{product}_{t}_Bar{bar}_FPValue.csv"


def zip_name(equip: str, product: str, day: datetime, period: bool = False) -> str:
    d = f"{day:%Y%m%d}" + (f"_{day:%Y%m%d}" if period else "")
    return f"StackerLayerData_{equip}_{product}_{d}_FPValue.zip"


def _header(variant: dict, order: list[int]) -> str:
    names = (HEADER if variant.get("header") == "legacy" else HEADER_COMPANY).split(",")
    if variant.get("header") == "spaced":
        names = [f" {n} " if i % 3 == 0 else (n + "\u00a0" if i % 3 == 1 else n) for i, n in enumerate(names)]
    return ",".join(names[i] for i in order)


def _ts(t: datetime, ampm: bool) -> str:
    if ampm:
        h = t.hour % 12 or 12
        return f"{t:%Y-%m-%d} {'오전' if t.hour < 12 else '오후'} {h}:{t:%M:%S}"
    return f"{t:%Y-%m-%d %H:%M:%S}"


def render(attempts: list[tuple[np.ndarray, np.ndarray, list[datetime]]], rng, ampm=False, encoding="utf-8",
           variant: dict | None = None) -> bytes:
    """attempts: [(layer numbers, fp (n, 4, 2) file order FP1..FP4, times)] in stacking order."""
    variant = variant or {"header": "legacy", "bom": 0}
    if encoding != "utf-8" and variant.get("header") == "spaced":
        variant = {**variant, "header": "company"}  # U+00A0 has no cp949 encoding
    order = list(range(15))
    if variant.get("shuffle"):
        order = [14, 1, 0, *range(2, 14)]  # StackTime, grade, layer, FP…
    tail = "," if variant.get("trailing_comma") else ""
    rows = []
    for lay, fp, times in attempts:
        for k, v, t in zip(lay, fp, times):
            cells = [str(k), "ABCD"[rng.integers(4)], *(f"{x:.3f}" for x in v.reshape(-1)), "0", "0", "0", "0", _ts(t, ampm)]
            rows.append(",".join(cells[i] for i in order) + tail)
    text = "\r\n".join([_header(variant, order), *rows[::-1]]) + "\r\n\r\n,,,,,,,,,,,,,,\r\n"
    bom = b"" if encoding != "utf-8" else b"\xef\xbb\xbf" * variant.get("bom", 0)
    return bom + text.encode(encoding)


def generate(out: Path, seed: int = DEFAULT_SEED) -> dict:
    gen = load_gen()
    rng = np.random.default_rng(seed)
    arms = gen.corner_arms(A_UM, B_UM)
    out = Path(out)
    if out.exists():
        shutil.rmtree(out)
    (out / "upload").mkdir(parents=True)
    cams = {eq: rng.uniform(-C_RANGE_UM, C_RANGE_UM, (4, 2)) for eq in EQUIPMENTS}  # file channel order
    jump = np.array(JUMP["jump_um"])
    bars, files_by_zip, extra = [], {}, []
    parity_slots = iter(PARITY_ERRORS * 2)
    parity_bars = set(rng.choice(np.arange(10, 200), size=6, replace=False).tolist())
    counter = 0
    bar_no = {eq: {p: 0 for p in PRODUCTS} for eq in EQUIPMENTS}
    traps: dict = {}
    for eq in EQUIPMENTS:
        for di, day in enumerate(DAYS):
            t = day + timedelta(hours=DAY_START_H)
            first = BAR_RESET_START if BAR_RESET_DAY == (eq, di) else 1  # every day = a new roll from bar 1
            bar_no[eq] = {p: first - 1 for p in PRODUCTS}
            for pi, product in enumerate(PRODUCTS):
                n_bars = SHORT_BLOCK[3] if SHORT_BLOCK[:3] == (eq, product, di) else BARS_PER_BLOCK
                zname = zip_name(eq, product, day)
                files_by_zip.setdefault(zname, [])
                for j in range(n_bars):
                    counter += 1
                    bar_no[eq][product] += 1
                    n = bar_no[eq][product]
                    case, comps = gen.draw_case(rng, CASE_EQ[eq])
                    even_only = None
                    n_layers = N_LAYERS
                    runs = [N_LAYERS]
                    if (eq, product, di, j) == ("R2R01", PRODUCTS[0], 1, 7):
                        case, comps, even_only = "even_tilt", [], {"rate_um_per_100": 12.0, "dir_deg": 30.0}
                    if (eq, product, di, j) == ("R2R01", PRODUCTS[0], 0, 4):
                        runs = [137, N_LAYERS]
                        traps["restart_once"] = None
                    if (eq, product, di, j) == ("R2R_02", PRODUCTS[1], 1, 6):
                        runs = [40, 85, N_LAYERS]
                        traps["restart_twice"] = None
                    if (eq, product, di, j) == ("R2R01", PRODUCTS[1], 0, 9):
                        runs = [598]
                        n_layers = 598
                        traps["layer_mismatch"] = None
                    even = np.array([DESIGN_EVEN_DX, 0.0])
                    if counter in parity_bars:
                        even = np.array(next(parity_slots))
                    lp = gen.layer_params(comps, n_layers)
                    if even_only:
                        z = np.arange(1, n_layers + 1)
                        mag = np.where(z % 2 == 0, even_only["rate_um_per_100"] / 100.0 * z, 0.0)
                        d = np.deg2rad(even_only["dir_deg"])
                        lp["tx"] += mag * np.cos(d)
                        lp["ty"] += mag * np.sin(d)
                    L = gen.project_to_corners(lp, arms)  # canonical TL, TR, BR, BL
                    L = L - np.median(L, axis=0, keepdims=True)
                    cam = cams[eq] + (jump if (eq == JUMP["equip"] and di >= JUMP["before_day"]) else 0.0)
                    attempts, t_bar = [], t
                    for r_i, nl in enumerate(runs):
                        lay = np.arange(1, nl + 1)
                        Lr = L[:nl] if nl <= n_layers else L
                        fp = Lr[:, FILE_FROM_CANON] + cam[None]
                        fp = fp + np.where((lay % 2 == 0)[:, None], even, 0.0)[:, None, :]
                        fp = fp + rng.normal(0, NOISE_SIGMA_UM, fp.shape)
                        times = [t + timedelta(seconds=LAYER_S * (k + 1)) for k in range(nl)]
                        attempts.append((lay, fp, times))
                        t = times[-1] + timedelta(seconds=30)
                    ampm = CP949_DAY == (eq, di)
                    variant = VARIANTS[counter % len(VARIANTS)]
                    data = render(attempts, rng, ampm=ampm, encoding="cp949" if ampm else "utf-8", variant=variant)
                    name = csv_name(eq, product, t_bar, n, colon=variant.get("colon", False),
                                    space=variant.get("space_after_underscore", False))
                    files_by_zip[zname].append((name, data))
                    bars.append({
                        "equip": eq, "product": product, "day": day.date().isoformat(), "bar": n, "file": name,
                        "start": t_bar.isoformat(), "case": case,
                        "components": [{"kind": k, **p} for k, p in comps] + ([{"kind": "even_only_tilt", **even_only}] if even_only else []),
                        "runs": runs, "n_layers": runs[-1], "even_offset_um": even.tolist(),
                        "parity_error_um": (even - np.array([DESIGN_EVEN_DX, 0.0])).tolist(),
                        "encoding": "cp949" if ampm else "utf-8", "ampm": ampm, "variant": variant,
                        "epoch": int(eq == JUMP["equip"] and di >= JUMP["before_day"]),
                    })
                    t += timedelta(minutes=IDLE_MIN)
                t += timedelta(minutes=CHANGEOVER_MIN)

    # ---- containers and traps
    up = out / "upload"
    by = {b["file"]: b for b in bars}
    dup_src = bars[3]
    conflict_src = bars[25]
    nested_day = zip_name("R2R_02", PRODUCTS[1], DAYS[2])
    for zname, members in files_by_zip.items():
        mem = {}
        folder = f"export/{zname[:-4]}/"  # nested folders inside the zip
        for name, data in members:
            mem[folder + name] = data
        if zname == zip_name("R2R01", PRODUCTS[0], DAYS[0]):
            mem["export/readme.txt"] = b"not data"
            bad = csv_name("R2R01", PRODUCTS[0], DAYS[0] + timedelta(hours=23), 999)
            mem[folder + bad] = "LayerNum;Grade;Broken\r\n1;A;x\r\n".encode()
            traps["broken_csv"] = bad
        blob = _zip(mem)
        if zname.endswith(f"{DAYS[1]:%Y%m%d}_FPValue.zip"):
            zname = zname.replace(f"_{DAYS[1]:%Y%m%d}_", f"_{DAYS[1]:%Y%m%d}_{DAYS[1]:%Y%m%d}_")  # one-day period name
        if zname == nested_day:
            extra.append(("backup.zip", _zip({f"old/{zname}": blob})))  # nested zip
            traps["nested_zip"] = zname
        else:
            (up / zname).write_bytes(blob)
    for name, data in extra:
        (up / name).write_bytes(data)
    # a loose csv identical to a zip member (zip ↔ csv duplicate)
    loose = up / "loose"
    loose.mkdir()
    src_data = next(d for n, d in files_by_zip[zip_name(dup_src["equip"], dup_src["product"], datetime.fromisoformat(dup_src["day"]))]
                    if n == dup_src["file"])
    (loose / dup_src["file"].replace(":", "_")).write_bytes(src_data)
    traps["duplicate_csv"] = dup_src["file"]
    # same identity, fewer rows (conflict: the 600-row version in the zip wins by default)
    c_data = next(d for n, d in files_by_zip[zip_name(conflict_src["equip"], conflict_src["product"], datetime.fromisoformat(conflict_src["day"]))]
                  if n == conflict_src["file"])
    lines = c_data.decode("cp949" if conflict_src["encoding"] == "cp949" else "utf-8").split("\r\n")
    trimmed = "\r\n".join([lines[0], *lines[11:]])  # drop the 10 newest layers → 590 rows
    (out / "upload" / "conflict").mkdir()
    (out / "upload" / "conflict" / conflict_src["file"].replace(":", "_")).write_bytes(trimmed.encode("utf-8"))
    traps["conflict"] = {"file": conflict_src["file"], "rows_zip": N_LAYERS, "rows_loose": N_LAYERS - 10}
    (up / "notes.xlsx").write_bytes(b"PK\x03\x04 not a csv")
    traps["non_csv"] = ["export/readme.txt", "notes.xlsx"]

    valid = len(bars)
    ng = sum(len(b["runs"]) - 1 for b in bars)
    expected = {
        "n_valid_bars": valid, "n_ng_segments": ng, "n_layer_mismatch": 1, "n_duplicates": 1, "n_conflicts": 1,
        "n_quarantined": 1, "n_ignored": 2, "active_fp": ["FP1", "FP2", "FP3", "FP4"],
        "epochs": [{"equip": JUMP["equip"], "detected_in": [PRODUCTS[0]], "propagated_to": [PRODUCTS[1]],
                    "first_new_bar_start": min(b["start"] for b in bars if b["epoch"] and b["product"] == PRODUCTS[0])}],
        "equip_products": {f"{eq}|{p}": sum(1 for b in bars if b["equip"] == eq and b["product"] == p)
                           for eq in EQUIPMENTS for p in PRODUCTS},
        "rolls_per_equip_product": {f"{eq}|{p}": len(DAYS) - (eq == BAR_RESET_DAY[0]) for eq in EQUIPMENTS for p in PRODUCTS},
        "bar_reset": {"equip": BAR_RESET_DAY[0], "day": DAYS[BAR_RESET_DAY[1]].date().isoformat()},
    }
    manifest = {
        "generator": "gen_stacker_like.py", "version": GENERATOR_VERSION, "seed": seed,
        "format": "stacker_fpvalue_v1", "n_layers": N_LAYERS, "layer_s": LAYER_S, "noise_sigma_um": NOISE_SIGMA_UM,
        "lever_arms_um": [A_UM, B_UM], "design_even_offset_um": [DESIGN_EVEN_DX, 0.0],
        "camera_mapping": {"FP1": "TL", "FP2": "BL", "FP3": "TR", "FP4": "BR"},
        "camera_offsets_um": {eq: c.tolist() for eq, c in cams.items()}, "jump": JUMP,
        "schedule": {"days": [d.date().isoformat() for d in DAYS], "bars_per_block": BARS_PER_BLOCK,
                     "idle_min": IDLE_MIN, "changeover_min": CHANGEOVER_MIN, "short_block": list(SHORT_BLOCK[:3]) + [SHORT_BLOCK[3]]},
        "traps": traps, "expected": expected, "bars": bars,
    }
    (out / "stacker_like_manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False), encoding="utf-8")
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
    ap.add_argument("--out", type=Path, default=ROOT / "data" / "stacker_like")
    ap.add_argument("--seed", type=int, default=DEFAULT_SEED)
    args = ap.parse_args()
    m = generate(args.out, args.seed)
    e = m["expected"]
    n_files = sum(1 for _ in (args.out / "upload").rglob("*") if _.is_file())
    print(f"{args.out}/upload: {n_files} files · valid bars {e['n_valid_bars']} · NG {e['n_ng_segments']} · "
          f"traps {', '.join(m['traps'])}")


if __name__ == "__main__":
    main()
