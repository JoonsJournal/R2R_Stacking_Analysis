"""S4-63: a DB load in its own process lets go of its control events when it ends. Each multiprocessing event holds a
named semaphore on macOS, and the job record lives as long as the server — before, every load kept three (with the queue,
about 22 named semaphores a load, given back only when the server stopped). A load that fails at once (no such site)
goes through the same end."""

import threading

import pytest

from app.jobs import Job
from app.jobs import remote


def test_a_finished_load_keeps_no_multiprocessing_event():
    job = Job(id="s463", uploads=[], source="db", db={"site": "no-such-site-s463"})
    with pytest.raises(remote.RemoteFailed):
        remote.run_remote(job)
    ctl = job.token.ctl
    assert set(ctl) == {"cancel", "force", "pause"}
    assert all(type(v) is threading.Event for v in ctl.values()), {k: type(v) for k, v in ctl.items()}
    job.token.cancel()  # (a cancel asked after the end still works — on the plain event)
    assert ctl["cancel"].is_set()
