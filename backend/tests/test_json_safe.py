"""RC7 검토 R5-1: a hand-written JSON answer never carries NaN · ±Infinity (a browser cannot read them — "Unexpected token
'N' … is not valid JSON" at the company), and a bar without layers answers 409 on its conclusion · decisive · overlap ·
results, as on the bar itself (they were a server error)."""
from __future__ import annotations

import json
import math

import numpy as np
import pytest

from app import main


@pytest.mark.parametrize("out", [
    {"value": float("nan")},  # (a Python float: json.dumps wrote it as NaN — _json_default never saw it)
    {"D0": {"Tx": [1.0, float("inf"), -float("inf")]}},
    {"arr": np.array([1.0, np.nan, 3.0])},
    {"x": np.float64("nan"), "n": np.int64(3), "rows": [{"id": "a", "value": math.nan}]},
])
def test_no_nan_in_a_hand_written_answer(out):
    r = main._json_response(out, {"ETag": '"x"'})
    body = r.body.decode()
    assert "NaN" not in body and "Infinity" not in body
    back = json.loads(body)  # (strict: what a browser reads)
    assert r.media_type == "application/json" and r.headers["etag"] == '"x"'
    flat = json.dumps(back)
    assert "null" in flat


def test_a_finite_answer_is_written_as_before():
    out = {"a": np.array([1.5, 2.0]), "b": np.int32(4), "s": "NaN 이라는 글자는 그대로"}  # (a text replace changed names · words)
    body = main._json_response(out).body.decode()
    assert json.loads(body) == {"a": [1.5, 2.0], "b": 4, "s": "NaN 이라는 글자는 그대로"}


@pytest.fixture(scope="module")
def client_fx(tmp_path_factory):
    from test_decisive import client as fx
    yield from fx.__wrapped__(tmp_path_factory)


def test_a_bar_without_layers_is_409_on_its_answers(client_fx, monkeypatch):
    c, ds = client_fx
    uid = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"][0]["uid"]
    assert c.get(f"/bars/u/{uid}/results?dataset={ds}").status_code == 200
    from app import store as st
    full = st.store.layers
    monkeypatch.setattr(type(st.store), "layers", property(lambda self: {k: v for k, v in full.items() if k != uid}))
    for ep in ("conclusion", "decisive", "overlap", "results"):
        r = c.get(f"/bars/u/{uid}/{ep}?dataset={ds}")
        assert r.status_code == 409, (ep, r.status_code)  # (before: 500 — KeyError)
        assert "형상 지수를 계산할 수 없음" in r.json()["detail"]
    assert c.get(f"/bars/u/NOPE/results?dataset={ds}").status_code == 404
