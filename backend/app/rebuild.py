"""v0.7 2판 S4-24 (REVIEW_S4_11 · ARCH_04 6.7 "엔진 키가 바뀜"): opening a dataset that must be made again for this
version (another engine key, an older storage) is a job with progress — the stages, n of N, the time left — instead
of one request that waits minutes in silence (rc8: "계산 중 (n초)").

`open_root` answers at once: ready (in memory, or nothing to prepare — the tree can be read now), or the rebuild job
(started, or the running one — the asking place attaches). The job is `steady`: it goes on when nobody waits
([기다리지 않기]) and cannot be stopped (the worker writes the dataset's folder); it takes no turn of the 2판 limit,
so the other datasets go on. It does what an old frame's first request does (`store.get` — the same lock per dataset,
the same worker): whichever comes first makes it, the other waits for it. No tree without grades is shown before
(the old key's values are not this version's — review S4-24).
"""
from __future__ import annotations

import threading
import time

from . import compjobs

# (key, words) — the worker's stages (summary.prepare_at) and the two of this job
STAGES = [("wait", "차례를 기다림"), ("read", "읽기"), ("calc", "지수 계산"), ("group", "묶음"), ("save", "저장"),
          ("tables", "요약 표"), ("open", "열기")]
WEIGHTS = [0.0, 0.03, 0.72, 0.05, 0.12, 0.06, 0.02]  # (874 rolls on this PC: calc ≈ 7 min of ≈ 9 — S4-19)
POLL_S = 0.3


def needs(ds_id: str) -> bool:
    """Opening it means a preparation (not in memory and not ready on disk). KeyError for an unknown id."""
    from . import summary  # noqa: PLC0415
    from .store import store  # noqa: PLC0415
    with store.lock:
        if ds_id in store.views:
            return False
    path = store.registry.path(ds_id)
    if not (path / "dataset.json").exists():
        raise KeyError(ds_id)
    return not summary.ready(path, store.meta or store.load_meta())


def _run(ds_id: str):
    def fn(job: compjobs.CJob) -> None:
        from . import summary  # noqa: PLC0415
        from .store import store  # noqa: PLC0415
        path = store.registry.path(ds_id)
        box: dict = {}

        def go() -> None:
            try:
                store.get(ds_id)
            except BaseException as e:  # noqa: BLE001 — said by the job
                box["error"] = e
        th = threading.Thread(target=go, name=f"rebuild-{ds_id}", daemon=True)
        th.start()
        job.enter("wait")
        while th.is_alive():
            p = summary.read_progress(path)
            if p and p.get("stage") in dict(STAGES):
                if p["stage"] != job.stage:
                    job.enter(p["stage"], int(p.get("total") or 0))
                job.total = int(p.get("total") or job.total)
                job.n = int(p.get("n") or 0)
            th.join(POLL_S)
        if "error" in box:
            raise box["error"]
        job.enter("open")
    return fn


def open_root(ds_id: str, place: str) -> dict:
    """{"state": "ready"} | {"state": "rebuilding", "job": the job's 2판 shape}. KeyError for an unknown id."""
    if not needs(ds_id):
        running = [j for j in compjobs.running("rebuild") if j.root == ds_id]
        if not running:
            return {"state": "ready"}
    job = compjobs.start("rebuild", f"rebuild|{ds_id}", STAGES, _run(ds_id), weights=WEIGHTS, reuse_done=False,
                         root=ds_id, place=place, steady=True)
    if job.status == "done":
        return {"state": "ready"}
    compjobs.attach(job, place)
    return {"state": "rebuilding", "job": job.public()}


def wait_done(ds_id: str, timeout: float = 600.0) -> None:
    """Tests: until no rebuild of it runs."""
    t0 = time.time()
    while time.time() - t0 < timeout and any(j.root == ds_id for j in compjobs.running("rebuild")):
        time.sleep(0.05)
