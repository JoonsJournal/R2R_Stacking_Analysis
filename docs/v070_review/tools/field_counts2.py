# -*- coding: utf-8 -*-
"""현장 데이터 세트의 수 세기 — 둘째 판 (검토 S7-58b §1-24): 지수마다 '평소 밖' 비율 · 설비 기록 앞뒤의 롤 수.

이름(설비 · 제품 모델 · 롤 · 기록의 메모)은 하나도 찍지 않고 수만 찍는다. 데이터 세트의 파일을 읽기만 하고 아무것도
고치지 않는다. 서버에 묻지 않는다.

- 평소 밖(U-140 — 0.7.0 의 형상 지수 · 결론 창과 같은 규칙): 깨끗한 bar(정상 · 쓸 수 있음 · 더미를 모르는 bar 아님)의
  지수가 같은 설비 x 제품 모델의 가운데 값(중앙값)에서 3 x 1.4826 x MAD 이상 떨어짐. 묶음의 깨끗한 bar 가 20 개 미만이면
  설비로, 그래도 모자라면 데이터 세트 전체로 넓힘(넓힌 bar 수를 따로 셈).
- 기록 앞뒤(0.7.0 의 '설비 기록의 앞뒤'와 같은 규칙): 기록의 때 앞 · 뒤로 롤 4 개씩(옆 기록에서 멈춤 · 기록의 때를 걸친
  롤은 뺌) · 한쪽이라도 3 개 미만이면 판단하지 않음.

놓는 곳 · 돌리는 법: 첫 판(field_counts.py)과 같음 — v0.6.0-rc8 프로그램 폴더(run.bat 이 있는 곳)에서
    backend\\.venv\\Scripts\\python field_counts2.py
    backend\\.venv\\Scripts\\python field_counts2.py --list
    backend\\.venv\\Scripts\\python field_counts2.py --pick 2
결과는 화면에 찍히고, 같은 폴더의 field_counts2_result.txt 에도 남는다.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
MIN_GROUP = 20
K_MAD = 3.0 * 1.4826
N_SIDE, MIN_SIDE = 4, 3

# (0.7.0 backend/app/barnorm.py INDICES — key · words)
INDICES = [
    ("tilt_um_per_layer", "기울기 /100층"), ("tilt_x_um_per_layer", "기울기 X /100층"), ("tilt_y_um_per_layer", "기울기 Y /100층"),
    ("bow_um", "휨"), ("s_shape_um", "S 자"), ("edge_bow_um", "edge_bow"), ("zigzag_um_per_100", "지그재그 /100층"),
    ("zigzag_alt_rms_um", "지그재그 rms"), ("parity_offset_error_um", "홀짝 엇갈림"), ("twist_um_per_100", "비틀림 /100층"),
    ("scale_profile_um", "배율 프로파일"), ("scale_drift_um_per_100", "배율 drift /100층"), ("period_amp_um", "주기 진폭"),
    ("envelope_rms_um", "envelope rms"), ("envelope_p99_um", "envelope p99"), ("anisotropy_drift_um_per_100", "비등방 drift /100층"),
    ("anisotropy_profile_um", "비등방 프로파일"), ("shear_drift_um_per_100", "shear drift /100층"), ("anisotropy_mean_um", "비등방 평균"),
    ("shear_mean_um", "shear 평균"), ("rot_mean_um", "회전 평균"), ("scale_mean_um", "배율 평균"),
]


# ---------------------------------------------------------------- 데이터 세트 폴더 찾기 (첫 판과 같음)
def datasets_dir(root: Path) -> Path:
    v = os.environ.get("R2R_DATASETS_DIR")
    if v:
        p = Path(v)
        return (p if p.is_absolute() else root / p).resolve()
    home = os.environ.get("R2R_HOME")
    if not home and (root / "r2r_home.txt").exists():
        for ln in (root / "r2r_home.txt").read_text(encoding="utf-8-sig").splitlines():
            s = ln.strip()
            if s and not s.startswith("#"):
                home = s
                break
    base = root
    if home:
        p = Path(home).expanduser()
        base = (p if p.is_absolute() else root / p).resolve()
    return base / "data" / "datasets"


def list_datasets(d: Path) -> list[dict]:
    out = []
    if not d.is_dir():
        return out
    for sub in d.iterdir():
        f = sub / "dataset.json"
        if not f.exists() or not (sub / "bar_features.parquet").exists():
            continue
        try:
            info = json.loads(f.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
        out.append({"path": sub, "updated": str(info.get("updated") or info.get("created") or ""), "n_bars": info.get("n_bars", "?")})
    return sorted(out, key=lambda x: x["updated"], reverse=True)


# ---------------------------------------------------------------- 평소 밖
def _dummy_unknown(src) -> bool:
    try:
        d = src if isinstance(src, dict) else json.loads(src) if isinstance(src, str) and src.startswith("{") else {}
    except ValueError:
        return False
    return bool(d.get("dummy_unknown"))


def off_usual(bf, pd, np) -> list[str]:
    n_all = len(bf)
    ok = bf["status"].eq("valid") if "status" in bf else pd.Series(True, index=bf.index)
    n_ng = int((~ok).sum())
    unusable = dummy = 0
    if "usable" in bf:
        u = ~bf["usable"].fillna(False).astype(bool)
        unusable = int((ok & u).sum())
        ok &= ~u
    if "src" in bf:
        du = bf["src"].map(_dummy_unknown)
        dummy = int((ok & du).sum())
        ok &= ~du
    c = bf[ok].copy()
    c["equip_id"] = c["equip_id"].astype(str)
    c["product"] = c["product"].astype(str)
    lines = [f"A  bar {n_all} 개 — 깨끗한 bar {len(c)} · 빼는 것: NG {n_ng} · 쓸 수 없음 {unusable} · 더미 모름 {dummy}"]
    if not len(c):
        return lines + ["   깨끗한 bar 가 없어 평소 밖을 세지 않음"]
    keys = [(k, w) for k, w in INDICES if k in c.columns]
    lines.append(f"B  지수마다 평소 밖 비율(같은 설비 x 모델의 중앙값에서 3 x 1.4826 x MAD 이상) — 지수 {len(keys)} 개")
    lines.append("   지수 | 값이 있는 bar | 평소 밖 | 비율 % | 묶음을 넓혀 본 bar(설비 · 전체)")
    for k, w in keys:
        v = pd.to_numeric(c[k], errors="coerce")
        d = c.assign(v=v).dropna(subset=["v"])
        if not len(d):
            lines.append(f"   {w} | 0 | — | — | —")
            continue
        g_model = d.groupby(["equip_id", "product"])["v"]
        g_equip = d.groupby("equip_id")["v"]
        n_m, med_m = g_model.transform("size"), g_model.transform("median")
        mad_m = (d["v"] - med_m).abs().groupby([d["equip_id"], d["product"]]).transform("median")
        n_e, med_e = g_equip.transform("size"), g_equip.transform("median")
        mad_e = (d["v"] - med_e).abs().groupby(d["equip_id"]).transform("median")
        med_a = d["v"].median()
        mad_a = (d["v"] - med_a).abs().median()
        use_m = n_m >= MIN_GROUP
        use_e = ~use_m & (n_e >= MIN_GROUP)
        med = np.where(use_m, med_m, np.where(use_e, med_e, med_a))
        mad = np.where(use_m, mad_m, np.where(use_e, mad_e, mad_a))
        dist = (d["v"] - med).abs()
        off = (mad > 0) & (dist >= K_MAD * mad)
        n, o = len(d), int(off.sum())
        lines.append(f"   {w} | {n} | {o} | {100.0 * o / n:.1f} | {int(use_e.sum())} · {int((~use_m & ~use_e).sum())}")
    return lines


# ---------------------------------------------------------------- 기록 앞뒤
def _t(s):
    if s is None:
        return None
    try:
        return datetime.fromisoformat(str(s).replace("Z", "").replace(" ", "T"))
    except ValueError:
        return None


def records_sides(ds: Path, pd) -> list[str]:
    f = ds / "equip_records.json"
    recs = []
    if f.exists():
        try:
            recs = json.loads(f.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            recs = []
    lines = [f"C  설비 기록 {len(recs)} 건"]
    if not recs:
        return lines + ["   기록이 없어 앞뒤를 세지 않음(0.7.0 의 원인 분석 › 설비 기록에서 넣은 것만 셈)"]
    kinds: dict[str, int] = {}
    for r in recs:
        kinds[str(r.get("kind") or "other")] = kinds.get(str(r.get("kind") or "other"), 0) + 1
    lines.append("   종류: " + " · ".join(f"{k} {n}" for k, n in sorted(kinds.items())))
    rs = ds / "roll_summary.parquet"
    if not rs.exists():
        return lines + ["   롤 요약 표가 없어 앞뒤를 세지 않음"]
    r = pd.read_parquet(rs, columns=["equip_id", "start", "end"])
    r["equip_id"] = r["equip_id"].astype(str)
    judged = few = near = straddled = 0
    sides: list[tuple[int, int]] = []
    by_eq = {e: g for e, g in r.groupby("equip_id")}
    times: dict[str, list] = {}
    for x in recs:
        times.setdefault(str(x.get("eq")), []).append(_t(x.get("at")))
    for x in recs:
        eq, at = str(x.get("eq")), _t(x.get("at"))
        g = by_eq.get(eq)
        if g is None or at is None:
            few += 1
            sides.append((0, 0))
            continue
        others = [o for o in times.get(eq, []) if o is not None and o != at]
        prev = max((o for o in others if o < at), default=None)
        nxt = min((o for o in others if o > at), default=None)
        t0 = g["start"].map(_t)
        t1 = g["end"].map(_t)
        cross = (t0 < at) & t1.notna() & (t1 > at)
        straddled += int(cross.sum())
        before = ((t0 < at) & ~cross & (t0 >= prev if prev else True)).sum()
        after = ((t0 >= at) & ~cross & (t0 < nxt if nxt else True)).sum()
        b, a = min(int(before), N_SIDE), min(int(after), N_SIDE)
        sides.append((b, a))
        if b >= MIN_SIDE and a >= MIN_SIDE:
            judged += 1
        else:
            few += 1
            if (prev and int(before) < MIN_SIDE) or (nxt and int(after) < MIN_SIDE):
                near += 1
    lines.append(f"   앞뒤 롤이 각각 {MIN_SIDE} 개 이상(판단함) {judged} 건 · 모자람 {few} 건(그 가운데 옆 기록이 잘라서 {near})")
    lines.append(f"   기록의 때를 걸친 롤(양쪽에서 뺌) {straddled} 개")
    dist: dict[str, int] = {}
    for b, a in sides:
        k = f"앞 {b} · 뒤 {a}"
        dist[k] = dist.get(k, 0) + 1
    lines.append("   (앞 · 뒤 롤 수, 4 까지) " + " / ".join(f"{k}: {n}" for k, n in sorted(dist.items(), key=lambda z: -z[1])[:8]))
    return lines


def main() -> int:
    ap = argparse.ArgumentParser(description="현장 데이터 세트의 수 세기 — 둘째 판(이름 없이 수만)")
    ap.add_argument("--root", default=str(HERE), help="run.bat 이 있는 폴더(처음 값: 이 파일의 폴더)")
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--pick", type=int, default=1)
    a = ap.parse_args()
    try:
        import numpy as np
        import pandas as pd
    except ImportError:
        print("pandas · numpy 가 없음 — backend\\.venv\\Scripts\\python 으로 돌려 주세요")
        return 2
    d = datasets_dir(Path(a.root))
    sets = list_datasets(d)
    if not sets:
        print(f"데이터 세트를 찾지 못함: {d}\n이 파일을 run.bat 이 있는 폴더에 두고 돌리거나 --root 로 그 폴더를 주세요.")
        return 1
    if a.list:
        for i, s in enumerate(sets, 1):
            print(f"{i}. 고친 때 {s['updated'][:16]} · bar {s['n_bars']}")
        return 0
    if not 1 <= a.pick <= len(sets):
        print(f"--pick 은 1 ~ {len(sets)}")
        return 1
    ds = sets[a.pick - 1]["path"]
    cols = ["equip_id", "product", "status"] + [k for k, _ in INDICES]
    import pyarrow.parquet as pq
    have = set(pq.read_schema(ds / "bar_features.parquet").names)
    bf = pd.read_parquet(ds / "bar_features.parquet", columns=[c for c in cols + ["usable", "src"] if c in have])
    head = f"데이터 세트 {a.pick} / {len(sets)} · 고친 때 {sets[a.pick - 1]['updated'][:16]} · 둘째 판"
    text = "\n".join([head, *off_usual(bf, pd, np), *records_sides(ds, pd)])
    print(text)
    try:
        (HERE / "field_counts2_result.txt").write_text(text + "\n", encoding="utf-8")
    except OSError:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
