"""API log file (data/logs/api.log, rotated) and a request ID on every response.

Every request gets an ID (X-Request-ID; an incoming one is kept). An unhandled exception is written
to the log with its traceback, method, path and ID, and the client gets 500 {detail, request_id} —
the ID shown on screen finds the matching log lines.
"""

from __future__ import annotations

import logging
import uuid
from logging.handlers import RotatingFileHandler

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import paths

LOG = logging.getLogger("r2r.api")
MAX_BYTES = 2 << 20
BACKUPS = 5


def setup() -> None:
    """Attach the rotating file handler once (idempotent)."""
    if any(isinstance(h, RotatingFileHandler) for h in LOG.handlers):
        return
    d = paths.logs_dir()
    d.mkdir(parents=True, exist_ok=True)
    h = RotatingFileHandler(d / "api.log", maxBytes=MAX_BYTES, backupCount=BACKUPS, encoding="utf-8")
    h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
    LOG.addHandler(h)
    LOG.setLevel(logging.INFO)
    LOG.propagate = False


def install(app: FastAPI) -> None:
    @app.middleware("http")
    async def request_id(request: Request, call_next):
        rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        request.state.request_id = rid
        try:
            response = await call_next(request)
        except Exception:
            LOG.exception("500 %s %s?%s request_id=%s", request.method, request.url.path, request.url.query, rid)
            return JSONResponse({"detail": "서버 오류 — 관리자에게 요청 ID 와 data/logs/api.log 를 전달하세요",
                                 "request_id": rid, "path": request.url.path}, status_code=500,
                                headers={"X-Request-ID": rid})
        if response.status_code >= 500:
            LOG.warning("%d %s %s request_id=%s", response.status_code, request.method, request.url.path, rid)
        response.headers["X-Request-ID"] = rid
        return response
