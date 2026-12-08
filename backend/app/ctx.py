"""7-나 걸음 1 (S7_rc6_걸음0_7나 §1 · 공통 §1 `useCtx`): the context of a roll · Bar window — what the equipment and cause steps
already found, by name, READ ONLY (nothing reckoned here · the cause analysis never started — U-166 ④).

Seven names; each slot is {state, data?, why?, act?}:
  ready    — read from its source
  missing  — its source has not been made yet: `act` says what makes it ('cause' = [원인 분석 ▸] · 'l1' = [계산])
  none     — made, and nothing there (e.g. no phenomenon mark on this roll)
  later    — not wired yet (its rc6 step) — the screen shows nothing for it
The answer's stamp follows the cause ledger (a new cause verdict → the windows ask again — 동기화 라).
"""
from __future__ import annotations

from collections.abc import Callable

NAMES = ("eq", "model", "roll", "bar", "span", "band", "action")
LATER = {"model": "7-나 걸음 2(현상 지도 B 의 가름)"}


def slot(state: str, data=None, why: str | None = None, act: str | None = None) -> dict:
    out: dict = {"state": state}
    if data is not None:
        out["data"] = data
    if why:
        out["why"] = why
    if act:
        out["act"] = act
    return out


def gather(eq: str | None, product: str | None, rolls: list[str], bar: str | None, *,
           ledger: Callable[[], dict], models: Callable[[], dict] = dict, states: Callable[[str, list[str]], dict | None],
           norm: Callable[[str], dict | None], answer_for: Callable[[str, str], tuple[dict, int, list[str]] | None],
           band: Callable[[str, str, list[str]], tuple[list[dict], int] | None] = lambda e, p, r: None,
           action: Callable[[str, list[str]], tuple[list[dict], dict[str, tuple[str, str]]] | None] = lambda e, r: None) -> dict:
    """The seven slots for a target (equipment · model · rolls · bar — what the window has). Readers are given (tests: fakes)."""
    out: dict = {}
    # ctx.eq — the cause ledger's entry of the equipment (검토 S7-125 ①: the equipment's verdict is kept even when another model's —
    #  then ready with a faint tag 'another model (CM17) · its date'; the ledger keeps one entry per equipment, its latest)
    if not eq:
        out["eq"] = slot("none", why="설비 없음")
    else:
        own = (models() or {}).get(f"{eq}|{product}") if product else None  # (검토 S7-126: the window's model's own verdict first)
        e = own or (ledger() or {}).get(eq)
        if not e:
            out["eq"] = slot("missing", why="원인 분석 전", act="cause")
        else:
            data = {k: e.get(k) for k in ("verdict", "side", "pct", "keys", "product", "rolls", "at")}
            if product and e.get("product") and e.get("product") != product:
                data["other_model"] = e.get("product")
            out["eq"] = slot("ready", data)
    # ctx.roll — the L1 states of the rolls (the phenomena marked on them)
    if not (eq and rolls):
        out["roll"] = slot("none", why="롤 없음")
    else:
        s = states(eq, rolls) or {}
        if not s or all(st == "pending" for v in s.values() for st in (v or {}).values()):
            out["roll"] = slot("missing", why="설비 분석 전", act="l1")
        else:
            marked = {r: [ph for ph, st in (v or {}).items() if st == "hit"] for r, v in s.items()}
            out["roll"] = slot("ready" if any(marked.values()) else "none", {"states": s, "marked": marked}, None if any(marked.values()) else "표지 없음")
    # ctx.bar — the bar's indices against its equipment × model's usual (U-140 · barnorm)
    if not bar:
        out["bar"] = slot("none", why="bar 없음")
    else:
        n = norm(bar)
        out["bar"] = slot("ready", n) if n else slot("missing", why="평소 값 없음", act="l1")
    # ctx.span — per roll (검토 S7-125 ②): the newest cause answer already made that holds the roll (none of its bars left out) —
    #  its places of THAT roll; a roll without one is missing alone ('구간 n / m 롤'). Never started here.
    if not (eq and rolls):
        out["span"] = slot("none", why="롤 없음")
    else:
        per = {}
        for r in rolls:
            got = answer_for(eq, r)
            per[r] = None if got is None else {"places": spans(got[0], got[1]), "with": got[2]}
        n = sum(1 for v in per.values() if v is not None)
        out["span"] = slot("ready", {"rolls": per, "n": n, "of": len(rolls)}) if n else slot("missing", why="원인 분석 전", act="cause")
    # ctx.band — R3 (검토 S7-148 §2-2): the same equipment × model's other rolls (the window's own left out) — their roll-trend
    #  series as kept; `band` gives (their series, how many other rolls there are). Under MIN_ROLLS with a file: none, said.
    if not (eq and product and rolls):
        out["band"] = slot("none", why="설비 × 모델 · 롤 없음")
    else:
        from .ctxband import MIN_ROLLS, bands
        got = band(eq, product, rolls)
        ser, total = got if got else ([], 0)
        if len(ser) < MIN_ROLLS:
            out["band"] = slot("none", {"rolls": len(ser), "of": total}, f"같은 설비 × 모델의 롤이 모자람({len(ser)})")
        else:
            out["band"] = slot("ready", {**bands(ser), "of": total})
    # ctx.action — R7: the equipment's records (설비 기록) that fall between the window's rolls — each with the rolls drawn
    #  before and after it (a record before the first roll or after the last: not between — not drawn). None: '조치 기록 없음'.
    if not (eq and rolls):
        out["action"] = slot("none", why="롤 없음")
    else:
        got = action(eq, rolls)
        recs, times = got if got else ([], {})
        between = actions(recs, times)
        out["action"] = slot("ready", {"records": between, "all": len(recs)}) if between else slot("none", {"all": len(recs)}, "조치 기록 없음")
    for k, why in LATER.items():
        out[k] = slot("later", why=why)
    return {k: out[k] for k in NAMES}


