// 6단계 걸음 3 (PRECHECK_6 §1 · §3 — the 3D view's first light): rc8's Bar3D in a 2판 window — one bar of the group at a time
// (the frame pages them: ‹ i / k ›), the bar asked as the FP chart asks it (the frame's question 'bar' — waiting · failing are
// the frame's words), its colours as rc8 drew them (the old settings for now — they become the window's options at step 7),
// and the values that moved to the window's host (barStore.MOVED — `selectedLayer` = the group's selection of this bar's
// layer). The old frame is as it was (no host there: the old store).
import { shownLayer } from '../lib/layerName';
import { useEffect, useMemo, useRef, useState } from 'react';
import { oddArray } from '../lib/parity';
import { stepVisible, visibleIdx } from '../lib/parityView';
import type { Parity } from '../lib/visibleValues';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import { keyOf } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';

/** (a 2판 window — rc8's part draws as hosted; its options are the host's) */
const HOSTED: WinOptHost = { get: () => undefined, set: () => {} };
import { colorValues, qualityColors } from '../lib/colors';
import type { RangeMode } from '../lib/analysisSettings';
import { cornerArms } from '../lib/geometry';
import { camsOf } from '../lib/cameraLines';
import { autoExaggeration, maxDeviation } from '../lib/ruler';
import { Legend } from '../views/bar/ColorLegend';
import { useUI, type LayerColor } from '../store';
import Bar3D, { type ViewState } from '../views/bar/Bar3D';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, useGroupHover, type WinOpts, useBarMenu } from './barShared';
import { closeSplit, engineSplit, splitDraws } from './paritySplit';
import { dummyNote } from './dummyNote';
import './oldParts.css';

/** The 3D window. The old settings first (review S7-7 뒤 — found by a check on a late /api/settings): rc8's Bar3D and the
 *  colours read them the moment the bar's answer is there — the answer before the settings threw ('분석 설정을 아직 불러오지
 *  않았습니다') and took the whole frame down. Nothing inside runs before they are ready: said, with a retry, as the others. */
export function Bar3DBody(p: BodyProps) {
  const settings = useOldSettings();
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return <Bar3DInner {...p} />;
}

