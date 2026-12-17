"""만약 보기 걸음 1 (검토 S7-125): the assumption's run as the server's one long-job form (compjobs — kind 'assume'): the queue under
LIMIT with the other long jobs · cancel between bars · ctx() selects the request's data set in the job's thread."""
from __future__ import annotations

from collections.abc import Callable

from .. import compjobs
from . import scenario as sc


def start(k: str, bars: list[dict], defn: dict, inputs: Callable, ours: Callable, write: Callable[[list[dict], dict], None],
          ctx: Callable[[], object] | None = None, root: str | None = None, place: str | None = None, extra: Callable[[], dict] | None = None) -> compjobs.CJob:
    def work(job: compjobs.CJob) -> None:
        job.enter("judge", len(bars))
        from .. import store as S
        from . import shape as shp
        rows, left = sc.run(bars, defn, inputs, ours, progress=lambda i, n: job.step(i), stop=lambda: job.cancel_ev.is_set(),
                            twist=lambda u, st, r: shp.m1_twist(u, st, r, S.store.key))  # (걸음 0 판 8 §3: M1 only — ≤ 20 ms / bar)
        job.check()  # (cancelled between bars → Cancelled: nothing written)
        write(rows, {**sc.summary(rows, left), **(extra() if extra else {})})  # (P4: the between-bar result — made in the job's thread)
        job.result = {"key": k, "n": len(rows), "left": sum(left.values())}

    return compjobs.start("assume", f"assume|{k}", [("judge", "bar 다시 판정")], work, ctx, [1.0], root=root, place=place)
