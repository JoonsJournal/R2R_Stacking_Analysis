// 7단계 차례 4 걸음 4 (S7_차례4_걸음4_걸음0_어골도 · 검토 S7-46 §3 · S7-47 §1): 어골도 — the chosen family's candidates on a
// fishbone: a level spine with the head (the family and its verdict) at its right end · the four big bones always (롤 · 설비
// above, 카메라 · 그 밖 below) slanting onto the spine, each as thick as its side's share (rc8's `sides` — broken when the
// verdict cannot tell them apart) · on each big bone the middle bones of U-111 (bones.ts) that hold a shown candidate, a short
// level tick each · the small bones = the candidates (as long as their estimated probability, ✔ ✘ counts = the evidence
// table's) — three a big bone (the likeliest) + '외 n' (opens) so the picture fits the window · the tail = the share not yet
// told apart. The words stay level; only the bones slant. A candidate pressed: the view's 근거 풀이 and the evidence column.
import { useLayoutEffect, useRef, useState } from 'react';
import type { CauseCand, CauseFamily } from '../../api';
import { usePaint } from '../../lib/chartPaint';
import { Lko } from '../../lib/labels';
import { BONES, boneOf, type Side } from './bones';

const SIDE_WORD: Record<Side, string> = { roll: '롤', equip: '설비', camera: '카메라', other: '그 밖' };
const ORDER: Side[] = ['roll', 'equip', 'camera', 'other'];
export const SHOWN = 3; // candidates a big bone shows before '외 n' (S7-47 §1: the picture fits 1280 × 800)
const A = 8, B = 52, PAD = 62; // the bone's far end · its end on the spine · the words' left edge (px in the zone)

/** The fishbone's content (pure): every side · its middle bones with their candidates (likeliest first). */
export function fishOf(f: CauseFamily) {
  const cands = [...f.candidates].sort((a, b) => b.p - a.p);
  return ORDER.map((side) => {
    const mine = cands.filter((c) => (c.side === 'camera' ? 'camera' : boneOf(c.id).side === 'other' ? 'other' : boneOf(c.id).side) === side);
    const bones = BONES.filter((b) => b.side === side).map((b) => ({ bone: b.bone, cands: mine.filter((c) => b.hyps.includes(c.id)) })).filter((b) => b.cands.length);
    const loose = mine.filter((c) => !BONES.some((b) => b.hyps.includes(c.id)));
    if (loose.length) bones.push({ bone: '그 밖', cands: loose });
    const s = f.sides[side];
    return { side, p: s?.p ?? null, pct: s?.pct ?? '', range: s?.range ?? null, bones, n: mine.length };
  });
}

/** What a big bone shows: its likeliest `SHOWN` candidates (all when opened), on the middle bones that hold them. */
export function shownOf(s: ReturnType<typeof fishOf>[number], all: boolean) {
  const keep = new Set([...s.bones.flatMap((b) => b.cands)].sort((a, b) => b.p - a.p).slice(0, all ? undefined : SHOWN).map((c) => c.id));
  return { bones: s.bones.map((b) => ({ bone: b.bone, cands: b.cands.filter((c) => keep.has(c.id)) })).filter((b) => b.cands.length), more: s.n - keep.size };
}

type Zone = ReturnType<typeof fishOf>[number];

