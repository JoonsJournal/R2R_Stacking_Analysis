// The FP 연속 차트 window's body (stage 4 차례 4 걸음 4 — ARCH_05 6.9 ① ②): rc8's chart (`views/roll/RollFpRun` — one set
// of parts, the old frame uses the same file) given what it draws from outside — the resolve's rolls (one model's — U-49)
// and its marked bar, its options (the window's · its kind's · its group's · the app's — `optionsOf`; the body does not
// know which), its group's view (the zoom). The chart's own control rows stay until step 11 (the frame's tool row);
// its ways to the old screens (Bar 보기 · 진단 · the animation) are step 6's (the channels) — inside this window's own
// router meanwhile, they go nowhere. The diagnosis rows come with step 7 (asks).
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import './fprun.css';
import { useWindowHandlers } from '../core/app/handlers';
import { color, theme } from '../core/style/theme';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { CellLine, CellSay, Icon } from '../core/frame';
import type { Diagnosis, RollTrend } from '../api';
import { excludeOf } from '../lib/rollTrend';
import { WinRtContext, type WinRt } from '../lib/winRt';
import type { RtCond } from '../store';
import { useResult, type Question } from '../core/results';
import { keyOf } from '../core/targets/types';
import { AXIS_L, AXIS_R } from '../lib/barAxis';
import { WinDataContext, type WinData } from '../lib/winData';
import { t } from '../core/terms';
import { askSettings, onSettings, settingsState, type SettingsState } from './oldSettings';
import { MemoryRouter } from 'react-router-dom';
import type { TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { WinLinkContext } from '../lib/winLink';
import { WinViewContext, type AnimState, type WinView } from '../lib/winView';
import { useFprunLink } from './fprunLink';
import type { Parity } from '../lib/visibleValues';
import { RollFpRun } from '../views/roll/RollFpRun';
import { FPRUN_KEYS as KEYS, FPRUN_RT as RT, rollsOf } from './fprunRolls';

/** The settings' state, as the frame's words (S4-34): reading · failed with why and [다시 읽기]. */
export function SettingsSay({ st, retry }: { st: SettingsState; retry: () => void }) {
  if (st.k === 'ready') return null;
  return (
    <div className={`core-say t-body${st.k === 'failed' ? ' warn' : ''}`} data-testid="fprun-settings" data-state={st.k}>
      <span className="core-say-line1"><Icon name={st.k === 'failed' ? 's-warn' : 's-wait'} size={20} />
        {st.k === 'failed' ? t('baro.fprun.settingsFailed', { why: st.why }) : t('baro.fprun.settingsLoading')}</span>
      {st.k === 'failed' && <button type="button" className="core-btn t-body" onClick={retry}>{t('core.tree.reread')}</button>}
    </div>
  );
}

function useOldSettings(): SettingsState {
  const st = useSyncExternalStore(onSettings, settingsState);
  useEffect(() => { askSettings(); }, []);
  return st;
}

/** The analysis condition's outlier choice: the option's values ↔ the old condition's (UI_05 1.3 #22). */
const OUT_OF: Record<string, RtCond['out']> = { incl: 'in', excl: 'out', only: 'only' };
const OUT_TO: Record<RtCond['out'], string> = { in: 'incl', out: 'excl', only: 'only' };

/** A wheel or a drag rests this long → its last zoom is kept (S4-36). */
const ZOOM_REST = 250;

export function FprunBody({ resolved, opt, setOpt, view, win, pick, menu, look, tip, report, say }: BodyProps) {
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
  const optKey = JSON.stringify(opt);
  const o = useMemo(() => opt, [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const setO = useRef(setOpt); setO.current = setOpt;
  const viewR = useRef(view); viewR.current = view;
  // values the chart keeps that are not options: the hand-made value axes (now only — ARCH_요약 4장 #26) · 겹쳐 보기
  // (its own analysis window — UI_05 1.5). Kept with this body while it lives.
  const local = useRef(new Map<string, unknown>());
  const [localN, bump] = useState(0);
  const optHost = useMemo<WinOptHost>(() => ({
    get: (k) => (k === 'fprun.rt' ? { band: o[RT.band], reset: o[RT.reset], out: o[RT.out] } : KEYS[k] ? o[KEYS[k]] : local.current.get(k)),
    set: (k, v) => {
      if (k === 'fprun.rt') { const x = v as Record<string, boolean>; for (const [a, b] of Object.entries(RT)) if (x[a] !== o[b]) setO.current(b, x[a]); return; }
      if (KEYS[k]) { setO.current(KEYS[k], v); return; }
      local.current.set(k, v); bump((n) => n + 1);
    },
  }), [o, localN]); // eslint-disable-line react-hooks/exhaustive-deps -- (localN: a value of `local` changed — a new host draws it)
  const zoom = (view.get('zoom') as [number, number] | null | undefined) ?? null;
  const zoomKey = zoom ? zoom.join('-') : '';
  const live = useRef({ zoom, playing: 'stopped' as AnimState });
  live.current = { zoom, playing: 'stopped' };
  // S4-36: the zoom while the wheel turns or a drag goes is a live value (shown in the group's windows, sent — not kept);
  // the last one is kept when it rests (ZOOM_REST), or when the window goes
  const rest = useRef<{ t: ReturnType<typeof setTimeout>; z: [number, number] | null } | null>(null);
  const keep = () => { if (rest.current) { clearTimeout(rest.current.t); viewR.current.set('zoom', rest.current.z); rest.current = null; } };
  useEffect(() => keep, []);
  const winView = useMemo<WinView>(() => ({
    parity: o.parity as Parity, paritySplit: !!o.paritySplit, axisMode: o.axisMode as 'layers' | 'equal',
    fpMark: o.fpMark as WinView['fpMark'], fpJoinAll: !!o.fpJoinAll, zoom, playing: 'stopped',
    setParity: (p) => setO.current('parity', p), setParitySplit: (on) => setO.current('paritySplit', on),
    setZoom: (z) => {
      live.current.zoom = z;
      viewR.current.live('zoom', z);
      if (rest.current) clearTimeout(rest.current.t);
      rest.current = { z, t: setTimeout(keep, ZOOM_REST) };
    },
    setFpMark: (m) => setO.current('fpMark', m), setFpJoinAll: (on) => setO.current('fpJoinAll', on),
    now: () => live.current,
    dataset: r.dataset, hosted: true,
  }), [o, zoomKey, r.dataset]); // eslint-disable-line react-hooks/exhaustive-deps
  const rollRefs = useMemo(() => r.rolls.map((x): TargetRef => ({ root: r.dataset ?? '', kind: 'roll', id: `${r.eq}|${r.product}|${x}` })), [r]);
  const handlers = useRef<Record<string, () => boolean | void>>({});
  const link = useFprunLink({ win, root: r.dataset, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers }); // (step 6 · 8 · 9 · 12-나: the channels)
  // step 9: the window's commands that need the drawing ask the chart (what it said it does — `handle`)
  useWindowHandlers(win, { 'fprun.full': () => handlers.current['fprun.full']?.() ?? false, 'fprun.valueFit': () => handlers.current['fprun.valueFit']?.() ?? false,
    'fprun.onlySel': () => handlers.current['fprun.onlySel']?.() ?? false, 'export.xlsx': () => handlers.current['export.xlsx']?.() ?? false,
    'export.img': () => handlers.current['export.img']?.() ?? false },
    (id) => !!handlers.current[id]); // (S4-50: "이 bar 들만" — while a span is chosen · 12-나: the xlsx)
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
        limits: o.lim ? 1 : null, rows: o.rows !== 'cams' ? o.rows : null, part: part !== 'all' ? part : null } };
  }, [r.dataset, rollRefs, o]);
  const res = useResult(win, q, `pts:${pts}`);
  // step 7 (UI_05 1.3 #22 · 23): the analysis condition is the group's (rtOut · rtPick); the roll trend under it and the
  // diagnosis are questions of the store too (the trend first — the bars it calls outliers decide what is left out)
  const cond = useMemo<RtCond>(() => {
    const pick = o.rtPick as { only?: string[] | null; drop?: string[] } | null;
    return { out: OUT_OF[o.rtOut as string] ?? 'in', only: pick?.only ?? null, drop: pick?.drop ?? [] };
  }, [o]);
  const target = q?.target ?? '';
  const qRt = useMemo<Question | null>(() => (q ? { what: 'rolltrend', root: q.root, target } : null), [q?.root, target]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = useResult(`${win}:rt`, qRt, 'sum');
  const baseData = (base.cell?.state === 'ready' || base.cell?.state === 'stale') ? (base.cell.data as RollTrend) : null;
  const exclude = useMemo(() => excludeOf(baseData, cond), [baseData, cond]);
  const exKey = exclude.join(',');
  const qCut = useMemo<Question | null>(() => (q && exclude.length ? { what: 'rolltrend', root: q.root, target, opt: { exclude } } : null), [q?.root, target, exKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cut = useResult(`${win}:rtc`, qCut, 'sum');
  const qDiag = useMemo<Question | null>(() => (q && baseData ? { what: 'diagnosis', root: q.root, target, opt: exclude.length ? { exclude } : {} } : null), [q?.root, target, exKey, !!baseData]); // eslint-disable-line react-hooks/exhaustive-deps
  const dg = useResult(`${win}:dg`, qDiag, 'sum');
  const ready = (c: typeof dg.cell) => (c && (c.state === 'ready' || c.state === 'stale') ? c.data : null);
  const rt = useMemo<WinRt>(() => ({
    d: (exclude.length ? ready(cut.cell) : baseData) as RollTrend | null,
    cond,
    outliers: new Set((baseData?.rolls ?? []).flatMap((x) => (x.outlier_bars ?? []).map((b) => b.uid))),
    diag: ready(dg.cell) as Diagnosis | null,
    diagErr: dg.cell?.state === 'failed' ? dg.cell.why ?? '' : null,
    diagRetry: dg.start,
    set: (c) => {
      const next = { ...cond, ...c };
      if (next.out !== cond.out) setO.current('rtOut', OUT_TO[next.out]);
      if (next.only !== cond.only || next.drop !== cond.drop) setO.current('rtPick', next.only || next.drop.length ? { only: next.only, drop: next.drop } : null);
    },
    drop: (uids) => { const d = [...new Set([...cond.drop, ...uids])]; setO.current('rtPick', { only: cond.only, drop: d }); },
    diagSay: dg.cell && dg.cell.state !== 'ready' ? <CellLine cell={dg.cell} label={t('baro.fprun.diag')} start={dg.start} leave={dg.leave} /> : null,
  }), [cond, baseData, exKey, cut.cell, dg.cell]); // eslint-disable-line react-hooks/exhaustive-deps
  const cell = res.cell;
  const answer = cell && (cell.state === 'ready' || cell.state === 'stale' || (cell.state === 'changing' && cell.data != null)) ? cell.data : null;
  const data = useMemo<WinData>(() => ({ full: { data: answer, err: cell?.state === 'failed' ? cell.why ?? '' : null, retry: res.start } }), [answer, cell?.state, cell?.why]); // eslint-disable-line react-hooks/exhaustive-deps
  // step 11: the inner rows are hidden — the frame's tool row draws the window's options · commands (ARCH_05 6.9 ⑦)
  const chart = useMemo(() => <RollFpRun eq={r.eq} product={r.product} rolls={r.rolls} selUid={r.bar} chrome="frame" onFrame={(f) => reportRef.current?.({ line: f.line, notes: f.notes })} />, [r]);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (!r.rolls.length) return null;
  return (
    <div className="baro-fprun-body" data-testid="fprun-body" data-win={win} ref={box} data-cell={cell?.state ?? ''}>
      <MemoryRouter>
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
