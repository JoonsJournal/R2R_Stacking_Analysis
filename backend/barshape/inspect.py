"""Read-only file inspection: `uv run python -m barshape.inspect <zip|csv|folder> ...` (D1 §8).

Per csv: parsed identity (equipment, product, file time, bar), format, encoding, time format,
row order, active FP channels, segments, DX/DY ranges, even−odd median difference vs design,
noise estimates and the single-bar Scale-profile detection limit at that noise. Ends with a
summary per equipment × product (cycle time, idle gaps between bars for the roll threshold).
Nothing is written or sent anywhere.
"""

from __future__ import annotations

import argparse
import sys
from collections import Counter
from pathlib import Path

import numpy as np

from . import decompose, formats, nominal, segments

DEFAULT_META = Path(__file__).resolve().parents[2] / "data" / "meta"

COLUMNS = ["file", "container", "equip", "product", "file_ts", "bar_no", "format", "encoding", "time_format",
           "row_order", "active_fp", "segments", "layers", "dx_range", "dy_range", "even_odd_dx", "even_odd_dy",
           "design_dx", "design_dy", "sigma_resid", "sigma_diff", "scale_limit_ppm", "cycle_s", "nominal", "note"]
T_LIMIT = 3.0  # |t| for the single-bar detection limit (labels: confirmed = |t| > 3)
GAP_BINS_MIN = [0, 10, 30, 60, 120, np.inf]


def scale_profile_limit(sigma: float, a: float, b: float, n: int, t: float = T_LIMIT) -> float:
    """|Scale-profile| (ppm) reaching |t| = t on one bar of n layers with white per-coordinate noise σ.

    s_x = (d2x+d3x−d1x−d4x)/(4a) has SD σ/(2a); s̄ = (s_x+s_y)/2 has SD √(1/a²+1/b²)·σ/4. The
    quadratic coefficient of s̄ on u ∈ [−1, 1] has SE ≈ SD/√(n·4/45) (Var(u²) = 1/5 − 1/9).
    HAC ignored (white noise); σ=1.5 µm, a=b=5000 µm, 600 layers → ≈ 44 ppm (D2 4.3).
    """
    if not (np.isfinite(sigma) and n > 3):
        return float("nan")
    sd = np.sqrt(1 / a**2 + 1 / b**2) * sigma / 4 * 1e6
    return float(t * sd / np.sqrt(n * 4 / 45))


def _blank(name: str) -> dict:
    row = {c: "" for c in COLUMNS}
    row["file"] = name.rsplit("/", 1)[-1]
    row["container"] = name.split("!/")[0] if "!/" in name else ""
    row["_stats"] = None
    return row


