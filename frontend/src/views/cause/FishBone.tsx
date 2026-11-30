// 7단계 차례 4 걸음 4 (S7_차례4_걸음4_걸음0_어골도 · 검토 S7-46 §3): 어골도 — the chosen family's candidates on the fishbone:
// the head = the family and its verdict · four big bones always (롤 · 설비 · 카메라 · 그 밖), each as thick as its side's share
// (rc8's `sides` — hatched when the verdict cannot tell them apart) · the middle bones of U-111 (bones.ts) that hold a
// candidate · the small bones = the candidates (as wide as their estimated probability, ✔ ✘ counts = the evidence table's) —
// over three on a bone: the three likeliest + '외 n' (opens) · the tail = the share not yet told apart. Laid out in blocks so
// no words overlap (11 px at 1280). A candidate pressed: the view's 근거 풀이 (its staircase) and the evidence table's column.
import { useState } from 'react';
import type { CauseCand, CauseFamily } from '../../api';
import { usePaint } from '../../lib/chartPaint';
import { Lko } from '../../lib/labels';
import { BONES, boneOf, type Side } from './bones';

const SIDE_WORD: Record<Side, string> = { roll: '롤', equip: '설비', camera: '카메라', other: '그 밖' };
const ORDER: Side[] = ['roll', 'equip', 'camera', 'other'];

/** The fishbone's content (pure): every side · its middle bones with their candidates (likeliest first). */
export function fishOf(f: CauseFamily) {
  const cands = [...f.candidates].sort((a, b) => b.p - a.p);
  return ORDER.map((side) => {
    const mine = cands.filter((c) => (c.side === 'camera' ? 'camera' : boneOf(c.id).side === 'other' ? 'other' : boneOf(c.id).side) === side);
    const bones = BONES.filter((b) => b.side === side).map((b) => ({ bone: b.bone, cands: mine.filter((c) => b.hyps.includes(c.id)) })).filter((b) => b.cands.length);
    const loose = mine.filter((c) => !BONES.some((b) => b.hyps.includes(c.id)));
    if (loose.length) bones.push({ bone: '그 밖', cands: loose });
    const s = f.sides[side];
    return { side, p: s?.p ?? null, pct: s?.pct ?? '', range: s?.range ?? null, bones };
  });
}

export function FishBone({ f, picked, onPick }: { f: CauseFamily | null; picked: string | null; onPick: (c: CauseCand) => void }) {
  const { pc } = usePaint();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!f) return <div className="small muted" data-testid="fish-none">찾은 것이 없어 어골도가 없음</div>;
  const sides = fishOf(f);
  const unsure = /가를 수 없음|판단 불가/.test(f.verdict);
  const ink = pc('text-1', 'currentColor'), soft = pc('text-3', '#888'), accent = pc('accent', '#1F5FBF');
  const sideColor: Record<Side, string> = { roll: pc('rank-4', '#C2410C'), equip: pc('accent', '#1F5FBF'), camera: pc('rank-2', '#7CB342'), other: soft };
  const block = (s: (typeof sides)[number]) => {
    const w = s.p == null ? 2 : Math.max(2, Math.round(s.p * 14));
    return (
      <div key={s.side} data-testid="fish-side" data-side={s.side} data-p={s.p ?? ''} style={{ minWidth: 0, padding: '6px 8px', borderRadius: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: ink }}>
          <span>{SIDE_WORD[s.side]}</span>
          <span data-testid="fish-bone-big" title={s.range ? `범위 ${s.range[0]} ~ ${s.range[1]}` : undefined} style={{ flex: 1, height: w, minHeight: 2, borderRadius: 2,
            background: unsure ? `repeating-linear-gradient(45deg, ${sideColor[s.side]} 0 4px, transparent 4px 8px)` : sideColor[s.side] }} />
          <span style={{ fontSize: 12, fontWeight: 400, color: soft }}>{s.pct || '—'}</span>
        </div>
        {!s.bones.length && <div style={{ fontSize: 11, color: soft, marginTop: 4 }}>걸린 후보 없음</div>}
        {s.bones.map((b) => { const key = `${s.side}|${b.bone}`, all = open[key], shown = all ? b.cands : b.cands.slice(0, 3); return (
          <div key={b.bone} data-testid="fish-bone-mid" data-bone={b.bone} style={{ marginTop: 6, paddingLeft: 10, borderLeft: `2px solid ${sideColor[s.side]}` }}>
            <div style={{ fontSize: 12, color: ink }}>{b.bone}</div>
            {shown.map((c) => (
              <button key={c.id} type="button" data-testid="fish-cand" data-id={c.id} data-support={c.support.length} data-oppose={c.oppose.length} onClick={() => onPick(c)}
                style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', fontSize: 11, padding: '2px 0', background: 'none', border: 'none', color: ink, cursor: 'pointer', textAlign: 'left',
                  outline: picked === c.id ? `2px solid ${accent}` : undefined }} title={Lko(`hyp_${c.id}`)}>
                <span style={{ width: 34, flex: 'none', fontWeight: 700 }}>{c.id}</span>
                <span style={{ flex: 'none', width: Math.max(4, Math.round(c.p * 120)), height: 6, background: sideColor[s.side], opacity: 0.8, borderRadius: 2 }} />
                <span style={{ flex: 'none', color: soft }}>{c.pct}</span>
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{Lko(`hyp_${c.id}`)}</span>
                <span style={{ flex: 'none', color: soft }}>✔{c.support.length} ✘{c.oppose.length}</span>
              </button>))}
            {b.cands.length > 3 && <button type="button" className="core-link small" data-testid="fish-more" onClick={() => setOpen((o) => ({ ...o, [key]: !all }))} style={{ fontSize: 11 }}>{all ? '접기' : `외 ${b.cands.length - 3}`}</button>}
          </div>); })}
      </div>);
  };
  return (
    <div data-testid="fish" data-unsure={unsure ? 1 : 0} style={{ fontSize: 11 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{block(sides[0])}{block(sides[1])}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '6px 0' }} data-testid="fish-spine">
        <span style={{ flex: 1, height: 4, background: ink, opacity: 0.6, borderRadius: 2 }} />
        <span data-testid="fish-head" style={{ flex: 'none', padding: '4px 10px', border: `2px solid ${ink}`, borderRadius: '4px 18px 18px 4px', fontWeight: 700, fontSize: 13 }}>{f.title} — {f.verdict}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>{block(sides[2])}{block(sides[3])}</div>
      {f.undecided && <div data-testid="fish-tail" style={{ marginTop: 6, color: soft }}>꼬리 — 아직 가르지 못한 몫 {f.undecided}</div>}
      <div style={{ marginTop: 4, color: soft }}>큰 뼈의 굵기 = 그 쪽의 몫{unsure ? '(빗금 = 판정이 가르지 못함 — 범위는 마우스)' : ''} · 잔뼈의 길이 = 추정 확률 · 추정 확률 = 근거를 센 점수의 가능성 — 확정된 원인의 비율이 아님 · 누르면 근거 풀이</div>
    </div>
  );
}
