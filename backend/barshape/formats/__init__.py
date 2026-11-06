"""Schema adapters: raw equipment files → RawFile (D1 §2–3).

Formats are declared in YAML next to this module (one file per format). A file is assigned to a
format when its name matches `file_regex` and its header provides every `required` column (matched
by name after `normalize_header`); anything else is quarantined with a reason instead of guessed.

There is exactly one reading path: bytes → `decode_text` (all leading BOMs removed) → `csv.reader`
on that text → header map by name → values. Header check, value parsing, content hash and inspect
all use it (no second parser re-reading the bytes).
"""

from __future__ import annotations

import csv
import hashlib
import io as _io
import re
import zipfile
from dataclasses import dataclass, field
from datetime import datetime
from functools import lru_cache
from pathlib import Path, PurePosixPath
from typing import Iterator

import numpy as np
import pandas as pd
import yaml

FORMAT_DIR = Path(__file__).parent


class QuarantineError(ValueError):
    """File cannot be used; the message is shown in the load summary."""


@dataclass(frozen=True)
class FormatSpec:
    name: str
    raw: dict

    @property
    def file_re(self) -> re.Pattern:
        return re.compile(self.raw["file_regex"])

    @property
    def container_re(self) -> re.Pattern | None:
        r = self.raw.get("container_regex")
        return re.compile(r) if r else None

    @property
    def channels(self) -> dict[str, list[list[str]]]:
        """FP channel → ([accepted x names], [accepted y names])."""
        return {ch: [_names(xy[0]), _names(xy[1])] for ch, xy in self.raw["columns"]["channels"].items()}

    def column_names(self) -> dict[str, list[str]]:
        """Internal column → accepted header names: layer, grade, time, FP1_x, FP1_y, …"""
        cols = self.raw["columns"]
        out = {k: _names(cols.get(k)) for k in ("layer", "grade", "time") if cols.get(k)}
        for ch, (xs, ys) in self.channels.items():
            out[f"{ch}_x"], out[f"{ch}_y"] = xs, ys
        return out

    @property
    def required(self) -> list[str]:
        """Required internal columns (channels expanded to their x / y columns)."""
        out = []
        for r in self.raw.get("required") or ["layer"]:
            out += [f"{r}_x", f"{r}_y"] if r in self.raw["columns"]["channels"] else [r]
        return out

    @property
    def encodings(self) -> list[str]:
        return list(self.raw.get("encodings") or ["utf-8-sig"])

    def get(self, key, default=None):
        return self.raw.get(key, default)

    def digest(self) -> str:
        return hashlib.sha256(yaml.safe_dump(self.raw, sort_keys=True).encode()).hexdigest()[:12]


def _names(v) -> list[str]:
    return [v] if isinstance(v, str) else list(v or [])


@lru_cache(maxsize=1)
def formats() -> dict[str, FormatSpec]:
    out = {}
    for p in sorted(FORMAT_DIR.glob("*.yaml")):
        raw = yaml.safe_load(p.read_text(encoding="utf-8"))
        out[raw["name"]] = FormatSpec(raw["name"], raw)
    return out


@dataclass
class RawFile:
    name: str  # base file name
    source: str  # where it came from (upload name / zip member path)
    fmt: str
    equip: str
    product: str
    bar_no: int
    file_ts: datetime | None
    encoding: str
    time_format: str | None
    row_order: str  # detected: desc | asc | mixed
    layer: np.ndarray  # (R,) int, file row order
    grade: np.ndarray | None  # (R,) str
    time: np.ndarray | None  # (R,) datetime64[us]
    fp: np.ndarray  # (R, n_ch, 2) float, all declared channels in spec order
    channels: list[str]
    active: list[str]  # channels with any non-zero finite value
    content_hash: str
    warnings: list[str] = field(default_factory=list)
    n_dropped_blank: int = 0
    # DB source (barshape.dbsource.normalize); files leave these empty
    site: str | None = None
    roll: str | None = None  # roll id from the source (Roll@first time); None = estimated later
    src: dict = field(default_factory=dict)  # per-bar source facts: layout, ab_stack, total_layer, cam_off …
    extra: dict = field(default_factory=dict)  # per-row arrays kept with the layers: time_utc, margin …

    @property
    def identity(self) -> tuple:
        ts = self.file_ts.isoformat() if self.file_ts else "-"
        return (self.equip, self.product, ts, self.bar_no)


def _groups(m: re.Match) -> dict:
    return {k: (v.strip() if isinstance(v, str) else v) for k, v in m.groupdict().items()}


