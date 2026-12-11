"""v0.7 2판 4단계 차례 3 — the server adapter's jobs (docs/v070/arch/ARCH_04 6.5 · 6.6 · 6.7; frontend core/results
`Server`): every job of the server whatever its dataset, with the stamps now (data per dataset · settings per analysis
· the server's start); one job asked by a place (it attaches); [취소] = that place leaves; a stop for everyone. The
answers of the data endpoints carry their stamp in headers (main.py `stamp_headers`). The engine (barshape) is not
touched — this is only who waits, in what order, and which version an answer is of.
"""
from __future__ import annotations

from typing import Callable

from fastapi import APIRouter, HTTPException, Query

from . import compjobs, rebuild

LOAD = "load:"  # (8단계 §3-2: a DB · file load in the same list — its id kept apart from the computations')


def load_rows() -> list[dict]:
    """The loads not finished, in the 2판 shape (core/results `Job`) — the status line's one list counts them with the computations
    (8단계 §3-2: the app's adapter; the server's one /tasks is rc8). Queued · running · cancelling."""
    from .jobs import jobs as loads
    out = []
    for j in list(loads.jobs.values()):
        if j.status not in ("queued", "running", "cancelling"):
            continue
        sn = j.snapshot()
        st = {s["key"]: s for s in sn.get("stages", [])}
        cur = st.get(sn.get("stage") or "", {})
        out.append({"id": f"{LOAD}{j.id}", "kind": "load", "status": "queued" if j.status == "queued" else "running", "ahead": 0,
                    "stage": cur.get("title") or sn.get("stage"), "n": sn.get("n"), "total": sn.get("total"), "etaS": sn.get("eta_s"),
                    "waiters": 1, "error": None, "why": None, "root": None, "steady": False,
                    "stages": [{"label": s["title"], "state": s["state"], "n": None, "total": None} for s in sn.get("stages", [])],
                    "fraction": sn.get("progress"), "elapsedS": sn.get("elapsed_s"), "source": getattr(j, "source", None)})
    return out


def router(data_stamps: Callable[[], dict[str, str]], set_stamps: Callable[[], dict[str, str]], boot: str) -> APIRouter:
    r = APIRouter(prefix="/q")

    def stamp() -> dict:
        return {"data": data_stamps(), "set": set_stamps(), "boot": boot}

    @r.get("/jobs")
    def jobs():
        """Every running or queued job (any dataset) and the stamps now — the status line reads this on its period."""
        return {"jobs": [j.public() for j in compjobs.running()] + load_rows(), "stamp": stamp()}

    @r.get("/jobs/{job_id}")
    def job(job_id: str, waiter: str = Query(..., min_length=1, max_length=80)):
        """One job; the asking place attaches (asking again keeps it attached). 404 = gone (restart · forgotten)."""
        j = compjobs.get(job_id)
        if j is None:
            raise HTTPException(404, "그 작업이 없습니다 — 서버가 다시 켜졌거나 오래되어 정리됨")
        if j.status in ("running", "queued"):
            compjobs.attach(j, waiter)
        return j.public()

    @r.post("/jobs/{job_id}/leave")
    def leave(job_id: str, waiter: str = Query(..., min_length=1, max_length=80), grace: bool = False):
        """[취소]: this place stops waiting — the job stops only when no place waits any more."""
        j = compjobs.leave(job_id, waiter, grace)  # (grace: the page went — a reload asks again within it)
        if j is None:
            raise HTTPException(404, "그 작업이 없습니다")
        return j.public()

    @r.post("/jobs/{job_id}/stop")
    def stop(job_id: str):
        """Stop for everyone (the status line asks first when others wait). A load (load:<id>): its own cancel — refused while
        the data set is being written (409, the load's own words)."""
        if job_id.startswith(LOAD):
            from .jobs import jobs as loads
            lj = loads.jobs.get(job_id[len(LOAD):])
            if lj is None:
                raise HTTPException(404, "그 작업이 없습니다")
            if loads.cancel(lj) == "saving":
                raise HTTPException(409, "데이터 세트를 쓰는 중이라 그만둘 수 없습니다 — 곧 끝남")
            return next((x for x in load_rows() if x["id"] == job_id), {"id": job_id, "kind": "load", "status": "cancelled"})
        j = compjobs.stop(job_id)
        if j is None:
            raise HTTPException(404, "그 작업이 없습니다")
        if j.steady:
            raise HTTPException(409, "데이터 세트를 다시 만드는 일은 멈출 수 없습니다 — 기다리지 않아도 일은 계속됩니다")
        return j.public()

    @r.get("/roots/{ds_id}/open")
    def open_root(ds_id: str, waiter: str = Query(..., min_length=1, max_length=80)):
        """S4-24: a dataset to open — ready now, or the job that makes it again for this version (the place attaches;
        [기다리지 않기] = leave — the job goes on). Answers at once (the tree is read when it says ready)."""
        try:
            return rebuild.open_root(ds_id, waiter)
        except KeyError:
            raise HTTPException(404, "그 데이터 세트가 없습니다") from None

    return r
