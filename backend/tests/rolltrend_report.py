"""RC6 3-4 · 4-7: the synthetic verification's results (tests/rolltrend_validate.py) → the Markdown tables of
docs/RC6_ROLLTREND_VALIDATION.md and the cases to hide (show = false). Pass (D23, 검토 R3-1 · R3-2): found ≥ 95 % on the
decisive grid; a case not put in shows up ≤ 10 % (DEF_WITH aside, hidden cases aside); the reset ratio within ±10 %p ≥ 95 %;
the wording's words ≥ 95 %; outlier bars caught ≥ 90 % and wrongly caught ≤ 5 % of the bars; the tests ≥ 95 %; mixed rolls
≥ 90 %. Run: uv run python tests/rolltrend_report.py <results.json>"""
from __future__ import annotations

import collections
import json
import sys

import rolltrend_cases as rc

NAMES = {c["id"]: c["name"] for c in rc.CASES}
# the cases that come with a case by its definition (the generator draws them in) — 검토 R3-1 ②
DEF_WITH = {"A12": {"A1"}, "A13": {"A1"}, "A14": {"A1"}, "C1": {"A17", "A1", "B1", "B2"}, "C2": {"A1"}, "C3": {"A1"}, "C4": {"A1", "B3"},
            "C5": {"A1", "A3"}, "C6": {"A1"}, "C7": {"A1"}, "C8": {"B12", "A18", "A19"}, "B7": {"B3"}}
HIDDEN = {"C3", "C6"}  # (show = false: no candidate rises from them)
COMBINED = {("A17", "B1"): "C1", ("A1", "B3"): "C4"}  # (a pair whose sum is a case of its own: that case found = both)
WORDS = {"A1": ["Tx"], "A2": ["Ty"], "A3": ["Sx"], "A4": ["Sy"], "A5": ["iso"], "A6": ["pull"], "A7": ["rot"], "A8": ["shear_md"], "A9": ["Kx"],
         "A10": ["FP4"], "A11": ["Ky"], "A17": ["back_X"]}
RHO = {**{f"A{i}": 1.0 for i in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 17)}, "B2": 0.0, "B4": 0.0}
TESTS = {"A5": ("T1", "고르게 팽창"), "A6": ("T1", "당겨서 늘어남"), "A3": ("T1", "MD 에만 작용"), "B6": ("T3", "정지 뒤"), "B6 ": ("T4", "다시 나옴")}
pct = lambda a, n: f"{round(100 * a / n)} %" if n else "—"  # noqa: E731


def extra(cid: str, got: list[str], also: set[str] = frozenset()) -> set[str]:
    return set(got) - {cid} - DEF_WITH.get(cid, set()) - HIDDEN - set(also)