def match_name(name: str) -> tuple[FormatSpec, dict] | None:
    """Format and name fields (equip, product, ts, bar) of a csv base name — loader and inspect alike."""
    for spec in formats().values():
        if "file_regex" not in spec.raw:  # not a file format (DB source)
            continue
        m = spec.file_re.match(name)
        if m:
            return spec, _groups(m)
    return None


def match_container(name: str) -> tuple[FormatSpec, dict] | None:
    """Format and fields (equip, product, date_from, date_to) of an archive name, or None."""
    base = PurePosixPath(name.replace("\\", "/")).name
    for spec in formats().values():
        if spec.container_re and (m := spec.container_re.match(base)):
            return spec, _groups(m)
    return None


def parse_file_ts(spec: FormatSpec, ts: str) -> datetime | None:
    """File-name time with the format's candidates (':' / '_' / '-' separators)."""
    cands = spec.get("file_ts_formats") or ([spec.get("file_ts_format")] if spec.get("file_ts_format") else [])
    for f in cands:
        try:
            return datetime.strptime(ts, f)
        except ValueError:
            continue
    if cands:
        raise QuarantineError(f"파일명 시각 형식 판별 실패 ({ts!r})")
    return None


def is_container(name: str) -> bool:
    return name.lower().endswith(".zip")


BOM = "\ufeff"
INVISIBLE = "\ufeff\u200b\u00a0"


def decode_text(data: bytes, encodings: list[str]) -> tuple[str, str, int]:
    """The single decoder for data files: first candidate encoding that decodes, then every leading
    U+FEFF removed (company files start with two UTF-8 BOMs; utf-8-sig removes only one).

    Returns (text, encoding, number of leading BOMs in the bytes)."""
    n_bom = 0
    while data.startswith(b"\xef\xbb\xbf", 3 * n_bom):
        n_bom += 1
    for enc in encodings:
        try:
            text = data.decode(enc)
        except UnicodeDecodeError:
            continue
        return text.lstrip(BOM), enc, n_bom
    raise QuarantineError(f"인코딩 판별 실패 (시도: {', '.join(encodings)})")


def normalize_header(name: str) -> str:
    """Header name for matching: invisible U+FEFF / U+200B / U+00A0 removed, trimmed, case-folded."""
    for ch in INVISIBLE:
        name = name.replace(ch, "")
    return name.strip().casefold()


def show(name: str) -> str:
    """repr-like display that makes invisible / non-printing characters visible (\\ufeff …)."""
    import unicodedata
    out = []
    for ch in name:
        if ch in INVISIBLE or unicodedata.category(ch) in ("Cf", "Cc", "Zs") and ch != " ":
            out.append(f"\\u{ord(ch):04x}")
        else:
            out.append(ch)
    return "'" + "".join(out) + "'"


def map_header(spec: FormatSpec, names: list[str]) -> tuple[dict[str, int], list[str], list[int]]:
    """Header names → (internal column → index, missing required columns, unknown column indices)."""
    norm = [normalize_header(n) for n in names]
    found: dict[str, int] = {}
    for internal, accepted in spec.column_names().items():
        for a in accepted:
            na = normalize_header(a)
            if na in norm:
                found[internal] = norm.index(na)
                break
    missing = [r for r in spec.required if r not in found]
    used = set(found.values())
    unknown = [i for i, n in enumerate(names) if i not in used and normalize_header(n)]
    return found, missing, unknown


def header_mismatch(spec: FormatSpec, names: list[str], missing: list[str]) -> str:
    """User-facing header error: expected vs actual side by side, invisible characters escaped."""
    acc = spec.column_names()
    exp = "; ".join(f"{m} = {'|'.join(acc.get(m, [m]))}" for m in missing)
    act = ", ".join(show(n) for n in names[:20]) + (" …" if len(names) > 20 else "")
    return f"헤더 불일치 ({spec.name}): 필수 컬럼 없음 [{exp}] · 실제 헤더 [{act}]"


def read_rows(text: str) -> list[list[str]]:
    """CSV rows of the decoded text (csv module; any line ending)."""
    return list(csv.reader(_io.StringIO(text, newline="")))


def parse_time(values: pd.Series, candidates: list[dict]) -> tuple[np.ndarray, str]:
    """First candidate group that parses every value. Returns (datetime64 array, group name)."""
    s = values.astype(str).str.strip()
    for cand in candidates:
        v = s
        if cand.get("ampm"):
            v = v.str.replace("오전", "AM", regex=False).str.replace("오후", "PM", regex=False)
        out = pd.Series(pd.NaT, index=v.index, dtype="datetime64[us]")
        for f in cand["formats"]:
            todo = out.isna()
            if not todo.any():
                break
            out[todo] = pd.to_datetime(v[todo], format=f, errors="coerce")
        if out.notna().all():
            return out.to_numpy(dtype="datetime64[us]"), cand["name"]
    sample = s.iloc[0] if len(s) else ""
    raise QuarantineError(f"StackTime 형식 판별 실패 (예: {sample!r})")


