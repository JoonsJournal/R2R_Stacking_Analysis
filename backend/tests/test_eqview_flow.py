"""7단계 차례 5 걸음 1 (S7_차례5_걸음0_Sankey '띠의 합이 맞는 시험 — 집단'): every node takes in what it gives out · an
EP's bands into the types = map A's cell counts (the same rows) · hit + none + unread = the EP's rolls · every verdict word
the cause step can say has a branch (a new word fails here)."""
from __future__ import annotations

import pandas as pd
import pytest

from app.eqview import maps
from app.eqview.flow import SIDES, flow, verdict_side
from app.eqview.measure import FAMILIES


def _tables():
    rolls = pd.DataFrame([{"eq": "EQ1", "product": "M1", "roll": f"r{i}", "row_fp": "a", "t0": f"2026-11-0{i + 1}"} for i in range(6)]
                         + [{"eq": "EQ2", "product": "M1", "roll": "q0", "row_fp": "a", "t0": "2026-11-01"}])
    base = {f"{k}_{x}": False for k in FAMILIES for x in ("seen", "hit")}
    def row(roll, eq, **hits):
        d = {**base, "eq": eq, "product": "M1", "roll": roll, "row_fp": "a"}
        for k in FAMILIES:
            d[f"{k}_seen"] = True
        for k, v in hits.items():
            d[f"{k}_hit"] = v
        return d
    rows = pd.DataFrame([row("r0", "EQ1", settle=True, radius=True), row("r1", "EQ1", settle=True), row("r2", "EQ1"), row("r3", "EQ1", sway=True),
                         row("r4", "EQ1"), row("q0", "EQ2", settle=True)])  # (r5: not read yet)
    return rolls, rows


def test_bands_add_up_and_equal_the_maps_cells():
    rolls, rows = _tables()
    d = flow(rolls, rows, {"EQ1|M1": {"settle": "롤 쪽으로 기움 — 롤 5개면 판정", "radius": "가를 수 없음"}, "EQ2|M1": {"settle": "가를 수 없음 (롤 1개)"}})
    into, out = {}, {}
    for l in d["links"]:
        out[l["from"]] = out.get(l["from"], 0) + l["value"]; into[l["to"]] = into.get(l["to"], 0) + l["value"]
    for n in d["nodes"]:
        if n["col"] == 0:
            assert out[n["id"]] >= n["n"]  # (a roll with two types counts twice — never fewer than the rolls)
        if n["col"] == 1 and n["id"] not in ("k:none", "k:unread"):
            assert into[n["id"]] == out[n["id"]]  # a middle node: in = out
    ep = {l["to"]: l["value"] for l in d["links"] if l["from"] == "ep:EQ1|M1"}
    a = maps.map_a(rolls[rolls["eq"] == "EQ1"], rows)["cells"]
    for k in FAMILIES:
        assert ep.get(f"k:{k}", 0) == a[f"EQ1|{k}"].get("hit", 0)  # = map A's cell
    # rolls with a type (r0 r1 r3) + none (r2 r4) + unread (r5) = the EP's 6 rolls
    assert (ep["k:none"], ep["k:unread"]) == (2, 1) and 3 + ep["k:none"] + ep["k:unread"] == 6
    sides = {l["to"]: l["value"] for l in d["links"] if l["from"] == "k:settle"}
    assert sides == {"s:roll": 2, "s:short": 1}  # EQ1's two settle rolls → 롤 쪽 · EQ2's one → 판정 못 함
    assert {l["to"]: l["value"] for l in d["links"] if l["from"] == "k:sway"} == {"s:noverdict": 1}  # (the answer has no sway family)
    assert (d["n_rolls"], d["n_read"], d["enough"]) == (7, 6, True)


def test_two_columns_without_verdicts_and_few_rolls_not_enough():
    rolls, rows = _tables()
    d = flow(rolls[rolls["eq"] == "EQ2"], rows, None)
    assert all(n["col"] < 2 for n in d["nodes"]) and d["enough"] is False and d["n_read"] == 1


@pytest.mark.parametrize("word,side", [("설비 쪽 가능성이 높음", "equip"), ("설비 쪽으로 기움 — 롤 5개면 판정", "equip"), ("롤 쪽 가능성이 높음", "roll"),
    ("롤 쪽으로 기움 — 롤 5개면 판정", "roll"), ("측정(카메라)일 가능성 — 실제 변형이 아닐 수 있음", "camera"),
    ("카메라 확인이 먼저 — 한 대가 반대로 움직여 생긴 모양일 수 있음", "camera"), ("사전에 맞는 후보가 없음", "nomatch"), ("후보 없음", "nomatch"),
    ("가를 수 없음", "cannot"), ("가를 수 없음 (롤 2개)", "short"), ("가를 수 없음 (롤 3개 미만)", "short"), ("견줄 롤이 모자람 — 판정할 수 있는 롤이 없음", "short")])
