// 6단계 걸음 3 (PRECHECK_6 §1 · §3 — the 3D view's first light): rc8's Bar3D in a 2판 window — one bar of the group at a time
// (the frame pages them: ‹ i / k ›), the bar asked as the FP chart asks it (the frame's question 'bar' — waiting · failing are
// the frame's words), its colours as rc8 drew them (the old settings for now — they become the window's options at step 7),
// and the values that moved to the window's host (barStore.MOVED — `selectedLayer` = the group's selection of this bar's
// layer). The old frame is as it was (no host there: the old store).
import { shownLayer } from '../lib/layerName';
import { useEffect, useMemo, useRef, useState } from 'react';
import { isOdd, oddArray } from '../lib/parity';
import { fmt } from '../lib/format';
import { nearestVisible, stepVisible, visibleIdx } from '../lib/parityView';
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
import { Bar3DScale } from './bar3dScale';
import { Legend } from '../views/bar/ColorLegend';
import { useUI, type LayerColor } from '../store';
import Bar3D, { type ViewState } from '../views/bar/Bar3D';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { offCornerIdx } from '../lib/camoff';
import { useBarDetail, useBarHost, useGroupHover, type WinOpts, useBarMenu } from './barShared';
import { type Component, COMPONENT_KO, COMPONENTS, componentLayers, type Part, PART_KO, PARTS } from '../lib/components';
import type { BarResults } from '../api';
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

