// 대조표 §9-2 (the old screens' LoadState form, in the 2판 frame — A66 ~ A70): waiting — the line with its seconds, [취소] from
// 10 s ('취소했습니다' + [다시 시도]), after a minute 'takes long' with [계속 기다리기]; failed — the reason, [다시 시도] and a way
// elsewhere when the caller gives one. (LoadState itself asks the old frame's router — the 2판 frame has none: a modal using it
// threw and never opened, cfce640b.)
import { useEffect, useState, type ReactNode } from 'react';
import { t } from '../core/terms';

const CANCEL_AFTER_S = 10, LONG_AFTER_S = 60;

export function LoadSay({ err, label, retry, ways }: { err: string | null; label: string; retry?: () => void; ways?: ReactNode }) {
  const [s, setS] = useState(0), [gone, setGone] = useState(false), [kept, setKept] = useState(false);
  useEffect(() => { setS(0); setGone(false); setKept(false); if (err) return; const h = window.setInterval(() => setS((x) => x + 1), 1000); return () => window.clearInterval(h); }, [err, label]);
  const again = () => { setGone(false); setS(0); retry?.(); };
  if (gone) return (
    <span className="row small" data-testid="load-say-cancelled" style={{ gap: 8, alignItems: 'center' }}>
      <span>{t('baro.load.cancelled')}</span>{retry && <button type="button" className="core-btn t-body" data-testid="load-say-retry" onClick={again}>{t('baro.load.retry')}</button>}
    </span>);
  if (!err) return (
    <span className="row small" data-testid="load-say" style={{ gap: 8, alignItems: 'center', color: 'var(--text-2)' }}>
      <span>{label}{s >= 2 ? ` (${t('baro.load.secs', { n: s })})` : ''}</span>
      {s >= LONG_AFTER_S && !kept && <><span style={{ color: 'var(--status-warn)' }}>{t('baro.load.long')}</span>
        <button type="button" className="core-btn t-body" data-testid="load-say-keep" onClick={() => setKept(true)}>{t('baro.load.keep')}</button></>}
      {s >= CANCEL_AFTER_S && <button type="button" className="core-btn t-body" data-testid="load-say-cancel" onClick={() => setGone(true)}>{t('baro.dbc.cancel')}</button>}
    </span>);
  return (
    <span className="row small" data-testid="load-say-err" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ color: 'var(--status-warn)' }}>{err}</span>
      {retry && <button type="button" className="core-btn t-body" data-testid="load-say-retry" onClick={again}>{t('baro.load.retry')}</button>}
      {ways}
    </span>);
}