def content_hash(layer: np.ndarray, fp: np.ndarray, grade, time) -> str:
    """SHA-256 of the normalised data rows: independent of header, blank rows, line endings, row order.

    Rows "layer,grade,v1,…,vn,time" (values with 6 decimals, missing grade / time as ""), sorted, joined by
    newlines — built with numpy string operations (the same text as the former per-value pandas version)."""
    n = len(layer)
    cols = [np.asarray(layer).astype(str)]
    if grade is not None:
        g = np.asarray(grade, dtype=object)
        cols.append(np.array(["" if x is None or (isinstance(x, float) and np.isnan(x)) else str(x) for x in g], dtype=str)
                    if g.size else np.array([], dtype=str))
    flat = np.round(np.asarray(fp, dtype=float).reshape(n, -1), 6)
    for j in range(flat.shape[1]):
        cols.append(np.char.mod("%.6f", flat[:, j]))
    if time is not None:
        cols.append(pd.Series(time).astype(str).fillna("").to_numpy(dtype=str))
    rows = cols[0]
    for c in cols[1:]:
        rows = np.char.add(np.char.add(rows, ","), c)
    return hashlib.sha256("\n".join(sorted(rows.tolist())).encode()).hexdigest()


def _row_order(layer: np.ndarray) -> str:
    if len(layer) < 2:
        return "asc"
    dif = np.diff(layer)
    dn, up = (dif < 0).sum(), (dif > 0).sum()
    if dn > 0.9 * len(dif):
        return "desc"
    if up > 0.9 * len(dif):
        return "asc"
    return "mixed"


