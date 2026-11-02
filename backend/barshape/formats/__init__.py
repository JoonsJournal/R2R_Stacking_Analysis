"""Schema adapters: raw equipment files → RawFile (D1 §2–3).

Formats are declared in YAML next to this module (one file per format). A file is assigned to a
format when both its name matches `file_regex` and its header equals `header`; anything else is
quarantined with a reason instead of guessed.
"""

from __future__ import annotations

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
    def header(self) -> list[str]:
        return list(self.raw["header"])

    @property
    def channels(self) -> dict[str, list[str]]:
        return dict(self.raw["columns"]["channels"])

    @property
    def encodings(self) -> list[str]:
        return list(self.raw.get("encodings") or ["utf-8-sig"])

    def get(self, key, default=None):
        return self.raw.get(key, default)

    def digest(self) -> str:
        return hashlib.sha256(yaml.safe_dump(self.raw, sort_keys=True).encode()).hexdigest()[:12]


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

    @property
    def identity(self) -> tuple:
        ts = self.file_ts.isoformat() if self.file_ts else "-"
        return (self.equip, self.product, ts, self.bar_no)


def _groups(m: re.Match) -> dict:
    return {k: (v.strip() if isinstance(v, str) else v) for k, v in m.groupdict().items()}


def match_name(name: str) -> tuple[FormatSpec, dict] | None:
    """Format and name fields (equip, product, ts, bar) of a csv base name — loader and inspect alike."""
    for spec in formats().values():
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


def decode(data: bytes, encodings: list[str]) -> tuple[str, str]:
    for enc in encodings:
        try:
            return data.decode(enc), enc
        except UnicodeDecodeError:
            continue
    raise QuarantineError(f"인코딩 판별 실패 (시도: {', '.join(encodings)})")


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
    """SHA-256 of the normalised data rows: independent of header, blank rows, line endings, row order."""
    cols = [pd.Series(layer).astype(str)]
    if grade is not None:
        cols.append(pd.Series(grade).astype(str))
    flat = fp.reshape(len(layer), -1)
    for j in range(flat.shape[1]):
        cols.append(pd.Series(np.round(flat[:, j], 6)).map(lambda x: format(x, ".6f")))
    if time is not None:
        cols.append(pd.Series(time).astype(str))
    rows = sorted(",".join(t) for t in zip(*cols))
    return hashlib.sha256("\n".join(rows).encode()).hexdigest()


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
    """Parse one raw csv. Raises QuarantineError with a user-facing reason."""
    base = PurePosixPath(name).name
    hit = match_name(base)
    if hit is None:
        raise QuarantineError("파일명 규칙 불일치 (등록된 포맷 없음)")
    spec, g = hit
    text, enc = decode(data, spec.encodings)
    lines = text.splitlines()
    if not lines:
        raise QuarantineError("빈 파일")
    header = [h.strip() for h in lines[0].split(",")]
    while header and header[-1] == "":
        header.pop()
    if header != spec.header:
        raise QuarantineError(f"헤더 불일치 ({spec.name}): {','.join(header)[:120]}")
    try:
        df = pd.read_csv(_io.StringIO(text), dtype=str, skip_blank_lines=True, keep_default_na=True)
    except Exception as e:  # pandas parser errors
        raise QuarantineError(f"CSV 파싱 실패: {e}") from None
    df = df[[c for c in spec.header]]
    stripped = df.apply(lambda c: c.str.strip())
    blank = stripped.isna() | (stripped == "")
    n_before = len(df)
    df = stripped[~blank.all(axis=1)].reset_index(drop=True)
    n_blank = n_before - len(df) + sum(1 for l in lines[1:] if not l.strip())
    warnings: list[str] = []

    cols = spec.raw["columns"]
    layer = pd.to_numeric(df[cols["layer"]], errors="coerce")
    ch_names = list(spec.channels)
    fp = np.stack([np.stack([pd.to_numeric(df[x], errors="coerce").to_numpy(dtype=float),
                             pd.to_numeric(df[y], errors="coerce").to_numpy(dtype=float)], axis=1)
                   for x, y in spec.channels.values()], axis=1)  # (R, n_ch, 2)
    bad = layer.isna().to_numpy()
    if bad.any():
        warnings.append(f"LayerNum 이 숫자가 아닌 행 {int(bad.sum())}개 제외")
    if (~bad).sum() == 0:
        raise QuarantineError("유효한 데이터 행 없음")
    finite = np.isfinite(fp)
    present = finite.any(axis=(0, 2)) & (np.nan_to_num(fp) != 0).any(axis=(0, 2))
    active = [c for c, on in zip(ch_names, present) if on]
    if not active:
        raise QuarantineError("활성 FP 채널 없음 (전부 0 또는 빈 값)")
    act_idx = [ch_names.index(c) for c in active]
    nan_rows = ~finite[:, act_idx].all(axis=(1, 2))
    if (nan_rows & ~bad).any():
        warnings.append(f"활성 채널 값이 빈 행 {int((nan_rows & ~bad).sum())}개 제외")
    keep = ~bad & ~nan_rows
    df = df[keep].reset_index(drop=True)
    layer = layer[keep].astype(int).to_numpy()
    fp = fp[keep]

    grade = df[cols["grade"]].fillna("").to_numpy(dtype=str) if cols.get("grade") else None
    time, tfmt = (None, None)
    if cols.get("time"):
        time, tfmt = parse_time(df[cols["time"]], spec.get("time_formats") or [])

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
