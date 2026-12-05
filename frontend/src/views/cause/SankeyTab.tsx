// 7단계 차례 5 걸음 2 (S7_차례5_걸음0_Sankey (b) · 검토 S7-47 §2): 한 건의 기여 Sankey — the B layer (추정): the chosen family →
// its sides (설비 · 롤 · 카메라) · 그 밖 · 아직 가르지 못한 몫 → each side's candidates, as wide as rc8's estimated probability
// (the answer's sides.p · candidates[].p · p_other · p_undecided — nothing reckoned here). Drawn as an estimate: hatched with a
// faint fill, each candidate's range as a whisker, the head '추정', rc8's words under it. The share not told apart is always
// drawn (a thin band and its words). A candidate · a side pressed → that candidate on the fishbone; 그 밖 · 아직 가르지 못한
// 몫 → '먼저 확인할 것'. A (어디서) · A′ (어떤 꼴) come in step 3.
// 걸음 1 ((a) 집단): [집단 | 한 건] — the EP's rolls → the phenomenon types (L1 marks — map A's counts) → the side of this
// window's cause answer, as wide as the rolls (counts — solid); fewer than 5 rolls read: no bands, '판단 불가'.
import { useContext, useEffect, useRef, useState } from 'react';
import { api, type CauseCand, type CauseContrib, type CauseFamily, type CauseFlow } from '../../api';
import { useAsync } from '../../hooks';
import { usePaint } from '../../lib/chartPaint';
import { Lko } from '../../lib/labels';
import { WinHostContext } from '../../lib/winStore';
import { sankeyA, type AGraph } from './sankeyA';
import { GlyphPlain } from '../../components/GlyphPlain';
import { layout, type SLink, type SNode } from './sankeyLayout';

type Side = 'equip' | 'roll' | 'camera';
const SIDES: Side[] = ['equip', 'roll', 'camera'];
const SIDE_WORD: Record<Side, string> = { equip: '설비 쪽', roll: '롤 쪽', camera: '측정(카메라)' };
const pctOf = (p: number) => `${Math.round(p * 100)} %`;

/** The B layer's nodes and bands (pure): family → sides · 그 밖 · 아직 가르지 못한 몫 → candidates (likeliest first). */
export function sankeyB(f: CauseFamily): { nodes: (SNode & { label: string; kind: string; c?: CauseCand; side?: Side })[]; links: (SLink & { side: string })[] } | null {
  if (f.p_other == null || f.p_undecided == null) return null; // (an older answer — the numbers are not there)
  const sides = SIDES.filter((s) => f.sides[s] && f.sides[s].p > 0);
  const cands = [...f.candidates].sort((a, b) => b.p - a.p);
  const nodes: (SNode & { label: string; kind: string; c?: CauseCand; side?: Side })[] = [{ id: 'fam', col: 0, label: f.title, kind: 'fam' }];
  const links: (SLink & { side: string })[] = [];
  for (const s of sides) { nodes.push({ id: `s:${s}`, col: 1, label: SIDE_WORD[s], kind: 'side', side: s }); links.push({ from: 'fam', to: `s:${s}`, value: f.sides[s].p, side: s }); }
  nodes.push({ id: 'other', col: 1, label: '그 밖', kind: 'other' }); links.push({ from: 'fam', to: 'other', value: f.p_other, side: 'other' });
  if (f.p_undecided > 0) { nodes.push({ id: 'undecided', col: 1, label: '아직 가르지 못한 몫', kind: 'undecided' }); links.push({ from: 'fam', to: 'undecided', value: f.p_undecided, side: 'undecided' }); }
  for (const s of sides) for (const c of cands.filter((x) => x.side === s)) { nodes.push({ id: `c:${c.id}`, col: 2, label: c.id, kind: 'cand', c, side: s }); links.push({ from: `s:${s}`, to: `c:${c.id}`, value: c.p, side: s }); }
  return { nodes, links };
}

