"""The one place a layer's number becomes text (U-133 ADDITIONAL_DATUM · review S5-5 §3): n = 0 reads exactly as
before; n ≥ 1 reads the machine's number (internal + n) — rates such as 'µm/100층' are not layer numbers."""
import json

from app import layer_name as ln


def test_no_dummy_reads_as_before():
    assert ln.name(1) == "1층" and ln.span(3, 7) == "3~7층" and ln.span(5, 5) == "5층"
    s = "12층 B→C · 경사 3~40층 ▲ · 0.8 µm/100층"
    assert ln.rewrite(s, 0) is s


def test_dummy_shifts_layers_not_rates():
    assert ln.shown(1, 2) == 3 and ln.name(1, 2) == "3층" and ln.span(3, 7, 2) == "5~9층"
    assert ln.rewrite("12층 B→C (MARGIN 3.1 %) · 0.8 µm/100층 · 600층", 2) == "14층 B→C (MARGIN 3.1 %) · 0.8 µm/100층 · 602층"


def test_dummy_of_src():
    assert ln.dummy_of(None) == 0 and ln.dummy_of({}) == 0 and ln.dummy_of("") == 0 and ln.dummy_of("not json") == 0
    assert ln.dummy_of({"dummy": {"n": 5}}) == 5 and ln.dummy_of(json.dumps({"dummy": {"n": 2}})) == 2
    assert ln.dummy_of({"dummy": {"n": None}}) == 0 and ln.dummy_of({"dummy": {"n": -1}}) == 0 and ln.dummy_of({"dummy": 3}) == 0


def test_dummy_bars_are_left_out_of_the_site_value_match():
    """U-133 (NOTE_1125d §9.4): a dummy bar's site MARGIN · GRADE count its dummy layers — the load's 마진율 재현 weighs the
    other fresh bars and says how many it left out."""
    import json

    import pandas as pd

    from app.jobs import margin_uids
    bf = pd.DataFrame({"uid": ["a", "b", "c", "d"], "src": [json.dumps({"dummy": {"n": 3}}), "{}", {"dummy": {"n": 0}}, {"dummy": {"n": 5}}]})
    assert margin_uids({"a", "b", "c"}, bf) == (["b", "c"], 1)  # (d is not fresh)
    assert margin_uids({"a", "d"}, bf) == ([], 2)
    assert margin_uids({"b"}, bf.drop(columns=["src"])) == (["b"], 0) and margin_uids(set(), bf) == ([], 0)
