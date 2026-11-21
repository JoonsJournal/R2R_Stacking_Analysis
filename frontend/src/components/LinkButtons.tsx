// RC6 MULTIWINDOW 2.4: a window's 🔗 연동 (off = gives and takes nothing: pointer, selection, zoom) and 📌 머물기 (its zoom
// and rolls stay; the pointer and the selection still come). For the window it sits in (lib/link).
import { useSyncExternalStore } from 'react';
import { linkFlags, setLinked, setPinned, subscribeFlags, usePointer } from '../lib/link';

export function LinkButtons({ onPin }: { onPin?: (v: boolean) => void }) {
  const linked = useSyncExternalStore(subscribeFlags, () => linkFlags().linked);
  const pinned = useSyncExternalStore(subscribeFlags, () => linkFlags().pinned);
  return (
    <>
      <button type="button" className={`btn sm${linked ? ' primary' : ''}`} data-testid="link-on" aria-pressed={linked}
        title={linked ? '연동 켜짐 — 가리킴·선택·확대를 다른 창과 주고받음 (누르면 끔)' : '연동 꺼짐 — 이 창은 아무것도 주고받지 않음 (누르면 켬)'}
        onClick={() => setLinked(!linked)}>🔗</button>
      <button type="button" className={`btn sm${pinned ? ' primary' : ''}`} data-testid="link-pin" aria-pressed={pinned}
        title={pinned ? '머물기 켜짐 — 확대 범위와 롤을 따라가지 않음 (가리킴·선택은 받음)' : '머물기 — 켜면 확대 범위와 롤을 따라가지 않음'}
        onClick={() => { setPinned(!pinned); onPin?.(!pinned); }}>📌</button>
    </>
  );
}

/** The pointer this window holds now (from itself or another window) as marks for the checks — no screen of its own. */
export function PointerProbe() {
  const p = usePointer((x) => `${x.uid ?? ''}§${x.layer ?? ''}§${x.from}`);
  const [uid, layer, from] = p.split('§');
  return <span hidden data-testid="pointer-probe" data-uid={uid} data-layer={layer} data-from={from} />;
}
