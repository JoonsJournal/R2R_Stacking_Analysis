"""PLAN O4 진단 묶음 (rc4 D-3): one zip to send when something goes wrong — what the program is, how it is set, what
it logged and what it did lately — without measured data, equipment or model names, hosts, users or passwords.

  README.txt        what is in it and what is not
  version.json      version, Python, platform, package versions, the R2R_* variables set (names only)
  settings/         barshape loader.json · thresholds.json, app display.json, sites.yaml with host · user · database ·
                    table and every value under a secret-looking key masked, accumulate.json without its dataset and
                    equipments (secrets.yaml is never read)
  logs/api.log      the last LOG_LINES lines, masked (barshape.diag.mask: quoted values, times, hosts, codes)
  logs/errors.jsonl the last ERR_LINES classified errors (already masked when written)
  jobs.json         the recent loads: source, status, stage times, the error's category and stage
  datasets.json     per dataset: format, source, storage, bars, size, engine current — no names, the id hashed
  analysis_stats.xlsx  분석 통계: the real data's shape in aggregates only (app/analysis_stats.py) — counts, shares,
                    quantiles; response times per screen, the loads' time and peak memory
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import platform
import sys
import zipfile
from datetime import datetime
from importlib import metadata
from pathlib import Path

from barshape.diag import mask

from . import paths

LOG_LINES, ERR_LINES = 3000, 500
PACKAGES = ("numpy", "pandas", "scipy", "pyarrow", "fastapi", "uvicorn", "pymssql", "python-tds", "shapely", "polars")
MASK_KEYS = ("host", "server", "user", "username", "uid", "database", "db", "table", "password", "pwd", "secret", "token", "key")


def _redact(v, key: str = ""):
    if isinstance(v, dict):
        return {k: _redact(x, k) for k, x in v.items()}
    if isinstance(v, list):
        return [_redact(x, key) for x in v]
    if any(m == key.lower() or key.lower().endswith("_" + m) for m in MASK_KEYS):
        return "***" if v not in (None, "") else v
    return v


def _read_json(p: Path):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _tail(p: Path, n: int) -> list[str]:
    try:
        return p.read_text(encoding="utf-8", errors="replace").splitlines()[-n:]
    except OSError:
        return []


def _version() -> dict:
    pk = {}
    for name in PACKAGES:
        try:
            pk[name] = metadata.version(name)
        except metadata.PackageNotFoundError:
            pk[name] = None
    return {"version": paths.version(), "python": sys.version.split()[0], "platform": platform.platform(), "machine": platform.machine(),
            "packages": pk, "env_set": sorted(k for k in os.environ if k.startswith("R2R_")), "made": datetime.now().isoformat(timespec="seconds")}


def _sites() -> dict | None:
    p = paths.config_dir() / "sites.yaml"
    if not p.exists():
        return None
    try:
        import yaml  # noqa: PLC0415 — sites.yaml may be YAML or JSON
        d = yaml.safe_load(p.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        d = _read_json(p)
    return _redact(d) if isinstance(d, dict) else {"unreadable": True}


def _jobs() -> list[dict]:
    from .jobs import jobs
    out = []
    for j in list(jobs.jobs.values())[-30:]:
        info = j.error_info or {}
        out.append({"id": hashlib.sha1(j.id.encode()).hexdigest()[:8], "source": j.source, "status": j.status,
                    "started": datetime.fromtimestamp(j.started).isoformat(timespec="seconds"),
                    "stage_s": dict(j.stage_s), "error": {"category": info.get("category"), "stage": info.get("stage"),
                                                          "elapsed_s": info.get("elapsed_s")} if info else None,
                    "auto": (j.db or {}).get("auto")})
    return out


def _datasets() -> list[dict]:
    from .main import _dataset_files  # noqa: PLC0415 — the same listing as ① (cached)
    out = []
    for d, size in _dataset_files():
        out.append({"id": hashlib.sha1(str(d.get("id")).encode()).hexdigest()[:8], "format": d.get("format"), "source": d.get("source", "file"),
                    "storage": d.get("storage"), "n_bars": d.get("n_bars"), "size_mb": round((size or 0) / 2**20, 1),
                    "schema_version": d.get("schema_version"), "files": len(d.get("files", [])), "hand_tables": _hand_counts(d.get("id"))})
    return out


def _hand_counts(ds_id) -> dict:
    """RC6 검토 R6-2: the tables written by hand in ⑤ [자료] — how many lines only, never what they say."""
    from .store import store  # noqa: PLC0415
    try:
        p = store.registry.path(ds_id)
    except Exception:  # noqa: BLE001
        return {}
    def n(name: str) -> int:
        try:
            v = json.loads((p / name).read_text(encoding="utf-8"))
            return len(v)
        except (OSError, ValueError):
            return 0
    return {"roll_history": n("roll_history.json"), "equip_records": n("equip_records.json"), "cause_cases": n("cause_cases.json")}


def _names() -> list[str]:
    """The equipment, model and roll names of the datasets in memory — masked in the log as well (a name made of
    letters only would pass barshape.diag.mask)."""
    from .store import store  # noqa: PLC0415
    out: set[str] = set()
    for v in list(store.views.values()):
        bf = getattr(getattr(v, "data", None), "bar_features", None)
        if bf is None:
            continue
        for col in ("equip_id", "product", "roll_id"):
            if col in bf:
                out.update(str(x) for x in bf[col].dropna().unique())
    return sorted((x for x in out if len(x) >= 2), key=len, reverse=True)


def build() -> bytes:
    names = _names()

    def clean(line: str) -> str:
        for nm in names:
            line = line.replace(nm, "<이름>")
        return mask(line)
    buf = io.BytesIO()
    be = paths.BACKEND
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("README.txt", __doc__.split("\n", 1)[1].strip() + "\n\n측정값·설비/제품 모델 이름·호스트·계정·비밀번호는 넣지 않습니다. 로그는 가린 뒤 넣습니다.\n")
        z.writestr("version.json", json.dumps(_version(), ensure_ascii=False, indent=1))
        for name, p in (("loader.json", be / "barshape" / "loader.json"), ("thresholds.json", be / "barshape" / "thresholds.json"),
                        ("display.json", be / "app" / "display.json")):
            d = _read_json(p)
            if d is not None:
                z.writestr(f"settings/{name}", json.dumps(d, ensure_ascii=False, indent=1))
        s = _sites()
        if s is not None:
            z.writestr("settings/sites.json", json.dumps(s, ensure_ascii=False, indent=1, default=str))
        acc = _read_json(paths.config_dir() / "accumulate.json")
        if acc is not None:
            acc = {**acc, "dataset": "***" if acc.get("dataset") else None, "equips": f"{len(acc.get('equips') or [])}개"}
            z.writestr("settings/accumulate.json", json.dumps(_redact(acc), ensure_ascii=False, indent=1))
        logs = paths.logs_dir()
        z.writestr("logs/api.log", "\n".join(clean(x) for x in _tail(logs / "api.log", LOG_LINES)) + "\n")
        z.writestr("logs/errors.jsonl", "\n".join(_tail(logs / "errors.jsonl", ERR_LINES)) + "\n")
        z.writestr("jobs.json", json.dumps(_jobs(), ensure_ascii=False, indent=1))
        z.writestr("datasets.json", json.dumps(_datasets(), ensure_ascii=False, indent=1))
        try:
            from . import analysis_stats  # noqa: PLC0415
            z.writestr("analysis_stats.xlsx", analysis_stats.workbook())
        except Exception as e:  # noqa: BLE001 — the bundle is still made
            z.writestr("analysis_stats_error.txt", f"{type(e).__name__}\n")
    return buf.getvalue()
