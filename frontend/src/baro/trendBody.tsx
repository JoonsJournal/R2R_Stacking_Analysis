// 5단계 차례 5 걸음 4 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10): 롤 경향 in a 2판 window — rc8's RollTrend given its
// rolls (the rolls picked in the matrix's order; only the model: the period's first roll — Q4) and its view · value · lines
// (the window's options). The analysis condition is the group's (the FP run chart's rtOut · rtPick) and the trend · the
// trend under the condition · the diagnosis are the frame's questions over the same rolls (baro/rtHost — the same as the
// FP run chart's, so the store asks once). The group's zoom and the diagnosis' stress (`focus` — Q3) through the window's
// store; the channels through the FP run chart's adapter.
import { useEffect, useMemo, useRef } from 'react';
import { withPeriod } from './period';
import { MemoryRouter } from 'react-router-dom';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay } from '../core/frame';
import type { Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf, type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import type { RefBands } from '../lib/band';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinLinkContext } from '../lib/winLink';
import { WinRtContext } from '../lib/winRt';
import { WinHostContext, WinStoreContext, useWinStoreOf, type WinHost } from '../lib/winStore';
import { WinViewContext, type WinView } from '../lib/winView';
import { RollTrend, type TrendAction, type TrendGiven } from '../views/roll/RollTrend';
import { ctxTargetOf } from './CtxBand';
import { useCtx } from './ctx';
import { useFprunLink } from './fprunLink';
import { groupZoom, zoomFor } from './groupZoom';
import { useModelRolls } from './modelRolls';
import { askSettings, useOldSettings } from './oldSettings';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { useRtHost } from './rtHost';
import { SettingsSay } from './SettingsSay';
import { baroTree } from './treeRef';
import './oldParts.css';

