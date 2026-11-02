"""Single-port deployment: the API under /api and the built frontend (frontend/dist) at /.

Started by `python -m app.serve --mode single [--port N]` (default port: ports.json web). The split mode
(app.proxy, the default) serves the same pages and forwards /api to a separate API process instead.
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

from . import aggregate
from .main import app as api
from .store import ROOT, store

DIST = Path(os.environ.get("R2R_WEB_DIST", ROOT / "frontend" / "dist"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    store.startup()  # mounted apps do not run their own lifespan
    if store.data is not None:
        aggregate.precompute()
    yield


app = FastAPI(title="R2R Stacking Bar Analysis", lifespan=lifespan)
app.mount("/api", api)
if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str):
    """Static files of the build, otherwise index.html (client-side routes such as /roll/EQ01)."""
    index = DIST / "index.html"
    if not index.exists():
        return PlainTextResponse(f"frontend build not found: {DIST} (run npm run build)", status_code=404)
    f = (DIST / path).resolve()
    if path and f.is_file() and DIST.resolve() in f.parents:
        return FileResponse(f)
    return FileResponse(index)
