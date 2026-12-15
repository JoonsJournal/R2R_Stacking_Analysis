"""rc9 B (S8_rc9_걸음0 §B-3): the cause answer kept in the data set's folder — the key (same inputs → same key · a roll's
content changed → another · more rolls of another equipment → the same) · written then read = the answer as the server sends
it · the memory emptied (a server started again) → the answer from the file, nothing reckoned · the peeking windows see it."""
from __future__ import annotations

import json

import pytest
from fastapi.encoders import jsonable_encoder

from app import causefile


def test_the_key():
    k = causefile.file_key("EQA", ["R1", "R2"], frozenset(), "eng", "rt", "{}", "cases", ["s1", "s2"])
    assert k == causefile.file_key("EQA", ["R1", "R2"], frozenset(), "eng", "rt", "{}", "cases", ["s1", "s2"]) and len(k) == 16
    assert k != causefile.file_key("EQA", ["R1", "R2"], frozenset(), "eng", "rt", "{}", "cases", ["s1", "s2x"])  # (a roll's content)
    assert k != causefile.file_key("EQA", ["R2", "R1"], frozenset(), "eng", "rt", "{}", "cases", ["s2", "s1"])  # (the rolls' order)
    assert k != causefile.file_key("EQA", ["R1", "R2"], frozenset({"u1"}), "eng", "rt", "{}", "cases", ["s1", "s2"])  # (a bar left out)
    assert k != causefile.file_key("EQA", ["R1", "R2"], frozenset(), "eng", "rt", '{"a":1}', "cases", ["s1", "s2"])  # (a setting)


def test_write_read_index_prune(tmp_path, monkeypatch):
    a = {"verdict": "x", "n": float("nan"), "rows": [{"k": 1}]}
    assert causefile.write(tmp_path, "k1", a, {"eq": "EQA", "rolls": ["R1"], "ex": []}) is not None
    got = causefile.read(tmp_path, "k1")
    assert json.dumps(got, sort_keys=True) == json.dumps(jsonable_encoder(a), sort_keys=True)
    assert causefile.index(tmp_path) == {"k1": {"eq": "EQA", "rolls": ["R1"], "ex": []}}
    assert causefile.read(tmp_path, "nope") is None and causefile.read(None, "k1") is None
    monkeypatch.setattr(causefile, "MAX", 2)
    causefile.write(tmp_path, "k2", a, {"eq": "EQA"}); causefile.write(tmp_path, "k3", a, {"eq": "EQA"})
    assert sorted(p.stem for p in (tmp_path / "cause").glob("k*.json")) == ["k2", "k3"] and sorted(causefile.index(tmp_path)) == ["k2", "k3"]
    assert causefile.clear(tmp_path) == 3 and causefile.read(tmp_path, "k2") is None  # (two answers and the index)


@pytest.fixture(scope="module")
def client_fx(tmp_path_factory):
    from test_decisive import client as fx
    yield from fx.__wrapped__(tmp_path_factory)


def test_kept_then_read_after_the_memory_went(client_fx, monkeypatch):
    from app import main
    from app.causeanalysis import analyze as cause
    c, ds = client_fx
    rolls = sorted({b["roll_id"] for b in c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]})
    q = f"/equipments/EQA/cause?rolls={','.join(rolls)}&dataset={ds}"
    first = c.get(q)
    assert first.status_code == 200
    path = main.store.registry.path(ds)  # (outside a request the view is not selected — the folder by its id)
    assert path is not None and any(p.name != causefile.INDEX for p in (path / causefile.DIR).glob("*.json"))
    # (a server started again: the data set's view loaded fresh from its folder — the answer must come from the file, nothing reckoned)
    from app.store import _current
    main.store.views.clear()
    main._CAUSE_FILES_UP.clear()
    monkeypatch.setattr(cause, "analyze", lambda *a, **k: (_ for _ in ()).throw(AssertionError("reckoned again")))
    again = c.get(q, headers={"if-none-match": "x"})
    assert again.status_code == 200 and json.dumps(again.json(), sort_keys=True) == json.dumps(first.json(), sort_keys=True)
    # (the windows that only peek, after another fresh load: the kept answer found, nothing started)
    main.store.views.clear()
    main._CAUSE_FILES_UP.clear()
    tok = _current.set(main._view(ds))  # (outside a request: the view chosen here — reset after, or it leaks to the next tests)
    try:
        assert main._made_cause("EQA", rolls) is not None
    finally:
        _current.reset(tok)

def test_tidy_counts_a_stale_answer(client_fx):
    """[계산 파일 정리]: a kept answer whose key is not today's (here: a file of a key no rolls make) is counted · cleaned · the
    answer of today's key is kept."""
    from app import main
    c, ds = client_fx
    rolls = sorted({b["roll_id"] for b in c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]})
    assert c.get(f"/equipments/EQA/cause?rolls={','.join(rolls)}&dataset={ds}").status_code == 200
    path = main.store.registry.path(ds)  # (outside a request the view is not selected — the folder by its id)
    causefile.write(path, "0123456789abcdef", {"x": 1}, {"eq": "EQA", "rolls": rolls, "ex": []})  # (a key no rolls make today)
    u = c.get(f"/datasets/{ds}/unused?dataset={ds}").json()
    assert u["by"]["cause"] == 1
    r = c.post(f"/datasets/{ds}/unused/clean?dataset={ds}").json()  # (inside its request — the data set's view chosen there)
    assert r["by"]["cause"] == 1 and not (path / causefile.DIR / "0123456789abcdef.json").exists()
    assert any(p.name != causefile.INDEX for p in (path / causefile.DIR).glob("*.json"))  # (today's answer kept)
