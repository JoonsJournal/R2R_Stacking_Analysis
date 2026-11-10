"""Single-port deployment: the API under /api and the built frontend (frontend/dist) at /.

Started by `python -m app.serve --mode single [--port N]` (default port: ports.json web). The split mode
(app.proxy, the default) serves the same pages and forwards /api to a separate API process instead.
"""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI

from . import aggregate, spa
from .main import app as api
from .store import store


@asynccontextmanager
async def lifespan(_: FastAPI):
    store.startup()  # mounted apps do not run their own lifespan
    if store.data is not None:
        aggregate.precompute()
    yield


app = FastAPI(title="R2R Stacking Bar Analysis", lifespan=lifespan)
app.mount("/api", api)
spa.mount(app)
