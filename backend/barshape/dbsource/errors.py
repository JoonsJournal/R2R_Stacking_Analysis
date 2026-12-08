"""DB errors sorted into what a person can act on — never an unexplained 500.

  timeout     조회 시간 초과   504   the query ran longer than the site's query_timeout (default 120 s)
  permission  권한            403   login failed (18456) or no right on an object (229, 262, 297, 300 …)
  input       입력            422   the request itself is wrong (period end before its start, …)
  connection  연결 끊김        503   the server cannot be reached or the session dropped
  memory      메모리 부족      507   MemoryError (numpy's _ArrayMemoryError too) — this PC ran out (FEEDBACK_1127 F9 (나))
  internal    내부 오류        500   anything else (a bug): the body says class · stage · time · ID and the exception's
                                     type · its code location (file:line) — what the field sends without diag (F9 ②)

The body: {detail (Korean, what to do), category, kind, stage, elapsed_s, request_id}. It never holds
measured values, SQL parameters, the host or the user: driver messages are reduced to an error number.
Every classified error is also appended (masked) to data/logs/errors.jsonl for `python -m barshape.diag`.
"""

from __future__ import annotations

import json
import re
import socket
import time
import traceback
from dataclasses import dataclass
from pathlib import Path

KINDS = {
    "timeout": (504, "조회 시간 초과", "기간·설비를 줄이거나 sites.yaml 의 query_timeout 을 늘린 뒤 다시 시도하세요"),
    "permission": (403, "권한", "계정·비밀번호(secrets.yaml)와 log.BarsData SELECT 권한을 DBA 에게 확인하세요"),
    "input": (422, "입력", "입력값을 고친 뒤 다시 시도하세요"),
    "connection": (503, "연결 끊김", "DB 서버 연결을 확인하세요 (dbcheck 1~2단계, 방화벽·VPN)"),
    "memory": (507, "메모리 부족", "이 PC 의 메모리가 모자람 — 새 데이터 세트로 받거나 기간·설비를 나누어 받으세요"),
    "internal": (500, "내부 오류", "이 글 그대로와 backend 폴더에서 `.venv\\Scripts\\python -m app.diag -n 5` 의 출력을 개발자에게 전달하세요"),  # (S5-24 §2: the guide's command)
}
DRIVER_MODULES = ("pymssql", "_mssql", "pytds")  # (F9 ②: only their exceptions carry a DB error number)
FRAMES_MAX = 12
PERMISSION_CODES = {18456, 229, 230, 262, 297, 300, 916, 4060}
TIMEOUT_CODES = {20003}  # FreeTDS: Adaptive Server connection timed out (query timeout)
CONNECTION_CODES = {20002, 20004, 20006, 20009, 20017, 20047, 10054, 10060, 10061, 233, 64, 596}  # (596: the server killed the session — 검토 S7-143a)
KILLED_TODO = "다시 시도하세요. 되풀이되면 기간 · 설비를 나눠 받고, 긴 조회를 끊는 규칙이나 서버 점검이 있는지 DBA 에게 확인하세요."


@dataclass
class DbError(Exception):
    kind: str
    stage: str
    elapsed_s: float
    message: str  # safe text (no values, host, user, SQL)
    code: int | None = None
    exc_type: str = ""
    where: str = ""
    field: str | None = None  # input errors: the form field it is about ("from" / "to" …)
    frames: tuple[str, ...] = ()  # internal: this project's frames, innermost last ("dir/file.py:line func") — errors.jsonl only

    def __str__(self) -> str:
        return f"{KINDS[self.kind][1]} · {self.stage} · {self.elapsed_s:.1f}s — {self.message}"

    @property
    def status(self) -> int:
        return KINDS[self.kind][0]

    def body(self, request_id: str | None) -> dict:
        label, todo = KINDS[self.kind][1], (KILLED_TODO if self.code == 596 else KINDS[self.kind][2])
        return {"detail": f"{label} · {self.stage} · 경과 {self.elapsed_s:.1f} s — {self.message}. {todo}",
                "category": label, "kind": self.kind, "stage": self.stage, "elapsed_s": round(self.elapsed_s, 2),
                "code": self.code, "field": self.field, "request_id": request_id}


def _driver(e: BaseException) -> bool:
    from .conn import ConnectError
    return isinstance(e, ConnectError) or (type(e).__module__ or "").split(".")[0] in DRIVER_MODULES


