"""rc9 '비슷한 것 찾기 (시험)' §1 answers on kept files (made-up shapes): GET /eqview/similar/odd never makes a base (none →
'missing' with the rolls · nothing written) · with the base: the bars by roll · narrowed rolls · cameras narrowed read the
roll files only (the layers never) · a bad cams= refused · GET /eqview/similar/bar: one bar over its roll's shape."""
from __future__ import annotations

import pytest
from fastapi import HTTPException

from test_partsbase import kept  # noqa: F401 — the fixture (kept roll files · the layers never read)

from app import main, partsbase


def test_odd_missing_never_makes(kept):  # noqa: F811
    tmp, _d = kept
    v0 = partsbase.version()
    out = main.eqview_similar_odd("EQ1", "M1")
    assert out["state"] == "missing" and out["n_rolls"] == 4 and partsbase.version() == v0
    assert not (tmp / partsbase.DIR).exists()


def test_odd_ready_rolls_and_cameras(kept):  # noqa: F811
    main._base_make("EQ1", "M1")
    a = main.eqview_similar_odd("EQ1", "M1")
    assert a["state"] == "ready" and [r["roll"] for r in a["rolls"]] == ["R0", "R1", "R2", "R3"] and a["n_bars"] == 32
    assert a["signals"] == list(range(8)) and all(b["s"] is not None for r in a["rolls"] for b in r["bars"])
    n = main.eqview_similar_odd("EQ1", "M1", rolls="R2")
    assert [r["roll"] for r in n["rolls"]] == ["R2"]
    one = main.eqview_similar_odd("EQ1", "M1", cams="0010", axes="y")
    assert one["signals"] == [6] and one["n_scored"] == 32
    assert [b["s"] for b in one["rolls"][0]["bars"]] != [b["s"] for b in a["rolls"][0]["bars"]]
    with pytest.raises(HTTPException):
        main.eqview_similar_odd("EQ1", "M1", cams="0000")


def test_bar_overlay_answer(kept):  # noqa: F811
    o = main.eqview_similar_bar("EQ1", "M1", "R1", "R1B03")
    assert o["state"] == "ready" and len(o["x"]) == 8 and len(o["P_roll"]) == 8 and len(o["band"]) == 2
    assert main.eqview_similar_bar("EQ1", "M1", "R1", "nope")["state"] == "none"
    assert main.eqview_similar_bar("EQ2", "M9", "Z0", "x")["state"] == "missing"


def test_near_answer_reads_the_kept_bases_only(kept):  # noqa: F811
    assert main.eqview_similar_near("EQ1", "M1")["state"] == "missing"  # (no base — never made here)
    main._base_make("EQ1", "M1")
    a = main.eqview_similar_near("EQ1", "M1")
    assert a["state"] == "ready" and a["me"]["why"] is None and a["me"]["floor"] > 0 and a["near"] == []  # (no other group of M1)
    c = main.eqview_similar_near("EQ1", "M1", cross=1)
    assert c["missing"] == [{"eq": "EQ2", "model": "M9"}]  # (EQ2 · M9 has no base — said, not made)