function BigBone({ s, up, color, unsure, picked, onPick, ink, soft, accent }: { s: Zone; up: boolean; color: string; unsure: boolean; picked: string | null;
  onPick: (c: CauseCand) => void; ink: string; soft: string; accent: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(false);
  const [geo, setGeo] = useState<{ h: number; ys: number[] }>({ h: 0, ys: [] });
  useLayoutEffect(() => { // (the ticks meet the slanting bone where each middle bone's words are)
    const el = box.current; if (!el) return;
    const measure = () => { const r = el.getBoundingClientRect(); const ys = [...el.querySelectorAll('[data-tick]')].map((x) => Math.round(x.getBoundingClientRect().top - r.top + 8));
      setGeo((g) => (g.h === Math.round(r.height) && g.ys.join() === ys.join() ? g : { h: Math.round(r.height), ys })); };
    measure(); const ro = new ResizeObserver(measure); ro.observe(el); return () => ro.disconnect();
  });
  const { bones, more } = shownOf(s, all);
  const w = s.p == null ? 2 : Math.max(2, Math.round(s.p * 10));
  const xAt = (y: number) => (geo.h ? (up ? A + ((B - A) * y) / geo.h : B - ((B - A) * y) / geo.h) : A);
  const label = (
    <div style={{ display: 'flex', gap: 6, alignItems: 'baseline', fontSize: 13, fontWeight: 700, color: ink, margin: up ? '0 0 4px' : '4px 0 0' }}>
      <span style={{ color }}>{SIDE_WORD[s.side]}</span><span style={{ fontSize: 12, fontWeight: 400, color: soft }} title={s.range ? `범위 ${s.range[0]} ~ ${s.range[1]}` : undefined}>{s.pct || '—'}</span>
    </div>);
  return (
    <div ref={box} data-testid="fish-side" data-side={s.side} data-p={s.p ?? ''} style={{ position: 'relative', minWidth: 0, paddingLeft: PAD, paddingTop: up ? 0 : 6, paddingBottom: up ? 6 : 0 }}>
      <svg aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: PAD, height: '100%', overflow: 'visible', pointerEvents: 'none' }}>
        {geo.h > 0 && <line data-testid="fish-bone-big" x1={up ? A : B} y1={up ? 0 : -10} x2={up ? B : A} y2={up ? geo.h + 10 : geo.h} stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={unsure ? '6 4' : undefined} />}
        {geo.ys.map((y, i) => <line key={i} x1={xAt(y)} y1={y} x2={PAD - 4} y2={y} stroke={color} strokeWidth={1.5} />)}
      </svg>
      {up && label}
      {!bones.length && <div style={{ fontSize: 11, color: soft }}>걸린 후보 없음</div>}
      {bones.map((b) => (
        <div key={b.bone} data-testid="fish-bone-mid" data-bone={b.bone}>
          <div data-tick style={{ fontSize: 12, color: ink, lineHeight: '16px' }}>{b.bone}</div>
          {b.cands.map((c) => (
            <button key={c.id} type="button" data-testid="fish-cand" data-id={c.id} data-support={c.support.length} data-oppose={c.oppose.length} onClick={() => onPick(c)} title={Lko(`hyp_${c.id}`)}
              style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', fontSize: 11, lineHeight: '15px', padding: '0 0 0 8px', background: 'none', border: 'none', color: ink, cursor: 'pointer', textAlign: 'left',
                outline: picked === c.id ? `2px solid ${accent}` : undefined }}>
              <span style={{ width: 30, flex: 'none', fontWeight: 700 }}>{c.id}</span>
              <span style={{ flex: 'none', width: Math.max(3, Math.round(c.p * 80)), height: 5, background: color, opacity: 0.85, borderRadius: 2 }} />
              <span style={{ flex: 'none', color: soft }}>{c.pct}</span>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{Lko(`hyp_${c.id}`)}</span>
              <span style={{ flex: 'none', color: soft }}>✔{c.support.length} ✘{c.oppose.length}</span>
            </button>))}
        </div>))}
      {(more > 0 || all) && s.n > SHOWN && <button type="button" className="core-link small" data-testid="fish-more" onClick={() => setAll((x) => !x)} style={{ fontSize: 11, paddingLeft: 8 }}>{all ? '접기' : `외 ${more}`}</button>}
      {!up && label}
    </div>);
}

export function FishBone({ f, picked, onPick }: { f: CauseFamily | null; picked: string | null; onPick: (c: CauseCand) => void }) {
  const { pc } = usePaint();
  if (!f) return <div className="small muted" data-testid="fish-none">찾은 것이 없어 어골도가 없음</div>;
  const sides = fishOf(f);
  const unsure = /가를 수 없음|판단 불가/.test(f.verdict);
  const ink = pc('text-1', 'currentColor'), soft = pc('text-3', '#888'), accent = pc('accent', '#1F5FBF');
  const sideColor: Record<Side, string> = { roll: pc('rank-4', '#C2410C'), equip: pc('accent', '#1F5FBF'), camera: pc('rank-2', '#7CB342'), other: soft };
  const bone = (s: Zone, up: boolean) => <BigBone key={s.side} s={s} up={up} color={sideColor[s.side]} unsure={unsure} picked={picked} onPick={onPick} ink={ink} soft={soft} accent={accent} />;
  return (
    <div data-testid="fish" data-unsure={unsure ? 1 : 0} style={{ fontSize: 11 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(150px, 210px)', gridTemplateRows: 'auto 20px auto', columnGap: 10, alignItems: 'end' }}>
        <div style={{ gridColumn: 1, gridRow: 1 }}>{bone(sides[0], true)}</div>
        <div style={{ gridColumn: 2, gridRow: 1 }}>{bone(sides[1], true)}</div>
        <div data-testid="fish-spine" style={{ gridColumn: '1 / 3', gridRow: 2, position: 'relative', height: 20, alignSelf: 'stretch' }}>
          <span style={{ position: 'absolute', left: 0, right: -10, top: 8, height: 4, background: ink, opacity: 0.6, borderRadius: 2 }} />
          {f.undecided && <span data-testid="fish-tail" style={{ position: 'absolute', left: 0, top: -1, padding: '0 6px', fontSize: 11, color: soft, background: pc('surface-1', 'transparent') }}>꼬리 — 아직 가르지 못한 몫 {f.undecided}</span>}
        </div>
        <div style={{ gridColumn: 1, gridRow: 3, alignSelf: 'start' }}>{bone(sides[2], false)}</div>
        <div style={{ gridColumn: 2, gridRow: 3, alignSelf: 'start' }}>{bone(sides[3], false)}</div>
        <div data-testid="fish-head" style={{ gridColumn: 3, gridRow: '1 / 4', alignSelf: 'center', padding: '6px 12px', border: `2px solid ${ink}`, borderRadius: '6px 28px 28px 6px', fontWeight: 700, fontSize: 13, color: ink }}>
          {f.title}<div style={{ fontWeight: 400, fontSize: 12, marginTop: 2 }}>{f.verdict}</div></div>
      </div>
      <div style={{ marginTop: 6, color: soft }}>큰 뼈의 굵기 = 그 쪽의 몫{unsure ? '(끊긴 선 = 판정이 가르지 못함 · 범위는 마우스)' : ''} · 잔뼈의 길이 = 추정 확률(확정된 원인의 비율이 아님) · 누르면 근거 풀이</div>
    </div>
  );
}
