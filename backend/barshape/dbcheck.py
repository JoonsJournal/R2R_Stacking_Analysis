"""DB check for one site of config/sites.yaml — run it first on a new PC / server:

    uv run python -m barshape.dbcheck <site>        (from backend/; --config DIR = another config folder)

Steps, each with OK / 실패 and what to do when it fails:
  1 TCP reach of host:port          (firewall / network)
  2 login                           (driver, encryption against sites.yaml `encrypt:`, latency, server
                                     version with its name: 15 = SQL Server 2019, 16 = 2022)
  3 table and columns               (INFORMATION_SCHEMA vs the sites.yaml `columns:` mapping and type hints)
    + indexes                       (sys.indexes: listed, and the ones the loader's queries lean on —
                                     informative: a missing one only slows a load)
  4 rows in the last hour / day     (NOLOCK; equipments and models of the last day)
  5 one sample bar                  (camera count, ENABLE share per channel, AB_STACK, TOTAL_LAYER —
                                     configuration values only, no measured values are printed)
  6 camera OFF pattern              (bars of the last hour — of the last row's hour when that is empty —
                                     with a camera OFF for the whole bar / for some layers only / none,
                                     per channel; counts only: is a per-layer refit needed?)
`--columns` (a new site, e.g. 필리핀): after steps 1–2, the table's columns and types and a proposed
`columns:` block for sites.yaml (printed, never written).
Exit code = number of the first failed step (0 = all OK, 10 = sites.yaml unreadable / no such site). The password is never printed: errors are
scrubbed by dbsource.conn and the site is shown through Site.public().
"""

from __future__ import annotations

import argparse
import os
import socket
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from .dbsource import conn, normalize, query, sites
from .dbsource import schema as dbschema

ROOT = Path(__file__).resolve().parents[2]
CONFIG = 10  # exit code: the site configuration itself is wrong

# type groups: inside "number" every pair reads (int ↔ float ↔ decimal ↔ bigint, bit ↔ int) — shown as
# 참고; text ↔ number, time ↔ number and a missing column cannot be read — 실패
GROUPS = {
    "number": {"bigint", "int", "smallint", "tinyint", "bit", "float", "real", "decimal", "numeric", "money", "smallmoney"},
    "text": {"nvarchar", "varchar", "nchar", "char", "ntext", "text"},
    "time": {"datetime2", "datetime", "smalldatetime", "datetimeoffset", "date"},
}


def base(t: str) -> str:
    return t.lower().split("(")[0].strip()


def group(t: str) -> str | None:
    return next((k for k, v in GROUPS.items() if base(t) in v), None)


def type_match(hint: str, actual: str) -> str:
    """'same' (same base type), 'note' (readable: both numbers), 'bad' (cannot be read as the hint)."""
    if base(hint) == base(actual):
        return "same"
    gh, ga = group(hint), group(actual)
    if gh is None or ga is None:  # unknown type name: compare loosely, never fail on it
        return "note"
    return "note" if gh == ga else "bad"


def compatible(hint: str, actual: str) -> bool:
    return type_match(hint, actual) != "bad"


class Report:
    def __init__(self, out=None):
        self.out = out or sys.stdout
        self.failed: int | None = None

    def line(self, s: str = "") -> None:
        print(s, file=self.out, flush=True)

    def ok(self, n: int, title: str, detail: str) -> None:
        self.line(f"[{n}] {title} … OK — {detail}")

    def fail(self, n: int, title: str, why: str, todo: list[str]) -> int:
        self.line(f"[{n if n != CONFIG else '설정'}] {title} … 실패 — {why}")
        for t in todo:
            self.line(f"    조치: {t}")
        self.failed = n
        return n

    def warn(self, s: str) -> None:
        self.line(f"    주의: {s}")


def _schema_table(site: sites.Site) -> tuple[str, str]:
    return tuple(site.table.split(".", 1)) if "." in site.table else ("dbo", site.table)  # type: ignore[return-value]


# what the loader's queries lean on (dbsource.query / fetch): (what, first key, a key it must also hold, effect if missing)
NEEDED_INDEXES = [
    ("PK 범위 읽기 (로드 다운로드)", "index", None, "clustered PK 가 아니면 페이지 읽기가 느려짐"),
    ("기간 조회 (미리보기·설비 목록)", "time", None, "미리보기·목록이 테이블 전체를 읽음"),
    ("설비·롤 seek (설비 선택·롤 완결)", "equip_name", "roll", "설비를 골라 읽을 때 기간 전체를 읽음"),
]


