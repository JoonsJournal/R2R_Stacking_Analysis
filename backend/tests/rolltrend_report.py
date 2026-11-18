"""RC6 3-4: the synthetic verification's results (tests/rolltrend_validate.py) → the Markdown table of
docs/RC6_ROLLTREND_VALIDATION.md and the cases to hide (show = false: decisive rate under 95 %, D23).
Run: uv run python tests/rolltrend_report.py <results.json> <seeds>"""
from __future__ import annotations

import collections
import json
import sys

import rolltrend_cases as rc

NAMES = {c["id"]: c["name"] for c in rc.CASES}


def main(path: str, seeds: int) -> None:
    res = json.load(open(path, encoding="utf-8"))
    dec = collections.defaultdict(lambda: [0, 0])
    ext = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0]))
    extra_ids = collections.defaultdict(collections.Counter)
    none = collections.defaultdict(lambda: [0, 0])
    for cid, group, cond, _seed, got, _enough in res:
        c = json.loads(cond)
        if group == "decisive":
            dec[cid][0] += cid in got
            dec[cid][1] += 1
            for g in got:
                if g != cid:
                    extra_ids[cid][g] += 1
        elif group == "extra":
            k = "bar 8" if c["nb"] == 8 else f"σ {c['sigma']}" if c["sigma"] != 1.5 else f"{c['size']} µm" if c["size"] != 5 else "정수 µm" if c.get("integer") else "?"
            ext[cid][k][0] += cid in got
            ext[cid][k][1] += 1
        else:
            k = "bar 8" if c["nb"] == 8 else f"σ {c['sigma']}" if c["sigma"] != 1.5 else "정수 µm" if c.get("integer") else f"bar {c['nb']} · {c['layers']}층"
            none[k][0] += not got
            none[k][1] += 1
    cols = ["bar 8", "σ 0.5", "σ 3.0", "2 µm", "정수 µm"]
    pct = lambda a, n: f"{round(100 * a / n)} %" if n else "—"  # noqa: E731
    out = ["| 유형 | 이름 | **판정 칸** (σ 1.5 · 5 · 10 µm · bar 20 · 40 · 150 · 300 · 555층) | 통과 | " + " | ".join(cols) + " | 함께 나온 것(판정 칸, 많은 순) |",
           "|---|---|---|---|" + "---|" * len(cols) + "---|"]
    hide = []
    for cid in [c["id"] for c in rc.CASES if c["group"] != "D"]:
        a, n = dec[cid]
        ok = n and a / n >= 0.95
        if not ok:
            hide.append(cid)
        ex = ", ".join(f"{k} {round(100 * v / n)} %" for k, v in extra_ids[cid].most_common(3) if v / n >= 0.05) or "—"
        out.append(f"| {cid} | {NAMES[cid]} | {a}/{n} ({pct(a, n)}) | {'✓' if ok else '✗ → show 끔'} | " + " | ".join(pct(*ext[cid][k]) for k in cols) + f" | {ex} |")
    clean = sum(v[0] for v in none.values()), sum(v[1] for v in none.values())
    out += ["", f"경향 없는 롤을 \"경향 없음\"으로: {clean[0]}/{clean[1]} ({pct(*clean)})", ""]
    out += ["| 조건 | 깨끗한 비율 |", "|---|---|"] + [f"| {k} | {v[0]}/{v[1]} ({pct(*v)}) |" for k, v in sorted(none.items())]
    print("\n".join(out))
    print("\nHIDE", json.dumps(hide))
    print(f"SEEDS {seeds}")


if __name__ == "__main__":
    main(sys.argv[1], int(sys.argv[2]))
