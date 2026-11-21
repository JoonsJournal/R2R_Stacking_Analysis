import { useRef, useState } from 'react';
import { api, type DatasetInfo, useDatasetId } from '../api';
import { LoadState } from '../components/LoadState';
import { ConfirmDialog } from '../components/Notice';
import DbLoad from './DbLoad';
import { Shell } from '../components/Shell';
import { useAsync } from '../hooks';
import { isSoftwareRenderer, rendererName } from '../lib/gpu';
import { useAppNav } from '../lib/nav';
import { bytes, FORMAT_KO, period } from '../lib/format';
import { useUI } from '../store';
import RecentLoads from './RecentLoads';
import { AccumulatePanel } from './AccumulatePanel';
import { DisplayPanel } from './DisplayPanel';
import { SizesPanel } from './SizesPanel';
import { DatasetOps } from './DatasetOps';
import { RolltrendSummary } from './RolltrendSummary';
import { useOfferMany } from '../shell/commandBus';

interface Picked { file: File; path: string }

const kindOf = (p: string) => (/\.zip$/i.test(p) ? 'zip' : /\.csv$/i.test(p) ? 'csv' : '기타');
const mb = (n: number) => `${(n / 1e6).toFixed(n > 1e7 ? 0 : 1)} MB`;

/** Recursively collect files from a dropped directory entry (keeps the relative path). */
async function walkEntry(entry: FileSystemEntry, prefix: string, out: Picked[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej));
    out.push({ file, path: prefix + file.name });
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) break;
    for (const e of batch) await walkEntry(e, `${prefix}${entry.name}/`, out);
  }
}

