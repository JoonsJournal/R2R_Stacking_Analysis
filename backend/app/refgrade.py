"""참고 등급 사전 조사 (v0.7 backlog 1.3, rc4): the reference grade's ingredients per bar and what they would say next to
the current grade — numbers for the 분석 통계 sheet only (no screen, no stored bar value, "참고용 — 공식 판정 아님").

Per valid usable bar, on the common coordinates (the official Datum displacements of the four corners, the even layers
moved by the bar's parity offset error = the measured stagger's deviation from the design stagger, so only the design
stagger is taken out — backlog 1.3 "좌표"):
  common overlap   indices.overlap_indices (the overlap loss code) — the loss along MD / CD (µm); the width W_e of
                   each edge (MD±, CD±: max − min over the layers of that edge's corner mean)
  adjacent overlap a(k) = max over corners |d(k+1) − d(k)| per axis; the bar's mean and worst 1 % (a99)
  vs MARGIN        width ÷ the current maximum distance from the Datum (per axis, max over corners and layers)
  rates            with the design margins L · W (the DB's l_margin · w_margin, stacking Y: L along CD):
                   centre cut 100 × (M − loss / 2) / M, fixed cut 100 × (M − max distance from the Datum) / M,
                   adjacent 100 × (M − a99) / M; the reference score of a rule = the worse of its overlap rate and the
                   adjacent rate
  grades           per cut rule, limits matched to the current final-grade shares (A … E) — a transition table
                   current × reference, and the reasons R1 … R7 of the bars that moved (backlog 1.6; R4 needs the
                   layer-level what-if and is counted by its approximation, said so in the row)
Computed per equipment part (its layer tables read once), cached in the dataset folder per engine key.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd

from barshape import indices, pipeline

from . import xlsx

VERSION = "v0"
CACHE = "refgrade_v0.json"
R1_RATIO = 1.3  # backlog 1.6 R1: width ≥ 1.3 × the distance from the Datum
R2_SHARE = 0.5  # R2: the parity offset error ≥ half of the common overlap loss
GRADES = "ABCDE"


def _bar(d: np.ndarray, odd: np.ndarray, poe: np.ndarray, a: float, b: float) -> dict:
    """One bar: d (N, 4, 2) official Datum displacements, odd (N,), poe (2,) the parity offset error (µm)."""
    c = d.copy()
    c[~odd] += poe[None, None, :]  # the even layers at the design stagger only
    ok = np.isfinite(c).all(axis=(1, 2))
    c = c[ok]
    if len(c) < 3:
        return {}
    ov = indices.overlap_indices(c, a, b)
    # edges: corners TL, TR, BR, BL (p1..p4) — +MD = TR, BR · −MD = TL, BL · +CD = TL, TR · −CD = BR, BL
    edge = {"md+": c[:, [1, 2], 0].mean(1), "md-": c[:, [0, 3], 0].mean(1), "cd+": c[:, [0, 1], 1].mean(1), "cd-": c[:, [2, 3], 1].mean(1)}
    width = {k: float(v.max() - v.min()) for k, v in edge.items()}
    far = np.abs(d[ok]).max(axis=(0, 1))  # the current maximum distance from the Datum per axis (x, y)
    step = np.abs(np.diff(c, axis=0)).max(axis=1) if len(c) > 1 else np.zeros((0, 2))  # (N-1, 2) worst corner per axis
    return {"loss_md": ov["overlap_loss_md_um"], "loss_cd": ov["overlap_loss_cd_um"], "w": width,
            "far_x": float(far[0]), "far_y": float(far[1]), "a_mean": float(step.max(1).mean()) if len(step) else np.nan,
            "a99_x": float(np.percentile(step[:, 0], 99)) if len(step) else np.nan,
            "a99_y": float(np.percentile(step[:, 1], 99)) if len(step) else np.nan,
            "poe": float(np.hypot(*poe))}


def _rate(m, v):
    return 100.0 * (m - v) / m if m and m > 0 and np.isfinite(v) else np.nan


def bars(path: Path, view) -> pd.DataFrame:
    """One row per valid usable bar with its ingredients and rates (cached in the dataset folder)."""
    from .store import bar_geometry, store  # noqa: PLC0415
    info = view.data.info
    sig = {"version": VERSION, "cache_key": info.get("cache_key"), "updated": info.get("updated")}
    f = Path(path) / CACHE
    if f.exists():
        try:
            c = json.loads(f.read_text(encoding="utf-8"))
            if c.get("sig") == sig:
                return pd.DataFrame(c["rows"])
        except (OSError, ValueError):
            pass
    bf = view.data.bar_features
    v = bf[(bf["status"] == "valid") & bf["usable"].astype(bool)]
    rows = []
    with store.using(view):
        for eq, ge in v.groupby(v["equip_id"].astype(str)):
            ld = view.part(eq, "layer_disp")
            lt = view.part(eq, "layers")
            if not len(ld):
                continue
            ld_by = {u: g for u, g in ld.groupby("uid", sort=False)}
            m_by = {}
            if len(lt) and "l_margin" in lt:
                mm = lt[["uid", "l_margin", "w_margin"]].copy()
                for k in ("l_margin", "w_margin"):
                    mm[k] = pd.to_numeric(mm[k], errors="coerce")
                m_by = mm.dropna().groupby("uid").first().to_dict("index")
            for r in ge.itertuples():
                g = ld_by.get(r.uid)
                if g is None or not all(c in g for c in pipeline.L_COLUMNS):
                    continue
                g = g.sort_values("layer_idx")
                d = g[list(pipeline.L_COLUMNS)].to_numpy(float).reshape(-1, 4, 2)
                odd = (g["odd"].astype(bool).to_numpy() if "odd" in g and g["odd"].notna().all() else g["layer_idx"].to_numpy() % 2 == 1)
                poe = np.array([getattr(r, "parity_offset_error_x_um", 0.0), getattr(r, "parity_offset_error_y_um", 0.0)], float)
                poe = np.where(np.isfinite(poe), poe, 0.0)
                nom = bar_geometry(r.uid)["nom"]
                x = _bar(d, odd, poe, float(nom.a), float(nom.b))
                if not x:
                    continue
                src = json.loads(r.src) if isinstance(r.src, str) and r.src else {}
                stack_y = src.get("stacking") == "Y" or getattr(r, "margin_variant", None) == "Y"
                mg = m_by.get(r.uid) or {}
                L, W = mg.get("l_margin"), mg.get("w_margin")
                Mx, My = (W, L) if stack_y else (L, W)  # margin.point_rates: stacking Y → L along CD (y)
                rows.append({"uid": r.uid, **{k: x[k] for k in ("loss_md", "loss_cd", "far_x", "far_y", "a_mean", "a99_x", "a99_y", "poe")},
                             "w_max": max(x["w"].values()), "w_md": max(x["w"]["md+"], x["w"]["md-"]), "w_cd": max(x["w"]["cd+"], x["w"]["cd-"]),
                             "centre": np.nanmin([_rate(Mx, x["loss_md"] / 2), _rate(My, x["loss_cd"] / 2)]) if Mx and My else np.nan,
                             "fixed": np.nanmin([_rate(Mx, x["far_x"]), _rate(My, x["far_y"])]) if Mx and My else np.nan,
                             "adjacent": np.nanmin([_rate(Mx, x["a99_x"]), _rate(My, x["a99_y"])]) if Mx and My else np.nan,
                             "suspect": bool(getattr(r, "measurement_suspect", False)), "residual": float(getattr(r, "residual_rms_um", np.nan)),
                             "m_min": float(min(Mx, My)) if Mx and My else np.nan})
    out = pd.DataFrame(rows)
    try:
        f.write_text(json.dumps({"sig": sig, "rows": json.loads(out.to_json(orient="records"))}), encoding="utf-8")
    except OSError:
        pass
    return out


def _matched(score: pd.Series, cur: pd.Series) -> pd.Series:
    """Reference letters 1 … 5 with the current grade shares: the best share of scores = A, … (higher score = better)."""
    s = score.rank(ascending=False, method="first")
    n = len(s)
    cum = np.cumsum([(cur == i).sum() for i in range(1, 6)]) / max(1, n) * n
    return pd.Series(np.searchsorted(cum, s.to_numpy(), side="left") + 1, index=score.index).clip(1, 5)


def rows_of(ds: str, path: Path, view, final: pd.Series) -> list[list]:
    """The sheet rows of one dataset (ds = its hashed id)."""
    t = bars(path, view)
    out: list[list] = []

    def add(item, *vals):
        out.append([ds, "참고 등급 사전 조사 (참고용 — 공식 판정 아님)", item, *vals])
    if t.empty:
        add("계산할 bar 없음 (유효·사용 가능 bar 의 층 표)")
        return out
    q = lambda s: [round(float(np.nanpercentile(s, p)), 4) for p in (50, 90, 95, 99)] if np.isfinite(s).sum() >= 5 else [None] * 4  # noqa: E731
    add("bar 수 (계산 · 설계 마진 있음)", int(len(t)), int(t["m_min"].notna().sum()))
    add("공통 겹침 손실 MD (µm) p50 · p90 · p95 · p99", *q(t["loss_md"]))
    add("공통 겹침 손실 CD (µm) p50 · p90 · p95 · p99", *q(t["loss_cd"]))
    add("변의 폭 MD (µm) p50 · p90 · p95 · p99", *q(t["w_md"]))
    add("변의 폭 CD (µm) p50 · p90 · p95 · p99", *q(t["w_cd"]))
    add("이웃 겹침 평균 ā (µm) p50 · p90 · p95 · p99", *q(t["a_mean"]))
    add("이웃 겹침 나쁜 1 % a99 (µm, 축 최대) p50 · p90 · p95 · p99", *q(np.fmax(t["a99_x"], t["a99_y"])))
    far = np.fmax(t["far_x"], t["far_y"])
    ratio = t["w_max"] / far.replace(0, np.nan)
    add("폭 ÷ 지금 기준(Datum)에서의 최대 거리 p50 · p90 · p95 · p99", *q(ratio))
    add(f"폭 ÷ 최대 거리 ≥ {R1_RATIO:g} 인 몫", xlsx.Pct(float((ratio >= R1_RATIO).mean())))
    cur = final.reindex(t["uid"]).to_numpy()
    t = t.assign(cur=cur)
    t = t[np.isfinite(t["cur"].astype(float))]
    t["cur"] = t["cur"].astype(int)
    for rule, ko in (("centre", "가운데 절단"), ("fixed", "층 고정 절단")):
        sc = np.fmin(t[rule], t["adjacent"])
        k = sc.notna()
        if k.sum() < 5:
            add(f"{ko}: 마진율이 있는 bar 부족 ({int(k.sum())})")
            continue
        tt = t[k].copy()
        tt["score"] = sc[k]
        tt["ref"] = _matched(tt["score"], tt["cur"])
        lim = [round(float(tt.loc[tt["ref"] == g, "score"].min()), 3) if (tt["ref"] == g).any() else None for g in range(1, 6)]
        add(f"{ko}: 참고 등급 한계 (현행 비율에 맞춤, 각 등급의 가장 낮은 점수 %) A · B · C · D · E", *lim)
        add(f"{ko}: 공통 겹침 마진율 (%) p50 · p90 · p95 · p99", *q(tt[rule]))
        add(f"{ko}: 이웃 겹침 마진율 (%) p50 · p90 · p95 · p99", *q(tt["adjacent"]))
        for i in range(1, 6):
            add(f"{ko}: 전이표 현행 {GRADES[i - 1]} → 참고 A · B · C · D · E", *[int(((tt["cur"] == i) & (tt["ref"] == j)).sum()) for j in range(1, 6)])
        worse, better = tt["ref"] > tt["cur"], tt["ref"] < tt["cur"]
        same = ~(worse | better)
        # reasons (backlog 1.6), counted on this rule's moved bars
        r1 = worse & (tt["w_max"] >= R1_RATIO * np.fmax(tt["far_x"], tt["far_y"]))
        r2 = worse & (tt["poe"] >= R2_SHARE * np.fmax(tt["loss_md"], tt["loss_cd"]))
        r3 = worse & (tt["adjacent"] < tt[rule])
        r5 = better & tt["suspect"].astype(bool)
        r6 = (better & (tt["centre"] > tt["fixed"])) if rule == "centre" else better & False  # (centre cut: the loss counts half)
        unc = 100.0 * tt["residual"] / tt["m_min"]
        edges = np.array([x for x in lim if x is not None])
        near = tt["score"].map(lambda s: float(np.min(np.abs(edges - s))) if len(edges) else np.inf)
        r7 = (worse | better) & (near <= unc)
        r4 = better & ~r5 & (tt["fixed"] < tt["centre"])  # (approximation: the Datum distance worse than the centred loss)
        nw, nb = int(worse.sum()), int(better.sum())
        add(f"{ko}: 같음 R0 · 나빠짐 · 좋아짐", int(same.sum()), nw, nb)
        # the reasons: a bar can have several; each count over the bars it can apply to (its share in the next value)
        sh = lambda n, d: xlsx.Pct(n / d) if d else None  # noqa: E731
        add(f"{ko}: 나빠진 {nw} bar 의 이유 R1 양쪽 벌어짐 · 몫 · R2 엇갈림 오차 · 몫 · R3 이웃 흔들림 · 몫",
            int(r1.sum()), sh(int(r1.sum()), nw), int(r2.sum()), sh(int(r2.sum()), nw), int(r3.sum()), sh(int(r3.sum()), nw))
        if rule == "centre":
            add(f"{ko}: 좋아진 {nb} bar 의 이유 R5 측정 튐 · 몫 · R6 한쪽 드리프트 · 몫 · R4 초기 치우침 (근사) · 몫",
                int(r5.sum()), sh(int(r5.sum()), nb), int(r6.sum()), sh(int(r6.sum()), nb), int(r4.sum()), sh(int(r4.sum()), nb))
        else:  # R6 is the centre cut's (the loss counts half); here it does not apply
            add(f"{ko}: 좋아진 {nb} bar 의 이유 R5 측정 튐 · 몫 · R4 초기 치우침 (근사) · 몫",
                int(r5.sum()), sh(int(r5.sum()), nb), int(r4.sum()), sh(int(r4.sum()), nb))
        add(f"{ko}: 움직인 {nw + nb} bar 중 R7 경계 (한계까지 측정 불확도 안) · 몫", int(r7.sum()), sh(int(r7.sum()), nw + nb))
        weak = [nm for nm, r, d in (("R1", r1, nw), ("R2", r2, nw), ("R3", r3, nw), ("R5", r5, nb), ("R6", r6 if rule == "centre" else None, nb),
                                    ("R4", r4, nb), ("R7", r7, nw + nb)) if r is not None and d >= 5 and r.sum() >= 0.9 * d]
        if weak:
            add(f"{ko}: 주의 — {' · '.join(weak)} 는 해당 bar 의 90 % 이상에 걸림 (이유로서 구분력 약함 — v0.7 에서 정의 다시 봄)")
        add(f"{ko}: R4 는 근사 (좋아진 bar 중 기준 거리가 가운데 절단 손실보다 나쁜 것) — 층 단위 만약 분석은 v0.7")
    return out


def dataset_rows(path: Path, view, final: pd.Series) -> list[list]:
    ds = hashlib.sha1(str(view.data.info.get("id")).encode()).hexdigest()[:8]
    return rows_of(ds, path, view, final)