def read_indexes(cur, s: sites.Site) -> dict[str, dict]:
    """Indexes of the site table: name → {clustered, pk, keys [..], include [..]} (sys catalog, NOLOCK)."""
    ix, ic, co = "sys.indexes", "sys.index_columns", "sys.columns"  # no aliases: query.assert_nolock reads FROM / JOIN <name> WITH (NOLOCK)
    sql = (f"SELECT {ix}.name, {ix}.type_desc, {ix}.is_primary_key, {ic}.key_ordinal, {ic}.is_included_column, {co}.name "
           f"FROM {ix} WITH (NOLOCK) "
           f"JOIN {ic} WITH (NOLOCK) ON {ic}.object_id = {ix}.object_id AND {ic}.index_id = {ix}.index_id "
           f"JOIN {co} WITH (NOLOCK) ON {co}.object_id = {ic}.object_id AND {co}.column_id = {ic}.column_id "
           f"WHERE {ix}.object_id = OBJECT_ID(%s) ORDER BY {ix}.index_id, {ic}.is_included_column, {ic}.key_ordinal")
    query.assert_nolock(sql)
    cur.execute(sql, (s.table,))
    out: dict[str, dict] = {}
    for name, typ, pk, _ordinal, inc, col in cur.fetchall():
        ix = out.setdefault(str(name), {"clustered": str(typ).upper() == "CLUSTERED", "pk": bool(pk), "keys": [], "include": []})
        (ix["include"] if inc else ix["keys"]).append(str(col))
    return out


def indexes(cur, s: sites.Site, r: Report) -> dict | None:
    """Lines under step 3: every index, then each one the loader needs — 있음 / 없음 (informative)."""
    try:
        ixs = read_indexes(cur, s)
    except Exception as e:  # noqa: BLE001 — a read account may not see the catalog
        r.line(f"    인덱스: 확인 불가 ({type(e).__name__} — 권한 없음일 수 있음, 참고)")
        return None
    if not ixs:
        r.line("    인덱스: 확인 불가 (보이는 인덱스 없음 — 권한 없음일 수 있음, 참고)")
        return None
    r.line(f"    인덱스 {len(ixs)}개:")
    for n, ix in ixs.items():
        kind = "CLUSTERED" + (" PK" if ix["pk"] else "") if ix["clustered"] else ("PK" if ix["pk"] else "NONCLUSTERED")
        r.line(f"      {n} ({kind}) 키 [{', '.join(ix['keys'])}]" + (f" INCLUDE [{', '.join(ix['include'])}]" if ix["include"] else ""))
    up = lambda v: [x.upper() for x in v]  # noqa: E731
    for what, first, also, effect in NEEDED_INDEXES:
        c1, c2 = s.col(first).upper(), s.col(also).upper() if also else None
        hit = [n for n, ix in ixs.items() if up(ix["keys"])[:1] == [c1] and (c2 is None or c2 in up(ix["keys"]))
               and (first != "index" or ix["clustered"])]
        if hit:
            r.line(f"    필요 인덱스 {what}: 있음 ({hit[0]})")
        else:
            r.warn(f"필요 인덱스 {what}: 없음 — {effect} (DBA 에게 인덱스 요청, 동작은 함)")
    return ixs


