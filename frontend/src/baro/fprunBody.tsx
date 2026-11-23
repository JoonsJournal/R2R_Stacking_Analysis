// The FP 연속 차트 window's body (stage 4 차례 4 걸음 4 — ARCH_05 6.9 ① ②): rc8's chart (`views/roll/RollFpRun` — one set
// of parts, the old frame uses the same file) given what it draws from outside — the resolve's rolls (one model's — U-49)
// and its marked bar, its options (the window's · its kind's · its group's · the app's — `optionsOf`; the body does not
// know which), its group's view (the zoom). The chart's own control rows stay until step 11 (the frame's tool row);
// its ways to the old screens (Bar 보기 · 진단 · the animation) are step 6's (the channels) — inside this window's own
// router meanwhile, they go nowhere. The diagnosis rows come with step 7 (asks).
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { setAppSettings } from '../lib/appSettings';
import { MemoryRouter } from 'react-router-dom';
import type { BodyProps } from '../core/windows/kind';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { WinViewContext, type AnimState, type WinView } from '../lib/winView';
import type { Parity } from '../lib/visibleValues';
import { RollFpRun } from '../views/roll/RollFpRun';
import { FPRUN_KEYS as KEYS, FPRUN_RT as RT, rollsOf } from './fprunRolls';

// rc8's chart reads the server's analysis settings (its words · the chart controls' settings) from the old app's one
// copy (`lib/appSettings` — the old frame fills it before any screen). Filled here once, before the first chart.
let settings: Promise<unknown> | null = null;
function useOldSettings(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    settings ??= api.settings().then((v) => { setAppSettings(v); return v; }).catch((e) => { settings = null; throw e; });
    let live = true;
    settings.then(() => { if (live) setOk(true); }, () => {});
    return () => { live = false; };
  }, []);
  return ok;
}

export function FprunBody({ resolved, opt, setOpt, view, win }: BodyProps) {
  const ready = useOldSettings();
  const t = useMemo(() => rollsOf(resolved), [resolved]);
  // values the chart keeps that are not options: the hand-made value axes (now only — ARCH_요약 4장 #26) · 겹쳐 보기
  // (its own analysis window — UI_05 1.5). Kept with this body while it lives.
  const local = useRef(new Map<string, unknown>());
  const [localN, bump] = useState(0);
  const optHost = useMemo<WinOptHost>(() => ({
    get: (k) => (k === 'fprun.rt' ? { band: opt[RT.band], reset: opt[RT.reset], out: opt[RT.out] } : KEYS[k] ? opt[KEYS[k]] : local.current.get(k)),
    set: (k, v) => {
      if (k === 'fprun.rt') { const x = v as Record<string, boolean>; for (const [a, b] of Object.entries(RT)) if (x[a] !== opt[b]) setOpt(b, x[a]); return; }
      if (KEYS[k]) { setOpt(KEYS[k], v); return; }
      local.current.set(k, v); bump((n) => n + 1);
    },
  }), [opt, setOpt, localN]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoom = (view.get('zoom') as [number, number] | null | undefined) ?? null;
  const live = useRef({ zoom, playing: 'stopped' as AnimState });
  live.current = { zoom, playing: 'stopped' };
  const winView = useMemo<WinView>(() => ({
    parity: opt.parity as Parity, paritySplit: !!opt.paritySplit, axisMode: opt.axisMode as 'layers' | 'equal',
    fpMark: opt.fpMark as WinView['fpMark'], fpJoinAll: !!opt.fpJoinAll, zoom, playing: 'stopped',
    setParity: (p) => setOpt('parity', p), setParitySplit: (on) => setOpt('paritySplit', on),
    setZoom: (z) => { live.current.zoom = z; view.set('zoom', z); },
    setFpMark: (m) => setOpt('fpMark', m), setFpJoinAll: (on) => setOpt('fpJoinAll', on),
    now: () => live.current,
    dataset: t.dataset, hosted: true,
  }), [opt, setOpt, view, zoom, t.dataset]);
  if (!t.rolls.length || !ready) return null;
  return (
    <div className="baro-fprun-body" data-testid="fprun-body" data-win={win}>
      <MemoryRouter>
        <WinOptContext.Provider value={optHost}>
          <WinViewContext.Provider value={winView}>
            <RollFpRun eq={t.eq} product={t.product} rolls={t.rolls} selUid={t.bar} />
          </WinViewContext.Provider>
        </WinOptContext.Provider>
      </MemoryRouter>
    </div>
  );
}
