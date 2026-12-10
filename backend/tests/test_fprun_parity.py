"""RC6 4.2 · 4.8: a thinned fp-run column carries the odd and the even layers' min / max (and moving average) apart, so the
odd / even view's value fit never takes the other parity's values; the value-fit settings (4.7) are checked."""

from __future__ import annotations

import numpy as np
import pytest

from app import display_settings


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    yield from fx.__wrapped__(tmp_path_factory)


def _q(c, ds):
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    return f"product={bars[0]['product']}&rolls={bars[0]['roll_id']}&dataset={ds}&value=actual"


def test_thinned_columns_keep_odd_and_even_apart(client):
    c, ds = client
    q = _q(c, ds)
    full = c.get(f"/equipments/EQA/fp-run?{q}&max_points=1000000").json()
    thin = c.get(f"/equipments/EQA/fp-run?{q}&max_points=50").json()
    assert full["step"] == 1 and thin["step"] > 1
    step, odd = thin["step"], np.asarray(full["layer_of"]["odd"], bool)
    for s_full, s in zip(full["series"], thin["series"], strict=True):
        v = np.array([np.nan if x is None else x for x in s_full["v"]])
        for j in range(len(s["lo"])):
            sl = slice(j * step, (j + 1) * step)
            for name, k in (("odd", odd[sl]), ("even", ~odd[sl])):
                vv = v[sl][k]
                vv = vv[np.isfinite(vv)]
                lo, hi = s[f"lo_{name}"][j], s[f"hi_{name}"][j]
                if not len(vv):
                    assert lo is None and hi is None
                else:
                    assert lo == pytest.approx(vv.min(), abs=1e-3) and hi == pytest.approx(vv.max(), abs=1e-3)
            # all = the two together
            both = [x for x in (s["lo_odd"][j], s["lo_even"][j]) if x is not None]
            if both:
                assert s["lo"][j] == pytest.approx(min(both), abs=1e-3)


def test_unthinned_answer_has_no_parity_columns(client):
    c, ds = client
    full = c.get(f"/equipments/EQA/fp-run?{_q(c, ds)}&max_points=1000000").json()
    assert "lo_odd" not in full["series"][0] and "v" in full["series"][0]


@pytest.mark.parametrize("ov, ok", [
    ({"interaction": {"fit_fill": 0.8}}, True),
    ({"interaction": {"fit_fill": 0.9, "fit_min_span_um": 2, "fit_trim": True, "equal_scale": False, "axis_keys": "screen"}}, True),
    ({"interaction": {"fit_fill": 1.5}}, False),
    ({"interaction": {"fit_fill": True}}, False),
    ({"interaction": {"fit_min_span_um": 0}}, False),
    ({"interaction": {"axis_keys": "x"}}, False),
])
def test_value_fit_settings_are_checked(ov, ok):
    assert (display_settings.validate(ov) == []) is ok


def test_value_fit_defaults():
    it = display_settings.display()["interaction"]
    assert it["fit_fill"] == 0.8 and it["fit_min_span_um"] == 2 and it["equal_scale"] is False and it["axis_keys"] == "role"


def test_parity_view_counts_the_window_in_its_own_layers(client):
    """RC6 4.3 · 5 · C18: 홀수층 view, window 9 = nine odd layers (the 전체 view's 9 layers = about five of each parity)."""
    c, ds = client
    q = _q(c, ds) + "&max_points=1000000&ma=9"
    a = c.get(f"/equipments/EQA/fp-run?{q}").json()
    p = c.get(f"/equipments/EQA/fp-run?{q}&ma_by=parity").json()
    odd = np.asarray(a["layer_of"]["odd"], bool)
    bar = np.asarray(a["layer_of"]["bar"])
    v = np.array([np.nan if x is None else x for x in a["series"][0]["v"]])
    k = int(np.flatnonzero(odd & (bar == bar[0]))[10])  # an odd layer well inside the first bar
    same = np.flatnonzero(odd & (bar == bar[k]) & np.isfinite(v))
    j = int(np.searchsorted(same, k))
    assert p["series"][0]["ma"][k] == pytest.approx(v[same[j - 4:j + 5]].mean(), abs=1e-3)  # 9 odd layers
    assert a["series"][0]["ma"][k] == pytest.approx(v[same[j - 2:j + 3]].mean(), abs=1e-3)  # 9 layers = 5 odd
    assert c.get(f"/equipments/EQA/fp-run?{q}&ma_by=x").status_code == 422


