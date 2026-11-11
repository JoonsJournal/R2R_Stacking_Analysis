"""Why a load is waiting for the DB (PLAN E5a, 5.11) — measured from this side only (no server rights).

Inputs: the phase of the oldest running statement (connect / first_row = sent, no row yet / receive = rows
coming), how long it has waited, the latest ping on a separate pooled connection (SELECT 1 every 5 s while
waiting), the current receive rate and the site's usual values (site_stats: moving medians). A cause is
given once the wait is long — WAIT_S or more, or USUAL_X × the usual — and every text says "가능성이 큼"
with the numbers it rests on (a guess from outside, never a fact about the server).

| phase      | ping                   | rate              | cause                       |
|------------|------------------------|-------------------|-----------------------------|
| connect    | —                      | —                 | connect   연결 지연          |
| first_row  | normal (≤ 3 × usual)   | —                 | db_busy   DB 처리 중         |
| first_row  | slow                   | —                 | server_or_network           |
| receive    | normal                 | ≤ usual / 5       | transfer  전송 느림          |
| any        | failed                 | —                 | disconnected 연결 끊김       |
| done 0 행  | —                      | — (recent period) | lag       반영 지연          |
"""

from __future__ import annotations

WAIT_S = 10.0  # a wait this long always gets a cause
USUAL_X = 3.0  # … or this many times the usual (when the usual is known)
SLOW_RATE = 0.2  # receive rate ≤ 1/5 of the usual = 전송 느림
PING_SLOW_MS = 200.0  # a slow ping above this reads as the network rather than the server

TITLES = {"connect": "연결 지연", "db_busy": "DB 처리 중", "server_busy": "DB 서버 바쁨", "network": "네트워크 느림",
          "transfer": "전송 느림", "disconnected": "연결 끊김", "lag": "반영 지연"}


def _x(v: float | None, usual: float | None) -> float | None:
    return v / usual if v is not None and usual else None


def _fmt_s(s: float) -> str:
    return f"{s:.0f}초" if s >= 10 else f"{s:.1f}초"


def long_wait(waited_s: float, usual_s: float | None) -> bool:
    return waited_s >= WAIT_S or (usual_s is not None and usual_s > 0 and waited_s >= USUAL_X * usual_s and waited_s >= 2.0)


def lights(phase: str, waited_s: float, ping: dict | None, usual: dict, rate: float | None) -> dict:
    """Three lamps — network (ping), DB processing (wait for the first row), transfer (rows/s): ok | slow | bad | idle."""
    up = usual.get("ping_ms")
    if ping is None:
        net = "idle"
    elif not ping.get("ok"):
        net = "bad"
    else:
        x = _x(ping.get("rtt_ms"), up)
        net = "slow" if (x is not None and x > USUAL_X) or (ping.get("rtt_ms") or 0) > PING_SLOW_MS else "ok"
    if phase == "first_row":
        db = "slow" if long_wait(waited_s, usual.get("first_row_s")) else "ok"
    else:
        db = "ok" if phase in ("receive", "done") else "idle"
    if phase == "receive" and rate is not None and usual.get("rows_per_s"):
        tr = "slow" if rate <= SLOW_RATE * usual["rows_per_s"] else "ok"
    else:
        tr = "idle"
    return {"network": net, "db": db, "transfer": tr}


def classify(phase: str, waited_s: float, ping: dict | None, usual: dict, rate: float | None = None,
             rows: int | None = None, recent: bool = False, retry: int = 0) -> dict | None:
    """The cause of a long wait: {code, title, text, lights}; None while the wait is not long (or nothing waits).
    usual = {ping_ms, first_row_s, rows_per_s, login_ms} (any may be None — the fixed WAIT_S applies then)."""
    lamp = lights(phase, waited_s, ping, usual, rate)

    def out(code: str, text: str) -> dict:
        return {"code": code, "title": TITLES[code], "text": text, "lights": lamp}

    if phase == "done":
        if rows == 0 and recent:
            return out("lag", "받은 행이 없음 — 최근 20분 구간은 DB 반영이 늦을 가능성이 큼(조금 뒤 다시 로드)")
        return None
    if ping is not None and not ping.get("ok"):
        return out("disconnected", f"DB 응답이 없음({_fmt_s(waited_s)}) — 별도 연결 확인(SELECT 1)도 실패. "
                                   f"연결이 끊겼을 가능성이 큼{f' · 재연결 {retry}/3' if retry else ''}")
    if phase == "connect":
        if not long_wait(waited_s, (usual.get("login_ms") or 0) / 1000 or None):
            return None
        um = usual.get("login_ms")
        return out("connect", f"DB 서버 로그인에 {_fmt_s(waited_s)}째(평소 {um:.0f} ms) — 네트워크나 DB 서버의 로그인 처리가 "
                              "느릴 가능성이 큼" if um else f"DB 서버 로그인에 {_fmt_s(waited_s)}째 — 네트워크나 DB 서버의 로그인 처리가 느릴 가능성이 큼")
    if phase == "first_row":
        uf = usual.get("first_row_s")
        if not long_wait(waited_s, uf):
            return None
        times = f"평소의 {waited_s / uf:.0f}배, " if uf else ""
        base = f"DB 가 조회를 처리하는 중 — {times}{_fmt_s(waited_s)}째(평소 {_fmt_s(uf)})" if uf else \
            f"DB 가 조회를 처리하는 중 — {_fmt_s(waited_s)}째"
        rtt, up = (ping or {}).get("rtt_ms"), usual.get("ping_ms")
        if ping is None or rtt is None:
            return out("db_busy", f"{base}. 네트워크 확인 전 — DB 서버 부하나 무거운 조회일 가능성이 큼")
        if lamp["network"] == "ok":
            return out("db_busy", f"{base}. 네트워크 정상(핑 {rtt:.0f} ms{f', 평소 {up:.0f}' if up else ''}) → "
                                  "DB 서버 부하나 무거운 조회일 가능성이 큼")
        if rtt > PING_SLOW_MS:
            return out("network", f"{base}. 핑도 {rtt:.0f} ms{f'(평소 {up:.0f})' if up else ''} — 네트워크가 느릴 가능성이 큼")
        return out("server_busy", f"{base}. 핑도 평소의 {rtt / up:.0f}배({rtt:.0f} ms) — DB 서버 전체가 바쁠 가능성이 큼"
                   if up else f"{base}. 핑도 느림({rtt:.0f} ms) — DB 서버 전체가 바쁠 가능성이 큼")
    if phase == "receive":
        ur = usual.get("rows_per_s")
        if rate is None or not ur or rate > SLOW_RATE * ur or waited_s < 2.0:
            return None
        if lamp["network"] == "slow":
            return out("network", f"행 받는 속도 {rate:,.0f}행/s(평소 {ur:,.0f}) · 핑 {(ping or {}).get('rtt_ms', 0):.0f} ms — "
                                  "네트워크가 느릴 가능성이 큼")
        return out("transfer", f"행 받는 속도 {rate:,.0f}행/s — 평소({ur:,.0f})의 {rate / ur * 100:.0f}% · 네트워크 정상 → "
                               "전송(대역)이 느리거나 DB 가 결과를 천천히 내보낼 가능성이 큼")
    return None


def median_push(values: list, v: float, keep: int = 15) -> tuple[list, float]:
    """The moving window of the last `keep` values with v added, and its median (site_stats)."""
    vals = [*values[-(keep - 1):], float(v)]
    s = sorted(vals)
    n = len(s)
    med = s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2
    return vals, med
