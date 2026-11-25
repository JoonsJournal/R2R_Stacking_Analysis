"""The site log.BarsData in one table — column names, measured types (부산, SQL Server 2019,
2026-11-06), what the loader reads, and the indexes. Everything else is generated from here:
sites.DEFAULT_COLUMNS (built-in mapping), the test-seed DDL (scripts/seed_mssql.py), the `columns:`
block of config/sites.example.yaml (`python -m barshape.dbsource.schema --example`, checked by a test)
and the dbcheck type comparison.

Meaning (confirmed 2026-11-06): FIRST_LAYER and SAME_LAYER carry no usable meaning (FIRST_LAYER is
kept per layer, never used for rolls); OccurredAtUtc is the DB write time (Time + 2–14 min), not UTC —
not read. L_MARGIN / W_MARGIN = design margins (µm); A / B / C = lower limits (margin %) of grades
A / B / C; L/W_Margin1~6 and MARGIN = values the site system computed.
"""

from __future__ import annotations

import sys
from dataclasses import dataclass


@dataclass(frozen=True)
class Col:
    name: str  # DB column
    type: str  # measured SQL Server type
    key: str | None = None  # logical name the loader reads it as (None = not read)
    nullable: bool = True
    note: str = ""


N_FP = 6
FP_PATTERN = {"dx": "FP{i}_DX", "dy": "FP{i}_DY", "enable": "FP{i}_ENABLE", "count": N_FP}
FP_TYPES = {"dx": "int", "dy": "int", "enable": "bit"}

TABLE: list[Col] = [
    Col("BarsDataIndex", "bigint", "index", False, "PK (clustered) — key-set paging, duplicate check"),
    Col("EquipmentId", "int", "equip_id", False, "no index contains it — result column only"),
    Col("EquipmentName", "nvarchar(100)", "equip_name", False, "equipment key (indexed)"),
    Col("Model", "nvarchar(100)", "model", False, "partial-match search"),
    Col("Time", "datetime2(3)", "time", False, "site local time"),
    Col("OccurredAtUtc", "datetime2(3)", None, True, "DB write time, not UTC — not read"),
    Col("Roll", "nvarchar(100)", "roll", False, "roll code (may repeat over time and across equipments)"),
    Col("BAR_NO", "int", "bar_no", False, "from 1"),
    Col("LAYER_NO", "int", "layer_no", False, "from 1; restarts inside a bar ≈ 4 %"),
    Col("LAYER_NAME", "nvarchar(100)", "layer_name", True, "'true' = odd (A), 'false' = even (B), '' → LAYER_NO"),
    Col("FIRST_LAYER", "bit", "first_layer", True, "meaning unknown — kept, never used"),
    Col("TOTAL_LAYER", "int", "total_layer", True, "layers of a complete bar (per model)"),
    Col("SAME_LAYER", "bit", None, True, "no meaning — not read"),
    *[Col(FP_PATTERN[k].format(i=i), FP_TYPES[k], f"fp{i}_{k}", True)
      for i in range(1, N_FP + 1) for k in ("dx", "dy", "enable")],
    Col("AB_STACK_X", "int", "ab_stack_x", True, "∉ {0, 1} → X stacking (values already corrected); 1 = no meaning"),
    Col("AB_STACK_Y", "int", "ab_stack_y", True, "≠ 0 → Y stacking (odd-layer Y low by it)"),
    Col("GRADE", "int", "grade", True, "1–5 = A–E (5 = slope fail, display only)"),
    Col("MARGIN", "int", "margin", True, "site: cumulative minimum margin %"),
    Col("W_MARGIN", "int", "w_margin", True, "design margin W (µm)"),
    Col("L_MARGIN", "int", "l_margin", True, "design margin L (µm)"),
    Col("A", "decimal(7,3)", "grade_a", True, "lower margin % of grade A [확인필요: type]"),
    Col("B", "decimal(7,3)", "grade_b", True, "lower margin % of grade B [확인필요: type]"),
    Col("C", "decimal(7,3)", "grade_c", True, "lower margin % of grade C [확인필요: type]"),
    *[Col(f"{lw}_Margin{i}", "decimal(7,3)", f"{lw.lower()}_margin{i}", True, f"site: {lw} margin % of point {i}")
      for i in range(1, N_FP + 1) for lw in ("L", "W")],
    Col("ADDITIONAL_DATUM", "int", "additional_datum", True, "U-133 (site, 2026-11-25 ~): ≥ 1 → the bar's first n layers are dummies; optional — older tables lack it"),
]

