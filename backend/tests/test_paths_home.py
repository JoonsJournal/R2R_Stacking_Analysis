"""PLAN O1: one shared data · settings folder across versions — R2R_HOME or r2r_home.txt next to the program; the
folders follow it, a folder's own variable still wins, data/meta falls back to the program's copy, and without a
shared folder nothing changes (the way before)."""

from __future__ import annotations

from app import paths


def _clear(monkeypatch):
    for v in ("R2R_HOME", "R2R_RAW_DIR", "R2R_META_DIR", "R2R_DATASETS_DIR", "R2R_INCOMING_DIR", "R2R_LOG_DIR", "R2R_CONFIG_DIR"):
        monkeypatch.delenv(v, raising=False)


def test_without_a_shared_folder_nothing_changes(monkeypatch, tmp_path):
    _clear(monkeypatch)
    monkeypatch.setattr(paths, "ROOT", tmp_path)
    assert paths.home() is None
    assert paths.datasets_dir() == (tmp_path / "data" / "datasets").resolve()
    assert paths.config_dir() == (tmp_path / "config").resolve()


def test_r2r_home_moves_data_and_config(monkeypatch, tmp_path):
    _clear(monkeypatch)
    prog, home = tmp_path / "prog", tmp_path / "shared"
    prog.mkdir()
    monkeypatch.setattr(paths, "ROOT", prog)
    monkeypatch.setenv("R2R_HOME", str(home))
    assert paths.datasets_dir() == (home / "data" / "datasets").resolve()
    assert paths.logs_dir() == (home / "data" / "logs").resolve()
    assert paths.config_dir() == (home / "config").resolve()
    assert paths.meta_dir() == (prog / "data" / "meta").resolve()  # the shared folder has no meta: the program's
    (home / "data" / "meta").mkdir(parents=True)
    assert paths.meta_dir() == (home / "data" / "meta").resolve()
    monkeypatch.setenv("R2R_DATASETS_DIR", str(tmp_path / "elsewhere"))  # a folder's own variable wins
    assert paths.datasets_dir() == (tmp_path / "elsewhere").resolve()


def test_the_file_next_to_the_program(monkeypatch, tmp_path):
    _clear(monkeypatch)
    prog = tmp_path / "prog"
    prog.mkdir()
    (prog / paths.HOME_FILE).write_text("# shared folder\n\n" + str(tmp_path / "keep") + "\n", encoding="utf-8")
    monkeypatch.setattr(paths, "ROOT", prog)
    assert paths.home() == (tmp_path / "keep").resolve()
    assert paths.raw_dir() == (tmp_path / "keep" / "data" / "raw").resolve()
