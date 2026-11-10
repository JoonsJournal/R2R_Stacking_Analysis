"""The built frontend (frontend/dist): /assets and a client-side-route fallback to index.html.

Shared by app.web (single mode: API mounted under /api) and app.proxy (split mode: /api forwarded).
"""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parents[2]
DIST = Path(os.environ.get("R2R_WEB_DIST", ROOT / "frontend" / "dist"))


def mount(app: FastAPI) -> None:
    """/assets as static files, every other GET path → a dist file or index.html (e.g. /roll/EQ01)."""
    if (DIST / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        index = DIST / "index.html"
        if not index.exists():
            return PlainTextResponse(f"frontend build not found: {DIST} (run npm run build)", status_code=404)
        f = (DIST / path).resolve()
        if path and f.is_file() and DIST.resolve() in f.parents:
            return FileResponse(f)
        return FileResponse(index)
