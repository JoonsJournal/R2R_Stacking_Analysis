"""Default ports from ports.json at the repo root (web 8010 / api 8011 = ports assigned on the production PC).

Environment variables R2R_WEB_PORT / R2R_API_PORT override them. The same file is read by
frontend/vite.config.ts, frontend/playwright.config.ts and the Makefile, and is part of every bundle.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

PORTS_FILE = Path(__file__).resolve().parents[2] / "ports.json"  # light import: no app.store
FALLBACK = {"web": 8010, "api": 8011, "e2e_web": 18010, "e2e_api": 18011}


def load() -> dict[str, int]:
    try:
        data = json.loads(PORTS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        data = {}
    return {k: int(data.get(k, v)) for k, v in FALLBACK.items()}


def web_port() -> int:
    return int(os.environ.get("R2R_WEB_PORT") or load()["web"])


def api_port() -> int:
    return int(os.environ.get("R2R_API_PORT") or load()["api"])