def test_every_verdict_word_has_a_branch(word, side):
    assert verdict_side(word) == side and side in SIDES


def test_a_new_word_fails():
    with pytest.raises(ValueError):
        verdict_side("새로운 말")


def test_fold_keeps_the_busiest_twelve_and_the_sums():
    from app.eqview.flow import fold
    nodes = [{"id": f"ep:E{i:02d}|M", "col": 0, "n": 30 - i} for i in range(15)] + [{"id": "k:settle", "col": 1}]
    links = [{"from": f"ep:E{i:02d}|M", "to": "k:settle", "value": 2} for i in range(15)]
    d = fold({"nodes": nodes, "links": links})
    eps = [n for n in d["nodes"] if n["col"] == 0]
    assert len(eps) == 13 and eps[12]["id"] == "ep:…other" and eps[12]["folded"] == 3 and eps[12]["n"] == 18 + 17 + 16  # (the three folded: 30 − 12 · 30 − 13 · 30 − 14 rolls)
    assert sum(x["value"] for x in d["links"]) == 30 and {"from": "ep:…other", "to": "k:settle", "value": 6} in d["links"]


def test_wide_counts_the_verdicts_made_and_sends_short_eps_to_short():
    from app.eqview import flow as fl
    rolls, rows = _tables()
    fl.VERDICTS.clear()
    d = fl.wide(rolls, rows, "S")
    assert (d["eps_total"], d["eps_done"], d["eps_short"]) == (1, 0, 1)  # (EQ1 6 rolls · EQ2 1 roll)
    assert {l["to"] for l in d["links"] if l["from"] == "k:settle"} == {"s:short"}  # (EQ2's — EQ1 not made yet: no band)
    fl.VERDICTS[("S", "EQ1|M1")] = {"settle": "롤 쪽 가능성이 높음"}
    d = fl.wide(rolls, rows, "S")
    assert d["eps_done"] == 1 and {l["to"]: l["value"] for l in d["links"] if l["from"] == "k:settle"} == {"s:roll": 2, "s:short": 1}
    fl.VERDICTS.clear()


def test_quiet_folds_the_untyped_and_unread_and_the_eps_left_empty():
    """검토 S7-55 §1-1: the counts hidden = the bands they were · the type bands unchanged · an EP with no type is not drawn."""
    from app.eqview import flow as fl
    rolls, rows = _tables()
    fl.VERDICTS.clear()
    full, q = fl.wide(rolls, rows, "S", all_=True), fl.wide(rolls, rows, "S")
    into = lambda d, k: sum(x["value"] for x in d["links"] if x["to"] == k)  # noqa: E731
    assert q["hidden"]["none"] == into(full, "k:none") and q["hidden"]["unread"] == into(full, "k:unread")
    assert not {"k:none", "k:unread"} & {n["id"] for n in q["nodes"]} and "hidden" not in full
    typed = lambda d: sorted((x["from"], x["to"], x["value"]) for x in d["links"] if x["to"].startswith("k:") and x["to"] not in ("k:none", "k:unread"))  # noqa: E731
    assert typed(q) == typed(full)
    eps_full = {n["id"] for n in full["nodes"] if n["col"] == 0}
    eps_q = {n["id"] for n in q["nodes"] if n["col"] == 0}
    assert len(eps_full - eps_q) == q["hidden"]["eps"] and all(any(x["from"] == e for x in q["links"]) for e in eps_q)


def test_order_groups_column_one_by_the_type_each_ep_gives_most_to():
    """검토 S7-55 §1-2: EPs in the type column's order of their biggest band · the most rolls first within · '그 밖' last."""
    from app.eqview.flow import order
    d = {"nodes": [{"id": "ep:A", "col": 0, "n": 3}, {"id": "ep:…other", "col": 0, "n": 50}, {"id": "ep:B", "col": 0, "n": 9},
                   {"id": "ep:C", "col": 0, "n": 4}, {"id": "k:settle", "col": 1}, {"id": "k:radius", "col": 1}],
         "links": [{"from": "ep:A", "to": "k:radius", "value": 3}, {"from": "ep:B", "to": "k:radius", "value": 5}, {"from": "ep:B", "to": "k:settle", "value": 2},
                   {"from": "ep:C", "to": "k:settle", "value": 4}, {"from": "ep:…other", "to": "k:settle", "value": 9}]}
    assert [n["id"] for n in order(d)["nodes"] if n["col"] == 0] == ["ep:C", "ep:B", "ep:A", "ep:…other"]
