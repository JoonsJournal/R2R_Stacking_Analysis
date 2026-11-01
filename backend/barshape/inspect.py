"""Read-only file inspection: `uv run python -m barshape.inspect <zip|csv> ...` (D1 §8).

Prints one row per csv (format, encoding, time format, row order, active FP channels, segments,
DX/DY ranges, even−odd median difference vs design). Nothing is written or sent anywhere.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

from . import formats, nominal, segments

DEFAULT_META = Path(__file__).resolve().parents[2] / "data" / "meta"

COLUMNS = ["file", "container", "format", "encoding", "time_format", "row_order", "active_fp", "segments",
           "layers", "dx_range", "dy_range", "even_odd_dx", "even_odd_dy", "design_dx", "design_dy",
           "nominal", "note"]


def _rows_for(name: str, data: bytes | None, note: str, noms: dict) -> dict:
    row = {c: "" for c in COLUMNS}
    row["file"] = name.rsplit("/", 1)[-1]
    row["container"] = name.split("!/")[0] if "!/" in name else ""
    if data is None:
        row["note"] = note
        return row
    try:
        raw = formats.read_bytes(name, data, name)
    except formats.QuarantineError as e:
        row["note"] = f"격리: {e}"
        return row
    spec = formats.formats()[raw.fmt]
    segs = segments.split(raw, spec.get("restart_policy", "last_valid"), spec.get("min_segment_layers", 20))
    valid = [s for s in segs if s.status == "valid"] or segs[-1:]
    seg = valid[-1]
    act = [raw.channels.index(c) for c in raw.active]
    fp = seg.fp[:, act]
    try:
        nom = nominal.resolve(noms, raw.product, spec.get("nominal_fallback", "default"))
        corner_act = [i for i, c in zip(act, raw.active) if nom.channels.get(c) in nominal.CORNER_SIGNS]
        design = nom.parity_even - nom.parity_odd
        row["nominal"] = nom.name + (" (기본값)" if nom.is_default else "")
    except KeyError:
        corner_act, design = act, np.array([np.nan, np.nan])
        row["nominal"] = "없음"
    even = seg.layer_idx % 2 == 0
    sub = seg.fp[:, corner_act]
    if even.any() and (~even).any() and sub.size:
        diff = np.median(sub[even], axis=0) - np.median(sub[~even], axis=0)  # (n_ch, 2)
        eo = diff.mean(axis=0)
        row["even_odd_dx"], row["even_odd_dy"] = f"{eo[0]:.1f}", f"{eo[1]:.1f}"
    row.update({
        "format": raw.fmt, "encoding": raw.encoding, "time_format": raw.time_format or "-",
        "row_order": raw.row_order, "active_fp": "+".join(raw.active), "segments": str(len(segs)),
        "layers": "+".join(str(s.n_layers) for s in segs),
        "dx_range": f"{np.nanmin(fp[..., 0]):.1f}..{np.nanmax(fp[..., 0]):.1f}",
        "dy_range": f"{np.nanmin(fp[..., 1]):.1f}..{np.nanmax(fp[..., 1]):.1f}",
        "design_dx": f"{design[0]:.1f}", "design_dy": f"{design[1]:.1f}",
        "note": "; ".join(raw.warnings),
    })
    return row


def inspect_paths(paths: list[Path], meta_dir: Path = DEFAULT_META) -> list[dict]:
    noms = nominal.load_dir(meta_dir)
    rows = []
    for p in paths:
        p = Path(p)
        if p.is_dir():
            rows += inspect_paths(sorted(x for x in p.rglob("*") if x.is_file()), meta_dir)
            continue
        if formats.is_container(p.name):
            for member, data, note in formats.walk_zip(p.read_bytes(), f"{p.name}!/"):
                rows.append(_rows_for(member, data, note, noms))
        elif p.suffix.lower() == ".csv":
            rows.append(_rows_for(p.name, p.read_bytes(), "", noms))
        else:
            rows.append({**{c: "" for c in COLUMNS}, "file": p.name, "note": "무시: csv/zip 아님"})
    return rows


def format_table(rows: list[dict], columns: list[str] = COLUMNS) -> str:
    width = {c: max(len(c), *(len(str(r[c])) for r in rows)) if rows else len(c) for c in columns}
    line = "  ".join(c.ljust(width[c]) for c in columns)
    out = [line, "  ".join("-" * width[c] for c in columns)]
    out += ["  ".join(str(r[c]).ljust(width[c]) for c in columns) for r in rows]
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m barshape.inspect", description=__doc__.splitlines()[0])
    ap.add_argument("paths", nargs="+", type=Path, help="zip / csv files or folders")
    ap.add_argument("--meta", type=Path, default=DEFAULT_META, help="meta dir with pattern_nominal/")
    args = ap.parse_args(argv)
    rows = inspect_paths(args.paths, args.meta)
    print(format_table(rows))
    n_bad = sum(1 for r in rows if r["note"].startswith(("격리", "차단", "zip")))
    print(f"\n{len(rows)}개 항목, 격리·차단 {n_bad}개. (파일을 저장하거나 전송하지 않음)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
