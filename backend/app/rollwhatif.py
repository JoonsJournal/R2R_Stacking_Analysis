"""PLAN K7 (common 2.8): the bars' what-if (A8) gathered per roll — the share of B / C-or-worse bars now and with each
factor group taken out (형상·추세 · 층별 흔들림 · 초기 Datum), the improvement in %p. Computed on request for the
chosen rolls (≈ 7 ms per bar and group on the company-scale day), cached per dataset; DB bars with our margin only.
Top factors (rc4 D-1): the TOP factors of the 12 taken out one by one whose share drops most — tried for the CAND
factors that use the most margin (mean %p) in the bars that are bad now. The equipment's what-if (② 진단) does the
same over its latest EQUIP_CAP valid bars."""

from __future__ import annotations

import json

from barshape import cause

from .store import bar_whatif, store

GROUPS = cause.GROUPS
FACTORS = cause.SHAPE_FACTORS
CUT = {"B": "BCDE", "C": "CDE"}
TOP, CAND, EQUIP_CAP = 5, 7, 150


def roll_whatif(eq: str, product: str, rolls: list[str], cut: str) -> dict:
    bf = store.frame(eq, product)
    out = []
    for roll in rolls:
        g = bf[(bf["roll_id"].astype(str) == str(roll)) & (bf["status"] == "valid")]
        out.append({"roll_id": str(roll), **gather(g, cut)})
    return {"cut": cut, "rolls": out}


def equip_whatif(eq: str, product: str | None, cut: str) -> dict:
    """② 진단: the equipment's latest EQUIP_CAP valid bars (every model, or one)."""
    bf = store.bf
    g = bf[(bf["equip_id"].astype(str) == eq) & (bf["status"] == "valid")]
    if product:
        g = g[g["product"].astype(str) == product]
    g = g.sort_values("start_time").tail(EQUIP_CAP) if "start_time" in g else g.tail(EQUIP_CAP)
    return {"cut": cut, "equip": eq, "cap": EQUIP_CAP, **gather(g, cut)}


def gather(g, cut: str) -> dict:
    """The bars' share now, without each group and without each of the top factors."""
    bad = CUT[cut]
    now, after, n, uids, worse = 0, {k: 0 for k in GROUPS}, 0, [], []
    for u in g["uid"]:
        first = None
        for k in GROUPS:
            r = bar_whatif(u, [k], store.key)
            if r is None or r.get("final_grade_orig") is None:
                break
            first = first or r
            after[k] += int((r.get("final_grade") or "") in bad)
        if first is None:
            continue
        n += 1
        uids.append(u)
        if first["final_grade_orig"] in bad:
            now += 1
            worse.append(u)
    if not n:
        return {"n": 0}
    groups = [{"key": k, "name": cause.labels.name(k), "share": after[k] / n, "gain_pp": (now - after[k]) / n * 100}
              for k in sorted(GROUPS, key=lambda k: after[k])]
    use: dict[str, float] = {}
    if worse and "margin_factors" in g:
        for s in g.set_index("uid").loc[worse, "margin_factors"]:
            for k, v in (json.loads(s) if isinstance(s, str) and s else {}).items():
                if k in FACTORS and v is not None:
                    use[k] = use.get(k, 0.0) + float(v)
    cands = sorted(use, key=lambda k: -use[k])[:CAND]
    facs = []
    for k in cands:
        a = sum(int(((bar_whatif(u, [k], store.key) or {}).get("final_grade") or "") in bad) for u in uids)
        facs.append({"key": k, "name": cause.labels.name(k), "share": a / n, "gain_pp": (now - a) / n * 100})
    facs = sorted(facs, key=lambda f: -f["gain_pp"])[:TOP]
    return {"n": n, "now": now / n, "groups": groups, "factors": facs}
