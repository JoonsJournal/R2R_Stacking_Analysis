// 대조표 §9-2 (the old screens' LoadState form, in the 2판 frame — A66 ~ A70): waiting — the line with its seconds, [취소] from
// 10 s ('취소했습니다' + [다시 시도]), after a minute 'takes long' with [계속 기다리기]; failed — the reason, [다시 시도] and a way
// elsewhere when the caller gives one. (LoadState itself asks the old frame's router — the 2판 frame has none: a modal using it
// threw and never opened, cfce640b.)
import { useEffect, useState, type ReactNode } from 'react';
import { cancelAll } from '../api';
import { t } from '../core/terms';

const CANCEL_AFTER_S = 10, LONG_AFTER_S = 60;

/** The ways elsewhere when asking again gives the same (404 · 409 — A70): the data set window · the explorer. Through the page's
 *  own buttons (the ribbon's · the dialog's close) — no import of the ribbon here (it imports the modals that use this). */
function DefaultWays() {
  const go = (sel: string) => document.querySelector<HTMLButtonElement>(sel)?.click();
  return (<>
    <button type="button" className="core-btn t-body" data-testid="load-say-way" onClick={() => go('.core-ribbon [data-cmd="baro.go.data"]')}>{t('baro.load.toDatasets')}</button>
    <button type="button" className="core-btn t-body" data-testid="load-say-explorer" onClick={() => { go('.core-dialog [data-cmd="dialog.close"]'); window.setTimeout(() => document.querySelector<HTMLInputElement>('.core-explorer input')?.focus(), 0); }}>{t('baro.load.toExplorer')}</button>
  </>);
}

export function LoadSay({ err, label, retry, ways }: { err: string | null; label: string; retry?: () => void; ways?: ReactNode }) {
  const [s, setS] = useState(0), [gone, setGone] = useState(false), [askAt, setAskAt] = useState(LONG_AFTER_S), [cancelling, setCancelling] = useState(false);
  useEffect(() => { setS(0); setGone(false); setAskAt(LONG_AFTER_S); setCancelling(false); if (err) return; const h = window.setInterval(() => setS((x) => x + 1), 1000); return () => window.clearInterval(h); }, [err, label]);
  const again = () => { setGone(false); setS(0); setCancelling(false); retry?.(); };
  // (A66 · A67: [취소] stops the requests themselves — the old LoadState's cancelAll — then says so; a request cancelled reads '취소됨 …')
  const cancel = () => { setCancelling(true); cancelAll(); window.setTimeout(() => setGone(true), 300); };
  if (gone || (err && err.startsWith('취소됨'))) return (
    <span className="row small" data-testid="load-say-cancelled" style={{ gap: 8, alignItems: 'center' }}>
      <span>{t('baro.load.cancelled')}</span>{retry && <button type="button" className="core-btn t-body" data-testid="load-say-retry" onClick={again}>{t('baro.load.retry')}</button>}
    </span>);
  if (!err) return (
    <span className="row small" data-testid="load-say" style={{ gap: 8, alignItems: 'center', color: 'var(--text-2)' }}>
      <span>{label}{s >= 2 ? ` (${t('baro.load.secs', { n: s })})` : ''}</span>
      {s >= askAt && <><span style={{ color: 'var(--status-warn)' }}>{t('baro.load.long')}</span>
        <button type="button" className="core-btn t-body" data-testid="load-say-keep" onClick={() => setAskAt(s + LONG_AFTER_S)}>{t('baro.load.keep')}</button></>}
      {s >= CANCEL_AFTER_S && <button type="button" className="core-btn t-body" data-testid="load-say-cancel" disabled={cancelling} onClick={cancel}>{cancelling ? t('baro.load.cancelling') : t('baro.dbc.cancel')}</button>}
    </span>);
  const same = /^(404|409)\b/.test(err);  // (A69 · A70: not found · a state that will not change by itself — asking again gives the same)
  return (
    <span className="row small" data-testid="load-say-err" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ color: 'var(--status-warn)' }}>{t('baro.load.failed', { e: err })}</span>
      {retry && !same && <button type="button" className="core-btn t-body" data-testid="load-say-retry" onClick={again}>{t('baro.load.retry')}</button>}
      {same && <><span>{t('baro.load.same')}</span>{ways ?? <DefaultWays />}</>}
    </span>);
}
