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


# ── 걸음 4 (S7_차례5_걸음4_걸음0_넓은레벨 · 검토 S7-54 §3): the wide level — many EPs, the third column from a job ──
TOP = 12          # the EPs drawn by name (the most rolls first); the rest folded into one node '그 밖 n'
MIN_CAUSE = 3     # an EP with fewer rolls is not computed — its bands go to '판정 못 함' (hatched)
LATEST = 30       # the rolls an EP's cause step reads (its latest)
VERDICTS: dict[tuple[str, str], dict[str, str]] = {}  # (data set stamp · 'eq|product') → {family: verdict} — made by the job only


def ep_rolls(rolls: pd.DataFrame) -> dict[str, list[str]]:
    """The target's EPs with the rolls their cause step reads (the latest LATEST by start) — those with MIN_CAUSE or more."""
    out = {}
    for (e, m), g in rolls.groupby(["eq", "product"], sort=True):
        if len(g) >= MIN_CAUSE:
            out[f"{e}|{m}"] = [str(x) for x in g.sort_values("t0")["roll"].tail(LATEST)]
    return out


def fold(d: dict, top: int = TOP) -> dict:
    """The EPs past the `top` busiest (by rolls) folded into one node 'ep:…other' — its bands the sums of theirs."""
    eps = sorted((n for n in d["nodes"] if n["col"] == 0), key=lambda n: (-n.get("n", 0), n["id"]))
    if len(eps) <= top:
        return d
    rest = {n["id"] for n in eps[top:]}
    nodes = [n for n in d["nodes"] if n["id"] not in rest]
    nodes.insert(top, {"id": "ep:…other", "col": 0, "n": sum(n.get("n", 0) for n in eps[top:]), "folded": len(rest)})
    merged: dict[tuple[str, str], int] = {}
    for x in d["links"]:
        a = "ep:…other" if x["from"] in rest else x["from"]
        merged[(a, x["to"])] = merged.get((a, x["to"]), 0) + x["value"]
    return {**d, "nodes": nodes, "links": [{"from": a, "to": b, "value": v} for (a, b), v in merged.items()]}


def quiet(d: dict) -> dict:
    """검토 S7-55 §1-1: '찾은 유형 없음' · '아직 읽지 않음' folded away (their bands and nodes not drawn — the widths then scale
    to the rolls a type caught) and the EPs left with no band too; how many of each — for the head ('hidden')."""
    gone = {"k:none", "k:unread"}
    cnt = {k: sum(x["value"] for x in d["links"] if x["to"] == k) for k in gone}
    links = [x for x in d["links"] if x["to"] not in gone]
    has = {x["from"] for x in links}
    empty = [n["id"] for n in d["nodes"] if n["col"] == 0 and n["id"] not in has]
    nodes = [n for n in d["nodes"] if n["id"] not in gone and n["id"] not in empty]
    return {**d, "nodes": nodes, "links": links, "hidden": {"none": cnt["k:none"], "unread": cnt["k:unread"], "eps": len(empty)}}


def order(d: dict) -> dict:
    """검토 S7-55 §1-2: column 1 grouped by the type each EP gives most to, in the type column's order (fewer crossing bands) —
    within a group the most rolls first; '그 밖' last."""
    kidx = {n["id"]: i for i, n in enumerate(n for n in d["nodes"] if n["col"] == 1)}
    def key(n):
        if n["id"] == "ep:…other":
            return (1, 0, 0, "")
        out = sorted((x for x in d["links"] if x["from"] == n["id"] and x["to"] in kidx), key=lambda x: (-x["value"], kidx[x["to"]]))
        return (0, kidx[out[0]["to"]] if out else len(kidx), -n.get("n", 0), n["id"])
    eps = sorted((n for n in d["nodes"] if n["col"] == 0), key=key)
    return {**d, "nodes": eps + [n for n in d["nodes"] if n["col"] != 0]}


def wide(rolls: pd.DataFrame, rows: pd.DataFrame, stamp: str, all_: bool = False) -> dict:
    """Many EPs: the bands as `flow` with the verdicts the job has made so far (an EP of MIN_CAUSE rolls or more not made yet:
    no third-column band from it · fewer rolls: '판정 못 함') · how many of the EPs to compute are done. Not `all_`: the
    rolls no type caught and the unread ones folded away first (`quiet`), so the 12 drawn by name are EPs with a type."""
    eps = ep_rolls(rolls)
    have = {ep: VERDICTS[(stamp, ep)] for ep in eps if (stamp, ep) in VERDICTS}
    short = {f"{e}|{m}": {} for (e, m), g in rolls.groupby(["eq", "product"]) if len(g) < MIN_CAUSE}
    verdicts = {**have, **{ep: {k: "가를 수 없음 (롤 3개 미만)" for k in FAMILIES} for ep in short}}
    d = flow(rolls, rows, verdicts if verdicts else None)
    d = order(fold(d if all_ else quiet(d)))
    return {**d, "eps_total": len(eps), "eps_done": len(have), "eps_short": len(short)}
