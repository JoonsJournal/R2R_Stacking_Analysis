// 7단계 차례 4 걸음 1 (S7_차례4_걸음0_원인분석): 원인 분석 — rc8's ⑤ (views/CauseView: 찾은 것 · 판정 · 후보 · 근거 풀이 · the
// evidence tabs) in a window, one equipment × model at a time (paged), its rolls the target's roll marks (none: rc8's own
// '롤이 없습니다' with its 'recent 10'). Nothing computed here: rc8's /cause answer. In a window the view never writes the
// app's pick (the explorer's), its own roll picker and its ③ buttons are not drawn; the window's head says the target.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { setOptCarry, m1Carry } from './optCarry';
import { useWindowHandlers } from '../core/app/handlers';
import { copyText } from '../core/platform';
import { localDay, saveMarkdown } from '../lib/diagMarkdown';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import { saveCardPng } from '../lib/cardPng';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { currentDataset, setApiDataset } from '../api';
import CauseView from '../views/CauseView';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { unfinishedOf } from './ribbon';
import './oldParts.css';
import { carryNow, subscribeCarry, takeCarry, type Carry, setFpCarry } from './carry';
import { baroTree } from './treeRef';
import type { TargetRef } from '../core/targets/types';

/** The window's target → rc8's address (U-178 · 검토 S7-87d §2: the unit is the equipment — its rolls marked, whatever their
 *  model, in the target's order · none: the models marked (a model picked) — the view starts from their latest ten · none: the
 *  equipment's every model). */
export function causeEntry(ref: { kind: string; id: string } | null, marks: { kind: string; id: string }[]): { eq: string; rolls: string[]; models: string[]; url: string } | null {
  if (!ref || (ref.kind !== 'eq' && ref.kind !== 'product')) return null;
  const eq = ref.kind === 'eq' ? ref.id : ref.id.split('|')[0];
  const rolls = marks.filter((m) => m.kind === 'roll' && m.id.startsWith(`${eq}|`)).map((m) => m.id.split('|').slice(2).join('|'));
  const models = ref.kind === 'product' ? [ref.id.split('|')[1]] : [...new Set(marks.filter((m) => m.kind === 'product' && m.id.startsWith(`${eq}|`)).map((m) => m.id.split('|')[1]))];
  const q = new URLSearchParams({ eq, ...(rolls.length ? { rolls: rolls.join(',') } : {}), ...(models.length && !rolls.length ? { models: models.join(',') } : {}) });
  return { eq, rolls, models, url: `/cause?${q}` };
}

/** U-178 (검토 S7-88b §1-①): a following window gets the lead's level (the equipment) — the lead itself, a model or a roll
 *  under that equipment, is its marks then (as the explorer's pick of it would give). The same for the pick's current one. */
export function marksOf(ref: { kind: string; id: string } | null, marks: { kind: string; id: string }[], leadRef?: { kind: string; id: string } | null): { kind: string; id: string }[] {
  if (!ref || !leadRef || ref.kind !== 'eq' || (leadRef.kind !== 'product' && leadRef.kind !== 'roll') || !leadRef.id.startsWith(`${ref.id}|`)) return marks;
  return [leadRef];
}
/** A roll of the window's equipment as the tree's node (since U-178 the unit is the equipment — a roll's id is eq|model|roll: found
 *  under the equipment's models). */
