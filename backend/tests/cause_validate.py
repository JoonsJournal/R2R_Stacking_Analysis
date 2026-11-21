"""RC6 6-2 원인 분석의 합성 장면 검증 (docs/RC6_CAUSE_ANALYSIS.md 10): the scenes X1 ~ X19 of rolltrend_cases.SCENES
(6 rolls × 24 bars × 200 layers, stops and models as written there) × seeds → the cause step → the 10's pass criteria:
no scene whose verdict calls the wrong side "가능성이 높음"; the expected first candidate first or second ≥ 90 %; one roll
never over 60 %; the estimated probabilities not too large (per 25 %-bucket, the share right ≥ the bucket's floor); each
test T4 T5 T12 T13 T14 T15 T16 T17 as expected or "판정 불가" ≥ 90 %.
Run: uv run python tests/cause_validate.py <seeds> <size µm> [out.json | -] [rolls (3: 검토 R6-1)]"""
from __future__ import annotations

import json
import sys
import warnings
from multiprocessing import Pool
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import rolltrend_cases as rc  # noqa: E402
import rolltrend_synth as sy  # noqa: E402

TARGET = {"X1": "settle", "X2": "settle", "X3": "settle", "X4": "settle", "X5": "sway", "X6": "sway", "X7": "radius", "X8": "radius",
          "X9": "cam_flip", "X10": "cam_noise", "X11": "cam_noise", "X12": "cam_step", "X13": "jig", "X16": "cam_flip", "X18": "cam_noise"}  # (X17: no camera candidate — RC7 6-1)
SIDE = {"equipment": "equip", "roll": "roll", "camera": "camera"}
HIGH = {"설비 쪽 가능성이 높음": "equip", "롤 쪽 가능성이 높음": "roll", "측정(카메라)일 가능성 — 실제 변형이 아닐 수 있음": "camera",
        "설비 쪽으로 기움 — 롤 5개면 판정": "equip", "롤 쪽으로 기움 — 롤 5개면 판정": "roll"}  # (검토 R6-1: a tendency counts as a claim too)
TESTMAP = {"T4": {"again": "again", "not_again": "not_again"}, "T5": {"same": "same", "differs": "differs"}, "T13": {"same": "same"},
           "T14": {"grows": "grows"}, "T12": {"fixed": "fixed", "unwind": "unwind"}, "T17": {"radius": "radius"}, "shape": {"end": "end_only"}}


def one(job):
    from app.causeanalysis.analyze import analyze, settings as csettings
    from app.rolltrend.cases import analyse
    from app.rolltrend.settings import settings
    warnings.simplefilter("ignore")
    sid, seed, size, nr = job
    S = settings()
    C = {**csettings(), "roll_dims": {"core_mm": 1.0, "outer_mm": 3.0}}  # (the scenes' roll: core ÷ outside = 1/3 — D14 given)
    rolls = sy.scene_rolls(sid, size=size, seed=seed, n_rolls=1 if sid == "X4" else nr)
    rr = [{"roll": f["roll"], "model": f["model"], "feat": f, "analysis": analyse(f, S), "layers": [b["layers"] for b in f["bars"]]} for f in rolls]
    a = analyze(rr, S, C)
    fam = next((f for f in a["families"] if f["key"] == TARGET.get(sid)), None)
    out = {"sid": sid, "seed": seed, "level": a["level"], "verdict": (fam or {}).get("verdict") or a["verdict"], "families": [f["key"] for f in a["families"]],
           "any_high": [HIGH[f["verdict"]] for f in a["families"] if f["verdict"] in HIGH and (f["key"] == TARGET.get(sid) or sid not in TARGET)],  # (a scene with no target: any family's "높음" is wrong)
           "other_high": [HIGH[f["verdict"]] for f in a["families"] if f["verdict"] in HIGH and f["key"] != TARGET.get(sid) and sid in TARGET],
           "cands": [(c["id"], c["p"]) for c in (fam or {}).get("candidates", [])], "tests": (fam or {}).get("tests", {}), "none": a["none"], "unexplained": a["unexplained"]}
    return out


