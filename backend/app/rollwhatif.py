"""PLAN K7 (common 2.8): the bars' what-if (A8) gathered per roll — the share of B / C-or-worse bars now and with each
factor group taken out (형상·추세 · 층별 흔들림 · 초기 Datum), the improvement in %p. Computed on request for the
chosen rolls (≈ 7 ms per bar and group on the company-scale day), cached per dataset; DB bars with our margin only."""

from __future__ import annotations

from barshape import cause

from .store import bar_whatif, store

GROUPS = cause.GROUPS
CUT = {"B": "BCDE", "C": "CDE"}


def roll_whatif(eq: str, product: str, rolls: list[str], cut: str) -> dict:
    bf = store.frame(eq, product)
    bad = CUT[cut]
    out = []
    for roll in rolls:
        g = bf[(bf["roll_id"].astype(str) == str(roll)) & (bf["status"] == "valid")]
        now, after, n = 0, {k: 0 for k in GROUPS}, 0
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
            now += int(first["final_grade_orig"] in bad)
        if not n:
            out.append({"roll_id": str(roll), "n": 0})
            continue
        out.append({"roll_id": str(roll), "n": n, "now": now / n,
                    "groups": [{"key": k, "name": cause.labels.name(k), "share": after[k] / n, "gain_pp": (now - after[k]) / n * 100}
                               for k in sorted(GROUPS, key=lambda k: after[k])]})
    return {"cut": cut, "rolls": out}
