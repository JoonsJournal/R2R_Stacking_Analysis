// 대조표 §9-2 (the old screens' LoadState form, in the 2판 frame): waiting — the line; failed — the reason and [다시 시도].
// (LoadState itself asks the old frame's router — the 2판 frame has none: a modal using it threw and never opened, cfce640b.)
import { t } from '../core/terms';

export function LoadSay({ err, label, retry }: { err: string | null; label: string; retry?: () => void }) {
  if (!err) return <span className="small" data-testid="load-say" style={{ color: 'var(--text-2)' }}>{label}</span>;
  return (
    <span className="row small" data-testid="load-say-err" style={{ gap: 8, alignItems: 'center' }}>
      <span style={{ color: 'var(--status-warn)' }}>{err}</span>
      {retry && <button type="button" className="core-btn t-body" data-testid="load-say-retry" onClick={retry}>{t('baro.load.retry')}</button>}
    </span>);
}