function Bar3DInner({ resolved, win, view, opt, setOpt, menu, tip, report, open, look }: BodyProps) {
  // 검토 S8-8 R-1 (field 12/15): a double click on the 3D (two presses that did not drag — a turn or a move is a drag) → the detail
  // pane on this bar (U-43 · U-129), its layer the one pressed (the first press chose it); the camera kept as it is
  const press = useRef<{ x: number; y: number; moved: boolean[] }>({ x: 0, y: 0, moved: [] });
  const onDown3 = (e: React.PointerEvent) => { press.current.x = e.clientX; press.current.y = e.clientY; };
  const onUp3 = (e: React.PointerEvent) => { const m = Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 4; press.current.moved = [...press.current.moved.slice(-1), m]; };
  const onDbl3 = (e: React.MouseEvent) => {
    if (!(e.target instanceof HTMLCanvasElement)) return;
    if (press.current.moved.some(Boolean)) { e.preventDefault(); return; } // (a turn · a move — not a double click: the window's wrapper looks at nothing either)
    const ref = resolved.units[0]?.ref;
    if (ref && look) look(ref);
  };
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층`,
    // (S7-14 §2: 층 재생 — rc8's ▶: from the layer in use · pressed again: stopped)
    more: { 'bar3d.stop': () => { useUI.getState().set({ playing: false, playLayer: null }); }, // (rc5 #6: rc8's ■)
      'bar3d.play': () => { const n = detail?.layers.layer_idx.length ?? 0; if (!n) return false; const s = useUI.getState();
      if (s.playing) s.set({ playing: false }); else s.set({ playing: true, playLayer: k >= 0 && k < n - 1 ? k : 0 }); },
      // (S7-56b §1-1 · B11: rc8's ⟲ ⟳ — the same 90° turn the keys Q · E make, this window's alone)
      'bar3d.rotl': () => { useUI.getState().set({ rotate: { step: -1, nonce: Date.now(), win } }); }, 'bar3d.rotr': () => { useUI.getState().set({ rotate: { step: 1, nonce: Date.now(), win } }); },
      // (RC8 부품 대조 46 · CHECK_rc4 70: rc8's ViewHead [맞춤] — the camera back on the stack's box)
      'bar3d.fit': () => { setFit3((n) => n + 1); } },
    canMore: (id) => (id === 'bar3d.stop' ? useUI.getState().playLayer != null : id === 'bar3d.play' || id === 'bar3d.rotl' || id === 'bar3d.rotr' || id === 'bar3d.fit' ? !!detail?.layers.layer_idx.length : true) }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settings = useOldSettings();
  const { uid, dataset, detail, r: rBar } = useBarDetail(resolved, win);
  // (rc5 #6 · S9f 3: the speed — the 3D reads rc8's store; '재생 N층' on the head while a head is there, said at most four times a second)
  useEffect(() => { const sp = Number(String(opt.speed ?? 's120').slice(1)); if (sp > 0 && useUI.getState().playSpeed !== sp) useUI.getState().set({ playSpeed: sp }); }, [opt.speed]);
  const playAt = useUI((s) => s.playLayer);
  const saidAt = useRef(0), sayR = useRef<number | null>(null), nowN = useRef<number | null>(null);
  useEffect(() => { nowN.current = playAt != null ? detail?.layers.layer_idx[playAt] ?? null : null;
    const say = () => { saidAt.current = Date.now(); sayR.current = null; const n = nowN.current; report?.({ line: n != null ? t('baro.bar3d.playAt', { n: shownLayer(n, detail?.dummy ?? 0) }) : null }); }; // (the latest — a late call never says an old layer)
    if (nowN.current == null) { if (sayR.current != null) { window.clearTimeout(sayR.current); sayR.current = null; } say(); }
    else if (Date.now() - saidAt.current > 250) say(); else if (sayR.current == null) sayR.current = window.setTimeout(say, 250); }, [playAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // (걸음 7 part 1: the colour · its moving average · its range · the factor · Z — this window's options, not the old store's)
  const o = { color: (opt.color as LayerColor) ?? 's', auto: opt.auto !== false, factor: Number(opt.factor ?? 200), z: Number(opt.z ?? 1), ma: Number(opt.ma ?? 31), range: (opt.range as RangeMode) ?? 'auto' };
  const ui = { layerColor: o.color, ma: o.ma, rangeMode: o.range, xyAuto: o.auto, exaggeration: o.factor, zScale: o.z };
  // (검토 S7-149 §2: colorValues reads the analysis settings — only once they are in, as the roll matrix's scale · 12/8)
  const colorSpec = useMemo(() => (!detail || settings.k !== 'ready' ? null : o.color === 'grade' || o.color === 'margin' ? qualityColors(detail, o.color) : colorValues(detail.layers, o.color, o.ma, o.range, null)), [detail, o.color, o.ma, o.range, settings.k]);
  // (걸음 7 part 2: rc8's Bar3D inside — the preset · FP lines · … — this window's options through the host)
  const setO = useRef(setOpt); setO.current = setOpt;
  // (12/14 현장 rc7 · S8-4a: a deviation factor typed while 자동 is on was kept but never drawn — the fit kept drawing; rc8's Bar screen
  //  turned 자동 off when a factor was set (ScaleControl: xyAuto false). The same here: the factor changed by hand → 자동 off, so the
  //  number shows when the field is left (or on Enter) — as 층 높이 배율)
  // (and a press in the window — the 3D canvas too — makes an open number field elsewhere let go, after the bar menu's own press)
  // (S8-5 §2: the bottom-left legend's width — the slider row starts after it, so one row fits from ~1400 px; 60 px right for the axis marker; the badges' own width — the overlay box itself stretches)
  const legEl = useRef<HTMLDivElement>(null); const [legW, setLegW] = useState(0);
  useEffect(() => { const el = legEl.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => { const l = el.getBoundingClientRect().left; setLegW(Math.ceil([...el.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().right - l), 0))); }); ro.observe(el); return () => ro.disconnect(); }, [detail]);
  // (12/15 night section_full: in a narrow window the slider row wraps up and covered the range chips at bottom 56 — they now sit
  //  above the row's own height)
  const rowEl = useRef<HTMLSpanElement>(null); const [rowH, setRowH] = useState(0);
  useEffect(() => { const el = rowEl.current; if (!el || typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(() => setRowH(Math.ceil(el.getBoundingClientRect().height))); ro.observe(el); return () => ro.disconnect(); }, [detail]);
  const chipBottom = rowH ? 12 + rowH + 8 : 56;
  const lastFactor = useRef(opt.factor);
  useEffect(() => { if (opt.factor !== lastFactor.current) { lastFactor.current = opt.factor; if (opt.auto !== false && opt.factor != null) setO.current('auto', false); } }, [opt.factor]); // eslint-disable-line react-hooks/exhaustive-deps
  const optKey = JSON.stringify(opt);
  // (rc5 #6 · S9f 4: rc8's fpOff — the camera positions not in '보이는 카메라 선')
  const opts = useMemo<WinOpts>(() => ({ get: (k) => (k === 'fpOff' ? (Array.isArray(opt.camOn) ? ['TL', 'TR', 'ML', 'MR', 'BL', 'BR'].filter((x) => !(opt.camOn as string[]).includes(x)).join(',') : '') : opt[k]), set: (k, v) => setO.current(k, v) }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const [fit3, setFit3] = useState(0); // ([맞춤] — the tool row's bar3d.fit)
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
  const shown0 = useMemo(() => (detail && split && closedView && split.draws ? { ...detail, layers: { ...detail.layers, d: split.closed } } : detail), [detail, split, closedView]);
  // (S7-56b §1-1 · B10: rc8's component view — the 3D from the chosen layer components only (none: all) · their trend or jitter;
  //  the trend segments from the bar's result bundle, asked only while the view is on — as rc8's BarView did)
  const comp = (Array.isArray(opt.comp) ? opt.comp : []).filter((c): c is Component => (COMPONENTS as readonly string[]).includes(String(c)));
  const part = (PARTS as readonly string[]).includes(String(opt.part)) ? (opt.part as Part) : 'both';
  const compOn = comp.length > 0 || part !== 'both';
  const bref = resolved.units[0]?.ref;
  const qRes = useMemo<Question | null>(() => (compOn && part !== 'both' && uid && dataset && bref?.kind === 'bar' ? { what: 'barresults', root: dataset, target: `ok|whole|${keyOf(bref)}[]` } : null), [compOn, part, uid, dataset, bref]);
  const rRes = useResult(`${win}:res`, qRes, 'sum');
  const segs = ((rRes.cell?.state === 'ready' ? rRes.cell.data : null) as BarResults | null)?.segments;
  const shown = useMemo(() => (shown0 && compOn ? { ...shown0, layers: componentLayers(shown0.layers, cornerArms(shown0.nominal), comp, part, segs) } : shown0), [shown0, compOn, comp.join(','), part, segs]); // eslint-disable-line react-hooks/exhaustive-deps
  const section = ((opt.section as string) ?? 'full');
  const lr = (view.get('layerRange') as [number, number] | null | undefined) ?? null;
  const setRange = (a: number, b: number) => { const n = detail?.layers.layer_idx.length ?? 0; if (!n) return; const lo = Math.max(0, Math.min(a, b, n - 1)), hi = Math.min(n - 1, Math.max(a, b, 0)); host.set?.({ layerRange: [lo, hi] }); };
  const autoX = useMemo(() => (detail && split ? autoExaggeration(split.draws ? split.dPrime : maxDeviation(detail.layers.d), 2 * cornerArms(detail.nominal).reduce((m, p) => Math.max(m, Math.abs(p[0])), 0)) : null), [detail, split]);
  const exag = ui.xyAuto && autoX != null ? autoX : ui.exaggeration;
  // (the usual split of this equipment x model — the app's barnorm, as the shape-index window: its median)
  const ref = resolved.units[0]?.ref;
  const qNorm = useMemo<Question | null>(() => (split?.draws && uid && dataset && ref?.kind === 'bar' ? { what: 'barnorm', root: dataset, target: `ok|whole|${keyOf(ref)}[]` } : null), [split?.draws, uid, dataset, ref]);
  const rNorm = useResult(`${win}:norm`, qNorm, 'sum');
  const usual = ((rNorm.cell?.state === 'ready' ? rNorm.cell.data : null) as { indices: { key: string; median: number | null }[] } | null)?.indices.find((x) => x.key === 'parity_offset_error_um')?.median ?? null;
  const hov = useGroupHover(view, uid); // (the group's pointer — for the checks)
  // (검토 S7-57 §2 · FEEDBACK §3.1 — rc8 의 3D 층 툴팁: the layer under the pointer said by the frame's tooltip — rc8's lines)
  const bodyEl = useRef<HTMLDivElement>(null);
  const [hxy, setHxy] = useState<[number, number] | null>(null);
  useEffect(() => {
    const L = detail?.layers; const i = L && hov != null ? L.layer_idx.indexOf(hov) : -1; const b = bodyEl.current?.getBoundingClientRect();
    if (!L || !hxy || i < 0 || !b) { tip(null, 0, 0); return; }
    // (NOTE_1201b §3: one line — the layer · the colour's value; the layer's values are the detail pane's 선택 항목)
    const cv = colorSpec?.values[i];
    tip([`${t('baro.b3.tipLayer', { n: shownLayer(L.layer_idx[i], detail!.dummy ?? 0), p: isOdd(L, i) ? t('baro.b3.odd') : t('baro.b3.even') })}${cv != null && Number.isFinite(cv) ? ` · ${colorSpec!.label} ${fmt(cv, 2)}${colorSpec!.unit ? ` ${colorSpec!.unit}` : ''}` : ''}`], b.left + hxy[0] + 14, b.top + hxy[1] + 14);
  }, [hov, hxy, detail]); // eslint-disable-line react-hooks/exhaustive-deps
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div ref={bodyEl} className="baro-bar3d-body baro-old" data-testid="bar3d-body" data-fpoff={String(opts?.get('fpOff') ?? '')} {...barMenu} tabIndex={-1} onKeyDown={layerKeys}
      onPointerDown={onDown3} onPointerUp={onUp3} onDoubleClick={onDbl3}
      onPointerDownCapture={(e) => { barMenu.onPointerDownCapture?.(e); const a = document.activeElement as HTMLElement | null; if (a && a.tagName === 'INPUT' && !bodyEl.current?.contains(a)) a.blur(); }} data-hover={hov ?? undefined} data-uid={uid ?? undefined} data-range={(view.get('layerRange') as number[] | null | undefined)?.join('-') ?? undefined} data-ds={dataset ?? undefined} data-dev={shown ? maxDeviation(shown.layers.d).toFixed(2) : undefined} data-comp={comp.join(',') || undefined} data-part={part} data-section={section} data-paint={detail ? (section === 'range' && lr ? Math.min(lr[1], (detail?.layers.layer_idx.length ?? 0) - 1) - Math.max(0, lr[0]) + 1 : (detail?.layers.layer_idx.length ?? 0)) : undefined} data-marked={detail && section === 'full' && lr && (lr[0] > 0 || lr[1] < (detail?.layers.layer_idx.length ?? 0) - 1) ? `${lr[0]}-${lr[1]}` : undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      data-layers={detail?.layers.layer_idx.length ?? undefined} data-exag={detail ? exag : undefined} data-parity={parity} data-shown={shownMask ? vis.length : undefined} data-face={vs?.face} data-front={vs ? vs.front.join(',') : undefined} data-drawn={vs ? vs.drawn.join(',') : undefined}
      data-split-g={split?.s ? split.s.g.toFixed(1) : undefined} data-split-dprime={split ? split.dPrime.toFixed(1) : undefined} data-split-draws={split ? (split.draws ? '1' : '0') : undefined} data-split-closed={closedView && split?.draws ? '1' : undefined} style={{ position: 'absolute', inset: 0 }}>
      {detail && colorSpec && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <Bar3D glWords={(k, f) => { const x = t(k); return x === k ? f : x; }}
            glMore={open && <>{(['barfpall', 'barprof'] as const).map((k) => <button key={k} type="button" className="core-btn t-body" data-testid={`bar3d-nogl-${k}`} onClick={() => open(k)}>{t(`baro.kind.${k}`)} ▸</button>)}</>}
            detail={shown ?? detail} fitNonce={fit3} colorSpec={colorSpec} exaggeration={exag} zScale={ui.zScale} interactive shown={shownMask} ghost={ghost} vis={vis} onView={setVs} cams={cams} turnFor={win} onHoverXY={setHxy} /* (the middle cameras — FP5 · FP6 — not yet: rc8's middlePoints is BarView's own; this data has four) */ />
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      {detail && colorSpec && ( // (① ②: what the colours mean · the factor — always in view, rc8's own legend and badge)
        <div className="viewport" data-testid="bar3d-over" style={{ position: 'absolute', inset: 0, height: 'auto', background: 'none', borderRadius: 0, pointerEvents: 'none' }}>{/* (rc8's overlay rules · not its paper — the 3D shows through) */}
          <div className="overlay tl" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <span className="badge accent" data-testid="scale-badge" title="3D = 표시용 설계 사각형 + 편차 × 확대 — 사각형 크기는 실제 규격과 무관, 편차 크기는 눈금자">편차 확대 ×{exag}{ui.xyAuto ? (split?.draws ? ` ${t('baro.b3.autoSplit')}` : ' (자동)') : ''} · Z ×{ui.zScale}{closedView && split?.draws ? ` · ${t('baro.b3.closed')}` : ''}</span>
            {/* (rc5 #6 · S9f 5 · rc8 BarView's BadgeRow: what the picture is — its scale · the size · the measurement · the nominal · the cameras) */}
            {exag === 1 && <span className="badge" data-testid="true-scale-note">{t('baro.b3.trueScale')}</span>}
            {detail.size_mm ? <span className="badge" data-testid="size-badge" title={t('baro.b3.sizeTip')}>{t('baro.b3.size', { mm: Math.round(detail.size_mm) })}</span>
              : <span className="badge muted" data-testid="size-chip" title={t('baro.b3.noSizeTip')}>{t('baro.b3.noSize')}</span>}
            {offCornerIdx(detail.nominal).length > 0 && opts?.get('offMode') === 'zero' && <span className="badge warn" data-testid="off-zero-note">{t('baro.b3.offZero')}</span>}
            {offCornerIdx(detail.nominal).length > 0 && opts?.get('offMode') === 'raw' && <span className="badge warn" data-testid="off-raw-note">{t('baro.b3.offRaw')}</span>}
            {detail.measurement_suspect && <span className="badge suspect" data-testid="suspect-badge">{t('baro.b3.suspect')}</span>}
            {detail.nominal.is_default && <span className="badge warn" data-testid="nominal-default" title="pattern_nominal/default.json">{t('baro.b3.nominalDefault')}</span>}
            {detail.nominal.cameras && <span className="badge" data-testid="cam-badge" title={t('baro.b3.camTip')}>{[t('baro.b3.cams', { n: detail.nominal.cameras.layout }),
              ...(detail.nominal.cameras.points.some((q) => q.off) ? [t('baro.b3.camsOff', { c: detail.nominal.cameras.points.filter((q) => q.off).map((q) => q.channel).join(',') })] : []),
              ...(detail.nominal.cameras.stacking === 'Y' ? [t('baro.b3.stackY', { v: Math.round(detail.nominal.cameras.ab_stack[1]) })] : detail.nominal.cameras.stacking === 'X' ? [t('baro.b3.stackX')] : [])].join(' · ')}</span>}
            {detail && dummyNote(detail.dummy) && ( // (⑨ — the dummies are not drawn; the layer numbers the machine's)
              <span className="badge" data-testid="dummy-note" data-n={detail.dummy}>{t('baro.b3.dummy', dummyNote(detail.dummy)!)}</span>)}
            {split?.draws && split.s && (
              <span className="badge" data-testid="split-note" style={{ pointerEvents: 'auto', gap: 6 }} title={t('baro.b3.splitTip', { lo: split.s.lo.toFixed(1), hi: split.s.hi.toFixed(1), d: split.dPrime.toFixed(1) })}>
                {t('baro.b3.split', { g: split.s.g.toFixed(1), m: usual == null ? '—' : usual.toFixed(1) })}
                <button type="button" className={`btn sm${closedView ? ' on' : ''}`} data-testid="split-close" aria-pressed={closedView} onClick={() => setClosedView((v) => !v)}>{t('baro.b3.closeBtn')}</button>
              </span>)}
          </div>
          <div ref={legEl} className="overlay bl" data-testid="legend"><Legend spec={colorSpec} /></div>
          {detail && section === 'full' && lr && (lr[0] > 0 || lr[1] < detail.layers.layer_idx.length - 1) && ( // (검토 S7-134a: 'full' with the group's range — all drawn, the range marked · say it, and the two ways)
            <span className="badge" data-testid="range-chip" data-range={`${lr[0]}-${lr[1]}`} style={{ position: 'absolute', right: 12, bottom: chipBottom, gap: 6, pointerEvents: 'auto' }}>
              <span>{t('baro.b3.rangeChip', { a: shownLayer(detail.layers.layer_idx[Math.max(0, lr[0])], detail.dummy ?? 0), b: shownLayer(detail.layers.layer_idx[Math.min(detail.layers.layer_idx.length - 1, lr[1])], detail.dummy ?? 0) })}</span>
              <button type="button" className="btn sm" data-testid="range-show" onClick={() => setOpt('section', 'range')}>{t('baro.b3.rangeShow')}</button>
              <button type="button" className="btn sm" data-testid="range-clear" onClick={() => host.set?.({ sectionMode: 'full' })}>{t('baro.b3.rangeClear')}</button>
            </span>)}
          {detail && (<span ref={rowEl} data-testid="b3-bottom" style={{ position: 'absolute', left: legW ? legW + 24 : 12, right: 60, bottom: 12, display: 'flex', flexWrap: 'wrap-reverse', justifyContent: 'center', alignItems: 'center', gap: 8, pointerEvents: 'none' }}>{/* (S8-4e: the layer slider and rc8's 편차 · 층 높이 배율 sliders — one row right of the legend (S8-5 §2: the room it leaves); narrow → the scales go above) */}
          {vis.length > 0 && (() => { // (검토 S7-57 §2 · rc8 LayerControl: the chosen layer — a slider over the shown layers · ◀ ▶ · its number · ×)
            const L = detail.layers, pos = k >= 0 ? Math.max(0, vis.indexOf(nearestVisible(vis, k, L.layer_idx) ?? vis[0])) : 0;
            const go = (i: number | null) => host.set?.({ selectedLayer: i });
            return (
              <span className="badge" data-testid="layer-ctl" data-k={k >= 0 ? k : undefined} style={{ gap: 6, pointerEvents: 'auto' }}>
                <button type="button" className="btn sm" data-testid="layer-prev" aria-label={t('baro.b3.prev')} disabled={k < 0} onClick={() => go(stepVisible(vis, k, -1, L.layer_idx))}>◀</button>
                <input type="range" data-testid="layer-slider" min={0} max={vis.length - 1} value={pos} style={{ width: 240 }} aria-label={t('baro.b3.slider')}
                  onChange={(e) => go(vis[Number(e.target.value)] ?? null)} />
                <button type="button" className="btn sm" data-testid="layer-next" aria-label={t('baro.b3.next')} onClick={() => go(stepVisible(vis, k >= 0 ? k : null, 1, L.layer_idx))}>▶</button>
                <span data-testid="layer-num" style={{ minWidth: 70 }}>{k >= 0 ? t('baro.b3.layerN', { n: shownLayer(L.layer_idx[k], detail.dummy ?? 0) }) : t('baro.b3.noLayer')}</span>
                {k >= 0 && <button type="button" className="btn sm" data-testid="layer-clear" aria-label={t('baro.b3.clear')} onClick={() => go(null)}>×</button>}
              </span>);
          })()}
          <Bar3DScale factor={o.factor} auto={o.auto} autoX={autoX} z={o.z} thickness={detail.nominal.layer_thickness_um} set={setOpt} />
          </span>)}
          <div className="overlay tr" style={{ pointerEvents: 'auto', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
            {compOn && <span className="badge" data-testid="comp3d" data-comp={comp.join(',')} data-part={part}>{t('baro.b3.comp', { c: (comp.length ? comp.map((c) => COMPONENT_KO[c].split(' ')[0]).join('+') : t('baro.b3.compAll')) + (part === 'both' ? '' : ` · ${PART_KO[part]}`) })}</span>}{/* (NOTE_1201b §1: the setting is the tool row's · 옵션 › 성분 — on the drawing only what it shows) */}
            {compOn && part !== 'both' && !segs && <span className="badge" data-testid="comp3d-wait">{t('baro.b3.compWait')}</span>}
          </div>
          {/* (S7-56b §1-1 · B12: 범위 — the group's layer range (the FP charts' zoom is the same value), its two ends) */}
            {section === 'range' && detail && (
              <span className="badge" data-testid="section-range" style={{ gap: 4, position: 'absolute', right: 12, bottom: chipBottom, pointerEvents: 'auto' }}>{t('baro.b3.range')}
                <input type="number" data-testid="section-lo" style={{ width: 64 }} value={shownLayer(detail.layers.layer_idx[lr?.[0] ?? 0], detail.dummy ?? 0)}
                  onChange={(e) => { const i = detail.layers.layer_idx.findIndex((n) => shownLayer(n, detail.dummy ?? 0) >= Number(e.target.value)); setRange(i < 0 ? 0 : i, lr?.[1] ?? detail.layers.layer_idx.length - 1); }} />
                ~
                <input type="number" data-testid="section-hi" style={{ width: 64 }} value={shownLayer(detail.layers.layer_idx[lr?.[1] ?? detail.layers.layer_idx.length - 1], detail.dummy ?? 0)}
                  onChange={(e) => { const v2 = Number(e.target.value); let i = -1; detail.layers.layer_idx.forEach((n, j) => { if (shownLayer(n, detail.dummy ?? 0) <= v2) i = j; }); setRange(lr?.[0] ?? 0, i < 0 ? 0 : i); }} />
              </span>)}
        </div>
      )}
      <CellSay cell={rBar.cell} start={rBar.start} leave={rBar.leave} />
    </div>
  );
}
