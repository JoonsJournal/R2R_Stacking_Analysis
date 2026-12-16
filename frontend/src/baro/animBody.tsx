// 5단계 차례 7 · 애니메이션 걸음 2 (S5_차례7_걸음0 §1 · rc4): 애니메이션 in a 2판 window — rc8's AnimWindow given its rolls
// (the rolls picked in the matrix's order; only the model: the period's first roll — as 층 히트맵), its options through the
// window host (rc8's session keys anim.* → this kind's — animOptions), the parity · the data set through the window's view.
// rc8 reads its equipment · model · rolls from the address: a memory router holds that address (new rolls: a new one).
// 걸음 3: the keys are the window's commands (animCommands — rc8 gives its doings through the window's link). Not yet:
// the span · the words (걸음 4: the group's bar · the frame's tooltip · quick menu · the detail pane).
import { useEffect, useMemo, useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { WinViewContext, type WinView } from '../lib/winView';
import { WinLinkContext } from '../lib/winLink';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { t } from '../core/terms';
import { useWindowHandlers } from '../core/app/handlers';
import { useFprunLink } from './fprunLink';
import AnimWindow from '../views/roll/AnimWindow';
import { ANIM_KEYS } from './animOptions';
import { m1Carry, OptCarryLine, useOptCarry } from './optCarry';
import { turnDeg, type Turn } from '../lib/turnView';
import { TURN_KEY, groupTurn, groupTurnOf, letGoIfElsewhere, type TurnDeg } from '../lib/turnRun';
import { TurnBar, TurnHead } from '../views/roll/TurnBar';
import { useModelRolls } from './modelRolls';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

/** rc8's address of the animation for these rolls (its page /roll-anim reads them from there). */
function animAddress(eq: string, product: string | null, rolls: string[]): string {
  const q = new URLSearchParams({ eq, rolls: rolls.join(',') });
  if (product) q.set('product', product);
  return `/roll-anim?${q.toString()}`;
}

export function AnimBody({ resolved, opt, setOpt, win, view, fence, pick, menu, look, tip, say, open }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  const { model, eq, product, rolls, rollRefs, selUid } = useModelRolls(resolved, view, win, fence);
  const partH = useRef<Record<string, () => boolean | void>>({}); // (걸음 3: rc8's doings for the window's commands — the keys)
  const link = useFprunLink({ win, root: model?.root ?? null, rolls: rollRefs, view, pick, menu, look, tip, say: (s) => say?.(s), handlers: partH });
  useWindowHandlers(win, partH, () => true);
  const setO = useRef(setOpt); setO.current = setOpt;
  const optKey = JSON.stringify(opt);
  const optHost = useMemo<WinOptHost>(() => ({
    get: (k) => (ANIM_KEYS[k] ? opt[ANIM_KEYS[k]] : undefined),
    set: (k, v) => { if (ANIM_KEYS[k]) setO.current(ANIM_KEYS[k], v); },
  }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const parity = ((view.get('parity') as string | undefined) ?? 'all') as 'all' | 'odd' | 'even';
  const viewR = useRef(view); viewR.current = view;
  // U-202 (검토 S7-163f §1-3): the group's '돌려 보기' (the FP chart's too) — on this equipment
  const turnHere = groupTurnOf(view.get(TURN_KEY), eq, model?.root);
  useEffect(() => letGoIfElsewhere(viewR.current.get(TURN_KEY), eq, model?.root, () => viewR.current.set(TURN_KEY, null)), [eq, model?.root]);
  const turnSig = turnHere ? `${turnHere.cams.join(',')}@${turnHere.deg}` : '';
  const setTurn = (cams: string[], deg: TurnDeg) => viewR.current.set(TURN_KEY, groupTurn(eq, model?.root, cams, deg));
  const winView = useMemo<WinView>(() => ({
    parity, paritySplit: false, axisMode: 'layers', fpMark: 'dot', fpJoinAll: false, zoom: null, playing: 'stopped',
    setParity: (p) => viewR.current.set('parity', p), setParitySplit: () => {}, setZoom: () => {}, setFpMark: () => {}, setFpJoinAll: () => {},
    now: () => ({ zoom: null, playing: 'stopped' }),
    dataset: model?.root ?? null, hosted: true, turn: turnHere, setTurn,
  }), [parity, model?.root, turnSig, eq]); // eslint-disable-line react-hooks/exhaustive-deps
  const host = useMemo<WinHost>(() => ({ w: (key, sl) => t(key, sl), dataset: model?.root ?? null }), [model?.root]); // (걸음 6: the words from terms)
  // (U-200 · U-202: from the turn card — 'turn' · 'turnCam' carried go to the group's value · the rest are options · [대상대로] puts it back)
  const carried = useRef<{ cam: string | null; deg: TurnDeg }>({ cam: null, deg: 0 });
  const oc = useOptCarry('rollanim', opt, (k, v) => {
    if (k !== 'turn' && k !== 'turnCam') { setOpt(k, v); return; }
    if (k === 'turn') carried.current.deg = (turnDeg((v ?? 'off') as Turn) as TurnDeg);
    else carried.current.cam = typeof v === 'string' ? v : null;
    const c = carried.current;
    setTurn(c.cam ? [c.cam] : turnHere?.cams ?? [], c.deg);
  }); // (before the early return: hooks keep their order)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  const at = model && rolls.length ? animAddress(eq, product, rolls) : null;
  const turnOn = !!turnHere?.deg && !!turnHere.cams.length;
  // (the '넘어옴 — … 돌려 보기 FP3 180°' line says what came; once the turn is changed here or in the FP chart it would say a turn not shown — it goes)
  const cc = carried.current, carriedStill = !(cc.cam || cc.deg) || turnSig === (cc.deg ? `${cc.cam ?? turnHere?.cams.join(',') ?? ''}@${cc.deg}` : '');
  return (
    <div className="baro-anim-body baro-old" data-testid="anim-body" data-model={model?.id} data-rolls={rolls.join(',')} data-value={String(opt.value ?? 'actual')}
      data-parity={parity} data-turn={turnOn ? `${turnHere!.cams.join(',')}:r${turnHere!.deg}` : ''} style={{ position: 'absolute', inset: 0, overflow: 'auto', scrollbarGutter: 'stable', padding: 8 }}>{/* (검토 S8-15d §4-1: the bar's room always kept — the width never moves) */}
      <OptCarryLine oc={carriedStill ? oc : null} testid="anim-carried" />
      <TurnBar turn={turnHere ?? { cams: [], deg: 0 }} set={setTurn} w={(k, sl) => t(k, sl)}
        more={<><label className="row" style={{ gap: 4, marginLeft: 8 }}><input type="checkbox" data-testid="anim-turn-ghost" checked={!!opt.turnGhost} onChange={(e) => setOpt('turnGhost', e.target.checked)} />{t('baro.opt.anim.turnGhost')}</label>
          <label className="row" style={{ gap: 4, marginLeft: 8 }}><input type="checkbox" data-testid="anim-turn-side" checked={!!opt.turnSide} onChange={(e) => setOpt('turnSide', e.target.checked)} />{t('baro.opt.anim.turnSide')}</label></>} />
      {turnOn && <div data-testid="anim-turn-head"><TurnHead turn={turnHere!} off={() => setTurn(turnHere!.cams, 0)} w={(k, sl) => t(k, sl)}
        whatif={open ? (cam, deg) => { m1Carry(cam, deg, rolls, t('baro.kind.rollanim')); open('whatif'); } : null} /></div>}
      {at && (
        <MemoryRouter key={at} initialEntries={[at]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinOptContext.Provider value={optHost}><WinViewContext.Provider value={winView}><WinLinkContext.Provider value={link}><WinHostContext.Provider value={host}>
            <AnimWindow selUid={selUid} />
          </WinHostContext.Provider></WinLinkContext.Provider></WinViewContext.Provider></WinOptContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
    </div>
  );
}
