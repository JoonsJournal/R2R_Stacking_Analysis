"""PLAN O5 품질 보고서 (rc4 D-3): the numbers the screens show, as one formatted xlsx — no copying by hand.

  설비   equipment · main model · rolls · bars · NG · A … E · B-or-worse and C-or-worse share · main group · score
  롤     equipment · model · roll · start · end · bars · NG · A … E · shares · main group
  bar    equipment · model · roll · bar · start · final grade · final MARGIN · main group · main factor

From the summary tables and the bar table (the same distribution as ② and ③, quality.distribution); names are text,
dates are dates, shares are percentages. Optional `eqs` (comma list) keeps those equipments only.
"""

from __future__ import annotations

from datetime import datetime

import pandas as pd

from barshape import labels

from . import quality, xlsx
from .store import store

GRADES = ("A", "B", "C", "D", "E")


def _dt(v) -> datetime | None:
    try:
        t = pd.to_datetime(v)
    except (ValueError, TypeError):
        return None
    return None if pd.isna(t) else t.to_pydatetime().replace(tzinfo=None)


def _pct(v) -> xlsx.Pct | None:
    return None if v is None or v != v else xlsx.Pct(v)


def _name(k) -> str | None:
    return labels.name(k) if isinstance(k, str) and k else None


def _dist(d: dict) -> list:
    return [d["counts"][g] for g in GRADES] + [_pct(d.get("p_le_b")), _pct(d.get("p_le_c"))]


def rows(eqs: list[str] | None = None, on_step=None, rolls: set[tuple[str, str, str]] | None = None) -> list[tuple[str, list[str], list[list]]]:
    """on_step(i, n, equipment): RC8 묶음 C — the server job's progress (and its cancel check) per equipment. `rolls` (7단계
    차례 8 걸음 2): only these (equipment · model · roll) — the 2판 target's whole rolls (its models · period)."""
    bf = store.bf
    if eqs:
        bf = bf[bf["equip_id"].astype(str).isin(eqs)]
    if rolls is not None:
        key = list(zip(bf["equip_id"].astype(str), bf["product"].astype(str), bf["roll_id"].astype(str)))
        bf = bf[[k in rolls for k in key]]
    q = quality.bar_quality()
    n_eq = int(bf["equip_id"].astype(str).nunique())
    head_d = [*GRADES, "B 이하 비율", "C 이하 비율"]
    eq_rows, roll_rows, bar_rows = [], [], []
    for i_eq, (eq, ge) in enumerate(bf.groupby(bf["equip_id"].astype(str), sort=True)):
        if on_step is not None:
            on_step(i_eq, n_eq, eq)
        d = quality.distribution(ge["uid"], ge["status"])
        models = ge["product"].astype(str).value_counts()
        worse = ge[ge["uid"].isin([u for u in ge["uid"] if u in q.index and q.at[u, "final"] > 1])]
        mg = worse["margin_main_group"].dropna().astype(str).value_counts() if "margin_main_group" in worse else pd.Series(dtype=int)
        eq_rows.append([eq, str(models.index[0]) if len(models) else None, int(ge["roll_id"].nunique()), int((ge["status"] == "valid").sum()),
                        int((ge["status"] == "ng").sum()), *_dist(d), _name(mg.index[0]) if len(mg) else None, d.get("score")])
        for (prod, roll), h in ge.groupby([ge["product"].astype(str), ge["roll_id"].astype(str)], sort=False):
            rd = quality.distribution(h["uid"], h["status"])
            hw = h[h["uid"].isin([u for u in h["uid"] if u in q.index and q.at[u, "final"] > 1])]
            rg = hw["margin_main_group"].dropna().astype(str).value_counts() if "margin_main_group" in hw else pd.Series(dtype=int)
            roll_rows.append([eq, prod, roll, _dt(h["start_time"].min()), _dt(h["end_time"].max()), int((h["status"] == "valid").sum()),
                              int((h["status"] == "ng").sum()), *_dist(rd), _name(rg.index[0]) if len(rg) else None])
        for r in ge[ge["status"] == "valid"].sort_values("start_time").itertuples():
            fin = quality.grade_letter(q.at[r.uid, "final"]) if r.uid in q.index else None
            fm = q.at[r.uid, "final_margin"] if r.uid in q.index and "final_margin" in q else None
            bar_rows.append([eq, str(r.product), str(r.roll_id), str(r.label), _dt(r.start_time), fin,
                             None if fm is None or fm != fm else round(float(fm), 3),
                             _name(getattr(r, "margin_main_group", None)), _name(getattr(r, "margin_main_factor", None))])
    roll_rows.sort(key=lambda x: (x[0], x[3] or datetime.min))
    return [("설비", ["설비", "주 제품 모델", "롤 수", "bar 수", "NG", *head_d, "주 갈래 (B 이하 bar)", "품질 점수"], eq_rows),
            ("롤", ["설비", "제품 모델", "롤", "시작", "끝", "bar 수", "NG", *head_d, "주 갈래 (B 이하 bar)"], roll_rows),
            ("bar", ["설비", "제품 모델", "롤", "bar", "시작", "최종 등급", "최종 MARGIN (%)", "주 갈래", "주 요인"], bar_rows)]


