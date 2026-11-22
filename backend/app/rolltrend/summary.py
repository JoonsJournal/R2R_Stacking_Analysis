"""[롤 경향 조정 요약] (docs/RC6_DESIGN_ROLL_TREND.md 12.1): the site's statistics cannot leave the site, so the
thresholds are tuned from a few numbers on one screen, copied by hand — aggregates only (shares, medians), no equipment,
model or roll name, no measured value. Over the rolls whose heavy step is made; more are made on request (bounded)."""
from __future__ import annotations

import json
import warnings
from collections import Counter

import numpy as np

from ..store import store
from . import cases, heavy
from .light import _arr, bar_levels, bar_modes, trends
from .modes import MODES
from .settings import digest, settings


def _rolls() -> list[tuple[str, str, str]]:
    """Every (equipment, model, roll) of the dataset."""
    bf = store.bf
    if bf is None or bf.empty:
        return []
    g = bf[bf["status"].isin(["valid", "ng"])][["equip_id", "product", "roll_id"]].dropna().drop_duplicates()
    return [(str(r.equip_id), str(r.product), str(r.roll_id)) for r in g.itertuples()]


def _made(eq: str, prod: str, roll: str) -> bool:
    return heavy.stored(eq, prod, roll)


FAILED = "failed.json"
ROW_VERSION = 4  # (RC8 U-18: the levels · margins; R9-1: why the reset ratio was not computed; U-35: outlier bars) (a roll's summary row; bump when the row's content changes)
_mem_failed: dict[str, str] = {}  # (no dataset folder: kept in memory)