function Bar3DInner({ resolved, win, view, opt, setOpt, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층`,
    // (S7-14 §2: 층 재생 — rc8's ▶: from the layer in use · pressed again: stopped)
    more: { 'bar3d.play': () => { const n = detail?.layers.layer_idx.length ?? 0; if (!n) return false; const s = useUI.getState();
      if (s.playing) s.set({ playing: false }); else s.set({ playing: true, playLayer: k >= 0 && k < n - 1 ? k : 0 }); } },
    canMore: (id) => (id === 'bar3d.play' ? !!detail?.layers.layer_idx.length : true) }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settings = useOldSettings();
  const { uid, dataset, detail, r: rBar } = useBarDetail(resolved, win);
  // (걸음 7 part 1: the colour · its moving average · its range · the factor · Z — this window's options, not the old store's)
  const o = { color: (opt.color as LayerColor) ?? 's', auto: opt.auto !== false, factor: Number(opt.factor ?? 200), z: Number(opt.z ?? 1), ma: Number(opt.ma ?? 31), range: (opt.range as RangeMode) ?? 'auto' };
  const ui = { layerColor: o.color, ma: o.ma, rangeMode: o.range, xyAuto: o.auto, exaggeration: o.factor, zScale: o.z };
  const colorSpec = useMemo(() => (!detail ? null : o.color === 'grade' || o.color === 'margin' ? qualityColors(detail, o.color) : colorValues(detail.layers, o.color, o.ma, o.range, null)), [detail, o.color, o.ma, o.range]);
  // (걸음 7 part 2: rc8's Bar3D inside — the preset · FP lines · … — this window's options through the host)
  const setO = useRef(setOpt); setO.current = setOpt;
  const optKey = JSON.stringify(opt);
  const opts = useMemo<WinOpts>(() => ({ get: (k) => opt[k], set: (k, v) => setO.current(k, v) }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset, opts);
  // (S7-14 §2: the play head → the group's pointer — the other windows follow it; the 3D itself plays from the old store)
  const liR = useRef<number[] | null>(null); liR.current = detail?.layers.layer_idx ?? null;
  useEffect(() => useUI.subscribe((s, p) => {
    if (!s.playing && !p.playing) return;
    if (s.playLayer === p.playLayer && s.playing === p.playing) return;
    const n = s.playing && s.playLayer != null ? liR.current?.[s.playLayer] ?? null : null;
    view.live('ptr', { uid: n == null ? null : uid, layer: n, from: win, play: n }, 'ptr');
  }), [view, uid, win]);
  // (the parity — the group's: rc8's shown layers · the others faint when 홀짝 흐리게 — as BarView did)
  const parity = ((opt.parity as string) ?? 'all') as Parity;
  const vis = useMemo(() => (detail ? visibleIdx(oddArray(detail.layers), parity) : []), [detail, parity]);
  // (S7 몸짓의 표 ①: rc8's ↑ ↓ — LayerControl, not drawn in a 2판 window — the layer in use one up · down, Shift ten; with the
  //  window pressed (its body takes the keys — the frame's keys stay the frame's))
  const layerKeys = (e: React.KeyboardEvent) => {
    // (S7-16 §2 ②: rc8's Q · E — a 90° turn about the layer axis (the 조작 대조표: no other window uses them))
    if (/^[qe]$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); useUI.getState().set({ rotate: { step: e.key.toLowerCase() === 'e' ? 1 : -1, nonce: Date.now(), win } }); return; } // (S7-17 §1: this window's alone)
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !detail) return;
    e.preventDefault();
    const to = stepVisible(vis, k >= 0 ? k : null, (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1), detail.layers.layer_idx);
    if (to != null) host.set?.({ selectedLayer: to });
  };
  const shownMask = useMemo(() => { if (!detail || parity === 'all') return null; const m = new Array<boolean>(detail.layers.layer_idx.length).fill(false); vis.forEach((i) => { m[i] = true; }); return m; }, [detail, parity, vis]);
  const ghost = !!opt.ghost && parity !== 'all';
  // (the camera lines — rc8's BarView gave them; the first light did not: none were drawn · the middle cameras at this factor)
  const cams = useMemo(() => {
    if (!detail) return [];
    const pts = detail.nominal.cameras
      ? detail.nominal.cameras.points.map((p) => ({ channel: p.channel, pos: p.pos, xy: p.xy_um as [number, number], off: p.off }))
      : (detail.nominal.corners ?? []).map((c) => ({ channel: c.channel, pos: c.corner, xy: c.xy_um as [number, number] }));
    return camsOf(pts);
  }, [detail]);
  const [vs, setVs] = useState<ViewState | null>(null); // (what rc8's Bar3D says it shows — the face · the camera lines drawn)
  // (6단계 3D 의 나머지 ② ⑧: the deviation factor fitted to THIS bar when 자동 — rc8's Bar screen writes its own bar's fit into
  // the old store, which a 2판 window must not take · the manual factor the old setting for now — the window's option at step 7)
  // (⑦ — S6_3D_홀짝_설계 · review S6-7 §4: the odd · even split; (가) — surely there and outweighing half the deviation
  // without it — fits the factor to the deviation without it and says so, no judgement word; the closed drawing on a press)
  const split = useMemo(() => {
    if (!detail) return null;
    const L = detail.layers, odd = L.odd ?? L.layer_idx.map((n) => n % 2 === 1);
    const closed = closeSplit(L.d as Record<string, number[]>, odd), dPrime = maxDeviation(closed), s = engineSplit(detail.features as Record<string, unknown> | undefined);
    return { closed, dPrime, s, draws: splitDraws(s, dPrime) };
  }, [detail]);
  const closedView = !!opt.splitClosed; const setClosedView = (f: (v: boolean) => boolean) => setOpt('splitClosed', f(closedView));
  const shown = useMemo(() => (detail && split && closedView && split.draws ? { ...detail, layers: { ...detail.layers, d: split.closed } } : detail), [detail, split, closedView]);
  const autoX = useMemo(() => (detail && split ? autoExaggeration(split.draws ? split.dPrime : maxDeviation(detail.layers.d), 2 * cornerArms(detail.nominal).reduce((m, p) => Math.max(m, Math.abs(p[0])), 0)) : null), [detail, split]);
  const exag = ui.xyAuto && autoX != null ? autoX : ui.exaggeration;
  // (the usual split of this equipment x model — the app's barnorm, as the shape-index window: its median)
  const ref = resolved.units[0]?.ref;
  const qNorm = useMemo<Question | null>(() => (split?.draws && uid && dataset && ref?.kind === 'bar' ? { what: 'barnorm', root: dataset, target: `ok|whole|${keyOf(ref)}[]` } : null), [split?.draws, uid, dataset, ref]);
  const rNorm = useResult(`${win}:norm`, qNorm, 'sum');
  const usual = ((rNorm.cell?.state === 'ready' ? rNorm.cell.data : null) as { indices: { key: string; median: number | null }[] } | null)?.indices.find((x) => x.key === 'parity_offset_error_um')?.median ?? null;
  const hov = useGroupHover(view, uid); // (the group's pointer — for the checks)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-bar3d-body baro-old" data-testid="bar3d-body" {...barMenu} tabIndex={-1} onKeyDown={layerKeys} data-hover={hov ?? undefined} data-uid={uid ?? undefined} data-range={(view.get('layerRange') as number[] | null | undefined)?.join('-') ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      data-layers={detail?.layers.layer_idx.length ?? undefined} data-exag={detail ? exag : undefined} data-parity={parity} data-shown={shownMask ? vis.length : undefined} data-face={vs?.face} data-front={vs ? vs.front.join(',') : undefined} data-drawn={vs ? vs.drawn.join(',') : undefined}
      data-split-g={split?.s ? split.s.g.toFixed(1) : undefined} data-split-dprime={split ? split.dPrime.toFixed(1) : undefined} data-split-draws={split ? (split.draws ? '1' : '0') : undefined} data-split-closed={closedView && split?.draws ? '1' : undefined} style={{ position: 'absolute', inset: 0 }}>
      {detail && colorSpec && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <Bar3D detail={shown ?? detail} colorSpec={colorSpec} exaggeration={exag} zScale={ui.zScale} interactive shown={shownMask} ghost={ghost} vis={vis} onView={setVs} cams={cams} turnFor={win} /* (the middle cameras — FP5 · FP6 — not yet: rc8's middlePoints is BarView's own; this data has four) */ />
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      {detail && colorSpec && ( // (① ②: what the colours mean · the factor — always in view, rc8's own legend and badge)
        <div className="viewport" data-testid="bar3d-over" style={{ position: 'absolute', inset: 0, height: 'auto', background: 'none', borderRadius: 0, pointerEvents: 'none' }}>{/* (rc8's overlay rules · not its paper — the 3D shows through) */}
          <div className="overlay tl" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <span className="badge accent" data-testid="scale-badge" title="3D = 표시용 설계 사각형 + 편차 × 확대 — 사각형 크기는 실제 규격과 무관, 편차 크기는 눈금자">편차 확대 ×{exag}{ui.xyAuto ? (split?.draws ? ` ${t('baro.b3.autoSplit')}` : ' (자동)') : ''} · Z ×{ui.zScale}{closedView && split?.draws ? ` · ${t('baro.b3.closed')}` : ''}</span>
            {detail && dummyNote(detail.dummy) && ( // (⑨ — the dummies are not drawn; the layer numbers the machine's)
              <span className="badge" data-testid="dummy-note" data-n={detail.dummy}>{t('baro.b3.dummy', dummyNote(detail.dummy)!)}</span>)}
            {split?.draws && split.s && (
              <span className="badge" data-testid="split-note" style={{ pointerEvents: 'auto', gap: 6 }} title={t('baro.b3.splitTip', { lo: split.s.lo.toFixed(1), hi: split.s.hi.toFixed(1), d: split.dPrime.toFixed(1) })}>
                {t('baro.b3.split', { g: split.s.g.toFixed(1), m: usual == null ? '—' : usual.toFixed(1) })}
                <button type="button" className={`btn sm${closedView ? ' on' : ''}`} data-testid="split-close" aria-pressed={closedView} onClick={() => setClosedView((v) => !v)}>{t('baro.b3.closeBtn')}</button>
              </span>)}
          </div>
          <div className="overlay bl" data-testid="legend"><Legend spec={colorSpec} /></div>
        </div>
      )}
      <CellSay cell={rBar.cell} start={rBar.start} leave={rBar.leave} />
    </div>
  );
}
