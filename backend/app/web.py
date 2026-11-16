"""Single-port deployment: the API under /api and the built frontend (frontend/dist) at /.

Started by `python -m app.serve --mode single [--port N]` (default port: ports.json web). The split mode
(app.proxy, the default) serves the same pages and forwards /api to a separate API process instead.
"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import aggregate, quiet, spa
from .main import app as api
from .store import store


@asynccontextmanager
async def lifespan(_: FastAPI):
    quiet.install()  # RC5 6.6 (single mode: the browser's connections end here) — and the log file
    store.startup()  # mounted apps do not run their own lifespan; datasets are read on their first request
    yield


app = FastAPI(title="R2R Stacking Bar Analysis", lifespan=lifespan)
app.mount("/api", api)
spa.mount(app)