def _failed() -> dict[str, str]:
    """The rolls whose heavy step failed for this dataset state and these settings: key → kind of reason."""
    d = heavy._dir()
    if d is None:
        return dict(_mem_failed)
    try:
        return json.loads((d / FAILED).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _keep_failed(bad: dict[str, str]) -> None:
    d = heavy._dir()
    if d is None:
        _mem_failed.clear()
        _mem_failed.update(bad)
        return
    try:
        (d / FAILED).write_text(json.dumps(bad, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass  # (not kept: the roll is tried again next time)


def _kind(e: BaseException) -> str:
    """The kind of a failure only — no name, no value (it is copied by hand out of the site)."""
    if isinstance(e, OSError):
        return "저장 못 함"
    if isinstance(e, MemoryError):
        return "메모리 부족"
    return f"계산 오류 ({type(e).__name__})"


def make_more(max_new: int = 20) -> dict:
    """Make the heavy step of up to max_new rolls not made yet. A roll that fails does not stop the others: it is
    counted by the kind of reason and not tried again for this dataset state and these settings (RC7 1-4).
    → {made, failed, left}; left = all − made − failed (of every roll)."""
    rolls = _rolls()
    bad = _failed()
    todo = [r for r in rolls if heavy.key(*r) not in bad and not _made(*r)]
    made = failed = 0
    s = settings()
    for r in todo[:max_new]:
        try:
            heavy.features(*r, must_keep=True)
            made += 1
        except Exception as e:  # noqa: BLE001 — one roll's failure must not stop the rest
            bad[heavy.key(*r)] = _kind(e)
            failed += 1
        else:
            try:
                _row(*r, s)  # (RC8 R6-1: its summary row too)
            except Exception:  # noqa: BLE001 — a row is made again by the rows job
                pass
    if failed:
        _keep_failed(bad)
    return {"made": made, "failed": failed, "left": len(todo) - made - failed}


def make_more_job(job, n: int) -> dict:
    """RC8 묶음 C · D (현장 A2 · A3): [더 계산] as one server job — the list of rolls left is made once (it was made again
    for every roll: two keys and a file check for each of the 874 rolls, a file system's cost on every request), then roll
    by roll with a cancel check between (a cancel lands within one roll's time). Failures are kept as make_more's."""
    s = settings()
    job.enter("list", 1)
    rolls = _rolls()
    bad = _failed()
    todo = [r for r in rolls if heavy.key(*r) not in bad and not _made(*r)][:n]
    job.step(1)
    job.enter("rolls", len(todo))
    made = failed = 0
    try:
        for i, r in enumerate(todo):
            job.check()
            job.note = r[2]
            try:
                heavy.features(*r, must_keep=True)
                made += 1
            except Exception as e:  # noqa: BLE001 — one roll's failure must not stop the rest
                bad[heavy.key(*r)] = _kind(e)
                failed += 1
            else:
                try:
                    _row(*r, s)  # (RC8 R6-1: its summary row too — the summary then has nothing to make)
                except Exception:  # noqa: BLE001 — a row is made again by the rows job
                    pass
            job.result = {"made": made, "failed": failed}
            job.step(i + 1, r[2])
    finally:
        if failed:
            _keep_failed(bad)
        job.result = {"made": made, "failed": failed}
    return {"made": made, "failed": failed}


def _row_path(eq: str, prod: str, roll: str, s: dict):
    d = heavy._dir()
    return d / f"{heavy.key(eq, prod, roll)}.row{ROW_VERSION}.{digest(s)}.json" if d is not None else None  # (a row depends on every threshold)


def _kept_row(eq: str, prod: str, roll: str, s: dict) -> dict | None:
    """The roll's summary row when kept for these thresholds (RC8 R6-1: the summary only reads)."""
    p = _row_path(eq, prod, roll, s)
    if p is not None and p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            pass
    return None


def _row(eq: str, prod: str, roll: str, s: dict) -> dict:
    """One made roll's part of the summary (kept beside its heavy features, so a summary over 1000 rolls only adds)."""
    p = _row_path(eq, prod, roll, s)
    kept = _kept_row(eq, prod, roll, s)
    if kept is not None:
        return kept
    f = heavy.features(eq, prod, roll)
    bars = [b for b in f["bars"] if "f" in b and not b.get("skip")]
    a = cases.analyse(f, s)
    row: dict = {"n_bars": len(bars), "enough": bool(a.get("enough"))}
    if row["enough"]:
        bm = bar_modes(f, bars)
        E = np.array([[bm["E"][m][i] for m in MODES] for i in range(len(bars))])
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            row["grow"] = [float(x) for x in np.nanmax(np.abs(E), axis=1)]
            row["jit"] = [float(x) for x in np.nanmedian(_arr(bars, "sigma"), axis=1)]
        row["tbar"] = float(trends(bars, s, f).any(axis=1).mean())
        lv = bar_levels(f, bars, s)  # (RC8 U-18)
        row["lv"] = lv["level"]
        row["mg"] = [m for m in lv["margin_um"] if m is not None]
        w = a.get("wording", {})
        row["kind"] = w.get("kind", "none")
        main = max(w.get("shares", {"Tx": 0}), key=lambda k: w.get("shares", {}).get(k, 0)) if w.get("shares") else None
        rst = (a.get("reset", {}).get(main) or {}) if main else {}
        rho = rst.get("rho")
        row["rho"] = "≥ 80 %" if rho is not None and rho >= s["reset_high"] else "≤ 20 %" if rho is not None and rho <= s["reset_low"] else \
            "사이" if rho is not None else "계산 못 함"
        # (RC8 R9-1: why not — counted only, the judgement is the same; the site's 65.7 % has no known cause yet)
        row["rho_why"] = None if rho is not None else "no_main" if not main else "few_pairs" if (rst.get("n") or 0) < 3 else "other"
        row["ids"] = sorted({x["id"] for x in a.get("findings", [])})
        row["out"] = [k for ob in a.get("outlier_bars", []) for k in ob["kinds"]]
        row["n_out"] = len(a.get("outlier_bars", []))  # (U-35: the bars with any)
        sh = w.get("share", 0.0)
        row["near"] = bool((rho is not None and min(abs(rho - s["reset_high"]), abs(rho - s["reset_low"])) <= 0.08) or
                           (w.get("kind") in ("global", "edge", "corner") and min(abs(sh - s["share_global"]), abs(sh - s["share_edge"])) <= 0.06))
        per = [x for x in a.get("findings", []) if x["id"] in ("B3", "B9", "B7")]
        row["period"] = (per[0].get("period_layers") or (per[0].get("period_bars") or 0) * float(np.median([b["n_layers"] for b in bars]))) if per else None
        row["cam"] = bool(set(row["ids"]) & {"D5", "D6"})
    if p is not None:
        try:
            p.write_text(json.dumps(row, ensure_ascii=False), encoding="utf-8")
        except OSError:
            pass
    return row


def rows_missing(s: dict | None = None) -> list[tuple[str, str, str]]:
    """The made rolls whose summary row is not kept for these thresholds (a new version, a changed threshold)."""
    s = s or settings()
    return [r for r in _rolls() if _made(*r) and _kept_row(*r, s) is None]


def make_rows_job(job) -> dict:
    """RC8 R6-1: the summary rows as a server job — "요약 줄 만들기 n / N", a cancel between rows (0.14 s a row on the development PC;
    874 rows after an update or a changed threshold took minutes inside one request)."""
    s = settings()
    job.enter("list", 1)
    todo = rows_missing(s)
    job.step(1)
    job.enter("rows", len(todo))
    made = 0
    for i, r in enumerate(todo):
        job.check()
        _row(*r, s)
        made += 1
        job.result = {"made": made, "failed": 0}
        job.step(i + 1, r[2])
    return {"made": made}


def make_compare_job(job, pcts: list[float]) -> dict:
    """RC8 U-35: the summary at several min_effect_pct (1 · 2 · 3 %) in one job — the rows of each made (kept apart: their
    settings' digest differs), then a short table. The settings are not changed (only compared); shares only."""
    base = settings()
    table = {}
    for j, pct in enumerate(pcts):
        s = {**base, "min_effect_pct": float(pct)}
        todo = rows_missing(s)
        job.enter(f"p{j}", max(1, len(todo)))
        for i, r in enumerate(todo):
            job.check()
            _row(*r, s)
            job.step(i + 1, r[2])
        d = summary(s)
        table[f"{pct:g}"] = {k: d[k] for k in ("effect_levels", "outlier_bar_share", "outlier_any", "reset", "reset_why", "near_threshold")} | {
            "analysed": d["rolls"]["analysed"], "bars": d["rolls"]["bars"]}
        job.result = {"table": table, "now": base["min_effect_pct"]}
        job.step(max(1, len(todo)))
    return {"table": table, "now": base["min_effect_pct"]}


def summary(s: dict | None = None) -> dict:
    s = s or settings()
    rolls = _rolls()
    bad = _failed()
    # RC8 R6-1: only the rows kept — the missing ones are said and made by a job (never minutes inside this request)
    made_all = [r for r in rolls if _made(*r)]
    done = [r for r in made_all if _kept_row(*r, s) is not None]
    missing = len(made_all) - len(done)
    failed = Counter(bad[k] for k in (heavy.key(*r) for r in rolls) if k in bad)
    n_bars = few = 0
    grow, jit, tbar, lvl, mgs = [], [], [], Counter(), []
    rho_cat, word_kind, case_n, out_kind, rho_why = Counter(), Counter(), Counter(), Counter(), Counter()
    near = periodic = n_out = 0
    periods, cam_eq = [], set()
    analysed = 0
    for eq, prod, roll in done:
        row = _kept_row(eq, prod, roll, s)
        n_bars += row["n_bars"]
        if not row["enough"]:
            few += 1
            continue
        analysed += 1
        grow += row["grow"]
        jit += row["jit"]
        tbar.append(row["tbar"])
        for x in row.get("lv", []):
            lvl[x or "µm"] += 1
        mgs += row.get("mg", [])
        word_kind[row["kind"]] += 1
        rho_cat[row["rho"]] += 1
        if row.get("rho_why"):
            rho_why[row["rho_why"]] += 1
        for i in row["ids"]:
            case_n[i] += 1
        if not row["ids"]:
            case_n["경향 없음" if row["kind"] == "none" else "유형 없음"] += 1
        for k in row["out"]:
            out_kind[k] += 1
        n_out += row.get("n_out", 0)
        near += row["near"]
        if row["period"] is not None:
            periodic += 1
            periods.append(row["period"])
        if row["cam"]:
            cam_eq.add(eq)
    q = lambda x, p: round(float(np.nanpercentile(x, p)), 2) if len(x) else None  # noqa: E731
    jm = round(float(np.nanmedian(jit)), 2) if jit else None
    pct = lambda c, n: {k: round(v / n, 3) for k, v in c.most_common()} if n else {}  # noqa: E731
    out = {
        "rolls": {"all": len(rolls), "made": len(made_all), "analysed": analysed, "bars": n_bars, "too_few": few, "rows_missing": missing,
                  "failed": sum(failed.values()), "failed_kinds": dict(failed.most_common())},
        "growth_um": {"p50": q(grow, 50), "p90": q(grow, 90), "p99": q(grow, 99)},
        "jitter_um": jm,
        "trend_bar_share": round(float(np.mean(tbar)), 3) if tbar else None,
        # RC8 U-18: the bars by the design margin their growth uses (없음 · 작음 · 큼 · 등급 한 칸), the median margin used,
        # the share with no design margin (judged by the µm floor)
        "effect_levels": {k: round(lvl[k] / max(1, sum(lvl.values())), 3) for k in ("none", "small", "big", "grade")} if lvl else None,
        "margin_used_um_p50": round(float(np.median(mgs)), 1) if mgs else None,
        "no_margin_bar_share": round(lvl["µm"] / max(1, sum(lvl.values())), 3) if lvl else None,
        "reset": pct(rho_cat, analysed), "reset_why": dict(rho_why), "wording": pct(word_kind, analysed),
        "cases_top": [[k, round(v / analysed, 3)] for k, v in case_n.most_common(7)] if analysed else [],
        "outlier_bar_share": {k: round(v / max(1, n_bars), 3) for k, v in out_kind.items()},
        "outlier_any": round(n_out / max(1, n_bars), 3),  # (U-35: the bars with any of the four)
        "near_threshold": round(near / analysed, 3) if analysed else None,
        "periodic": {"share": round(periodic / analysed, 3) if analysed else None, "median_layers": q(periods, 50)},
        "camera_suspect_equipments": len(cam_eq),
        "equipment_analysis": None,  # (stage 6: the cause analysis)
    }
    rec = []
    if jm and round(max(1.0, 1.5 * jm), 1) > s["min_effect_um"]:  # (RC8 U-14: 6 µm was chosen — only a raise is suggested)
        r = round(max(1.0, 1.5 * jm), 1)
        rec.append({"key": "min_effect_um", "now": s["min_effect_um"], "suggest": r, "why": f"층별 흔들림의 중앙값 {jm} µm 의 1.5배 — 설계 마진이 없는 bar 와 시작값의 흐름에 쓰는 기준"})
    lv = out["effect_levels"] or {}
    if lv and lv.get("none", 0) < 0.1 and (out["no_margin_bar_share"] or 0) < 0.5:
        rec.append({"key": "min_effect_pct", "now": s["min_effect_pct"], "suggest": round(s["min_effect_pct"] * 1.5, 1), "why": "\"없음\" bar 가 10 % 아래 — 가르는 힘이 약함"})
    elif out["trend_bar_share"] is not None and out["trend_bar_share"] > 0.5 and (out["no_margin_bar_share"] or 0) >= 0.5:
        rec.append({"key": "min_effect_um", "now": s["min_effect_um"], "suggest": round(s["min_effect_um"] * 1.5, 1), "why": "\"경향 있음\" bar 가 절반을 넘음(설계 마진이 없는 자료)"})
    if out["near_threshold"] is not None and out["near_threshold"] > 0.25:
        rec.append({"key": "share_* · reset_*", "now": None, "suggest": None, "why": f"기준값 가까이에서 갈린 판정이 {round(out['near_threshold'] * 100)} % — 판정이 흔들림"})
    out["recommend"] = rec
    out["settings"] = {k: s[k] for k in ("min_bars", "min_layers", "min_effect_um", "min_effect_pct", "effect_levels_pct", "outlier_floor_pct", "sig_k", "share_global", "share_edge", "reset_high", "reset_low", "outlier_k", "period_acf")}
    return out