/** 차례 5 걸음 3 (S7-56a §2-4): the measured layer — where → modes → this phenomenon's share · the rest; solid, its own scale
 *  (the variation = 100). Folded: one hatched node and its words · a variation under the floor: [그래도 펼쳐 보기] (S7-86 §2). */
function AFlow({ g, width, height, expand, onExpand }: { g: AGraph; width: number; height: number; expand: boolean; onExpand?: () => void }) {
  const { pc } = usePaint();
  const ink = pc('text-1', 'currentColor'), soft = pc('text-3', '#888');
  const col: Record<string, string> = { roll: pc('series-1', '#1F5FBF'), bar: pc('series-2', '#C2410C'), rb: pc('series-1', '#1F5FBF'), layer: pc('series-3', '#2E7D32'), fam: ink, rest: soft };
  if (g.nodes.length === 1 && g.nodes[0].kind === 'fold') return (
    <div data-testid="sankey-a" data-fold="all" style={{ width, padding: 12, border: `1px dashed ${soft}`, background: `repeating-linear-gradient(45deg, color-mix(in srgb, ${soft} 18%, transparent) 0 3px, transparent 3px 9px)` }}>
      <b>{g.nodes[0].label}</b>
      {onExpand && /변동이 작음/.test(g.nodes[0].label) && <button type="button" className="btn sm" style={{ marginLeft: 8 }} data-testid="sankey-a-expand" onClick={onExpand}>{expand ? '접기' : '그래도 펼쳐 보기'}</button>}
    </div>);
  const L0 = 8, R0 = 190;
  const L = layout(g.nodes, g.links, { width: Math.max(160, width - L0 - R0), height, nodeW: 10, gap: 10, minPx: 2 });
  const at = new Map(L.nodes.map((x) => [x.id, x]));
  return (
    <svg width={width} height={L.height + 24} role="img" aria-label="어디서 · 어떤 꼴" data-testid="sankey-a" data-fold={g.nodes.some((x) => x.part === 'rb') ? 'merge' : 'none'}>
      <text x={L0} y={10} fill={soft}>어디서 — 잰 것</text>
      {L.nodes.some((x) => x.col === 1) && <text x={L0 + L.nodes.find((x) => x.col === 1)!.x} y={10} fill={soft}>어떤 꼴</text>}
      <g transform="translate(0,18)">
        {L.links.map((l) => { const part = g.links.find((x) => x.from === l.from && x.to === l.to)!.part; return (
          <path key={`${l.from}>${l.to}`} d={l.path} transform={`translate(${L0},0)`} fill="none" stroke={col[part] ?? soft} strokeOpacity={0.45} strokeWidth={l.w}
            data-testid="sankey-a-band" data-from={l.from} data-to={l.to} data-v={l.value}><title>{`${l.from.replace(/^[wmf]:/, '')} → ${l.to.replace(/^[wmf]:/, '')} ${Math.round(l.value)} % — 잰 것`}</title></path>); })}
        {g.nodes.map((nd) => { const p = at.get(nd.id)!; const x = L0 + p.x, cy = p.y + p.h / 2, c = nd.part ? col[nd.part] : nd.kind === 'fam' ? ink : soft;
          // (U-186 · rc6 당김: the mode's picture letter (B · 16) before its name — the two largest full, the rest faint (§2 '여럿이면');
          //  Ax · By (가로 · 세로 밀림) have no letter of their own yet — asked)
          const pctOf = (q: { label: string }) => Number(q.label.match(/(\d+) %$/)?.[1] ?? 0), mk = nd.kind === 'mode' ? nd.id.replace(/^m:/, '') : '', gk = ['Tx', 'Ty', 'Sx', 'Sy', 'Kx', 'Ky'].includes(mk) ? mk : '';
          const rank = g.nodes.filter((q) => q.kind === 'mode' && q.id !== 'm:etc').sort((a, z) => pctOf(z) - pctOf(a)).indexOf(nd), share = pctOf(nd), lv = (share >= 50 ? 3 : share >= 20 ? 2 : 1) as 1 | 2 | 3, gx = gk ? 24 : 0; // (the two largest shares full · the share says how strongly drawn) 
          return (
          <g key={nd.id} data-testid="sankey-a-node" data-id={nd.id} data-kind={nd.kind}>
            <rect x={x} y={p.y} width={10} height={p.h} fill={c} stroke={c} />
            {/* (검토 S7-92 · 1366: a label longer than the room before the next column — its '— …' part left out, the whole in the tooltip) */}
            {(() => { const next = L.nodes.filter((q) => q.col === (p as { col?: number }).col! + 1).reduce((m, q) => Math.min(m, q.x), Infinity);
              const room = Number.isFinite(next) ? next - p.x - 18 : Infinity, short = nd.label.length * 7 > room ? nd.label.replace(/ — .*?(\d+ %)$/, ' $1') : nd.label;
              return <>{gk && <g transform={`translate(${x + 13},${cy - 10})`} opacity={rank < 2 ? 1 : 0.3} data-testid="sankey-a-glyph" data-k={gk}><GlyphPlain set="mode" k={gk} size={20} level={lv} /></g>}
                <text x={x + 14 + gx} y={cy + 4} fill={ink} stroke={pc('surface-1', '#fff')} strokeWidth={3} paintOrder="stroke" data-short={short !== nd.label ? 1 : undefined}>{short}<title>{nd.label}</title></text></>; })()}
          </g>); })}
      </g>
    </svg>);
}