export default function LoadView() {
  const [files, setFiles] = useState<Picked[]>([]);
  const [over, setOver] = useState(false);
  const [newDs, setNewDs] = useState(false);
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const job = useUI((s) => s.loadJob);
  const current = useDatasetId();
  const set = useUI((s) => s.set);
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);

  const add = (more: Picked[]) => setFiles((cur) => {
    const seen = new Set(cur.map((f) => f.path));
    return [...cur, ...more.filter((f) => !seen.has(f.path))];
  });

  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    const out: Picked[] = [];
    const items = [...e.dataTransfer.items];
    const entries = items.map((it) => it.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x);
    if (entries.length) for (const en of entries) await walkEntry(en, '', out);
    else [...e.dataTransfer.files].forEach((f) => out.push({ file: f, path: f.name }));
    add(out);
  };

  const total = files.reduce((a, f) => a + f.file.size, 0);
  const counts = files.reduce<Record<string, number>>((a, f) => { const k = kindOf(f.path); a[k] = (a[k] ?? 0) + 1; return a; }, {});
  const running = job != null;
  // v0.7.0 G2: the ribbon's DB 연결 · 파일 열기 · 조정 요약 go to these same sections of ①
  const dbSec = useRef<HTMLElement>(null);
  const fileSec = useRef<HTMLDetailsElement>(null);
  const openAt = (el: Element | null) => { if (!el) return; if (el instanceof HTMLDetailsElement) el.open = true; el.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  useOfferMany({
    'data.db': { run: () => openAt(dbSec.current) },
    'data.file': { run: () => openAt(fileSec.current) },
  });

  return (
    <Shell crumbs={<span className="muted">① 데이터 로드 — DB(SQL Server) 조회가 기본, 파일(.zip / .csv) 은 보조</span>}>
      <section ref={dbSec} className="panel">
        <span className="panel-title">DB 에서 로드</span>
        <DbLoad />
      </section>
      <details ref={fileSec} className="panel fold" data-testid="file-load">
        <summary className="panel-title">파일로 로드 (보조)</summary>
        <span className="panel-title">파일 선택</span>
        <div className={`drop${over ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)} onDrop={onDrop}>
          <div style={{ fontSize: 15, fontWeight: 700 }}>여기에 .zip / .csv 파일이나 폴더를 끌어다 놓으세요</div>
          <div className="small muted">일 단위 zip(StackerLayerData_…_FPValue.zip), bar csv, 중첩 폴더·중첩 zip 모두 가능 · csv 가 아닌 파일은 무시하고 목록에 남깁니다</div>
          <div className="row">
            <button className="btn sm" onClick={() => fileInput.current?.click()}>파일 고르기</button>
            <button className="btn sm" onClick={() => dirInput.current?.click()}>폴더 고르기</button>
          </div>
          <input ref={fileInput} type="file" multiple accept=".zip,.csv" hidden
            onChange={(e) => { add([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.name }))); e.target.value = ''; }} />
          <input ref={dirInput} type="file" multiple hidden
            {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
            onChange={(e) => { add([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.webkitRelativePath || f.name }))); e.target.value = ''; }} />
        </div>
        {files.length > 0 && (
          <>
            <div className="row small">
              <span className="chip">{files.length}개 · {mb(total)}</span>
              {Object.entries(counts).map(([k, n]) => <span key={k} className="chip">{k} {n}</span>)}
              <button className="btn sm" style={{ marginLeft: 'auto' }} onClick={() => setFiles([])} disabled={running}>목록 비우기</button>
            </div>
            <div className="filelist">
              <table className="tbl small">
                <tbody>
                  {files.slice(0, 300).map((f) => (
                    <tr key={f.path}>
                      <td className="src">{f.path}</td>
                      <td>{kindOf(f.path)}</td>
                      <td style={{ textAlign: 'right' }}>{mb(f.file.size)}</td>
                      <td><button className="btn sm" disabled={running} onClick={() => setFiles(files.filter((x) => x !== f))} aria-label="목록에서 제거">✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {files.length > 300 && <div className="small muted">… 외 {files.length - 300}개</div>}
            </div>
          </>
        )}
        <div className="row">
          <label className="row small"><input type="radio" checked={!newDs} disabled={!current} onChange={() => setNewDs(false)} /> 지금 보는 데이터셋에 추가 (포맷이 다르면 자동으로 새 데이터셋)</label>
          <label className="row small"><input type="radio" checked={newDs} onChange={() => setNewDs(true)} /> 새 데이터셋으로</label>
          <input className="select sm" style={{ width: 260 }} placeholder="데이터셋 이름 (기본: {포맷}_{날짜})" value={name}
            onChange={(e) => setName(e.target.value)} aria-label="새 데이터셋 이름" />
          <button className="btn primary" style={{ marginLeft: 'auto' }} disabled={!files.length || running || starting}
            onClick={async () => {
              setErr(null);
              setStarting(true);
              try {
                const r = await api.startLoad(files, { newDataset: newDs || !current, name: name.trim() || undefined, dataset: current });
                set({ loadJob: { id: r.job_id, minimized: false } });
                setFiles([]);
              } catch (e) { setErr(String(e)); } finally { setStarting(false); }
            }}>{starting ? '업로드 중…' : '로드 시작'}</button>
        </div>
        {err && <div className="small" style={{ color: 'var(--st-warning)' }}>{err}</div>}
      </details>
      <RecentLoads />
      <Datasets />
    </Shell>
  );
}

function Datasets() {
  const version = useUI((s) => s.dsVersion);
  const bump = useUI((s) => s.bumpDataset);
  const current = useDatasetId();
  const notify = useUI((s) => s.notify);
  const nav = useAppNav();
  const [list, err, , retry] = useAsync(() => api.datasets(), [version]);
  const [info] = useAsync(() => api.serverInfo(), []);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [del, setDel] = useState<DatasetInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); bump(); } catch (e) { notify(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const remove = (d: DatasetInfo) => act(async () => {
    setDel(null);
    const r = await api.deleteDataset(d.id);
    // this viewer was looking at it: open the server default (or nothing) instead of a gone id
    if (d.id === current) nav(`/data${r.default ? `?dataset=${encodeURIComponent(r.default)}` : '?dataset='}`, { replace: true });
  });
  return (
    <section className="panel">
      <span className="panel-title">데이터셋</span>
      <span className="panel-sub">데이터셋은 서버에 보관되고 접속한 모든 사람이 함께 봅니다. 어떤 데이터셋을 볼지는 브라우저마다 따로 고릅니다(주소의 ?dataset=). 한 데이터셋에는 한 포맷만 들어갑니다.</span>
      {err && <LoadState err={err} onRetry={retry} compact />}
      <DatasetOps stale={(list ?? []).filter((d) => d.engine_current === false).length} />
      <AccumulatePanel datasets={list ?? null} />
      <SizesPanel />
      <RolltrendSummary />
      <DisplayPanel />
      <table className="tbl">
        <thead><tr><th>이름</th><th>포맷</th><th>bar</th><th>파일</th><th>층 행</th><th>용량</th><th>기간</th><th>마지막 업로드</th><th /></tr></thead>
        <tbody>
          {(list ?? []).map((d) => (
            <tr key={d.id} className={d.id === current ? 'active-row' : ''}>
              <td>
                {edit[d.id] != null ? (
                  <span className="row" style={{ gap: 4 }}>
                    <input className="select sm" value={edit[d.id]} onChange={(e) => setEdit({ ...edit, [d.id]: e.target.value })} aria-label="이름" />
                    <button className="btn sm" disabled={busy} onClick={() => act(async () => { await api.renameDataset(d.id, edit[d.id]); setEdit({}); })}>저장</button>
                  </span>
                ) : (
                  <span>{d.name}
                    {d.id === current && <span className="chip" style={{ marginLeft: 6 }}>보는 중</span>}
                    {d.default && <span className="chip" style={{ marginLeft: 6 }} title="처음 접속한 브라우저가 여는 데이터셋 (마지막으로 로드한 것)">기본</span>}
                    {d.source === 'db' && <span className="chip" style={{ marginLeft: 6 }} title={`DB 사이트 ${d.site} · 시각 = ${d.tz ?? '사이트'} 현지`}>DB {d.site}</span>}
                    {d.notice && <span className="chip warn" style={{ marginLeft: 6 }} data-testid="storage-notice-row" title={d.notice}>이전 형식으로 열림</span>}
                    {d.needs_reload && <span className="chip warn" style={{ marginLeft: 6 }} data-testid="needs-reload-row" title="rc5 계산 규칙 이전에 로드한 DB 데이터셋 — 같은 기간을 새 데이터셋으로 다시 로드하세요 (서버 캐시가 있으면 DB 를 다시 읽지 않음)">다시 로드 필요</span>}
                    {d.engine_current === false && <span className="chip" style={{ marginLeft: 6 }} data-testid="engine-stale" title="이 버전의 계산과 다름 — 열 때(또는 [모두 다시 계산]으로) 다시 계산됩니다">계산 필요</span>}
                    {d.schema_version < 2 && <span className="chip warn" style={{ marginLeft: 6 }} data-testid="old-schema" title="v0.5 이전에 만든 데이터셋 — 다시 계산하면 새 형식이 됩니다">이전 버전</span>}
                  </span>
                )}
              </td>
              <td>{FORMAT_KO[d.format] ?? d.format}</td><td>{d.n_bars}</td><td>{d.n_files}</td>
              <td data-testid="ds-rows">{d.n_rows != null ? d.n_rows.toLocaleString() : '–'}</td><td data-testid="ds-size">{bytes(d.size_bytes)}</td><td>{period(d.period)}</td>
              <td className="small muted" title={(d.uploads ?? []).map((u) => `${u.at.replace('T', ' ')} · 파일 ${u.n_files} · 신규 ${u.n_new}`).join('\n')}>
                {d.uploads?.length ? d.uploads[d.uploads.length - 1].at.replace('T', ' ').slice(0, 19)
                  : <span title={`업로드 기록 없음 (rc4 이전 데이터셋) · 마지막 갱신 ${(d.updated ?? '').replace('T', ' ').slice(0, 19)}`}>—</span>}
              </td>
              <td className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                {d.id !== current && <button className="btn sm" disabled={busy} onClick={() => nav(`/data?dataset=${encodeURIComponent(d.id)}`)}>이 데이터셋 보기</button>}
                {d.schema_version < 2 && <button className="btn sm" disabled={busy} onClick={() => act(() => api.recompute(d.id))}>재계산</button>}
                <button className="btn sm" disabled={busy} onClick={() => setEdit({ [d.id]: d.name })}>이름</button>
                <button className="btn sm" disabled={busy} onClick={() => setDel(d)}>삭제</button>
              </td>
            </tr>
          ))}
          {list && !list.length && <tr><td colSpan={9} className="muted">데이터셋이 없습니다. 위에서 파일을 로드하세요.</td></tr>}
        </tbody>
      </table>
      {info && (
        <div className="small muted" data-testid="server-info">
          서버 {info.version} · 프로젝트 폴더 {info.root}{info.home ? ` · 공용 폴더 ${info.home}` : ''} · 데이터 폴더 {info.datasets_dir} · 설정 폴더 {info.settings_dir} · 로그 {info.logs_dir}
          <span data-testid="gl-renderer" className={isSoftwareRenderer(rendererName()) ? 'warn-txt' : undefined}> · 3D 렌더러 {rendererName() ?? '알 수 없음'}{isSoftwareRenderer(rendererName()) ? ' (그래픽 가속 꺼짐 — 3D 경량 모드)' : ''}</span>
        </div>
      )}
      {del && <ConfirmDialog title={`데이터셋 '${del.name}' 삭제`} body={`bar ${del.n_bars} · 파일 ${del.n_files}개를 서버에서 지웁니다. 되돌릴 수 없습니다.`}
        confirm="삭제" danger onConfirm={() => remove(del)} onCancel={() => setDel(null)} />}
    </section>
  );
}