/** These rolls picked — at once when the frame can (검토 S7-164 §6 ②: one by one with Ctrl kept only the last). */
function pickRolls(g: { ref: TargetRef | null; pick: BodyProps['pick']; pickMany?: BodyProps['pickMany'] }, rolls: string[]): void {
  const refs = rolls.map((r) => rollUnder(g.ref!, r));
  if (g.pickMany) g.pickMany(refs); else refs.forEach((x, i) => g.pick(x, i ? { ctrl: true } : {}));
}
function rollUnder(u: TargetRef, r: string): TargetRef {
  const tr = baroTree(); if (u.kind !== 'eq' || !tr) return { root: u.root, kind: 'roll', id: `${u.id}|${r}` };
  for (const m of tr.children(u, {}) ?? []) { const x = (tr.children(m, {}) ?? []).find((y) => y.id.endsWith(`|${r}`)); if (x) return x; }
  return { root: u.root, kind: 'roll', id: `${u.id}|${r}` };
}
export function CauseBody({ resolved, win, tip, opt, setOpt, pick, pickMany, open, say, leadRef, lead }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const u = resolved.units[0];
  const root = u?.ref.root ?? '';
  // (U-178: the lead while following · else the current one inside the pick — a model or roll row pressed under the picked
  //  equipment moves the current only (rule #28), and it is what the person points at · rolls marked by the pick stay as they are)
  const e = causeEntry(u?.ref ?? null, marksOf(u?.ref ?? null, u?.marks ?? [], leadRef ?? (u?.marks.length ? null : resolved.cur.ref)));
  const tipR = useRef(tip); tipR.current = tip;
  const optR = useRef(opt); optR.current = opt;
  const setR = useRef(setOpt); setR.current = setOpt;
  const goR = useRef({ pick, pickMany, open, say, lead, ref: u?.ref ?? null }); goR.current = { pick, pickMany, open, say, lead, ref: u?.ref ?? null };
  // (차례 8 걸음 1: the ribbon's [보고서 복사] · [Markdown 으로] — the report the view hands over; none yet: the commands are off)
  const rep = useRef<{ text: string; md: string; eq: string } | null>(null);
  const own = useRef<Record<string, () => void>>({});
  own.current = {
    'cause.copy': () => { const r = rep.current; if (r) void copyText(r.text).then((x) => goR.current.say?.(t(x.ok ? 'baro.cause.copied' : 'baro.cause.copyFail'))); },
    'export.md': () => { const r = rep.current; if (r) saveMarkdown(r.md, `원인분석_${(goR.current.ref?.id ?? r.eq).replace('|', '_')}_${localDay()}.md`); },
    // (U-191 카드 PNG: the ribbon's [그림으로] — the card on the tab shown (자리 잡기 …); none: said)
    'export.img': () => { const el = document.querySelector<HTMLElement>(`.core-win[data-win="${win}"] [data-testid=settle-card]`);
      if (el) void saveCardPng(el, `자리잡기_${(goR.current.ref?.id ?? '').replace('|', '_')}`); else goR.current.say?.(t('baro.cause.noCard')); },
  };
  useWindowHandlers(win, own, () => !!rep.current);
  // (1b: the family · tab · candidate chosen kept as the window's values — hidden options, reset on another target)
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true, report: (r) => { rep.current = r; },
    keep: { get: (k) => optR.current[k], set: (k, v) => { if (optR.current[k] !== v) setR.current(k, v); } },
    toRolls: (rolls, words, fp) => { const g = goR.current; if (!g.ref || !rolls.length) return; // (차례 7 걸음 3: the evidence rolls → the pick → the FP run chart)
      if (fp) setFpCarry({ root: g.ref.root, ...fp }); // (U-183 B: that camera · axis — taken by the fprun window)
      pickRolls(g, rolls);
      g.open?.('fprun'); g.say?.(words); },
    toAnim: (rolls, cam, turn) => { const g = goR.current; if (!g.ref || !rolls.length) return; // (U-200: the same rolls → the animation · '돌려 보기' on)
      setOptCarry({ kinds: ['rollanim'], opts: { turn: `r${turn}`, turnCam: cam }, from: t('baro.kind.causean'), what: t('baro.anim.turn.what', { cam, deg: turn }) });
      pickRolls(g, rolls);
      g.open?.('rollanim'); },
    toWhatif: (rolls, cam, turn) => { const g = goR.current; if (!g.ref || !rolls.length) return; // (rc7 M1 §2-3: the span's rolls → the pick → 만약 보기 with M1)
      m1Carry(cam, turn, rolls, t('baro.kind.causean'));
      pickRolls(g, rolls);
      // (12/13 S7-194 §5: opened after the pick has landed — 만약 보기 takes rolls of one model only (levels: whatifRow), and opened in the
      //  same tick it saw the old pick (the equipment) and was refused without a word; the animation · FP chart take an equipment too)
      window.setTimeout(() => g.open?.('whatif'), 0); },
    toLead: (r) => { const g = goR.current; if (g.ref && r) g.lead?.(rollUnder(g.ref, r)); }, // (걸음 0 S7 자리 잡기 §4 나: the card's roll → '지금 묶음')
    unfinished: unfinishedOf({ dev: !!import.meta.env.DEV, work: import.meta.env.VITE_R2R_WORK === '1' }, typeof location !== 'undefined' ? location.search : '') }), []);
  // (U-181 §2-1: a map cell's meaning carried here — taken once (then empty) when this window is on its equipment · let go when the
  //  window's target changes · the address names the family · its tab · the rolls it came out on; [대상대로] lets it go)
  const carried = useSyncExternalStore(subscribeCarry, () => carryNow());
  const [taken, setTaken] = useState<{ c: Carry; key: string } | null>(null);
  useEffect(() => { if (carried && e && carried.eq === e.eq && carried.root === root) { const c = takeCarry(carried.id); if (c) { setR.current('fam', c.fam); setR.current('tab', c.tab); setTaken({ c, key: resolved.key }); } } }, [carried?.id, e?.eq]); // eslint-disable-line react-hooks/exhaustive-deps
  // (the window's own family · tab set too — the view follows the window's tab while open: an older one would pull it back)
  useEffect(() => { if (taken && taken.key !== resolved.key) setTaken(null); }, [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings();
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (!e) return null; // (the frame says what to pick)
  const tk = taken && taken.c.eq === e.eq ? taken.c : null;
  const url = tk ? `/cause?${new URLSearchParams({ eq: e.eq, ...(tk.rolls.length ? { rolls: tk.rolls.join(',') } : e.rolls.length ? { rolls: e.rolls.join(',') } : {}), focus: tk.fam, tab: tk.tab })}` : e.url;
  if (root && currentDataset() !== root) setApiDataset(root);
  return (
    <div className="baro-cause-body baro-old" data-testid="cause-body" data-ds={root} data-eq={e.eq} data-rolls={e.rolls.join(',')} data-models={e.models.join(',')} data-unit={u?.ref.kind} data-marks={(u?.marks ?? []).map((m) => m.kind).join(',')} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {tk && <div className="row small" data-testid="cause-carried" data-fam={tk.fam} data-rolls={tk.rolls.join(',')} style={{ gap: 6, padding: '2px 8px', color: color('text-2') }}>
        <span>{t('baro.cause.carried', { from: t(tk.from === 'map' ? 'baro.cause.carried.map' : 'baro.cause.carried.verdict'), ph: t(`baro.eqmap.ph.${tk.fam}`), n: tk.rolls.length })}</span>
        {tk.rolls.length === 1 && <span data-testid="cause-one-roll" style={{ opacity: 0.8 }}>— {t('baro.cause.oneRollRest')}</span>}{/* (검토 S7-95 §2: one roll — said, not read as '안 됨') */}
        <button type="button" className="core-link t-body" data-testid="cause-carried-back" onClick={() => setTaken(null)}>{t('baro.cause.carried.back')}</button></div>}
      <MemoryRouter key={`${root}|${url}`} initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PaintProvider value={paint}><WinHostContext.Provider value={host}><CauseView /></WinHostContext.Provider></PaintProvider>
      </MemoryRouter>
    </div>
  );
}