def columns_report(site_id: str, config_dir: Path, out=None) -> int:
    """--columns: the table's columns and types, and a `columns:` block proposed for sites.yaml."""
    import difflib
    r = Report(out)
    try:
        all_sites, _ = sites.load(config_dir)
        s = next(x for x in all_sites if x.id == site_id)
        full = sites.with_password(s, config_dir)
    except (sites.SiteError, StopIteration) as e:
        return r.fail(CONFIG, "설정 읽기", str(e) or f"sites.yaml 에 '{site_id}' 가 없습니다", ["먼저 dbcheck 를 매핑 없이 실행해 1·2단계 확인"])
    try:
        c, _ = conn.connect(full.target)
    except conn.ConnectError as e:
        return r.fail(2, "로그인", str(e)[:300], ["dbcheck 로 1·2단계부터 확인"])
    try:
        cur = c.cursor()
        schema, tab = _schema_table(s)
        sql = ("SELECT COLUMN_NAME, DATA_TYPE, NUMERIC_PRECISION, NUMERIC_SCALE, CHARACTER_MAXIMUM_LENGTH "
               "FROM INFORMATION_SCHEMA.COLUMNS WITH (NOLOCK) WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s ORDER BY ORDINAL_POSITION")
        query.assert_nolock(sql)
        cur.execute(sql, (schema, tab))
        rows = cur.fetchall()
    finally:
        c.close()
    if not rows:
        return r.fail(3, "테이블·컬럼", f"테이블 {s.table} 이 없거나 볼 권한이 없음", [f"sites.{site_id}.table 확인"])

    def typ(t, p, sc, n):
        t = str(t)
        return f"{t}({p},{sc})" if t in ("decimal", "numeric") else f"{t}({'max' if n == -1 else n})" if n else t
    have = {str(n).upper(): (str(n), typ(t, p, sc, ln)) for n, t, p, sc, ln in rows}
    r.line(f"{s.table} 컬럼 {len(rows)}개:")
    for n, t, p, sc, ln in rows:
        r.line(f"  {n}: {typ(t, p, sc, ln)}")
    r.line("")
    r.line(f"sites.yaml 의 sites.{site_id}: 아래에 넣을 columns 후보 (이름이 같은 컬럼, ?? = 직접 확인):")
    r.line("    columns:")
    for key, col in s.columns.items():
        got = have.get(col.name.upper())
        if got:
            r.line(f"      {key + ':':<13} {{name: {got[0]}, type: {got[1]}}}")
        else:
            near = difflib.get_close_matches(col.name.upper(), list(have), n=2, cutoff=0.6)
            r.line(f"      {key + ':':<13} {{name: ??, type: {col.type}}}   # {col.name} 없음"
                   + (f" — 비슷한 이름: {', '.join(have[x][0] for x in near)}" if near else ""))
    fps = sorted(int(m) for m in {n[2:n.index('_')] for n in have if n.startswith('FP') and '_' in n} if m.isdigit())
    r.line(f"    fp: {{count: {max(fps) if fps else '??'}}}   # FP 채널 {', '.join(f'FP{i}' for i in fps) or '없음'}")
    r.line("고친 뒤: python -m barshape.dbcheck " + site_id)
    return 0


def off_patterns(cur, s: sites.Site, t_from: datetime, t_to: datetime) -> dict:
    """Camera OFF pattern of the bars (EquipmentName, Roll, BAR_NO) with rows in [t_from, t_to), counted in
    SQL (no measured value leaves the server): per channel, a camera exists when ENABLE was 1 or a value
    was not 0 (dbsource.normalize); OFF for the whole bar = exists and ENABLE never 1; for some layers =
    some rows ENABLE 0. {bars, whole, partial, none, channels: {FPi: (whole, partial)}} — a bar with both
    kinds counts in both."""
    eq, roll, bar, tm = (query.ident(s.col(k)) for k in ("equip_name", "roll", "bar_no", "time"))
    parts = []
    fps = s.fp_columns()
    for i, dx, dy, en in fps:
        e, x, y = query.ident(en), query.ident(dx), query.ident(dy)
        parts.append(f"SUM(CASE WHEN {e} = 1 THEN 1 ELSE 0 END) AS en{i}, "
                     f"SUM(CASE WHEN ISNULL({x}, 0) <> 0 OR ISNULL({y}, 0) <> 0 THEN 1 ELSE 0 END) AS nz{i}")
    sql = (f"SELECT COUNT(*) AS n, {', '.join(parts)} FROM {query.table(s)} WHERE {tm} >= %s AND {tm} < %s "
           f"GROUP BY {eq}, {roll}, {bar}")
    query.assert_nolock(sql)
    cur.execute(sql, (t_from, t_to))
    rows = cur.fetchall()
    out = {"bars": len(rows), "whole": 0, "partial": 0, "none": 0, "channels": {f"FP{i}": [0, 0] for i, *_ in fps}}
    for r in rows:
        n = int(r[0])
        whole = partial = False
        for j, (i, *_) in enumerate(fps):
            en_, nz = int(r[1 + 2 * j] or 0), int(r[2 + 2 * j] or 0)
            if not (en_ or nz):
                continue  # no such camera on this unit
            if en_ == 0:
                out["channels"][f"FP{i}"][0] += 1
                whole = True
            elif en_ < n:
                out["channels"][f"FP{i}"][1] += 1
                partial = True
        out["whole"] += whole
        out["partial"] += partial
        out["none"] += not (whole or partial)
    return out


