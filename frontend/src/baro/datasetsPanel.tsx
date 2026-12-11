// 8단계 §2-3 (시안 5): 데이터 세트 — the list (name · country · site · the data's time (the site's clock) · bars · size · state) and
// its doings: [열기] the frame's one way of changing the data set (the explorer's go — sync '라') · [다시 계산] · [지우기…] (asked
// once more · the one shown cannot be removed — said why) · [다시 읽기] (scan) · [모두 다시 계산] · the disk line. The roll grouping's
// editing stays in the old ① screen until 걸음 9 (rc8 if not reached).
import { useEffect, useState } from 'react';
import { api, type DatasetInfo } from '../api';
import { t } from '../core/terms';

let go: ((root: string) => void) | null = null;
/** The explorer's own way to another data set (set where the app builds the explorer — never a second way). */
export const setRootGo = (f: (root: string) => void) => { go = f; };
export const hasGo = () => !!go;
export const goRoot = (root: string) => { go?.(root); };

const mb = (b: number | null | undefined) => (b == null ? '—' : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`);
const closeDialog = () => { document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click(); };

export function DatasetsPanel({ root }: { root: string | null }) {
  const [list, setList] = useState<DatasetInfo[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [ask, setAsk] = useState<string | null>(null); // (the data set asked about before [지우기])
  const [busy, setBusy] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => { let live = true; api.datasets().then((l) => { if (live) setList(l); }).catch((e: unknown) => { if (live) setErr(e instanceof Error ? e.message : String(e)); }); return () => { live = false; }; }, [n]);
  const run = async (key: string, f: () => Promise<unknown>, done: string) => {
    setBusy(key); setSaid(null);
    try { await f(); setSaid(done); setN((k) => k + 1); } catch (e) { setSaid(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };
  if (err) return <div className="small" data-testid="dsp-err">{err}</div>;
  if (!list) return <div className="small" data-testid="dsp-wait">{t('baro.dsp.wait')}</div>;
  const state = (d: DatasetInfo) => (d.id === root ? t('baro.dsp.st.open') : d.engine_current === false || d.needs_reload ? t('baro.dsp.st.calc') : t('baro.dsp.st.ready'));
  return (
    <div data-testid="dsp" style={{ minWidth: 880, maxWidth: 1200, color: 'var(--text-1)' }}>
      <div className="row small" style={{ gap: 8, marginBottom: 8, alignItems: 'center' }}>
        <button type="button" className="core-btn t-body" data-testid="dsp-scan" disabled={!!busy} onClick={() => void run('scan', () => api.scan(), t('baro.dsp.scanned'))}>{t('baro.dsp.scan')}</button>
        <button type="button" className="core-btn t-body" data-testid="dsp-recompute-all" disabled={!!busy} onClick={() => void run('all', () => api.recomputeAll(), t('baro.dsp.allStarted'))}>{t('baro.dsp.recomputeAll')}</button>
        {said && <span data-testid="dsp-said" style={{ color: 'var(--text-2)' }}>{said}</span>}
      </div>
      <table className="small" data-testid="dsp-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead><tr style={{ color: 'var(--text-2)', textAlign: 'left' }}>
          {['name', 'where', 'time', 'bars', 'size', 'state', ''].map((k) => <th key={k} style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-2)', fontWeight: 400 }}>{k ? t(`baro.dsp.col.${k}`) : ''}</th>)}
        </tr></thead>
        <tbody>{list.map((d) => (
          <tr key={d.id} data-testid="dsp-row" data-id={d.id} data-open={d.id === root ? 1 : 0} style={{ fontWeight: d.id === root ? 700 : 400 }}>
            <td style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-1)' }}>{d.name}</td>
            <td style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-1)' }} data-testid="dsp-where">
              {d.country ? <span style={{ border: '1px solid var(--stroke-3)', borderRadius: 3, padding: '0 4px', marginRight: 6 }}>{d.country}</span> : null}
              {d.source === 'db' ? `${d.site ?? '—'}${d.tz ? ` · ${d.tz}` : ''}` : t('baro.dsp.file')}</td>
            <td style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-1)' }}>{d.period ? `${d.period[0]} ~ ${d.period[1]}` : '—'}</td>
            <td style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-1)', textAlign: 'right' }}>{d.n_bars.toLocaleString()}</td>
            <td style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-1)', textAlign: 'right' }}>{mb(d.size_bytes)}</td>
            <td style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-1)' }} data-testid="dsp-state">{state(d)}</td>
            <td style={{ padding: '4px 8px', borderBottom: '1px solid var(--stroke-1)', whiteSpace: 'nowrap' }}>
              <button type="button" className="core-btn t-body" data-testid="dsp-open" disabled={d.id === root || !go} onClick={() => { go?.(d.id); closeDialog(); }}>{t('baro.dsp.open')}</button>{' '}
              <button type="button" className="core-btn t-body" data-testid="dsp-recompute" disabled={!!busy} onClick={() => void run(d.id, () => api.recompute(d.id), t('baro.dsp.recomputed', { name: d.name }))}>{t('baro.dsp.recompute')}</button>{' '}
              <button type="button" className="core-btn t-body" data-testid="dsp-delete" disabled={d.id === root || !!busy} title={d.id === root ? t('baro.dsp.notOpen') : undefined} onClick={() => setAsk(d.id)}>{t('baro.dsp.delete')}</button>
            </td>
          </tr>))}</tbody>
      </table>
      {ask && (() => { const d = list.find((x) => x.id === ask); return d ? (
        <div data-testid="dsp-ask" className="small" style={{ marginTop: 8, padding: 8, border: '1px solid var(--status-warn, #c90)', borderRadius: 6 }}>
          {t('baro.dsp.askDelete', { name: d.name })}{' '}
          <button type="button" className="core-btn t-body" data-testid="dsp-delete-yes" onClick={() => { setAsk(null); void run(d.id, () => api.deleteDataset(d.id), t('baro.dsp.deleted', { name: d.name })); }}>{t('baro.dsp.deleteYes')}</button>{' '}
          <button type="button" className="core-btn t-body" data-testid="dsp-delete-no" onClick={() => setAsk(null)}>{t('baro.dbc.cancel')}</button>
        </div>) : null; })()}
    </div>);
}
