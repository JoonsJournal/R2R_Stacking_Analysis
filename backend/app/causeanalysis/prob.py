"""RC6 추정 확률 (docs/RC6_CAUSE_ANALYSIS.md 5, D26): one score point = "twice as likely". Read by the roll view's
diagnosis panel and the cause analysis alike (one place).

  w(h)     = the side's prior ÷ that side's candidates × 2^score(h)     (a side without candidates drops out)
  w(other) = the other causes' prior                                      (always kept)
  p(h)     = w(h) ÷ Σ w

Bounded by the evidence level (1: one roll · 2: three rolls or more of one equipment · 3+): a candidate and a side at most
60 / 80 / 90 %; the excess is "아직 가르지 못한 몫". The range (5.3): each evidence bundle left out once, the roll : equipment
priors at 2 : 1 and 1 : 2 — the smallest and largest of those."""
from __future__ import annotations

PRIOR = {"roll": 0.40, "equip": 0.40, "camera": 0.12, "other": 0.08}
CAP = {1: 0.60, 2: 0.80, 3: 0.90}
SCORE = {1: (-4, 2), 2: (-4, 4), 3: (-4, 4)}


def _p(cands: list[dict], prior: dict[str, float], level: int, cap_: float | None = None) -> dict:
    sides = {c["side"] for c in cands}
    n = {s: sum(1 for c in cands if c["side"] == s) for s in sides}
    w = {c["id"]: prior[c["side"]] / n[c["side"]] * 2.0 ** c["score"] for c in cands}
    tot = sum(w.values()) + prior["other"]
    p = {k: v / tot for k, v in w.items()}
    cap = min(CAP[min(level, 3)], cap_) if cap_ is not None else CAP[min(level, 3)]  # (cap_: RC6 검토 R6-1 — 3 ~ 4 rolls a tendency only)
    undecided = 0.0
    for k in p:  # a candidate over the cap
        if p[k] > cap:
            undecided += p[k] - cap
            p[k] = cap
    side = {s: sum(p[c["id"]] for c in cands if c["side"] == s) for s in sides}
    for s, v in side.items():  # a side over the cap: its candidates scaled down
        if v > cap:
            k = cap / v
            for c in cands:
                if c["side"] == s:
                    undecided += p[c["id"]] * (1 - k)
                    p[c["id"]] *= k
            side[s] = cap
    return {"p": p, "side": side, "other": prior["other"] / tot, "undecided": undecided}


def clip(score: float, level: int) -> float:
    lo, hi = SCORE[min(level, 3)]
    return max(lo, min(hi, score))


def probability(cands: list[dict], level: int, prior: dict[str, float] | None = None, cap: float | None = None) -> dict:
    """cands: [{id, side ('roll' | 'equip' | 'camera'), score, bundles {name: points}}] (score = the clipped sum of the
    bundles). → {p {id}, side {side}, other, undecided, range {id: [lo, hi]}, side_range, leans {id: bundle}}."""
    prior = prior or PRIOR
    base = _p(cands, prior, level, cap)
    tries = []
    for b in sorted({b for c in cands for b in c.get("bundles", {})}):  # each bundle left out once
        cc = [{**c, "score": clip(c["score"] - c.get("bundles", {}).get(b, 0), level)} for c in cands]
        tries.append((b, _p(cc, prior, level, cap)))
    for r, e in ((2, 1), (1, 2)):  # the priors roll : equipment at 2 : 1 and 1 : 2
        tot = prior["roll"] + prior["equip"]
        pr = {**prior, "roll": tot * r / (r + e), "equip": tot * e / (r + e)}
        tries.append((f"prior {r}:{e}", _p(cands, pr, level, cap)))
    rng, leans = {}, {}
    for c in cands:
        vals = [base["p"][c["id"]]] + [t["p"][c["id"]] for _, t in tries]
        rng[c["id"]] = [min(vals), max(vals)]
        if rng[c["id"]][1] - rng[c["id"]][0] > 0.30:  # 5.3: "근거 하나에 크게 기댐" — the bundle that moves it most
            leans[c["id"]] = max(tries, key=lambda t: abs(t[1]["p"][c["id"]] - base["p"][c["id"]]))[0]
    side_rng = {s: [min([base["side"][s]] + [t["side"].get(s, 0.0) for _, t in tries]), max([base["side"][s]] + [t["side"].get(s, 0.0) for _, t in tries])]
                for s in base["side"]}
    return {**base, "range": rng, "side_range": side_rng, "leans": leans}


def strength(p: float) -> str:
    """5.4 the candidate's strength (the roll view's word)."""
    return "강함" if p >= 0.60 else "보통" if p >= 0.25 else "약함" if p >= 0.05 else "배제"


def short_of(n_rolls: int, why: str | None) -> str:
    """No roll it can stand on (review S5-20 §2 ①: "롤 0개" read as "no roll" beside a roll shown) — what is short."""
    return f"견줄 롤이 모자람 — {why}" if why else "견줄 롤이 모자람 — 판정할 수 있는 롤이 없음"


def verdict(res: dict, level: int, n_rolls: int = 1, why: str | None = None) -> str:
    """5.4 the verdict words. n_rolls: the rolls it stands on (level 1 = fewer than rolls_compare — "롤 2개" was said "롤 1개");
    why: when none — the first roll's own reason (its bars too few)."""
    s, sr = res["side"], res["side_range"]
    if level <= 1:
        if not s:
            return "후보 없음"
        return short_of(n_rolls, why) if n_rolls < 1 else f"가를 수 없음 (롤 {n_rolls}개)"
    if s.get("equip", 0) >= 0.70 and sr.get("equip", [0])[0] >= 0.50:
        return "설비 쪽 가능성이 높음"
    if s.get("roll", 0) >= 0.70 and sr.get("roll", [0])[0] >= 0.50:
        return "롤 쪽 가능성이 높음"
    if s.get("camera", 0) >= 0.50:
        return "측정(카메라)일 가능성 — 실제 변형이 아닐 수 있음"
    if res["other"] >= 0.40:
        return "사전에 맞는 후보가 없음"
    return "가를 수 없음"


def pct(p: float) -> str:
    """5.1: 5 % steps, "5 % 미만" · "90 % 이상"."""
    if p < 0.05:
        return "5 % 미만"
    if p > 0.90:
        return "90 % 이상"
    return f"{int(round(p * 20) * 5)} %"
