// 8단계 §2-5 (시안 7): 조정 요약 — two tabs. ① 받을 때 한 일: the last load of the data set shown — bars used · the rows in twice ·
// layer count mismatches · NG segments · already loaded · the margin match · warnings (the load's own record — no new reckoning).
// ② 기준 조정용 수: rc8's summary as it is (RolltrendSummary — names · measured values never in it, the numbers carried by hand).
import { useEffect, useState, type ReactNode } from 'react';
import { api, setApiDataset, type LoadRecord } from '../api';
import { RolltrendSummary } from '../views/RolltrendSummary';
import { t } from '../core/terms';
import './oldParts.css';
import { LoadSay } from './LoadSay';

export function TunePanel({ root }: { root: string | null }) {
  const [tab, setTab] = useState<'load' | 'tune'>('load');
  const [rec, setRec] = useState<LoadRecord | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null), [tries, setTries] = useState(0); // (§9-2: waits and fails in the old form — a failure is not 'no record')
  useEffect(() => { let live = true; api.recentLoads(50).then((l) => { if (live) setRec(l.find((x) => x.dataset_id === root && x.source !== 'dispfix') ?? null); /* (rc9 A: a recompute is not a load) */ }).catch((e: unknown) => { if (live) setErr(e instanceof Error ? e.message : String(e)); }); return () => { live = false; }; }, [root, tries]);
  setApiDataset(root); // (rc8's summary reads the data set the frame shows)
  const row = (k: string, v: ReactNode) => (
    <tr key={k} data-key={k}><td style={{ padding: '3px 12px 3px 0', color: 'var(--text-2)' }}>{t(`baro.tune.${k}`)}</td><td style={{ textAlign: 'right' }}>{v == null ? '—' : typeof v === 'number' ? v.toLocaleString() : v}</td></tr>);
  return (
    <div className="baro-old baro-modal" data-testid="tune" style={{ width: 'min(1000px, 88cqw)', color: 'var(--text-1)' }}>
      <div className="row" role="tablist" style={{ gap: 6, marginBottom: 8 }}>
        {(['load', 'tune'] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} data-testid={`tune-tab-${k}`} className={`core-btn t-body${tab === k ? ' on' : ''}`} onClick={() => setTab(k)}>{t(`baro.tune.tab.${k}`)}</button>)}
      </div>
      {tab === 'load' ? (err ? <div data-testid="tune-err"><LoadSay err={err} label='' retry={() => { setErr(null); setRec(undefined); setTries((x) => x + 1); }} /></div> : rec === undefined ? <div className="small"><LoadSay err={null} label={t('baro.dsp.wait')} retry={() => { setRec(undefined); setTries((x) => x + 1); }} /></div> : rec === null ? <div className="small" data-testid="tune-none">{t('baro.tune.none')}</div> : (
        <div data-testid="tune-load">
          <div className="row" style={{ gap: 10, alignItems: 'center', marginBottom: 12 }}>
            <span className="small" data-testid="tune-chip" style={{ border: '1px solid var(--stroke-2)', borderRadius: 4, padding: '3px 10px' }}>{t('baro.tune.when', { at: rec.finished_at?.replace('T', ' ').slice(0, 16) ?? '—', src: rec.source === 'db' ? `DB · ${rec.site ?? ''}` : t('baro.dsp.file') })}</span>
            <span style={{ flex: 1 }} /><span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.tune.sub')}</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 12 }}>
            {([['bars', rec.n_valid_bars], ['dup', rec.n_duplicates], ['layers', rec.n_layer_mismatch], ['ng', rec.n_ng_segments]] as const).map(([k, v]) => (
              <div key={k} data-testid={`tune-card-${k}`} style={{ border: '1px solid var(--stroke-2)', borderRadius: 6, padding: '10px 12px' }}>
                <div className="small" style={{ color: 'var(--text-2)' }}>{t(`baro.tune.${k}`)}</div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{v == null ? '—' : v.toLocaleString()}</div>
              </div>))}
          </div>
          <table className="small" style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}><tbody>
            {row('already', rec.n_already_loaded)}
            {row('margin', rec.margin_check ? <span title={t('baro.tune.marginTip')}>{t('baro.tune.marginLine', { med: rec.margin_check.median_pp.toFixed(2), p95: rec.margin_check.p95_pp.toFixed(2), n: rec.margin_check.n_grade, g: rec.margin_check.grade_match == null ? '—' : `${(rec.margin_check.grade_match * 100).toFixed(1)} %`, auto: rec.margin_check.auto_bars })}</span> : null)}{row('warn', rec.n_warnings)}
          </tbody></table>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
            {(['read', 'change'] as const).map((k) => <div key={k} data-testid={`tune-help-${k}`} className="small" style={{ border: '1px solid var(--stroke-2)', borderRadius: 6, padding: '10px 12px', color: 'var(--text-2)' }}><b style={{ color: 'var(--text-1)' }}>{t(`baro.tune.help.${k}`)}</b> — {t(`baro.tune.help.${k}Text`)}</div>)}
          </div>
          {rec.warnings.length > 0 && <ul className="small" data-testid="tune-warnings" style={{ color: 'var(--text-2)' }}>{rec.warnings.slice(0, 20).map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </div>)) : <div data-testid="tune-tune"><RolltrendSummary /></div>}
      <div className="row" style={{ borderTop: '1px solid var(--stroke-1)', marginTop: 14, paddingTop: 12, justifyContent: 'flex-end' }}>
        <button type="button" className="core-btn t-body" data-testid="tune-close" style={{ height: 40, padding: '0 22px' }} onClick={() => document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click()}>{t('baro.setp.close')}</button>
      </div>
    </div>);
}
