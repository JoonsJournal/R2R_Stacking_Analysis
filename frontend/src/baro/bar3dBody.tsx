// 6단계 걸음 3 (PRECHECK_6 §1 · §3 — the 3D view's first light): rc8's Bar3D in a 2판 window — one bar of the group at a time
// (the frame pages them: ‹ i / k ›), the bar asked as the FP chart asks it (the frame's question 'bar' — waiting · failing are
// the frame's words), its colours as rc8 drew them (the old settings for now — they become the window's options at step 7),
// and the values that moved to the window's host (barStore.MOVED — `selectedLayer` = the group's selection of this bar's
// layer). The old frame is as it was (no host there: the old store).
import { useMemo, useRef } from 'react';
import type { BarDetail } from '../api';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { keyOf } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext, type BarHost } from '../lib/barHost';
import { colorValues } from '../lib/colors';
import type { Selection } from '../lib/link';
import { useUI } from '../store';
import Bar3D from '../views/bar/Bar3D';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

export function Bar3DBody({ resolved, win, view }: BodyProps) {
  const settings = useOldSettings();
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const qBar = useMemo<Question | null>(() => (uid && dataset ? { what: 'bar', root: dataset, target, opt: { mode: 'all' } } : null), [uid, dataset, target]);
  const rBar = useResult(win, qBar, 'sum');
  const last = useRef<{ uid: string | null; d: BarDetail | null }>({ uid: null, d: null });
  const got = (rBar.cell?.data ?? null) as BarDetail | null;
  if (got) last.current = { uid, d: got }; else if (last.current.uid !== uid) last.current = { uid, d: null };
  const detail = got ?? last.current.d;
  // (the old settings for the first light — the window's options at step 7: the colour, its moving average, the range)
  const ui = useUI.getState();
  const colorSpec = useMemo(() => (detail ? colorValues(detail.layers, ui.layerColor, ui.ma, ui.rangeMode, null) : null), [detail]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = (view.get('sel') as Selection | undefined) ?? null;
  const layer = sel && sel.uid === uid ? sel.layer : null;
  // (the group speaks layer numbers — rc8's store an index into this bar's layers: the number's place here, none when this
  //  bar has no such layer (PRECHECK_6 §2 ① — matched by the number, not by a share)
  const k = layer != null && detail ? detail.layers.layer_idx.indexOf(layer) : -1;
  const host = useMemo<BarHost>(() => ({
    get: (key) => (key === 'selectedLayer' ? ((k >= 0 ? k : null) as never) : undefined), // (the moved values — barStore.MOVED)
  }), [k]);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-bar3d-body baro-old" data-testid="bar3d-body" data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      data-layers={detail?.layers.layer_idx.length ?? undefined} style={{ position: 'absolute', inset: 0 }}>
      {detail && colorSpec && (
        <BarHostContext.Provider value={host}>
          <Bar3D detail={detail} colorSpec={colorSpec} exaggeration={ui.exaggeration} zScale={ui.zScale} interactive />
        </BarHostContext.Provider>
      )}
      <CellSay cell={rBar.cell} start={rBar.start} leave={rBar.leave} />
    </div>
  );
}