def spans(res: dict, i: int) -> list[dict]:
    """The found families' places for the answer's roll i (S7_rc6_걸음0_7나 §1 ctx.span): settle = bars 1 ~ that roll's settled_at ·
    sway = that roll's windows (ridge_x · cumulative layers) · radius = the whole roll (fitted with the answer's rolls together) ·
    a camera family = its camera (tests). Only what the answer carries."""
    def at(v):
        return v[i] if isinstance(v, list) and i < len(v) else (None if isinstance(v, list) else v)
    out = []
    for f in res.get("families") or []:
        k = f.get("key")
        if not k or (not f.get("candidates") and k not in ("settle", "radius", "sway")):
            continue
        e: dict = {"ph": k, "verdict": f.get("verdict")}
        if k == "settle":
            sa = at(f.get("settled_at"))
            if sa is None:
                continue
            e["bars"] = [1, sa]
        elif k == "sway":
            rx = at(f.get("ridge_x"))
            if not rx:
                continue
            e["ridge_x"] = rx
            e["period"] = f.get("period_layers")
        elif k == "radius":
            e["whole_roll"] = True
            e["together"] = True  # (fitted over the answer's rolls together — the tooltip says with which)
        elif k.startswith("cam_"):
            e["tests"] = {t: v for t, v in (f.get("tests") or {}).items() if t in ("relation", "step")}
        out.append(e)
    return out


def actions(records: list[dict], times: dict[str, tuple[str, str]]) -> list[dict]:
    """R7: the records between the rolls (times: roll → (first bar's start, last bar's start), ISO) — each with the rolls
    before (ended before it) and after (started at or after it), in time order; a roll running across it is in neither."""
    from datetime import datetime

    def t(x):
        try:
            return datetime.fromisoformat(str(x).replace("Z", "").replace(" ", "T"))
        except ValueError:
            return None
    rs = sorted(((r, t(a), t(b)) for r, (a, b) in times.items() if t(a) and t(b)), key=lambda x: x[1])
    out = []
    for rec in records:
        at = t(rec.get("at"))
        if at is None:
            continue
        before = [r for r, _a, b in rs if b < at]
        after = [r for r, a, _b in rs if a >= at]
        if before and after:
            out.append({**{k: rec.get(k) for k in ("id", "at", "kind", "memo")}, "before": before, "after": after})
    return out
