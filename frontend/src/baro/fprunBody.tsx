// The FP 연속 차트 window's body (stage 4 차례 4 걸음 4 — ARCH_05 6.9 ① ②): rc8's chart (`views/roll/RollFpRun` — one set
// of parts, the old frame uses the same file) given what it draws from outside — the resolve's rolls (one model's — U-49)
// and its marked bar, its options (the window's · its kind's · its group's · the app's — `optionsOf`; the body does not
// know which), its group's view (the zoom). The chart's own control rows stay until step 11 (the frame's tool row);
// its ways to the old screens (Bar 보기 · 진단 · the animation) are step 6's (the channels) — inside this window's own
// router meanwhile, they go nowhere. The diagnosis rows come with step 7 (asks).
import { m1Carry } from './optCarry';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fpCarryNow, subscribeCarry, takeFpCarry } from './carry';
import './fprun.css';
import { useWindowHandlers } from '../core/app/handlers';
import { color, theme } from '../core/style/theme';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { CellSay, cellWhy } from '../core/frame';
import { t } from '../core/terms';
import { WinRtContext } from '../lib/winRt';
import { useRtHost } from './rtHost';
import { useResult, type Question } from '../core/results';
import { keyOf } from '../core/targets/types';
import { AXIS_L, AXIS_R } from '../lib/barAxis';
import { WinDataContext, type WinData } from '../lib/winData';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { MemoryRouter } from 'react-router-dom';
import type { TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { WinLinkContext } from '../lib/winLink';
import { WinViewContext, type AnimState, type WinView } from '../lib/winView';
import { useFprunLink } from './fprunLink';
import { ctxTargetOf } from './CtxBand';
import { useCtx } from './ctx';
import type { PhSpan } from '../views/roll/RollFpRun';
import type { Parity } from '../lib/visibleValues';
import { RollFpRun } from '../views/roll/RollFpRun';
import { TURN_KEY, allAt, degsSig, groupTurn, groupTurnOf, letGoIfElsewhere } from '../lib/turnRun';
import { FPRUN_KEYS as KEYS, FPRUN_RT as RT, rollsOf } from './fprunRolls';



/** The analysis condition's outlier choice: the option's values ↔ the old condition's (UI_05 1.3 #22). */

/** A wheel or a drag rests this long → its last zoom is kept (S4-36). */
const ZOOM_REST = 250;

/** U-136: the two options as the server's one (rec · est · both — none: not asked; the answer as before). */
const dummyOf = (o: Record<string, unknown>): string | null => (o.dummyRec ? (o.dummyEst ? 'both' : 'rec') : o.dummyEst ? 'est' : null);

/** The group's `fpFocus` if it was given just now (Datum 추세's command — 5단계 차례 6 Q4). */
const FOCUS_MS = 10000;
const freshFocus = (v: unknown): { uid: string; nonce: number } | null => {
  const f = v as { uid?: string; nonce?: number } | null | undefined;
  return f && typeof f.uid === 'string' && typeof f.nonce === 'number' && Date.now() - f.nonce < FOCUS_MS ? { uid: f.uid, nonce: f.nonce } : null;
};

export function FprunBody({ resolved, opt, setOpt, view, win, pick, menu, look, tip, report, say, bound, open }: BodyProps) {
  const reportRef = useRef(report); reportRef.current = report; // (step 11: the chart's head line · notes go to the frame)
  // 12-가 (ARCH_05 6.9 ⑥-가 · S2-26): the chart draws with the theme's colour names and the frame's text sizes
  const th = theme();
  // (review S4-24 §2: the new look in both themes — 12 px · the line rule · no note on the canvas; rc8's look is a path for
  //  the 'same numbers' test only (`?look=rc8` in the address — not offered on screen): the values' path is checked there)
  const rc8Look = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('look') === 'rc8';
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: rc8Look ? 'old' : 'new' }), [th, rc8Look]); // eslint-disable-line react-hooks/exhaustive-deps -- (th: a new paint on a theme change — the chart draws again)
  const settings = useOldSettings();
  // (S4-36: the frame draws again for many reasons — what the chart is given stays the same object until it changes, so
  // the chart's body is not drawn again for nothing)
  const rKey = JSON.stringify(rollsOf(resolved));
  const r = useMemo(() => rollsOf(resolved), [rKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // (7-나 걸음 4 · §3-3 R4: the phenomena's places the cause answers already made — an orange band on the layer axis; read, never asked)
  const ctxT = useMemo(() => ctxTargetOf(resolved.units.map((u) => u.ref), resolved.units[0]?.ref.root ?? null), [rKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cx = useCtx(win, 'roll', ctxT);
  const phSpans = useMemo<PhSpan[] | undefined>(() => {
    if (opt.phSpan === false || cx.span.state !== 'ready') return undefined;
    const per = ((cx.span.data as { rolls?: Record<string, { places: { ph: string; bars?: [number, number]; ridge_x?: number[]; period?: number | null; whole_roll?: boolean }[] } | null> })?.rolls) ?? {};
    return Object.entries(per).flatMap(([roll, v]) => (v?.places ?? []).map((pl) => {
      const name = t(`baro.eqmap.ph.${pl.ph}`);
      const text = pl.bars ? t('baro.fprun.ph.bars', { ph: name, a: pl.bars[0], b: pl.bars[1] })
        : pl.ridge_x ? t('baro.fprun.ph.sway', { ph: name, n: pl.ridge_x.length, p: pl.period != null ? Math.round(pl.period) : '—' })
          : t('baro.fprun.ph.whole', { ph: name });
      return { roll: roll.split('|').pop() ?? roll, ph: pl.ph, bars: pl.bars, ridge: pl.ridge_x, whole: !!pl.whole_roll, text };
    }));
  }, [cx.span, opt.phSpan]);
  const optKey = JSON.stringify(opt);
  const o = useMemo(() => opt, [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const setO = useRef(setOpt); setO.current = setOpt;
  // (U-183 B · 검토 S7-94a W-5: from the cause camera card — that camera's rows · the other three's median · that axis flipped; taken once)
  const fpc = useSyncExternalStore(subscribeCarry, () => fpCarryNow());
  useEffect(() => { if (!fpc) return; const c = takeFpCarry(fpc.id); if (!c) return;
    if (c.turn) { // (U-202 · 검토 S7-163f §1-2: the turn card — the group's '돌려 보기' on that camera · angle, and all eight rows to compare)
      setO.current('shown', ['FP1', 'FP2', 'FP3', 'FP4'].flatMap((x) => [`${x}x`, `${x}y`])); setO.current('flip', 'off');
      viewR.current.set(TURN_KEY, groupTurn(r.eq, r.dataset, allAt([c.cam], c.turn === 90 || c.turn === 180 || c.turn === 270 ? c.turn : 0))); // (U-212 §2-7: that camera alone · the others off)
      return;
    }
    setO.current('shown', [`${c.cam}x`, `${c.cam}y`]); setO.current('others', true); setO.current('flip', c.axis); }, [fpc?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewR = useRef(view); viewR.current = view;
  // values the chart keeps that are not options: the hand-made value axes (now only — ARCH_요약 4장 #26) · 겹쳐 보기
  // (its own analysis window — UI_05 1.5). Kept with this body while it lives.
  const local = useRef(new Map<string, unknown>());
  const [localN, bump] = useState(0);
  const optHost = useMemo<WinOptHost>(() => ({
    get: (k) => (k === 'fprun.rt' ? { band: o[RT.band], reset: o[RT.reset], out: o[RT.out] } : k === 'fprun.dummy' ? dummyOf(o) : k === 'fprun.bound' ? !!boundR.current : KEYS[k] ? o[KEYS[k]] : local.current.get(k)),
    set: (k, v) => {
      if (k === 'fprun.rt') { const x = v as Record<string, boolean>; for (const [a, b] of Object.entries(RT)) if (x[a] !== o[b]) setO.current(b, x[a]); return; }
      if (KEYS[k]) { setO.current(KEYS[k], v); return; }
      local.current.set(k, v); bump((n) => n + 1);
    },
  }), [o, localN]); // eslint-disable-line react-hooks/exhaustive-deps -- (localN: a value of `local` changed — a new host draws it)
  const zoom = (view.get('zoom') as [number, number] | null | undefined) ?? null;
  const zoomKey = zoom ? zoom.join('-') : '';
  // U-202 (검토 S7-163f §1-1): the group's '돌려 보기' — on this equipment (another: off · its cameras forgotten)
  const turnHere = groupTurnOf(view.get(TURN_KEY), r.eq, r.dataset);
  useEffect(() => letGoIfElsewhere(viewR.current.get(TURN_KEY), r.eq, r.dataset, () => viewR.current.set(TURN_KEY, null)), [r.eq, r.dataset]);
  const turnSig = degsSig(turnHere); // (U-212: 'FP1:180,FP3:90' · '' none)
  const playing = ((view.get('playing') as AnimState | undefined) ?? 'stopped'); // (애니메이션 걸음 5: the group's animation playing)
  const live = useRef({ zoom, playing: 'stopped' as AnimState });
  live.current = { zoom, playing };
  // S4-36: the zoom while the wheel turns or a drag goes is a live value (shown in the group's windows, sent — not kept);
  // the last one is kept when it rests (ZOOM_REST), or when the window goes
  const rest = useRef<{ t: ReturnType<typeof setTimeout>; z: [number, number] | null } | null>(null);
  const answerR = useRef<unknown>(null);
  const boundR = useRef(bound); boundR.current = bound;
  const oR = useRef(o); oR.current = o;
  // F2 ④ (S5_F2_걸음0 §2 — side by side): the zoom's share of this window's bar axis is the group's (each window keeps its
  // own zoom in its own axis — `ownWhenBound`); a share told by another window becomes this one's zoom (not told again)
  const nBars = (): number => ((answerR.current as { bars?: unknown[] } | null)?.bars?.length ?? 0);
  const keep = () => {
    if (!rest.current) return;
    clearTimeout(rest.current.t);
    const z = rest.current.z, n = nBars();
    viewR.current.set('zoom', z);
    if (n && boundR.current && oR.current.xmode !== 'time') viewR.current.set('zoomShare', { s: z ? [z[0] / n, z[1] / n] : null, from: win, at: Date.now() }); // (side by side only — a following group shares the zoom itself)
    rest.current = null;
  };
  useEffect(() => keep, []); // eslint-disable-line react-hooks/exhaustive-deps -- (the last zoom kept when the window goes)
  const winView = useMemo<WinView>(() => ({
    parity: o.parity as Parity, paritySplit: !!o.paritySplit, axisMode: o.axisMode as 'layers' | 'equal',
    fpMark: o.fpMark as WinView['fpMark'], fpJoinAll: !!o.fpJoinAll, zoom, playing,
    setParity: (p) => setO.current('parity', p), setParitySplit: (on) => setO.current('paritySplit', on),
    setZoom: (z) => {
      live.current.zoom = z;
      viewR.current.live('zoom', z);
      if (rest.current) clearTimeout(rest.current.t);
      rest.current = { z, t: setTimeout(keep, ZOOM_REST) };
    },
    setFpMark: (m) => setO.current('fpMark', m), setFpJoinAll: (on) => setO.current('fpJoinAll', on),
    now: () => ({ ...live.current, playing: (viewR.current.get('playing') as AnimState | undefined) ?? 'stopped' }), // (걸음 5: the group's play state as it is now — a live value)
    dataset: r.dataset, hosted: true,
    turn: turnHere, setTurn: (degs) => viewR.current.set(TURN_KEY, groupTurn(r.eq, r.dataset, degs)),
    turnWhatif: open ? (cam, deg) => { m1Carry(cam, deg, r.rolls, t('baro.kind.fprun')); open('whatif'); } : null,
  }), [o, zoomKey, r.dataset, playing, turnSig, r.rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const rollRefs = useMemo(() => r.rolls.map((x): TargetRef => ({ root: r.dataset ?? '', kind: 'roll', id: `${r.eq}|${r.product}|${x}` })), [r]);
  const handlers = useRef<Record<string, () => boolean | void>>({});
  const link = useFprunLink({ win, root: r.dataset, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers }); // (step 6 · 8 · 9 · 12-나: the channels)
  // step 9: the window's commands that need the drawing ask the chart (what it said it does — `handle`)
  // (S4-60 (ㄴ): the chart's own names — the commands' ids — as they are when asked; nothing listed again here)
  useWindowHandlers(win, handlers);
  // step 7 (ARCH_05 6.9 ⑤): the big question — the rolls (not the marks: a bar marked asks nothing again) and the
  // options of the computation; the piece = the points a row draws (twice the plot's width, as rc8). The frame's store asks it; its waiting · failing · staleness are the frame's words (CellSay).
  const box = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el); setWidth(Math.floor(el.clientWidth));
    return () => ro.disconnect();
  }, [settings.k]);
  // (S4-43: the points rc8 asks — twice the plot's width (the body less the axis' name column and edge) — so the same
  // numbers are drawn; a resize asks again, as rc8)
  const pts = Math.max(400, (Math.max(200, (width || 1200) - AXIS_L - AXIS_R)) * 2);
  const q = useMemo<Question | null>(() => {
    if (!r.dataset || !rollRefs.length) return null;
    const maBy = o.parity === 'all' ? 'layers' : 'parity';
    const part = o.part === 'flow' && o.value === 'rel' ? 'all' : o.part;
    return { what: 'fprun', root: r.dataset, target: `ok|whole|${rollRefs.map((x) => `${keyOf(x)}[]`).join(',')}`,
      opt: { value: o.value, ng: o.ng ? 1 : 0, layers: o.stitch ?? null, ma: o.ma, ma_by: maBy !== 'layers' ? maBy : null,
        limits: o.lim ? 1 : null, rows: o.rows !== 'cams' ? o.rows : null, part: part !== 'all' ? part : null, dummy: dummyOf(o) } };
  }, [r.dataset, rollRefs, o]);
  const res = useResult(win, q, `pts:${pts}`);
  // step 7 (UI_05 1.3 #22 · 23): the analysis condition is the group's (rtOut · rtPick); the roll trend under it and the
  // diagnosis are questions of the store too (5단계 차례 5: one hook — 롤 경향 · 진단 ask the same, so the store asks once)
  const rt = useRtHost({ win, q, o, setOpt: (k, v) => setO.current(k, v) });
  const cell = res.cell;
  const answer = cell && (cell.state === 'ready' || cell.state === 'stale' || (cell.state === 'changing' && cell.data != null)) ? cell.data : null;
  answerR.current = answer;
  const shareAt = useRef(0);
  const share = view.get('zoomShare') as { s: [number, number] | null; from: string; at: number } | undefined;
  useEffect(() => { // F2 ④: another window's share → this window's zoom (its own bars)
    const n = nBars();
    if (!bound || o.xmode === 'time' || !share || share.from === win || share.at <= shareAt.current || !n) return; // (S5-21a ③: 실제 시각 — each window its own times: not matched)
    shareAt.current = share.at;
    const z: [number, number] | null = share.s ? [Math.max(0, Math.floor(share.s[0] * n)), Math.min(n, Math.max(Math.floor(share.s[0] * n) + 1, Math.ceil(share.s[1] * n)))] : null;
    const cur = live.current.zoom;
    if ((z ? z.join('-') : '') !== (cur ? cur.join('-') : '')) viewR.current.set('zoom', z);
  }, [share?.at, answer]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = useMemo<WinData>(() => ({ full: { data: answer, err: cell?.state === 'failed' ? cellWhy(cell.why) : null, retry: res.start } }), [answer, cell?.state, cell?.why]); // eslint-disable-line react-hooks/exhaustive-deps
  // step 11: the inner rows are hidden — the frame's tool row draws the window's options · commands (ARCH_05 6.9 ⑦)
  // 5단계 차례 6 (Q4): Datum 추세's "FP 연속 차트에서 보기" — the group's `fpFocus` (a fresh one: given within FOCUS_MS — a
  // window opened for it takes it, one opened later does not); said back (`fpFocusAck` — Datum opens a chart when none says)
  const [fpFocus, setFpFocus] = useState<{ uid: string; nonce: number } | null>(() => freshFocus(view.get('fpFocus')));
  useEffect(() => view.sub('fpFocus', () => { const f = freshFocus(view.get('fpFocus')); if (f) { setFpFocus(f); view.live('fpFocusAck', f.nonce, 'ptr'); } }), [view]);
  useEffect(() => { if (fpFocus) view.live('fpFocusAck', fpFocus.nonce, 'ptr'); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // U-136: asked for a kind of dummy no bar of these rolls has — a note (the option stays as set; the chart is as without)
  const dumNote = useMemo(() => {
    const a = answer as { dummy?: string; dummy_have?: { rec: number; est: number } } | null;
    if (!a?.dummy || !a.dummy_have) return null;
    const miss = (['rec', 'est'] as const).filter((k) => (a.dummy === k || a.dummy === 'both') && !a.dummy_have![k]);
    return miss.length ? t('baro.fprun.dummy.none', { what: miss.map((k) => t(`baro.fprun.dummy.${k}`)).join(' · ') }) : null;
  }, [answer]);
  const lastFrame = useRef<{ line?: string | null; notes?: { id: string; text: string }[] } | null>(null);
  const dumNoteR = useRef<string | null>(null);
  const sideTime = !!bound && o.xmode === 'time' ? t('baro.fprun.side.time') : null; // (S5-21a ③: compared side by side in 실제 시각 — the zoom is not matched)
  const sideTimeR = useRef<string | null>(null);
  const tell = () => { const f = lastFrame.current; if (f) reportRef.current?.({ line: f.line, notes: [...(f.notes ?? []), ...(dumNoteR.current ? [{ id: 'dummy', text: dumNoteR.current }] : []), ...(sideTimeR.current ? [{ id: 'sideTime', text: sideTimeR.current }] : [])] }); };
  useEffect(() => { dumNoteR.current = dumNote; sideTimeR.current = sideTime; tell(); }, [dumNote, sideTime]);
  const chart = useMemo(() => <RollFpRun eq={r.eq} product={r.product} rolls={r.rolls} selUid={r.bar} phSpans={phSpans} chrome="frame" focus={fpFocus} onFrame={(f) => { lastFrame.current = { line: f.line, notes: f.notes }; tell(); }} />, [r, fpFocus?.nonce, phSpans]); // eslint-disable-line react-hooks/exhaustive-deps
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (!r.rolls.length) return null;
  return (
    <div className="baro-fprun-body" data-testid="fprun-body" data-win={win} ref={box} data-cell={cell?.state ?? ''}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{/* (the old app's flags — no warning: step 14) */}
        <WinOptContext.Provider value={optHost}>
          <WinViewContext.Provider value={winView}>
            <WinLinkContext.Provider value={link}>
              <WinDataContext.Provider value={data}>
                <WinRtContext.Provider value={rt}>
                  <PaintProvider value={paint}>{chart}</PaintProvider>{/* (12-가: colours and text sizes by name — the theme's) */}
                </WinRtContext.Provider>
              </WinDataContext.Provider>
            </WinLinkContext.Provider>
          </WinViewContext.Provider>
        </WinOptContext.Provider>
      </MemoryRouter>
      <CellSay cell={cell} start={res.start} leave={res.leave} />
    </div>
  );
}
