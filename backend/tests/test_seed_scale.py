"""Company-scale seed (scripts/seed_mssql.py --scale 3h|1d, table log.BarsData_scale): the generated
window follows the 부산 measurements (2026-11-06); the table carries the five company indexes."""

from __future__ import annotations

import json
from collections import Counter

import pytest

from dbtest import needs_db, seed_module, seeded

mod = seed_module()


@pytest.fixture(scope="module")
def scale():
    return mod.generate_scale(3.0)


def test_scale_window_follows_the_measurements(scale):
    rows, t = scale
    cols = ["BarsDataIndex", *mod.COLUMNS]
    i = {c: cols.index(c) for c in ("EquipmentName", "Model", "Roll", "BAR_NO", "TOTAL_LAYER", "LAYER_NAME", "AB_STACK_X", "AB_STACK_Y")}
    assert 150_000 < t["n_rows"] == len(rows) < 220_000  # ≈ 55–63 k rows per hour
    assert t["equipments"] == 155 and t["cams"] == {4: 99, 5: 11, 6: 45} and t["models"] == 91
    assert t["total_layer"] == [89, 752]
    assert 0.03 < t["restart_share"] < 0.05 and 0.09 < t["layer_name_empty_share"] < 0.11
    sb = t["stacking_bars"]
    n = sum(sb.values())
    assert 0.40 < sb["Y"] / n < 0.60 and 0.30 < sb["X"] / n < 0.50 and 0.05 < sb["none"] / n < 0.20
    assert t["gaps"]["under_15_min"] > 0.95 and t["gaps"]["over_180_min"] == 0 and t["fp2_off_bars"] > 0
    assert len({(r[i["EquipmentName"]], r[i["Roll"]]) for r in rows}) == t["rolls"] > 150
    assert len({r[i["EquipmentName"]] for r in rows}) == 155 and len({r[i["Model"]] for r in rows}) > 50
    assert Counter(r[i["LAYER_NAME"]] for r in rows)[""] > 0
    # rolls begun before the window are cut: some bars start above BAR_NO 1
    assert any(r[i["BAR_NO"]] > 1 for r in rows[:200])


def test_one_day_manifest_when_generated():
    """The one-day run (--scale 1d, ≈ 85 s) is optional; its manifest is checked when it is the latest."""
    f = mod.SCALE_MANIFEST
    if not f.exists() or json.loads(f.read_text(encoding="utf-8"))["hours"] != 24:
        pytest.skip("one-day scale seed not generated (python scripts/seed_mssql.py --scale 1d)")
    t = json.loads(f.read_text(encoding="utf-8"))
    assert 1_200_000 < t["n_rows"] < 1_700_000 and 250 < t["rolls"] < 360 and 4_000 < t["bars"] < 5_400


@needs_db
def test_scale_table_has_the_company_indexes():
    from barshape.dbsource import conn, schema
    site, _ = seeded()
    c, _ = conn.connect(site.target)
    try:
        cur = c.cursor()
        cur.execute("SELECT OBJECT_ID('log.BarsData_scale')")
        if cur.fetchone()[0] is None:
            pytest.skip("log.BarsData_scale not seeded (python scripts/seed_mssql.py --scale 3h)")
        cur.execute("SELECT name FROM sys.indexes WITH (NOLOCK) WHERE object_id = OBJECT_ID('log.BarsData_scale') AND name IS NOT NULL")
        names = {r[0] for r in cur.fetchall()}
        want = {ix.replace("BarsData", "BarsData_scale").replace("barsData", "BarsData_scale") for ix, _, _ in schema.INDEXES}
        assert want <= names and len(names) == len(schema.INDEXES) + 1  # + the clustered PK
    finally:
        c.close()
