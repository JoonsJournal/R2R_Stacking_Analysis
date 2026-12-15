// 8단계 §2-3 (시안 S8_5): 데이터 세트 — head: the count · the size on this PC · [DB 연결…] [파일 불러오기…] [모두 다시 계산]; the list (이름 ·
// 국가 · 사이트 · 자료의 때(현지) · bar · 크기 · 상태) and on the right the one picked: its site · time zone (mine and the difference) ·
// the way it came · its numbers · [열기] (the explorer's own go — sync '라') · [더 받기…] · [다시 계산] · [이름 바꾸기] · [조정 요약] ·
// [지우기…] (asked once more · not the one shown — said why). '한 데이터 세트는 한 사이트의 자료' at the foot.
import { DispLine } from './DispLine';
import { useEffect, useState } from 'react';
import { api, type DatasetInfo, type DiskInfo, type QJob } from '../api';
import { t } from '../core/terms';
import { openPanel } from './ribbon';
import { myTz } from './whereChips';
import { DiagButton } from '../views/DatasetOps';
import { confirmShared } from '../lib/sharedSettings';
import './oldParts.css';
import { rootsChanged } from '../core/app/roots';
import RecentLoads from '../views/RecentLoads';
import { MemoryRouter } from 'react-router-dom';
import { LoadSay } from './LoadSay';
import { useUI } from '../store';

let go: ((root: string) => void) | null = null;
/** The explorer's own way to another data set (set where the app builds the explorer — never a second way). */
export const setRootGo = (f: (root: string) => void) => { go = f; };
export const hasGo = () => !!go;
export const goRoot = (root: string) => { rootsChanged(); go?.(root); }; // (a set just made: the explorer reads the list again — its name, not its id · S7-178 ②)

