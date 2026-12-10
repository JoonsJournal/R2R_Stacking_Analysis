// 5단계 차례 7 · 애니메이션 걸음 2 (S5_차례7_걸음0 §1 · rc4): 애니메이션 in a 2판 window — rc8's AnimWindow given its rolls
// (the rolls picked in the matrix's order; only the model: the period's first roll — as 층 히트맵), its options through the
// window host (rc8's session keys anim.* → this kind's — animOptions), the parity · the data set through the window's view.
// rc8 reads its equipment · model · rolls from the address: a memory router holds that address (new rolls: a new one).
// 걸음 3: the keys are the window's commands (animCommands — rc8 gives its doings through the window's link). Not yet:
// the span · the words (걸음 4: the group's bar · the frame's tooltip · quick menu · the detail pane).
import { useMemo, useRef } from 'react';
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
  const winView = useMemo<WinView>(() => ({
    parity, paritySplit: false, axisMode: 'layers', fpMark: 'dot', fpJoinAll: false, zoom: null, playing: 'stopped',
    setParity: (p) => viewR.current.set('parity', p), setParitySplit: () => {}, setZoom: () => {}, setFpMark: () => {}, setFpJoinAll: () => {},
    now: () => ({ zoom: null, playing: 'stopped' }),
    dataset: model?.root ?? null, hosted: true,
  }), [parity, model?.root]);
  const host = useMemo<WinHost>(() => ({ w: (key, sl) => t(key, sl), dataset: model?.root ?? null }), [model?.root]); // (걸음 6: the words from terms)
  const oc = useOptCarry('rollanim', opt, setOpt); // (U-200: from the turn card — '돌려 보기' on that camera · turn · [대상대로] puts it back · before the early return: hooks keep their order)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  const at = model && rolls.length ? animAddress(eq, product, rolls) : null;
  const turnOn = !!opt.turn && opt.turn !== 'off';
  return (
    <div className="baro-anim-body baro-old" data-testid="anim-body" data-model={model?.id} data-rolls={rolls.join(',')} data-value={String(opt.value ?? 'actual')}
      data-parity={parity} data-turn={turnOn ? `${String(opt.turnCam ?? 'FP3')}:${String(opt.turn)}` : ''} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      <OptCarryLine oc={oc} testid="anim-carried" />
      {turnOn && ( // (U-200: what is shown is turned — said above the picture, with the way back)
        <div className="row small" data-testid="anim-turn-head" style={{ gap: 8, alignItems: 'center', marginBottom: 4 }}>
          <b>{t('baro.anim.turn.head', { cam: String(opt.turnCam ?? 'FP3'), deg: turnDeg(opt.turn as Turn) })}</b>
          <button type="button" className="core-btn t-body" data-testid="anim-turn-off" onClick={() => setOpt('turn', 'off')}>{t('baro.anim.turn.off')}</button>
          {open && <button type="button" className="core-btn t-body" data-testid="anim-turn-whatif" onClick={() => { m1Carry(String(opt.turnCam ?? 'FP3'), turnDeg(opt.turn as Turn), rolls, t('baro.kind.rollanim')); open('whatif'); }}>{t('baro.anim.turn.whatif')}</button>}{/* (rc7 M1 §2-3: these rolls · camera · turn → 만약 보기) */}
        </div>)}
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
