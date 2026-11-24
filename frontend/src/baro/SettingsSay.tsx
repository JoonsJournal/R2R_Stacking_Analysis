// The old frame's settings while a window body waits for them (S4-34 — the FP 연속 차트's first; 차례 5: every window
// body that draws an old part).
import { Icon } from '../core/frame';
import { t } from '../core/terms';
import type { SettingsState } from './oldSettings';

/** The settings' state, as the frame's words (S4-34): reading · failed with why and [다시 읽기]. */
export function SettingsSay({ st, retry }: { st: SettingsState; retry: () => void }) {
  if (st.k === 'ready') return null;
  return (
    <div className={`core-say t-body${st.k === 'failed' ? ' warn' : ''}`} data-testid="fprun-settings" data-state={st.k}>
      <span className="core-say-line1"><Icon name={st.k === 'failed' ? 's-warn' : 's-wait'} size={20} />
        {st.k === 'failed' ? t('baro.fprun.settingsFailed', { why: st.why }) : t('baro.fprun.settingsLoading')}</span>
      {st.k === 'failed' && <button type="button" className="core-btn t-body" onClick={retry}>{t('core.tree.reread')}</button>}
    </div>
  );
}