const C = { line: 'var(--stroke-2)', sub: 'var(--text-2)', accent: 'var(--accent, #22d3ee)' };
const mb = (b: number | null | undefined) => (b == null ? '—' : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`);
const closeDialog = () => { document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click(); };
const offH = (tz: string) => { try { const n = new Date(); return Math.round((new Date(n.toLocaleString('en-US', { timeZone: tz })).getTime() - new Date(n.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 36e5); } catch { return 0; } };
const when = (p: string[] | null) => (!p ? '—' : p[0].slice(5, 10) === p[1].slice(5, 10) ? t('baro.dsp.oneDay', { d: p[0].slice(5, 10) }) : `${p[0].slice(5, 10)} ~ ${p[1].slice(5, 10)}`);

export function DatasetsPanel({ root }: { root: string | null }) {
  const [list, setList] = useState<DatasetInfo[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [rj, setRj] = useState<{ id: string; ds: string } | null>(null); // (U-204 차례 3: a [다시 계산] running as a job)
  const [sel, setSel] = useState<string | null>(root);
  const [ask, setAsk] = useState(false);
  const [rename, setRename] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => { let live = true; api.datasets().then((l) => { if (live) { setList(l); setSel((s) => (s && l.some((d) => d.id === s) ? s : l[0]?.id ?? null)); } }).catch((e: unknown) => { if (live) setErr(e instanceof Error ? e.message : String(e)); }); return () => { live = false; }; }, [n]);
  const [disk, setDisk] = useState<DiskInfo | null>(null); // (§9-2 · C32: the disk line — free space · the DB row cache)
  useEffect(() => { let live = true; api.disk().then((x) => { if (live) setDisk(x); }).catch(() => {}); return () => { live = false; }; }, [n]);
  const run = async (f: () => Promise<unknown>, done: string) => {
    setBusy(true); setSaid(null);
    try { await f(); setSaid(done); setN((k) => k + 1); } catch (e) { setSaid(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  if (err) return <div className="small" data-testid="dsp-err"><LoadSay err={err} label="" retry={() => { setErr(null); setN((x) => x + 1); }} /></div>;
  if (!list) return <div className="small" data-testid="dsp-wait"><LoadSay err={null} label={t('baro.dsp.wait')} retry={() => setN((x) => x + 1)} /></div>;
  // (대조표 C13 · C15 · C16: '기본' · '이전 형식으로 열림' · '다시 로드 필요' — each its own word, not lumped as '계산 필요')
  const state = (d: DatasetInfo) => [d.needs_reload || d.dummy_reload ? t('baro.dsp.st.reload') : d.engine_current === false ? t('baro.dsp.st.calc') : t('baro.dsp.st.ready'),
    d.id === root ? t('baro.dsp.st.open') : null, d.default ? t('baro.dsp.st.default') : null, d.notice ? t('baro.dsp.st.old') : null].filter(Boolean).join(' · ');
  const tip = (d: DatasetInfo) => [d.default ? t('baro.dsp.tip.default') : null, d.notice ? String(d.notice) : null, d.needs_reload || d.dummy_reload ? t('baro.dsp.tip.reload') : null].filter(Boolean).join('\n') || undefined; // (C13 · C15 · C16 — the old chips' tips)
  const total = list.reduce((a, d) => a + (d.size_bytes ?? 0), 0);
  const d = list.find((x) => x.id === sel) ?? null;
  const td = { padding: '10px 10px', borderBottom: `1px solid ${C.line}` } as const;
  const diff = d?.tz ? offH(d.tz) - offH(myTz()) : 0;
  return (
    <div className="baro-old baro-modal" data-testid="dsp" style={{ width: 'min(1200px, 88cqw)', color: 'var(--text-1)' }}>
      <div className="row" style={{ padding: '4px 0 12px', gap: 10, alignItems: 'center', borderBottom: `1px solid ${C.line}`, position: 'sticky', top: 0, zIndex: 2, background: 'var(--surface-1)' }}> {/* (the head and its buttons stay when [옵션 ≫] grows the body — S7-177 §3-3) */}
        <span className="small" style={{ color: C.sub }} data-testid="dsp-count">{t('baro.dsp.count', { n: list.length, size: mb(total) })}</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="core-btn t-body on" data-testid="dsp-db" onClick={() => openPanel('db')}>{t('baro.c.data.db')}…</button>
        <button type="button" className="core-btn t-body" data-testid="dsp-file" onClick={() => openPanel('file')}>{t('baro.dsp.fileOpen')}…</button>
        <button type="button" className="core-btn t-body" data-testid="dsp-recompute-all" disabled={busy} onClick={() => void run(() => api.recomputeAll(), t('baro.dsp.allStarted'))}>{t('baro.dsp.recomputeAll')}</button>
      </div>
      {(() => { const reload = list.filter((x) => x.health?.todo === 'reload'); const need = list.filter((x) => x.health?.todo !== 'reload' && (!x.health || x.health.todo !== 'none' || !x.health.prepared)); return need.length || reload.length ? (  // (U-204 · §9-4 ①: never starts by itself · S7-188 §2-3: the ones only a new load fixes counted apart)
        <div className="row small" data-testid="dsp-align-band" style={{ gap: 10, alignItems: 'center', padding: '8px 12px', margin: '8px 0', border: '1px solid var(--accent)', borderRadius: 6 }}>
          <span style={{ flex: 1 }}>{need.length ? t('baro.al.band', { n: need.length }) : ''}{reload.length ? <span data-testid="dsp-align-reload" style={{ color: 'var(--status-warn)' }}>{need.length ? ' · ' : ''}{t('baro.al.bandReload', { n: reload.length })}</span> : null}</span>
          <button type="button" className="core-btn t-body on" data-testid="dsp-align" onClick={() => openPanel('align')}>{t('baro.al.title')}…</button>
        </div>) : null; })()}
      {disk && <div className="small" data-testid="dsp-disk" style={{ padding: '6px 0', color: disk.warn ? 'var(--status-warn)' : C.sub }} >{t('baro.dsp.disk', { free: mb(disk.free_bytes), total: mb(disk.total_bytes), pct: disk.total_bytes ? Math.round(disk.free_bytes / disk.total_bytes * 100) : 0, ds: mb(disk.datasets_bytes), cache: mb(disk.cache_bytes) })}{disk.warn ? ` — ${t('baro.dsp.diskWarn')}` : ''}{/* (S7-182 §2: the free space said once — the server sends numbers and a mark, the words are the screen's) */}</div>} {/* (its own line — with the warning it pushed the head's buttons to two rows) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 340px' }}>
        <div style={{ padding: '12px 16px 12px 0', borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column' }}>
          <table className="small" data-testid="dsp-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr style={{ color: C.sub, textAlign: 'left' }}>{['name', 'where', 'time', 'bars', 'size', 'state'].map((k) => <th key={k} style={{ ...td, fontWeight: 400 }}>{t(`baro.dsp.col.${k}`)}</th>)}</tr></thead>
            <tbody>{list.map((x) => (
              <tr key={x.id} data-testid="dsp-row" data-id={x.id} data-open={x.id === root ? 1 : 0} aria-selected={x.id === sel} onClick={() => { setSel(x.id); setAsk(false); setRename(null); }}
                style={{ cursor: 'pointer', background: x.id === sel ? 'color-mix(in srgb, var(--accent, #22d3ee) 22%, transparent)' : undefined }}>
                <td style={{ ...td, fontWeight: 700 }}>{x.name}</td>
                <td style={td} data-testid="dsp-where">{x.country ? <span style={{ border: '1px solid var(--stroke-3)', borderRadius: 3, padding: '0 4px', marginRight: 6 }}>{x.country}</span> : null}{x.source === 'db' ? x.site ?? '—' : t('baro.dsp.file')}</td>
                <td style={td}>{when(x.period)}</td>
                <td style={{ ...td, textAlign: 'right' }}>{x.n_bars.toLocaleString()}</td>
                <td style={{ ...td, textAlign: 'right' }}>{mb(x.size_bytes)}</td>
                <td style={td} data-testid="dsp-state" title={tip(x)}>{state(x)}</td>
              </tr>))}</tbody>
          </table>
          <div className="small" style={{ color: C.sub, marginTop: 16 }}>{t('baro.dsp.foot')}</div>{/* (S7-180 §4-1: list · note · folds one flow — no spacer pushing the folds down) */}
          <details data-testid="dsp-more" className="small" style={{ marginTop: 8 }}><summary style={{ cursor: 'pointer', color: C.sub }}>{t('baro.dbc.more')} ≫</summary>{/* (대조표 규칙 2: the old ① screen's own, in its form) */}
            <div style={{ color: C.sub, margin: '6px 0' }}>{t('baro.dsp.oldNote')}</div>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}><CacheClear bytes={disk?.cache_bytes ?? null} done={() => setN((x) => x + 1)} /><DiagButton /></div>
          </details>
          <details data-testid="dsp-history" className="small" style={{ marginTop: 6 }}><summary style={{ cursor: 'pointer', color: C.sub }}>{t('baro.dsp.history')}</summary>{/* (§9-2 · F60 ~ F68: the old ①'s 최근 로드 as it is) */}
            <MemoryRouter><RecentLoads plain words={{ title: t('baro.rl.title'), sub: t('baro.rl.sub'), none: t('baro.rl.none'), already: t('baro.rl.already') }} /></MemoryRouter></details>{/* (RecentLoads' failure form asks a router — the 2판 frame has none) */}
          {said && <div className="small" data-testid="dsp-said" style={{ color: C.sub, marginTop: 6 }}>{said}</div>}
        </div>
        {d && <div data-testid="dsp-side" style={{ padding: '12px 0 12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="small" style={{ color: C.sub }}>{t('baro.dsp.picked')}</span>
          {rename == null ? <b style={{ fontSize: 18 }}>{d.name}</b>
            : <div className="row" style={{ gap: 6 }}><input className="core-input t-body" data-testid="dsp-rename-input" value={rename} onChange={(e) => setRename(e.target.value)} style={{ flex: 1 }} />
              <button type="button" className="core-btn t-body" data-testid="dsp-rename-ok" disabled={!rename.trim() || busy} onClick={() => { const v = rename.trim(); setRename(null); void run(() => api.renameDataset(d.id, v), t('baro.dsp.renamed', { name: v })); }}>{t('baro.dsp.ok')}</button></div>}
          {([['site', d.source === 'db' ? `${d.country ?? '—'} · ${d.site ?? '—'}` : t('baro.dsp.file')], ['tz', d.tz ? `${d.tz}${diff ? t('baro.dsp.diff', { h: `${diff > 0 ? '+' : ''}${diff}` }) : ''}` : '—'],
            ['came', `${d.source === 'db' ? 'DB' : t('baro.dsp.file')}${d.uploads.length ? ` · ${d.uploads[d.uploads.length - 1].at.replace('T', ' ').slice(5, 16)}` : ''}`], ['bars', d.n_bars.toLocaleString()], ['size', mb(d.size_bytes)], ['time', d.period ? `${d.period[0].replace('T', ' ').slice(5, 16)} ~ ${d.period[1].replace('T', ' ').slice(5, 16)}` : '—'], // (as the list — site-local 'MM-DD HH:mm' · the whole in the tip)
            ['format', d.format || '—'], ['files', d.n_files.toLocaleString()], ['rows', d.n_rows != null ? d.n_rows.toLocaleString() : '—']] as const).map(([k, v]) => (
            <div key={k} className="row small" style={{ justifyContent: 'space-between', gap: 12 }}><span style={{ color: C.sub }}>{t(`baro.dsp.side.${k}`)}</span><span style={{ textAlign: 'right' }} title={k === 'time' && d.period ? `${d.period[0].replace('T', ' ')} ~ ${d.period[1].replace('T', ' ')} (${d.tz ? `${t('baro.where.local')} ${d.tz}` : t('baro.dsp.file')})` : undefined}>{v}</span></div>))}
          <button type="button" className="core-btn t-body on" data-testid="dsp-open" style={{ height: 40, marginTop: 8 }} disabled={d.id === root || !go} title={d.id === root ? t('baro.dsp.st.open') : undefined} onClick={() => { go?.(d.id); closeDialog(); }}>{t('baro.dsp.open')}</button>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button type="button" className="core-btn t-body" data-testid="dsp-more-load" onClick={() => openPanel(d.source === 'db' ? 'db' : 'file', d.id)}>{t('baro.dsp.more')}…</button>
            <button type="button" className="core-btn t-body" data-testid="dsp-recompute" disabled={busy} onClick={() => void api.recomputeJob(d.id).then((r) => setRj({ id: r.job_id, ds: d.id })).catch((e: unknown) => setSaid(e instanceof Error ? e.message : String(e)))}>{t('baro.dsp.recompute')}</button>
            {d.source === 'db' && <button type="button" className="core-btn t-body" data-testid="dsp-rebuild" disabled={busy} title={t('baro.dsp.rebuildTip')}
              onClick={() => void api.rebuild(d.id).then((r) => { useUI.getState().set({ loadJob: { id: r.job_id, minimized: false } }); openPanel('progress', d.id); }).catch((e: unknown) => setSaid(e instanceof Error ? e.message : String(e)))}>{t('baro.dsp.rebuild')}</button>}
            {rj && rj.ds === d.id && <RecomputeProgress id={rj.id} done={() => { setN((x) => x + 1); }} />}
            <button type="button" className="core-btn t-body" data-testid="dsp-rename" onClick={() => setRename(d.name)}>{t('baro.dsp.rename')}</button>
            <button type="button" className="core-btn t-body" data-testid="dsp-tune" onClick={() => openPanel('tune', d.id)}>{t('baro.c.tool.tune')}</button>
          </div>
          <DispLine root={d.id} testid="dsp-disp" />{/* (rc9 A: the same [다시 셈 ▸] — shown only when an equipment lost its displacement table) */}
          {d.id === root && <Unused ds={d.id} />}
          <span style={{ flex: 1 }} />
          {ask ? <div data-testid="dsp-ask" className="small" style={{ padding: 8, border: '1px solid var(--status-warn, #c90)', borderRadius: 6 }}>
            {t('baro.dsp.askDelete', { name: d.name })}{' '}
            <button type="button" className="core-btn t-body" data-testid="dsp-delete-yes" onClick={() => { setAsk(false); void run(() => api.deleteDataset(d.id), t('baro.dsp.deleted', { name: d.name })); }}>{t('baro.dsp.deleteYes')}</button>{' '}
            <button type="button" className="core-btn t-body" data-testid="dsp-delete-no" onClick={() => setAsk(false)}>{t('baro.dbc.cancel')}</button></div>
            : <button type="button" className="core-btn t-body" data-testid="dsp-delete" style={{ height: 40, color: 'var(--status-crit)', borderColor: 'var(--status-crit)' }} disabled={d.id === root || busy}
              title={d.id === root ? t('baro.dsp.notOpen') : undefined} onClick={() => setAsk(true)}>{t('baro.dsp.delete')}</button>}
        </div>}
      </div>
    </div>);
}

/** 대조표 D33 ~ D35: the calculation files no key of today uses (the data set shown) — [계산 파일 정리]. */
function Unused({ ds }: { ds: string }) {
  const [u, setU] = useState<{ n: number; bytes: number; by?: { rolltrend: number; whatif: number; cause?: number }; keep_whatif?: number } | null>(null);
  const [busy, setBusy] = useState(false); // (재대조 D34: one press — the clean runs once)
  const [said, setSaid] = useState<string | null>(null);
  const [k, setK] = useState(0);
  useEffect(() => { let live = true; api.unusedFiles(ds).then((x) => { if (live) setU(x); }).catch(() => { if (live) setU(null); }); return () => { live = false; }; }, [ds, k]);
  if (!u) return null;
  return (
    <div className="row small" data-testid="dsp-unused" style={{ gap: 8, alignItems: 'center', marginTop: 6 }}>
      <span style={{ color: C.sub }}>{t('baro.dsp.unused', { n: u.n.toLocaleString(), size: mb(u.bytes) })}{u.by ? ` ${t('baro.dsp.unusedBy', { r: u.by.rolltrend.toLocaleString(), w: u.by.whatif.toLocaleString(), keep: u.keep_whatif ?? 0, c: (u.by.cause ?? 0).toLocaleString() })}` : ''}</span>
      <button type="button" className="core-btn t-body" data-testid="tidy-go" disabled={!u.n || busy} onClick={() => { setBusy(true); void api.unusedClean(ds).finally(() => setBusy(false)).then((r) => { setSaid(`${t('baro.dsp.unusedDone', { n: r.n, size: mb(r.bytes) })}${r.failed ? ` · ${t('baro.dsp.unusedFailed', { n: r.failed })}` : ''}`); setK((x) => x + 1); }).catch((e: unknown) => setSaid(e instanceof Error ? e.message : String(e))); }}>계산 파일 정리</button>
      {said && <span>{said}</span>}
    </div>);
}

/** 대조표 C33 · C34: the server's file cache of every site — cleared after a question (for everyone; no folder named). */
function CacheClear({ bytes, done }: { bytes: number | null; done: () => void }) {  // (재대조 C33: off when empty · the size in the question · the disk line asked again after)
  const [said, setSaid] = useState<string | null>(null);
  return <>
    <button type="button" className="core-btn t-body" data-testid="dsp-cache-clear" disabled={bytes === 0} onClick={() => void confirmShared(t('baro.dsp.cache'), `${t('baro.dsp.cacheNow')}${bytes ? ` · ${mb(bytes)}` : ''}`, t('baro.dsp.cacheEmpty'), t('baro.dsp.cacheEffect')).then((ok) => { if (ok) void api.clearCache().then((r) => (done(), setSaid(t('baro.dsp.cacheDone', { size: mb(r.cleared_bytes) })))).catch((e: unknown) => setSaid(e instanceof Error ? e.message : String(e))); })}>{t('baro.dsp.cache')}</button>
    {said && <span data-testid="dsp-cache-said">{said}</span>}</>;
}


/** U-204 차례 3 · S7-181e §2 ④: a recompute job's stages · bar · the time passed and left, always beside the bar. */
function RecomputeProgress({ id, done }: { id: string; done: () => void }) {
  const [j, setJ] = useState<QJob | null>(null);
  useEffect(() => {
    let live = true, h = 0;
    const ask = () => void api.qJob(id, 'dsp').then((x) => { if (!live) return; setJ(x); if (['running', 'queued'].includes(x.status)) h = window.setTimeout(ask, 1000); else if (x.status === 'done') done(); })
      .catch(() => { if (live) h = window.setTimeout(ask, 2000); });
    ask();
    return () => { live = false; window.clearTimeout(h); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!j) return null;
  const sec = (x: number | null | undefined) => (x == null ? '—' : x >= 60 ? `${Math.floor(x / 60)}분 ${Math.round(x % 60)}초` : `${Math.max(0, Math.round(x))}초`);
  return (
    <div className="small" data-testid="dsp-recompute-progress" data-status={j.status} style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
      <div style={{ height: 8, border: `1px solid ${C.line}`, borderRadius: 4, overflow: 'hidden' }}><div style={{ width: `${Math.round((j.status === 'done' ? 1 : j.fraction) * 100)}%`, height: '100%', background: j.status === 'failed' ? 'var(--status-warn)' : C.accent }} /></div>
      <div className="row" style={{ justifyContent: 'space-between', color: C.sub }}><span>{t('baro.dbs.passed', { d: sec(j.elapsedS) })}</span><span>{j.status === 'running' && j.etaS != null ? t('baro.dbs.left', { d: sec(j.etaS) }) : ''}</span></div>
      <div style={{ color: C.sub }}>{j.stages.map((x) => `${x.state === 'done' ? '✓' : x.state === 'running' ? '▸' : '·'} ${x.label}${x.state === 'running' && x.total ? ` ${x.n ?? 0} / ${x.total}` : ''}`).join('  ')}</div>
      {j.status === 'done' && <span data-testid="dsp-recompute-done">{t('baro.dsp.recomputedJob')}</span>}
      {j.status === 'failed' && <span style={{ color: 'var(--status-warn)' }}>{j.error}</span>}
    </div>);
}