def report(res: list[dict]) -> str:
    rows, wrong, top_ok, top_n, cap_bad, buckets, tests = [], 0, 0, 0, 0, {i: [0, 0] for i in range(4)}, {}
    by, other_wrong = {}, {}
    for r in res:
        by.setdefault(r["sid"], []).append(r)
    for sid, rs in sorted(by.items(), key=lambda x: int(x[0][1:])):
        exp = rc.SCENES[sid]["expect"]
        side = exp.get("side")
        sides = side if isinstance(side, tuple) else (side,)
        ok_sides = {SIDE.get(x) for x in sides if x in SIDE}
        if not ok_sides and exp.get("top"):  # (a scene naming only its first candidate: that candidate's side)
            from app.causeanalysis.analyze import RULES
            ok_sides = {RULES[t][0] for t in (exp["top"] if isinstance(exp["top"], tuple) else (exp["top"],))}
        w = sum(1 for r in rs for h in r["any_high"] if h not in ok_sides)
        other_wrong[sid] = sum(1 for r in rs for h in r.get("other_high", []) if h not in ok_sides)  # (a by-product family saying "높음" on a wrong side)
        wrong += w
        tops = exp.get("top")
        tops = tops if isinstance(tops, tuple) else (tops,) if tops else ()
        t_ok = sum(1 for r in rs if tops and any(t in [c[0] for c in r["cands"][:2]] for t in tops))
        if exp.get("before"):  # (X11: the first candidate ahead of the named one)
            def ahead(r):
                ids = [c[0] for c in r["cands"]]
                return tops[0] in ids and (exp["before"] not in ids or ids.index(tops[0]) < ids.index(exp["before"]))
            t_ok = sum(1 for r in rs if ahead(r))
        if tops:
            top_ok += t_ok
            top_n += len(rs)
        if sid == "X4":
            cap_bad += sum(1 for r in rs if any(p > 0.60 + 1e-9 for _, p in r["cands"]))
        for r in rs:  # the calibration: a candidate's probability against "it is the expected first"
            for cid, p in r["cands"]:
                if tops:
                    buckets[min(3, int(p * 4))][0] += cid in tops
                    buckets[min(3, int(p * 4))][1] += 1
        for t, want in (exp.get("tests") or {}).items():
            got = [r["tests"].get(t) for r in rs]
            key = TESTMAP.get(t, {}).get(want, want)
            okc = sum(1 for g in got if g is None or g == key)
            said = sum(1 for g in got if g == key)
            tests.setdefault(t, [0, 0, 0])
            tests[t][0] += okc
            tests[t][1] += len(got)
            tests[t][2] += said
        verdicts = {}
        for r in rs:
            verdicts[r["verdict"]] = verdicts.get(r["verdict"], 0) + 1
        none_ok = all(r["none"] for r in rs) if side == "none" else all(r["unexplained"] or not r["families"] for r in rs) if side == "other" else None
        rows.append(f"| {sid} | {rc.SCENES[sid]['name']} | {' · '.join(f'{k} {v}' for k, v in sorted(verdicts.items(), key=lambda x: -x[1]))} | "
                    f"{(str(t_ok) + '/' + str(len(rs))) if tops else ('찾은 것 없음 ' + ('✓' if none_ok else '✗') if side == 'none' else '사전에 없음 ' + ('✓' if none_ok else '✗') if side == 'other' else '—')} | {w} |")
    out = ["| 장면 | 이름 | 판정 말 (시드 수) | 기대한 1위가 1 · 2위 | 틀린 쪽을 \"높음\" |", "|---|---|---|---|---|"] + rows
    out += ["", "| 기준 (10장) | 결과 | 기준값 | 통과 |", "|---|---|---|---|",
            f"| 틀린 쪽을 \"가능성이 높음\" 이라 한 장면 | {wrong} | 0 | {'✓' if wrong == 0 else '✗'} |",
            f"| 기대한 1위 후보가 1위 또는 2위 | {top_ok}/{top_n} ({round(100 * top_ok / max(1, top_n))} %) | ≥ 90 % | {'✓' if top_ok >= 0.9 * top_n else '✗'} |",
            f"| 롤 1개 장면에서 60 % 넘는 후보 | {cap_bad} | 0 | {'✓' if cap_bad == 0 else '✗'} |",
            f"| (참고) 넣은 것이 아닌 현상이 틀린 쪽을 \"높음\" | {sum(other_wrong.values())} ({', '.join(f'{k} {v}' for k, v in other_wrong.items() if v) or '없음'}) | 0 | {'✓' if not sum(other_wrong.values()) else '✗'} |"]
    for i, (a, n) in buckets.items():
        lo = 25 * i
        out.append(f"| 추정 확률 {lo} ~ {lo + 25} % 의 후보가 실제 1위인 비율 | {a}/{n} ({round(100 * a / max(1, n))} %) | ≥ {lo} % | {'✓' if n == 0 or a / n >= lo / 100 else '✗'} |")
    for t, (a, n, said) in sorted(tests.items()):
        out.append(f"| 시험 {t}: 기대대로 또는 판정 불가 (그 말로 {said}/{n}) | {a}/{n} ({round(100 * a / max(1, n))} %) | ≥ 90 % | {'✓' if a >= 0.9 * n else '✗'} |")
    return "\n".join(out)


def main(seeds: int, size: float, out: str | None, n_rolls: int | None = None) -> None:
    jobs = [(sid, s, size, n_rolls) for sid in rc.SCENES for s in range(seeds)]
    p = Pool(8)
    try:  # (end the workers normally — terminate() kills them before they release their named semaphores: macOS leaks them, RC6 N2-2)
        res = p.map(one, jobs, chunksize=2)
        p.close()
    except BaseException:
        p.terminate()
        raise
    finally:
        p.join()
    if out:
        Path(out).write_text(json.dumps(res), encoding="utf-8")
    print(report(res))


if __name__ == "__main__":
    main(int(sys.argv[1]), float(sys.argv[2]), sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != "-" else None, int(sys.argv[4]) if len(sys.argv) > 4 else None)
