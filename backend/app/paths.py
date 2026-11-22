"""Every location the server reads or writes, as absolute paths from the project root (never the cwd).

The same folder gives the same data whichever way the server is started (run.bat, a VS Code task,
make serve, uvicorn by hand). Environment variables may move a folder; relative values are taken
from the project root, not from the current directory. Light module: no pandas / app.store import.
"""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"


HOME_FILE = "r2r_home.txt"


def home() -> Path | None:
    """PLAN O1: the shared data · settings folder kept across versions — R2R_HOME, else the first line of
    r2r_home.txt next to the program (a new version is unpacked and run, nothing copied). None = the program
    folder itself (the way before)."""
    v = os.environ.get("R2R_HOME")
    if not v:
        f = ROOT / HOME_FILE
        if f.exists():
            v = next((ln.strip() for ln in f.read_text(encoding="utf-8-sig").splitlines() if ln.strip() and not ln.strip().startswith("#")), "")
    if not v:
        return None
    p = Path(v).expanduser()
    return (p if p.is_absolute() else ROOT / p).resolve()


def base() -> Path:
    """Where data/ and config/ are: the shared folder, else the program folder."""
    return home() or ROOT


def _dir(env: str, default: Path) -> Path:
    v = os.environ.get(env)  # a folder's own variable still wins over the shared folder
    p = Path(v) if v else default
    return (p if p.is_absolute() else ROOT / p).resolve()


def raw_dir() -> Path:
    return _dir("R2R_RAW_DIR", base() / "data" / "raw")


def meta_dir() -> Path:
    """data/meta ships with the program (pattern nominal, roll map): the shared folder's own copy when it has one."""
    h = home()
    own = h / "data" / "meta" if h else None
    return _dir("R2R_META_DIR", own if own is not None and own.is_dir() else ROOT / "data" / "meta")


def datasets_dir() -> Path:
    return _dir("R2R_DATASETS_DIR", base() / "data" / "datasets")


def incoming_dir() -> Path:
    return _dir("R2R_INCOMING_DIR", base() / "data" / "incoming")


def logs_dir() -> Path:
    return _dir("R2R_LOG_DIR", base() / "data" / "logs")


def config_dir() -> Path:
    """config/: sites.yaml and secrets.yaml (both git-ignored), *.example.yaml templates."""
    return _dir("R2R_CONFIG_DIR", base() / "config")


def settings_files() -> list[Path]:
    """Setting files that change results (shown at start-up so two runs can be compared)."""
    return [BACKEND / "barshape" / "loader.json", BACKEND / "barshape" / "thresholds.json",
            BACKEND / "app" / "roll_matrix.json", BACKEND / "app" / "display.json", BACKEND / "app" / "jobs.json", ROOT / "ports.json"]


def version() -> str:
    """VERSION file of a release bundle, else `git describe` of a checkout, else 'dev'."""
    f = ROOT / "VERSION"
    if f.exists():
        return f.read_text(encoding="utf-8").strip() or "dev"
    try:
        out = subprocess.run(["git", "describe", "--tags", "--always", "--dirty"], cwd=ROOT, capture_output=True,
                             text=True, encoding="utf-8", timeout=5, check=False)
        return out.stdout.strip() or "dev"
    except (OSError, subprocess.SubprocessError):
        return "dev"


def info() -> dict[str, str | None]:
    return {"version": version(), "root": str(ROOT), "datasets_dir": str(datasets_dir()), "meta_dir": str(meta_dir()),
            "logs_dir": str(logs_dir()), "settings_dir": str(BACKEND / "barshape"), "config_dir": str(config_dir()),
            "home": str(home()) if home() else None}
