// The door back from the old frame (review S2-27 · ARCH_07 6.1 · 6.6 · START_S4 step 1). The old screens are not
// changed (U-63): the door is its own React root, mounted by main.tsx, drawn only while the old frame is shown.
// Its place (measured — docs/v070_review/img/S4_0_*): page coordinates just below the old frame's step bar (the steps
// end at 381 px, 332 px when the bar is folded to 60 px), so it scrolls with that bar and never meets its foot.
// The old frame has no frame tooltip host, so the browser's title carries the words here (the new frame never does).
import { useEffect, useState } from 'react';
import { setShellMode, useShellMode } from '../../lib/shellMode';
import { t } from '../../core/terms';
import '../terms'; // (its words: the old frame never loads the new frame's app — without this the door said ⟨baro.door.word⟩, rc1)

/** The door's place and size (page coordinates; fits the folded 60 px bar). */
/** The old frame's step bar (components/Shell.tsx) — the door stands under its steps, so only where it is (review S4-1:
 *  the detached windows and the waiting · failing screens have none, and the door would stand on their charts). */
const STEP_BAR = 'nav.nav[aria-label="분석 단계"]';

function useStepBar(on: boolean): boolean {
  const [has, setHas] = useState(() => on && !!document.querySelector(STEP_BAR));
  useEffect(() => {
    if (!on) { setHas(false); return; }
    const look = () => setHas(!!document.querySelector(STEP_BAR));
    look();
    const mo = new MutationObserver(look);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [on]);
  return has;
}

const DOOR = { top: 392, left: 8, size: 44 };

export function OldFrameDoor() {
  const mode = useShellMode();
  const bar = useStepBar(mode === 'old');
  if (mode !== 'old' || !bar) return null;
  return (
    <button type="button" data-testid="frame-door" aria-label={t('baro.door.name')} title={t('baro.door.title')}
      // (review G4 §2 ②: the new frame is the 2판 — its own app root, loaded; it restores its work space · the 1판 stays only
      //  by its address mark)
      onClick={() => { setShellMode('v07'); window.location.assign(`${window.location.origin}/`); }}
      style={{
        position: 'absolute', top: DOOR.top, left: DOOR.left, width: DOOR.size, height: DOOR.size, zIndex: 50,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1, padding: 0,
        background: '#FFFFFF', color: '#1C1F24', border: '1px solid #C9D0DA', borderRadius: 8, cursor: 'pointer',
        font: '600 14px/16px Pretendard, "Malgun Gothic", system-ui, sans-serif', boxShadow: '0 1px 3px rgba(28,31,36,.12)',
      }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12h13M12 6l6 6-6 6M20.5 5v14" />
      </svg>
      <span>{t('baro.door.word')}</span>
    </button>
  );
}
