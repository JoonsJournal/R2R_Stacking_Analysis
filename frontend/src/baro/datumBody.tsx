// 5단계 차례 6 걸음 4 ~ 6 (S5_차례6_걸음0_Datum추세.md · review S5-12 §5): Datum 추세 in a 2판 window — rc8's RollDatum given
// its rolls (the rolls picked in the matrix's order; only the model: the period's first roll — as 품질 사슬 · 롤 경향), its
// answers (the frame's store: the rolls' Datum trend · two bars' camera move), the scatter's two indexes (the window's
// options — Q1), the move map's two bars (this window's — Q2: a bar, then Shift+click another; said in the head with its
// ×), the footprint's playing (the window's command — Q3) and "FP 연속 차트에서 보기" (Q4: the bar becomes the group's
// current bar; the group's FP run chart takes it to 1~20층 — none there: one is opened). The analysis condition is the
// group's (set from the span's menu — no trend asked here); the group's zoom · the kind's tool through the window's store;
// the channels through the FP run chart's adapter.
import { useEffect, useMemo, useRef, useState } from 'react';
import { withPeriod } from './period';
import { MemoryRouter } from 'react-router-dom';
import type { DatumMap, DatumTrend } from '../api';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay, cellWhy } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf, type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinLinkContext } from '../lib/winLink';
import { WinRtContext } from '../lib/winRt';
import { WinHostContext, WinStoreContext, useWinStoreOf, type WinHost } from '../lib/winStore';
import { WinViewContext, type WinView } from '../lib/winView';
import { RollDatum, type DatumGiven } from '../views/roll/RollDatum';
import { useFprunLink } from './fprunLink';
import { groupZoom, zoomFor } from './groupZoom';
import { useModelRolls } from './modelRolls';
import { askSettings, useOldSettings } from './oldSettings';
import { periodLine, PERIOD_CLEAR } from './periodLine';
import { useRtHost } from './rtHost';
import { SettingsSay } from './SettingsSay';
import { baroTree } from './treeRef';
import './oldParts.css';

/** How long the group's FP run chart has to say it took the bar before one is opened (Q4). */
const ACK_MS = 400;
const ready = <T,>(c: { state: string; data?: unknown } | null | undefined): T | null => (c && (c.state === 'ready' || c.state === 'stale') ? (c.data as T) : null);