def _row_for(name: str, data: bytes | None, note: str, noms: dict) -> dict:
    row = _blank(name)
    if data is None:
        row["note"] = note
        return row
    try:
        raw = formats.read_bytes(name, data, name)
    except formats.QuarantineError as e:
        hit = formats.match_name(row["file"])
        if hit:
            g = hit[1]
            row.update(equip=g.get("equip", ""), product=g.get("product", ""), file_ts=g.get("ts", ""),
                       bar_no=g.get("bar", ""))
        row["note"] = f"격리: {e}"
        return row
    spec = formats.formats()[raw.fmt]
    segs = segments.split(raw, spec.get("restart_policy", "last_valid"), spec.get("min_segment_layers", 20))
    valid = [s for s in segs if s.status == "valid"] or segs[-1:]
    seg = valid[-1]
    act = [raw.channels.index(c) for c in raw.active]
    fp = seg.fp[:, act]
    nom = None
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
    eo = np.array([np.nan, np.nan])
    if even.any() and (~even).any() and sub.size:
        eo = (np.median(sub[even], axis=0) - np.median(sub[~even], axis=0)).mean(axis=0)
        row["even_odd_dx"], row["even_odd_dy"] = f"{eo[0]:.1f}", f"{eo[1]:.1f}"

    # noise: 4-corner affine residual (≈ σ per coordinate) and robust first difference of t
    s_res = s_diff = limit = np.nan
    try:
        if nom is None:
            raise KeyError
        corners = nom.corner_channels()
        ci = [raw.channels.index(c) for c in corners]
        if all(c in raw.active for c in corners) and seg.n_layers >= 10:
            f4 = seg.fp[:, ci] - nom.parity_offset(seg.layer_idx)[:, None, :]
            d = f4 - np.median(f4, axis=0)
            p = decompose.layer_params(d, nom.design_points(corners))
            s_res = float(np.sqrt(np.mean(p["residual"] ** 2)))
            mad = [np.median(np.abs(np.diff(p[k]) - np.median(np.diff(p[k])))) for k in ("tx", "ty")]
            s_diff = float(np.mean(mad) * 1.4826 / np.sqrt(2))
            limit = scale_profile_limit(s_res, nom.a, nom.b, seg.n_layers)
    except (KeyError, ValueError):
        pass
    cycle = np.nan
    t = seg.time.astype("datetime64[ms]").astype(np.int64) / 1000.0 if seg.time is not None and len(seg.time) > 1 else None
    if t is not None:
        # (last − first) / (n − 1): robust to StackTime recorded in whole seconds (1/2 s steps for 1.5 s)
        cycle = float((t.max() - t.min()) / (len(t) - 1))
    row.update({
        "equip": raw.equip, "product": raw.product,
        "file_ts": raw.file_ts.strftime("%Y-%m-%d %H:%M:%S") if raw.file_ts else "-", "bar_no": str(raw.bar_no),
        "format": raw.fmt, "encoding": raw.encoding, "time_format": raw.time_format or "-",
        "row_order": raw.row_order, "active_fp": "+".join(raw.active), "segments": str(len(segs)),
        "layers": "+".join(str(s.n_layers) for s in segs),
        "dx_range": f"{np.nanmin(fp[..., 0]):.1f}..{np.nanmax(fp[..., 0]):.1f}",
        "dy_range": f"{np.nanmin(fp[..., 1]):.1f}..{np.nanmax(fp[..., 1]):.1f}",
        "design_dx": f"{design[0]:.1f}", "design_dy": f"{design[1]:.1f}",
        "sigma_resid": "" if np.isnan(s_res) else f"{s_res:.2f}",
        "sigma_diff": "" if np.isnan(s_diff) else f"{s_diff:.2f}",
        "scale_limit_ppm": "" if np.isnan(limit) else f"{limit:.0f}",
        "cycle_s": "" if np.isnan(cycle) else f"{cycle:.2f}",
        "note": "; ".join(raw.warnings),
    })
    all_t = np.concatenate([s.time for s in segs if s.time is not None]) if raw.time is not None else None
    row["_stats"] = {
        "equip": raw.equip, "product": raw.product, "encoding": raw.encoding, "time_format": raw.time_format,
        "active": "+".join(raw.active), "restarted": len(segs) > 1, "valid_layers": seg.n_layers,
        "has_valid": any(x.status == "valid" for x in segs),
        "eo": eo, "s_res": s_res, "s_diff": s_diff, "limit": limit, "cycle": cycle,
        "start": all_t.min() if all_t is not None and len(all_t) else None,
        "end": all_t.max() if all_t is not None and len(all_t) else None,
    }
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
                rows.append(_row_for(member, data, note, noms))
        elif p.suffix.lower() == ".csv":
            rows.append(_row_for(p.name, p.read_bytes(), "", noms))
        else:
            row = _blank(p.name)
            row["note"] = "무시: csv/zip 아님"
            rows.append(row)
    return rows


def _med(xs) -> float:
    xs = [x for x in xs if x is not None and np.isfinite(x)]
    return float(np.median(xs)) if xs else float("nan")


def _fmt(x: float, d: int = 1) -> str:
    return "–" if not np.isfinite(x) else f"{x:.{d}f}"


def summarize(rows: list[dict]) -> list[dict]:
    """One dict per equipment × product (parsed files only)."""
    groups: dict[tuple, list[dict]] = {}
    for r in rows:
        if r.get("_stats"):
            st = r["_stats"]
            groups.setdefault((st["equip"], st["product"]), []).append(st)
    out = []
    for (eq, prod), sts in sorted(groups.items()):
        spans = sorted((s["start"], s["end"]) for s in sts if s["start"] is not None)
        gaps = [(b[0] - a[1]).astype("timedelta64[s]").astype(float) / 60 for a, b in zip(spans, spans[1:])]
        hist = np.histogram(gaps, bins=GAP_BINS_MIN)[0] if gaps else np.zeros(len(GAP_BINS_MIN) - 1, int)
        out.append({
            "equip": eq, "product": prod, "files": len(sts), "valid_bars": sum(s["has_valid"] for s in sts),
            "restarted_files": sum(s["restarted"] for s in sts),
            "encodings": dict(Counter(s["encoding"] for s in sts)),
            "time_formats": dict(Counter(s["time_format"] or "-" for s in sts)),
            "active_fp": dict(Counter(s["active"] for s in sts)),
            "layers": dict(sorted(Counter(s["valid_layers"] for s in sts).items())),
            "even_odd_dx": _med(s["eo"][0] for s in sts), "even_odd_dy": _med(s["eo"][1] for s in sts),
            "sigma_resid": _med(s["s_res"] for s in sts), "sigma_diff": _med(s["s_diff"] for s in sts),
            "scale_limit_ppm": _med(s["limit"] for s in sts), "cycle_s": _med(s["cycle"] for s in sts),
            "gap_min_median": _med(gaps), "gap_min_max": max(gaps) if gaps else float("nan"),
            "gap_hist": {f"{GAP_BINS_MIN[i]:g}–{GAP_BINS_MIN[i + 1]:g}분": int(h) for i, h in enumerate(hist)},
            "gaps_over_60": int(sum(g >= 60 for g in gaps)),
        })
    return out


