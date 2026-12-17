// RC6 5-1 ~ 5-4 애니메이션 (docs/RC6_ANIMATION.md): its own window (/roll-anim) — the cameras' squares seen from above, the
// roll's first layer (grey dashed) · this bar's start (olive) · the layer now (magenta), arrows, afterimages; playback with
// five buttons and four states (3.1 · 3.2), speed in layers / s (a slide bar + a number, 3.3), the playback bar. The
// position follows the clock, not the frame count (7.1); each frame redraws one canvas and two text spots — no React state.
// The play position goes to every window as the pointer's 재생 (lib/link setPlayhead); paused, ④ follows its bar · layer;
// while not playing, a layer or a span chosen on the run chart comes here (lib/animLink).
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { LinkButtons } from '../../components/LinkButtons';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { announceHello, announceValue, onChartChoice, parseSpan } from '../../lib/animLink';
import { canvasScale } from '../../lib/canvasSize';
import { turnFramePer } from '../../lib/turnView';
import { degsOf, degsSig, turnTag, turnedCams, usedDegs } from '../../lib/turnRun';
import { type Kind, ageStyle, barStart, buildSeq, draw, maxMove, moveAt, moveBetween, refOf, type Span, type View } from '../../lib/animDraw';
import { downloadUrl } from '../../lib/download';
import { fmt, rollCode } from '../../lib/format';
import { interaction, keyName } from '../../lib/interaction';
import { WIN_ID, choose as linkChoose, flushNow, getSelection, keepSpanNext, linkFlags, type SelSpan, setPlayhead, subscribeSelection } from '../../lib/link';
import { followInMain } from '../../lib/mainLink';
import { openMenu } from '../../lib/contextMenu';
import { useWinOpt } from '../../lib/winOpt';
import { WinViewContext } from '../../lib/winView';
import { WinLinkContext } from '../../lib/winLink';
import { useWinWords } from '../../lib/winStore';
import { usePaint } from '../../lib/chartPaint';
import { useRollTrend } from '../../lib/rollTrend';
import { Lko } from '../../lib/labels';
import { LAYER, PLAYHEAD } from '../../lib/palette';
import { useUI } from '../../store';
import { useRememberWindow } from '../../lib/windowLayout';
import { canvasLost, useCanvasEpoch } from '../../lib/canvasKeep';
import { animContext, animDbg, animSafeOn, drawKey, safeFirst, setAnimSafe } from '../../lib/animSafe';

type State = 'stopped' | 'playing' | 'paused';
/** 5단계 차례 7 · 애니메이션 걸음 7: the group's span (a 2판 window — the FP run chart's span is the group's choice) → the
 *  playback's: its first bar's first layer … its last bar's last layer (`ends` over several bars · `layers` in one). */
function spanOfSel(s: SelSpan | null | undefined): Span | null {
  if (!s?.bars) return null;
  const a = s.ends?.[0] ?? s.layers?.[0] ?? 1, b = s.ends?.[1] ?? s.layers?.[1] ?? Number.MAX_SAFE_INTEGER;
  return { from: [s.bars[0], a], to: [s.bars[1], b] };
}
const TICKS = [1, 2, 5, 10, 20, 50, 100, 200, 480, 1000, 2000, 5000]; // (RC8 F · rc6 #14: ↑ ↓ in 1 · 2 · 5 steps up to 480; above it only when speed_max allows)
const BAR_TICKS = [1, 2, 3, 5, 10, 15, 20, 30];

/** `selUid`: a 2판 window's group's current bar (its body gives it — 걸음 4); the old frame's page has none. */
const PLAY_SEND_MS = 1000 / 30; // (하얘짐 A: the play place sent at most 30 a second)
// 검토 S8-8 R-5: drawn only when something shown changed (the place · the size · the view · an option · the theme · the canvas
// epoch) — 0 a second when still (it was 60) · at most 30 a second playing (15 with ?animdbg=fps15) — the place follows the clock
const DRAW_GAP_MS = 1000 / 30;
type G = { __animDraws?: number; __animSafe?: number; __animBack?: number; __animFrameErr?: number; __animDrawMs?: number[] };
const frameErrSeen = new Set<string>(); // (검토 S8-15f §5: a swallowed frame error said once per text — the count in window.__animFrameErr)
const setData = (el: HTMLElement, k: string, v: string) => { if (el.dataset[k] !== v) el.dataset[k] = v; }; // (R-5 가 3: a DOM write only when the value changes)
const setText = (el: HTMLElement, v: string) => { if (el.textContent !== v) el.textContent = v; };

