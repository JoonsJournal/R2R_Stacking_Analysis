"""7단계 차례 5 걸음 1 (S7_차례5_걸음0_Sankey (a) · 검토 S7-47 §2): 집단의 Sankey — equipment (× model) → the phenomenon
types the rolls came out with → the side of the cause verdict. Counts only (no probability — rule 144):

  band EP → type        the EP's rolls read whose `<k>_seen & <k>_hit` (= map A's cell count — the same rows: the current
                        row_fp, `maps._joined`); a roll caught by two types counts once for each (S7-47 ①: per type)
  band EP → 찾은 유형 없음   read, no type came out
  band EP → 아직 읽지 않음   the EP's rolls of the target with no current row (L1 still running) — drawn hatched
  band type → side      the EP's cause answer (`families[k].verdict`) in one of six branches (VERDICT_SIDE) — as wide as
                        the EP's rolls of that type (not multiplied by a probability); the answer has no such family:
                        '판정 없음' (the roll-at-a-time marks and the rolls-together cause step can differ — never hidden)

Every node takes in what it gives out (a middle node) — the test 'test_flow'. A verdict word the cause step can say that
is not in VERDICT_SIDE fails the test (a new word must be placed)."""
from __future__ import annotations

import re

import pandas as pd

from . import maps
from .measure import FAMILIES

SIDES = ("equip", "roll", "camera", "nomatch", "cannot", "short", "noverdict")
SIDE_WORD = {"equip": "설비 쪽", "roll": "롤 쪽", "camera": "측정(카메라)", "nomatch": "사전에 없음", "cannot": "가를 수 없음",
             "short": "판정 못 함(롤 3 미만)", "noverdict": "판정 없음"}
MIN_ROLLS = 5  # I′ (PRECHECK_7 5a — 롤 5 이상): fewer read rolls in the target — no bands, '판단 불가'


def verdict_side(word: str) -> str:
    """The cause step's verdict words (analyze.verdict_of · prob.verdict · the camera-first line) → one of six branches."""
    if word.startswith("설비 쪽"):
        return "equip"
    if word.startswith("롤 쪽"):
        return "roll"
    if word.startswith("측정(카메라)") or word.startswith("카메라 확인이 먼저"):
        return "camera"
    if word in ("사전에 맞는 후보가 없음", "후보 없음"):
        return "nomatch"
    if re.fullmatch(r"가를 수 없음 \(롤 (\d+개|3개 미만)\)", word) or word.startswith("견줄 롤이 모자람"):
        return "short"
    if word == "가를 수 없음":
        return "cannot"
    raise ValueError(f"a verdict word with no branch: {word!r}")


def flow(rolls: pd.DataFrame, rows: pd.DataFrame, verdicts: dict[str, dict[str, str]] | None = None) -> dict:
    """rolls: the target's rolls (eq · product · roll · row_fp) · rows: the L1 rows · verdicts: per 'eq|product' the cause
    answer's {family: verdict} (None: two columns only). → {nodes, links, n_rolls, n_read, enough}."""
    r, _ = maps._joined(rolls, rows)
    nodes: list[dict] = []
    links: list[dict] = []
    n_read = 0
    used: set[str] = set()
    for (e, m), g in rolls.groupby(["eq", "product"], sort=True):
        ep = f"{e}|{m}"
        rg = r[(r["eq"] == e) & (r["product"] == m)] if len(r) else r
        read = len(rg)
        n_read += read
        nodes.append({"id": f"ep:{ep}", "col": 0, "n": int(len(g))})
        any_hit = pd.Series(False, index=rg.index) if read else None
        for k in FAMILIES:
            if not read:
                break
            h = rg[f"{k}_seen"].astype(bool) & rg[f"{k}_hit"].astype(bool)
            any_hit |= h
            n = int(h.sum())
            if n:
                links.append({"from": f"ep:{ep}", "to": f"k:{k}", "value": n})
                used.add(f"k:{k}")
                if verdicts is not None and ep in verdicts:
                    w = verdicts[ep].get(k)
                    side = verdict_side(w) if w else "noverdict"
                    links.append({"from": f"k:{k}", "to": f"s:{side}", "value": n, "ep": ep})
                    used.add(f"s:{side}")
        none = int((~any_hit).sum()) if read else 0
        if none:
            links.append({"from": f"ep:{ep}", "to": "k:none", "value": none})
            used.add("k:none")
        if len(g) - read:
            links.append({"from": f"ep:{ep}", "to": "k:unread", "value": int(len(g) - read)})
            used.add("k:unread")
    nodes += [{"id": f"k:{k}", "col": 1} for k in (*FAMILIES, "none", "unread") if f"k:{k}" in used]
    nodes += [{"id": f"s:{s}", "col": 2} for s in SIDES if f"s:{s}" in used]
    # (a type's bands into the sides: one per side — the EPs' rolls of that type added)
    merged: dict[tuple[str, str], int] = {}
    for x in [x for x in links if x["from"].startswith("k:")]:
        merged[(x["from"], x["to"])] = merged.get((x["from"], x["to"]), 0) + x["value"]
    links = [x for x in links if not x["from"].startswith("k:")] + [{"from": a, "to": b, "value": v} for (a, b), v in merged.items()]
    from .candidates import PH_WORD
    words = {**{f"k:{k}": PH_WORD.get(k, k) for k in FAMILIES}, "k:none": "찾은 유형 없음", "k:unread": "아직 읽지 않음", **{f"s:{x}": SIDE_WORD[x] for x in SIDES}}
    return {"nodes": nodes, "links": links, "words": words, "n_rolls": int(len(rolls)), "n_read": n_read, "enough": n_read >= MIN_ROLLS}
