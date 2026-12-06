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
LATER = {"model": "7-나 걸음 2(현상 지도 B 의 가름)", "band": "7-나 걸음 4(기준 띠)", "action": "7-나 걸음 4(조치의 앞뒤)"}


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
           ledger: Callable[[], dict], states: Callable[[str, list[str]], dict | None],
           norm: Callable[[str], dict | None], cause_peek: Callable[[str, list[str]], dict | None]) -> dict:
    """The seven slots for a target (equipment · model · rolls · bar — what the window has). Readers are given (tests: fakes)."""
    out: dict = {}
    # ctx.eq — the cause ledger's entry of the equipment (made when a cause answer was made)
    if not eq:
        out["eq"] = slot("none", why="설비 없음")
    else:
        e = (ledger() or {}).get(eq)
        out["eq"] = slot("ready", {k: e.get(k) for k in ("verdict", "side", "pct", "keys", "product", "rolls", "at")}) if e else slot("missing", why="원인 분석 전", act="cause")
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
    # ctx.span — the phenomena's places from the cause answer of these rolls, only if already made
    if not (eq and rolls):
        out["span"] = slot("none", why="롤 없음")
    else:
        res = cause_peek(eq, rolls)
        if res is None:
            out["span"] = slot("missing", why="원인 분석 전", act="cause")
        else:
            out["span"] = slot("ready", spans(res))
    for k, why in LATER.items():
        out[k] = slot("later", why=why)
    return {k: out[k] for k in NAMES}


def spans(res: dict) -> list[dict]:
    """Per found family its places (S7_rc6_걸음0_7나 §1 ctx.span): settle = bars 1 ~ settled_at · sway = the windows' cumulative
    layers (ridge_x) · radius = the whole roll · a camera family = its camera · roll. Only what the answer carries."""
    out = []
    for f in res.get("families") or []:
        k = f.get("key")
        if not k or not f.get("candidates") and k not in ("settle", "radius", "sway"):
            continue
        e: dict = {"ph": k, "verdict": f.get("verdict")}
        if k == "settle" and f.get("settled_at") is not None:
            e["bars"] = [1, f["settled_at"]]
        elif k == "sway" and f.get("ridge_x"):
            e["ridge_x"] = f["ridge_x"]
            e["period"] = f.get("period_layers")
        elif k == "radius":
            e["whole_roll"] = True
        elif k.startswith("cam_"):
            e["tests"] = {t: v for t, v in (f.get("tests") or {}).items() if t in ("relation", "step")}
        out.append(e)
    return out
