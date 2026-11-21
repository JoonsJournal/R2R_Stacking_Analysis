"""A server stopped in the middle of a save (11/14 install check, item 3): at the next start the datasets folder is
put right — the folder swapped out but not back is renamed back, unfinished copies and old staging files go, a
folder younger than the limits (another server on the shared folder may be writing it) stays."""

from __future__ import annotations

import os
import time

from app.store import LEFTOVER_AGE_S, STAGING_AGE_S, recover_leftovers


def _ds(p, n=1):
    p.mkdir(parents=True)
    (p / "dataset.json").write_text("{}", encoding="utf-8")
    (p / "x.parquet").write_bytes(b"0" * n)


def _age(p, s):
    t = time.time() - s
    for f in [p, *p.rglob("*")]:
        os.utime(f, (t, t))


def test_a_save_cut_between_the_renames_is_undone_and_leftovers_go(tmp_path):
    _ds(tmp_path / ".aaa.old-1a2b3c")                        # stopped between the two renames: no "aaa"
    _ds(tmp_path / "bbb"); _ds(tmp_path / ".bbb.tmp-0f0f0f", 2**20)  # noqa: E702 — stopped while writing
    _age(tmp_path / ".bbb.tmp-0f0f0f", LEFTOVER_AGE_S + 60)
    _ds(tmp_path / ".bbb.tmp-111111")                        # being written now (young): kept
    _ds(tmp_path / "ccc"); _ds(tmp_path / ".ccc.old-222222")  # noqa: E702 — the new one is in place, the old one stayed
    _age(tmp_path / ".ccc.old-222222", LEFTOVER_AGE_S + 60)
    st = tmp_path / ".staging"
    _ds(st / "stream-j1-abcdef"); _age(st / "stream-j1-abcdef", STAGING_AGE_S + 60)  # noqa: E702
    _ds(st / "stream-j2-abcdef")
    done = recover_leftovers(tmp_path)
    names = sorted(p.name for p in tmp_path.iterdir())
    assert names == [".bbb.tmp-111111", ".staging", "aaa", "bbb", "ccc"]
    assert (tmp_path / "aaa" / "dataset.json").exists()
    assert [p.name for p in st.iterdir()] == ["stream-j2-abcdef"]
    assert len(done) == 4 and done[0].startswith("되살림: aaa") and any("1 MB" in d for d in done)
    assert recover_leftovers(tmp_path) == []  # nothing more the second time