def off_lines(r: "Report", o: dict, span: str) -> None:
    r.ok(6, "카메라 OFF 패턴", f"{span} bar {o['bars']}개: OFF 가 bar 전체 층 {o['whole']} · 일부 층만 {o['partial']} · OFF 없음 {o['none']}")
    ch = [f"{k} 전체 {w} / 일부 {p}" for k, (w, p) in o["channels"].items() if w or p]
    r.line(f"    채널별: {' · '.join(ch) if ch else 'OFF 없음'}")
    if o["partial"]:
        r.line("    일부 층만 OFF 인 bar 는 그 층이 로드에서 빠집니다(계산 제외) — 층 단위 재적합 검토 대상")


def _margin_of(raw) -> tuple[dict | None, str | None, bool]:
    """마진율 재현 of the sample bar by the analysis core (per segment, official N = 20 — the same as a load)."""
    from . import dataset, io
    meta_dir = Path(os.environ.get("R2R_META_DIR") or ROOT / "data" / "meta")
    data = dataset.ingest(dataset.empty("dbcheck", raw.fmt), [raw], io.load_meta(meta_dir), n_workers=1)
    mg = dataset.margin_summary(data)
    bf = data.bar_features
    v = bf["margin_variant"].dropna() if "margin_variant" in bf else []
    auto = bool(bf["margin_auto"].fillna(False).astype(bool).any()) if "margin_auto" in bf else False
    return mg, (str(v.iloc[0]) if len(v) else None), auto