def error_code(e: BaseException) -> int | None:
    """The SQL Server / FreeTDS error number in a driver exception, if any — none for any other exception (F9 ②:
    numpy's MemoryError has args (shape, dtype) and was said "오류 번호 1"; KeyError(1) · OSError(1, …) the same)."""
    if not _driver(e):
        return None
    for a in getattr(e, "args", ()):
        if isinstance(a, int):
            return a
        if isinstance(a, (tuple, list)) and a and isinstance(a[0], int):
            return a[0]
    for attr in ("number", "msg_no"):
        v = getattr(e, attr, None)
        if isinstance(v, int):
            return v
    m = re.search(r"\((\d{2,6}),", str(e)) or re.search(r"\b(?:error|Msg)\s+(\d{2,6})\b", str(e))
    return int(m.group(1)) if m else None


def kind_of(e: BaseException) -> str:
    from .conn import ConnectError
    if isinstance(e, DbError):
        return e.kind
    if isinstance(e, MemoryError):  # (numpy's _ArrayMemoryError is one)
        return "memory"
    if type(e) is ValueError:  # our own checks (Filter …); driver errors are other types
        return "input"
    text = str(e).lower()
    code = error_code(e)
    if isinstance(e, ConnectError):
        # failing to connect: a refused login is 권한, everything else 연결 끊김. Judged by the first driver's own
        # error number — FreeTDS appends older server messages (an earlier "Login failed") to later errors
        if code is not None:
            return "permission" if code == 18456 else "connection"
        return "permission" if "login failed" in text else "connection"
    if isinstance(e, (TimeoutError, socket.timeout)) or code in TIMEOUT_CODES or "timed out" in text or "timeout" in text:
        return "timeout"
    if code in PERMISSION_CODES or "permission" in text or "login failed" in text or "denied" in text:
        return "permission"
    if isinstance(e, (ConnectError, ConnectionError, OSError, BrokenPipeError)) or code in CONNECTION_CODES or \
            any(k in text for k in ("unable to connect", "connection reset", "connection refused", "write to the server failed",
                                    "read from the server failed", "server closed", "not connected", "dbprocess is dead")):
        return "connection"
    return "internal"


_SAFE = {"timeout": "질의가 제한 시간 안에 끝나지 않음", "permission": "DB 가 거부함", "input": "",
         "connection": "DB 서버에 닿지 않거나 세션이 끊김", "internal": "예상하지 못한 오류", "memory": "메모리가 모자람"}


def _mine(e: BaseException) -> list:
    tb = traceback.extract_tb(e.__traceback__) if e.__traceback__ else []
    return [f for f in tb if "barshape" in f.filename or "/app/" in f.filename.replace("\\", "/")] or tb


def _where(e: BaseException) -> str:
    """file:line of the innermost frame inside this project (no paths outside it, no values)."""
    mine = _mine(e)
    if not mine:
        return ""
    f = mine[-1]
    return f"{'/'.join(Path(f.filename).parts[-2:])}:{f.lineno}"


def _frames(e: BaseException) -> tuple[str, ...]:
    """F9 ②: the project's frame chain — dir/file:line and the function's name only (no values · paths · names)."""
    return tuple(f"{'/'.join(Path(f.filename).parts[-2:])}:{f.lineno} {f.name}" for f in _mine(e)[-FRAMES_MAX:])


def classify(e: BaseException, stage: str, t0: float, reachable: bool | None = None) -> DbError:
    """reachable=False (the port does not answer) makes any connect failure 연결 끊김."""
    if isinstance(e, DbError):
        return e
    kind = "connection" if reachable is False else kind_of(e)
    code = error_code(e)
    where = _where(e)
    if kind == "input":
        msg = str(e)
    elif kind == "internal":  # F9 ②: the type and the place on the screen — the field can send it as it is
        msg = _SAFE[kind] + f" — {type(e).__name__}" + (f" · {where}" if where else "")
    else:
        msg = "DB 서버가 이 조회를 끊었음(596)" if code == 596 else _SAFE[kind] + (f" (오류 번호 {code})" if code else "")
    return DbError(kind, stage, time.perf_counter() - t0, msg, code, type(e).__name__, where,
                   frames=_frames(e) if kind in ("internal", "memory") else ())


def record(err: DbError, request_id: str | None = None, log_dir: Path | None = None) -> None:
    """Append one masked line to errors.jsonl (read by barshape.diag)."""
    if log_dir is None:
        try:
            from app import paths  # the API's log folder when running inside it
            log_dir = paths.logs_dir()
        except Exception:  # noqa: BLE001
            return
    log_dir.mkdir(parents=True, exist_ok=True)
    line = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "kind": err.kind, "category": KINDS[err.kind][1], "stage": err.stage,
            "elapsed_s": round(err.elapsed_s, 2), "code": err.code, "exc": err.exc_type, "where": err.where,
            "request_id": request_id, **({"frames": list(err.frames)} if err.frames else {})}
    with (log_dir / "errors.jsonl").open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(line, ensure_ascii=False) + "\n")
