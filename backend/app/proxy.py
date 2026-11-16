"""Split mode, web side: frontend/dist at / and every /api/* request forwarded to the API process.

    python -m app.serve --mode split   (starts this app on the web port, the API on the api port)

Bodies are streamed both ways — a large multipart upload is not held in memory, and the load progress
stream (text/event-stream, /api/load/{job}/events) reaches the browser event by event. The frontend
keeps calling the relative /api, so the browser only ever talks to the web port (no CORS).
"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import PlainTextResponse, StreamingResponse
from starlette.background import BackgroundTask

from . import ports, spa

API_URL = os.environ.get("R2R_API_URL", f"http://127.0.0.1:{ports.api_port()}")
# hop-by-hop headers (RFC 9110 7.6.1) and the ones the forwarding client sets itself
HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer",
       "transfer-encoding", "upgrade", "host"}
METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]


@asynccontextmanager
async def lifespan(app: FastAPI):
    from . import quiet
    quiet.install()  # RC5 6.6: the browser's cancelled requests end here (split mode) — no terminal noise
    # read=None: the progress stream and a long upload have no fixed duration
    # loopback to our own API: never through HTTP(S)_PROXY of the PC (a company proxy without NO_PROXY
    # would otherwise receive every screen request)
    app.state.client = httpx.AsyncClient(base_url=API_URL, timeout=httpx.Timeout(5.0, read=None, write=None),
                                         trust_env=False)
    yield
    await app.state.client.aclose()


app = FastAPI(title="R2R Stacking Bar Analysis (web)", lifespan=lifespan, docs_url=None, redoc_url=None)


@app.api_route("/api/{path:path}", methods=METHODS, include_in_schema=False)
async def forward(path: str, request: Request):
    client: httpx.AsyncClient = request.app.state.client
    headers = [(k, v) for k, v in request.headers.raw if k.decode("latin-1").lower() not in HOP]
    has_body = "content-length" in request.headers or "transfer-encoding" in request.headers
    url = httpx.URL("/" + path, query=request.url.query.encode("latin-1"))
    req = client.build_request(request.method, url, headers=headers,
                               content=request.stream() if has_body else None)
    try:
        r = await client.send(req, stream=True)
    except httpx.TransportError as e:
        return PlainTextResponse(f"API({API_URL})에 연결할 수 없습니다 — API 서버가 실행 중인지 확인하세요 ({type(e).__name__})",
                                 status_code=502)
    out = {k: v for k, v in r.headers.items() if k.lower() not in HOP and k.lower() != "content-length"}
    return StreamingResponse(r.aiter_raw(), status_code=r.status_code, headers=out, background=BackgroundTask(r.aclose))


spa.mount(app)