export function DatumBody({ resolved, opt, setOpt, win, view, fence, setFence, pick, menu, look, tip, report, say, open }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const { model, eq, product, picked, selUid, period, rM, rolls, rollOfUid, rollRef, rollRefs } = useModelRolls(resolved, view, win, fence);
  const qR = useMemo<Pick<Question, 'root' | 'target'> | null>(() => (model && rollRefs.length ? { root: model.root, target: `ok|whole|${rollRefs.map((x) => `${keyOf(x)}[]`).join(',')}` } : null), [rollRefs, model?.root]); // eslint-disable-line react-hooks/exhaustive-deps
  const setO = useRef(setOpt); setO.current = setOpt;
  const rt = useRtHost({ win, q: qR, o: opt, setOpt: (k, v) => setO.current(k, v), ask: false });
  // the answers: the rolls' Datum trend · two bars' move (when two are picked)
  const qD = useMemo<Question | null>(() => (qR ? { what: 'datumtrend', root: qR.root, target: qR.target } : null), [qR]);
  const rD = useResult(`${win}:dt`, qD, 'sum');
  const d = ready<DatumTrend>(rD.cell);
  const [pair, setPair] = useState<[number, number] | null>(null); // (Q2: this window's)
  const rollKey = rolls.join(',');
  useEffect(() => { setPair(null); }, [rollKey]); // (other rolls: other bars)
  const qM = useMemo<Question | null>(() => (qR && pair ? { what: 'datummap', root: qR.root, target: qR.target, opt: { a: pair[0], b: pair[1] } } : null), [qR, pair?.[0], pair?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const rMap = useResult(`${win}:dm`, qM, 'sum');
  const [play, setPlay] = useState<number | null>(null); // (Q3: the command plays it — pressed again: it stops)
  const given = useMemo<DatumGiven>(() => ({
    d, err: rD.cell?.state === 'failed' ? cellWhy(rD.cell.why) : null, retry: rD.start, map: ready<DatumMap>(rMap.cell),
    sx: String(opt.sx ?? 'translation_md'), sy: String(opt.sy ?? 'final_margin'), pair, setPair, play, setPlay,
  }), [d, rD.cell, rMap.cell, opt.sx, opt.sy, pair, play]); // eslint-disable-line react-hooks/exhaustive-deps
  // (the part's handlers — its `handle` replaces them — and this body's own, merged when a command runs)
  const partH = useRef<Record<string, () => boolean | void>>({}), ownH = useRef<Record<string, () => boolean | void>>({});
  const handlers = useMemo(() => ({ get current() { return { ...partH.current, ...ownH.current }; } }), []);
  const link = useFprunLink({ win, root: model?.root ?? null, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers: partH });
  const zFor = zoomFor(model?.root, eq, product, rolls), zForR = useRef(zFor); zForR.current = zFor; // (the FP run chart's kept zoom is ours for the same rolls)
  const zoom = groupZoom(view.get('zoom'), zFor);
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
    axisTool: { get: () => optR.current.tool ?? 'select', set: (v) => setO.current('tool', v) }, // (the kind's tool option)
    rollZoom: { get: () => groupZoom(viewR.current.get('zoom'), zForR.current), set: (v) => viewR.current.set('zoom', v) },
  }), [zoom ? zoom.join('-') : '', String(opt.tool)]);
  // its head: only the model — the first roll · the move map's two bars (Q2, with its ×) · the group's period (its ×
  // when no map is shown)
  const pLine = periodLine(period);
  const own = rolls.length && !picked.length ? t('baro.chain.head.firstRoll') : null;
  const pairLine = pair && d?.bars[pair[0]] && d.bars[pair[1]] ? t('baro.datum.head.pair', { a: d.bars[pair[0]].label, b: d.bars[pair[1]].label }) : null;
  const lineClear = pairLine ? { term: 'baro.datum.pairClear', cmd: 'datum.pairClear' } : pLine ? PERIOD_CLEAR : null;
  useEffect(() => { report?.({ line: [own, pairLine, pLine].filter(Boolean).join(' · ') || null, lineClear }); }, [own, pairLine, pLine]); // eslint-disable-line react-hooks/exhaustive-deps
  const selOn = !!(selUid && d?.bars.some((b) => b.uid === selUid));
  const toFp = () => { // (Q4) the group's current bar is this one already (a click picked it) — the FP run chart takes it to 1~20층
    if (!selUid) return false;
    const nonce = Date.now();
    view.live('fpFocus', { uid: selUid, nonce }, 'ptr'); // (told to the group's FP run chart — and read by one opened for it)
    setTimeout(() => { if (viewR.current.get('fpFocusAck') !== nonce) open?.('fprun'); }, ACK_MS);
  };
  ownH.current = {
    'datum.play': () => { if (!d?.bars.length) return false; setPlay((p) => (p == null ? 0 : null)); },
    'datum.toFp': toFp,
    ...(pair ? { 'datum.pairClear': () => { setPair(null); } } : {}),
    ...(period ? { 'period.clear': () => { setFence(withPeriod(fence, null)); } } : {}),
  };
  useWindowHandlers(win, handlers, (id) => (id === 'datum.play' ? !!d?.bars.length : id === 'datum.toFp' ? selOn : true));
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true, dataset: model?.root ?? null }), [model?.root]);
  // a bar clicked: the group's current bar (the tree places it under its roll first — as the matrix)
  const onBar = (uid: string) => {
    if (!model) return;
    const ref: TargetRef = { root: model.root, kind: 'bar', id: uid };
    const roll = rollOfUid(uid);
    if (roll) baroTree()?.place(ref, rollRef(roll));
    pick(ref, {});
  };
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-datum-body baro-old" data-testid="datum-body" data-model={model?.id} data-ds={model?.root} data-rolls={rollKey} data-sx={given.sx} data-sy={given.sy}
      data-pair={pair ? pair.join('-') : ''} data-play={play ?? ''} data-out={rt.cond.out} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {model && rolls.length > 0 && (
        <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><WinViewContext.Provider value={winView}><WinLinkContext.Provider value={link}><WinStoreContext.Provider value={store}><WinRtContext.Provider value={rt}>
            <RollDatum eq={eq} product={product} rolls={rolls} selUid={selUid} onBar={onBar} given={given} />
          </WinRtContext.Provider></WinStoreContext.Provider></WinLinkContext.Provider></WinViewContext.Provider></WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
      <CellSay cell={rolls.length ? rD.cell : rM.cell} start={rolls.length ? rD.start : rM.start} leave={rolls.length ? rD.leave : rM.leave} />
    </div>
  );
}
