// 8단계 §2-5 (시안 7): 조정 요약 — two tabs. ① 받을 때 한 일: the last load of the data set shown — bars used · the rows in twice ·
// layer count mismatches · NG segments · already loaded · the margin match · warnings (the load's own record — no new reckoning).
// ② 기준 조정용 수: rc8's summary as it is (RolltrendSummary — names · measured values never in it, the numbers carried by hand).
import { useEffect, useState } from 'react';
import { api, setApiDataset, type LoadRecord } from '../api';
import { RolltrendSummary } from '../views/RolltrendSummary';
import { t } from '../core/terms';

export function TunePanel({ root }: { root: string | null }) {
  const [tab, setTab] = useState<'load' | 'tune'>('load');
  const [rec, setRec] = useState<LoadRecord | null | undefined>(undefined);
  useEffect(() => { let live = true; api.recentLoads(50).then((l) => { if (live) setRec(l.find((x) => x.dataset_id === root) ?? null); }).catch(() => { if (live) setRec(null); }); return () => { live = false; }; }, [root]);
  setApiDataset(root); // (rc8's summary reads the data set the frame shows)
  const row = (k: string, v: number | string | null | undefined) => (
    <tr key={k} data-key={k}><td style={{ padding: '3px 12px 3px 0', color: 'var(--text-2)' }}>{t(`baro.tune.${k}`)}</td><td style={{ textAlign: 'right' }}>{v == null ? '—' : typeof v === 'number' ? v.toLocaleString() : v}</td></tr>);
  return (
    <div data-testid="tune" style={{ minWidth: 720, maxWidth: 1100, color: 'var(--text-1)' }}>
      <div className="row" role="tablist" style={{ gap: 6, marginBottom: 8 }}>
        {(['load', 'tune'] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={`tune-tab-${k}`} className={`core-btn t-body${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{t(`baro.tune.tab.${k}`)}</button>)}
      </div>
      {tab === 'load' ? (rec === undefined ? <div className="small">{t('baro.dsp.wait')}</div> : rec === null ? <div className="small" data-testid="tune-none">{t('baro.tune.none')}</div> : (
        <div data-testid="tune-load">
          <div className="small" style={{ color: 'var(--text-2)', marginBottom: 6 }}>{t('baro.tune.when', { at: rec.finished_at?.replace('T', ' ') ?? '—', src: rec.source === 'db' ? `DB · ${rec.site ?? ''}` : t('baro.dsp.file') })}</div>
          <table className="small"><tbody>
            {row('bars', rec.n_valid_bars)}{row('dup', rec.n_duplicates)}{row('layers', rec.n_layer_mismatch)}{row('ng', rec.n_ng_segments)}{row('already', rec.n_already_loaded)}
            {row('margin', rec.margin_check ? t('baro.tune.marginLine', { med: rec.margin_check.median_pp.toFixed(2), p95: rec.margin_check.p95_pp.toFixed(2), g: rec.margin_check.grade_match == null ? '—' : `${Math.round(rec.margin_check.grade_match * 100)} %`, auto: rec.margin_check.auto_bars }) : null)}{row('warn', rec.n_warnings)}
          </tbody></table>
          {rec.warnings.length > 0 && <ul className="small" data-testid="tune-warnings" style={{ color: 'var(--text-2)' }}>{rec.warnings.slice(0, 20).map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </div>)) : <div data-testid="tune-tune"><RolltrendSummary /></div>}
    </div>);
}
