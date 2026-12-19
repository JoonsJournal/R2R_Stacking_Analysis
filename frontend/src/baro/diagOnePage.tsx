// S7-196a/196b/197 D · 판 10 (시안 S7b G10_Diag): 진단 한 장 — behind the switch '진단 한 장' (off at first). The numbers come from the
// roll trend this window already gets (`rt.d` — series · wording · reset), never from cutting the diagnosis's sentences (S7-196b §1 ①):
// head (the roll · evidence level · what grows + share · back each bar % · the margin's largest bucket) → roll tiles (2 rolls or more —
// pressed: the film · along · margin follow that roll) → the film (the mode's picture letter in six steps · the median bar's growth
// 0 → 100 %) → along the roll (each bar's start → end as the sawtooth · the trend line of the starts) · the margin used (the cells'
// levels counted) · where (the sides as one band · the verdict) → the evidence grid (✔ ✖ ? · — pressed → its tab · its bar) → trust ·
// the requests copy · Markdown · [자세히 ▸] (the old panel). Counting only — nothing reckoned here.
import { useEffect, useRef, useState } from 'react';
import type { Diagnosis, EffectLevel, RollTrend, RollTrendRoll } from '../api';
import { useWinWords } from '../lib/winStore';
import { useWinLink } from '../lib/winLink';
import { Glyph } from './glyphs/Glyph';
import { diagMarkdown, localDay, saveMarkdown } from '../lib/diagMarkdown';
import { Lko } from '../lib/labels';
import { LEVEL_KO, levelColor } from '../lib/effect';
import { GLYPH_KEYS } from '../lib/glyphs';
import { PLATE_BL, PLATE_OR } from '../lib/cardPlate';
import { saveCardPng } from '../lib/cardPng';
import { PlatePanel } from '../views/cause/platePanel';

const SIDE_COLOUR: Record<string, string> = { equip: PLATE_OR, roll: PLATE_BL, camera: 'rgba(203,213,225,0.85)' };
const KIND: Record<string, { mark: string; colour: string }> = { support: { mark: '✔', colour: '#4ade80' }, oppose: { mark: '✖', colour: PLATE_OR }, unknown: { mark: '?', colour: 'currentColor' }, info: { mark: '·', colour: 'currentColor' } }; // (the text's colour — light and dark)
const LEVELS: EffectLevel[] = ['none', 'small', 'big', 'grade'];
const HATCH = 'repeating-linear-gradient(135deg, rgba(154,160,166,0.35) 0 6px, rgba(154,160,166,0.15) 6px 12px)';
const AXIS_X = 36;
const SAW_N = 8; // (시안 13:55: the first bars only — readable; the whole roll is the roll trend window's)
const med = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** One roll's numbers for the page — read from its series (counting only). */
function rollNumbers(r: RollTrendRoll | undefined) {
  const s = r?.series, main = s?.main ?? null;
  const grows = (s?.cell ?? []).filter((c): c is Extract<typeof c, { kind: 'grow' }> => c.kind === 'grow');
  const withLevel = grows.filter((c) => c.level);
  const counts = LEVELS.map((k) => withLevel.filter((c) => c.level === k).length);
  const total = withLevel.length;
  const pcts = total ? counts.map((n) => Math.round((100 * n) / total)) : null;
  // (plain rounding — the server's margin_line rounds so: 31 · 64 · 6 on the big copy's first roll)
  const rhoRaw = main ? r?.reset?.[main]?.rho ?? null : null;
  const rho = rhoRaw == null ? null : Math.max(0, Math.min(1, rhoRaw));
  const E = med(grows.map((c) => Math.abs(c.E)).filter((x) => Number.isFinite(x)));
  // (the rows carry Ax · By combined — rot = By − Ax · shear = Ax + By; reset · main are per mode: the row = main's, else the wording's word, else its pair)
  const rowKey = !s ? null : [main, ...(r?.wording?.words ?? []), main === 'Ax' || main === 'By' ? 'rot' : null].find((k): k is string => !!k && !!s.rows[k]) ?? null;
  const row = rowKey ? s?.rows[rowKey] : undefined;
  const flat = !!r && (r.none === true || r.wording?.kind === 'none' || r.wording?.share === 0); // (S7-198 D-7: no trend inside a bar)
  return { main, rowKey, pcts, total, rho: flat ? null : rho, E: flat ? null : E, row, flat, n: s?.uids.length ?? 0 };
}

