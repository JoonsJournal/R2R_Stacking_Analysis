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
                if r[f"FP{i}_ENABLE"]:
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
            if not r[f"FP{i}_ENABLE"] or not acc:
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


def generate(equips: list[Equip] | None = None, special: bool = True) -> tuple[list[tuple], dict]:
    """Rows + ground truth; `special` = the restart / short / OFF / in-progress cases of plan()."""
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
                        if ab_y and odd:  # Y stacking: odd layers sit AB_STACK_Y lower in Y (not yet corrected)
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
                               "MARGIN": None, **DESIGN[eq.model], **GRADE_LIMITS}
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
                                      "layer_name_null": null_name, "tilt": b == 2})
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


def ensure_reader(host: str = HOST, port: int = PORT) -> bool:
    """Login r2r_reader with SELECT on log.BarsData only (password from docker/.env; skipped without it)."""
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
        cur.execute(f"GRANT SELECT ON OBJECT::log.BarsData TO [{READER}]")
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


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--manifest-only", action="store_true")
    ap.add_argument("--e2e-reset", action="store_true", help=f"{E2E_TABLE} = fresh copy of the seed")
    ap.add_argument("--e2e-append", action="store_true", help=f"{E2E_TABLE}: finish the still-stacking bar")
    ap.add_argument("--scale", choices=["3h", "1d"], help=f"{SCALE_TABLE}: company-scale window (3 hours or one day)")
    a = ap.parse_args()
    if a.scale:
        import time as _time
        t0 = _time.perf_counter()
        rows, truth = generate_scale(3.0 if a.scale == "3h" else 24.0)
        print(f"생성 {len(rows):,}행 · {_time.perf_counter() - t0:.1f} s")
        SCALE_MANIFEST.write_text(json.dumps(truth, indent=1, ensure_ascii=False), encoding="utf-8")
        seed_scale(rows)
        print(f"manifest: {SCALE_MANIFEST} ({_time.perf_counter() - t0:.1f} s)")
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
