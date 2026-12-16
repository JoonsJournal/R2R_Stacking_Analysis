// Mounts the 2판 frame (`?shell=v07`): the frame's icons and the process colours, then core's frame with this app's
// registration (review S4-4 — the mounting itself is core's).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SharedConfirmHost } from '../../lib/sharedSettings';
import { FrameApp } from '../../core/app/FrameApp';
import { registerIcons } from '../../core/frame';
import { apply as applyTheme, color, registerColors } from '../../core/style/theme';
import icons from '../../icons/icons.json';
import colors from '../style/colors.json';
import { baroApp } from './def';
import { loadFieldTerms } from '../fieldTerms';
import { GlyphSheet } from '../glyphs/GlyphSheet';
import { Toasts } from '../../components/Notice';
import '../oldParts.css';

export function mountV07(el: HTMLElement): void {
  registerIcons(icons as Record<string, { viewBox: string; body: string }>);
  const { _comment: _c, ...pc } = colors as Record<string, unknown>;
  void _c;
  registerColors(pc as Record<string, { dark: string; light: string }>);
  // (U-184 · 검토 S7-94d: the field's word file laid over the words before the first draw — a missing or broken one: the app's own)
  // (U-186 ① · 걸음 0 §5 ③: the picture letters' sheet for the check's picture — `?glyphsheet=1[&theme=light]`, no frame)
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q?.get('glyphsheet') === '1') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void loadFieldTerms().finally(() => createRoot(el).render(<StrictMode><GlyphSheet /></StrictMode>));
    return;
  }
  // (걸음 0 S7 변하는 모양: the card from the tension scene X7 (no field data has it often) — `?cardsheet=radius[&theme=light]`, no frame)
  if (q?.get('cardsheet') === 'radius') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void Promise.all([loadFieldTerms(), import('../../views/cause/radiusCard'), import('../../views/cause/fixtures/radius_x7.json')]).then(([, m, fx]) => {
      const d = (fx as { default: { equip_id: string; rolls: { roll: string; t0: string | null }[]; family: unknown } }).default;
      createRoot(el).render(<StrictMode><div className="baro-old" style={{ padding: 16, maxWidth: 1400 }} data-testid="cardsheet"><m.RadiusCard eq={d.equip_id} f={d.family as never} rolls={d.rolls as never} /></div></StrictMode>); });
    return;
  }
  // (검토 S8-15b §1: 영향 보기 ② 평면 · ④ 폭포 from the tests' numbers — `?cardsheet=impact[&theme=light]`, no frame · scripts/impact_fixture.py)
  if (q?.get('cardsheet') === 'impact') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void Promise.all([loadFieldTerms(), import('../impactPanels'), import('../../views/cause/platePanel'), import('../../views/cause/fixtures/impact_g6.json')]).then(([, m, pp, fx]) => {
      const d = (fx as { default: { eq: string; product: string; plane: unknown; fall: unknown; first: { effect: number; state: string } } }).default;
      createRoot(el).render(<StrictMode><div className="baro-old" style={{ padding: 16, maxWidth: 1400, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12 }} data-testid="cardsheet">
        <pp.PlatePanel testid="g6-priority" title="② 우선순위 — 현상의 크기 × 준 영향"><m.ImpactPlane root={null} eq={d.eq} product={d.product} ph="settle" y="margin" fixture={d.plane as never} /></pp.PlatePanel>
        <pp.PlatePanel testid="g6-fall" title="④ 무엇을 거쳐서 — 차이 폭포"><m.ImpactFall fall={d.fall as never} y="margin" first={d.first.effect} firstState={d.first.state} /></pp.PlatePanel>
      </div></StrictMode>); });
    return;
  }
  // (걸음 0 S7 사행 §D-1: the card from the meander scene X5 — `?cardsheet=sway[&theme=light]`, no frame · the fixture's flow thinned)
  if (q?.get('cardsheet') === 'sway') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void Promise.all([loadFieldTerms(), import('../../views/cause/swayCard'), import('../../views/cause/fixtures/sway_x5.json')]).then(([, m, fx]) => {
      const d = (fx as { default: { equip_id: string; rolls: { roll: string; t0: string | null }[]; family: unknown } }).default;
      createRoot(el).render(<StrictMode><div className="baro-old" style={{ padding: 16, maxWidth: 1400 }} data-testid="cardsheet"><m.SwayCard eq={d.equip_id} f={d.family as never} rolls={d.rolls as never} /></div></StrictMode>); });
    return;
  }
  // (S7-191a 판 12: the turn card from the scene copy's SCX16 — FP3 at 180° · `?cardsheet=turn[&theme=light]`, no frame)
  if (q?.get('cardsheet') === 'turn') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void Promise.all([loadFieldTerms(), import('../../views/cause/camTurn'), import('../../views/cause/fixtures/turn_x16.json')]).then(([, m, fx]) => {
      const d = (fx as { default: { equip_id: string; rolls: { roll: string; t0: string | null }[]; family: unknown } }).default;
      createRoot(el).render(<StrictMode><div className="baro-old" style={{ padding: 16, maxWidth: 1400 }} data-testid="cardsheet"><m.CamTurnCard eq={d.equip_id} f={d.family as never} rolls={d.rolls} onFp={() => undefined} onAnim={() => undefined} onWhatif={() => undefined} /></div></StrictMode>); });
    return;
  }
  // (S7-191a 판 13: the shake card from the scene copy's SCX17 — FP3 X loud in R2 · `?cardsheet=shake[&theme=light]`, no frame)
  if (q?.get('cardsheet') === 'shake') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void Promise.all([loadFieldTerms(), import('../../views/cause/camCards'), import('../../views/cause/fixtures/shake_x17.json')]).then(([, m, fx]) => {
      const d = (fx as { default: { equip_id: string; cam: number; loud: string[]; of: number; sig: unknown } }).default;
      createRoot(el).render(<StrictMode><div className="baro-old" style={{ padding: 16, maxWidth: 1400 }} data-testid="cardsheet"><m.CamShakeCard eq={d.equip_id} cam={d.cam} sig={d.sig as never} loud={d.loud} of={d.of} /></div></StrictMode>); });
    return;
  }
  // (S7-193a A 판 4: the settling card from the scene X1 (설비 고정 — 가동 뒤 자리 잡기 · synthetic) — `?cardsheet=settle[&theme=light]`, no frame)
  if (q?.get('cardsheet') === 'settle') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void Promise.all([loadFieldTerms(), import('../../views/cause/settleCard'), import('../../views/cause/fixtures/settle_x1.json')]).then(([, m, fx]) => {
      const d = (fx as { default: { equip_id: string; rolls: { roll: string; t0: string | null }[]; family: unknown } }).default;
      createRoot(el).render(<StrictMode><div className="baro-old" style={{ padding: 16, maxWidth: 1400 }} data-testid="cardsheet"><m.SettleCard eq={d.equip_id} f={d.family as never} rolls={d.rolls as never} /></div></StrictMode>); });
    return;
  }
  // (the old parts' notices — useUI.notify: a save's or a run's failure — the 2판 frame drew none; 재대조 S8 §9-1)
  void loadFieldTerms().finally(() => { const def = baroApp(); createRoot(el).render(<StrictMode><FrameApp def={def} /><SharedConfirmHost /><div className="baro-old"><Toasts /></div></StrictMode>); }); // (8단계 §3-3: the shared settings' question)
}
