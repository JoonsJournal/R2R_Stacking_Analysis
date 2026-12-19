import { shownLayer } from '../lib/layerName';
import { useMemo, useRef, useState } from 'react';
import { useResult, type Question } from '../core/results';
import { keyOf } from '../core/targets/types';
import type { BarResults } from '../api';
import { EventRail } from '../views/bar/EventRail';
import { TrendTable } from '../views/bar/TrendTable';
import type { TargetRef } from '../core/targets/types';
import { PROFILE_PAD, PROFILE_PLOT_BOTTOM, PROFILE_PLOT_TOP, type LayerYMap } from '../views/bar/LayerProfiles';
// 6단계 층 성분 — first light: rc8's LayerProfiles (y = layer · t_x · t_y · spacing · rotation · margin — narrow columns) in a 2판
// window — one bar of the group at a time · the chosen layer through the window's host (the group's NUMBER ↔ this bar's place —
// barShared.useBarHost, read and set). Its other values (the pointer's layer · a segment · the coordinates · the moving
// average · the section) are the old settings for now — moved one at a time (barStore).
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';

import LayerProfiles from '../views/bar/LayerProfiles';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { TrendStrip } from './trendStripPart';
import { useBarDetail, useBarHost, useGroupHover, type WinOpts, useBarMenu } from './barShared';
import './oldParts.css';

export function BarProfBody({ resolved, win, view, opt, setOpt, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층`,
    // (2-5 · S7-13 §2: rc8's 전체 보기 · 고름 풀기 — the group's layer range let go)
    more: { 'barprof.full': () => { if (!view.get('layerRange')) return false; view.set('layerRange', null); }, 'barprof.fit': () => { setFit((n) => n + 1); } }, canMore: (id) => id !== 'barprof.full' || !!view.get('layerRange') }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  // (걸음 7: the coordinates · the moving average — this window's options)
  const setO = useRef(setOpt); setO.current = setOpt;
  const optKey = JSON.stringify(opt);
  const opts = useMemo<WinOpts>(() => ({ get: (k) => opt[k], set: (k, v) => setO.current(k, v) }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // (S7-58 · NOTE_1201b §1: rc8's own row (tool · 이동평균 · 보정값 겹치기) — this window's options, on its tool row; 값 맞춤 a command)
  const rowOpts = useMemo<WinOptHost>(() => ({ get: (k) => (k === 'profiles.tool' ? (opt.tool ?? 'select') : k === 'profiles.ma' ? !!opt.maOn : k === 'profiles.absTrace' ? !!opt.absTrace : undefined),
    set: (k, v) => { const m: Record<string, string> = { 'profiles.tool': 'tool', 'profiles.ma': 'maOn', 'profiles.absTrace': 'absTrace' }; if (m[k]) setO.current(m[k], v); } }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [fit, setFit] = useState(0);
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset, opts);
  const hov = useGroupHover(view, uid); // (the group's pointer — for the checks)
  // (S7-56b §1-2 · B9 · B14: rc8's 추세 띠 · [분석 표시] · 추세 표 — the bar's result bundle (segments · decisive layers), asked
  //  while either is on; the rail and the profiles on one layer axis (one map from the profiles' height — rc8's came from the 3D))
  const rail = opt.rail !== false;
  const bref = resolved.units[0]?.ref;
  const qRes = useMemo<Question | null>(() => (rail && uid && dataset && bref?.kind === 'bar' ? barResultsQ(dataset, bref) : null), [rail, uid, dataset, bref]);
  const rRes = useResult(`${win}:res`, qRes, 'sum');
  const res = (rRes.cell?.state === 'ready' ? rRes.cell.data : null) as BarResults | null;
  const [ph, setPh] = useState(0);
  const yMap = useMemo<LayerYMap | null>(() => { const plotH = ph - PROFILE_PLOT_TOP - PROFILE_PLOT_BOTTOM; return plotH > 40 ? { y1: PROFILE_PLOT_TOP + plotH * (1 - PROFILE_PAD), yN: PROFILE_PLOT_TOP + plotH * PROFILE_PAD } as LayerYMap : null; }, [ph]);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-prof-body baro-old" data-testid="barprof-body" {...barMenu} data-hover={hov ?? undefined} data-uid={uid ?? undefined} data-range={(view.get('layerRange') as number[] | null | undefined)?.join('-') ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <WinOptContext.Provider value={rowOpts}><BarHostContext.Provider value={host}>
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 300 }}>
            <div className="bar-prof" style={{ display: 'flex', flex: 1, minHeight: 240 }} data-testid="barprof-row">
              {rail && <EventRail detail={detail} segs={res} yMap={yMap} on={!!res} decisive={res?.decisive ?? null} />}
              <div style={{ flex: 1, minWidth: 0 }}><LayerProfiles key={uid ?? ''} detail={detail} yMap={rail ? yMap : null} onHeight={setPh} segs={rail ? res : null} fitNonce={fit} /></div>
            </div>
          </div>
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}

const barResultsQ = (dataset: string, ref: TargetRef): Question => ({ what: 'barresults', root: dataset, target: `ok|whole|${keyOf(ref)}[]` });

/** NOTE_1201b §3 · §5 (검토 S7-57a): the 층 성분 window's '결과' tab — rc8's 추세(Trend) 표: a row a segment, pressed → that
 *  segment chosen (the group's — the rail · the profiles · the 3D show it). The window's own props: the same bar answer · the
 *  same result bundle (one question — asked once) · the same group values. */
/** (12/2 · night scenario_walk: the detail pane draws this before the analysis settings arrive — rc8's parts read them
 *  (views/bar/Panels lab() → appSettings) and threw 351 times; the body waits for them, the part now too) */
export function BarProfResult(p: BodyProps) {
  const settings = useOldSettings();
  return settings.k === 'ready' ? <BarProfResultInner {...p} /> : null;
}

function BarProfResultInner({ resolved, win, view }: BodyProps) {
  const { uid, dataset, detail } = useBarDetail(resolved, win);
  const { host } = useBarHost(view, uid, detail, win, dataset);
  const bref = resolved.units[0]?.ref;
  const q = useMemo<Question | null>(() => (uid && dataset && bref?.kind === 'bar' ? barResultsQ(dataset, bref) : null), [uid, dataset, bref]);
  const r = useResult(`${win}:res`, q, 'sum');
  const res = (r.cell?.state === 'ready' ? r.cell.data : null) as BarResults | null;
  if (!detail || !res) return null;
  return <div className="baro-old baro-detail-part" data-testid="barprof-result"><BarHostContext.Provider value={host}><TrendStrip detail={detail} segs={res} />{/* (rc10 #29 · U-187: the rows on one layer strip first — the table under it) */}<TrendTable detail={detail} segs={res} open /></BarHostContext.Provider></div>;
}