# logical names a site table may lack (U-133 · review S5-5 B1): read only where seen (dbsource/columns.py)
OPTIONAL: frozenset[str] = frozenset({"additional_datum"})

# indexes of the site table (measured 2026-11-06); the seed creates the same ones
_DETAIL = ["BAR_NO", "LAYER_NO", "GRADE", "TOTAL_LAYER", *[f"{lw}_Margin{i}" for i in range(1, N_FP + 1) for lw in ("L", "W")],
           *[FP_PATTERN[k].format(i=i) for i in range(1, N_FP + 1) for k in ("dx", "dy")], "AB_STACK_X"]
INDEXES: list[tuple[str, list[str], list[str]]] = [  # (name, keys, include) — all nonclustered
    ("IX_BarsData_Stats_Covering", ["Time", "EquipmentName", "Model"],
     ["Roll", "BAR_NO", "LAYER_NO", "GRADE", "TOTAL_LAYER", "W_MARGIN", "L_MARGIN"]),
    ("IX_BarsData_Equip_Roll_Detail", ["EquipmentName", "Roll", "Time"], _DETAIL),
    ("IX_barsData_Equip_Model_detail", ["EquipmentName", "Model", "Time"], _DETAIL),
    ("IX_BarsData_Optimization_WindowFunc", ["Time", "EquipmentName", "LAYER_NO", "Model"],
     ["GRADE", "TOTAL_LAYER", "W_MARGIN", "L_MARGIN"]),
]
PK = ("PK_BarsData", "BarsDataIndex")


def read_columns() -> list[Col]:
    """Columns the loader maps (logical name → column), FP channels excluded (they follow FP_PATTERN)."""
    return [c for c in TABLE if c.key and not c.key.startswith("fp")]


def ddl(table: str = "log.BarsData") -> str:
    """CREATE TABLE + PK + the site indexes (test seed only — never run against a site DB)."""
    schema, name = table.split(".", 1) if "." in table else ("dbo", table)
    cols = []
    for c in TABLE:
        if c.name == PK[1]:
            cols.append(f"  [{c.name}] {c.type} IDENTITY(1,1) NOT NULL")
        else:
            cols.append(f"  [{c.name}] {c.type} {'NULL' if c.nullable else 'NOT NULL'}")
    out = [f"IF SCHEMA_ID('{schema}') IS NULL EXEC('CREATE SCHEMA [{schema}]');",
           f"IF OBJECT_ID('{schema}.{name}') IS NOT NULL DROP TABLE [{schema}].[{name}];",
           f"CREATE TABLE [{schema}].[{name}] (\n" + ",\n".join(cols) +
           f",\n  CONSTRAINT [{PK[0]}_{name}] PRIMARY KEY CLUSTERED ([{PK[1]}])\n);"]
    for ix, keys, inc in INDEXES:
        # exact site names on log.BarsData; other seed tables get their own (index names are per schema)
        ixn = ix if name == "BarsData" else ix.replace("BarsData", name).replace("barsData", name)
        out.append(f"CREATE NONCLUSTERED INDEX [{ixn}] ON [{schema}].[{name}] ({', '.join(f'[{k}]' for k in keys)}) "
                   f"INCLUDE ({', '.join(f'[{k}]' for k in inc)});")
    return "\n".join(out)


def insert_columns() -> list[str]:
    """Columns a seed row carries, in TABLE order (everything but the identity key)."""
    return [c.name for c in TABLE if c.name != PK[1]]


def example_columns_yaml(indent: str = "    ") -> str:
    """The `columns:` + `fp:` block of config/sites.example.yaml."""
    w = max(len(c.key) for c in read_columns()) + 1
    lines = [f"{indent}columns:"]
    for c in read_columns():
        t = f'"{c.type}"' if "," in c.type else c.type  # decimal(7,3): the comma would split a flow mapping
        lines.append(f"{indent}  {(c.key + ':').ljust(w)} {{name: {c.name}, type: {t}}}" + (f"   # {c.note}" if c.note else ""))
    fp = ", ".join(f'{k}: "{v}"' for k, v in FP_PATTERN.items() if k != "count")
    lines.append(f"{indent}fp: {{{fp}, count: {N_FP}}}   # FP1…FP6 — DX/DY int, ENABLE bit")
    return "\n".join(lines)


if __name__ == "__main__":
    if "--example" in sys.argv:
        print(example_columns_yaml())
    else:
        print(ddl(sys.argv[1] if len(sys.argv) > 1 else "log.BarsData"))
