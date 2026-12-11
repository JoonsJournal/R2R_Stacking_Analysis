// 8단계 §4 (U-198 ③ · 시안 S8_8): where the viewer is and where the data shown is from — two chips on the title line: '내 위치 한국 ·
// 10:12' · '[CN] 자료 중국 · 천진 · 현지 09:12'. Mine: the browser's time zone read as a country (no location permission — U-96);
// the data's: the data set's country · site · time zone (a file data set or an older one: '—'). ISO two letters in a frame (no flags).
// A chip pressed: the panel (내 위치 · 지금 연 자료 · [다른 사이트에 연결…] [언어와 지역…]). A data set of another country opened
// for the first time: said once (with the hours between) — `anda.baro.where.told.<country>`.
import { useEffect, useRef, useState } from 'react';
import { api, type DatasetInfo } from '../api';
import { t } from '../core/terms';
import { openPanel } from './ribbon';

const TZ_COUNTRY: Record<string, string> = { 'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Asia/Chongqing': 'CN', 'Asia/Harbin': 'CN', 'Asia/Manila': 'PH' };
export const myTz = (): string => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const offsetH = (tz: string): number => { try { const now = new Date(); return Math.round((new Date(now.toLocaleString('en-US', { timeZone: tz })).getTime() - new Date(now.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 36e5); } catch { return 0; } };
const clock = (tz: string) => { try { return new Date().toLocaleTimeString('ko-KR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }); } catch { return '—'; } };
/** The viewer's country from the browser's clock (the settings may say otherwise — `anda.baro.where`). */
export const WHERE_EVENT = 'anda-baro-where'; // (the settings' 내 위치 changed — the chips read it again at once)
export function myCountry(): string {
  try { const s = localStorage.getItem('anda.baro.where'); if (s) return s; } catch { /* the browser's own */ }
  const tz = myTz(), c = TZ_COUNTRY[tz];
  if (c) return c;
  const h = offsetH(tz);
  return `UTC${h >= 0 ? '+' : ''}${h}`;
}
export const countryName = (c: string | null | undefined) => { if (!c) return '—'; const k = `baro.where.c.${c}`, w = t(k); return w.includes(k) ? c : w; }; // (a missing word comes back as the key — '‹key›' — then the code itself)
const told = (c: string) => { try { return localStorage.getItem(`anda.baro.where.told.${c}`) === '1'; } catch { return true; } };
const tell = (c: string) => { try { localStorage.setItem(`anda.baro.where.told.${c}`, '1'); } catch { /* */ } };
const box = { border: '1px solid var(--stroke-2)', borderRadius: 4, padding: '3px 10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220, minWidth: 0, flex: '0 1 auto', background: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' } as const;
const two = { border: '1px solid var(--stroke-3)', borderRadius: 3, padding: '0 4px', fontWeight: 600 } as const;

export function WhereChips({ root }: { root: string | null }) {
  const [ds, setDs] = useState<DatasetInfo | null>(null);
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { let live = true; api.datasets().then((l) => { if (live) setDs(l.find((d) => d.id === root) ?? null); }).catch(() => {}); return () => { live = false; }; }, [root]);
  useEffect(() => {
    const h = window.setInterval(() => tick((x) => x + 1), 60000); // (the clocks once a minute)
    const now = () => tick((x) => x + 1);
    window.addEventListener(WHERE_EVENT, now);
    return () => { window.clearInterval(h); window.removeEventListener(WHERE_EVENT, now); };
  }, []);
  const box0 = useRef<HTMLSpanElement>(null);
  useEffect(() => { // (S7-177 §3-5: the panel goes with a click outside — and, on the chips themselves, Esc or any other key ('?' among them: the frame's one key map still gets it))
    if (!open) return;
    const out = (e: PointerEvent) => { if (!box0.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', out, true);
    return () => { document.removeEventListener('pointerdown', out, true); };
  }, [open]);
  const me = myCountry(), there = ds?.country ?? null, tz = ds?.tz ?? null;
  const d = tz ? offsetH(tz) - offsetH(myTz()) : 0;
  const notice = !!there && there !== me && !told(there);
  return (
    <span ref={box0} onKeyDown={(e) => { if (open && !['Tab', 'Shift', 'Enter', ' '].includes(e.key)) setOpen(false); }} onBlur={(e) => { if (!box0.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }} className="row t-label" data-testid="where" data-me={me} data-there={there ?? ''} style={{ gap: 8, alignItems: 'center', marginRight: 12, position: 'relative', flexWrap: 'nowrap', minWidth: 0, flex: '0 1 auto' }}>
      <button type="button" style={box} data-testid="where-me-chip" title={`${t('baro.where.me')} ${countryName(me)} · ${t('baro.where.meTip', { tz: myTz() })}`} onClick={() => setOpen((x) => !x)}>
        <span data-testid="where-me">{me}</span> · {clock(myTz())}</button>
      <button type="button" style={{ ...box, borderColor: there ? 'var(--accent, #22d3ee)' : undefined }} data-testid="where-there-chip" title={tz ? `${countryName(there)}${ds?.site ? ` · ${ds.site}` : ''} · ${t('baro.where.local')} ${clock(tz)} — ${t('baro.where.thereTip', { tz })}` : t('baro.where.none')} onClick={() => setOpen((x) => !x)}>
        <span style={two} data-testid="where-there">{there ?? '—'}</span> {t('baro.where.there')}
        {tz && there !== me && d !== 0 ? <span data-testid="where-diff"> ({d > 0 ? '+' : ''}{d} h)</span> : null}</button>
      {(open || notice) && <div data-testid={open ? 'where-panel' : 'where-notice'} style={{ position: 'absolute', top: '100%', right: 0, zIndex: 50, marginTop: 6, width: 340, padding: 12, borderRadius: 8, background: 'var(--surface-2)', border: `1px solid ${notice && !open ? 'var(--accent, #22d3ee)' : 'var(--stroke-2)'}`, color: 'var(--text-1)', boxShadow: '0 12px 30px rgba(0,0,0,.35)' }}>
        {!open ? <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <span className="small">{t('baro.where.noticeText', { c: countryName(there), site: ds?.site ?? '', h: `${d > 0 ? '+' : ''}${d}` })}</span>
          <button type="button" className="core-btn t-body" data-testid="where-notice-ok" onClick={() => { tell(there!); tick((x) => x + 1); }}>{t('baro.where.ok')}</button></div> : <>
          {([['me', `${countryName(me)} · ${myTz()} · ${clock(myTz())}`], ['there', there ? `${countryName(there)} · ${ds?.site ?? '—'} · ${tz ?? '—'} · ${tz ? clock(tz) : '—'}` : t('baro.where.none')]] as const).map(([k, v]) => (
            <div key={k} className="row small" style={{ justifyContent: 'space-between', gap: 10, padding: '3px 0' }}><span style={{ color: 'var(--text-2)' }}>{t(`baro.where.row.${k}`)}</span><span>{v}</span></div>))}
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <button type="button" className="core-btn t-body" data-testid="where-go-db" style={{ flex: 1 }} onClick={() => { setOpen(false); openPanel('db'); }}>{t('baro.where.goDb')}…</button>
            <button type="button" className="core-btn t-body" data-testid="where-go-set" style={{ flex: 1 }} onClick={() => { setOpen(false); openPanel('settings'); }}>{t('baro.setp.region')}…</button>
          </div></>}
      </div>}
    </span>);
}
