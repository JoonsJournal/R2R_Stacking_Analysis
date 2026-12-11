// 8단계 §2-1 (U-198 ① ② ③): DB 연결 — a modal in steps, the server's place never asked nor shown. 1 서버: the country · the site
// (picked only — its address · database · account stay on the server) · the read account locked · '다음에도 이 사이트로' · the state
// band (● · round trip · last success · the site's clock · mine · the difference) · [연결] only while ● · [옵션 ≫] folded.
// 2 · 3 범위 · 받기: the range · preview · load of that site (the old ① screen's parts in this modal — the site given; the frame's
// shape for them is the next pass) · the load goes on when the modal closes (the status line's list).
import { useEffect, useMemo, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { api, setApiDataset, type Site, type SiteStatus } from '../api';
import DbLoad from '../views/DbLoad';
import { LoadModal } from '../views/LoadModal';
import { t } from '../core/terms';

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
  const [country, setCountry] = useState<string | null>(null);
  const [site, setSite] = useState<string | null>(null);
  const [again, setAgain] = useState(() => kept() != null);
  const [st, setSt] = useState<SiteStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'server' | 'range'>('server');
  const [more, setMore] = useState(false);
  useEffect(() => {
    let live = true;
    api.sites().then((r) => {
      if (!live) return;
      setSites(r.sites);
      const first = [kept(), r.default].find((x) => x && r.sites.some((s) => s.id === x)) ?? r.sites[0]?.id ?? null;
      setSite(first); setCountry(r.sites.find((s) => s.id === first)?.country ?? r.sites[0]?.country ?? null);
    }).catch((e: unknown) => { if (live) setErr(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);
  const ask = async (id: string, refresh = false) => {
    setBusy(true); setSt(null);
    try { setSt(await api.siteStatus(id, refresh)); } catch (e) { setSt({ ok: false, error: e instanceof Error ? e.message : String(e), checked_at: '', cached: false, latency_ms: null }); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (site && step === 'server') void ask(site); }, [site]); // eslint-disable-line react-hooks/exhaustive-deps -- (asked by itself when a site is picked — rc8's [연결 테스트])
  const countries = useMemo(() => [...new Set((sites ?? []).map((s) => s.country))], [sites]);
  const shown = (sites ?? []).filter((s) => !country || s.country === country);
  const cur = (sites ?? []).find((s) => s.id === site) ?? null;
  if (err) return <div className="small" data-testid="dbc-err">{err}</div>;
  if (!sites) return <div className="small" data-testid="dbc-wait">{t('baro.dbc.wait')}</div>;
  if (!sites.length) return <div className="small" data-testid="dbc-none">{t('baro.dbc.none')}</div>;
  const head = (
    <div className="row small" data-testid="dbc-steps" data-step={step} style={{ gap: 12, marginBottom: 8, color: 'var(--text-2)' }}>
      {(['server', 'range', 'load'] as const).map((k, i) => <span key={k} style={{ fontWeight: (step === 'server' ? k === 'server' : k !== 'server') ? 700 : 400, color: (step === 'server' ? k === 'server' : k !== 'server') ? 'var(--text-1)' : undefined }}>{i + 1} {t(`baro.dbc.step.${k}`)}</span>)}
    </div>);
  if (step === 'range' && site) {
    setApiDataset(root); // (the old parts read the data set the frame shows — the merge target 'this data set')
    return (
      <div data-testid="dbc" data-site={site} style={{ minWidth: 820, maxWidth: 1100 }}>
        {head}
        <div className="row small" style={{ gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <b data-testid="dbc-site-name">{cur?.name}</b><span className="muted">{cur?.country} · {cur?.tz}</span>
          <button type="button" className="core-btn t-body" data-testid="dbc-back" onClick={() => setStep('server')}>{t('baro.dbc.back')}</button>
        </div>
        <MemoryRouter initialEntries={[`/data${root ? `?dataset=${encodeURIComponent(root)}` : ''}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <DbLoad fixedSite={site} />
          <LoadModal />
        </MemoryRouter>
      </div>);
  }
  const d = cur ? ahead(cur.tz) : 0;
  return (
    <div data-testid="dbc" data-site={site ?? ''} style={{ minWidth: 560, maxWidth: 720 }}>
      {head}
      <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '8px 12px', alignItems: 'center' }}>
        <span className="t-label">{t('baro.dbc.kind')}</span><span data-testid="dbc-kind">{t('baro.dbc.kindRead')}</span>
        {countries.length > 1 && <><span className="t-label">{t('baro.dbc.country')}</span>
          <span className="row" style={{ gap: 6 }}>{countries.map((c) => <button key={c} type="button" className={`core-btn t-body${c === country ? ' on' : ''}`} aria-pressed={c === country} data-testid={`dbc-country-${c}`}
            onClick={() => { setCountry(c); const f = sites.find((s) => s.country === c); setSite(f?.id ?? null); }}>{c}</button>)}</span></>}
        <span className="t-label">{t('baro.dbc.site')}</span>
        <span className="row" style={{ gap: 6, flexWrap: 'wrap' }} role="radiogroup">{shown.map((s) => <button key={s.id} type="button" role="radio" aria-checked={s.id === site}
          className={`core-btn t-body${s.id === site ? ' on' : ''}`} data-testid={`dbc-site-${s.id}`} onClick={() => setSite(s.id)}>{s.name}</button>)}</span>
        <span className="t-label">{t('baro.dbc.auth')}</span><input className="core-input t-body" data-testid="dbc-auth" disabled value={t('baro.dbc.authRead')} readOnly />
        <span />
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" data-testid="dbc-again" checked={again} onChange={(e) => setAgain(e.target.checked)} />{t('baro.dbc.again')}</label>
      </div>
      <div data-testid="dbc-band" data-ok={st?.ok ? 1 : 0} className="small" style={{ marginTop: 12, padding: '6px 8px', border: '1px solid var(--stroke-2)', borderRadius: 6 }}>
        {busy || !st ? t('baro.dbc.checking') : cur && !cur.usable ? <span data-testid="dbc-unusable">{t('baro.dbc.unusable')}</span>
          : st.ok ? <>{'● '}{t('baro.dbc.ok', { ms: st.latency_ms ?? '—' })}{st.last_ok ? ` · ${t('baro.dbc.last', { at: st.last_ok.replace('T', ' ') })}` : ''}</>
          : <span data-testid="dbc-fail">{'● '}{t('baro.dbc.fail', { why: st.error_info?.category ?? st.error ?? '—' })}</span>}
        {cur && <div data-testid="dbc-clock" style={{ color: 'var(--text-2)' }}>{t('baro.dbc.clock', { site: clock(cur.tz), tz: cur.tz, mine: clock(myTz()), d: d === 0 ? t('baro.dbc.same') : `${d > 0 ? '+' : ''}${d} h` })}</div>}
      </div>
      <div className="row" style={{ gap: 8, marginTop: 12, justifyContent: 'flex-end', alignItems: 'center' }}>
        <button type="button" className="core-btn t-body" data-testid="dbc-more" aria-expanded={more} onClick={() => setMore((x) => !x)} style={{ marginRight: 'auto' }}>{t('baro.dbc.more')} {more ? '≪' : '≫'}</button>
        <button type="button" className="core-btn t-body" data-testid="dbc-recheck" disabled={busy || !site} onClick={() => site && void ask(site, true)}>{t('baro.dbc.recheck')}</button>
        <button type="button" className="core-btn t-body on" data-testid="dbc-go" disabled={!st?.ok || busy || !cur?.usable}
          onClick={() => { keep(again ? site : null); setStep('range'); }}>{t('baro.dbc.go')}</button>
        <button type="button" className="core-btn t-body" data-testid="dbc-cancel" onClick={closeDialog}>{t('baro.dbc.cancel')}</button>
      </div>
      {more && <div className="small" data-testid="dbc-options" style={{ marginTop: 8, color: 'var(--text-2)' }}>{t('baro.dbc.optionsNote')}</div>}
    </div>);
}
