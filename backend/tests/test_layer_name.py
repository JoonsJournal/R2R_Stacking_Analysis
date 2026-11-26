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


def test_a_data_set_loaded_before_the_dummy_split_is_told_to_load_again():
    """U-133 (review S5-11 조건 2): a DB load reaching 2026-11-25 or later without the split's mark → load those bars again;
    a load with the mark, one before the 25th, a file data set — no."""
    from app.jobs import DUMMY_SPLIT, dummy_reload
    up = lambda to, **k: {"source": "db", "filter": {"from": "2026-11-20T00:00:00", "to": to}, **k}  # noqa: E731
    assert dummy_reload({"uploads": [up("2026-11-26T10:00:00")]})
    assert not dummy_reload({"uploads": [up("2026-11-26T10:00:00", dummy_split=DUMMY_SPLIT)]})
    assert not dummy_reload({"uploads": [up("2026-11-24T23:59:59")]})
    assert dummy_reload({"uploads": [up("2026-11-24T23:59:59"), up("2026-11-25T08:00:00")]})  # (one old load past the 25th is enough)
    assert not dummy_reload({"uploads": [{"source": "file", "n_files": 3}]}) and not dummy_reload({})


def test_the_margin_line_says_the_dummy_bars_left_out_or_mixed_in():
    """U-133 (NOTE_1125d §9.4 · review S5-11 (가)): a load added to a data set leaves the dummy bars out and says how many; a new
    DB data set (its summary made inside dataset.py — not edited) says they are mixed in."""
    from app.jobs import margin_line
    mg = {"median_pp": 0.0, "p95_pp": 0.1, "grade_match": 1.0}
    assert margin_line(mg).endswith("GRADE 일치율 100.0%")
    assert margin_line(mg, n_out=3).endswith(" · 더미 bar 3개는 현장 값이 더미를 넣고 세어 맞춤에서 뺌")
    assert margin_line(mg, n_mixed=2).endswith(" · 더미 bar 2개가 맞춤에 섞임(현장 값이 더미를 넣고 셈)")


def test_the_load_says_the_bars_without_a_dummy_record():
    """review S5-13 §3: NULL is never said "no dummy" — the load's line counts the bars without a record."""
    from app.jobs import dummy_unknown_line
    assert dummy_unknown_line(4) == "더미 기록이 없는 bar 4개(기록 앞의 자료) — 더미 층이 섞였을 수 있음"