def read_bytes(name: str, data: bytes, source: str | None = None) -> RawFile:
    """Parse one raw csv along the single path decode_text → csv rows → header map → values.

    Raises QuarantineError with a user-facing reason (row failures are counted per reason)."""
    base = PurePosixPath(name).name
    hit = match_name(base)
    if hit is None:
        raise QuarantineError("파일명 규칙 불일치 (등록된 포맷 없음)")
    spec, g = hit
    text, enc, _ = decode_text(data, spec.encodings)
    rows = read_rows(text)
    while rows and not any(c.strip() for c in rows[0]):
        rows.pop(0)
    if not rows:
        raise QuarantineError("빈 파일")
    names = rows[0]
    while names and not names[-1].strip():
        names = names[:-1]
    idx, missing, unknown = map_header(spec, names)
    if missing:
        raise QuarantineError(header_mismatch(spec, names, missing))
    warnings: list[str] = []
    if unknown:
        warnings.append("알 수 없는 컬럼 무시: " + ", ".join(show(names[i]) for i in unknown))

    width = len(names)
    reasons: dict[str, list] = {}  # reason → [count, first example]

    def drop(reason: str, line: int, raw: list[str]) -> None:
        r = reasons.setdefault(reason, [0, None])
        r[0] += 1
        if r[1] is None:
            r[1] = f"{line}행 {','.join(raw)[:60]!r}"

    body: list[list[str]] = []
    n_blank = 0
    for line, raw in enumerate(rows[1:], start=2):
        cells = [c.strip() for c in raw]
        if not any(cells):
            n_blank += 1
            continue
        if len(cells) > width:
            if any(cells[width:]):
                drop("필드 수가 헤더보다 많음", line, raw)
                continue
            cells = cells[:width]  # trailing empty fields (e.g. a comma at the end of the row)
        elif len(cells) < width:
            cells = cells + [""] * (width - len(cells))
        body.append(cells)
        body[-1].append(str(line))  # keep the line number for diagnostics

    def col(internal: str) -> list[str]:
        j = idx.get(internal)
        return [r[j] for r in body] if j is not None else [""] * len(body)

    lines = [int(r[-1]) for r in body]
    layer_txt = col("layer")
    layer = pd.to_numeric(pd.Series(layer_txt, dtype=object), errors="coerce").to_numpy(dtype=float)
    ch_names = list(spec.channels)
    fp = np.stack([np.stack([pd.to_numeric(pd.Series(col(f"{ch}_x"), dtype=object), errors="coerce").to_numpy(dtype=float),
                             pd.to_numeric(pd.Series(col(f"{ch}_y"), dtype=object), errors="coerce").to_numpy(dtype=float)], axis=1)
                   for ch in ch_names], axis=1) if body else np.zeros((0, len(ch_names), 2))
    bad = ~np.isfinite(layer)
    for i in np.nonzero(bad)[0]:
        drop("층 번호 없음" if not layer_txt[i] else "층 번호 숫자 변환 실패", lines[i], body[i][:-1])
    finite = np.isfinite(fp)
    present = finite.any(axis=(0, 2)) & (np.nan_to_num(fp) != 0).any(axis=(0, 2)) if len(body) else np.zeros(len(ch_names), bool)
    active = [c for c, on in zip(ch_names, present) if on]
    act_idx = [ch_names.index(c) for c in active]
    nan_rows = ~finite[:, act_idx].all(axis=(1, 2)) if act_idx else np.zeros(len(body), bool)
    for i in np.nonzero(nan_rows & ~bad)[0]:
        drop("FP 값 숫자 변환 실패", lines[i], body[i][:-1])
    keep = ~bad & ~nan_rows
    if not keep.any():
        n_data = len(body) + sum(r[0] for k, r in reasons.items() if k.startswith("필드 수"))
        detail = "; ".join(f"{k} {r[0]}개 (예: {r[1]})" for k, r in reasons.items()) or "데이터 행이 없음"
        raise QuarantineError(f"유효한 데이터 행 없음 — 데이터 행 {n_data}개: {detail}")
    if not active:
        raise QuarantineError("활성 FP 채널 없음 (전부 0 또는 빈 값)")
    for k, (n, ex) in reasons.items():
        warnings.append(f"{k}: {n}행 제외 (예: {ex})")
    kept = np.nonzero(keep)[0]
    layer = layer[keep].astype(int)
    fp = fp[keep]
    grade = np.array([col("grade")[i] for i in kept], dtype=str) if "grade" in idx else None
    time, tfmt = (None, None)
    if "time" in idx:
        tcol = col("time")
        time, tfmt = parse_time(pd.Series([tcol[i] for i in kept]), spec.get("time_formats") or [])

    file_ts = parse_file_ts(spec, g["ts"]) if g.get("ts") else None
    product = g.get("product") if spec.get("product_from") == "filename" else spec.get("product", "-")
    order = _row_order(layer)
    if order != spec.get("row_order"):
        warnings.append(f"행 순서가 설정({spec.get('row_order')})과 다름: {order}")
    if time is not None and file_ts is not None and spec.get("time_warn_minutes"):
        first = pd.Timestamp(time.min()).to_pydatetime()
        gap = abs((first - file_ts).total_seconds()) / 60
        if gap > spec.get("time_warn_minutes"):
            warnings.append(f"파일명 시각과 첫 층 시각 차이 {gap:.0f}분")
    return RawFile(
        name=base, source=source or name, fmt=spec.name, equip=g["equip"], product=product,
        bar_no=int(g["bar"]), file_ts=file_ts, encoding=enc, time_format=tfmt, row_order=order,
        layer=layer, grade=grade, time=time, fp=fp, channels=ch_names, active=active,
        content_hash=content_hash(layer, fp, grade, time), warnings=warnings, n_dropped_blank=n_blank,
    )


def read_path(path: Path) -> RawFile:
    path = Path(path)
    return read_bytes(path.name, path.read_bytes(), str(path))


def safe_member(name: str) -> str | None:
    """Normalised zip member path, or None for absolute / parent-escaping paths (zip slip)."""
    n = name.replace("\\", "/")
    p = PurePosixPath(n)
    if n.startswith("/") or re.match(r"^[A-Za-z]:", n) or ".." in p.parts:
        return None
    return str(p)


def walk_zip(data: bytes, prefix: str = "", depth: int = 0, max_depth: int = 3) -> Iterator[tuple[str, bytes | None, str]]:
    """Yield (member path, bytes or None, note) for every csv in a zip, recursing into nested zips.

    note is "" for usable csv members, otherwise why the member was skipped (bytes is None).
    """
    try:
        zf = zipfile.ZipFile(_io.BytesIO(data))
    except zipfile.BadZipFile:
        yield prefix or "(zip)", None, "zip 손상"
        return
    with zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            safe = safe_member(info.filename)
            shown = f"{prefix}{info.filename}"
            if safe is None:
                yield shown, None, "차단: 위험한 경로 (zip slip)"
                continue
            low = safe.lower()
            base = PurePosixPath(safe).name
            if base.startswith(".") or "__MACOSX" in safe:
                continue
            if low.endswith(".zip"):
                if depth >= max_depth:
                    yield shown, None, "무시: 중첩 zip 깊이 초과"
                    continue
                yield from walk_zip(zf.read(info), f"{prefix}{safe}!/", depth + 1, max_depth)
            elif low.endswith(".csv"):
                yield f"{prefix}{safe}", zf.read(info), ""
            else:
                yield shown, None, "무시: csv 아님"
