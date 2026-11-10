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


def _dir(env: str, default: Path) -> Path:
    v = os.environ.get(env)
    p = Path(v) if v else default
    return (p if p.is_absolute() else ROOT / p).resolve()


def raw_dir() -> Path:
    return _dir("R2R_RAW_DIR", ROOT / "data" / "raw")


def meta_dir() -> Path:
    return _dir("R2R_META_DIR", ROOT / "data" / "meta")


def datasets_dir() -> Path:
    return _dir("R2R_DATASETS_DIR", ROOT / "data" / "datasets")


def incoming_dir() -> Path:
    return _dir("R2R_INCOMING_DIR", ROOT / "data" / "incoming")


def logs_dir() -> Path:
    return _dir("R2R_LOG_DIR", ROOT / "data" / "logs")


def config_dir() -> Path:
    """config/: sites.yaml and secrets.yaml (both git-ignored), *.example.yaml templates."""
    return _dir("R2R_CONFIG_DIR", ROOT / "config")


def settings_files() -> list[Path]:
    """Setting files that change results (shown at start-up so two runs can be compared)."""
    return [BACKEND / "barshape" / "loader.json", BACKEND / "barshape" / "thresholds.json",
            BACKEND / "app" / "roll_matrix.json", BACKEND / "app" / "display.json", ROOT / "ports.json"]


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


def info() -> dict[str, str]:
    return {"version": version(), "root": str(ROOT), "datasets_dir": str(datasets_dir()), "meta_dir": str(meta_dir()),
            "logs_dir": str(logs_dir()), "settings_dir": str(BACKEND / "barshape"), "config_dir": str(config_dir())}
