"""Why a DB load waits (PLAN E5a, 5.11): a monitor thread per DB load job, once a second while the load is in
its DB stages — the longest-waiting statement (dbsource.cancel.CancelToken.oldest), a ping on a separate pooled
connection every PING_S while a statement waits ≥ PING_AFTER_S, the receive rate, the site's usual values
(site_stats) → barshape.dbsource.waitcause.classify. The job shows the result (stage line, three lamps, cause
text); the waits are counted for the load summary and the usual values updated at the end."""

from __future__ import annotations

import threading
import time

from barshape.dbsource import waitcause

PING_S = 5.0
PING_AFTER_S = 5.0
PING_TIMEOUT_S = 4.0


class WaitMonitor:
    def __init__(self, job, site, sp, stages: tuple[str, ...]):
        self.job, self.site, self.sp, self.stages = job, site, sp, stages
        self.usual = {}
        self.ping: dict | None = None
        self.pings: list[float] = []
        self.last_ping = 0.0
        self.rows_prev: tuple[float, int] | None = None
        self.rate: float | None = None
        self.state: dict | None = None  # the current wait shown on screen
        self.count = 0
        self.total_s = 0.0
        self.by_code: dict[str, float] = {}
        self._in_wait = False
        self._stop = threading.Event()

    def start(self) -> "WaitMonitor":
        from .. import site_stats
        self.usual = site_stats.usual(self.site.id)
        threading.Thread(target=self._loop, daemon=True, name=f"wait-{self.job.id}").start()
        return self

    def stop(self) -> None:
        self._stop.set()

    def _ping(self) -> None:
        box: dict = {}

        def go():
            box["r"] = self.sp.ping()
        t = threading.Thread(target=go, daemon=True)
        t.start()
        t.join(PING_TIMEOUT_S)
        r = box.get("r") or {"ok": False, "rtt_ms": None, "error": "timeout"}
        self.ping = {"ok": bool(r.get("ok")), "rtt_ms": r.get("rtt_ms"), "at": time.time()}
        if self.ping["ok"] and self.ping["rtt_ms"] is not None:
            self.pings.append(float(self.ping["rtt_ms"]))

    def tick(self) -> None:
        job = self.job
        now = time.monotonic()
        tr = job.transfer or {}
        rows = int(tr.get("rows") or 0)
        if self.rows_prev is not None and now > self.rows_prev[0]:
            self.rate = (rows - self.rows_prev[1]) / (now - self.rows_prev[0])
        self.rows_prev = (now, rows)
        if job.stage == "connect":
            st = {"phase": "connect", "waited_s": time.time() - job.stage_t0.get("connect", job.started), "what": "login"}
        else:
            st = job.token.oldest()
        if st is None and job.token.paused:  # E5b: paused between pages — keep pinging (when to resume)
            if time.time() - self.last_ping >= PING_S:
                self.last_ping = time.time()
                threading.Thread(target=self._ping, daemon=True).start()
            ping = self.ping if self.ping and time.time() - self.ping["at"] < 3 * PING_S else None
            self.state = {"phase": "paused", "what": None, "waited_s": round(time.time() - (job.token.paused_at or time.time()), 1),
                          "ping": ping and {k: ping[k] for k in ("ok", "rtt_ms")}, "usual": dict(self.usual), "rate": None,
                          "lights": None, "cause": None}
            self._in_wait = False
            return
        if st is None:
            self.state, self._in_wait = None, False
            return
        if st["waited_s"] >= PING_AFTER_S and time.time() - self.last_ping >= PING_S:
            self.last_ping = time.time()
            threading.Thread(target=self._ping, daemon=True).start()
        ping = self.ping if self.ping and time.time() - self.ping["at"] < 3 * PING_S else None
        usual = dict(self.usual)
        if st.get("what") not in ("page", "login"):
            usual["first_row_s"] = None  # the usual first-row wait is a download page's
        cause = waitcause.classify(st["phase"], st["waited_s"], ping, usual, rate=self.rate if st["phase"] == "receive" else None)
        self.state = {"phase": st["phase"], "what": st.get("what"), "waited_s": round(st["waited_s"], 1),
                      "ping": ping and {k: ping[k] for k in ("ok", "rtt_ms")}, "usual": usual,
                      "rate": None if self.rate is None else round(self.rate),
                      "lights": waitcause.lights(st["phase"], st["waited_s"], ping, usual, self.rate), "cause": cause}
        if cause:
            if not self._in_wait:
                self.count += 1
            self.total_s += 1.0
            self.by_code[cause["title"]] = self.by_code.get(cause["title"], 0.0) + 1.0
        self._in_wait = bool(cause)

    def _loop(self) -> None:
        while not self._stop.wait(1.0):
            if self.job.done_event.is_set() or self.job.stage not in self.stages:
                self.state = None
                if self.job.done_event.is_set() or self.job.stage not in self.stages:
                    break
            try:
                self.tick()
            except Exception:  # noqa: BLE001 — an explanation only, never stops a load
                pass

    def summary(self) -> dict:
        main = max(self.by_code, key=self.by_code.get) if self.by_code else None
        return {"n": self.count, "total_s": round(self.total_s), "main": main}

    def finish(self) -> None:
        """At the end: stop, and the measured pings / first-row waits into the site's usual values."""
        from .. import site_stats
        self.stop()
        fr = [s for w, s in self.job.token.first_rows if w == "page"]
        try:
            site_stats.record_waits(self.site.id, self.pings, fr)
        except Exception:  # noqa: BLE001
            pass
