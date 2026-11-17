"""분석 통계 (rc4): the real data's shape in aggregates only — one sheet of the ① 진단 묶음 (analysis_stats.xlsx), so a
recalibration (D3) or the reference grade (v0.7 backlog 1.3) can be discussed without sending the data. No measured
value of a bar, no equipment / model / roll name, no dataset name (the id hashed); counts, shares and quantiles.

Per dataset on disk (the bar tables and the summary tables; the layer tables are not read here):
  bar · 층수        bars (valid · NG), layer-count quantiles and bands
  등급              the current final-grade distribution; by camera count and by layer-count band
  갈래·요인          the share of B-or-worse bars by main group, the mean margin used per factor (%p)
  지수              every index: p50 · p90 · p95 · p99, the share at or over its floor and over the display limits
  구간·사건          trend segments and events per bar, the pattern verdicts' shares
  Datum·품질         the Datum deviation (corner maximum) quantiles; 측정 의심 · 카메라 OFF · 재시작 · NG shares
And for the program: per-screen response times (the last requests of this server) and the recent loads' time and
the load process's peak memory.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd

from barshape import dataset, indices, labels

from . import display_settings, ops, xlsx

# index → (column, scale, abs, engine floor key, display key)
INDICES = (("tilt", "tilt_um_per_layer", 100.0, False, "tilt_um_per_100", "Tilt"),
           ("bow", "bow_um", 1.0, False, "bow_um", "Bow"),
           ("zigzag", "zigzag_um_per_100", 1.0, False, "zigzag_um_per_100", "Zigzag"),
           ("scale_profile", "scale_profile_um", 1.0, True, "scale_profile_um", "Scale"),
           ("twist", "twist_um_per_100", 1.0, True, "twist_um_per_100", "Twist"),
           ("s_shape", "s_shape_um", 1.0, False, "s_shape_um", None),
           ("periodicity", "period_amp_um", 1.0, False, "periodic_amp_um", "Periodicity"),
           ("envelope_index", "envelope_rms_um", 1.0, False, None, "Envelope"),
           ("overlap_loss", "overlap_loss_um", 1.0, False, None, "Overlap"),
           ("bsi", "bsi", 1.0, False, None, "BSI"),
           ("parity_offset_error", "parity_offset_error_um", 1.0, False, "parity_offset_um", None),
           ("변 휨 (Edge bow)", "edge_bow_um", 1.0, True, None, None))
UNITS = {"tilt": "µm/100층", "bow": "µm", "zigzag": "µm/100층", "scale_profile": "µm", "twist": "µm/100층", "s_shape": "µm",
         "periodicity": "µm", "envelope_index": "µm", "overlap_loss": "µm", "bsi": "점수", "parity_offset_error": "µm",
         "변 휨 (Edge bow)": "µm"}
METRIC_KO = {"tilt_md": "경사 MD", "tilt_cd": "경사 CD", "scale": "간격", "twist": "비틀림", "zigzag": "엇갈림", "jitter": "흔들림"}
LAYER_BANDS = ((0, 100), (100, 200), (200, 400), (400, 600), (600, 10**9))
PATTERNS = ("translation", "scale", "rotation", "single_cam", "mixed")
PATTERN_KO = {"translation": "전체 이동", "scale": "간격", "rotation": "회전", "single_cam": "한 카메라", "mixed": "섞임"}
QS = (50, 90, 95, 99)
MIN_N = 5  # fewer values: no quantiles (a quantile of 2 bars would be the bar's value)


def _band(n) -> str:
    for a, b in LAYER_BANDS:
        if a <= n < b:
            return f"{a}~{b - 1}층" if b < 10**9 else f"{a}층 이상"
    return "모름"


def _json(v) -> dict:
    try:
        return json.loads(v) if isinstance(v, str) and v else {}
    except ValueError:
        return {}


def _q(s: pd.Series) -> list:
    s = pd.to_numeric(s, errors="coerce").dropna()
    return [round(float(np.percentile(s, p)), 4) for p in QS] if len(s) >= MIN_N else [None] * len(QS)


def _grades(fin: pd.Series) -> list:
    """A … E shares and n of final grades (1 … 5)."""
    fin = pd.to_numeric(fin, errors="coerce").dropna().astype(int)
    n = len(fin)
    return [n, *[xlsx.Pct((fin == i).sum() / n) if n else None for i in range(1, 6)]]


def _parts(path: Path, name: str, cols: list[str]) -> pd.DataFrame:
    fs = sorted((path / dataset.PARTS).glob(f"*/{name}.parquet"))
    out = []
    for f in fs:
        try:
            out.append(pd.read_parquet(f, columns=cols))
        except (ValueError, KeyError, OSError):
            continue
    return pd.concat(out, ignore_index=True) if out else pd.DataFrame(columns=cols)


def dataset_rows(path: Path) -> list[list]:
    """The rows of one dataset: [dataset, 구분, 항목, 값 / n, …]."""
    path = Path(path)
    info = json.loads((path / "dataset.json").read_text(encoding="utf-8"))
    ds = hashlib.sha1(str(info.get("id")).encode()).hexdigest()[:8]
    bf = pd.read_parquet(path / "bar_features.parquet")
    rows: list[list] = []

    def add(group, item, *vals):
        rows.append([ds, group, item, *vals])
    valid = bf[bf["status"] == "valid"]
    add("bar · 층수", "bar 수 (유효 · NG · 전체)", int(len(valid)), int((bf["status"] == "ng").sum()), int(len(bf)))
    add("bar · 층수", "층수 p50 · p90 · p95 · p99", *_q(valid["n_layers"]))
    for a, b in LAYER_BANDS:
        if a <= n < b:
            return f"{a}~{b - 1}층" if b < 10**9 else f"{a}층 이상"
    return "모름"


def _json(v) -> dict:
    try:
        return json.loads(v) if isinstance(v, str) and v else {}
    except ValueError:
        return {}


def _q(s: pd.Series) -> list:
    s = pd.to_numeric(s, errors="coerce").dropna()
    return [round(float(np.percentile(s, p)), 4) for p in QS] if len(s) >= MIN_N else [None] * len(QS)


def _grades(fin: pd.Series) -> list:
    """A … E shares and n of final grades (1 … 5)."""
    fin = pd.to_numeric(fin, errors="coerce").dropna().astype(int)
    n = len(fin)
    return [n, *[xlsx.Pct((fin == i).sum() / n) if n else None for i in range(1, 6)]]


def _parts(path: Path, name: str, cols: list[str]) -> pd.DataFrame:
    fs = sorted((path / dataset.PARTS).glob(f"*/{name}.parquet"))
    out = []
    for f in fs:
        try:
            out.append(pd.read_parquet(f, columns=cols))
        except (ValueError, KeyError, OSError):
            continue
    return pd.concat(out, ignore_index=True) if out else pd.DataFrame(columns=cols)


def dataset_rows(path: Path) -> list[list]:
    """The rows of one dataset: [dataset, 구분, 항목, 값 / n, …]."""
    path = Path(path)
    info = json.loads((path / "dataset.json").read_text(encoding="utf-8"))
    ds = hashlib.sha1(str(info.get("id")).encode()).hexdigest()[:8]
    bf = pd.read_parquet(path / "bar_features.parquet")
    rows: list[list] = []

    def add(group, item, *vals):
        rows.append([ds, group, item, *vals])
    valid = bf[bf["status"] == "valid"]
    add("bar · 층수", "bar 수 (유효 · NG · 전체)", int(len(valid)), int((bf["status"] == "ng").sum()), int(len(bf)))
    add("bar · 층수", "층수 p50 · p90 · p95 · p99", *_q(valid["n_layers"]))
    # RC6 1-9 (#11, M1 ~ M3): the period, the number of equipments and rolls — counts only, no names
    t = pd.to_datetime(bf.get("start_time"), errors="coerce") if "start_time" in bf else pd.Series(dtype="datetime64[ns]")
    t = t.dropna()
    days = (t.dt.normalize().nunique()) if len(t) else 0
    add("규모", "기간: 첫 날 · 끝 날 · 날 수", t.min().strftime("%Y-%m-%d") if len(t) else None, t.max().strftime("%Y-%m-%d") if len(t) else None, int(days))
    n_eq = int(bf["equip_id"].nunique()) if "equip_id" in bf else None
    rk = [c for c in ("equip_id", "product", "roll_id") if c in bf]
    n_roll = int(bf.dropna(subset=["roll_id"]).drop_duplicates(rk).shape[0]) if "roll_id" in bf else None
    add("규모", "설비 수 · 롤 수 · 설비 하루당 롤", n_eq, n_roll,
        round(n_roll / n_eq / days, 2) if n_eq and n_roll is not None and days else None)
    for a, b in LAYER_BANDS:
        nm = _band(a)
        add("bar · 층수", f"층수 {nm}", int(((valid["n_layers"] >= a) & (valid["n_layers"] < b)).sum()))
    # grades: the summary table (the same as ② ③), else from nothing
    sm = path / "bar_summary.parquet"
    q = pd.read_parquet(sm, columns=["uid", "final", "final_margin"]).set_index("uid") if sm.exists() else pd.DataFrame(columns=["final", "final_margin"])
    v = valid.join(q, on="uid")
    add("등급", "최종 등급 n · A · B · C · D · E", *_grades(v["final"]))
    add("등급", "최종 MARGIN p50 · p90 · p95 · p99 (%)", *_q(v["final_margin"]))
    cams = v["active_fp"].fillna("").astype(str).map(lambda s: len([c for c in s.split(",") if c]))
    for k, g in v.groupby(cams):
        add("등급", f"카메라 {k}대: n · A · B · C · D · E", *_grades(g["final"]))
    for k, g in v.groupby(v["n_layers"].map(_band)):
        add("등급", f"층수 {k}: n · A · B · C · D · E", *_grades(g["final"]))
    # main groups of the bars that dropped (B or worse) and the mean margin used per factor
    worse = v[pd.to_numeric(v["final"], errors="coerce") > 1]
    if "margin_main_group" in worse:
        mg = worse["margin_main_group"].dropna().astype(str).value_counts()
        for gkey in ("group_trend", "group_jitter", "group_datum"):
            add("갈래·요인", f"B 이하 bar 의 주 갈래 {labels.name(gkey)}", int(mg.get(gkey, 0)),
                xlsx.Pct(mg.get(gkey, 0) / len(worse)) if len(worse) else None)
    if "margin_factors" in v:
        fac = pd.DataFrame([_json(x) for x in v["margin_factors"]])
        for c in fac.columns:
            s = pd.to_numeric(fac[c], errors="coerce").dropna()
            if len(s):
                add("갈래·요인", f"평균 마진 소모 {labels.name(c)} (%p)", round(float(s.mean()), 4), int(len(s)))
    # indices: quantiles, the share at or over the engine floor, over the display caution / warning
    lab = indices.thresholds()["labels"]
    disp = display_settings.display().get("metrics") or {}
    ok = v[v["usable"].astype(bool)] if "usable" in v else v
    for key, col, scale, ab, floor, dkey in INDICES:
        if col not in ok:
            continue
        s = pd.to_numeric(ok[col], errors="coerce").dropna() * scale
        s = s.abs() if ab else s
        name = f"{labels.name(key)} [{UNITS[key]}]"  # (the key itself when the dictionary has none)
        add("지수", f"{name} p50 · p90 · p95 · p99", *_q(s))
        if floor and floor in lab and len(s):
            add("지수", f"{name} 하한 {lab[floor]:g} 이상 몫", xlsx.Pct(float((s >= lab[floor]).mean())), int(len(s)))
        d = disp.get(dkey) if dkey else None
        if d and len(s):
            add("지수", f"{name} 표시 한계 주의 {d['caution']:g} · 경고 {d['warning']:g} 넘는 몫",
                xlsx.Pct(float((s > d["caution"]).mean())), xlsx.Pct(float((s > d["warning"]).mean())))
    # trend segments and events per bar, the pattern verdicts
    seg = _parts(path, "bar_segments", ["uid", "metric", "class", "pattern"])
    ev = _parts(path, "bar_events", ["uid", "kind", "pattern"])
    seg = seg[seg["uid"].isin(ok["uid"])] if len(seg) else seg
    ev = ev[ev["uid"].isin(ok["uid"])] if len(ev) else ev
    n_ok = max(1, len(ok))
    moving = seg[seg["class"].astype(str) != "flat"] if len(seg) else seg
    add("구간·사건", "bar 당 추세 구간 (움직인 구간) 평균 · bar 당 사건 평균", round(len(moving) / n_ok, 3), round(len(ev) / n_ok, 3))
    add("구간·사건", "움직인 구간이 있는 bar 몫 · 사건이 있는 bar 몫",
        xlsx.Pct(moving["uid"].nunique() / n_ok) if len(moving) else xlsx.Pct(0.0), xlsx.Pct(ev["uid"].nunique() / n_ok) if len(ev) else xlsx.Pct(0.0))
    if len(moving):
        mc = moving["metric"].astype(str).value_counts()
        add("구간·사건", "bar 당 움직인 구간 " + " · ".join(METRIC_KO.values()), *[round(mc.get(m, 0) / n_ok, 3) for m in METRIC_KO])
    for nm, t in (("구간", moving), ("사건", ev)):
        if len(t):
            pc = t["pattern"].astype(str).value_counts()
            add("구간·사건", f"{nm}의 모양 판정 " + " · ".join(PATTERN_KO[p] for p in PATTERNS), *[xlsx.Pct(pc.get(p, 0) / len(t)) for p in PATTERNS])
    if len(ev):
        kc = ev["kind"].astype(str).value_counts()
        add("구간·사건", "사건 종류 계단 · 꺾임 · 튐", *[xlsx.Pct(kc.get(k, 0) / len(ev)) for k in ("step", "kink", "spike")])
    # Datum and quality flags
    dcols = [c for c in v.columns if c.startswith("datum_dev_l")]
    if dcols:
        add("Datum·품질", "Datum 편차 (모서리 최대 |µm|) p50 · p90 · p95 · p99", *_q(v[dcols].abs().max(axis=1)))
    first = v["flags"].map(lambda x: _json(x).get("first_layer") or 1) if "flags" in v else pd.Series(1, index=v.index)
    add("Datum·품질", "1~20층 없는 bar (앞 잘림) 몫", xlsx.Pct(float((pd.to_numeric(first, errors="coerce") > 20).mean())) if len(v) else None)
    off = v["src"].map(lambda x: bool(_json(x).get("cam_off") or _json(x).get("cam_off_layers"))) if "src" in v else pd.Series(False, index=v.index)
    add("Datum·품질", "측정 의심 · 카메라 OFF · 재시작 · NG 몫",
        xlsx.Pct(float(v["measurement_suspect"].fillna(False).astype(bool).mean())) if "measurement_suspect" in v and len(v) else None,
        xlsx.Pct(float(off.mean())) if len(v) else None,
        xlsx.Pct(float((pd.to_numeric(bf["n_segments"], errors="coerce") > 1).mean())) if len(bf) else None,
        xlsx.Pct(float((bf["status"] == "ng").mean())) if len(bf) else None)
    # 참고 등급 사전 조사 (backlog 1.3): its own rows, the layer tables read per equipment (cached in the folder)
    try:
        from . import refgrade  # noqa: PLC0415
        from .store import store  # noqa: PLC0415
        view = store.get(str(info.get("id")))
        rows += refgrade.rows_of(ds, path, view, pd.to_numeric(q["final"], errors="coerce") if "final" in q else pd.Series(dtype=float))
    except Exception as e:  # noqa: BLE001 — the other rows stay
        add("참고 등급 사전 조사 (참고용 — 공식 판정 아님)", "계산 못 함", type(e).__name__)
    # the recent loads of this dataset: time and the load process's peak memory
    lf = path / "loads.json"
    for r in (json.loads(lf.read_text(encoding="utf-8")) if lf.exists() else [])[-5:]:
        add("로드", f"로드 ({(r.get('finished_at') or '')[:10]}) 시간 s · 내려받기 s · 분석 s · 최대 메모리 MB · bar",
            r.get("elapsed_s"), (r.get("split") or {}).get("download_s"), (r.get("split") or {}).get("analysis_s"),
            r.get("peak_mb"), r.get("n_valid_bars"))
    return rows


HEAD = ["데이터셋", "구분", "항목", "값 1", "값 2", "값 3", "값 4", "값 5", "값 6"]


READ_ME = ("(읽는 법)", "값 열", "항목 이름의 ' · ' 순서대로 값 1, 값 2, … — 몫은 %, [ ] 안은 단위. 데이터셋 열은 이름이 아닌 번호")


def rows() -> list[list]:
    from .main import _dataset_files  # noqa: PLC0415 — the same listing as ①
    out: list[list] = [list(READ_ME)]
    from .store import store  # noqa: PLC0415
    for d, _ in _dataset_files():
        p = store.registry.path(str(d.get("id")))
        if (p / "bar_features.parquet").exists():
            try:
                out += dataset_rows(p)
            except Exception as e:  # noqa: BLE001 — one dataset that cannot be read never fails the bundle
                out.append([hashlib.sha1(str(d.get("id")).encode()).hexdigest()[:8], "오류", type(e).__name__])
    for path, t in sorted(ops.request_times().items()):
        out.append(["(서버)", f"응답 시간 {ops.screen_of(path)}", path, t["n"], t["p50_s"], t["p95_s"], t["max_s"]])
    from . import usage  # noqa: PLC0415 — RC5 2.7: the chart tools and shortcuts, counts only
    for k, n in sorted(usage.counts().items()):
        out.append(["(서버)", "조작 사용 · 횟수", k, n])
    return out


def workbook() -> bytes:
    return xlsx.write_book([("분석 통계", HEAD, rows())])

