"""inspect --header / --rows: raw-format diagnosis on the company-format fixture (screen only)."""

import importlib.util
from pathlib import Path

import pytest

from barshape import inspect

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="module")
def zips(tmp_path_factory):
    spec = importlib.util.spec_from_file_location("gen_company_like", ROOT / "scripts" / "gen_company_like.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    out = tmp_path_factory.mktemp("company_diag")
    m = mod.generate(out)
    return out, m


def _zip_with(out, equip):
    return next(p for p in sorted(out.glob("*.zip")) if f"_{equip}_" in p.name)


def test_header_shows_bytes_boms_hidden_chars_and_mapping(zips, capsys):
    out, m = zips
    assert inspect.main(["--header", str(_zip_with(out, "3E18"))]) == 0
    txt = capsys.readouterr().out
    assert "첫 16바이트: ef bb bf ef bb bf 4c 61 79 65 72 4e 75 6d 62 65" in txt
    assert "BOM 2개" in txt and "BOM 1개" in txt and "구분자 ','" in txt
    assert "'\\ufeff\\ufeffLayerNumber'" in txt and "U+FEFF,U+FEFF" in txt
    assert "필수 컬럼: 모두 있음" in txt and "다름" not in txt
    assert "(읽기 전용" in txt


def test_rows_show_counts_trailing_comma_numbers_and_time_format(zips, capsys):
    out, m = zips
    inspect.main(["--rows", str(_zip_with(out, "3E19"))])
    txt = capsys.readouterr().out
    assert "데이터 행 400개 (빈 행 1개) · 헤더 필드 15개 · 행 필드 수 15개×400" in txt
    assert "행 필드 수 16개×400" in txt and "행 끝 쉼표 400개" in txt  # the trailing-comma bar
    assert "LayerNumber  숫자 변환 400/400" in txt
    assert "형식 YYYY-MM-DD HH:mm:ss(.fff)" in txt
    assert "csv/zip 아님" in txt or "csv 아님" in txt  # export_log.txt


def test_diagnosis_writes_nothing(zips, tmp_path, monkeypatch):
    out, _ = zips
    before = sorted(p.name for p in out.iterdir())
    monkeypatch.chdir(tmp_path)
    inspect.main(["--header", "--rows", str(out)])
    assert sorted(p.name for p in out.iterdir()) == before and list(tmp_path.iterdir()) == []


def _legacy_console_env():
    import os
    env = {k: v for k, v in os.environ.items() if k not in ("PYTHONUTF8", "PYTHONWARNDEFAULTENCODING")}
    return {**env, "PYTHONIOENCODING": "cp1252", "PYTHONUTF8": "0"}  # a Windows runner's console


def test_clis_do_not_crash_on_a_non_utf8_console(zips, tmp_path):
    import subprocess
    import sys
    import zipfile
    out, _ = zips
    env = _legacy_console_env()
    r = subprocess.run([sys.executable, "-m", "barshape.inspect", "--header", "--rows", str(_zip_with(out, "3E18"))],
                       capture_output=True, env=env, cwd=ROOT / "backend")
    assert r.returncode == 0, r.stderr.decode("cp1252", "replace")
    assert b"\\uc" in r.stdout or b"\\ud" in r.stdout  # Korean escaped, not a UnicodeEncodeError
    empty = tmp_path / "empty.zip"
    zipfile.ZipFile(empty, "w").close()
    r = subprocess.run([sys.executable, str(ROOT / "scripts" / "make_bundle.py"), "--check", str(empty)],
                       capture_output=True, env=env)
    assert r.returncode == 1 and b"Traceback" not in r.stderr, r.stderr.decode("cp1252", "replace")