def format_table(rows: list[dict], columns: list[str] = COLUMNS) -> str:
    width = {c: max(len(c), *(len(str(r[c])) for r in rows)) if rows else len(c) for c in columns}
    line = "  ".join(c.ljust(width[c]) for c in columns)
    out = [line, "  ".join("-" * width[c] for c in columns)]
    out += ["  ".join(str(r[c]).ljust(width[c]) for c in columns) for r in rows]
    return "\n".join(out)


def format_long(rows: list[dict], columns: list[str] = COLUMNS) -> str:
    w = max(len(c) for c in columns)
    blocks = []
    for r in rows:
        blocks.append("\n".join(f"{c.ljust(w)} : {r[c]}" for c in columns if r[c] != "" or c == "file"))
    return "\n\n".join(blocks)


def _kv(d: dict) -> str:
    return ", ".join(f"{k} ×{v}" for k, v in d.items()) or "–"


def format_summary(groups: list[dict], rows: list[dict]) -> str:
    n_q = sum(1 for r in rows if r["note"].startswith(("격리", "차단", "zip")))
    n_i = sum(1 for r in rows if r["note"].startswith("무시"))
    lines = ["", "== 요약 (설비 × 품번, 유효 세그먼트 기준) ==",
             f"항목 {len(rows)}개 · 파싱 {sum(1 for r in rows if r.get('_stats'))} · 격리·차단 {n_q} · 무시 {n_i}"
             " (중복 판정 전 — 같은 파일이 zip·csv 로 두 번 있으면 두 번 센다)"]
    for g in groups:
        lines += [
            "",
            f"[{g['equip']} · {g['product']}] 파일 {g['files']} · 유효 bar {g['valid_bars']} · 재시작 파일 {g['restarted_files']}",
            f"  인코딩      : {_kv(g['encodings'])}",
            f"  시각 형식   : {_kv(g['time_formats'])}",
            f"  활성 FP     : {_kv(g['active_fp'])}",
            f"  층수 분포   : {_kv(g['layers'])}",
            f"  짝−홀 중앙값: DX {_fmt(g['even_odd_dx'])} · DY {_fmt(g['even_odd_dy'])} µm",
            f"  잡음 σ      : σ_resid {_fmt(g['sigma_resid'], 2)} µm · σ_diff {_fmt(g['sigma_diff'], 2)} µm"
            f" → 단일 bar Scale-profile 검출 한계 ≈ {_fmt(g['scale_limit_ppm'], 0)} ppm (|t|>3)",
            f"  사이클 타임 : 층당 {_fmt(g['cycle_s'], 2)} s",
            f"  bar 사이 빈 시간: 중앙값 {_fmt(g['gap_min_median'])}분 · 최대 {_fmt(g['gap_min_max'])}분 · "
            f"≥60분 {g['gaps_over_60']}회 (롤 경계 후보) · 분포 {_kv(g['gap_hist'])}",
        ]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m barshape.inspect", description=__doc__.splitlines()[0])
    ap.add_argument("paths", nargs="+", type=Path, help="zip / csv files or folders")
    ap.add_argument("--meta", type=Path, default=DEFAULT_META, help="meta dir with pattern_nominal/")
    ap.add_argument("--summary-only", action="store_true", help="only the summary per equipment × product")
    ap.add_argument("--long", action="store_true", help="one 'column : value' block per file instead of a table")
    args = ap.parse_args(argv)
    rows = inspect_paths(args.paths, args.meta)
    if not args.summary_only:
        print(format_long(rows) if args.long else format_table(rows))
    print(format_summary(summarize(rows), rows))
    print("\n(읽기 전용: 파일을 저장하거나 전송하지 않음)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