def test_xlsx_parity_keeps_that_parity_only(client):
    from app import xlsx
    c, ds = client
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    q = f"product={bars[0]['product']}&rolls={bars[0]['roll_id']}&dataset={ds}"
    for parity, want in (("odd", {"홀"}), ("even", {"짝"}), ("all", {"홀", "짝"})):
        r = c.get(f"/equipments/EQA/fp-run.xlsx?{q}&parity={parity}")
        rows = xlsx.read_back(r.content)
        assert {row[3] for row in rows[1:]} == want


def test_xlsx_span_keeps_those_columns_only(client):
    """RC6 3 "xlsx 로 내보내기 (이 구간)": x0-x1 = those columns (layers) only."""
    from app import xlsx
    c, ds = client
    bars = c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"]
    q = f"product={bars[0]['product']}&rolls={bars[0]['roll_id']}&dataset={ds}"
    allr = xlsx.read_back(c.get(f"/equipments/EQA/fp-run.xlsx?{q}").content)[1:]
    part = xlsx.read_back(c.get(f"/equipments/EQA/fp-run.xlsx?{q}&x0=10&x1=30").content)[1:]
    ncam = len({r[5] for r in allr})
    assert len(part) == 20 * ncam
    assert {r[2] for r in part} == {r[2] for r in allr[10 * ncam:30 * ncam]}


def test_answer_is_strict_json_and_quick(client):
    """RC6 검토 R1-3: the answer is written at once (not FastAPI's encoder) — still strict JSON (no NaN / Infinity, which
    the browser's JSON.parse refuses) and a thinned one well under a fifth of a second here."""
    import json
    import time

    def refuse(x):
        raise ValueError(f"non-JSON constant {x}")

    c, ds = client
    q = _q(c, ds)
    for extra in ("&max_points=50", "&max_points=1000000", "&max_points=50&value=rel&ng=false&layers=1-20&limits=true"):
        url = f"/equipments/EQA/fp-run?{q}{extra}"
        c.get(url)
        t = time.perf_counter()
        r = c.get(url)
        ms = (time.perf_counter() - t) * 1000
        assert r.status_code == 200 and r.headers["content-type"].startswith("application/json")
        d = json.loads(r.text, parse_constant=refuse)
        assert d["series"] and d["layer_of"]["bar"]
        assert ms < 200, ms


def test_a_second_window_gets_not_changed(client):
    """MULTIWINDOW 4.3: the same question again with the answer's mark → 304 (the browser reuses what it has); another
    question → another mark."""
    c, ds = client
    q = _q(c, ds)
    r = c.get(f"/equipments/EQA/fp-run?{q}&max_points=50")
    tag = r.headers["etag"]
    assert r.headers["cache-control"] == "no-cache"
    again = c.get(f"/equipments/EQA/fp-run?{q}&max_points=50", headers={"If-None-Match": tag})
    assert again.status_code == 304 and not again.content
    other = c.get(f"/equipments/EQA/fp-run?{q}&max_points=60")
    assert other.headers["etag"] != tag


def test_bar_results_small_table(client):
    """MULTIWINDOW 2.3 위치 정보 줄: the chosen rolls' bars in one small table — every bar of the run chart once, the
    columns named, numbers only (no layer values)."""
    c, ds = client
    q = _q(c, ds)
    run = c.get(f"/equipments/EQA/fp-run?{q}&max_points=50").json()
    t = c.get(f"/equipments/EQA/bar-results?{q.replace('&value=actual', '')}").json()
    assert t["cols"] == ["label", "roll", "grade", "margin", "shape", "bsi", "events", "moving"]
    assert {b["uid"] for b in run["bars"]} <= set(t["bars"])
    for row in t["bars"].values():
        assert len(row) == 8 and isinstance(row[6], int) and isinstance(row[7], int)
    assert c.get(f"/equipments/EQA/bar-results?dataset={ds}&rolls=").status_code == 422


