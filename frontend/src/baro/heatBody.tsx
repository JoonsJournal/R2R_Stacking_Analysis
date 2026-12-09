// 5단계 차례 7 · 층 히트맵 걸음 4 ~ 6 (S5_차례7_걸음0 §1 — rc4): 층 히트맵 in a 2판 window — rc8's LayerHeatmaps given its
// rolls (the rolls picked in the matrix's order; only the model: the period's first roll — as Datum 추세), its options
// through the window host (rc8's address keys hm_* → the window's options · the colour fit · the play speed → the kind's ·
// the parity → the group's view — order7Options), the group's zoom · the kind's bar-axis tool through the window's store,
// the channels through the FP run chart's adapter. The old frame is as it was (no host: the address keys).
// (The answers — roll_layers · fp-layers · recurring — are still asked by rc8's own calls (the API's data set); the frame's
//  questions come with step 7, as the FP run chart's did.)
import { OptCarryLine, useOptCarry } from './optCarry';
import { useEffect, useMemo, useRef } from 'react';
import { withPeriod } from './period';
import { MemoryRouter } from 'react-router-dom';
import { useWindowHandlers } from '../core/app/handlers';
import { color, theme } from '../core/style/theme';
import { type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { DIV_STOPS, DIV_STOPS_DARK, SEQ_STOPS, SEQ_STOPS_DARK } from '../lib/palette';
import { WinLinkContext } from '../lib/winLink';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { WinHostContext, WinStoreContext, useWinStoreOf, type WinHost } from '../lib/winStore';
import { WinViewContext, type WinView } from '../lib/winView';
import LayerHeatmaps from '../views/roll/LayerHeatmaps';
import { useFprunLink } from './fprunLink';
import { groupZoom, zoomFor } from './groupZoom';
import { useModelRolls } from './modelRolls';
import { askSettings, useOldSettings } from './oldSettings';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { SettingsSay } from './SettingsSay';
import { baroTree } from './treeRef';
import './oldParts.css';

/** rc8's keys (LayerHeatmaps' useWinOptOr) → this kind's options. */
const KEYS: Record<string, string> = { 'heat.param': 'param', 'heat.view': 'view', 'heat.tx': 'tx', 'heat.yAxis': 'yAxis', 'heat.colour': 'colour',
  'heat.sub': 'sub', 'heat.range': 'range', 'heat.fitVis': 'fitVis', 'heat.speed': 'speed' };

export function HeatBody({ resolved, opt, setOpt, win, view, fence, setFence, pick, menu, look, tip, report, say }: BodyProps) {
  const oc = useOptCarry('rollheat', opt, setOpt); // (잇기 대조표 R6: the diagnosis' evidence row of the modes → colour 'mode')
  const th = theme();
  // (S5-31 §3 ①: rc8's empty cells (#F4F5F7) · the gaps between bars (#FFFFFF) · the cells' colour stops — light as rc8's,
  //  dark: the frame's paper and a faint rule, rc8's own dark stops (palette *_DARK) — not a bright band)
  const OWN: Record<string, [string, string]> = { 'heat-empty': ['#F4F5F7', 'chart-rule-faint'], 'heat-gap': ['#FFFFFF', 'chart-paper'],
    ...Object.fromEntries(DIV_STOPS.flatMap((x, i) => [[`heat-div-${i}`, [x, DIV_STOPS_DARK[i]]]])), ...Object.fromEntries(SEQ_STOPS.flatMap((x, i) => [[`heat-seq-${i}`, [x, SEQ_STOPS_DARK[i]]]])) };
  const ownColor = (n: string) => { const [l, d] = OWN[n]; return theme() === 'dark' ? (d.startsWith('#') ? d : color(d)) : l; };
  const paint = useMemo<Paint>(() => ({ color: (n) => (OWN[n] ? ownColor(n) : color(n)), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const { model, eq, product, picked, selUid, period, rolls, rollOfUid, rollRef, rollRefs } = useModelRolls(resolved, view, win, fence);
  const setO = useRef(setOpt); setO.current = setOpt;
  const optKey = JSON.stringify(opt);
  const optHost = useMemo<WinOptHost>(() => ({
    get: (k) => (k === 'heat.speed' ? Number(opt.speed ?? 1) : KEYS[k] ? opt[KEYS[k]] : undefined), // (the speed's values are its words: '0.5' …)
    set: (k, v) => { if (KEYS[k]) setO.current(KEYS[k], k === 'heat.speed' ? String(v) : v); },
  }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const partH = useRef<Record<string, () => boolean | void>>({}), ownH = useRef<Record<string, () => boolean | void>>({});
  const handlers = useMemo(() => ({ get current() { return { ...partH.current, ...ownH.current }; } }), []);
  const link = useFprunLink({ win, root: model?.root ?? null, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers: partH });
  const zFor = zoomFor(model?.root, eq, product, rolls), zForR = useRef(zFor); zForR.current = zFor;
  const zoom = groupZoom(view.get('zoom'), zFor);
  const parity = ((view.get('parity') as string | undefined) ?? 'all') as 'all' | 'odd' | 'even';
  const axisMode = ((view.get('axisMode') as string | undefined) ?? 'layers') as 'layers' | 'equal';
  const viewR = useRef(view); viewR.current = view;
  const optR = useRef(opt); optR.current = opt;
  // (검토 S7-57b §1-2 · L9: '모드'(Tx · Ty …)는 색이 '모드'일 때만 그림에 닿음 — 색이 '지금'인 채 모드를 바꾸면 그림이 그대로라 안 먹는 듯
  //  보였음 → 모드를 고르면 색도 '모드'로)
  const subWas = useRef(opt.sub);
  useEffect(() => { if (opt.sub !== subWas.current) { subWas.current = opt.sub; if ((opt.colour ?? 'now') === 'now') setO.current('colour', 'mode'); } }, [opt.sub, opt.colour]);
  const winView = useMemo<WinView>(() => ({
    parity, paritySplit: false, axisMode, fpMark: 'dot', fpJoinAll: false, zoom, playing: 'stopped',
    setParity: (p) => viewR.current.set('parity', p), setParitySplit: () => {}, setZoom: (z) => viewR.current.set('zoom', z), setFpMark: () => {}, setFpJoinAll: () => {},
    now: () => ({ zoom: groupZoom(viewR.current.get('zoom'), zForR.current), playing: 'stopped' }),
    dataset: model?.root ?? null, hosted: true,
  }), [parity, axisMode, zoom ? zoom.join('-') : '', model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const store = useWinStoreOf(() => ({
    axisTool: { get: () => optR.current.tool ?? 'select', set: (v) => setO.current('tool', v) },
    rollZoom: { get: () => groupZoom(viewR.current.get('zoom'), zForR.current), set: (v) => viewR.current.set('zoom', v) },
  }), [zoom ? zoom.join('-') : '', String(opt.tool)]);
  const pLine = periodLine(period);
  const own = rolls.length && !picked.length ? t('baro.chain.head.firstRoll') : null;
  useEffect(() => { report?.({ line: [own, pLine].filter(Boolean).join(' · ') || null, lineClear: pLine ? PERIOD_CLEAR : null }); }, [own, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  ownH.current = { ...(period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}) };
  useWindowHandlers(win, handlers, () => true);
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true, dataset: model?.root ?? null }), [model?.root]);
  const onBar = (uid: string) => { // a cell clicked: the group's current bar (the tree places it under its roll first)
    if (!model) return;
    const ref: TargetRef = { root: model.root, kind: 'bar', id: uid };
    const roll = rollOfUid(uid);
    if (roll) baroTree()?.place(ref, rollRef(roll));
    pick(ref, {});
  };
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-heat-body baro-old" data-testid="heat-body" data-sel-layer={(view.get('sel') as { layer?: number | null } | undefined)?.layer ?? undefined} data-model={model?.id} data-rolls={rolls.join(',')} data-param={String(opt.param ?? 'tx')} data-colour={String(opt.colour ?? 'now')} data-sub={String(opt.sub ?? 'Tx')}
      data-view={String(opt.view ?? 'join')} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      <OptCarryLine oc={oc} testid="heat-carried" />
      {model && rolls.length > 0 && (
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><WinOptContext.Provider value={optHost}><WinViewContext.Provider value={winView}><WinLinkContext.Provider value={link}><WinStoreContext.Provider value={store}>
            <LayerHeatmaps eq={eq} product={product} rolls={rolls} fallback={!picked.length} selUid={selUid} onBar={onBar} />
          </WinStoreContext.Provider></WinLinkContext.Provider></WinViewContext.Provider></WinOptContext.Provider></WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
    </div>
  );
}
