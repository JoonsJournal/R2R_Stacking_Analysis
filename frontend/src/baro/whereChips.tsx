// 8단계 §4 (U-198 ③): where the viewer is and where the data shown is from — two chips on the title line. Mine: the browser's time
// zone read as a country (Asia/Seoul → KR · Asia/Shanghai → CN · Asia/Manila → PH · else 'UTC±n') — no location permission asked
// (U-96); the data's: the data set's country · time zone (a file data set or an older one: '—'). ISO two letters in a frame, no
// flags (small · dark). A different country: the chip says the hours between.
import { useEffect, useState } from 'react';
import { api, type DatasetInfo } from '../api';
import { t } from '../core/terms';

const TZ_COUNTRY: Record<string, string> = { 'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Asia/Chongqing': 'CN', 'Asia/Harbin': 'CN', 'Asia/Manila': 'PH' };
export const myTz = (): string => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const offsetH = (tz: string): number => { try { const now = new Date(); return Math.round((new Date(now.toLocaleString('en-US', { timeZone: tz })).getTime() - new Date(now.toLocaleString('en-US', { timeZone: 'UTC' })).getTime()) / 36e5); } catch { return 0; } };
/** The viewer's country from the browser's clock (the settings may say otherwise — `anda.baro.where`). */
export function myCountry(): string {
  try { const s = localStorage.getItem('anda.baro.where'); if (s) return s; } catch { /* the browser's own */ }
  const tz = myTz(), c = TZ_COUNTRY[tz];
  if (c) return c;
  const h = offsetH(tz);
  return `UTC${h >= 0 ? '+' : ''}${h}`;
}
const chip = { border: '1px solid var(--stroke-3)', borderRadius: 3, padding: '0 4px', fontWeight: 600 } as const;

export function WhereChips({ root }: { root: string | null }) {
  const [ds, setDs] = useState<DatasetInfo | null>(null);
  useEffect(() => { let live = true; api.datasets().then((l) => { if (live) setDs(l.find((d) => d.id === root) ?? null); }).catch(() => {}); return () => { live = false; }; }, [root]);
  const me = myCountry(), there = ds?.country ?? null, tz = ds?.tz ?? null;
  const d = tz ? offsetH(tz) - offsetH(myTz()) : 0;
  return (
    <span className="row t-label" data-testid="where" data-me={me} data-there={there ?? ''} style={{ gap: 10, alignItems: 'center', marginRight: 12 }}>
      <span title={t('baro.where.meTip', { tz: myTz() })}>{t('baro.where.me')} <span style={chip} data-testid="where-me">{me}</span></span>
      <span title={tz ? t('baro.where.thereTip', { tz }) : t('baro.where.none')}>{t('baro.where.there')} <span style={chip} data-testid="where-there">{there ?? '—'}</span>
        {tz && there !== me && d !== 0 ? <span data-testid="where-diff"> {d > 0 ? '+' : ''}{d} h</span> : null}</span>
    </span>);
}