def check(site_id: str, config_dir: Path, out=None) -> int:
    r = Report(out)
    sy = config_dir / "sites.yaml"
    r.line(f"R2R DB 점검 — 사이트 '{site_id}' · 설정 {sy}")
    try:
        all_sites, _ = sites.load(config_dir)
    except sites.SiteError as e:
        return r.fail(CONFIG, "설정 읽기", str(e), [f"{sy} 를 고친 뒤 다시 실행"])
    s = next((x for x in all_sites if x.id == site_id), None)
    if s is None:
        ids = ", ".join(x.id for x in all_sites) or "없음"
        return r.fail(CONFIG, "설정 읽기", f"sites.yaml 에 '{site_id}' 가 없습니다 (있는 사이트: {ids})",
                      [f"{sy} 의 sites: 아래에 {site_id}: 항목 추가 (예시: {config_dir / 'sites.example.yaml'})"])
    r.line(f"    {s.name} · {s.target.host}:{s.target.port} · DB {s.target.database} · 테이블 {s.table} · 시간대 {s.tz}")  # (the server's own console — the browser never gets these: Site.public)

    # 1 TCP
    t0 = time.perf_counter()
    try:
        with socket.create_connection((s.target.host, s.target.port), timeout=5):
            pass
    except OSError as e:
        return r.fail(1, "TCP 도달", f"{s.target.host}:{s.target.port} 에 연결할 수 없음 ({type(e).__name__}: {e})", [
            f"이 PC(서버)에서 PowerShell: Test-NetConnection {s.target.host} -Port {s.target.port}",
            "TcpTestSucceeded : False 이면 IT 에 방화벽 허용 요청 (이 PC → DB 서버 TCP "
            f"{s.target.port}, SQL Server)",
            f"호스트·포트가 맞는지 {sy} 의 sites.{site_id}.host / port 확인"])
    r.ok(1, "TCP 도달", f"{s.target.host}:{s.target.port} ({(time.perf_counter() - t0) * 1000:.0f} ms)")

    # 2 login
    try:
        full = sites.with_password(s, config_dir)
    except sites.SiteError as e:
        return r.fail(2, "로그인", str(e), [
            f"{config_dir / 'secrets.yaml'} 에 '{site_id}: <비밀번호>' 한 줄 (예시: secrets.example.yaml) 또는 "
            f"환경변수 R2R_DB_PW_{site_id.upper()}", "sites.yaml 에는 비밀번호를 쓰지 않습니다"])
    res = conn.test(full.target)
    if not res["ok"]:
        err = res["error"] or ""
        todo = []
        if "Login failed" in err or "18456" in err:
            todo.append(f"계정(sites.{site_id}.user) 과 secrets.yaml 의 비밀번호 확인 — DBA 에게 읽기 권한 계정 확인")
        if "Cannot open database" in err or "4060" in err:
            todo.append(f"DB 이름 sites.{site_id}.database 확인 (계정에 그 DB 권한이 있는지)")
        if any(k in err.lower() for k in ("ssl", "tls", "certificate", "encrypt")):
            todo.append(f"TLS: pytds 는 sites.{site_id}.cafile 에 서버 인증서(CA) 경로가 필요할 수 있음 — "
                        f"pymssql 은 자동 협상 (지금 encrypt: {s.target.encrypt}; require → prefer 로 바꿔 다시 시도)")
        if not todo:
            todo.append("드라이버별 오류(위)를 IT/DBA 에 전달 — 서버 이름·포트·계정 확인")
        return r.fail(2, "로그인", err[:400], todo)
    # required: login + one NOLOCK row of the table (encryption is informative — a read account may not
    # see sys.dm_exec_connections)
    c, _ = conn.connect(full.target)
    try:
        cur = c.cursor()
        sql = f"SELECT TOP (1) {query.ident(s.col('index'))} FROM {query.table(s)}"
        query.assert_nolock(sql)
        try:
            cur.execute(sql)
            cur.fetchall()
        except Exception as e:  # noqa: BLE001
            msg = conn._scrub(str(e), full.target)[:300]
            return r.fail(2, "로그인", f"로그인은 됐지만 {s.table} 을 읽을 수 없음 — {type(e).__name__}: {msg}", [
                f"계정에 {s.table} SELECT 권한이 있는지 DBA 확인", f"테이블 이름 sites.{site_id}.table 확인"])
        enc = {True: "암호화", False: "암호화 안 함", None: "암호화 확인 불가(권한 없음 — 참고)"}[res["encrypted"]]
        if res["encrypted"] is False and s.target.encrypt == "require":
            return r.fail(2, "로그인", "encrypt: require 인데 세션이 암호화되지 않았습니다", [
                "DBA 에게 서버 TLS 설정 확인, 또는 현장 규정이 허용하면 sites.yaml encrypt: prefer"])
        name = res.get("server_name") or "버전 미상"
        r.ok(2, "로그인", f"드라이버 {res['driver']} · {enc} (encrypt: {s.target.encrypt}) · {res['latency_ms']} ms · "
                        f"{name} ({res['server_version']}) · {s.table} 1행 읽기 OK")
        if res["encrypted"] is False:
            r.warn("세션이 암호화되지 않았습니다 — 현장 보안 규정 확인(부산: 규정상 문제없음 확인됨)")
        if res["encrypted"] is None and s.target.encrypt == "require":
            r.line("    참고: 암호화 여부는 볼 수 없지만 encrypt: require 라 드라이버가 TLS 없이는 연결하지 않습니다")
        # 3 table / columns
        schema, tab = _schema_table(s)
        sql = ("SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WITH (NOLOCK) "
               "WHERE TABLE_SCHEMA = %s AND TABLE_NAME = %s")
        query.assert_nolock(sql)
        cur.execute(sql, (schema, tab))
        have = {str(n).upper(): str(t) for n, t in cur.fetchall()}
        if not have:
            return r.fail(3, "테이블·컬럼", f"테이블 {s.table} 이 없거나 볼 권한이 없음", [
                f"{sy} 의 sites.{site_id}.table (스키마.테이블, 예: log.BarsData) 확인",
                "계정에 그 테이블 SELECT 권한이 있는지 DBA 확인"])
        missing, wrong, notes = [], [], []
        need = [(k, c_.name, c_.type) for k, c_ in s.columns.items()]
        ft = dbschema.FP_TYPES
        for i, dx, dy, en in s.fp_columns():
            need += [(f"fp{i}_dx", dx, ft["dx"]), (f"fp{i}_dy", dy, ft["dy"]), (f"fp{i}_enable", en, ft["enable"])]
        for key, name, hint in need:
            actual = have.get(name.upper())
            if actual is None:
                missing.append(f"{key} → {name}")
                continue
            m = type_match(hint, actual)
            if m == "bad":
                wrong.append(f"{key} → {name}: 테이블 {actual}, 매핑 힌트 {hint} (읽을 수 없음)")
            elif m == "note":
                notes.append(f"{name} {actual} (힌트 {hint})")
        if notes:
            r.line(f"    참고: 숫자끼리 자료형이 다르지만 읽을 수 있음 {len(notes)}개 — {', '.join(notes[:6])}{' …' if len(notes) > 6 else ''}")
        if missing or wrong:
            for m in missing:
                r.line(f"    없는 컬럼: {m}")
            for w in wrong:
                r.line(f"    자료형 불일치: {w}")
            return r.fail(3, "테이블·컬럼", f"매핑 {len(need)}개 중 없음 {len(missing)} · 자료형 불일치 {len(wrong)}", [
                f"{sy} 의 sites.{site_id}.columns: 에 '<논리이름>: <실제 컬럼>' 또는 '{{name, type}}' 로 수정 "
                "(FP 채널은 fp: {dx, dy, enable, count})", "고친 뒤 이 점검을 다시 실행하고 서버를 다시 시작"])
        r.ok(3, "테이블·컬럼", f"{s.table} · 컬럼 {len(have)}개 · 매핑 {len(need)}개 모두 있음, "
                              + (f"자료형 일치 {len(need) - len(notes)} · 참고 {len(notes)}" if notes else "자료형 일치"))
        indexes(cur, s, r)

        # 4 rows in the last hour / day (site local time)
        now = datetime.now(ZoneInfo(s.tz)).replace(tzinfo=None)
        counts = {}
        for label, span in (("1시간", timedelta(hours=1)), ("1일", timedelta(days=1))):
            pv = query.preview(cur, s, query.Filter(now - span, now, boundary="time"))
            counts[label] = pv
        sql, prm = query.catalog_sql(s, now - timedelta(hours=1))  # a day-long GROUP BY takes 15–35 s at 부산
        query.assert_nolock(sql)
        cur.execute(sql, tuple(prm))
        cat = cur.fetchall()
        sql = f"SELECT MAX({query.ident(s.col('time'))}) FROM {query.table(s)}"
        query.assert_nolock(sql)
        cur.execute(sql)
        last = cur.fetchone()[0]
        h, d = counts["1시간"], counts["1일"]
        detail = (f"현지 {now:%Y-%m-%d %H:%M} 기준 최근 1시간 {h.rows:,}행 · 롤 {h.n_rolls} / 최근 1일 {d.rows:,}행 · "
                  f"롤 {d.n_rolls} · 설비 {d.n_equips} · 마지막 행 {last:%Y-%m-%d %H:%M}" if last else "테이블이 비어 있음")
        if not last:
            return r.fail(4, "최근 행 수", detail, ["테이블에 행이 들어오는지 설비·DBA 확인"])
        r.ok(4, "최근 행 수", detail)
        eqs = sorted({str(e) for e, *_ in cat})
        models = sorted({str(m) for _, m, *_ in cat})
        r.line(f"    설비(최근 1시간): {', '.join(eqs) or '없음'}")
        r.line(f"    모델(최근 1시간): {', '.join(models) or '없음'}")
        if not d.rows:
            r.warn(f"최근 1일 행이 없습니다 — 마지막 행 {last:%Y-%m-%d %H:%M}. 설비가 멈췄거나 시간대(sites.{site_id}.tz) 확인")

        # 5 one sample bar (the newest complete-looking one)
        idx, eq_c, roll_c, bar_c = (query.ident(s.col(k)) for k in ("index", "equip_id", "roll", "bar_no"))
        sql = f"SELECT TOP (1) {eq_c}, {roll_c}, {bar_c} FROM {query.table(s)} ORDER BY {idx} DESC"
        query.assert_nolock(sql)
        cur.execute(sql)
        e, roll, bar = cur.fetchone()
        cols = query.select_columns(s)
        # newest rows first: a Roll value repeated on other days must not mix in older instances
        sql = (f"SELECT TOP (5000) {', '.join(query.ident(c_) for _, c_ in cols)} FROM {query.table(s)} "
               f"WHERE {eq_c} = %s AND {roll_c} = %s AND {bar_c} = %s ORDER BY {idx} DESC")
        query.assert_nolock(sql)
        cur.execute(sql, (e, roll, bar))
        rows = cur.fetchall()[::-1]
        names = [k for k, _ in cols]
        raws, rep = normalize.normalize(names, rows, s.id, tz=s.tz)
        if not raws:
            return r.fail(5, "샘플 bar", f"설비 {e} · 롤 {roll} · bar {bar} 의 {len(rows)}행을 bar 로 만들 수 없음", [
                "FP·LAYER_NO 컬럼 매핑(3단계) 확인, 결과를 개발자에게 전달"])
        raw = max(raws, key=lambda x: x.file_ts or datetime.min)
        src = raw.src
        en_cols = [names.index(f"fp{i}_enable") for i, *_ in s.fp_columns()]
        share = [sum(1 for row in rows if row[j] in (1, True)) / len(rows) for j in en_cols]
        en_txt = " ".join(f"FP{i + 1} {v * 100:.0f}%" for i, v in enumerate(share))
        r.ok(5, "샘플 bar", f"설비 {raw.equip} · 모델 {raw.product} · 롤 {roll} · bar {bar} · {len(rows)}행 · "
                          f"층 {int(raw.layer.max()) if len(raw.layer) else 0}/{src.get('total_layer')}")
        r.line(f"    카메라 {src.get('layout')}대 · 쓰는 채널 {', '.join(raw.active)} · OFF {src.get('cam_off') or '없음'}")
        r.line(f"    ENABLE=1 비율: {en_txt}")
        r.line(f"    AB_STACK_X/Y = {src['ab_stack'][0]:g} / {src['ab_stack'][1]:g} → {src.get('stacking')} 적층")
        mg, variant, auto = _margin_of(raw)
        if mg:
            r.line(f"    마진율 재현(표준 공식, {variant} 방향{' 자동 판정' if auto else ''}): "
                   f"오차 중앙값 {mg['median_pp']} %p · p95 {mg['p95_pp']} %p"
                   + (f" · GRADE 일치율 {mg['grade_match'] * 100:.1f}% ({mg['n_grade']}층, E 제외)" if mg["grade_match"] is not None else ""))
        elif len(raw.layer) and int(raw.layer.min()) > 20:
            r.line(f"    마진율 재현: 이 bar 는 {int(raw.layer.min())}층부터라 1~20층(표준 Datum)이 없어 계산 불가")
        else:
            r.line("    마진율 재현: 비교할 DB 값(L/W_Margin1~6·L/W_MARGIN) 없음")
        for w in raw.warnings[:5]:
            r.warn(w)

        # 6 camera OFF pattern of the last hour's bars (of the last row's hour when the last hour is empty)
        t1 = now if h.rows else last
        o = off_patterns(cur, s, t1 - timedelta(hours=1), t1 + timedelta(seconds=1) if not h.rows else t1)
        off_lines(r, o, f"최근 1시간({t1 - timedelta(hours=1):%m-%d %H:%M}~{t1:%H:%M}{'' if h.rows else ', 마지막 행 기준'})")
    finally:
        c.close()
    r.line("모든 단계 OK — ① 데이터 로드에서 1시간 미리보기부터 시작하세요")
    return 0


def main(argv: list[str] | None = None) -> None:
    for st in (sys.stdout, sys.stderr):
        st.reconfigure(errors="backslashreplace")
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("site", help="sites.yaml 의 사이트 id (예: busan)")
    ap.add_argument("--config", default=os.environ.get("R2R_CONFIG_DIR") or str(ROOT / "config"),
                    help="sites.yaml · secrets.yaml 폴더 (기본: 프로젝트 config/ 또는 R2R_CONFIG_DIR)")
    ap.add_argument("--columns", action="store_true", help="테이블 컬럼·자료형과 sites.yaml columns 후보 출력 (새 사이트)")
    a = ap.parse_args(argv)
    raise SystemExit(columns_report(a.site, Path(a.config)) if a.columns else check(a.site, Path(a.config)))


if __name__ == "__main__":
    main()