function CaseSankey({ f, level, n, picked, onPick, onTab, contrib }: { f: CauseFamily | null; level: number; n: number; picked: string | null; onPick: (c: CauseCand) => void; onTab: (tab: string) => void; contrib?: CauseContrib | null }) {
  // (U-176 ① · 검토 S7-87b §2 · S7-90: 켬 — the A · A′ layer in every 2판 window (the old frame's Sankey as it was))
  const host = useContext(WinHostContext);
  const showA = !!host;
  const expand = host?.keep?.get('expandSmall') === true;
  const { pc } = usePaint();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(560, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  if (!f) return <div className="small muted" data-testid="sankey-none">찾은 것이 없어 그림이 없음</div>;
  const g = sankeyB(f);
  if (!g) return <div className="small muted" data-testid="sankey-old">이 답에는 몫의 수가 없음 — 다시 계산하면 그려짐</div>;
  const gA = showA ? sankeyA(contrib, f.key, expand) : null;
  const wA = gA ? Math.round(w * 0.46) : 0, CUT = gA ? 96 : 0, wB = w - wA - CUT;
  const ink = pc('text-1', 'currentColor'), soft = pc('text-3', '#888');
  const color: Record<string, string> = { equip: pc('accent', '#1F5FBF'), roll: pc('rank-4', '#C2410C'), camera: pc('rank-2', '#7CB342'), other: soft, undecided: pc('stroke-3', '#999') };
  const L0 = 150, R0 = 400, H = Math.max(200, Math.min(420, 30 * g.nodes.filter((x) => x.col === 2).length + 60));
  const L = layout(g.nodes, g.links, { width: Math.max(240, wB - L0 - R0), height: H, nodeW: 10, gap: 10, minPx: 2 });
  const at = new Map(L.nodes.map((x) => [x.id, x]));
  const press = (id: string) => { const nd = g.nodes.find((x) => x.id === id); if (!nd) return;
    if (nd.kind === 'cand' && nd.c) { onPick(nd.c); onTab('fishbone'); }
    else if (nd.kind === 'side' && nd.side) { const c = [...f.candidates].filter((x) => x.side === nd.side).sort((a, b) => b.p - a.p)[0]; if (c) { onPick(c); onTab('fishbone'); } }
    else if (nd.kind === 'other' || nd.kind === 'undecided') onTab('impact'); };
  const one = level <= 1;
  // (the shares' words are the answer's — rc8's pct(), as the verdict line above says them; the screen does not round again)
  const words = (nd: { kind: string; side?: Side }) => (nd.kind === 'side' && nd.side ? f.sides[nd.side].pct : nd.kind === 'other' ? f.other : nd.kind === 'undecided' ? (f.undecided ?? pctOf(f.p_undecided ?? 0)) : '');
  const short = (s: string) => (s.length > 15 ? `${s.slice(0, 14)}…` : s);
  return (
    <div ref={box} data-testid="sankey" data-kind="case" style={{ fontSize: 11 }}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline', marginBottom: 4 }}>
        <b style={{ fontSize: 13 }}>한 건의 기여 — {f.title}</b><span style={{ color: soft }}>{f.verdict}{one ? ` · 롤 ${n}개 — 쪽을 가를 수 없어 범위만 굳음` : ''}</span>
        <span style={{ marginLeft: 'auto', color: soft }} data-testid="sankey-layers">{gA ? '잰 것(왼쪽) · 추정(오른쪽) — 눈금이 다름' : '추정의 겹만 보임'}</span>
      </div>
      {gA?.head && <div style={{ color: soft, marginBottom: 2 }} data-testid="sankey-a-head">{gA.head}{gA.why ? ` · ${gA.why}` : ''}</div>}
      {gA && !gA.head && gA.why && <div style={{ color: soft, marginBottom: 2 }} data-testid="sankey-a-head">{gA.why}</div>}
      <div className="row" style={{ alignItems: 'flex-start', gap: 0, rowGap: 14 /* (검토 S7-92: B under A when narrow — a line between them) */ }}>
      {gA && <AFlow g={gA} width={wA} height={H} expand={expand} onExpand={host?.keep ? () => host.keep!.set('expandSmall', !expand) : undefined} />}
      {gA && <div data-testid="sankey-cut" style={{ width: CUT, alignSelf: 'stretch', borderLeft: `1px dashed ${soft}`, padding: '18px 6px 0', color: soft, fontSize: 11 }}>눈금 바뀜 — 여기부터 추정(이 유형 = 100)</div>}
      <svg width={L0 + L.nodes.reduce((m, x) => Math.max(m, x.x), 0) + 10 + R0} height={L.height + 24} role="img" aria-label="한 건의 기여 Sankey" data-testid="sankey-svg">
        <defs>{Object.entries(color).map(([k, c]) => (
          <pattern key={k} id={`sk-h-${k}`} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
            <rect width={6} height={6} fill={c} opacity={0.18} /><line x1={0} y1={0} x2={0} y2={6} stroke={c} strokeWidth={2.2} opacity={0.65} /></pattern>))}</defs>
        <text x={L0 + (at.get('fam')?.x ?? 0)} y={10} fill={soft}>찾은 것</text>
        {L.nodes.some((x) => x.col === 1) && <text x={L0 + (L.nodes.find((x) => x.col === 1)!.x)} y={10} fill={soft} data-testid="sankey-head-est">쪽 — 추정</text>}
        {L.nodes.some((x) => x.col === 2) && <text x={L0 + (L.nodes.find((x) => x.col === 2)!.x)} y={10} fill={soft}>후보 — 추정</text>}
        <g transform="translate(0,18)">
          {L.links.map((l) => { const s = g.links.find((x) => x.from === l.from && x.to === l.to)!.side; return (
            <path key={`${l.from}>${l.to}`} d={l.path} transform={`translate(${L0},0)`} fill="none" stroke={`url(#sk-h-${s})`} strokeWidth={l.w} data-testid="sankey-band" data-from={l.from} data-to={l.to} data-v={l.value}
              style={{ cursor: 'pointer' }} onClick={() => press(l.to)}><title>{`${l.to.replace(/^[sc]:/, '')} ${pctOf(l.value)} — 추정`}</title></path>); })}
          {g.nodes.map((nd) => { const p = at.get(nd.id)!; const c = color[nd.side ?? nd.kind] ?? soft, x = L0 + p.x, cy = p.y + p.h / 2; return (
            <g key={nd.id} data-testid="sankey-node" data-id={nd.id} data-kind={nd.kind} data-v={p.v} style={{ cursor: nd.kind === 'fam' ? undefined : 'pointer' }} onClick={() => press(nd.id)}>
              <rect x={x} y={p.y} width={10} height={p.h} fill={nd.kind === 'fam' ? ink : `url(#sk-h-${nd.side ?? nd.kind})`} stroke={c} strokeWidth={picked && nd.c?.id === picked ? 2.5 : 1} />
              {nd.col === 0 && <text x={x - 6} y={cy + 4} textAnchor="end" fill={ink} fontWeight={700}>{nd.label}</text>}
              {nd.col === 1 && <text x={x + 14} y={cy + 4} fill={ink} stroke={pc('surface-1', '#fff')} strokeWidth={3} paintOrder="stroke" data-testid="sankey-side-word">{nd.label} {words(nd)}{nd.kind === 'undecided' ? ' ▸ 먼저 확인할 것' : ''}</text>}
              {nd.col === 2 && nd.c && (() => { const r = nd.c.range_p ?? [nd.c.p, nd.c.p]; return (<>
                {/* (S7-49 §1-2: the range on the bands' own scale — the node could be as tall as hi · as short as lo) */}
                <line data-testid="sankey-whisker" data-px={Math.round((r[1] - r[0]) * L.k)} x1={x + 16} x2={x + 16} y1={cy - (r[1] * L.k) / 2} y2={cy + (r[1] * L.k) / 2} stroke={c} strokeWidth={2} />
                <line x1={x + 13} x2={x + 19} y1={cy - (r[1] * L.k) / 2} y2={cy - (r[1] * L.k) / 2} stroke={c} strokeWidth={2} /><line x1={x + 13} x2={x + 19} y1={cy + (r[1] * L.k) / 2} y2={cy + (r[1] * L.k) / 2} stroke={c} strokeWidth={2} />
                <line x1={x + 12} x2={x + 20} y1={cy - (r[0] * L.k) / 2} y2={cy - (r[0] * L.k) / 2} stroke={c} strokeWidth={1} /><line x1={x + 12} x2={x + 20} y1={cy + (r[0] * L.k) / 2} y2={cy + (r[0] * L.k) / 2} stroke={c} strokeWidth={1} />
                <text x={x + 26} y={cy + 4} fill={ink} fontWeight={picked === nd.c.id ? 700 : 400}>{nd.c.id} {nd.c.pct} ({nd.c.range[0]} ~ {nd.c.range[1]}) {short(Lko(`hyp_${nd.c.id}`))}{nd.c.lean ? ' ※' : ''}<title>{`${nd.c.id} ${Lko(`hyp_${nd.c.id}`)} — ${nd.c.pct} (${nd.c.range[0]} ~ ${nd.c.range[1]}) · 추정`}</title></text></>); })()}
            </g>); })}
        </g>
      </svg>
      </div>
      <div style={{ color: soft, marginTop: 4 }} data-testid="sankey-note">{gA ? <>왼쪽 = 잰 것(채움 · 변동 전체 = 100 · 띠의 굵기 = 제곱합의 몫) — 곧게 자란 몫만 · 층의 흔들림 · 굽음은 밖<br /></> : null}빗금 · 흐린 채움 = 추정 · 띠의 굵기 = 추정 확률 · 수염 = 범위(띠와 같은 눈금 — 근거 하나씩 빼 보고 사전 몫을 바꿔 본 것) · ※ 근거 하나에 크게 기댐<br />
        추정 확률 = 근거를 센 점수의 가능성 — 확정된 원인의 비율이 아님 · 함께 나온다 ≠ 때문이다 · 후보 · 쪽을 누르면 어골도 · 아직 가르지 못한 몫 › 먼저 확인할 것</div>
    </div>
  );
}

/** 걸음 1: the group Sankey of the window's equipment × model (backend eqview/flow — counts, not probabilities). */
function GroupSankey({ eq, model, rolls, exclude, onFam, fams }: { eq: string; model: string; rolls: string[]; exclude: string[]; onFam: (k: string) => void; fams: Set<string> }) {
  const { pc } = usePaint();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(560, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  const [d, err] = useAsync<CauseFlow | null>(() => (eq && model ? api.eqviewFlow(eq, model, rolls, exclude) : Promise.resolve(null)), [eq, model, rolls.join(','), exclude.join(',')]);
  const soft = pc('text-3', '#888');
  if (err) return <div className="small warn-txt" data-testid="sankey-group-err">{String(err)}</div>;
  return (
    <div ref={box} data-testid="sankey" data-kind="group" data-enough={d ? (d.enough ? 1 : 0) : ''} style={{ fontSize: 11 }}>
      {!d ? <div className="small muted">모으는 중…</div> : !d.enough ? (
        <div data-testid="sankey-group-short" style={{ padding: 14, border: `1px dashed ${soft}`, background: `repeating-linear-gradient(45deg, color-mix(in srgb, ${soft} 18%, transparent) 0 3px, transparent 3px 9px)` }}>
          <b>판단 불가 — 읽은 롤 {d.n_read}개(5개부터)</b> · 기간을 넓히세요 · 이 설비 × 모델의 롤 {d.n_rolls}개{d.n_rolls > d.n_read ? ` 가운데 ${d.n_rolls - d.n_read}개는 아직 읽지 않음` : ''}</div>
      ) : (() => {
        const word = (id: string) => (id.startsWith('ep:') ? `${eq} · ${model}` : d.words[id] ?? id);
        return (<>
          <div style={{ color: soft, marginBottom: 4 }}>롤 {d.n_rolls}개(읽은 롤 {d.n_read}) · 폭 = 롤 수(한 롤이 유형 여럿에 잡히면 유형마다 셈 — 띠의 합 ≥ 롤 수) · 판정의 쪽 = 이 창의 원인 답</div>
          <FlowSvg d={d} width={w} word={word} can={(id) => id.startsWith('k:') && fams.has(id.slice(2))} onNode={(id) => { if (id.startsWith('k:') && fams.has(id.slice(2))) onFam(id.slice(2)); }} />
          <div style={{ color: soft, marginTop: 4 }}>빗금 = 아직 읽지 않음 · 판정 못 함 · 판정 없음 · 가를 수 없음 · 유형(▸)을 누르면 그 찾은 것의 한 건 그림 · 함께 나온다 ≠ 때문이다</div>
        </>); })()}
    </div>
  );
}

export function SankeyTab(p: { f: CauseFamily | null; level: number; n: number; picked: string | null; onPick: (c: CauseCand) => void; onTab: (tab: string) => void;
  eq: string; model: string; rolls: string[]; exclude: string[]; fams: string[]; onFam: (k: string) => void; contrib?: CauseContrib | null }) {
  const [view, setView] = useState<'case' | 'group'>('case');
  const btn = (v: 'case' | 'group', label: string) => <button type="button" className={`btn sm${view === v ? ' on' : ''}`} aria-pressed={view === v} data-testid={`sankey-view-${v}`} onClick={() => setView(v)}>{label}</button>;
  return (
    <div>
      <div className="row" style={{ gap: 4, marginBottom: 6 }}>{btn('group', '집단')}{btn('case', '한 건')}</div>
      {view === 'group' ? <GroupSankey eq={p.eq} model={p.model} rolls={p.rolls} exclude={p.exclude} fams={new Set(p.fams)} onFam={(k) => { p.onFam(k); setView('case'); }} />
        : <CaseSankey f={p.f} level={p.level} n={p.n} picked={p.picked} onPick={p.onPick} onTab={p.onTab} contrib={p.contrib} />}
    </div>
  );
}

/** 걸음 1 · 4: the counts' Sankey drawing (the group's · the wide window's — 원인 흐름): roll counts, solid; 아직 읽지 않음 · 판정 못 함 ·
 *  판정 없음 · 가를 수 없음 hatched · as tall as its busiest column · a node's count in a larger type. */
export function FlowSvg({ d, width, word, can, onNode }: { d: { nodes: { id: string; col: number; n?: number }[]; links: { from: string; to: string; value: number }[] }; width: number;
  word: (id: string) => string; can: (id: string) => boolean; onNode: (id: string) => void }) {
  const { pc } = usePaint();
  const ink = pc('text-1', 'currentColor'), soft = pc('text-3', '#888');
  const sideColor: Record<string, string> = { 's:equip': pc('accent', '#1F5FBF'), 's:roll': pc('rank-4', '#C2410C'), 's:camera': pc('rank-2', '#7CB342') };
  const hatched = (id: string) => id === 'k:unread' || id === 's:short' || id === 's:noverdict' || id === 's:cannot';
  const most = [0, 1, 2].reduce((m, c) => Math.max(m, d.nodes.filter((x) => x.col === c).length), 1);
  // (many nodes in a column — the wide window's EPs: the gap is the words' height, so no two labels overlap)
  const gap = most > 6 ? 18 : 10, H = Math.max(56, Math.min(720, (most > 6 ? 44 : 34) * most + 20)), L0 = 170, R0 = 210;
  const L = layout(d.nodes, d.links, { width: Math.max(240, width - L0 - R0), height: H, nodeW: 10, gap, minPx: 2 });
  return (
    <svg width={L0 + L.nodes.reduce((m, x) => Math.max(m, x.x), 0) + 10 + R0} height={L.height + 16} role="img" aria-label="Sankey" data-testid="sankey-svg"><g transform="translate(0,8)">{/* (room for the top label) */}
      <defs><pattern id="skg-h" patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)"><rect width={6} height={6} fill={soft} opacity={0.15} /><line x1={0} y1={0} x2={0} y2={6} stroke={soft} strokeWidth={2} opacity={0.6} /></pattern></defs>
      {L.links.map((l) => <path key={`${l.from}>${l.to}`} d={l.path} transform={`translate(${L0},0)`} fill="none" stroke={hatched(l.to) ? 'url(#skg-h)' : (sideColor[l.to] ?? soft)} strokeOpacity={hatched(l.to) ? 1 : 0.45} strokeWidth={l.w}
        data-testid="sankey-band" data-from={l.from} data-to={l.to} data-v={l.value}><title>{`${word(l.from)} → ${word(l.to)} · 롤 ${l.value}`}</title></path>)}
      {L.nodes.map((nd) => { const x = L0 + nd.x, cy = nd.y + nd.h / 2, c = can(nd.id); return (
        <g key={nd.id} data-testid="sankey-node" data-id={nd.id} data-v={nd.v} style={{ cursor: c ? 'pointer' : undefined }} onClick={() => onNode(nd.id)}>
          <rect x={x} y={nd.y} width={10} height={nd.h} fill={hatched(nd.id) ? 'url(#skg-h)' : (sideColor[nd.id] ?? ink)} stroke={sideColor[nd.id] ?? soft} />
          <text x={nd.col === 0 ? x - 6 : x + 14} y={cy + 4} textAnchor={nd.col === 0 ? 'end' : 'start'} fill={ink} stroke={pc('surface-0', '#fff')} strokeWidth={2} paintOrder="stroke" fontWeight={nd.col === 0 ? 700 : 400}>
            {word(nd.id)} <tspan fontSize={most > 6 ? 12 : 14} fontWeight={700} data-testid="sankey-count">{nd.id.startsWith('ep:') ? `롤 ${d.nodes.find((x) => x.id === nd.id)?.n ?? nd.v}` : nd.v}</tspan>{c ? ' ▸' : ''}</text>
        </g>); })}
    </g></svg>);
}
