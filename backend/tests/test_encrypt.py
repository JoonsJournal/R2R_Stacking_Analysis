"""sites.yaml `encrypt: require | prefer | off` → driver options (no server needed)."""

from __future__ import annotations

import sys
import types

import pytest

from barshape.dbsource import conn, sites


def _yaml(tmp_path, extra: str) -> None:
    (tmp_path / "sites.yaml").write_text(f"sites:\n  a:\n    host: h\n{extra}", encoding="utf-8")


def test_default_prefer_and_bad_values(tmp_path):
    _yaml(tmp_path, "")
    (s,), _ = sites.load(tmp_path)
    assert s.target.encrypt == "prefer" and "encrypt" not in s.public()  # (U-198 ②: the screen does not get it)
    _yaml(tmp_path, "    encrypt: REQUIRE\n")
    assert sites.load(tmp_path)[0][0].target.encrypt == "require"
    _yaml(tmp_path, "    encrypt: yes-please\n")
    with pytest.raises(sites.SiteError, match="require \\| prefer \\| off"):
        sites.load(tmp_path)


@pytest.mark.parametrize("enc, freetds", [("require", "require"), ("prefer", "request"), ("off", "off")])
def test_pymssql_gets_the_freetds_option(monkeypatch, enc, freetds):
    seen = {}
    fake = types.SimpleNamespace(connect=lambda **kw: seen.update(kw) or "c")
    monkeypatch.setitem(sys.modules, "pymssql", fake)
    assert conn._pymssql(conn.Target(host="h", encrypt=enc)) == "c"
    assert seen["encryption"] == freetds


def test_python_tds_require_needs_a_ca_file_and_off_drops_it(monkeypatch):
    seen = {}
    monkeypatch.setitem(sys.modules, "pytds", types.SimpleNamespace(connect=lambda **kw: seen.update(kw) or "c"))
    with pytest.raises(ValueError, match="cafile"):
        conn._pytds(conn.Target(host="h", encrypt="require"))
    conn._pytds(conn.Target(host="h", encrypt="off", cafile="/ca.pem"))
    assert seen["cafile"] is None
    conn._pytds(conn.Target(host="h", encrypt="prefer", cafile="/ca.pem"))
    assert seen["cafile"] == "/ca.pem"


def test_server_names():
    assert conn.server_name("15.0.4430.1 Developer Edition") == "SQL Server 2019"
    assert conn.server_name("16.0.4305.5") == "SQL Server 2022"
    assert conn.server_name("12.0.1") is None and conn.server_name(None) is None
