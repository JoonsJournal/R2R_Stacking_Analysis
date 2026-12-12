"""Seed the test SQL Server (docker/compose.yml) with a synthetic log.BarsData and its ground truth.

Test only — never part of a release bundle. Values are synthetic (no real data). Layout follows the
company table (attached schema; docs/PLAN_v2_db.md 2.3–2.7): Roll and LAYER_NAME are nvarchar(100)
strings — LAYER_NAME 'true' = odd layer, 'false' = even, NULL possible; the seed also writes the
spellings True / TRUE / 1 / 0 the reader must accept. Column names are the defaults of
config/sites.example.yaml `columns:` (FP{i}_DX / FP{i}_DY / FP{i}_ENABLE assumed [확인필요]).

Content (seed 20261105), 3 equipments × 3 days, 120 layers per bar (TOTAL_LAYER = 120):
  SEQ4  4 cameras  model MODEL-Y (Y stacking: odd-layer Y is low by AB_STACK_Y = 1467 µm)
        roll across 00:00 (day 1 23:10 → day 2), Roll numbers restart every day (same Roll value on
        different days = different rolls), one restarted bar (LAYER_NO resets), LAYER_NAME null in
        one bar
  SEQ5  5 cameras  model MODEL-X (X stacking: AB_STACK_X = 1100, values already corrected)
        FP2 off for a whole bar (ENABLE = 0, junk values), FP4 off for 10 layers of another bar,
        one aborted bar (last LAYER_NO 87 < TOTAL_LAYER)
  SEQ6  6 cameras  model MODEL-Y; the last roll is still stacking (its last bar stops at layer 64)
Shapes: bar 2 of every roll tilts 12 µm/100 layers along MD; everything else is noise σ 1.5 µm.
Types, columns and indexes = the company table (backend/barshape/dbsource/schema.py, measured
2026-11-06): FP / AB_STACK / GRADE / MARGIN int, L/W_Margin1~6 decimal(7,3); LAYER_NAME '' on 10 %;
OccurredAtUtc = DB write time (Time + 5 min, not read). L_MARGIN / W_MARGIN / A / B / C per model.

Also log.BarsData_midnight (every equipment has a roll across 00:00) and, for the merge e2e,
log.BarsData_e2e (--e2e-reset copies the seed, --e2e-append finishes the still-stacking bar).

Usage: python scripts/seed_mssql.py [--manifest-only | --e2e-reset | --e2e-append]   (make db-seed; reads docker/.env)
Writes docker/seed_manifest.json (expected rolls, bars, NG, layouts, OFF, boundary inclusion).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from barshape.dbsource import schema  # noqa: E402

MANIFEST = ROOT / "docker" / "seed_manifest.json"
# the test server (docker/compose.yml; a 2019 one next to it: R2R_TEST_MSSQL_PORT=11434 MSSQL_CONTAINER=r2r-mssql19)
HOST = os.environ.get("R2R_TEST_MSSQL_HOST", "127.0.0.1")
PORT = int(os.environ.get("R2R_TEST_MSSQL_PORT", "11433"))
CONTAINER = os.environ.get("MSSQL_CONTAINER", "r2r-mssql")
DATABASE = "R2R_TEST"
SEED = 20261105
N_LAYERS = 120
LAYER_S = 4.0  # seconds per layer
BAR_GAP = timedelta(minutes=2)
A_UM = B_UM = 5000.0
DAY0 = datetime(2026, 11, 2)
TZ_OFFSET = timedelta(hours=9)
Y_STACK = 1467.0
X_STACK = 1100.0

# design positions per camera layout (docs/PLAN_v2_db.md 2.5): channel -> (x, y) sign of (a, b)
LAYOUTS = {
    4: {1: (-1, 1), 3: (1, 1), 2: (-1, -1), 4: (1, -1)},
    5: {1: (-1, 1), 4: (1, 1), 2: (-1, 0), 3: (-1, -1), 5: (1, -1)},
    6: {1: (-1, 1), 4: (1, 1), 2: (-1, 0), 5: (1, 0), 3: (-1, -1), 6: (1, -1)},
}

SPELLINGS = [("true", "false"), ("True", "False"), ("TRUE", "FALSE"), ("1", "0")]
EMPTY_NAME_SHARE = 0.10  # LAYER_NAME '' on 10 % of the layers (measured 2026-11-06) → LAYER_NO decides
COLUMNS = schema.insert_columns()  # TABLE order of backend/barshape/dbsource/schema.py (one source)
TABLE = "log.BarsData"
MIDNIGHT_TABLE = "log.BarsData_midnight"  # every equipment has a roll across 00:00 (preview roll count)
E2E_TABLE = "log.BarsData_e2e"  # copy of the seed the merge e2e appends to (--e2e-reset / --e2e-append)
E2E_BASE = "log.BarsData_e2e_base"  # O10: the e2e sites' own read-only copy — pytest re-seeding log.BarsData never disturbs a running e2e
# design margins (µm) and grade A/B/C lower limits (%) per model — synthetic values, in the rows like the
# company table (L_MARGIN / W_MARGIN / A / B / C)
DESIGN = {"MODEL-Y": {"L_MARGIN": 120, "W_MARGIN": 100}, "MODEL-X": {"L_MARGIN": 150, "W_MARGIN": 110}}
GRADE_LIMITS = {"A": 97.0, "B": 94.0, "C": 90.0}  # close to the synthetic margins: grades vary


def ddl(table: str) -> str:
    """The company table with its measured types and indexes (schema.ddl)."""
    return schema.ddl(table)


@dataclass
class Equip:
    id: int
    name: str
    cams: int
    model: str
    rolls: list[tuple[str, datetime, int]]  # (Roll value, start, n_bars) per roll


def plan() -> list[Equip]:
    d = [DAY0 + timedelta(days=i) for i in range(3)]
    return [
        # SEQ4: roll 1 every day at 08:00 (Roll restarts at 1 each day), a 23:10 roll crossing midnight
        Equip(4, "SEQ4", 4, "MODEL-Y", [("1", d[0] + timedelta(hours=8), 6), ("2", d[0] + timedelta(hours=23, minutes=10), 6),
                                        ("1", d[1] + timedelta(hours=8), 6), ("1", d[2] + timedelta(hours=8), 6)]),
        Equip(5, "SEQ5", 5, "MODEL-X", [("R-011", d[0] + timedelta(hours=9), 5), ("R-012", d[1] + timedelta(hours=9), 5),
                                        ("R-013", d[2] + timedelta(hours=9), 5)]),
        Equip(6, "SEQ6", 6, "MODEL-Y", [("21", d[0] + timedelta(hours=10), 4), ("22", d[1] + timedelta(hours=10), 4),
                                        ("23", d[2] + timedelta(hours=22), 4)]),  # last roll: still stacking
    ]


DUMMY_TABLE = "log.BarsData_dummy"  # U-133 (review S5-11 §3 (나) ①): dummy bars, kept apart — the seed and the 874 stay as they are
DUMMY_MANIFEST = ROOT / "docker" / "seed_dummy_manifest.json"
# n per (roll index, bar): 0 · 2 · 5 · odd 3 · NULL (a row before the column) in roll 0; one n per roll after (the site's n moves
# with equipment × model, NOTE_1125d §9 [4]); roll 2: a restart inside the dummies (3 layers — a piece of dummies only) and
# one after them (40 layers)
DUMMY_N = {0: [0, 2, 5, 3, 3, None], 1: [5] * 6, 2: [3] * 6}
# U-135 (review S5-14a §2 · S5-14b Q3): the same bars with the column NULL on every row (written before the site recorded
# it) — the dummies stacked as above, to be guessed; and the seed itself with the column there and NULL (the numbers as rc8's)
DUMMY_NULL_TABLE = "log.BarsData_dummy_null"
NULL_TABLE = "log.BarsData_null"
DUMMY_RUNS = {(2, 2): [3, N_LAYERS], (2, 4): [40, N_LAYERS]}


def plan_dummy() -> list[Equip]:
    d = [DAY0 + timedelta(days=i) for i in range(3)]
    return [Equip(7, "DEQ7", 4, "MODEL-Y", [("D1", d[0] + timedelta(hours=8), 6), ("D2", d[1] + timedelta(hours=8), 6),
                                           ("D3", d[2] + timedelta(hours=8), 6)])]


def generate_dummy(null: bool = False) -> tuple[list[tuple], dict]:
    """`null`: the column NULL on every row (U-135) — the dummies stacked all the same."""
    rows, truth = generate(plan_dummy(), special=False, bar_dummy=lambda e, ri, b: DUMMY_N[ri][b - 1],
                           bar_runs=lambda e, ri, b: DUMMY_RUNS.get((ri, b)), dummy_null=null)
    truth["table"] = DUMMY_NULL_TABLE if null else DUMMY_TABLE
    return rows, truth


def generate_null() -> tuple[list[tuple], dict]:
    """The seed as it is, with ADDITIONAL_DATUM there and NULL on every row (U-135 — nothing to split: the numbers as rc8's)."""
    rows, truth = generate(bar_dummy=lambda e, ri, b: None)
    truth["table"] = NULL_TABLE
    return rows, truth


def plan_midnight() -> list[Equip]:
    """Every equipment: a roll from day 1 23:50 across 00:00, then a roll at day 2 01:00 (2 bars each)."""
    d1 = DAY0 + timedelta(days=1)
    return [Equip(i, f"SEQ{i}", i, "MODEL-X" if i == 5 else "MODEL-Y",
                  [(f"M{i}1", d1 - timedelta(minutes=10), 2), (f"M{i}2", d1 + timedelta(hours=1), 2)]) for i in (4, 5, 6)]


def bar_layers(rng, cams: int, tilt: bool, n: int, cam_off: np.ndarray) -> np.ndarray:
    """(n, 6, 2) displacement + fixed camera offset per channel (µm); unused channels zero."""
    z = np.arange(1, n + 1)
    t = np.zeros((n, 2))
    if tilt:
        t[:, 0] = 12.0 / 100 * (z - z.mean())
    out = np.zeros((n, 6, 2))
    for ch in LAYOUTS[cams]:
        out[:, ch - 1] = t + rng.normal(0, 1.5, (n, 2)) + cam_off[ch - 1]
    return out


def company_margins(bar: list[dict], stacking: str) -> None:
    """Fill L/W_Margin1~6, MARGIN and GRADE of one bar the way the company system computes them
    (written here on its own, so the reproduction in barshape.margin is checked, not copied):
    Datum per point = mean of the odd / even layers among LAYER_NO 1…20 (ENABLE = 1 rows); a point's
    displacement = value − Datum of the layer's parity; Y stacking: L% from |dy|, W% from |dx| (X: swapped);
    rate = 100 (design − |d|) / design; MARGIN = running minimum (time order) of the smallest rate, int;
    GRADE = 1 / 2 / 3 / 4 for MARGIN ≥ A / B / C / below."""
    sums: dict = {}
    for r in bar:
        if r["LAYER_NO"] <= 20:
            par = r["LAYER_NO"] % 2
            for i in range(1, 7):
                if r[f"FP{i}_ENABLE"] and r[f"FP{i}_DX"] is not None and r[f"FP{i}_DY"] is not None:
                    acc = sums.setdefault((par, i), [0.0, 0.0, 0])
                    acc[0] += r[f"FP{i}_DX"]
                    acc[1] += r[f"FP{i}_DY"]
                    acc[2] += 1
    running = None
    for r in bar:
        par = r["LAYER_NO"] % 2
        rates = []
        for i in range(1, 7):
            acc = sums.get((par, i))
            if not r[f"FP{i}_ENABLE"] or not acc or r[f"FP{i}_DX"] is None or r[f"FP{i}_DY"] is None:
                r[f"L_Margin{i}"] = r[f"W_Margin{i}"] = None
                continue
            dx, dy = r[f"FP{i}_DX"] - acc[0] / acc[2], r[f"FP{i}_DY"] - acc[1] / acc[2]
            dl, dw = (abs(dy), abs(dx)) if stacking == "Y" else (abs(dx), abs(dy))
            lr = 100.0 * (r["L_MARGIN"] - dl) / r["L_MARGIN"]
            wr = 100.0 * (r["W_MARGIN"] - dw) / r["W_MARGIN"]
            r[f"L_Margin{i}"], r[f"W_Margin{i}"] = round(lr, 3), round(wr, 3)  # decimal(7,3)
            rates += [lr, wr]
        if rates:
            running = min(rates) if running is None else min(running, min(rates))
        r["MARGIN"] = None if running is None else int(round(running))
        r["GRADE"] = None if running is None else (1 if running >= r["A"] else 2 if running >= r["B"] else
                                                   3 if running >= r["C"] else 4)


def generate(equips: list[Equip] | None = None, special: bool = True, bar_dummy=None, bar_runs=None, dummy_null: bool = False) -> tuple[list[tuple], dict]:
    """Rows + ground truth; `special` = the restart / short / OFF / in-progress cases of plan(). U-133: `bar_dummy(equip,
    roll index, bar)` → the bar's ADDITIONAL_DATUM n (on every row, as the site writes it; None = NULL — rows before the
    column) — its first n layers are dummies, TOTAL_LAYER counts them; `bar_runs(...)` → the bar's runs (a restart).
    The dummies are stacked without the odd / even stagger (they do not alternate — NOTE_1126 §1, U-135); `dummy_null`: the
    column written NULL though the n dummies are stacked (U-135 — rows before the site recorded it)."""
    rng = np.random.default_rng(SEED)
    rows: list[tuple] = []
    truth: dict = {"seed": SEED, "total_layer": N_LAYERS, "tz": "Asia/Seoul", "equipments": {}, "rolls": []}
    for eq in equips or plan():
        cam_off = rng.uniform(-300, 300, (6, 2))
        ab_x, ab_y = (X_STACK, 0.0) if eq.model == "MODEL-X" else (0.0, Y_STACK)
        truth["equipments"][eq.name] = {"cams": eq.cams, "model": eq.model, "ab_stack": [ab_x, ab_y],
                                        "stacking": "X" if ab_x not in (0, 1) else "Y"}
        last_roll = eq.rolls[-1]
        for ri, (roll, start, n_bars) in enumerate(eq.rolls):
            t = start
            rinfo = {"equip": eq.name, "roll": roll, "first_time": start.isoformat(), "bars": [], "in_progress": False}
            for b in range(1, n_bars + 1):
                runs = [N_LAYERS]
                status = "valid"
                if special and eq.name == "SEQ4" and ri == 0 and b == 3:
                    runs = [40, N_LAYERS]  # restart: aborted 40 layers, then a full bar
                if special and eq.name == "SEQ5" and ri == 1 and b == 4:
                    runs, status = [87], "short"  # aborted bar: last LAYER_NO 87 < TOTAL_LAYER
                if special and eq.name == "SEQ6" and (roll, start, n_bars) == last_roll and b == n_bars:
                    runs, status = [64], "in_progress"
                    rinfo["in_progress"] = True
                if bar_runs and bar_runs(eq.name, ri, b):
                    runs = bar_runs(eq.name, ri, b)
                n_dummy = bar_dummy(eq.name, ri, b) if bar_dummy else None
                off_bar = special and eq.name == "SEQ5" and ri == 0 and b == 2  # FP2 off for the whole bar
                off_layers = range(50, 60) if (special and eq.name == "SEQ5" and ri == 2 and b == 3) else range(0)
                null_name = special and eq.name == "SEQ4" and ri == 2 and b == 5
                bar_rows: list[dict] = []
                for run in runs:
                    lay = bar_layers(rng, eq.cams, b == 2, run, cam_off)
                    for k in range(run):
                        layer_no = k + 1
                        odd = layer_no % 2 == 1
                        vals = lay[k].copy()
                        is_dummy = bool(n_dummy) and layer_no <= n_dummy
                        if ab_y and odd and not is_dummy:  # Y stacking: odd layers sit AB_STACK_Y lower in Y (not yet corrected) — not the dummies
                            vals[:, 1] -= ab_y
                        enable = [1 if (ch in LAYOUTS[eq.cams]) else 0 for ch in range(1, 7)]
                        if off_bar:
                            enable[1] = 0
                            vals[1] = rng.uniform(-9000, 9000, 2)  # junk while off
                        if layer_no - 1 in off_layers:
                            enable[3] = 0
                            vals[3] = rng.uniform(-9000, 9000, 2)
                        row = {"EquipmentId": eq.id, "EquipmentName": eq.name, "Model": eq.model, "Time": t,
                               "OccurredAtUtc": t + timedelta(minutes=5), "Roll": roll, "BAR_NO": b, "LAYER_NO": layer_no,
                               "FIRST_LAYER": 1 if (b == 1 and layer_no == 1) else 0, "TOTAL_LAYER": N_LAYERS,
                               "SAME_LAYER": 0, "AB_STACK_X": int(ab_x), "AB_STACK_Y": int(ab_y), "GRADE": 1,
                               "MARGIN": None, **DESIGN[eq.model], **GRADE_LIMITS,
                               **({"ADDITIONAL_DATUM": None if dummy_null else n_dummy} if bar_dummy else {})}
                        for ch in range(1, 7):  # FP values are int µm in the company table
                            present = ch in LAYOUTS[eq.cams]
                            row[f"FP{ch}_DX"] = int(round(float(vals[ch - 1, 0]))) if present else 0
                            row[f"FP{ch}_DY"] = int(round(float(vals[ch - 1, 1]))) if present else 0
                            row[f"FP{ch}_ENABLE"] = enable[ch - 1]
                        # LAYER_NAME text: 'true' = odd; other spellings on SEQ6 so the reader is lenient; '' on
                        # 10 % of the layers (company table) → LAYER_NO decides
                        spell = SPELLINGS[(layer_no // 7) % len(SPELLINGS)] if eq.name == "SEQ6" else ("true", "false")
                        name = None if null_name else (spell[0] if odd else spell[1])
                        if name is not None and rng.random() < EMPTY_NAME_SHARE:
                            name = ""
                        row["LAYER_NAME"] = name
                        bar_rows.append(row)
                        t += timedelta(seconds=LAYER_S)
                company_margins(bar_rows, "Y" if ab_y else "X")
                rows.extend(tuple(r.get(c) for c in COLUMNS) for r in bar_rows)
                rinfo["bars"].append({"bar_no": b, "runs": runs, "status": status, "cam_off_bar": [2] if off_bar else [],
                                      "cam_off_layers": {"4": [x + 1 for x in off_layers]} if off_layers else {},
                                      "layer_name_null": null_name, "tilt": b == 2, **({"dummy": n_dummy} if bar_dummy else {})})
                t += BAR_GAP
            rinfo["last_time"] = (t - BAR_GAP).isoformat()
            truth["rolls"].append(rinfo)
    truth["n_rows"] = len(rows)
    ln = COLUMNS.index("LAYER_NAME")
    truth["layer_name_unreadable"] = sum(1 for r in rows if r[ln] in (None, ""))  # → LAYER_NO decides
    # boundary option "roll complete" for the window day 2 00:00–23:59: every roll with a layer in it,
    # from bar 1 (the SEQ4 roll started day 1 23:10 comes in whole)
    w0, w1 = DAY0 + timedelta(days=1), DAY0 + timedelta(days=2) - timedelta(seconds=1)
    truth["window_day2"] = {"from": w0.isoformat(), "to": w1.isoformat(),
                            "rolls_complete": sorted(f"{r['equip']}|{r['roll']}|{r['first_time']}" for r in truth["rolls"]
                                                     if datetime.fromisoformat(r["first_time"]) <= w1
                                                     and datetime.fromisoformat(r["last_time"]) >= w0)}
    return rows, truth


READER = "r2r_reader"  # least-privilege login like the company account: SELECT on log.BarsData only,
                      # no VIEW SERVER STATE (sys.dm_exec_connections → error 297)


def _env(key: str) -> str | None:
    f = ROOT / "docker" / ".env"
    for line in (f.read_text(encoding="utf-8").splitlines() if f.exists() else []):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip()
    return None


def password() -> str:
    pw = _env("MSSQL_SA_PASSWORD")
    if not pw:
        raise SystemExit("docker/.env 에 MSSQL_SA_PASSWORD 가 없습니다 — make db-env")
    return pw


def reader_password() -> str | None:
    return _env("R2R_READER_PASSWORD")


def ensure_reader(host: str = HOST, port: int = PORT, tables: tuple[str, ...] = (TABLE,)) -> bool:
    """Login r2r_reader with SELECT on the given tables only — log.BarsData by default (password from docker/.env;
    skipped without it). A grant belongs to the table object: a table made again loses it (review S7-6b §1 — the 2019
    server's log.BarsData_scale refused the reader with 229 after it was re-created; `--grant-reader` gives it back)."""
    pw = reader_password()
    if not pw:
        return False
    q = pw.replace("'", "''")
    with _connect(host, port, "master", autocommit=True) as c:
        cur = c.cursor()
        cur.execute(f"IF SUSER_ID('{READER}') IS NULL CREATE LOGIN [{READER}] WITH PASSWORD = '{q}', CHECK_POLICY = OFF "
                    f"ELSE ALTER LOGIN [{READER}] WITH PASSWORD = '{q}'")
    with _connect(host, port, autocommit=True) as c:
        cur = c.cursor()
        cur.execute(f"IF USER_ID('{READER}') IS NULL CREATE USER [{READER}] FOR LOGIN [{READER}]")
        for tb in tables:
            if not re.fullmatch(r"log\.BarsData(_[A-Za-z0-9]+)?", tb):
                raise SystemExit(f"--grant-reader: {tb} 는 시험 표가 아님 (log.BarsData · log.BarsData_<이름> 만)")
            cur.execute(f"IF OBJECT_ID('{tb}') IS NOT NULL GRANT SELECT ON OBJECT::{tb} TO [{READER}]")
    return True


def _connect(host: str, port: int, database: str = DATABASE, autocommit: bool = False):
    import pymssql
    return pymssql.connect(server=host, port=str(port), user="sa", password=password(), database=database,
                           autocommit=autocommit)


def seed(rows: list[tuple], host: str = HOST, port: int = PORT, table: str = TABLE) -> None:
    with _connect(host, port, "master", autocommit=True) as c:
        c.cursor().execute(f"IF DB_ID('{DATABASE}') IS NULL CREATE DATABASE {DATABASE}")
    with _connect(host, port) as c:
        cur = c.cursor()
        cur.execute(ddl(table))
        per = 2000 // len(COLUMNS)  # SQL Server: at most 2100 parameters per statement
        cols = ", ".join(f"[{x}]" for x in COLUMNS)
        for i in range(0, len(rows), per):
            chunk = rows[i:i + per]
            ph = ", ".join("(" + ", ".join(["%s"] * len(COLUMNS)) + ")" for _ in chunk)
            cur.execute(f"INSERT INTO {table} ({cols}) VALUES {ph}", tuple(v for r in chunk for v in r))
        c.commit()
        cur.execute(f"SELECT COUNT(*) FROM {table} WITH (NOLOCK)")
        print(f"{table}: {cur.fetchone()[0]}행 ({DATABASE} @ {host}:{port})")
    if table == TABLE and ensure_reader(host, port):  # the grant goes with the re-created table
        print(f"{READER}: log.BarsData SELECT 만 (VIEW SERVER STATE 없음)")


def e2e_base(host: str = HOST, port: int = PORT) -> None:
    """log.BarsData_e2e_base = the seed, for the e2e sites "test" / "test2" (scripts/e2e_fixture.py, every e2e start)."""
    seed(generate()[0], host, port, E2E_BASE)


REPEAT_TABLE = "log.BarsData_repeat"  # U-204 (걸음 0-b §9-5 ① · S7-184 §2-1): the seed with a period put in again — the align's report


def repeat_table(host: str = HOST, port: int = PORT) -> dict:
    """log.BarsData_repeat = the seed, then 11-03's SEQ4 roll 1 put in again as it was (kind 가 — only BarsDataIndex new) and
    SEQ5 roll R-012 put in again under another EquipmentId (kind 나 — the measured values the same). → the rows added per kind."""
    seed(generate()[0], host, port, REPEAT_TABLE)
    cols = [c for c in COLUMNS]
    sel = ", ".join(f"[{c}]" for c in cols)
    sel_b = ", ".join("[EquipmentId] + 1000" if c == "EquipmentId" else f"[{c}]" for c in cols)
    day = "[Time] >= '2026-11-03T00:00:00' AND [Time] < '2026-11-04T00:00:00'"
    out = {}
    with _connect(host, port) as c:
        cur = c.cursor()
        for kind, s, where in (("가", sel, "EquipmentName = 'SEQ4' AND Roll = '1'"), ("나", sel_b, "EquipmentName = 'SEQ5' AND Roll = 'R-012'")):
            cur.execute(f"INSERT INTO {REPEAT_TABLE} ({sel}) SELECT {s} FROM {REPEAT_TABLE} WHERE {day} AND {where}")
            out[kind] = cur.rowcount
        c.commit()
    return out


def e2e_reset(host: str = HOST, port: int = PORT) -> None:
    """log.BarsData_e2e = a fresh copy of the seed (the merge e2e changes it)."""
    seed(generate()[0], host, port, E2E_TABLE)


def e2e_append(host: str = HOST, port: int = PORT) -> int:
    """The still-stacking SEQ6 roll 23: its last bar gets layers 65–120 (same values, 4 s apart)."""
    cols = [c for c in COLUMNS if c not in ("Time", "OccurredAtUtc", "LAYER_NO", "LAYER_NAME")]
    sel = ", ".join(f"r.[{c}]" for c in cols)
    sql = (f"INSERT INTO {E2E_TABLE} ([Time], [OccurredAtUtc], [LAYER_NO], [LAYER_NAME], {', '.join(f'[{c}]' for c in cols)}) "
           f"SELECT DATEADD(second, {int(LAYER_S)} * (n.k - r.LAYER_NO), r.[Time]), "
           f"DATEADD(second, {int(LAYER_S)} * (n.k - r.LAYER_NO), r.OccurredAtUtc), n.k, "
           f"CASE WHEN n.k % 2 = 1 THEN 'true' ELSE 'false' END, {sel} "
           f"FROM {E2E_TABLE} r CROSS JOIN (SELECT TOP ({N_LAYERS}) ROW_NUMBER() OVER (ORDER BY (SELECT 1)) AS k "
           f"FROM sys.all_objects) n "
           f"WHERE r.EquipmentName = 'SEQ6' AND r.Roll = '23' AND r.LAYER_NO = 64 AND n.k > 64 AND r.BAR_NO = "
           f"(SELECT MAX(BAR_NO) FROM {E2E_TABLE} WHERE EquipmentName = 'SEQ6' AND Roll = '23')")
    with _connect(host, port) as c:
        cur = c.cursor()
        cur.execute(sql)
        n = cur.rowcount
        c.commit()
    print(f"{E2E_TABLE}: SEQ6 롤 23 마지막 bar 에 {n}층 추가")
    return n


# ------------------------------------------------------------------ company-scale seed (1-9)
SCALE_TABLE = "log.BarsData_scale"
SCALE_MANIFEST = ROOT / "docker" / "seed_scale_manifest.json"
SCALE_T0 = datetime(2026, 11, 5, 8, 0)  # window start (site local)


def generate_scale(hours: float = 3.0, seed: int = SEED + 1) -> tuple[list[tuple], dict]:
    """Rows of a company-scale window [SCALE_T0, + hours) — 부산 measurements (2026-11-06):
    155 equipments (4 / 5 / 6 cameras = 96 / 11 / 45), 91 models (TOTAL_LAYER 89–752), stacking Y / X /
    none = 55 / 42 / 13 % of the models, rolls of 2–60 h running over days (1–31 bars, bars 3–121 min,
    gaps mostly < 15 min and a few of 1–3 h), FP2 off episodes, LAYER_NAME '' on 10 %, restarts in 4 % of
    the bars, ≈ 1.48 M rows per day. Only rows inside the window are kept (rolls begun earlier are cut)."""
    rng = np.random.default_rng(seed)
    t_end = SCALE_T0 + timedelta(hours=hours)
    models = []
    kinds = ["Y"] * 47 + ["X"] * 37 + ["none"] * 7  # ≈ bars 154 / 121 / 39 of an hour (49 / 39 / 12 %)
    rng.shuffle(kinds)
    for m in range(91):
        stacking = kinds[m]
        # TOTAL_LAYER 89–752 per model, most of them low (measured ≈ 315 layers per bar on average)
        total = 89 if m == 0 else 752 if m == 1 else int(np.clip(rng.lognormal(np.log(260), 0.5), 89, 752))
        models.append({"name": f"M{m + 1:03d}", "total": total, "stacking": stacking,
                       "ab_y": int(rng.integers(900, 1600)) if stacking == "Y" else 0,
                       "ab_x": int(rng.integers(900, 1300)) if stacking == "X" else (1 if rng.random() < 0.5 else 0),
                       "L": int(rng.integers(80, 160)), "W": int(rng.integers(70, 140)),
                       "dir": stacking if stacking != "none" else ("Y" if rng.random() < 0.5 else "X")})
    if not any(m["stacking"] == "none" for m in models):
        models[-1].update(stacking="none", ab_y=0, ab_x=0, dir="X")
    # measured 4 / 5 / 6 cameras = 96 / 11 / 45 = 152 of 155 equipments: the other 3 are taken as 4 cameras [확인필요]
    cams = [4] * 96 + [5] * 11 + [6] * 45 + [4] * 3
    rng.shuffle(cams)
    rows: list[tuple] = []
    stats = {"rolls": set(), "bars": 0, "restart_bars": 0, "fp2_off_bars": 0, "gaps_min": [], "bar_minutes": [],
             "layer_name_empty": 0, "stacking_bars": {"Y": 0, "X": 0, "none": 0}}
    idx = 0
    for e in range(155):
        name, nc = f"EQ{e + 1:03d}", cams[e]
        model = models[int(rng.integers(0, len(models)))]
        cam_off = rng.uniform(-300, 300, (6, 2))
        t = SCALE_T0 - timedelta(hours=float(rng.uniform(0, 60)))  # a roll already running at the window start
        roll_no = int(rng.integers(1000, 9000))
        while t < t_end:
            roll = f"R{e + 1:03d}{roll_no:05d}"  # a 13-character-ish roll code
            roll_no += 1
            if rng.random() < 0.3:  # the model changes between rolls now and then
                model = models[int(rng.integers(0, len(models)))]
            roll_h = float(rng.uniform(2, 60))
            period = float(np.clip(rng.lognormal(np.log(45), 0.55), 4, 125))  # minutes per bar incl. the gap (≈ 30 bars / equipment-day)
            n_bars = int(np.clip(round(roll_h * 60 / period), 1, 31))
            for bno in range(1, n_bars + 1):
                gap = float(rng.uniform(60, 180)) if rng.random() < 0.003 else float(rng.uniform(0.5, 15))  # ≈ 13 / day
                dur = float(np.clip(period - gap if gap < 15 else period, 3, 121))
                total = model["total"]
                layer_s = dur * 60 / total
                bar_t0 = t
                t_bar_end = bar_t0 + timedelta(seconds=layer_s * total)
                if t_bar_end >= SCALE_T0 and bar_t0 < t_end:
                    restart = rng.random() < 0.04
                    runs = [int(rng.integers(5, max(6, total // 2))), total] if restart else [total]
                    fp2_off = nc in (5, 6) and rng.random() < 0.15
                    bar_rows = []
                    tt = bar_t0
                    for run in runs:
                        lay = bar_layers(rng, nc, rng.random() < 0.1, run, cam_off)
                        for k in range(run):
                            ln = k + 1
                            odd = ln % 2 == 1
                            vals = lay[k].copy()
                            if model["ab_y"] and odd:
                                vals[:, 1] -= model["ab_y"]
                            if tt >= SCALE_T0 and tt < t_end:
                                idx += 1
                                row = {"BarsDataIndex": idx, "EquipmentId": e + 1, "EquipmentName": name, "Model": model["name"],
                                       "Time": tt, "OccurredAtUtc": tt + timedelta(minutes=float(rng.uniform(2, 14))),
                                       "Roll": roll, "BAR_NO": bno, "LAYER_NO": ln, "FIRST_LAYER": 1 if ln == 1 and rng.random() < 0.3 else 0,
                                       "TOTAL_LAYER": total, "SAME_LAYER": 0, "AB_STACK_X": model["ab_x"], "AB_STACK_Y": model["ab_y"],
                                       "L_MARGIN": model["L"], "W_MARGIN": model["W"], **GRADE_LIMITS}
                                for ch in range(1, 7):
                                    present = ch in LAYOUTS[nc]
                                    off = present and ch == 2 and fp2_off
                                    row[f"FP{ch}_DX"] = int(round(rng.uniform(-9000, 9000) if off else vals[ch - 1, 0])) if present else 0
                                    row[f"FP{ch}_DY"] = int(round(rng.uniform(-9000, 9000) if off else vals[ch - 1, 1])) if present else 0
                                    row[f"FP{ch}_ENABLE"] = 0 if (not present or off) else 1
                                nm = "true" if odd else "false"
                                if rng.random() < EMPTY_NAME_SHARE:
                                    nm = ""
                                    stats["layer_name_empty"] += 1
                                row["LAYER_NAME"] = nm
                                bar_rows.append(row)
                            tt += timedelta(seconds=layer_s)
                    if bar_rows:
                        company_margins(bar_rows, model["dir"])
                        rows.extend(tuple(r.get(c) for c in ["BarsDataIndex", *COLUMNS]) for r in bar_rows)
                        stats["rolls"].add((name, roll))
                        stats["bars"] += 1
                        stats["restart_bars"] += int(restart)
                        stats["fp2_off_bars"] += int(fp2_off)
                        stats["bar_minutes"].append(dur)
                        stats["stacking_bars"][model["stacking"]] += 1
                        stats["gaps_min"].append(gap)
                    t = tt
                else:
                    t = t_bar_end
                t += timedelta(minutes=gap)
                if t >= t_end:
                    break
            t += timedelta(minutes=float(rng.uniform(1, 30)))  # change-over between rolls
    g = np.array(stats["gaps_min"])
    truth = {"seed": seed, "hours": hours, "t0": SCALE_T0.isoformat(), "n_rows": len(rows), "equipments": 155,
             "cams": {k: cams.count(k) for k in (4, 5, 6)}, "cams_note": "96 / 11 / 45 measured = 152; 3 more taken as 4 cameras [확인필요]",
             "models": len({m["name"] for m in models}),
             "total_layer": [min(m["total"] for m in models), max(m["total"] for m in models)],
             "rolls": len(stats["rolls"]), "bars": stats["bars"], "restart_share": round(stats["restart_bars"] / max(stats["bars"], 1), 4),
             "fp2_off_bars": stats["fp2_off_bars"], "layer_name_empty_share": round(stats["layer_name_empty"] / max(len(rows), 1), 4),
             "stacking_models": {k: sum(m["stacking"] == k for m in models) for k in ("Y", "X", "none")},
             "stacking_bars": stats["stacking_bars"],
             "gaps": {"under_15_min": round(float((g < 15).mean()), 3), "60_180_min": int(((g >= 60) & (g <= 180)).sum()),
                      "over_180_min": int((g > 180).sum())},
             "bar_minutes": [round(float(min(stats["bar_minutes"])), 1), round(float(max(stats["bar_minutes"])), 1)]}
    return rows, truth


def seed_scale(rows: list[tuple], container: str = CONTAINER, host: str = HOST, port: int = PORT) -> None:
    """BULK INSERT through a CSV copied into the container (multi-row INSERT is far too slow for a day)."""
    import csv
    import subprocess
    import tempfile
    with _connect(host, port, "master", autocommit=True) as c:
        c.cursor().execute(f"IF DB_ID('{DATABASE}') IS NULL CREATE DATABASE {DATABASE}")
    with _connect(host, port, autocommit=True) as c:
        c.cursor().execute(ddl(SCALE_TABLE))
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp) / "scale.csv"
        with f.open("w", encoding="utf-8", newline="") as fh:
            w = csv.writer(fh, quoting=csv.QUOTE_MINIMAL, lineterminator="\n")
            for r in rows:  # None → empty (NULL); '' → "" (empty string)
                w.writerow(["" if v is None else ('""' if v == "" else (v.isoformat(sep=" ", timespec="milliseconds")
                            if isinstance(v, datetime) else v)) for v in r])
        text = f.read_text(encoding="utf-8").replace('""""""', '""')
        f.write_text(text, encoding="utf-8")
        subprocess.run(["docker", "cp", str(f), f"{container}:/var/opt/mssql/data/r2r_scale.csv"], check=True)
    with _connect(host, port, autocommit=True) as c:
        cur = c.cursor()
        cur.execute(f"BULK INSERT {SCALE_TABLE} FROM '/var/opt/mssql/data/r2r_scale.csv' WITH (FORMAT = 'CSV', "
                    "FIELDTERMINATOR = ',', ROWTERMINATOR = '0x0a', KEEPIDENTITY, TABLOCK)")
        cur.execute(f"SELECT COUNT(*) FROM {SCALE_TABLE} WITH (NOLOCK)")
        print(f"{SCALE_TABLE}: {cur.fetchone()[0]:,}행 (BULK INSERT)")
    if ensure_reader(host, port, (SCALE_TABLE,)):  # (the table was made again — its grant with it; else the reader is refused: 229)
        print(f"{READER}: {SCALE_TABLE} SELECT")


C874_TABLE = "log.BarsData_c874"
C874_T0 = datetime(2026, 11, 9, 6, 0)


def generate_c874(out_csv: Path, seed: int = SEED + 874) -> dict:
    """RC8 (RUN_1121 2장): the company's 874 rolls in shape — written straight to a CSV (≈ 7 M rows do not fit as
    tuples). ≈ 150 equipments one after another over ≈ a week; 28 % of the rolls have 1–7 bars, the rest 20–70;
    60–600 layers a bar; jitter per equipment 2–8 µm (median 4); growth inside a bar along one mode with median 12 ·
    p90 27 · p99 55 µm (lognormal, σ 0.633) and back to the start at the next bar (saw tooth); design margins
    L · W 300–500 µm per model, L along MD in half the models (stacking Y) and W in the other half (X); grade lower
    limits 90 · 80 · 70. Edge bars: < 20 layers, one camera off for the bar, empty layer values (NULL), all values
    equal, aborted (NG: last LAYER_NO < TOTAL_LAYER), restarted. An equipment keeps its model and changes it between
    rolls now and then (30 %). 3판: a roll keeps one growth mode (90 % of its bars) and size (bar to bar ≈ ±25 %), its bars'
    start wanders slowly — the company's outlier-bar shares (≈ 9 % by slope) need neighbours alike. Synthetic — no company value."""
    import csv
    rng = np.random.default_rng(seed)
    limits = {"A": 90.0, "B": 80.0, "C": 70.0}
    models = []
    for m in range(40):
        stacking = "Y" if m % 2 == 0 else "X"  # Y: L from |dy| (L across MD … the company's pairing) — both kinds mixed
        total = int(np.clip(rng.lognormal(np.log(260), 0.55), 60, 600))
        models.append({"name": f"CM{m + 1:02d}", "total": total, "stacking": stacking,
                       "ab_y": int(rng.integers(900, 1600)) if stacking == "Y" else 0,
                       "ab_x": int(rng.integers(900, 1300)) if stacking == "X" else 0,
                       "L": int(rng.integers(300, 501)), "W": int(rng.integers(300, 501))})
    n_eq, n_rolls = 150, 874
    rolls_of = np.bincount(rng.integers(0, n_eq, n_rolls), minlength=n_eq)
    cams = rng.choice([4, 5, 6], n_eq, p=[0.62, 0.08, 0.30])
    modes = ["Tx", "Ty", "rot", "Sx", "Sy"]
    st = {"rolls": 0, "bars": 0, "rows": 0, "short_rolls": 0, "short_bars": 0, "cam_off_bars": 0, "null_bars": 0,
          "flat_bars": 0, "ng_bars": 0, "restart_bars": 0, "growth": [], "jitter": [], "layers": []}
    idx = 0
    with out_csv.open("w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh, quoting=csv.QUOTE_MINIMAL, lineterminator="\n")
        for e in range(n_eq):
            name, nc = f"EQ{e + 1:03d}", int(cams[e])
            jit = float(np.clip(rng.lognormal(np.log(4.0), 0.35), 2.0, 8.0))
            st["jitter"].append(jit)
            cam_off = rng.uniform(-300, 300, (6, 2))
            t = C874_T0 + timedelta(minutes=float(rng.uniform(0, 600)))
            model = models[int(rng.integers(0, len(models)))]
            for r in range(int(rolls_of[e])):
                if r and rng.random() < 0.3:  # the model changes between rolls now and then (as generate_scale) — ③ needs rolls of one model
                    model = models[int(rng.integers(0, len(models)))]
                short = rng.random() < 0.28
                n_bars = int(rng.integers(1, 8)) if short else int(rng.integers(20, 71))
                roll = f"R{e + 1:03d}{1000 + r:05d}"
                roll_mode = modes[int(rng.integers(0, len(modes)))]  # (3판: a roll grows along one mode, its size the roll's own)
                roll_E = float(rng.lognormal(np.log(12.0), 0.58))
                drift = np.zeros(2)
                st["rolls"] += 1
                st["short_rolls"] += int(short)
                for bno in range(1, n_bars + 1):
                    total = model["total"]
                    kind = rng.random()
                    n = total
                    ng = kind < 0.03
                    if ng:
                        n = int(rng.integers(max(2, total // 5), total))  # aborted: NG
                    tiny = 0.03 <= kind < 0.05
                    if tiny:
                        n = int(rng.integers(3, 20))  # fewer than 20 layers
                    restart = 0.05 <= kind < 0.09
                    cam_off_bar = 0.09 <= kind < 0.12 and nc >= 4
                    nulls = 0.12 <= kind < 0.14
                    flat = 0.14 <= kind < 0.145
                    mode = roll_mode if rng.random() < 0.9 else modes[int(rng.integers(0, len(modes)))]
                    E = roll_E * float(rng.lognormal(0.0, 0.25))  # (bar to bar ≈ ±25 % — neighbours alike, as a company roll)
                    st["growth"].append(E)
                    st["layers"].append(n)
                    layer_s = float(rng.uniform(4.0, 8.0))
                    runs = [int(rng.integers(5, max(6, n // 2))), n] if restart and n > 12 else [n]
                    bar_rows = []
                    off_ch = int(rng.choice(list(LAYOUTS[nc]))) if cam_off_bar else None
                    drift += rng.normal(0, 0.6, 2)  # the bar's start (Datum) wanders slowly along the roll
                    start = drift + rng.normal(0, 1.0, 2)
                    for run in runs:
                        z = np.arange(run) / max(run - 1, 1)
                        for k in range(run):
                            ln = k + 1
                            odd = ln % 2 == 1
                            idx += 1
                            row = {"BarsDataIndex": idx, "EquipmentId": e + 1, "EquipmentName": name, "Model": model["name"],
                                   "Time": t, "OccurredAtUtc": t + timedelta(minutes=5), "Roll": roll, "BAR_NO": bno,
                                   "LAYER_NO": ln, "FIRST_LAYER": 1 if ln == 1 else 0, "TOTAL_LAYER": total, "SAME_LAYER": 0,
                                   "AB_STACK_X": model["ab_x"], "AB_STACK_Y": model["ab_y"],
                                   "L_MARGIN": model["L"], "W_MARGIN": model["W"], **limits}
                            g = E * z[k]
                            for ch in range(1, 7):
                                if ch not in LAYOUTS[nc]:
                                    row[f"FP{ch}_DX"] = row[f"FP{ch}_DY"] = 0
                                    row[f"FP{ch}_ENABLE"] = 0
                                    continue
                                sx, sy = LAYOUTS[nc][ch]
                                dx = {"Tx": g, "Ty": 0.0, "rot": -sy * g, "Sx": sx * g, "Sy": 0.0}[mode]
                                dy = {"Tx": 0.0, "Ty": g, "rot": sx * g, "Sx": 0.0, "Sy": sy * g}[mode]
                                if flat:
                                    vx, vy = cam_off[ch - 1]
                                else:
                                    vx = cam_off[ch - 1, 0] + start[0] + dx + rng.normal(0, jit)
                                    vy = cam_off[ch - 1, 1] + start[1] + dy + rng.normal(0, jit)
                                if model["ab_y"] and odd:
                                    vy -= model["ab_y"]
                                off = ch == off_ch
                                if nulls and rng.random() < 0.2:
                                    row[f"FP{ch}_DX"] = row[f"FP{ch}_DY"] = None
                                    row[f"FP{ch}_ENABLE"] = 1
                                else:
                                    row[f"FP{ch}_DX"] = int(round(rng.uniform(-9000, 9000) if off else vx))
                                    row[f"FP{ch}_DY"] = int(round(rng.uniform(-9000, 9000) if off else vy))
                                    row[f"FP{ch}_ENABLE"] = 0 if off else 1
                            row["LAYER_NAME"] = "" if rng.random() < EMPTY_NAME_SHARE else ("true" if odd else "false")
                            bar_rows.append(row)
                            t += timedelta(seconds=layer_s)
                    company_margins(bar_rows, model["stacking"])
                    for row in bar_rows:
                        w.writerow(["" if (v := row.get(c, row.get(c))) is None else ('""' if v == "" else
                                    (v.isoformat(sep=" ", timespec="milliseconds") if isinstance(v, datetime) else v))
                                    for c in ["BarsDataIndex", *COLUMNS]])
                    st["bars"] += 1
                    st["rows"] += len(bar_rows)
                    st["short_bars"] += int(tiny)
                    st["cam_off_bars"] += int(cam_off_bar)
                    st["null_bars"] += int(nulls)
                    st["flat_bars"] += int(flat)
                    st["ng_bars"] += int(ng or tiny)
                    st["restart_bars"] += int(restart and n > 12)
                    t += timedelta(minutes=float(rng.uniform(0.5, 12)))
                t += timedelta(minutes=float(rng.uniform(5, 40)))  # change-over between rolls
    q = lambda a, p: round(float(np.percentile(a, p)), 1)  # noqa: E731
    return {"seed": seed, "table": C874_TABLE, "t0": C874_T0.isoformat(), "equipments": n_eq, "models": len(models),
            "rolls": st["rolls"], "short_rolls_share": round(st["short_rolls"] / st["rolls"], 3), "bars": st["bars"], "rows": st["rows"],
            "edge_bars": {k: st[k] for k in ("short_bars", "cam_off_bars", "null_bars", "flat_bars", "ng_bars", "restart_bars")},
            "jitter_um": {"median": q(st["jitter"], 50), "min": q(st["jitter"], 0), "max": q(st["jitter"], 100)},
            "growth_um": {"median": q(st["growth"], 50), "p90": q(st["growth"], 90), "p99": q(st["growth"], 99)},
            "layers": {"median": q(st["layers"], 50), "min": int(min(st["layers"])), "max": int(max(st["layers"]))},
            "margins_um": [min(min(m["L"], m["W"]) for m in models), max(max(m["L"], m["W"]) for m in models)],
            "grade_limits": limits, "stacking_models": {k: sum(m["stacking"] == k for m in models) for k in ("Y", "X")}}


def seed_c874(csv_path: Path, container: str = CONTAINER, host: str = HOST, port: int = PORT, chunk: int = 1_000_000) -> None:
    """In pieces of `chunk` rows (copied into the container one at a time, BATCHSIZE, simple recovery): the test
    server's disk is small and one BULK INSERT of ≈ 10 M rows filled its log."""
    import subprocess
    import tempfile
    with _connect(host, port, "master", autocommit=True) as c:
        c.cursor().execute(f"IF DB_ID('{DATABASE}') IS NULL CREATE DATABASE {DATABASE}")
        c.cursor().execute(f"ALTER DATABASE {DATABASE} SET RECOVERY SIMPLE")
    with _connect(host, port, autocommit=True) as c:
        c.cursor().execute(ddl(C874_TABLE))
    remote = "/var/opt/mssql/data/r2r_c874_part.csv"
    with csv_path.open(encoding="utf-8") as src, tempfile.TemporaryDirectory() as tmp:
        part = Path(tmp) / "part.csv"
        n = 0
        while True:
            lines = [ln.replace('""""""', '""') for _, ln in zip(range(chunk), src)]
            if not lines:
                break
            part.write_text("".join(lines), encoding="utf-8")
            subprocess.run(["docker", "cp", str(part), f"{container}:{remote}"], check=True)
            with _connect(host, port, autocommit=True) as c:
                c.cursor().execute(f"BULK INSERT {C874_TABLE} FROM '{remote}' WITH (FORMAT = 'CSV', FIELDTERMINATOR = ',', "
                                   "ROWTERMINATOR = '0x0a', KEEPIDENTITY, TABLOCK, BATCHSIZE = 100000)")
            n += len(lines)
            print(f"  {n:,}행", flush=True)
    subprocess.run(["docker", "exec", container, "rm", "-f", remote], check=False)
    with _connect(host, port, autocommit=True) as c:
        cur = c.cursor()
        cur.execute(f"SELECT COUNT(*) FROM {C874_TABLE} WITH (NOLOCK)")
        print(f"{C874_TABLE}: {cur.fetchone()[0]:,}행 (BULK INSERT, 조각 {chunk:,}행)")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--manifest-only", action="store_true")
    ap.add_argument("--dummy", action="store_true", help=f"{DUMMY_TABLE}: dummy bars (U-133 — n 0 · 2 · 5 · odd · NULL · restarts)")
    ap.add_argument("--dummy-null", action="store_true", help=f"{DUMMY_NULL_TABLE}: the same with the column NULL (U-135 — guessed)")
    ap.add_argument("--repeat", action="store_true", help=f"{REPEAT_TABLE}: the seed with 11-03's two rolls put in again (가 · 나)")
    ap.add_argument("--null", action="store_true", help=f"{NULL_TABLE}: the seed with the column there and NULL (U-135)")
    ap.add_argument("--grant-reader", metavar="TABLE", nargs="+",
                    help=f"only: {READER} gets SELECT on these test tables again (no data touched) — e.g. {SCALE_TABLE}")
    ap.add_argument("--e2e-reset", action="store_true", help=f"{E2E_TABLE} = fresh copy of the seed")
    ap.add_argument("--e2e-append", action="store_true", help=f"{E2E_TABLE}: finish the still-stacking bar")
    ap.add_argument("--scale", choices=["3h", "1d"], help=f"{SCALE_TABLE}: company-scale window (3 hours or one day)")
    ap.add_argument("--company874", metavar="DIR", help=f"{C874_TABLE}: the company's 874 rolls in shape (RC8); CSV · manifest in DIR (outside the repo)")
    ap.add_argument("--company874-insert", metavar="DIR", help="only the BULK INSERT of DIR/c874.csv (made before)")
    a = ap.parse_args()
    if a.grant_reader:
        ok = ensure_reader(HOST, PORT, tuple(a.grant_reader))
        print(f"{READER}: SELECT on {' · '.join(a.grant_reader)} ({DATABASE} @ {HOST}:{PORT})" if ok else f"{READER}: 건너뜀 — docker/.env 에 읽기 계정의 비밀번호가 없음")
        return
    if a.company874_insert:
        seed_c874(Path(a.company874_insert) / "c874.csv")
        return
    if a.company874:
        import time as _time
        t0 = _time.perf_counter()
        d = Path(a.company874)
        d.mkdir(parents=True, exist_ok=True)
        truth = generate_c874(d / "c874.csv")
        print(f"생성 {truth['rows']:,}행 · {_time.perf_counter() - t0:.0f} s")
        (d / "c874_manifest.json").write_text(json.dumps(truth, indent=1, ensure_ascii=False), encoding="utf-8")
        seed_c874(d / "c874.csv")
        (d / "c874.csv").unlink()
        print(f"manifest: {d / 'c874_manifest.json'} ({_time.perf_counter() - t0:.0f} s)")
        return
    if a.scale:
        import time as _time
        t0 = _time.perf_counter()
        rows, truth = generate_scale(3.0 if a.scale == "3h" else 24.0)
        print(f"생성 {len(rows):,}행 · {_time.perf_counter() - t0:.1f} s")
        SCALE_MANIFEST.write_text(json.dumps(truth, indent=1, ensure_ascii=False), encoding="utf-8")
        seed_scale(rows)
        print(f"manifest: {SCALE_MANIFEST} ({_time.perf_counter() - t0:.1f} s)")
        return
    if a.dummy_null or a.null:
        rows, truth = generate_dummy(null=True) if a.dummy_null else generate_null()
        seed(rows, table=truth["table"])
        print(f"{truth['table']}: 행 {len(rows)}")
        return
    if a.dummy:
        rows, truth = generate_dummy()
        DUMMY_MANIFEST.write_text(json.dumps(truth, indent=1, ensure_ascii=False), encoding="utf-8")
        seed(rows, table=DUMMY_TABLE)
        print(f"{DUMMY_TABLE}: 행 {len(rows)} · manifest {DUMMY_MANIFEST}")
        return
    if a.repeat:
        print(f"{REPEAT_TABLE}: 더 넣은 행 {repeat_table()}")
        return
    if a.e2e_reset or a.e2e_append:
        e2e_reset() if a.e2e_reset else e2e_append()
        return
    rows, truth = generate()
    MANIFEST.write_text(json.dumps(truth, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"manifest: {MANIFEST} (롤 {len(truth['rolls'])} · 행 {len(rows)})")
    if not a.manifest_only:
        seed(rows)
        seed(generate(plan_midnight(), special=False)[0], table=MIDNIGHT_TABLE)


if __name__ == "__main__":
    main()