def test_thinned_columns_say_where_their_min_and_max_lie(client):
    """RC7 묶음 7 B18: a thinned column's smallest / largest value — its bar · layer (bar × 100000 + layer), per parity too —
    so a click on that dot chooses that layer; the value there is the column's min / max."""
    c, ds = client
    q = _q(c, ds)
    full = c.get(f"/equipments/EQA/fp-run?{q}&max_points=1000000").json()
    thin = c.get(f"/equipments/EQA/fp-run?{q}&max_points=50").json()
    at = {b * 100000 + l: i for i, (b, l) in enumerate(zip(full["layer_of"]["bar"], full["layer_of"]["layer"], strict=True))}
    odd = full["layer_of"]["odd"]
    n = 0
    for s_full, s in zip(full["series"], thin["series"], strict=True):
        for suf in ("", "_odd", "_even"):
            for kind in ("lo", "hi"):
                for j, w in enumerate(s[f"{kind}_at{suf}"]):
                    if w is None:
                        assert s[f"{kind}{suf}"][j] is None
                        continue
                    i = at[w]
                    assert s_full["v"][i] == pytest.approx(s[f"{kind}{suf}"][j], abs=1e-3)
                    if suf:
                        assert odd[i] == (suf == "_odd")
                    n += 1
    assert n > 0


def test_xlsx_turned_cameras_say_so_and_carry_the_shown_values(client):
    """U-202 (검토 S7-163f §1-2 내보내기): turn=FP1@90 — FP1's rows turned back about each row's own datum by the one table
    (tests/fixtures/turn_rule.json via app.assume.transforms.TURN_BACK) and marked '⟳ 90°' · the other cameras as measured ·
    no turn: the file as before (no column added) · a wrong form: 422."""
    import json
    from pathlib import Path

    from app import xlsx

    c, ds = client
    q = _q(c, ds)
    rd = lambda r: xlsx.read_back(r.content, 1)  # noqa: E731
    plain = rd(c.get(f"/equipments/EQA/fp-run.xlsx?{q}"))
    turned = rd(c.get(f"/equipments/EQA/fp-run.xlsx?{q}&turn=FP1@90"))
    assert "돌려 보기" not in plain[0] and turned[0][-1] == "돌려 보기" and len(turned) == len(plain)
    run = c.get(f"/equipments/EQA/fp-run?{q}&max_points=1000000").json()
    by = {(s["cam"], s["axis"]): s for s in run["series"]}
    rule = json.loads((Path(__file__).parent / "fixtures" / "turn_rule.json").read_text(encoding="utf-8"))["back"]["90"]
    for a, b in zip(plain[1:], turned[1:], strict=True):
        assert b[10] == ("⟳ 90°" if b[5] == "FP1" else "")
        if b[5] != "FP1":
            assert b[:10] == a[:10]  # (the other cameras as measured)
    assert rule == [-5, 3]  # (90°: X gets −Y · Y gets X — the direction checked below)
    # (about each row's own datum: between two rows of one bar and parity the datums cancel — X moves as −Y moved · Y as X)
    f = float
    rows = [(a, b) for a, b in zip(plain[1:], turned[1:], strict=True) if b[5] == "FP1" and a[6] not in ("", None) and a[7] not in ("", None)]
    (a1, b1), (a2, b2) = next(((p, q2) for i, p in enumerate(rows) for q2 in rows[i + 1:] if p[0][1] == q2[0][1] and p[0][3] == q2[0][3]))  # (one bar · one parity: next layer but one)
    assert f(b2[6]) - f(b1[6]) == pytest.approx(-(f(a2[7]) - f(a1[7])), abs=1e-6)  # (X moves as −Y moved)
    assert f(b2[7]) - f(b1[7]) == pytest.approx(f(a2[6]) - f(a1[6]), abs=1e-6)  # (Y moves as X moved)
    assert ("FP1", "x") in by and c.get(f"/equipments/EQA/fp-run.xlsx?{q}&turn=FP1@45").status_code == 422