export function DiagOnePage({ diag, trend, barRes, onTab, onBar, onOld, onCause, rollKept, keepRoll }: { diag: Diagnosis; /** the roll trend this window already gets (rt.d) */ trend: RollTrend | null;
  /** rc8: the same rolls' bar results (uid → … margin % …) — the MARGIN × growth dots */ barRes?: { cols: string[]; bars: Record<string, unknown[]> } | null;
  onTab: (tab: string, row?: string) => void; onBar: (uid: string) => void; onOld: () => void; /** 시안 13:55: the cause analysis window over this equipment */ onCause?: () => void;
  /** 검토 S8-27c ④: the pressed roll kept with the window (its name) — '' none */ rollKept?: string; keepRoll?: (roll: string) => void }) {
  const w = useWinWords();
  const Lk = useWinLink(); // (the window's clipboard — as the old panel's [요청서 복사])
  const copy = (text: string): Promise<boolean> => (Lk.hosted ? Lk.copy(text) : Promise.resolve(false)); // (the frame's clipboard — C-3: no secure-only feature outside core/platform)
  const [copied, setCopied] = useState(false);
  // (S8-1 D-10: the evidence grid's columns by the page's own width — under 1400 px four, else six)
  const box = useRef<HTMLDivElement>(null);
  const [evCols, setEvCols] = useState(6);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setEvCols(el.clientWidth < 1400 ? 4 : 6)); ro.observe(el); return () => ro.disconnect(); }, []);
  const rolls = trend?.rolls ?? [];
  const [pick0, setPick0] = useState(0);
  const kept = rollKept ? rolls.findIndex((x) => x.roll === rollKept) : -1;
  const pick = kept >= 0 ? kept : pick0;
  const setPick = (i: number) => { setPick0(i); if (rolls[i]) keepRoll?.(rolls[i].roll); };
  const r = rolls[Math.min(pick, Math.max(0, rolls.length - 1))];
  const N = rollNumbers(r);
  const one = diag.level <= 1;
  const mode = N.flat ? null : [N.rowKey, N.main].find((k): k is string => !!k && GLYPH_KEYS.mode.includes(k)) ?? null;
  const mName = (x: string) => { const k = `rtmode_${x}`, ko = Lko(k); return ko && ko !== k ? w(`baro.lbl.${k}`, {}, ko) : x; };
  const modeName = N.rowKey ?? N.main ? mName((N.rowKey ?? N.main)!) : null;
  const rollName = (id: string) => id.split('@')[0];
  const title = r ? rollName(r.roll) : diag.rolls.length === 1 ? rollName(diag.rolls[0]) : diag.equip_id;
  const sides = (['equip', 'roll', 'camera'] as const).filter((s) => diag.sides[s]);
  const top = [...sides].sort((a, b) => diag.sides[b].p - diag.sides[a].p)[0];
  const reqLeft = diag.requests.filter((q) => !q.received);
  const reqText = () => [`[롤 경향 진단 — 더 필요한 자료] ${diag.equip_id} · ${diag.rolls.length}롤`, ...reqLeft.map((q, i) => `${i + 1}. ${q.what} — ${q.why}${q.ready ? ` (넣는 곳: ${q.where})` : ''}`)].join('\n');
  const share = (x: number) => Math.round(x <= 1 ? x * 100 : x);
  const grows = r && r.enough !== false ? r.wording?.words?.length ? `${r.wording.words.map(mName).join(' · ')}${r.wording.share != null ? ` ${share(r.wording.share)} %` : ''}` : modeName : null;
  const lvlWord = (k: EffectLevel) => w(`baro.d1.lvl.${k}`, {}, LEVEL_KO[k]);
  const bigLvl = N.pcts ? LEVELS[N.pcts.reduce((bi, x, i, a) => (x > a[bi] ? i : bi), 0)] : null;
  const head = (
    <div className="row" style={{ gap: 22, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }} data-testid="d1-head">
      <span style={{ display: 'inline-flex' }}><Glyph set={mode ? 'mode' : 'solid'} k={mode ?? 'normal'} size={40} level={2} title={false} /></span>
      <b style={{ fontSize: 24 }} data-testid="d1-title">{w('baro.d1.title', { t: title }, `${title} · 진단`)}</b>
      <span className="chip warn" data-testid="d1-chip">{w('baro.d1.chip', { dots: `${'●'.repeat(diag.level)}${'○'.repeat(Math.max(0, 5 - diag.level))}`, n: diag.rolls.length }, `근거 ${'●'.repeat(diag.level)}${'○'.repeat(Math.max(0, 5 - diag.level))} · 롤 ${diag.rolls.length} 개`)}</span>
      <div style={{ maxWidth: 360 }}><b style={{ fontSize: 20 }} data-testid="d1-inside">{r && r.enough === false ? w('baro.d1.notJudged', { why: r.why ?? '–' }, `판정 못 함 — ${r.why ?? '–'}`) : N.flat ? w('baro.d1.flat', {}, '경향 없음') : grows ?? diag.head.inside}</b><div className="small muted">{w('baro.d1.insideSub', {}, 'bar 안에서 자라는 것')}</div></div>
      {!N.flat && <div><b style={{ fontSize: 20 }} data-testid="d1-rho">{N.rho != null ? w('baro.d1.rho', { p: Math.round(N.rho * 100) }, `되돌아감 ${Math.round(N.rho * 100)} %`) : '–'}</b><div className="small muted">{w('baro.d1.rhoSub', {}, 'bar 마다 처음으로')}</div></div>}
      {bigLvl && N.pcts && !N.flat && <div>{/* (S8-1 D-9: a roll with no trend — no third head number; the band below says what it counts) */}<b style={{ fontSize: 20 }} data-testid="d1-head-margin">{`${lvlWord(bigLvl)} ${N.pcts[LEVELS.indexOf(bigLvl)]} %`}</b><div className="small muted">{w('baro.d1.marginSub', {}, '쓴 설계 마진 — 가장 큰 갈래')}</div></div>}
      <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }} data-png-skip>
        <button type="button" className="btn sm" data-testid="d1-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=d1]'); if (el) void saveCardPng(el, `진단_${diag.equip_id}`, 1.5); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
        <button type="button" className="btn sm" data-testid="d1-old" onClick={onOld}>{w('baro.c1.old', {}, '자세히 ▸')}</button>
      </span>
    </div>);
  // (S7-197 D-5: two rolls or more — a tile a roll; pressed → the film · along · margin follow it)
  const tiles = rolls.length > 1 && (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(6, rolls.length)}, minmax(0, 1fr))`, gap: 8, marginBottom: 12 }} data-testid="d1-rolls">
      {rolls.map((x, i) => { const n = rollNumbers(x), on = x === r, mn = n.rowKey ?? n.main ? mName((n.rowKey ?? n.main)!) : null;
        return <button key={x.roll} type="button" data-testid="d1-roll" aria-pressed={on} onClick={() => setPick(i)} title={x.roll}
          style={{ textAlign: 'left', border: `2px solid ${on ? PLATE_OR : 'var(--stroke-1)'}`, borderRadius: 8, padding: '8px 10px', background: 'transparent', color: 'inherit', cursor: 'pointer', minWidth: 0 }}>
          <b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{rollName(x.roll)}</b>
          <span className="small" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.enough === false ? w('baro.d1.notJudged', { why: x.why ?? '–' }, `판정 못 함 — ${x.why ?? '–'}`) : n.flat ? w('baro.d1.flat', {}, '경향 없음') : `${x.wording?.words?.map(mName).join(' · ') || mn || '–'}${x.wording?.share != null ? ` · ${share(x.wording.share)} %` : ''}`}</span>
        </button>; })}
    </div>);
  const film = (
    <PlatePanel testid="d1-film" title={N.E != null ? w('baro.d1.filmE', {}, '필름 띠 — bar 하나가 쌓이는 동안(첫 층 → 맨 위) · 꼴 = 자라는 모드의 그림(과장) · 수 = 가운데 bar 의 자란 양 — 층마다 잰 것이 아님')
      : w('baro.d1.film', {}, '필름 띠 — bar 하나가 쌓이는 동안(첫 층 → 맨 위) · 꼴 = 자라는 모드의 그림 · 층마다의 값은 이 답에 없어 꼴만(과장)')}>
      {mode ? <div className="row" style={{ gap: 12, justifyContent: 'space-around', flexWrap: 'wrap' }}>
        {[0, 20, 40, 60, 80, 100].map((p, j) => <div key={p} data-testid="d1-scene" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, color: j === 5 ? PLATE_OR : undefined }}>
          <Glyph set="mode" k={mode} size={64 + j * 4} level={j <= 1 ? 1 : j <= 3 ? 2 : 3} title={false} />
          <span className="small">{j === 0 ? w('baro.d1.first', {}, '첫 층') : j === 5 ? w('baro.d1.top', {}, '맨 위') : `${p} %`}</span>
          {N.E != null && <span className="small muted" data-testid="d1-scene-um">{`${((N.E * p) / 100).toFixed(1)} µm`}</span>}</div>)}
      </div> : <div className="small muted" data-testid="d1-film-none">{w('baro.d1.filmNone', {}, '없음 — 자라는 것이 없음')}</div>}
    </PlatePanel>);
  // (S7-197 D-3: the sawtooth from the values — bar i's start d[i] → its end d[i] + g[i]; the trend line of the starts; named in the picture)
  const saw = (() => {
    const row = N.row; if (!row) return null;
    const pts: { i: number; a: number; b: number }[] = [];
    row.d.forEach((d, i) => { const g = row.g[i]; if (d != null && g != null && pts.length < SAW_N) pts.push({ i, a: d, b: d + g }); });
    if (pts.length < 2) return null;
    const i0 = pts[0].i, i1 = pts[pts.length - 1].i;
    const lo = pts.reduce((m, p) => Math.min(m, p.a, p.b), Infinity), hi = pts.reduce((m, p) => Math.max(m, p.a, p.b), -Infinity), span = hi - lo || 1;
    const W0 = 40, W1 = 350, H0 = 16, H1 = 100, step = (W1 - W0) / Math.max(1, i1 - i0 + 1);
    const X = (i: number) => W0 + (i - i0) * step, Y = (v: number) => H1 - ((v - lo) / span) * (H1 - H0);
    const path = pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.i).toFixed(1)},${Y(p.a).toFixed(1)} L${(X(p.i) + step * 0.85).toFixed(1)},${Y(p.b).toFixed(1)}`).join(' '); // (one line: grows in a bar · drops to the next bar's start)
    // (the starts' trend over these bars — the d_line's slope, drawn from its own y at i0 → i1)
    const L = row.d_line.line, at = (i: number) => (L ? L.y0 + ((L.y1 - L.y0) * (i - L.from)) / Math.max(1, L.to - L.from) : 0);
    const lab = (i: number) => r?.series?.labels[i] ?? `${i + 1}`;
    return { path, L: L && { x0: X(i0), y0: Y(Math.min(hi, Math.max(lo, at(i0)))), x1: X(i1) + step * 0.85, y1: Y(Math.min(hi, Math.max(lo, at(i1)))) }, first: lab(i0), last: lab(i1), n: pts.length, lo, hi, H0, H1, W0, W1 };
  })();
  const along = (
    <PlatePanel testid="d1-along" title={w('baro.d1.alongT', {}, '롤을 따라 — bar 마다 되풀이되는가 · 롤 전체로 커지는가')}>
      <div className="small" data-testid="d1-along-line" style={{ marginBottom: 6 }}>{diag.head.along}</div>
      {saw ? <svg viewBox="0 0 360 150" width="100%" height={150} role="img" aria-label={diag.head.along} data-testid="d1-saw" data-values="1">
        <text x={AXIS_X} y={saw.H0 + 4} fontSize={10} fill="currentColor" opacity={0.7} textAnchor="end">{saw.hi.toFixed(1)}</text>
        <text x={AXIS_X} y={saw.H1} fontSize={10} fill="currentColor" opacity={0.7} textAnchor="end">{saw.lo.toFixed(1)}</text>
        <path d={saw.path} fill="none" stroke={PLATE_OR} strokeWidth={1.6} />
        {saw.L && <line x1={saw.L.x0} x2={saw.L.x1} y1={saw.L.y0} y2={saw.L.y1} stroke={PLATE_BL} strokeWidth={1.6} strokeDasharray="5 4" />}
        <text x={saw.W0} y={saw.H1 + 10} fontSize={9} fill="currentColor" opacity={0.7}>{saw.first}</text>
        <text x={saw.W1} y={saw.H1 + 10} fontSize={9} fill="currentColor" opacity={0.7} textAnchor="end">{saw.last}</text>
        {!N.flat && <text x={saw.W0} y={128} fontSize={11} fill={PLATE_OR}>{N.rho != null ? w('baro.d1.sawName', { p: Math.round(N.rho * 100) }, `되돌아감 ${Math.round(N.rho * 100)} % — bar 마다 처음으로`) : w('baro.d1.sawName0', {}, 'bar 마다 시작 → 끝')}</text>}
        <text x={saw.W0} y={144} fontSize={11} fill={PLATE_BL}>{w('baro.d1.lineName', { a: diag.head.along }, `롤을 따라: ${diag.head.along}`)}</text>
      </svg> : <div className="small muted">{w('baro.d1.noSaw', {}, '없음 — 이 롤의 bar 마다 값이 없음')}</div>}
      {saw && <div className="small muted">{w('baro.d1.alongFootV2', { m: modeName ?? '–', n: saw.n }, `${modeName ?? '–'} · µm · 처음 ${saw.n} bar · 롤 경향 창과 같은 값`)}</div>}
    </PlatePanel>);
  // (rc8 · S7-200: MARGIN × growth — a dot a bar of the shown roll: its growth E (the roll trend) · its margin % (the bar results), paired by uid)
  const dots = (() => {
    if (!barRes || !r?.series) return null;
    const mi = barRes.cols.indexOf('margin') >= 0 ? barRes.cols.indexOf('margin') : 3;
    const pts: { e: number; m: number; uid: string }[] = [];
    r.series.uids.forEach((uid, i) => { const c = r.series!.cell[i]; const row = barRes.bars[uid]; const m = row ? Number(row[mi]) : NaN;
      if (c && c.kind === 'grow' && Number.isFinite(c.E) && Number.isFinite(m)) pts.push({ e: Math.abs(c.E), m, uid }); });
    if (pts.length < 3) return <div className="small muted" data-testid="d1-dots-none" style={{ marginTop: 8 }}>{w('baro.d1.dotsNone', {}, '점 그림 없음 — 마진과 자란 양이 함께 있는 bar 가 셋보다 적음')}</div>;
    const W = 300, H = 130, L = 34, B = 28, ex = pts.reduce((a, p) => Math.max(a, p.e), 0) || 1, m0 = pts.reduce((a, p) => Math.min(a, p.m), Infinity), m1 = pts.reduce((a, p) => Math.max(a, p.m), -Infinity), ms = m1 - m0 || 1;
    const X = (v: number) => L + 4 + (v / ex) * (W - L - 14), Y = (v: number) => 10 + (1 - (v - m0) / ms) * (H - B - 14); // (S8-2: 4 px inside the axes)
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 360, marginTop: 8 }} data-testid="d1-dots" data-n={pts.length} role="img" aria-label={w('baro.d1.dotsAria', {}, 'MARGIN × 자란 양')}>
        <line x1={L} x2={W - 6} y1={H - B} y2={H - B} stroke="currentColor" strokeOpacity={0.3} />
        <line x1={L} x2={L} y1={6} y2={H - B} stroke="currentColor" strokeOpacity={0.3} />
        <text x={L - 4} y={10} fontSize={9} textAnchor="end" fill="currentColor" opacity={0.7}>{`${m1.toFixed(1)}`}</text>
        <text x={L - 4} y={H - B} fontSize={9} textAnchor="end" fill="currentColor" opacity={0.7}>{`${m0.toFixed(1)}`}</text>
        <text x={W - 6} y={H - 6} fontSize={9} textAnchor="end" fill="currentColor" opacity={0.7}>{w('baro.d1.dotsX', { v: ex.toFixed(1) }, `자란 양 → ${ex.toFixed(1)} µm`)}</text>
        <text x={L} y={H - 6} fontSize={9} fill="currentColor" opacity={0.7}>{w('baro.d1.dotsY', {}, '↑ MARGIN %')}</text>
        {pts.map((p) => <circle key={p.uid} cx={X(p.e)} cy={Y(p.m)} r={3} fill={PLATE_OR} fillOpacity={0.75} data-nav-skip="" style={{ cursor: 'pointer' }} onClick={() => onBar(p.uid)}><title>{p.uid}</title></circle>)}
      </svg>);
  })();
  const margin = (
    <PlatePanel testid="d1-margin" title={w('baro.d1.marginT', {}, '자란 양이 쓴 설계 마진')}>
      {N.pcts && <>
        <div style={{ display: 'flex', height: 30, borderRadius: 4, overflow: 'hidden', marginBottom: 4 }} data-testid="d1-margin-band" data-n={N.total} data-pcts={N.pcts.join(',')}>
          {LEVELS.map((k, j) => N.pcts![j] > 0 && <div key={k} data-testid="d1-margin-seg" data-level={k} title={`${lvlWord(k)} · ${N.pcts![j]} %`} style={{ flex: `${N.pcts![j]} 0 0`, background: levelColor(k), color: k === 'none' || k === 'small' ? '#111827' : '#ffffff', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', whiteSpace: 'nowrap' }}>{N.pcts![j] >= 8 ? `${N.pcts![j]} %` : ''}</div>)}
        </div>
        <div className="row small" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>{LEVELS.map((k, j) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: levelColor(k) }} />{`${lvlWord(k)} ${N.pcts![j]} %`}</span>)}</div>
        <div className="small muted" style={{ marginBottom: 6 }}>{rolls.length > 1 ? w('baro.d1.marginNr', { n: N.total, r: title }, `${title} · 자란 bar ${N.total} 개를 센 몫`) : w('baro.d1.marginN', { n: N.total }, `자란 bar ${N.total} 개를 센 몫`)}</div>
      </>}
      {diag.margin_line ? <div data-testid="d1-margin-line" style={{ fontSize: 14, marginBottom: 8 }}>{rolls.length > 1 && <span className="small muted">{w('baro.d1.marginAll', { n: rolls.length }, `고른 롤 ${rolls.length} 개 모두 — `)}</span>}{diag.margin_line}</div> : <div className="small muted">{w('baro.d1.noMargin', {}, '없음 — 이 답에 마진의 줄이 없음')}</div>}
      <div className="small muted" data-testid="d1-impact">{diag.impact}</div>
      {dots}
    </PlatePanel>);
  const where = (
    <PlatePanel testid="d1-where" title={w('baro.c1.where', {}, '어디의 문제인가 — 띠의 길이 = 그쪽일 가능성')} foot={one && sides.length ? w('baro.d1.whereFoot', {}, '빗금 = 가를 수 없음 · 롤 3 개부터 색 띠') : undefined}>
      {sides.length ? <div style={{ display: 'flex', height: 30, borderRadius: 4, overflow: 'hidden' }} data-testid="d1-sides">
        {sides.map((s) => <div key={s} data-testid="d1-side-seg" title={`${s} ${diag.sides[s].pct}`} style={{ flex: `${Math.max(0.02, diag.sides[s].p)} 0 0`, background: one ? HATCH : s === top ? SIDE_COLOUR[s] : 'rgba(100,116,139,0.55)',
          color: !one && s === top ? '#111827' : 'inherit', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }}>{`${w(`baro.c1.side.${s}`, {}, s)}${one ? '' : ` ${diag.sides[s].pct}`}`}</div>)}
      </div> : <div className="small muted">{w('baro.c1.noSides', {}, '없음 — 고른 것에 쪽의 수가 없음')}</div>}
      <div style={{ marginTop: 8, fontWeight: 600 }} data-testid="d1-verdict">{diag.verdict}</div>
      {onCause && <button type="button" className="btn sm" style={{ marginTop: 8 }} data-testid="d1-cause" data-png-skip onClick={onCause}>{w('baro.d1.toCause', {}, '이 설비의 다른 롤과 함께 원인 분석 ▸')}</button>}
    </PlatePanel>);
  const ev = (
    <PlatePanel testid="d1-evidence" title={w('baro.d1.evT', { n: diag.evidence.length }, `근거 ${diag.evidence.length} 줄 — ✔ 받침 · ✖ 어긋남 · ? 가를 수 없음 · · 알림 — 누르면 그 창 · 그 bar`)}>
      {diag.evidence.length ? <div style={{ display: 'grid', gridTemplateColumns: `repeat(${evCols}, minmax(0, 1fr))`, gap: 8 }} data-cols={evCols}>
        {diag.evidence.map((e, i) => { const k = KIND[e.kind] ?? KIND.info, go = e.link && (e.link.tab || e.link.bar);
          return <button key={i} type="button" data-testid="d1-ev" data-id={e.id} data-kind={e.kind} disabled={!go} title={e.need ? `${e.text}\n${e.need}` : e.text}
            onClick={() => { if (e.link?.tab) onTab(e.link.tab, e.link.row); if (e.link?.bar) onBar(e.link.bar); }}
            style={{ textAlign: 'left', border: '1px solid var(--stroke-1)', borderRadius: 6, padding: '8px 10px', background: 'transparent', color: 'inherit', cursor: go ? 'pointer' : 'default', display: 'flex', gap: 8, minWidth: 0 }}>
            <span style={{ color: k.colour, fontWeight: 700, fontSize: 16 }}>{k.mark}</span>
            <span style={{ minWidth: 0 }}><span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 13 }}>{e.text}</span><span className="small muted">{e.id}</span></span>
          </button>; })}
      </div> : <div className="small muted">{w('baro.d1.noEv', {}, '없음')}</div>}
    </PlatePanel>);
  const foot = (
    <div className="row" style={{ gap: 10, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }} data-testid="d1-foot">
      <b>{w('baro.d1.trust', {}, '믿을 만한 정도')}</b>
      <span className="small muted" style={{ flex: 1, minWidth: 0 }} title={diag.trust.limits.join('\n')}>{`${w('baro.dg.trust', { r: diag.trust.rolls, u: diag.trust.used, b: diag.trust.bars }, `롤 ${diag.trust.rolls}개 · bar ${diag.trust.used} / ${diag.trust.bars}개 사용`)}${diag.trust.limits[0] ? ` · ${diag.trust.limits[0]}` : ''}${diag.trust.limits.length > 1 ? ` · ${w('baro.d1.more', { n: diag.trust.limits.length - 1 }, `한계 ${diag.trust.limits.length - 1} 줄 더`)}` : ''}`}</span>
      <span data-png-skip style={{ display: 'inline-flex', gap: 8 }}>
        {reqLeft.length > 0 && <button type="button" className="btn sm" data-testid="d1-copy" onClick={() => void copy(reqText()).then(setCopied)}>{copied ? w('baro.dg.copied', {}, '복사함') : w('baro.d1.copy', { n: reqLeft.length }, `더 필요한 자료 ${reqLeft.length} · 요청서 복사`)}</button>}
        <button type="button" className="btn sm" data-testid="d1-md" onClick={() => saveMarkdown(diagMarkdown(diag, (id) => Lko(`hyp_${id}`)), `진단_${diag.equip_id}_${localDay()}.md`)}>{w('baro.dg.md', {}, 'Markdown 받기')}</button>
      </span>
    </div>);
  return (
    <div ref={box} className="panel" data-testid="d1" data-level={diag.level} data-roll={r?.roll ?? ''} data-main={N.main ?? ''} data-row={N.rowKey ?? ''} style={{ padding: 16 }}>
      {head}{tiles}{film}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 12 }}>{along}{margin}{where}</div>
      <div style={{ marginTop: 12 }}>{ev}</div>
      {foot}
      <div className="small muted" style={{ marginTop: 8 }}>{w('baro.d1.src2', {}, '재료: 이 창이 이미 받는 진단의 줄 · 롤 경향의 값(자라는 것 · 되돌아감 · bar 마다 시작과 끝 · 마진 갈래를 셈) — 새 셈 없음')}</div>
    </div>);
}