def main(path: str) -> None:
    res = json.load(open(path, encoding="utf-8"))
    by = collections.defaultdict(list)
    for r in res:
        by[r["group"]].append(r)
    ids = [c["id"] for c in rc.CASES if c["group"] != "D"]
    seeds = len({r["seed"] for r in by["decisive"]})
    hide, out = [], []
    # 1 — found / not put in (decisive) and the reported columns
    found, wrong = collections.Counter(), collections.Counter()
    wrong_ids = collections.defaultdict(collections.Counter)
    n = collections.Counter()
    for r in by["decisive"]:
        n[r["cid"]] += 1
        found[r["cid"]] += r["cid"] in r["found"]
        e = extra(r["cid"], r["found"])
        wrong[r["cid"]] += bool(e)
        for x in e:
            wrong_ids[r["cid"]][x] += 1
    ext = collections.defaultdict(lambda: [0, 0])
    for r in by["extra"]:
        c = json.loads(r["cond"])
        k = f"bar {c['nb']}" if c["nb"] != 20 else f"σ {c['sigma']}" if c["sigma"] != 1.5 else f"{c['size']} µm" if c["size"] != 5 else "정수 µm"
        ext[(r["cid"], k)][0] += r["cid"] in r["found"]
        ext[(r["cid"], k)][1] += 1
    cols = ["bar 8", "bar 12", "bar 16", "σ 0.5", "σ 3.0", "2 µm", "정수 µm"]
    out += [f"| 유형 | 이름 | **찾음** (판정 칸) | **넣지 않은 유형** (판정 칸, ≤ 10 %) | 통과 | " + " | ".join(cols) + " | 넣지 않은 유형(많은 순) |",
            "|---|---|---|---|---|" + "---|" * len(cols) + "---|"]
    for cid in ids:
        ok = n[cid] and found[cid] / n[cid] >= 0.95 and wrong[cid] / n[cid] <= 0.10
        if not ok and cid not in HIDDEN:
            hide.append(cid)
        ex = ", ".join(f"{k} {pct(v, n[cid])}" for k, v in wrong_ids[cid].most_common(3)) or "—"
        out.append(f"| {cid} | {NAMES[cid]} | {found[cid]}/{n[cid]} ({pct(found[cid], n[cid])}) | {pct(wrong[cid], n[cid])} | "
                   f"{'✓' if ok else '숨김 (이미)' if cid in HIDDEN else '✗ → show 끔'} | " + " | ".join(pct(*ext[(cid, k)]) for k in cols) + f" | {ex} |")
    # the bars a roll-direction case needs (검토 R3-3): the smallest bar count with found ≥ 95 % (20 when none)
    need = {}
    for cid in ids:
        if cid[0] in "BC" or cid in ("A13", "A14"):
            ok_nb = [nb for nb in (8, 12, 16) if (lambda a: a[1] and a[0] / a[1] >= 0.95)(ext[(cid, f"bar {nb}")])]
            need[cid] = min(ok_nb) if ok_nb else 20
    # 2 — the reset ratio, the words, the tests (decisive)
    rows = []
    rho = [abs(r["rho"] - RHO[r["cid"]]) <= 0.10 for r in by["decisive"] if r["cid"] in RHO and r["rho"] is not None]
    rho_n = sum(1 for r in by["decisive"] if r["cid"] in RHO)
    rows.append(("되돌아감 ρ 가 넣은 값 ±10 %p 안 — 낸 것 가운데 (A 의 높이 · B2 · B4 의 시간)", sum(rho), len(rho), 0.95))
    rows.append(("되돌아감 ρ 를 낸 비율 (나머지는 \"계산 못 함\" — 오차가 ±0.15 보다 큼, 참고)", len(rho), rho_n, 0.0))
    wd = [r["words"] == WORDS[r["cid"]] for r in by["decisive"] if r["cid"] in WORDS]
    rows.append(("서술 낱말(전체 · 변 · 모서리)이 넣은 것과 같음", sum(wd), len(wd), 0.95))
    for k, (t, want) in TESTS.items():
        tt = [want in (r["tests"].get(t) or "") for r in by["decisive"] if r["cid"] == k.strip()]
        rows.append((f"판별 시험 {t}: {k.strip()} → \"{want}\"", sum(tt), len(tt), 0.95))
    # 3 — outlier bars: caught / wrongly caught (bars)
    caught = tot = wrong_b = clean_b = 0
    for r in by["outlier"]:
        c = json.loads(r["cond"])
        put = {f"{r['cid']}-{b}" for b, _k in c["out"]}
        caught += len(put & set(r["outliers"]))
        tot += len(put)
        wrong_b += len(set(r["outliers"]) - put)
        clean_b += c["nb"] - len(put)
    rows.append(("이상 bar 를 잡아냄 (넣은 1 ~ 3개)", caught, tot, 0.90))
    rows.append(("이상 bar 를 잘못 잡음 (넣지 않은 bar 가운데, ≤ 5 %)", wrong_b, clean_b, -0.05))
    # 4 — mixed rolls
    both, third = [], []
    mix_miss = collections.Counter()
    for r in by["mix"]:
        b = json.loads(r["cond"])["mix"]
        comb = COMBINED.get((r["cid"], b))
        got = set(r["found"]) | ({r["cid"], b} if comb and comb in r["found"] else set())
        both.append(r["cid"] in got and b in got)
        if not both[-1]:
            mix_miss[f"{r['cid']} × {b} → {b if b not in got else r['cid']} 놓침"] += 1
        third.append(not extra(r["cid"], r["found"], {b, comb or ""} | DEF_WITH.get(b, set()) | DEF_WITH.get(comb or "", set())))
    rows.append(("섞음: 셋째 유형이 나오지 않음 (짝 10개 — 잘못 단정하지 않음)", sum(third), len(third), 0.90))
    rows.append(("섞음: 유형 둘이 둘 다 나옴 (참고 — 놓치는 것은 틀린 후보를 올리지 않음)", sum(both), len(both), 0.0))
    ng = [(r["cid"] in r["found"] and not extra(r["cid"], r["found"])) for r in by["ng"]]
    rows.append(("섞음: 망가진 bar 1개 (20 · 40 bar 의 5 · 2.5 %) — 유형은 그대로, 다른 것 없음", sum(ng), len(ng), 0.90))
    ln = [(r["cid"] in r["found"] and not extra(r["cid"], r["found"], {"C7"})) for r in by["lens"]]
    rows.append(("섞음: bar 마다 층수 60 ~ 100 % — 유형은 그대로 (C7 은 함께 나와도 됨)", sum(ln), len(ln), 0.90))
    want = {"A6": "당겨서 늘어남", "A5": "고르게 팽창", "A3": "MD 에만 작용", "B12": "MD 에만 작용"}  # (검토 R4-3: the case put in, or 판정 불가)
    for cid in want:
        for sz in (2, 5, 10):
            rr = [r for r in by["t1"] if r["cid"] == cid and json.loads(r["cond"])["size"] == sz]
            okk = [r["tests"]["T1"] in (want[cid], None) for r in rr]
            said = sum(1 for r in rr if r["tests"]["T1"] == want[cid])
            rows.append((f"판별 시험 T1: {cid} {sz} µm → \"{want[cid]}\" 또는 판정 불가 (그 말로 {said}/{len(rr)})", sum(okk), len(okk), 0.95))
    out += ["", "| 기준 (설계 12장 · 검토 R3-2 · R4-3) | 결과 | 기준값 | 통과 |", "|---|---|---|---|"]
    for name, a, b, th in rows:
        okr = (a / b >= th) if th > 0 else (a / b <= -th) if th < 0 and b else None
        out.append(f"| {name} | {a}/{b} ({pct(a, b)}) | {'참고' if th == 0 else ('≥' if th > 0 else '≤') + f' {round(abs(th) * 100)} %'} | {'—' if okr is None else '✓' if okr else '✗'} |")
    if mix_miss:
        out.append("")
        out.append("섞음에서 놓친 것: " + " · ".join(f"{k} {v}" for k, v in mix_miss.most_common()))
    clean = [not r["found"] for r in by["none"]]
    out += ["", f"경향 없는 롤을 \"경향 없음\"으로: {sum(clean)}/{len(clean)} ({pct(sum(clean), len(clean))})"]
    print("\n".join(out))
    print("\nHIDE", json.dumps(hide))
    print("NEED", json.dumps(need))
    print(f"SEEDS {seeds}")
    print("WRONG", json.dumps({k: dict(v.most_common(4)) for k, v in wrong_ids.items() if v}, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