export default function AnimWindow({ selUid }: { selUid?: string | null } = {}) {
  useRememberWindow(); // RC6 7-4 창 배치
  (window as unknown as { __animRenders?: number }).__animRenders = ((window as unknown as { __animRenders?: number }).__animRenders ?? 0) + 1; // (ANIMATION 10.1 #24: no re-render while playing)
  const [sp, setSp] = useSearchParams();
  // (5단계 차례 7 · 애니메이션 걸음 2: a 2판 window — its parity · data set come from the window; the old link stays the old
  //  frame's. The context itself, not useWinView: that one listens to the old store's play state — a render a frame, ANIMATION 10.1 #24)
  const H = useContext(WinViewContext);
  const { pc: paintC, on: paintOn } = usePaint(); // (걸음 6: a 2판 window's colours and smallest text on the canvas — none in the old frame)
  const wd = useWinWords(); // (걸음 6: the words from terms in a 2판 window — rc8's exactly in the old frame)
  const HL = useContext(WinLinkContext); // (걸음 3: the window's link — its commands (the keys) come here; none in the old frame)
  // 걸음 4: the one selection · the play head · ④ — the old modules in the old frame (as they were); in a 2판 window the
  // window's link (the group's current bar · the detail pane) and nothing sent to the old frame's other windows
  const LS = useMemo(() => (HL ? {
    id: HL.id, get: HL.getSelection, sub: HL.subscribeSelection, choose: (c: Parameters<typeof linkChoose>[0]) => HL.choose(c), keep: () => {},
    play: (p: Parameters<typeof setPlayhead>[0]) => { HL.setPlay?.(p, p ? (clk.current.playing ? 'playing' : 'paused') : 'stopped'); }, follow: (x: { uid: string }) => { HL.look?.(x.uid); }, announce: false,
  } : { id: WIN_ID, get: getSelection, sub: subscribeSelection, choose: linkChoose, keep: keepSpanNext, play: setPlayhead, follow: followInMain, announce: true }), [HL]);
  const V = { hosted: !!H, dataset: H?.dataset ?? null };
  const eq = sp.get('eq') ?? '', product = sp.get('product'), rolls = (sp.get('rolls') ?? '').split(',').filter(Boolean);
  // RC8 묶음 A (rc6 #21): the rolls chosen anywhere (③ · ⑤ · another window) for this equipment · model are the ones
  // played — not while 📌 (or 🔗 off); the playback stops and goes to the new rolls
  useEffect(() => (V.hosted ? undefined : subscribeSelection(() => {
    const s = getSelection(), f = linkFlags();
    if (!f.linked || f.pinned || !s.rolls?.length || s.eq !== eq || (product && s.product && s.product !== product)) return;
    if (s.rolls.join(',') === rolls.join(',')) return;
    const n = new URLSearchParams(sp); n.set('rolls', s.rolls.join(',')); n.delete('span');
    setSp(n, { replace: true });
  })), [eq, product, rolls.join(','), sp, V.hosted]); // eslint-disable-line react-hooks/exhaustive-deps
  const [span, setSpan] = useState<Span | null>(HL ? spanOfSel(LS.get().span) : parseSpan(sp.get('span'))); // (걸음 7: a 2판 window — the group's span)
  useEffect(() => { setSpan(HL ? spanOfSel(LS.get().span) : parseSpan(sp.get('span'))); }, [rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps -- (other rolls: the address's span, none after following the set)
  const [d, err, , retry] = useAsync(() => (eq && rolls.length ? api.fpLayers(eq, { product, rolls, dataset: V.dataset }) : Promise.resolve(null)), [eq, product, rolls.join(','), V.dataset]);
  const oldParity = useUI((s) => s.parity) as 'all' | 'odd' | 'even';
  const parity = H ? H.parity : oldParity;
  const [kind, setKind] = useWinOpt<Kind>('roll', 'anim.kind', 'actual');
  const kindRef = useRef(kind); kindRef.current = kind;
  const [ng, setNg] = useWinOpt('roll', 'anim.ng', true);
  const [unit, setUnit] = useWinOpt<'layer' | 'bar'>('roll', 'anim.unit', 'layer');
  const [speedL, setSpeedL] = useWinOpt('roll', 'anim.speed', 0);
  const [speedB, setSpeedB] = useWinOpt('roll', 'anim.speedBar', 3);
  const [loop, setLoop] = useWinOpt('roll', 'anim.loop', false);
  const [nStart, setNStart] = useWinOpt('roll', 'anim.nStart', 5);
  const [nSame, setNSame] = useWinOpt('roll', 'anim.nSame', 3);
  // RC7 4-5: the trail is time — the layers played in the last trailSec seconds (speed × time, at least 10 layers): a line
  // through every corner's past places (fading in ten steps) and at most ten afterimage squares spread over it
  const [trailSec, setTrailSec] = useWinOpt('roll', 'anim.trailSec', interaction().anim_trail_sec);
  const [join, setJoin] = useWinOpt('roll', 'anim.join', true);
  const [arrows, setArrows] = useWinOpt<'split' | 'one' | 'off'>('roll', 'anim.arrows', 'split');
  // U-200 (검토 S7-158a): '돌려 보기' — one camera's moves turned back (the FP chart's rule · lib/turnView) · its place before, faint
  // U-202 (검토 S7-163f §1-3): the group's value (the FP chart's too); the shadow an option (off)
  // U-212 (검토 S8-19a §2-3): each camera its own angle — `turnSig` 'FP1:180,FP3:90' ('' none) carries it into the drawing
  const turnSig = H?.turn ? degsSig(H.turn) : '', turnAny = turnSig !== '';
  const sideAfter = (() => { // (the side-by-side head: one angle → as U-202 'FP1,FP3 90°' · several → each camera its angle)
    const t = degsOf(H?.turn), cs = turnedCams(H?.turn), gs = usedDegs(H?.turn), list = cs.map((c) => `${c} ${t[c]}°`).join(' · ');
    return gs.length <= 1 ? wd('baro.an.sideAfter', { c: cs.join(','), d: gs[0] ?? 0 }, `돌린 뒤 — ${cs.join(',')} ${gs[0] ?? 0}°`) : wd('baro.an.sideAfterPer', { list }, `돌린 뒤 — ${list}`);
  })();
  const [turnGhost] = useWinOpt<boolean>('roll', 'anim.turnGhost', false);
  const [turnSide] = useWinOpt<boolean>('roll', 'anim.turnSide', false); // (S7-190b ④: before · after side by side)
  const [smooth, setSmooth] = useWinOpt('roll', 'anim.smooth', true);
  const [square, setSquare] = useWinOpt('roll', 'anim.square', false);
  const [autoF, setAutoF] = useWinOpt('roll', 'anim.autoF', true);
  const [modesOn, setModesOn] = useWinOpt('roll', 'anim.modes', true);
  const [diagOn, setDiagOn] = useWinOpt('roll', 'anim.diag', true);
  const { d: rt } = useRollTrend(eq, product, rolls, diagOn, V.dataset); // (2.6 the diagnosis on the info line)
  const cellOf = useMemo(() => { const m = new Map<string, string>(); rt?.rolls.forEach((ro) => { const outs = new Map((ro.outlier_bars ?? []).map((o) => [o.uid, o])); ro.series?.uids.forEach((u, i) => { const c = ro.series!.cell[i], o = outs.get(u); m.set(u, o ? `이상 bar — ${o.kinds.map((k) => ({ start: '시작값', slope: '기울기', shape: '모양', jitter: '흔들림' }[k] ?? k)).join(' · ')}` : c.kind === 'grow' ? `자람 — ${Lko(`rtmode_${c.mode}`)} ${c.E >= 0 ? '+' : ''}${fmt(c.E, 1)} µm` : ''); }); }); return m; }, [rt]);
  const diagEl = useRef<HTMLSpanElement | null>(null);
  const [factorM, setFactorM] = useWinOpt('roll', 'anim.factor', 200);
  const [state, setState] = useState<State>('stopped');
  const stNow = useRef<State>(state); stNow.current = state; // (검토 S7-140 · rc8_span: the state as of now — a paint drawn before the render that follows a span message must not speak)
  const [hl, setHl] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const smax = interaction().anim_speed_max;
  const seq = useMemo(() => (d ? buildSeq(d, parity, ng, span) : null), [d, parity, ng, span]);
  const ref = useMemo(() => (d ? refOf(d, kind) : null), [d, kind]);
  const maxUm = useMemo(() => (d && ref && seq ? maxMove(d, kind, ref, seq) : 0), [d, kind, ref, seq]);
  const speed = unit === 'bar' ? Math.min(30, Math.max(1, speedB)) : Math.min(smax, Math.max(1, speedL || ((seq?.n ?? 0) <= 2000 ? 60 : 240)));
  const factor = autoF && maxUm > 0 ? Math.max(1, Math.round((0.25 * Math.max(1, ...(d?.cams ?? []).map((c) => Math.abs(c.xy[0])))) / maxUm)) : factorM;
  const cv2 = useRef<HTMLCanvasElement | null>(null), cv = useRef<HTMLCanvasElement | null>(null), handle = useRef<HTMLDivElement | null>(null), info = useRef<HTMLSpanElement | null>(null), timeEl = useRef<HTMLSpanElement | null>(null);
  // the clock (7.1 rule 1 · 6): pos = pos0 + the integral of the speed since t0; a new speed is reached over 0.2 s
  const mineN = useRef(0); // (RC7 2-1: this window's own last choice)
  const clk = useRef({ pos: 0, pos0: 0, t0: 0, v0: 0, v1: 0, playing: false, lastBar: -1, barT: 0, flashT: 0, sentKey: '', sentAt: 0, selKey: '', view: { factor: 200, zoom: 1, tx: 0, ty: 0 } as View, prevState: 'stopped' as State });
  const stepsOf = useCallback(() => (unit === 'bar' && seq ? seq.barFirst.length * 2 - 1 : (seq?.n ?? 1) - 1), [unit, seq]);
  const toSeqPos = useCallback((p: number) => {  // [bar 마다]: a step is a bar's start or end
    if (unit !== 'bar' || !seq) return p;
    const j = Math.floor(p / 2), f = p - Math.floor(p), even = Math.floor(p) % 2 === 0;
    const a = even ? seq.barFirst[j] : seq.barLast[j], b = even ? seq.barLast[j] : seq.barFirst[Math.min(seq.barFirst.length - 1, j + 1)];
    return a + (b - a) * f;
  }, [unit, seq]);
  const posNow = (t: number) => {
    const c = clk.current;
    if (!c.playing) return c.pos;
    const dt = Math.max(0, (t - c.t0) / 1000), T = 0.2; // (a frame's time can be a little before the click's)
    const x = dt < T ? c.v0 * dt + ((c.v1 - c.v0) * dt * dt) / (2 * T) : c.v0 * T + ((c.v1 - c.v0) * T) / 2 + c.v1 * (dt - T);
    return c.pos0 + x;
  };
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  const dbg = useMemo(() => animDbg(), []);
  // 검토 S8-8 R-5 나: safe mode (CPU) — this PC's switch · ?animdbg=cpu · or the canvas lost once (a new canvas, said in a line)
  const [safe, setSafe] = useState(() => safeFirst(dbg));
  // (검토 S8-10 §2-1 · S8-20a U-214: the window's option '그래픽 가속(GPU)으로 그리기 — 하얘지면 끔' (off at first) = this PC's switch —
  //  set here, set there · turned on: the GPU canvas · off: the CPU one)
  const [optGpu, setOptGpu] = useWinOpt<boolean>('roll', 'anim.gpu', !animSafeOn());
  const optSeen = useRef(optGpu);
  useEffect(() => { if (optSeen.current === optGpu) return; optSeen.current = optGpu; setAnimSafe(!optGpu); setSafe(!optGpu || dbg.has('cpu')); if (optGpu) setLostSafe(false); }, [optGpu]); // eslint-disable-line react-hooks/exhaustive-deps
  const keepSafe = () => { setAnimSafe(true); setOptGpu(false); setLostSafe(false); };
  const [lostSafe, setLostSafe] = useState(false);
  const lostHere = useRef(0);
  // (the canvases' css size — read when they resize, never in a frame · R-5 가 5)
  const size = useRef({ W: 0, H: 0, W2: 0, H2: 0 });
  const lastDraw = useRef({ key: '', t: -1e9, n: 0, fn: null as unknown });
  const forceDraw = useRef(true);
  const inkT = useMemo(() => { // (R-5 가 4: the colours read once a theme — a table, never read in a frame)
    const m = new Map<string, string>();
    return (n: string, o: string) => { const k = `${n}\u0000${o}`; let v = m.get(k); if (v === undefined) { v = paintC(n, o); m.set(k, v); } return v; };
  }, [paintC]);
  const inkOn = paintOn && !dbg.has('noink');
  const frame = useCallback((t: number) => {
    const c = clk.current, canvas = cv.current;
    if (!d || !seq || !ref || !canvas || !seq.n) return;
    let p = Math.max(0, posNow(t));
    const last = stepsOf();
    if (p >= last) {
      if (c.playing && loop) { c.pos0 = 0; c.t0 = t; c.v0 = c.v1; p = 0; } else { p = last; if (c.playing) { c.playing = false; c.pos = last; setState('paused'); useUI.getState().set({ animState: 'paused' }); } }
    }
    c.pos = p;
    // (R-5 가 1 · 2: nothing changed → nothing drawn; playing → at most 30 a second)
    const sz = size.current, W = sz.W, H = sz.H;
    if (!W || !H) return;
    const dk = drawKey(p, W, H, c.view, sz.W2, sz.H2), lastD = lastDraw.current, busy = c.playing || t - c.flashT < 750;
    if (!forceDraw.current && dk === lastD.key && !busy) return;
    if (!forceDraw.current && c.playing && t - lastD.t < (dbg.has('fps15') ? 1000 / 15 : DRAW_GAP_MS) - 2) return;
    forceDraw.current = false; lastD.key = dk; lastD.t = t; lastD.n += 1;
    (window as unknown as G).__animDraws = ((window as unknown as G).__animDraws ?? 0) + 1;
    const tDraw = performance.now(); // (검토 S8-20a §1-5: one draw's ms on the CPU canvas — the last 4,000 kept for the soak's median · p95)
    const sp_ = toSeqPos(p), i = Math.max(0, Math.min(seq.n - 1, Math.round(sp_))), bi = seq.bar[Math.floor(Math.min(seq.n - 1, sp_))], ki = seq.k[Math.floor(Math.min(seq.n - 1, sp_))];
    const odd = d.bars[bi].odd[ki];
    // the afterimages: the earlier bars' starts and their same layer number, this bar's layers just passed (2.5)
    const curBarIdx = seq.barOf.indexOf(bi);
    if (c.lastBar !== bi) { if (c.lastBar >= 0 && c.playing) { c.barT = t; c.flashT = t; } c.lastBar = bi; }
    const L = d.bars[bi].layer[ki];
    const prevBars = seq.barOf.slice(Math.max(0, curBarIdx - 10), curBarIdx).reverse();
    const startsAgo = prevBars.slice(0, nStart).map((b) => barStart(d, kind, ref, b, odd));
    const sameAgo = prevBars.slice(0, nSame).map((b) => { const kk = d.bars[b].layer.indexOf(L); return kk >= 0 ? moveAt(d, kind, ref, b, kk) : d.cams.map(() => null); });
    const trail: ReturnType<typeof moveAt>[] = [];
    const lps = unit === 'bar' ? speed * Math.max(1, d.bars[bi].layer.length) : speed; // (layers a second)
    const nL = trailSec > 0 ? Math.max(10, Math.round(lps * trailSec)) : 0;
    const line: ReturnType<typeof moveAt>[] = [];
    for (let n = 1; n <= nL; n++) { const kk = ki - n; if (kk < 0) break; line.push(moveAt(d, kind, ref, bi, kk)); } // (this bar only: the line breaks where the bar changes)
    for (let j = 1, m = Math.min(10, line.length); j <= m; j++) trail.push(line[Math.round((j * line.length) / m) - 1]);
    const agePhase = c.playing && t - c.barT < 250 && speed / Math.max(1, d.bars[bi].layer.length) < 4 ? (t - c.barT) / 250 : 1;
    c.view.factor = factor;
    const ctx = animContext(canvas, safe);
    if (!ctx) return;
    const r = canvasScale(W, H, dbg.has('scale1') ? 1 : undefined); // (하얘짐 A: the backing only when its size changes · an upper end)
    if (canvas.width !== Math.round(W * r) || canvas.height !== Math.round(H * r)) { canvas.width = Math.round(W * r); canvas.height = Math.round(H * r); (window as unknown as G).__animBack = ((window as unknown as G).__animBack ?? 0) + 1; } // (검토 S8-15d §3: the backing set — counted)
    ctx.save(); ctx.scale(r, r);
    const tdegs = turnAny ? degsOf({ degs: Object.fromEntries(turnSig.split(',').map((x) => { const [c, g] = x.split(':'); return [c, Number(g)]; })) }) : {};
    const per = d.cams.map((cm) => tdegs[cm.name] ?? 0), tcs = per.map((g, i) => (g ? i : -1)).filter((i) => i >= 0), T = <M extends [number, number] | null>(ms: M[]) => turnFramePer(ms, per);
    const now0 = moveBetween(d, kind, ref, seq, sp_, smooth && c.playing), ghost = tcs.length && turnGhost ? now0.map((m, i) => (tcs.includes(i) ? m : null)) : undefined;
    let drawn: ReturnType<typeof draw>;
    try { drawn = draw(ctx, W, H, d, c.view, { ref: d.cams.map(() => [0, 0]), start: T(barStart(d, kind, ref, bi, odd)), now: T(now0), ghost,
      startsAgo: startsAgo.map(T), sameAgo: sameAgo.map(T), trail: trail.map(T), trailLine: line.map(T), join, arrows, maxUm, agePhase, ...(inkOn ? { ink: inkT, small: 12 } : {}), flash: t - c.flashT < 700 ? d.bars[bi].label : null, stopped: state === 'stopped' && !c.playing, square, modes: modesOn, tag: `${d.bars[bi].label} · ${L}층` }, hl);
    } finally { ctx.restore(); } // (검토 S8-15f §5: an error inside draw never leaves a save without its restore — the state stack would grow each frame)
    // (S7-190b ④: the same frame unturned on the left — one play position, one view; the turned one is the main canvas)
    const c2 = cv2.current, ctx2 = c2 && tcs.length && turnSide ? animContext(c2, safe) : null;
    if (c2 && ctx2 && sz.W2 && sz.H2) { const W2 = sz.W2, H2 = sz.H2, r2 = canvasScale(W2, H2, dbg.has('scale1') ? 1 : undefined);
      if (c2.width !== Math.round(W2 * r2) || c2.height !== Math.round(H2 * r2)) { c2.width = Math.round(W2 * r2); c2.height = Math.round(H2 * r2); }
      ctx2.save(); ctx2.scale(r2, r2);
      try { draw(ctx2, W2, H2, d, c.view, { ref: d.cams.map(() => [0, 0]), start: barStart(d, kind, ref, bi, odd), now: now0, startsAgo, sameAgo, trail, trailLine: line, join, arrows, maxUm, agePhase, ...(inkOn ? { ink: inkT, small: 12 } : {}), flash: null, stopped: state === 'stopped' && !c.playing, square, modes: modesOn, tag: `${d.bars[bi].label} · ${L}층` }, hl); } finally { ctx2.restore(); }
      if (!c.playing) setData(c2, 'pos', String(Math.round(p * 1000) / 1000)); }
    if (!c.playing) setData(canvas, 'pos', String(Math.round(p * 1000) / 1000));
    { const g = window as unknown as G, ms = g.__animDrawMs ?? (g.__animDrawMs = []); ms.push(performance.now() - tDraw); if (ms.length > 4000) ms.splice(0, ms.length - 4000); }
    if (!LS.announce && !c.playing) { setData(canvas, 'pts', JSON.stringify(drawn.pts.map((q) => [Math.round(q[0]), Math.round(q[1])]))); setData(canvas, 'ghost', JSON.stringify(drawn.ghost.map((q) => [Math.round(q[0]), Math.round(q[1])]))); setData(canvas, 'turn', tcs.length ? turnTag({ degs: tdegs }) : ''); } // (a 2판 window, paused: the corners' places — where a tooltip is; the old frame: none · R-5 가 3: written only when changed)
    if (diagEl.current) { const t = diagOn ? cellOf.get(d.bars[bi].uid) ?? '' : ''; if (diagEl.current.textContent !== t) diagEl.current.textContent = t; }
    // the playback bar's handle and "Bar · 층" every frame; the time ten times a second (7.1 rule 8)
    if (handle.current) { const l = `${(100 * p) / Math.max(1, last)}%`; if (handle.current.style.left !== l) handle.current.style.left = l; }
    if (info.current) setData(info.current, 'pos', String(i)); // (the step in the sequence — 10.1 #13)
    if (info.current) setText(info.current, `${d.bars[bi].label} · ${d.bars[seq.bar[i]].layer[seq.k[i]]}층(${d.bars[seq.bar[i]].odd[seq.k[i]] ? '홀' : '짝'}) · ${LS.announce ? d.bars[bi].roll : rollCode(d.bars[bi].roll)}`); // (S5-31 §3 ③: a 2판 window — the roll's name, not the server's key)
    if (timeEl.current && (t - Number(timeEl.current.dataset.t || 0) > 100)) {
      timeEl.current.dataset.t = String(t);
      const b = d.bars[bi], f = b.layer.length > 1 ? ki / (b.layer.length - 1) : 0;
      const t0 = b.t0 ? Date.parse(b.t0) : NaN, t1 = b.t1 ? Date.parse(b.t1) : NaN;
      timeEl.current.textContent = Number.isFinite(t0) && Number.isFinite(t1) ? new Date(t0 + (t1 - t0) * f).toLocaleTimeString('ko-KR', { hour12: false }) : '';
    }
    const key = `${d.bars[seq.bar[i]].uid}|${d.bars[seq.bar[i]].layer[seq.k[i]]}`;
    // (하얘짐 A · 검토 S7-163d §3-1: at most 30 a second while playing — a layer change between them is folded into the next;
    //  paused or stepped: at once, so the last place always goes)
    const tNow = performance.now();
    if (key !== c.sentKey && state !== 'stopped' && !(c.playing && dbg.has('nosend')) && (!c.playing || tNow - c.sentAt >= PLAY_SEND_MS)) { // (?animdbg=nosend: not while playing)
      c.sentKey = key; c.sentAt = tNow; LS.play({ uid: d.bars[seq.bar[i]].uid, layer: d.bars[seq.bar[i]].layer[seq.k[i]] });
      const g = window as unknown as { __playSent?: number }; g.__playSent = (g.__playSent ?? 0) + 1; // (the soak check counts them)
    }
    // RC7 2-2: paused, a place the person set here (the bar, a step, a key) is the one selection; one that came from the
    // selection is not sent back (selKey); playing, only the 재생 위치 goes (the selection does not move with the play)
    if (!c.playing && state === 'paused' && stNow.current === 'paused' && key !== c.selKey) {  // (RC8 5장 · U-7: a place inside the span being played keeps the span everywhere — it said span: null and let it go)
      c.selKey = key;
      const sb = LS.get().span?.bars, same = !!span && !!sb && sb[0] === span.from[0] && sb[1] === span.to[0];
      if ((!span && !sb) || same) {  // (a span changing — this window's and the selection's differ for a moment, either way: say nothing — never a place outside it, never "no span" over a new one)
        if (same) LS.keep();
        LS.choose({ roll: d.bars[seq.bar[i]].roll, uid: d.bars[seq.bar[i]].uid, layer: d.bars[seq.bar[i]].layer[seq.k[i]], ...(same ? {} : { span: null }) }); mineN.current = LS.get().n;
      } }
  }, [cvEpoch, d, seq, ref, kind, nStart, nSame, trailSec, unit, join, arrows, maxUm, smooth, square, factor, hl, state, loop, speed, stepsOf, toSeqPos, modesOn, diagOn, cellOf, span, LS, inkOn, inkT, turnSig, turnGhost, turnSide, safe, dbg]);  
  const frameRef = useRef(frame);
  frameRef.current = frame;
  useEffect(() => {  // one loop for the window's life: it draws what frameRef holds now
    let on = true;
    const tick = (t: number) => {
      if (!on) return;
      if (lastDraw.current.fn !== frameRef.current) { lastDraw.current.fn = frameRef.current; forceDraw.current = true; } // (an option · the state · the theme changed: drawn once)
      try { frameRef.current(t); } catch (e) { // (one bad frame never stops the loop · the same text said once · counted)
        const g = window as unknown as G; g.__animFrameErr = (g.__animFrameErr ?? 0) + 1;
        const k = String(e).slice(0, 200); if (!frameErrSeen.has(k)) { frameErrSeen.add(k); console.warn('animation frame', e); }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => { on = false; };
  }, []);
  // R-5 가 5 · 나 6: the canvases' size when they resize (not read in a frame) · a lost canvas → a new one in safe mode (once)
  useEffect(() => {
    const a = cv.current, b = cv2.current;
    // (검토 S8-15d §4-2: the size taken only when it has stayed the same 150 ms — a scroll bar coming and going (17 px on Windows)
    //  no longer makes the backing anew each time; in between, the canvas is drawn at its old backing — CSS stretches it)
    let pend: { W: number; H: number; W2: number; H2: number } | null = null, timer = 0;
    const same = (p: typeof size.current, q: typeof size.current) => p.W === q.W && p.H === q.H && p.W2 === q.W2 && p.H2 === q.H2;
    const now = () => ({ W: a?.clientWidth ?? 0, H: a?.clientHeight ?? 0, W2: b?.clientWidth ?? 0, H2: b?.clientHeight ?? 0 });
    const read = (first?: boolean) => {
      const m = now();
      if (first || !size.current.W) { size.current = m; forceDraw.current = true; return; }
      if (same(m, size.current)) { pend = null; return; }
      pend = m; window.clearTimeout(timer);
      timer = window.setTimeout(() => { const m2 = now(); if (pend && same(m2, pend)) { size.current = m2; forceDraw.current = true; } pend = null; }, 150);
    };
    read(true);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => read());
    if (a) ro?.observe(a);
    if (b) ro?.observe(b);
    const lost = () => { lostHere.current += 1; if (!safe) { setLostSafe(true); setSafe(true); } };
    a?.addEventListener('contextlost', lost); b?.addEventListener('contextlost', lost);
    forceDraw.current = true;
    (window as unknown as G).__animSafe = safe ? 1 : 0;
    return () => { window.clearTimeout(timer); ro?.disconnect(); a?.removeEventListener('contextlost', lost); b?.removeEventListener('contextlost', lost); };
  }, [d, seq, safe, turnAny, turnSide]);
  // (R-5 다: ⓘ — draws a second · the canvas's size · lost canvases · safe mode — numbers the floor can read out; written once a second)
  const gfx = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    let n0 = lastDraw.current.n;
    const id = window.setInterval(() => {
      const el = gfx.current, c = cv.current; if (!el) return;
      const n = lastDraw.current.n, per = n - n0; n0 = n;
      const txt = wd('baro.an.gfx', { n: per, w: c?.width ?? 0, h: c?.height ?? 0, lost: canvasLost() + lostHere.current, safe: safe ? wd('baro.an.gfxOn', {}, '켬') : wd('baro.an.gfxOff', {}, '끔') },
        `그린 수 ${per}/s · 캔버스 ${c?.width ?? 0}×${c?.height ?? 0} · 잃은 수 ${canvasLost() + lostHere.current} · 안전 모드 ${safe ? '켬' : '끔'}`);
      if (el.title !== txt) el.title = txt;
      setData(el, 'perSec', String(per)); setData(el, 'safe', safe ? '1' : '0'); setData(el, 'lost', String(canvasLost() + lostHere.current));
    }, 1000);
    return () => window.clearInterval(id);
  }, [safe]); // eslint-disable-line react-hooks/exhaustive-deps
  const stepsPerSec = unit === 'bar' ? speed * 2 : speed;
  useEffect(() => {  // a new speed while playing: reached over 0.2 s from where it is (3.3)
    const c = clk.current;
    if (!c.playing) return;
    const t = performance.now(); c.pos0 = posNow(t); c.t0 = t; c.v0 = c.v1; c.v1 = stepsPerSec;
  }, [stepsPerSec]);  
  const play = () => {
    const c = clk.current, t = performance.now();
    if (c.pos >= stepsOf()) c.pos = 0;
    c.pos0 = c.pos; c.t0 = t; c.v0 = stepsPerSec; c.v1 = stepsPerSec; c.playing = true;
    setState('playing'); useUI.getState().set({ animState: 'playing' });
  };
  const pause = (snap = true) => {
    const c = clk.current;
    if (c.playing) c.pos = posNow(performance.now());
    c.playing = false;
    if (snap) c.pos = Math.round(c.pos); // (a measured layer's place within 0.1 s — 7.1 rule 3)
    setState('paused'); useUI.getState().set({ animState: 'paused' });
    if (d && seq && seq.n) {  // ④ follows the paused bar · layer (4.1)
      const s = Math.round(toSeqPos(c.pos)), b = d.bars[seq.bar[s]];
      if (b) LS.follow({ uid: b.uid, layer: b.layer[seq.k[s]], range: null });
    }
  };
  const stop = () => {
    const c = clk.current; c.playing = false; c.pos = 0; c.sentKey = ''; c.selKey = ''; // (RC7 4-1: the next place set here is sent again, also the same one)
    setState('stopped'); useUI.getState().set({ animState: 'stopped' }); LS.play(null);
  };
  const goto = (p: number, keepPlaying = false) => {
    const c = clk.current, to = Math.max(0, Math.min(stepsOf(), p));
    c.selKey = ''; // (RC7 4-1: ⏮ · ⏭ always reach the other windows — also when it was there before)
    if (c.playing && keepPlaying) { c.pos = to; c.pos0 = to; c.t0 = performance.now(); c.v0 = c.v1; return; } // (10.1 #7: ⏮ while playing plays on from the first layer)
    if (c.playing) pause(false);
    c.pos = to;
    if (state === 'stopped') setState('paused');
  };
  const barStep = (dir: -1 | 1) => {
    if (!seq) return;
    const c = clk.current, s = toSeqPos(c.pos);
    let j = seq.barFirst.findIndex((f, x) => s >= f && s <= seq.barLast[x]);
    j = Math.max(0, Math.min(seq.barFirst.length - 1, j + dir));
    goto(unit === 'bar' ? j * 2 : seq.barFirst[j]);
  };
  useEffect(() => () => { LS.play(null); useUI.getState().set({ animState: 'stopped' }); }, [LS]);
  useEffect(() => {
    const bye = () => { LS.play(null); useUI.getState().set({ animState: 'stopped' }); flushNow(); }; // (now: no next frame comes)
    window.addEventListener('beforeunload', bye);
    window.addEventListener('pagehide', bye);
    return () => { window.removeEventListener('beforeunload', bye); window.removeEventListener('pagehide', bye); };
  }, [LS]);
  useEffect(() => { if (LS.announce) announceHello(); }, [LS.announce]); // (opened or reloaded: the run chart says its value kind — RB7)
  // while not playing, the run chart's choices come here (4.2): a layer → paused there; a span → the playback span
  useEffect(() => (!LS.announce ? undefined : onChartChoice((m) => { // (the old frame's run chart's messages — none in a 2판 window)
    if (m.t === 'value') { setKind(m.v); return; } // (the run chart's value kind — also while playing)
    if (m.t === 'hello') { announceValue(kindRef.current); return; } // (a window just opened asks — RB7)
    if (clk.current.playing || !d || !seq) return;
    if (m.t === 'span') { stNow.current = 'stopped'; setSpan(m.span); clk.current.pos = 0; setState('stopped'); LS.play(null); return; } // (stopped at once: the paint between this and the render said 'Bar1 layer 1, no span' — a point outside the new span)
    goTo(m.uid, m.layer);
  })), [d, seq, unit, setKind]); // eslint-disable-line react-hooks/exhaustive-deps
  // a bar · layer chosen elsewhere (any view or window — RC7 2-1): not playing, the animation goes there and stays paused
  function goTo(uid: string, layer: number | null) {
    if (!d || !seq) return;
    const base = uid.replace(/\|S\d+$/, '');
    let bi = d.bars.findIndex((b) => b.uid === uid);
    if (bi < 0) bi = d.bars.findIndex((b) => b.uid.replace(/\|S\d+$/, '') === base);
    if (bi < 0 || !seq.barOf.includes(bi)) {  // (outside the span being played: the whole rolls again, then there — RC7 2-2)
      if (bi >= 0 && span) leaveSpan(uid, layer);
      return;
    }
    let best = -1, bd = Infinity;
    for (let s = 0; s < seq.n; s++) if (seq.bar[s] === bi) { const dd = layer == null ? (seq.k[s] === 0 ? 0 : 1) : Math.abs(d.bars[bi].layer[seq.k[s]] - layer); if (dd < bd) { bd = dd; best = s; } }
    if (best < 0) return;
    // RC7 묶음 7 B31 (무작위 1201): a layer of the span's first · last bar but before · after the span — outside it too (it
    // stayed at the span's end); ±1: a layer the parity hides is still the place
    if (span && layer != null && bd > 1) { leaveSpan(uid, layer); return; }
    const to = unit === 'bar' ? 2 * Math.max(0, seq.barOf.indexOf(bi)) : best, c = clk.current;
    const i = Math.round(best);
    c.selKey = `${d.bars[seq.bar[i]].uid}|${d.bars[seq.bar[i]].layer[seq.k[i]]}`; // (not sent back as this window's own choice)
    if (c.playing) { c.pos = to; c.pos0 = to; c.t0 = performance.now(); c.v0 = c.v1; return; } // (RC7 4-2: playing — it goes there and plays on)
    c.pos = to;
    setState('paused');
  }
  const pending = useRef<{ uid: string; layer: number | null } | null>(null);
  // the whole rolls again, then there; not playing it waits stopped (B31: paused, its first frame on the whole rolls sent the
  // roll's first layer as the selection — and that came back as the place to go)
  function leaveSpan(uid: string, layer: number | null) {
    pending.current = { uid, layer }; setSpan(null);
    if (!clk.current.playing) setState('stopped');
  }
  useEffect(() => { const p = pending.current; if (p && seq && !span) { pending.current = null; goTo(p.uid, p.layer); } }, [seq, span]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {  // (a selection made before this window had its layers: there once they are — RC7 2-1)
    const sel = LS.get();
    if (!seq || clk.current.playing || !sel.uid || (sel.from === LS.id && sel.n === mineN.current)) return;
    goTo(sel.uid, sel.layer);
  }, [seq]); // eslint-disable-line react-hooks/exhaustive-deps
  // 걸음 4: the group's current bar (the explorer · another window of the group) — not playing, the animation goes there
  useEffect(() => { if (selUid && seq && !clk.current.playing) goTo(selUid, null); }, [selUid, seq]); // eslint-disable-line react-hooks/exhaustive-deps
  const hadSpan = useRef(!!LS.get().span);
  useEffect(() => LS.sub(() => { // (a 2판 window: the group's current bar — 걸음 4)
    const sel = LS.get();
    // RC8 5장 (현장 2-5 · B10 · U-7): the one selection's span let go in any window (③ · its separate or floating window ·
    // ④ · the other charts) is let go here too — not only by the run chart's own message
    const had = hadSpan.current; hadSpan.current = !!sel.span;
    if (had && !sel.span && span && !clk.current.playing) { setSpan(null); clk.current.pos = 0; setState('stopped'); LS.play(null); }
    if (HL && sel.span && !clk.current.playing) { // (걸음 7: a span chosen in the group (the FP run chart) — not playing, it is the playback's)
      const nx = spanOfSel(sel.span);
      if (nx && JSON.stringify(nx) !== JSON.stringify(span)) { setSpan(nx); clk.current.pos = 0; setState('stopped'); LS.play(null); return; }
    }
    if (!sel.uid || (sel.from === LS.id && sel.n === mineN.current)) return;
    goTo(sel.uid, sel.layer); // (playing too — RC7 4-2)
  }), [d, seq, unit, span, LS]); // eslint-disable-line react-hooks/exhaustive-deps
  // the keys (3.1 · 5): Space ▶/⏸, ← → a layer, the zoom key + ← → a bar, Home · End, ↑ ↓ a speed step
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const zk = e.ctrlKey || e.metaKey;
      if (e.key === ' ') { e.preventDefault(); if (clk.current.playing) pause(); else play(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); if (zk) barStep(-1); else goto(Math.round(clk.current.pos) - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (zk) barStep(1); else goto(Math.round(clk.current.pos) + 1); }
      else if (e.key === 'Home') { e.preventDefault(); goto(0); }
      else if (e.key === 'End') { e.preventDefault(); goto(stepsOf()); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudgeSpeed(e.key === 'ArrowUp' ? 1 : -1); }
    };
    if (V.hosted) return; // (a 2판 window: keys are the frame's one place — its commands, below)
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  // 5단계 차례 7 · 애니메이션 걸음 3: the same doings as the window's commands (animCommands — the frame runs the keys)
  useEffect(() => {
    HL?.handle({
      'anim.play': () => { if (clk.current.playing) pause(); else play(); },
      'anim.prev': () => goto(Math.round(clk.current.pos) - 1), 'anim.next': () => goto(Math.round(clk.current.pos) + 1),
      'anim.prevBar': () => barStep(-1), 'anim.nextBar': () => barStep(1),
      'anim.first': () => goto(0), 'anim.last': () => goto(stepsOf()),
      'anim.faster': () => nudgeSpeed(1), 'anim.slower': () => nudgeSpeed(-1),
    });
  });
  const ticks = unit === 'bar' ? BAR_TICKS : TICKS.filter((x) => x <= smax);
  const nudgeSpeed = (dir: 1 | -1) => {
    const i = ticks.findIndex((x) => x >= speed);
    const j = Math.max(0, Math.min(ticks.length - 1, (i < 0 ? ticks.length - 1 : ticks[i] === speed ? i : dir > 0 ? i - 1 : i) + dir));
    if (unit === 'bar') setSpeedB(ticks[j]); else setSpeedL(ticks[j]);
  };
  const setSpeed = (v: number) => {
    const max = unit === 'bar' ? 30 : smax, x = Math.round(v);
    if (x > max) { setNote(`최대 ${max} ${unit === 'bar' ? 'bar' : '층'}/초`); setTimeout(() => setNote(null), 1500); }
    const y = Math.max(1, Math.min(max, x));
    if (unit === 'bar') setSpeedB(y); else setSpeedL(y);
  };
  // the playback bar: drag = there (paused while dragging, the state before comes back when let go)
  const scrub = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = (x: number) => (Math.max(0, Math.min(1, (x - box.left) / box.width))) * stepsOf();
    const wasPlaying = clk.current.playing;
    if (wasPlaying) pause(false);
    clk.current.pos = at(e.clientX);
    const mv = (ev: PointerEvent) => { clk.current.pos = at(ev.clientX); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); clk.current.pos = Math.round(clk.current.pos); if (wasPlaying) play(); else if (state === 'stopped') setState('paused'); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  // the picture: zoom key + wheel = zoom about the mouse, Shift + drag = move, [맞춤]; Shift + wheel = the deviation factor (5)
  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const v = clk.current.view;
    if (e.ctrlKey || e.metaKey) { const f = Math.exp(-e.deltaY * 0.0015), r = e.currentTarget.getBoundingClientRect(), mx = e.clientX - r.left - r.width / 2, my = e.clientY - r.top - r.height / 2;
      v.tx = mx - (mx - v.tx) * f; v.ty = my - (my - v.ty) * f; v.zoom *= f; }
    else if (e.shiftKey) { setAutoF(false); setFactorM(Math.max(1, Math.min(5000, Math.round(factor * Math.exp(-e.deltaY * 0.002))))); }
  };
  useEffect(() => {  // (the zoom key + wheel never zooms the whole page here)
    const c = cv.current; if (!c) return;
    const w = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey || e.shiftKey) e.preventDefault(); };
    c.addEventListener('wheel', w, { passive: false });
    return () => c.removeEventListener('wheel', w);
  }, [d, safe]); // (a new canvas in safe mode: listened again)
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const v = clk.current.view;
    if (e.shiftKey) {
      const x0 = e.clientX, y0 = e.clientY, tx = v.tx, ty = v.ty;
      const mv = (ev: PointerEvent) => { v.tx = tx + ev.clientX - x0; v.ty = ty + ev.clientY - y0; };
      const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      return;
    }
    const pick = pointAt(e); setHl(pick === hl ? null : pick);
  };
  const pointAt = (e: React.MouseEvent<HTMLCanvasElement>): number | null => {
    if (!d || !seq || !ref || !cv.current) return null;
    const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const s = Math.round(toSeqPos(clk.current.pos)), bi = seq.bar[s], ki = seq.k[s];
    const ctx = document.createElement('canvas').getContext('2d')!;
    const out = draw(ctx, r.width, r.height, d, clk.current.view, { ref: [], start: [], now: moveAt(d, kind, ref, bi, ki), startsAgo: [], sameAgo: [], trail: [], join: false, arrows: 'off', maxUm, agePhase: 1, flash: null, stopped: true, square }, null);
    let best: number | null = null, bd = 14;
    out.pts.forEach((p, c) => { const dd = Math.hypot(p[0] - x, p[1] - y); if (dd < bd) { bd = dd; best = c; } });
    return best;
  };
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const onMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = pointAt(e);
    if (c == null || !d || !seq || !ref) { if (HL) HL.tip(null, 0, 0); else if (tip) setTip(null); return; }
    const s = Math.round(toSeqPos(clk.current.pos)), m = moveAt(d, kind, ref, seq.bar[s], seq.k[s])[c];
    const text = m ? `${d.cams[c].name} · DX ${m[0] >= 0 ? '+' : ''}${fmt(m[0], 2)} µm · DY ${m[1] >= 0 ? '+' : ''}${fmt(m[1], 2)} µm (롤의 첫 층 대비)` : `${d.cams[c].name} · 값 없음`;
    if (HL) HL.tip([text], e.clientX, e.clientY); else setTip({ x: e.clientX, y: e.clientY, text }); // (걸음 4: the frame's tooltip in a 2판 window)
  };
  const png = () => { const c = cv.current; if (c) void downloadUrl(c.toDataURL('image/png'), `animation_${eq}.png`); };
  const [rec, setRec] = useState(false);
  // (not from the canvas itself: it is not there on the first render, so the button came later, the row wrapped and the
  // playback bar moved down under the mouse — RC7 N11 "only the first click")
  const canRec = typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
  const video = () => {  // 6: the playback span as it is set now, recorded from the canvas (webm)
    const c = cv.current; if (!c || rec) return;
    const stream = c.captureStream(60), mr = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm' });
    const chunks: Blob[] = [];
    mr.ondataavailable = (ev) => chunks.push(ev.data);
    mr.onstop = () => { setRec(false); void downloadUrl(URL.createObjectURL(new Blob(chunks, { type: 'video/webm' })), `animation_${eq}.webm`); };
    clk.current.pos = 0; play(); setRec(true); mr.start();
    const wait = setInterval(() => { if (!clk.current.playing) { clearInterval(wait); mr.stop(); } }, 200);
  };
  const menu = (e: React.MouseEvent) => {
    e.preventDefault();
    const s = seq ? Math.round(toSeqPos(clk.current.pos)) : 0, b = d && seq ? d.bars[seq.bar[s]] : null;
    const open = HL ? (spec: Parameters<typeof openMenu>[0]) => HL.menu({ ...spec, uid: b?.uid ?? null }) : openMenu; // (걸음 4: the frame's quick menu — its rows for this bar · the window's commands)
    open({ x: e.clientX, y: e.clientY, kind: 'anim', name: 'anim', head: b ? `${b.label} · ${b.layer[seq!.k[s]]}층` : '애니메이션', items: [
      { key: 'play', group: 'play', label: '재생', shortcut: 'Space', run: play }, { key: 'pause', group: 'play', label: '일시정지', shortcut: 'Space', run: () => pause() },
      { key: 'stop', group: 'play', label: '정지', run: stop }, { key: 'first', group: 'range', label: '처음으로', shortcut: 'Home', run: () => goto(0) },
      { key: 'last', group: 'range', label: '마지막으로', shortcut: 'End', run: () => goto(stepsOf()) }, { key: 'fit', group: 'range', label: '맞춤', run: () => Object.assign(clk.current.view, { zoom: 1, tx: 0, ty: 0 }) },
      ...(b ? [{ key: 'open', group: 'open' as const, label: '이 층을 Bar 보기에서 열기', run: () => LS.follow({ uid: b.uid, layer: b.layer[seq!.k[s]], range: null }) }] : []),
      { key: 'png', group: 'export', label: 'PNG 로 저장', run: png },
    ] });
  };
  if (!eq || !rolls.length) return <div className="empty" data-testid="anim-norolls">재생할 롤이 없습니다 — ③ 롤 보기에서 롤을 고른 뒤 [▶ 애니메이션 보기] 를 누르세요</div>;
  if (err || !d || !seq) return <LoadState err={err} onRetry={retry} label="층별 값을 받는 중… (롤마다 처음 한 번 1 ~ 2초)" />; // (RC7 1-1: time · 취소 · 다시 시도)
  const nBars = seq.barFirst.length, durS = (unit === 'bar' ? nBars : seq.n) / Math.max(1, speed), perBar = seq.n / Math.max(1, nBars) / Math.max(1, speed);
  const slider = (label: string, v: number, set: (v: number) => void, max: number, testid: string, min = 0) => (
    <label className="row small" style={{ gap: 4 }}>{label}<input type="range" min={min} max={max} value={v} data-testid={`${testid}-range`} onChange={(e) => set(Number(e.target.value))} />
      <input type="number" className="input sm" style={{ width: 48 }} min={min} max={max} value={v} data-testid={testid} onChange={(e) => set(Math.max(min, Math.min(max, Number(e.target.value) || 0)))} /></label>);
  const btn = (k: string, label: string, title: string, on: () => void, pressed = false) => (
    <button type="button" className={`btn sm${pressed ? ' on' : ''}`} aria-pressed={pressed} data-testid={`anim-${k}`} title={title} onClick={on}>{label}</button>);
  const spIdx = Math.max(0, ticks.findIndex((x) => x >= speed));
  return (
    <div className="anim-page" data-testid="anim" data-state={state} data-steps={seq.n} data-kind={kind} data-parity={parity} style={{ padding: 8 }} onContextMenu={menu}>
      <div className="row small" style={{ gap: 6, flexWrap: 'wrap' }}>
        {!V.hosted && <><b>애니메이션 — {eq}</b><span className="muted">{rolls.join(' · ')}</span></>}{/* (걸음 6: a 2판 window's head names it) */}
        {span && <span className="chip accent" data-testid="anim-span">구간: {d.bars.find((b) => b.uid === span.from[0])?.label} {span.from[1] <= 1 ? '처음' : `${span.from[1]}층`} ~ {d.bars.find((b) => b.uid === span.to[0])?.label} {span.to[1] >= (d.bars.find((b) => b.uid === span.to[0])?.layer.slice(-1)[0] ?? 0) ? '끝까지' : `${span.to[1]}층`}
          <button type="button" className="btn sm" onClick={() => { setSpan(null); stop(); }}>{wd('baro.an.wholeRoll', {}, "롤 전체로")}</button></span>}
        <span style={{ marginLeft: 'auto' }} />{!V.hosted && <LinkButtons onPin={() => {}} />}
      </div>
      <div className="row small chart-tools" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
        {!V.hosted && <>{/* (걸음 6: a 2판 window — 값 종류 · 홀짝 on its tool row, NG 포함 its option) */}
        <span className="seg" role="group" aria-label="값 종류">{([['raw', '측정값'], ['actual', '보정값'], ['rel', 'Datum 상대값']] as const).map(([k, l]) => (
          <button key={k} type="button" className={kind === k ? 'on' : ''} data-testid={`anim-kind-${k}`} onClick={() => { setKind(k); if (LS.announce) announceValue(k); }}>{l}</button>))}</span>
        <span className="seg" role="group" aria-label="홀짝">{([['all', '전체'], ['odd', '홀수층'], ['even', '짝수층']] as const).map(([k, l]) => (
          <button key={k} type="button" className={parity === k ? 'on' : ''} data-testid={`anim-parity-${k}`} onClick={() => (H ? H.setParity(k) : useUI.getState().set({ parity: k }))}>{l}</button>))}</span>
        <label className="row" style={{ gap: 3 }}><input type="checkbox" checked={ng} onChange={(e) => setNg(e.target.checked)} /> NG 포함</label>
        </>}
        <button type="button" className="btn sm" data-testid="anim-fit" onClick={() => Object.assign(clk.current.view, { zoom: 1, tx: 0, ty: 0 })}>{wd('baro.an.fit', {}, "맞춤")}</button>
        {!V.hosted && <>{/* (걸음 6: 표시 — the window's options) */}
        <details className="menu chart-show"><summary className="btn sm">표시 ▾</summary><div className="menu-pop">
          <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={smooth} onChange={(e) => setSmooth(e.target.checked)} /> 층 사이를 부드럽게</label>
          <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={square} onChange={(e) => setSquare(e.target.checked)} /> 정사각형으로</label>
          <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={modesOn} data-testid="anim-modes" onChange={(e) => setModesOn(e.target.checked)} /> 모드 막대</label>
          <label className="row" style={{ gap: 4 }}><input type="checkbox" checked={diagOn} data-testid="anim-diag-on" onChange={(e) => setDiagOn(e.target.checked)} /> 진단 표시 (bar 의 유형 · 이상 bar)</label>
          <span className="row" style={{ gap: 4 }}>화살표 <span className="seg">{([['split', '가로·세로'], ['one', '하나로'], ['off', '끔']] as const).map(([k, l]) => (
            <button key={k} type="button" className={arrows === k ? 'on' : ''} data-testid={`anim-arrows-${k}`} onClick={() => setArrows(k)}>{l}</button>))}</span></span>
        </div></details>
        </>}
        <button type="button" className="btn sm" data-testid="anim-png" onClick={png}>PNG</button>
        {canRec && <button type="button" className="btn sm" data-testid="anim-video" disabled={rec} title={(unit === 'bar' ? nBars : seq.n) / speed > 120 ? wd('baro.an.videoLong', {}, "길어요 — [bar 마다] 로 바꾸면 짧아집니다") : wd('baro.an.videoTip', {}, "재생 구간을 지금 설정으로 녹화(webm)")} onClick={video}>{rec ? wd('baro.an.recording', {}, "녹화 중…") : wd('baro.an.video', {}, "동영상")}</button>}
      </div>
      {!V.hosted && <>{/* (걸음 6: the keys — the window's commands · its [?]) */}
      <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} data-testid="anim-hint"
        title="휠 = 확대 · Shift+끌기 = 이동 · Shift+휠 = 편차 배율 · Space = 재생/일시정지 · ← → 층 · bar · Home · End">
        {keyName()}+휠 = 확대 · Shift+끌기 = 이동 · Shift+휠 = 편차 배율 · Space = 재생/일시정지 · ← → 층 · {keyName()}+← → bar · Home · End</div>
      </>}
      {safe && <div className="small" data-testid="anim-safe" style={{ color: lostSafe ? 'var(--status-warn)' : 'var(--text-2)' }}>{lostSafe ? wd('baro.an.safeLost', {}, '그래픽 가속이 끊겨 안전 모드로 그림') : wd('baro.an.safeOn', {}, '안전 모드(CPU)로 그림')}
        {lostSafe && <button type="button" className="btn sm" data-testid="anim-safe-keep" style={{ marginLeft: 8 }} title={wd('baro.an.safeKeepTip', {}, '이 PC 에서 애니메이션을 늘 안전 모드(CPU)로 — 설정 › 그래픽 과 같은 스위치')} onClick={keepSafe}>{wd('baro.an.safeKeep', {}, '계속 안전 모드로')}</button>}</div>}
      <div className="row small" style={{ gap: 8, minHeight: 24 }} data-testid="anim-info"><b ref={info} data-testid="anim-pos" /> <span ref={timeEl} className="muted" />
        <span ref={gfx} data-testid="anim-gfx" className="muted" style={{ cursor: 'help' }} aria-label={wd('baro.an.gfxAria', {}, '그리기 상태')}>ⓘ</span>
        <span ref={diagEl} className="chip" data-testid="anim-diag" />
        <span className="muted">{wd('baro.an.infoLine', { f: factor, m: fmt(maxUm, 1) }, `· 편차 ×${factor} · 화살표 최대 = ${fmt(maxUm, 1)} µm`)}{kind === 'rel' ? wd('baro.an.relNote', {}, " · Datum 상대값: bar 의 시작 = 기준(겹침)") : ''}</span></div>
      {turnAny && turnSide && <div className="row small" style={{ gap: 8 }} data-testid="anim-side-head"><b style={{ flex: 1 }}>{wd('baro.an.sideBefore', {}, '돌리기 전 — 있는 그대로')}</b><b style={{ flex: 1 }}>{sideAfter}</b></div>}
      <div style={{ display: turnAny && turnSide ? 'grid' : 'block', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {turnAny && turnSide && <canvas key={safe ? 'cpu2' : 'gpu2'} ref={cv2} data-testid="anim-canvas-before" style={{ width: '100%', height: 'min(56vh, 620px)', display: 'block', background: 'var(--panel)', border: '1px solid var(--border)' }} />}
      <div style={{ position: 'relative' }}>
        <canvas key={safe ? 'cpu' : 'gpu'} ref={cv} data-testid="anim-canvas" data-safe={safe ? 1 : 0} style={{ width: '100%', height: 'min(56vh, 620px)', display: 'block', background: 'var(--panel)', border: '1px solid var(--border)', touchAction: 'none' }}
          onWheel={onWheel} onPointerDown={onDown} onMouseMove={onMove} onMouseLeave={() => (HL ? HL.tip(null, 0, 0) : setTip(null))} />
        <div className="small anim-legend" style={{ position: 'absolute', right: 8, top: 6, background: 'var(--panel)', padding: '2px 6px', opacity: 0.9 }}>
          <div><span style={{ borderTop: `1.5px dashed ${LAYER.ref}`, display: 'inline-block', width: 22, verticalAlign: 'middle' }} /> {wd('baro.an.lgRef', {}, "롤의 첫 층 (기준)")}</div>
          <div><span style={{ borderTop: `1.5px solid ${LAYER.barStart}`, display: 'inline-block', width: 22, verticalAlign: 'middle' }} /> {wd('baro.an.lgStart', {}, "이 bar 의 시작")}</div>
          <div><span style={{ borderTop: `3px solid ${LAYER.now}`, display: 'inline-block', width: 22, verticalAlign: 'middle' }} /> {wd('baro.an.lgNow', {}, "지금 층")}</div>
        </div>
        {tip && <div className="chip" style={{ position: 'fixed', left: tip.x + 12, top: tip.y + 12, pointerEvents: 'none', zIndex: 40 }} data-testid="anim-tip">{tip.text}</div>}
      </div>
      </div>
      {!V.hosted && <>{/* (G5 조건 ①: a 2판 window — how it draws (편차 배율 · 잔상 · 자취 · 잇는 선) is the window's options (⋯ · 상세); the body keeps the playback) */}
      <div className="row small" style={{ gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
        <label className="row" style={{ gap: 4 }}>{wd('baro.an.factor', {}, "편차 배율")}<input type="range" min={0} max={100} value={Math.round((Math.log(factor) / Math.log(5000)) * 100)} data-testid="anim-factor-range"
          onChange={(e) => { setAutoF(false); setFactorM(Math.max(1, Math.round(Math.exp((Number(e.target.value) / 100) * Math.log(5000))))); }} />
          <input type="number" className="input sm" style={{ width: 64 }} min={1} max={5000} value={factor} data-testid="anim-factor" onChange={(e) => { setAutoF(false); setFactorM(Math.max(1, Math.min(5000, Number(e.target.value) || 1))); }} />
          <button type="button" className={`btn sm${autoF ? ' on' : ''}`} data-testid="anim-factor-auto" onClick={() => setAutoF(true)}>{wd('baro.an.auto', {}, "자동")}</button></label>
      </div>
      <div className="row small" style={{ gap: 10, flexWrap: 'wrap', marginTop: 4 }} data-testid="anim-after">
        {wd('baro.an.after', {}, "잔상")} {slider(wd('baro.an.afterStart', {}, "bar 의 시작"), nStart, setNStart, 10, 'anim-n-start')} {slider(wd('baro.an.afterSame', {}, "같은 층"), nSame, setNSame, 10, 'anim-n-same')}
        <label className="row small" style={{ gap: 4 }} title={wd('baro.an.trailTip', {}, "지나온 시간만큼의 자취 — 층 수로는 속도 × 시간(10층보다 짧지 않음), 모서리마다 선 + 사각형 10개까지")}>{wd('baro.an.trail', {}, "자취")}
          <input type="range" min={0} max={5} step={0.5} value={trailSec} data-testid="anim-trail-sec-range" onChange={(e) => setTrailSec(Number(e.target.value))} />
          <input type="number" className="input sm" style={{ width: 52 }} min={0} max={5} step={0.5} value={trailSec} data-testid="anim-trail-sec"
            onChange={(e) => setTrailSec(Math.max(0, Math.min(5, Number(e.target.value) || 0)))} />{wd('baro.an.sec', {}, "초")}
          <span className="muted" data-testid="anim-trail-layers">≈ {trailSec <= 0 ? 0 : unit === 'bar'
            ? `${Math.min(Math.round(seq.n / Math.max(1, nBars)), Math.max(10, Math.round(perBar * speed * speed * trailSec)))}층 (bar 안에서만)` // (the trail never crosses a bar's start)
            : `${Math.max(10, Math.round(speed * trailSec))}층`}</span></label>
        <label className="row" style={{ gap: 3 }}><input type="checkbox" checked={join} data-testid="anim-join" onChange={(e) => setJoin(e.target.checked)} /> {wd('baro.an.join', {}, "잇는 선")}</label>
        <span className="muted" title={wd('baro.an.ageTip', {}, "나이 1 · 2 · 3 … 10 의 투명도")}>({[1, 2, 3].map((n) => ageStyle(n).a.toFixed(2)).join(' · ')} …)</span>
      </div>
      </>}
      <div className="row" style={{ gap: 4, flexWrap: 'wrap', marginTop: 6 }} data-testid="anim-buttons">
        {btn('first', wd('baro.an.first', {}, "⏮ 처음으로"), wd('baro.an.firstTip', {}, "처음으로 — Home"), () => goto(0, true))}
        {btn('prevbar', '⏪', wd('baro.an.prevBarTip', { k: keyName() }, `앞 bar 의 시작 — ${keyName()}+←`), () => barStep(-1))}
        {btn('prev', wd('baro.an.prevSym', {}, '◀'), wd('baro.an.prevTip', {}, "한 층 뒤로 — ←"), () => goto(Math.round(clk.current.pos) - 1))}{/* (검토 S7-57b §1-3 · L11: a 2판 window's step marks are not 재생's ▶ — the old frame's as they were) */}
        {btn('play', wd('baro.an.play', {}, "▶ 재생"), wd('baro.an.playTip', {}, "재생 — Space"), play, state === 'playing')}
        {btn('pause', wd('baro.an.pause', {}, "⏸ 일시정지"), wd('baro.an.pauseTip', {}, "일시정지 — Space (그 자리에 멈춤)"), () => pause(), state === 'paused')}
        {btn('stop', wd('baro.an.stop', {}, "⏹ 정지"), wd('baro.an.stopTip', {}, "정지 — 처음으로 돌아가고 차트를 재생 전으로 되돌립니다"), stop, state === 'stopped')}
        {btn('next', wd('baro.an.nextSym', {}, '▶'), wd('baro.an.nextTip', {}, "한 층 앞으로 — →"), () => goto(Math.round(clk.current.pos) + 1))}
        {btn('nextbar', '⏩', wd('baro.an.nextBarTip', { k: keyName() }, `다음 bar 의 시작 — ${keyName()}+→`), () => barStep(1))}
        {btn('last', wd('baro.an.last', {}, "⏭ 마지막으로"), wd('baro.an.lastTip', {}, "마지막으로 — End"), () => goto(stepsOf()))}
        <label className="row small" style={{ gap: 3 }}><input type="checkbox" checked={loop} data-testid="anim-loop" onChange={(e) => setLoop(e.target.checked)} /> {wd('baro.an.loop', {}, "되풀이")}</label>
        {!V.hosted && <span className="seg" role="group" aria-label="재생 단위">{/* (걸음 6: a 2판 window's tool row has it) */}{([['layer', wd('baro.an.unitLayer', {}, "층마다")], ['bar', wd('baro.an.unitBar', {}, "bar 마다")]] as const).map(([k, l]) => (
          <button key={k} type="button" className={unit === k ? 'on' : ''} data-testid={`anim-unit-${k}`} onClick={() => { stop(); setUnit(k); }}>{l}</button>))}</span>}
      </div>
      <div className="row small" style={{ gap: 6, marginTop: 4 }} data-testid="anim-speed-row">{wd('baro.an.speed', {}, "속도")}
        <input type="range" min={0} max={ticks.length - 1} step={0.01} value={spIdx} data-testid="anim-speed-range" style={{ width: 220 }}
          onChange={(e) => setSpeed(ticks[Math.round(Number(e.target.value))])} />
        <input type="number" className="input sm" style={{ width: 64 }} min={1} max={unit === 'bar' ? 30 : smax} defaultValue={speed} key={`${unit}-${speed}`} data-testid="anim-speed"
          onKeyDown={(e) => { if (e.key === 'Enter') setSpeed(Number((e.target as HTMLInputElement).value)); }} onBlur={(e) => setSpeed(Number(e.target.value))} /> {unit === 'bar' ? wd('baro.an.perBar', {}, "bar/초") : wd('baro.an.perLayer', {}, "층/초")}
        <span className="muted" data-testid="anim-dur">{wd('baro.an.dur', { a: Math.round(unit === 'bar' ? 1 / speed : perBar), m: Math.floor(durS / 60), s: Math.round(durS % 60) }, `한 bar 약 ${Math.round(unit === 'bar' ? 1 / speed : perBar)}초 · 구간 전체 약 ${Math.floor(durS / 60)}분 ${Math.round(durS % 60)}초`)}</span>
        {note && <span className="chip warn" data-testid="anim-note">{note}</span>}
      </div>
      <div className="anim-scrub" data-testid="anim-scrub" onPointerDown={scrub}
        style={{ position: 'relative', height: 26, marginTop: 6, background: 'var(--grid, #EEF0F3)', border: '1px solid var(--border)', borderRadius: 4, cursor: 'pointer', touchAction: 'none' }}>
        {seq.barFirst.map((f, j) => <span key={j} style={{ position: 'absolute', left: `${(100 * (unit === 'bar' ? 2 * j : f)) / Math.max(1, stepsOf())}%`, top: 0, bottom: 0, borderLeft: '1px solid var(--border, #B8BEC7)' }} />)}
        <div ref={handle} data-testid="anim-handle" style={{ position: 'absolute', top: -3, bottom: -3, width: 4, marginLeft: -2, background: PLAYHEAD, boxShadow: '0 0 0 1.5px #fff', left: '0%' }} />
      </div>
      <div className="small muted" style={{ marginTop: 2 }}>{wd('baro.an.count', { b: nBars, n: seq.n.toLocaleString() }, `${nBars} bar · ${seq.n.toLocaleString()} 층`)}{parity !== 'all' ? (parity === 'odd' ? wd('baro.an.oddOnly', {}, " (홀수층만)") : wd('baro.an.evenOnly', {}, " (짝수층만)")) : ''}</div>
    </div>
  );
}
