"""상황 점검 (PLAN E5b, 5.11): while a load waits, a short check on a connection of its own — login, ping
(SELECT 1), one row (TOP 1, NOLOCK), the rows of the last hour (COUNT, Time index) — each timed, the whole
check stopped at LIMIT_S (a step not reached in time is "시간 초과"). Read-only, the load untouched."""

from __future__ import annotations

import threading
import time
from datetime import datetime, timedelta

from . import cancel, conn, query

LIMIT_S = 5.0


def check(site, now: datetime, limit_s: float = LIMIT_S) -> dict:
    """{steps: [{key, title, ms | None, ok, note}], elapsed_s, timed_out}."""
    t0 = time.perf_counter()
    token = cancel.CancelToken()
    timer = threading.Timer(limit_s, token.cancel)
    timer.daemon = True
    timer.start()
    steps: list[dict] = []
    left = [("ping", "핑 (SELECT 1)"), ("one_row", "1행 읽기 (TOP 1)"), ("count_1h", "최근 1시간 행 수 (COUNT)")]

    def step(key, title, fn):
        t = time.perf_counter()
        try:
            note = fn()
            steps.append({"key": key, "title": title, "ms": round((time.perf_counter() - t) * 1000, 1), "ok": True, "note": note})
            return True
        except InterruptedError:
            steps.append({"key": key, "title": title, "ms": None, "ok": False, "note": "시간 초과"})
        except Exception as e:  # noqa: BLE001 — shown as the step's failure, class name only
            steps.append({"key": key, "title": title, "ms": round((time.perf_counter() - t) * 1000, 1), "ok": False,
                          "note": "시간 초과" if token() else f"실패 ({type(e).__name__})"})
        return False

    box: dict = {}

    def login():  # in a thread: a login cannot be interrupted, the check gives up on it at the limit
        try:
            box["c"] = conn.connect(site.target)[0]
        except Exception as e:  # noqa: BLE001
            box["e"] = e
    th = threading.Thread(target=login, daemon=True)
    t = time.perf_counter()
    th.start()
    th.join(limit_s)
    c = box.get("c")
    if c is None:
        note = "시간 초과" if th.is_alive() else f"실패 ({type(box.get('e')).__name__})"
        steps.append({"key": "login", "title": "로그인 (새 연결)", "ms": None if th.is_alive() else round((time.perf_counter() - t) * 1000, 1),
                      "ok": False, "note": note})
        steps += [{"key": k, "title": ti, "ms": None, "ok": False, "note": "로그인 안 됨"} for k, ti in left]
    else:
        steps.append({"key": "login", "title": "로그인 (새 연결)", "ms": round((time.perf_counter() - t) * 1000, 1), "ok": True, "note": None})
        try:
            cur = c.cursor()
            idx, tc = query.ident(site.col("index")), query.ident(site.col("time"))

            def ping():
                cancel.run(cur, "SELECT 1", (), token)
            def one():
                sql = f"SELECT TOP 1 {idx}, {tc} FROM {query.table(site)} ORDER BY {idx} DESC"
                query.assert_nolock(sql)
                r = cancel.run(cur, sql, (), token)
                return f"마지막 행 {r[0][1]:%Y-%m-%d %H:%M:%S}" if r and r[0][1] is not None else "행 없음"
            def count():
                f = query.Filter(t_from=now - timedelta(hours=1), t_to=now)
                sql, params = query.count_sql(site, f)
                query.assert_nolock(sql)
                return f"{int(cancel.run(cur, sql, params, token)[0][0] or 0):,}행"
            for (k, ti), fn in zip(left, (ping, one, count)):
                if token() or not step(k, ti, fn):
                    done = {s["key"] for s in steps}
                    steps += [{"key": k2, "title": t2, "ms": None, "ok": False, "note": "시간 초과" if token() else "앞 단계 실패"}
                              for k2, t2 in left if k2 not in done]
                    break
        finally:
            try:
                c.close()
            except Exception:  # noqa: BLE001
                pass
    timer.cancel()
    return {"steps": steps, "elapsed_s": round(time.perf_counter() - t0, 2), "timed_out": bool(token()), "limit_s": limit_s}
