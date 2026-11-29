// 6단계 상면 겹침 — first light: rc8's top-view intersection of every layer (the design rectangle dashed · the intersection's
// edges coloured by the layer that makes each) in a 2판 window — one bar of the group at a time, drawn open (rc8 folded it) ·
// an edge pressed → the group's layer (its NUMBER — the host) · the chosen layer's edge drawn thick · asked of the window's
// data set.
import { shownLayer } from '../lib/layerName';
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';

/** (a 2판 window — rc8's part draws as hosted; it keeps no options of its own) */
const HOSTED: WinOptHost = { get: () => undefined, set: () => {} };
import { OverlapBody } from '../views/bar/OverlapView';
import { useBarDetail, useBarHost, useBarMenu } from './barShared';
import './oldParts.css';

export function BarOverlapBody({ resolved, win, view, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층` }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset);
  return (
    <div className="baro-overlap-body baro-old" data-testid="baroverlap-body" {...barMenu} data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <OverlapBody key={uid ?? ''} detail={detail} />
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
