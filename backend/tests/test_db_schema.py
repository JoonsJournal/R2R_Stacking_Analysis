"""One column table (barshape/dbsource/schema.py) → built-in mapping, sites.example.yaml, seed DDL;
dbcheck type judgement (same / 참고 / 실패); LAYER_NAME '' → LAYER_NO parity."""

from __future__ import annotations

from pathlib import Path

import yaml

from barshape import dbcheck
from barshape.dbsource import normalize, schema, sites

ROOT = Path(__file__).resolve().parents[2]


def test_example_yaml_is_generated_from_the_table_and_equals_the_built_in_mapping():
    text = (ROOT / "config" / "sites.example.yaml").read_text(encoding="utf-8")
    assert schema.example_columns_yaml() in text, "run: python -m barshape.dbsource.schema --example"
    busan = yaml.safe_load(text)["sites"]["busan"]
    assert sites._columns(busan["columns"]) == sites.DEFAULT_COLUMNS
    assert busan["fp"] == schema.FP_PATTERN and "philippines" in yaml.safe_load(text)["sites"]


def test_measured_types_and_meaning():
    t = {c.name: c.type for c in schema.TABLE}
    for n in ("FP1_DX", "FP6_DY", "AB_STACK_X", "AB_STACK_Y", "MARGIN", "W_MARGIN", "L_MARGIN", "GRADE", "EquipmentId"):
        assert t[n] == "int", n
    assert t["L_Margin1"] == t["W_Margin6"] == "decimal(7,3)" and t["SAME_LAYER"] == t["FIRST_LAYER"] == "bit"
    assert t["Time"] == t["OccurredAtUtc"] == "datetime2(3)" and t["BarsDataIndex"] == "bigint"
    assert t["Roll"] == t["LAYER_NAME"] == t["EquipmentName"] == t["Model"] == "nvarchar(100)"
    keys = {c.key for c in schema.TABLE}
    assert "time_utc" not in keys and "same_layer" not in keys  # OccurredAtUtc (DB write time), SAME_LAYER: not read
    assert {"grade_a", "grade_b", "grade_c", "l_margin1", "w_margin6"} <= keys


def test_seed_ddl_has_the_company_indexes():
    ddl = schema.ddl("log.BarsData")
    assert "PRIMARY KEY CLUSTERED ([BarsDataIndex])" in ddl and "[FP1_DX] int NULL" in ddl
    for name, keys, _ in schema.INDEXES:
        assert f"[{name}] ON [log].[BarsData] ({', '.join(f'[{k}]' for k in keys)})" in ddl
    ix = ddl[ddl.index("CREATE NONCLUSTERED"):]
    for unindexed in ("FIRST_LAYER", "SAME_LAYER", "LAYER_NAME", "FP2_ENABLE", "AB_STACK_Y", "OccurredAtUtc", "EquipmentId"):
        assert f"[{unindexed}]" not in ix, unindexed  # none of these is in any company index


def test_dbcheck_type_judgement():
    assert dbcheck.type_match("int", "int") == "same" and dbcheck.type_match("datetime2(3)", "datetime2") == "same"
    for hint, actual in (("int", "float"), ("float", "int"), ("decimal(7,3)", "int"), ("int", "bigint"), ("bit", "int")):
        assert dbcheck.type_match(hint, actual) == "note", (hint, actual)
    for hint, actual in (("int", "nvarchar"), ("nvarchar(100)", "int"), ("datetime2(3)", "int"), ("int", "datetime2")):
        assert dbcheck.type_match(hint, actual) == "bad", (hint, actual)


def test_empty_layer_name_falls_back_to_layer_no():
    assert normalize.parse_layer_name("") is None and normalize.parse_layer_name("  ") is None
    assert normalize.parse_layer_name("true") is True and normalize.parse_layer_name("false") is False
