// The file load (rc8 ① — '파일로 로드') as a part: the old ① screen's fold and the 2판 frame's file modal (8단계 §2-2) draw the same one.
import { useRef, useState } from 'react';
import { api, useDatasetId } from '../api';
import { useUI } from '../store';

export interface Picked { file: File; path: string }

export const kindOf = (p: string) => (/\.zip$/i.test(p) ? 'zip' : /\.csv$/i.test(p) ? 'csv' : '기타');
export const mb = (n: number) => `${(n / 1e6).toFixed(n > 1e7 ? 0 : 1)} MB`;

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

/** The file load's state and doings — one behaviour, two looks (the old ① fold · the 2판 modal in 시안 S8_4). */
export function useFileLoad() {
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

  const start = async (site?: string | null) => {
    setErr(null);
    setStarting(true);
    try {
      const r = await api.startLoad(files, { newDataset: newDs || !current, name: name.trim() || undefined, dataset: current, site: site ?? null }); // (rc9: the 2판 modal gives the data's site)
      set({ loadJob: { id: r.job_id, minimized: false } });
      setFiles([]);
    } catch (e) { setErr(String(e)); } finally { setStarting(false); }
  };
  return { files, setFiles, over, setOver, newDs, setNewDs, name, setName, err, starting, current, fileInput, dirInput, add, onDrop, total, counts, running, start };
}

export function FileLoad() {
  const { files, setFiles, over, setOver, newDs, setNewDs, name, setName, err, starting, current, fileInput, dirInput, add, onDrop, total, counts, running, start } = useFileLoad();
  return (
    <>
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
          onClick={() => void start()}>{starting ? '업로드 중…' : '로드 시작'}</button>
      </div>
      {err && <div className="small" style={{ color: 'var(--st-warning)' }}>{err}</div>}
    </>
  );
}
