import { useEffect, useRef, useState } from 'react';
import { api, type DatasetInfo } from '../api';
import { Shell } from '../components/Shell';
import { FORMAT_KO, period } from '../lib/format';
import { useUI } from '../store';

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

  return (
    <Shell crumbs={<span className="muted">① 데이터 로드 — 설비 원본(.zip / .csv) 업로드 → 9단계 처리 → 캐시</span>}>
      <section className="panel">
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
          <label className="row small"><input type="radio" checked={!newDs} onChange={() => setNewDs(false)} /> 활성 데이터셋에 추가 (포맷이 다르면 자동으로 새 데이터셋)</label>
          <label className="row small"><input type="radio" checked={newDs} onChange={() => setNewDs(true)} /> 새 데이터셋으로</label>
          <input className="select sm" style={{ width: 260 }} placeholder="데이터셋 이름 (기본: {포맷}_{날짜})" value={name}
            onChange={(e) => setName(e.target.value)} aria-label="새 데이터셋 이름" />
          <button className="btn primary" style={{ marginLeft: 'auto' }} disabled={!files.length || running || starting}
            onClick={async () => {
              setErr(null);
              setStarting(true);
              try {
                const r = await api.startLoad(files, { newDataset: newDs, name: name.trim() || undefined });
                set({ loadJob: { id: r.job_id, minimized: false } });
                setFiles([]);
              } catch (e) { setErr(String(e)); } finally { setStarting(false); }
            }}>{starting ? '업로드 중…' : '로드 시작'}</button>
        </div>
        {err && <div className="small" style={{ color: 'var(--st-warning)' }}>{err}</div>}
      </section>
      <Datasets />
    </Shell>
  );
}

function Datasets() {
  const version = useUI((s) => s.dsVersion);
  const bump = useUI((s) => s.bumpDataset);
  const [list, setList] = useState<DatasetInfo[] | null>(null);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = () => api.datasets().then(setList);
  useEffect(() => { reload(); }, [version]);
  const act = async (fn: () => Promise<unknown>) => { setBusy(true); try { await fn(); bump(); } finally { setBusy(false); } };
  return (
    <section className="panel">
      <span className="panel-title">데이터셋</span>
      <span className="panel-sub">한 데이터셋에는 한 포맷만 들어갑니다. 서버를 다시 시작하면 마지막 활성 데이터셋을 캐시에서 바로 적재합니다.</span>
      <table className="tbl">
        <thead><tr><th>이름</th><th>포맷</th><th>bar</th><th>파일</th><th>기간</th><th>갱신</th><th /></tr></thead>
        <tbody>
          {(list ?? []).map((d) => (
            <tr key={d.id} className={d.active ? 'active-row' : ''}>
              <td>
                {edit[d.id] != null ? (
                  <span className="row" style={{ gap: 4 }}>
                    <input className="select sm" value={edit[d.id]} onChange={(e) => setEdit({ ...edit, [d.id]: e.target.value })} aria-label="이름" />
                    <button className="btn sm" disabled={busy} onClick={() => act(async () => { await api.renameDataset(d.id, edit[d.id]); setEdit({}); })}>저장</button>
                  </span>
                ) : <span>{d.name}{d.active && <span className="chip" style={{ marginLeft: 6 }}>활성</span>}</span>}
              </td>
              <td>{FORMAT_KO[d.format] ?? d.format}</td><td>{d.n_bars}</td><td>{d.n_files}</td><td>{period(d.period)}</td>
              <td className="small muted">{d.updated?.replace('T', ' ')}</td>
              <td className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                {!d.active && <button className="btn sm" disabled={busy} onClick={() => act(() => api.activate(d.id))}>활성화</button>}
                <button className="btn sm" disabled={busy} onClick={() => setEdit({ [d.id]: d.name })}>이름</button>
                {confirm === d.id
                  ? <button className="btn sm danger" disabled={busy} onClick={() => act(async () => { await api.deleteDataset(d.id); setConfirm(null); })}>정말 삭제</button>
                  : <button className="btn sm" disabled={busy} onClick={() => setConfirm(d.id)}>삭제</button>}
              </td>
            </tr>
          ))}
          {list && !list.length && <tr><td colSpan={7} className="muted">데이터셋이 없습니다. 위에서 파일을 로드하세요.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}
