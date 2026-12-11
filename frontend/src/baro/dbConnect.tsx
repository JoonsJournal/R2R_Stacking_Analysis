// 8단계 §2-1 (U-198 ① ② ③): DB 연결 — a modal in steps, the server's place never asked nor shown. 1 서버: the country · the site
// (picked only — its address · database · account stay on the server) · the read account locked · '다음에도 이 사이트로' · the state
// band (● · round trip · last success · the site's clock · mine · the difference) · [연결] only while ● · [옵션 ≫] folded.
// 2 · 3 범위 · 받기: the range · preview · load of that site (the old ① screen's parts in this modal — the site given; the frame's
// shape for them is the next pass) · the load goes on when the modal closes (the status line's list).
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, setApiDataset, type Site, type SiteStatus } from '../api';
import { DbProgress, DbRange } from './dbSteps';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useUI } from '../store';
import { t } from '../core/terms';
import './oldParts.css';
import { Icon } from '../core/frame';
import { openPanel } from './ribbon';
import { countryName } from './whereChips';
import { LoadSay } from './LoadSay';

const KEEP = 'anda.baro.db.site'; // ('다음에도 이 사이트로' — this browser's)
const kept = (): string | null => { try { return localStorage.getItem(KEEP); } catch { return null; } };
const keep = (id: string | null) => { try { if (id) localStorage.setItem(KEEP, id); else localStorage.removeItem(KEEP); } catch { /* the browser's own */ } };
const myTz = (): string => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const clock = (tz: string) => { try { return new Date().toLocaleTimeString('ko-KR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }); } catch { return '—'; } };
/** Hours the site's clock is ahead of mine (the three countries have no daylight time — §4). */
const ahead = (tz: string): number => { try { const now = new Date(); const at = (z: string) => new Date(now.toLocaleString('en-US', { timeZone: z })).getTime(); return Math.round((at(tz) - at(myTz())) / 36e5); } catch { return 0; } };
/** Close the core dialog this body sits in (its own [×] — the frame's one way out, Esc the same). */
const closeDialog = () => { document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click(); };

export function DbConnect({ root }: { root: string | null }) {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tries, setTries] = useState(0); // ([다시 시도] — §9-2: step 1 waits and fails in the old screens' form)
  const [country, setCountry] = useState<string | null>(null);
  const [site, setSite] = useState<string | null>(null);
  const [again, setAgain] = useState(() => kept() != null);
  const [st, setSt] = useState<SiteStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'server' | 'range' | 'load'>('server');
  const settings = useOldSettings(); // (steps 2 · 3 read the analysis settings — the roll split · the lag; the 2판 frame reads them here · gate s8b1211e: they threw and closed the modal)
  const job = useUI((x) => x.loadJob);
  const jobAt = useRef<string | null>(job?.id ?? null);
  useEffect(() => { if (job && job.id !== jobAt.current) { jobAt.current = job.id; setStep('load'); } }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- (a load started in step 2 → step 3)
  const [more, setMore] = useState(false);
  const fill = useUI((s) => s.formFill); // (§9-2 F25: [범위 나누기] while a load waits fills the range form — the modal goes back to step 2 for it)
  useEffect(() => { if (fill && site) setStep('range'); }, [fill]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true;
    api.sites().then((r) => {
      if (!live) return;
      setSites(r.sites);
      const first = [kept(), r.default].find((x) => x && r.sites.some((s) => s.id === x)) ?? r.sites[0]?.id ?? null;
      setSite(first); setCountry(r.sites.find((s) => s.id === first)?.country ?? r.sites[0]?.country ?? null);
    }).catch((e: unknown) => { if (live) setErr(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [tries]);
  const ask = async (id: string, refresh = false) => {
    setBusy(true); setSt(null);
    try { setSt(await api.siteStatus(id, refresh)); } catch (e) { setSt({ ok: false, error: e instanceof Error ? e.message : String(e), checked_at: '', cached: false, latency_ms: null }); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (site && step === 'server') void ask(site); }, [site]); // eslint-disable-line react-hooks/exhaustive-deps -- (asked by itself when a site is picked — rc8's [연결 테스트])
  const countries = useMemo(() => [...new Set((sites ?? []).map((s) => s.country))], [sites]);
  const shown = (sites ?? []).filter((s) => !country || s.country === country);
  const cur = (sites ?? []).find((s) => s.id === site) ?? null;
  if (err) return <div className="small" data-testid="dbc-err"><LoadSay err={err} label='' retry={() => { setErr(null); setTries((x) => x + 1); }} ways={<><button type="button" className="core-btn t-body" data-testid="load-say-way" onClick={() => openPanel('datasets')}>{t('baro.load.toDatasets')}</button>
          <button type="button" className="core-btn t-body" data-testid="load-say-explorer" onClick={() => { closeDialog(); window.setTimeout(() => document.querySelector<HTMLInputElement>('.core-explorer input')?.focus(), 0); }}>{t('baro.load.toExplorer')}</button></>} /></div>;
  if (!sites) return <div className="small" data-testid="dbc-wait"><LoadSay err={null} label={t('baro.dbc.wait')} retry={() => setTries((x) => x + 1)} /></div>;
  if (!sites.length) return <div className="small" data-testid="dbc-none">{t('baro.dbc.none')}</div>;
  const head = (
    <div className="row small" data-testid="dbc-steps" data-step={step} style={{ gap: 12, marginBottom: 8, color: 'var(--text-2)' }}>
      {(['server', 'range', 'load'] as const).map((k, i) => <span key={k} style={{ fontWeight: (step === 'server' ? k === 'server' : k !== 'server') ? 700 : 400, color: (step === 'server' ? k === 'server' : k !== 'server') ? 'var(--text-1)' : undefined }}>{i + 1} {t(`baro.dbc.step.${k}`)}</span>)}
    </div>);
  if (step !== 'server' && site && cur) {
    setApiDataset(root); // (the merge target 'this data set' — the frame's)
    const top = (title: string, sub: string, steps = true) => (
      <div className="row" data-testid="dbc-steps" data-step={step} style={{ padding: '14px 20px', gap: 12, alignItems: 'center' }}>
        <b style={{ fontSize: 18 }}>{title}</b>
        {sub ? <span className="small" style={{ color: 'var(--text-2)' }}>{sub}</span> : <>
          <span className="small" data-testid="dbc-site-name" style={{ border: '1px solid var(--stroke-2)', borderRadius: 4, padding: '4px 10px' }}>{cur.name}</span>
          <span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.dbs.clocks', { site: clock(cur.tz), mine: clock(myTz()) })}</span></>}
        <span style={{ flex: 1 }} />
        {steps && <span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.dbc.step.server')} ✓ · <b style={{ color: step === 'range' ? 'var(--accent)' : undefined }}>{t('baro.dbc.step.range')}</b> · <b style={{ color: step === 'load' ? 'var(--accent)' : undefined }}>{t('baro.dbc.step.load')}</b></span>}
      </div>);
    return (
      <div className="baro-old baro-modal" data-own-head="" data-testid="dbc" data-site={site}>
        {settings.k !== 'ready' ? <SettingsSay st={settings} retry={() => askSettings()} />
          : step === 'range' ? <DbRange site={site} back={() => setStep('server')} close={closeDialog} head={top(t('baro.dbs.rangeTitle'), '')} />
          : <DbProgress close={closeDialog} again={() => setStep('range')} head={(title, sub) => top(title, sub || `${cur.name}`, false)} />}
      </div>);
  }
  const d = cur ? ahead(cur.tz) : 0;
  return (
    <div className="baro-old baro-modal" data-own-head="" data-testid="dbc" data-site={site ?? ''} style={{ minWidth: 560, maxWidth: 720 }}>
      <div className="row" data-testid="dbc-title" style={{ gap: 14, alignItems: 'center', paddingBottom: 12, marginBottom: 12, borderBottom: '1px solid var(--stroke-1)' }}>
        <span style={{ color: 'var(--accent)' }}><Icon name="a-dbin" size={32} /></span>
        <span><span className="small" style={{ color: 'var(--text-2)', display: 'block' }}>{t('baro.app')}</span><b style={{ fontSize: 20 }}>{t('baro.dbc.title')}</b></span>
        <span style={{ flex: 1 }} />{head}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '10px 12px', alignItems: 'center' }}>
        <span className="t-label">{t('baro.dbc.kind')}</span><span data-testid="dbc-kind">{t('baro.dbc.kindRead')}</span>
        {countries.length > 1 && <><span className="t-label">{t('baro.dbc.country')}</span>
          <span className="row" style={{ gap: 6 }}>{countries.map((c) => <button key={c} type="button" className={`core-btn t-body${c === country ? ' on' : ''}`} aria-pressed={c === country} data-testid={`dbc-country-${c}`}
            onClick={() => { setCountry(c); const f = sites.find((s) => s.country === c); setSite(f?.id ?? null); }}>{countryName(c)}</button>)}</span></>}
        <span className="t-label">{t('baro.dbc.site')}</span>
        <span className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="radiogroup">{shown.map((s) => <button key={s.id} type="button" role="radio" aria-checked={s.id === site}
          className={`core-btn t-body${s.id === site ? ' on' : ''}`} data-testid={`dbc-site-${s.id}`} onClick={() => setSite(s.id)}>{s.name}</button>)}</span>
        <span className="t-label">{t('baro.dbc.auth')}</span><input className="core-input t-body" data-testid="dbc-auth" disabled value={t('baro.dbc.authRead')} readOnly />
        <span /><span className="small" data-testid="dbc-hidden" style={{ color: 'var(--text-2)' }}>{t('baro.dbc.hidden')}</span>
        <span />
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" data-testid="dbc-again" checked={again} onChange={(e) => setAgain(e.target.checked)} />{t('baro.dbc.again')}</label>
      </div>
      <div data-testid="dbc-band" data-ok={st?.ok ? 1 : 0} className="small" style={{ marginTop: 12, padding: '6px 8px', border: '1px solid var(--stroke-2)', borderRadius: 6 }}>
        {busy || !st ? t('baro.dbc.checking') : cur && !cur.usable ? <span data-testid="dbc-unusable">{t('baro.dbc.unusable')}</span>
          : st.ok ? <>{'● '}{t('baro.dbc.ok', { ms: st.latency_ms ?? '—' })}{st.last_ok ? ` · ${t('baro.dbc.last', { at: st.last_ok.replace('T', ' ') })}` : ''}</>
          : <span data-testid="dbc-fail">{'● '}{t('baro.dbc.fail', { why: st.error_info?.category ?? st.error ?? '—' })}</span>}
        {cur && <div data-testid="dbc-clock" style={{ color: 'var(--text-2)' }}>{t('baro.dbc.clock', { site: clock(cur.tz), tz: cur.tz, mine: clock(myTz()), d: d === 0 ? t('baro.dbc.same') : `${d > 0 ? '+' : ''}${d} h` })}</div>}
      </div>
      <div className="row" style={{ gap: 8, marginTop: 12, alignItems: 'center' }}>
        <button type="button" className="core-btn t-body on" data-testid="dbc-go" disabled={!st?.ok || busy || !cur?.usable} style={{ height: 40, padding: '0 28px' }}
          onClick={() => { keep(again ? site : null); setStep('range'); }}>{t('baro.dbc.go')}</button>
        <button type="button" className="core-btn t-body" data-testid="dbc-cancel" style={{ height: 40, padding: '0 20px' }} onClick={closeDialog}>{t('baro.dbc.cancel')}</button>
        <button type="button" className="core-btn t-body" data-testid="dbc-help" style={{ height: 40, padding: '0 20px' }} onClick={() => openPanel('keys')}>{t('baro.dbc.help')}</button>
        <span style={{ flex: 1 }} />
        <button type="button" className="core-btn t-body" data-testid="dbc-more" aria-expanded={more} style={{ height: 40 }} onClick={() => setMore((x) => !x)}>{t('baro.dbc.more')} {more ? '≪' : '≫'}</button>
      </div>
      {more && <div className="row small" data-testid="dbc-options" style={{ marginTop: 8, gap: 10, alignItems: 'center', color: 'var(--text-2)' }}>
        <button type="button" className="core-btn t-body" data-testid="dbc-recheck" disabled={busy || !site} onClick={() => site && void ask(site, true)}>{t('baro.dbc.recheck')}</button>
        <span>{t('baro.dbc.optionsNote')}</span></div>}
    </div>);
}
