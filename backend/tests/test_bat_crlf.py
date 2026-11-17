"""RC6 1-9: every Windows batch file is CRLF in the repo (cmd misreads labels and goto in an LF file — rc5's run.bat),
and the bundle check refuses a zip with an LF batch file."""

import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import make_bundle  # noqa: E402


def test_every_bat_is_crlf():
    bats = subprocess.run(["git", "ls-files", "*.bat"], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", check=True).stdout.split()
    assert "run.bat" in bats
    for b in bats:
        raw = (ROOT / b).read_bytes()
        assert b"\n" not in raw.replace(b"\r\n", b""), f"{b}: LF line ends"


def test_bundle_check_refuses_lf_bat(tmp_path):
    z = tmp_path / "b.zip"
    with zipfile.ZipFile(z, "w") as f:
        f.writestr(f"{make_bundle.TOP}/run.bat", "@echo off\nrem x\n")
        f.writestr(f"{make_bundle.TOP}/ok.bat", "@echo off\r\n")
    probs = make_bundle.check_bundle(z, offline=False)
    assert any("CRLF" in p and "run.bat" in p and "ok.bat" not in p for p in probs)
