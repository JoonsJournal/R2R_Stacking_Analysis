"""Site settings (barshape.dbsource.sites): config/sites.yaml + password from secrets.yaml or the
environment, typed column mapping, nothing secret in what the screen sees."""

from __future__ import annotations

from pathlib import Path

import pytest

from barshape.dbsource import sites

ROOT = Path(__file__).resolve().parents[2]


def _write(d: Path, body: str, secrets: str | None = None) -> Path:
    (d / "sites.yaml").write_text(body, encoding="utf-8")
    if secrets is not None:
        (d / "secrets.yaml").write_text(secrets, encoding="utf-8")
    return d


def test_example_file_loads_with_the_company_columns(tmp_path, monkeypatch):
    monkeypatch.delenv("R2R_DB_PW_BUSAN", raising=False)
    (tmp_path / "sites.yaml").write_text((ROOT / "config" / "sites.example.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    (tmp_path / "secrets.yaml").write_text((ROOT / "config" / "secrets.example.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    ss, default = sites.load(tmp_path)
    assert default == "busan" and [s.id for s in ss] == ["busan", "philippines"]
    b = ss[0]
    assert b.tz == "Asia/Seoul" and b.col("model") == "Model" and b.col("equip_name") == "EquipmentName"
    assert b.columns["roll"].type == "nvarchar(100)" and b.columns["layer_name"].type == "nvarchar(100)"
    assert b.fp_columns()[0] == (1, "FP1_DX", "FP1_DY", "FP1_ENABLE") and len(b.fp_columns()) == 6
    assert not b.has_password  # the example placeholder is not a password


def test_column_overrides_by_name_or_with_a_type(tmp_path):
    d = _write(tmp_path, "sites:\n  x:\n    host: h\n    columns:\n      model: ProductCode\n"
                         "      roll: {name: RollNo, type: int}\n    fp: {count: 4}\n")
    s = sites.load(d)[0][0]
    assert s.columns["model"] == sites.Column("ProductCode", "nvarchar(100)")
    assert s.columns["roll"] == sites.Column("RollNo", "int")
    assert s.columns["time"].name == "Time" and len(s.fp_columns()) == 4


def test_password_from_environment_or_secrets_and_never_shown(tmp_path, monkeypatch):
    d = _write(tmp_path, "sites:\n  busan:\n    host: db1\n    user: reader\n", secrets="busan: from-file-123\n")
    s = sites.load(d)[0][0]
    assert s.has_password and sites.with_password(s, d).target.password == "from-file-123"
    monkeypatch.setenv("R2R_DB_PW_BUSAN", "from-env-456")
    full = sites.with_password(s, d)
    assert full.target.password == "from-env-456"
    assert "from-env-456" not in repr(full) and "from-env-456" not in str(full.public())
    assert "user" not in full.public() and "password" not in full.public()


def test_password_in_sites_yaml_is_refused_and_a_missing_one_explained(tmp_path, monkeypatch):
    monkeypatch.delenv("R2R_DB_PW_X", raising=False)
    with pytest.raises(sites.SiteError, match="secrets.yaml"):
        sites.load(_write(tmp_path, "sites:\n  x:\n    host: h\n    password: <dummy>\n"))
    s = sites.load(_write(tmp_path, "sites:\n  x:\n    host: h\n"))[0][0]
    with pytest.raises(sites.SiteError, match="R2R_DB_PW_X"):
        sites.with_password(s, tmp_path)


def test_no_sites_file_means_no_sites(tmp_path):
    assert sites.load(tmp_path) == ([], None)
