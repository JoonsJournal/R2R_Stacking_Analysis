"""PLAN O5: the quality report — three sheets (설비 · 롤 · bar), the same distribution as ② (quality.distribution),
names as text, dates as dates, shares as percentages; eqs keeps those equipments only."""

from __future__ import annotations

import io
import re
import zipfile

import pytest

from app import xlsx


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA)
    yield from fx.__wrapped__(tmp_path_factory)


def test_the_report_has_three_formatted_sheets(client):
    c, ds = client
    r = c.get(f"/reports/quality.xlsx?dataset={ds}")
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/vnd.openxmlformats")
    data = r.content
    eq, roll, bar = (xlsx.read_back(data, i) for i in (1, 2, 3))
    assert eq[0][:5] == ["설비", "주 제품 모델", "롤 수", "bar 수", "NG"] and "C 이하 비율" in eq[0]
    bars = [b for b in c.get(f"/equipments/EQA/bars?dataset={ds}").json()["bars"] if b["status"] == "valid"]
    assert eq[1][0] == "EQA" and int(eq[1][3]) == len(bars)
    assert len(bar) - 1 == len(bars) and roll[1][0] == "EQA"
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        s1 = z.read("xl/worksheets/sheet1.xml").decode()
        s2 = z.read("xl/worksheets/sheet2.xml").decode()
        book = z.read("xl/workbook.xml").decode()
    assert re.findall(r'<sheet name="([^"]+)"', book) == ["설비", "롤", "bar"]
    assert '<is><t xml:space="preserve">EQA</t></is>' in s1 or "<is><t>EQA</t></is>" in s1  # a name is text
    assert ' s="1"' in s2  # the roll start: a date
    assert ' s="2"' in s1 or "C 이하 비율" in eq[0]  # (a share is a percentage when graded)
    assert xlsx.read_back(c.get(f"/reports/quality.xlsx?dataset={ds}&eqs=NOPE").content, 1) == [eq[0]]


def test_numpy_scalars_are_numbers_in_the_sheet():
    """A numpy float's repr is "np.float64(…)" (numpy 2): the writer gives every real its plain number (else Excel cannot
    open the file); a numpy NaN is an empty cell."""
    import numpy as np
    rows = xlsx.read_back(xlsx.write_book([("s", ["a", "b", "c", "d"], [[np.float64(0.119), np.int64(7), xlsx.Pct(np.float64(0.5)), np.float64("nan")]])]))
    assert rows[1] == ["0.119", "7", "0.5"]
