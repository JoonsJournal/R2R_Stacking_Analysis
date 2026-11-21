"""The synthetic log.BarsData of scripts/seed_mssql.py matches its ground truth (read back with
NOLOCK). Skipped when the test SQL Server is not running (make db-up && make db-seed)."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import numpy as np
import pytest

from test_db_conn import HOST, PORT, _password, _up

ROOT = Path(__file__).resolve().parents[2]
pytestmark = pytest.mark.skipif(not (_up() and _password()), reason="test SQL Server not running (make db-up)")


@pytest.fixture(scope="module")
def seeded():
    spec = importlib.util.spec_from_file_location("seed_mssql", ROOT / "scripts" / "seed_mssql.py")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod  # dataclasses need the module registered
    spec.loader.exec_module(mod)
    rows, truth = mod.generate()
    mod.seed(rows, HOST, PORT)
    import pymssql
    c = pymssql.connect(server=HOST, port=str(PORT), user="sa", password=_password(), database=mod.DATABASE)
    yield c.cursor(), truth, mod
    c.close()


def test_rows_and_rolls(seeded):
    cur, truth, _ = seeded
    cur.execute("SELECT COUNT(*) FROM log.BarsData WITH (NOLOCK)")
    assert cur.fetchone()[0] == truth["n_rows"]
    # a roll = (equipment, Roll, first time): Roll 1 of SEQ4 appears on three days → three rolls
    cur.execute("SELECT EquipmentName, Roll, MIN([Time]) FROM log.BarsData WITH (NOLOCK) "
                "GROUP BY EquipmentName, Roll, CAST(DATEADD(hour, -6, [Time]) AS date) ORDER BY 1, 3")
    got = [(e, r) for e, r, _ in cur.fetchall()]
    assert got == [(r["equip"], r["roll"]) for r in sorted(truth["rolls"], key=lambda r: (r["equip"], r["first_time"]))]


def test_layouts_off_cameras_and_stacking(seeded):
    cur, truth, mod = seeded
    for name, e in truth["equipments"].items():
        cur.execute("SELECT " + ", ".join(f"MAX(CAST(FP{i}_ENABLE AS int))" for i in range(1, 7)) +
                    f" FROM log.BarsData WITH (NOLOCK) WHERE EquipmentName = %s", (name,))
        assert sum(cur.fetchone()) == e["cams"], name
    cur.execute("SELECT COUNT(*) FROM log.BarsData WITH (NOLOCK) WHERE EquipmentName = 'SEQ5' AND FP2_ENABLE = 0")
    assert cur.fetchone()[0] == mod.N_LAYERS  # one whole bar
    cur.execute("SELECT COUNT(*) FROM log.BarsData WITH (NOLOCK) WHERE EquipmentName = 'SEQ5' AND FP4_ENABLE = 0")
    assert cur.fetchone()[0] == 10
    # Y stacking: odd layers of MODEL-Y sit AB_STACK_Y low in Y; MODEL-X values are already corrected
    for model, want in (("MODEL-Y", -mod.Y_STACK), ("MODEL-X", 0.0)):
        cur.execute("SELECT LAYER_NO % 2, FP1_DY FROM log.BarsData WITH (NOLOCK) WHERE Model = %s AND FP1_ENABLE = 1", (model,))
        r = np.array(cur.fetchall(), dtype=float)
        gap = np.median(r[r[:, 0] == 1, 1]) - np.median(r[r[:, 0] == 0, 1])
        assert gap == pytest.approx(want, abs=60), model  # camera offsets differ per equipment; the stagger dominates


def test_bars_times_and_names(seeded):
    cur, truth, mod = seeded
    cur.execute("SELECT MAX(LAYER_NO) FROM log.BarsData WITH (NOLOCK) WHERE EquipmentName = 'SEQ6' "
                "GROUP BY Roll, BAR_NO ORDER BY MIN([Time]) DESC")
    assert cur.fetchone()[0] == 64  # the roll still stacking
    cur.execute("SELECT COUNT(*) FROM log.BarsData WITH (NOLOCK) WHERE LAYER_NAME IS NULL")
    assert cur.fetchone()[0] == mod.N_LAYERS
    # OccurredAtUtc = DB write time (Time + a few minutes, measured 2–14), not UTC — the loader ignores it
    cur.execute("SELECT COUNT(*) FROM log.BarsData WITH (NOLOCK) WHERE DATEDIFF(minute, [Time], OccurredAtUtc) <> 5")
    assert cur.fetchone()[0] == 0
    cur.execute("SELECT COUNT(*) FROM log.BarsData WITH (NOLOCK) WHERE LAYER_NAME IS NULL OR LAYER_NAME = ''")
    assert cur.fetchone()[0] == truth["layer_name_unreadable"] > mod.N_LAYERS  # null bar + '' on ≈ 10 %
    cur.execute("SELECT COUNT(*) FROM log.BarsData WITH (NOLOCK) WHERE FIRST_LAYER = 1")
    assert cur.fetchone()[0] == len(truth["rolls"])
    assert any("SEQ4|2|" in k for k in truth["window_day2"]["rolls_complete"])  # the roll across 00:00
    cur.execute("SELECT DISTINCT LAYER_NAME COLLATE Latin1_General_BIN FROM log.BarsData WITH (NOLOCK) WHERE LAYER_NAME IS NOT NULL")  # default collation is case-insensitive
    assert {r[0] for r in cur.fetchall()} == {"true", "false", "True", "False", "TRUE", "FALSE", "1", "0", ""}
    cur.execute("SELECT DISTINCT CAST(SQL_VARIANT_PROPERTY(Roll, 'BaseType') AS nvarchar(20)) FROM log.BarsData WITH (NOLOCK)")
    assert cur.fetchone()[0] == "nvarchar"