def workbook(eqs: list[str] | None = None, on_step=None, on_write=None, rolls: set[tuple[str, str, str]] | None = None, more=None) -> bytes:
    """`more()` (차례 8 걸음 2): the 2판's sheets after rc8's three (현상 지도 · 설비 순위 · 실험 후보 · 조건)."""
    r = rows(eqs, on_step, rolls)
    if more is not None:
        r = [*r, *more()]
    if on_write is not None:
        on_write()
    return xlsx.write_book(r)


# ── 7단계 차례 8 걸음 2 (S7_차례8_걸음0_보고서_옵션 §1-1 · 검토 S7-55 §2): the 2판 quality report's added sheets — the answers
# the windows show (map A · rc8 /compare · 실험 후보), nothing reckoned here ──
MAP_STATE = {"none": "롤 없음", "pending": "아직 다 읽지 않음", "short": "판단 불가(본 롤 모자람)", "zero": "나오지 않음", "some": "나옴"}


def map_sheet(mp: dict, words: dict[str, str]) -> tuple[str, list[str], list[list]]:
    """Map A's cells (equipment × phenomenon) — one row each, in the map's row · column order."""
    m = mp["map"]
    out = []
    for r in m["rows"]:
        for c in m["cols"]:
            x = m["cells"].get(f"{r['id']}|{c['id']}")
            if x is None:
                continue
            out.append([r["id"], words.get(c["id"], c["id"]), x.get("n"), x.get("seen"), x.get("hit"), _pct(x.get("v")), _pct(x.get("lo")), _pct(x.get("hi")),
                        MAP_STATE.get(x["state"], x["state"])])
    return ("현상 지도", ["설비", "현상", "롤", "본 롤", "나온 롤", "몫", "구간 낮음", "구간 높음", "상태"], out)


def rank_sheet(cmp: dict, eqs: set[str] | None) -> tuple[str, list[str], list[list]]:
    """rc8 /compare's equipment effects (reckoned over the data set — the target only keeps its equipment's rows), the
    smallest effect (worst) first."""
    cut = cmp.get("cut", "C")
    eff = [e for e in (cmp.get("effects") or []) if eqs is None or e["equip"] in eqs]
    eff.sort(key=lambda e: (e.get("effect") is None, e.get("effect") or 0.0))
    head = ["설비", "설비 효과 (%p)", "구간 낮음", "구간 높음", "q", "판정", f"{cut} 이하 ÷ 기대", f"{cut} 이하 (개)", "추세", "bar", "롤"]
    r2 = lambda v: None if v is None else round(float(v), 3)  # noqa: E731
    return ("설비 순위", head, [[e["equip"], r2(e.get("effect")), r2(e.get("ci_lo")), r2(e.get("ci_hi")), r2(e.get("q")), e.get("cls"), r2(e.get("bad_ratio")),
                                e.get("bad_observed"), e.get("trend"), e.get("n_bars"), e.get("n_rolls")] for e in eff])
