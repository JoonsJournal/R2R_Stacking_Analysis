"""PLAN O4: the diagnostic bundle — version, settings, masked logs, recent jobs, datasets' shape in one zip; no
equipment / model / roll name, no host, user or password (a site with all of them set), no secrets.yaml."""

from __future__ import annotations

import io
import json
import zipfile

import pytest

from app import logs as applogs
from app import paths


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    from test_decisive import client as fx  # the small file dataset (bars of EQA, model P1)
    yield from fx.__wrapped__(tmp_path_factory)


def test_the_bundle_has_its_parts_and_no_names_or_secrets(client, tmp_path, monkeypatch):
    c, ds = client
    cfg = tmp_path / "cfg"
    cfg.mkdir()
    (cfg / "sites.yaml").write_text(json.dumps({"sites": {"plant": {"name": "공장", "host": "db.secret-host.example", "user": "reader_x",
                                                                       "database": "PRODDB", "table": "log.Secret", "port": 1433,
                                                                       "password_env": "R2R_DB_PW_PLANT"}}}), encoding="utf-8")
    (cfg / "secrets.yaml").write_text("plant: hunter2-password\n", encoding="utf-8")
    monkeypatch.setenv("R2R_CONFIG_DIR", str(cfg))
    monkeypatch.setenv("R2R_DB_PW_PLANT", "hunter2-password")
    c.get(f"/equipments/EQA/bars?dataset={ds}")  # the dataset in memory (its names known to the masking)
    applogs.LOG.info("opened /equipments/EQA/bars product P1 at db.secret-host.example as 'reader_x'")
    for h in applogs.LOG.handlers:
        h.flush()
    r = c.get("/ops/diagnostic.zip")
    assert r.status_code == 200 and r.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(r.content)) as z:
        names = set(z.namelist())
        assert {"README.txt", "version.json", "settings/loader.json", "settings/thresholds.json", "settings/display.json",
                "settings/sites.json", "logs/api.log", "logs/errors.jsonl", "jobs.json", "datasets.json"} <= names
        allt = "\n".join(z.read(n).decode("utf-8", errors="replace") for n in names)
        sites = json.loads(z.read("settings/sites.json"))
        ver = json.loads(z.read("version.json"))
    assert sites["sites"]["plant"]["host"] == "***" and sites["sites"]["plant"]["user"] == "***" and sites["sites"]["plant"]["port"] == 1433
    for bad in ("secret-host", "reader_x", "PRODDB", "log.Secret", "hunter2", "EQA|", "/EQA/", " P1 "):
        assert bad not in allt, bad
    assert "R2R_DB_PW_PLANT" in ver["env_set"] and ver["version"] and ver["packages"]["numpy"]
    assert paths.logs_dir().exists()