export function TrendBody({ resolved, opt, setOpt, win, view, fence, setFence, pick, menu, look, tip, report, say }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const { model, eq, product, picked, selUid, period, rM, rolls, rollOfUid, rollRef, rollRefs } = useModelRolls(resolved, view, win, fence);
  // the trend · the condition · the diagnosis — the FP run chart's very questions over these rolls
  const qR = useMemo<Pick<Question, 'root' | 'target'> | null>(() => (model && rollRefs.length ? { root: model.root, target: `ok|whole|${rollRefs.map((x) => `${keyOf(x)}[]`).join(',')}` } : null), [rollRefs, model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const setO = useRef(setOpt); setO.current = setOpt;
  const rt = useRtHost({ win, q: qR, o: opt, setOpt: (k, v) => setO.current(k, v) });
  const given = useMemo<TrendGiven>(() => ({ view: (opt.view as TrendGiven['view']) ?? 'modes', value: (opt.value as TrendGiven['value']) ?? 'g', show: { line: opt.line !== false, cp: opt.cp !== false, err: opt.err !== false } }), [opt.view, opt.value, opt.line, opt.cp, opt.err]);
  // (7-나 R3 · 검토 S7-148 §2-2: the same equipment × model's other rolls — ctx.band, read; a band behind each row)
  //  (the rolls drawn — a model alone draws the period's first roll: its ctx target is that roll, not the model)
  const uKey = rollRefs.map(keyOf).join(',');
  const ctxT = useMemo(() => ctxTargetOf(rollRefs, model?.root ?? null), [uKey, model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const cx = useCtx(win, 'roll', ctxT);
  const refBands = cx.band.state === 'ready' ? (cx.band.data as RefBands) : null;
  const refNone = cx.band.state === 'none' && (cx.band.data as { of?: number } | undefined)?.of ? cx.band.why ?? null : null;
  // (7-나 R7: the equipment's records between the drawn rolls — none: said beside the band's words)
  const actions = cx.action.state === 'ready' ? ((cx.action.data as { records?: TrendAction[] })?.records ?? null) : null;
  const actNone = cx.action.state === 'none' && cx.action.why === '조치 기록 없음' ? (((cx.action.data as { all?: number } | undefined)?.all ?? 0) > 0 ? t('baro.rt.actNoneHere', { n: (cx.action.data as { all?: number }).all ?? 0 }) : t('baro.rt.actNone')) : null;
  // (the part's handlers — its `handle` replaces them — and this body's own, merged when a command runs)
  const partH = useRef<Record<string, () => boolean | void>>({}), ownH = useRef<Record<string, () => boolean | void>>({});
  const handlers = useMemo(() => ({ get current() { return { ...partH.current, ...ownH.current }; } }), []);
  const link = useFprunLink({ win, root: model?.root ?? null, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers: partH });
  const zFor = zoomFor(model?.root, eq, product, rolls), zForR = useRef(zFor); zForR.current = zFor; // (the FP run chart's kept zoom is ours for the same rolls)
  const zoom = groupZoom(view.get('zoom'), zFor);
  const focus = (view.get('focus') as { bars: string[]; label: string } | null | undefined) ?? null;
  const axisMode = ((view.get('axisMode') as string | undefined) ?? 'layers') as 'layers' | 'equal';
  const viewR = useRef(view); viewR.current = view;
  const optR = useRef(opt); optR.current = opt;
  const winView = useMemo<WinView>(() => ({
    parity: 'all', paritySplit: false, axisMode, fpMark: 'dot', fpJoinAll: false, zoom, playing: 'stopped',
    setParity: () => {}, setParitySplit: () => {}, setZoom: (z) => viewR.current.set('zoom', z), setFpMark: () => {}, setFpJoinAll: () => {},
    now: () => ({ zoom: groupZoom(viewR.current.get('zoom'), zForR.current), playing: 'stopped' }),
    dataset: model?.root ?? null, hosted: true,
  }), [axisMode, zoom ? zoom.join('-') : '', model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const store = useWinStoreOf(() => ({
    axisTool: { get: () => optR.current.tool ?? 'select', set: (v) => setO.current('tool', v) }, // (걸음 7: the kind's tool option)
    rollZoom: { get: () => groupZoom(viewR.current.get('zoom'), zForR.current), set: (v) => viewR.current.set('zoom', v) },
    rtFocus: { get: () => (viewR.current.get('focus') as unknown) ?? null, set: (v) => viewR.current.set('focus', v) }, // (Q3 — the group's)
  }), [zoom ? zoom.join('-') : '', focus ? focus.label : '', String(opt.tool)]);
  // its head: only the model — the first roll (Q4) · the group's period with its ×
  const pLine = periodLine(period);
  const own = rolls.length && !picked.length ? t('baro.chain.head.firstRoll') : null;
  useEffect(() => { report?.({ line: [own, pLine].filter(Boolean).join(' · ') || null, lineClear: pLine ? PERIOD_CLEAR : null }); }, [own, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  ownH.current = { ...(period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}) };
  useWindowHandlers(win, handlers);
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true, dataset: model?.root ?? null }), [model?.root]);
  const onBar = (uid: string) => {
    if (!model) return;
    const ref: TargetRef = { root: model.root, kind: 'bar', id: uid };
    const roll = rollOfUid(uid);
    if (roll) baroTree()?.place(ref, rollRef(roll));
    pick(ref, {});
  };
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-trend-body baro-old" data-testid="trend-body" data-model={model?.id} data-ds={model?.root} data-rolls={rolls.join(',')} data-view={given.view} data-value={given.value}
      data-out={rt.cond.out} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {model && rolls.length > 0 && (
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><WinViewContext.Provider value={winView}><WinLinkContext.Provider value={link}><WinStoreContext.Provider value={store}><WinRtContext.Provider value={rt}>
            {(refNone || actNone) && <div className="small muted" data-testid="rt-ctx-line">{refNone && <span data-testid="rt-ref-none">{t('baro.rt.refNone', { why: refNone })}</span>}{refNone && actNone ? ' · ' : ''}{actNone && <span data-testid="rt-act-none">{actNone}</span>}</div>}
            <RollTrend eq={eq} product={product} rolls={rolls} selUid={selUid} onBar={onBar} given={given} refBands={refBands} actions={actions} />
          </WinRtContext.Provider></WinStoreContext.Provider></WinLinkContext.Provider></WinViewContext.Provider></WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
      {!rolls.length && <CellSay cell={rM.cell} start={rM.start} leave={rM.leave} />}
    </div>
  );
}
