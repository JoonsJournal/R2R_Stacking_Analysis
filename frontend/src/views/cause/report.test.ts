import { describe, expect, it } from 'vitest';
import type { Cause, CauseFamily } from '../../api';
import { copyText, fishLine, reportMarkdown, reportText, sankeyLine } from './report';

const name = (k: string) => `이름(${k})`;
const cand = (id: string, side: 'roll' | 'equip' | 'camera', p: number) => ({ id, side, p, pct: `${Math.round(p * 100)} %`, range: [`${Math.round(p * 80)} %`, `${Math.round(p * 120)} %`] });
const fam = (over: Partial<CauseFamily> = {}) => ({ key: 'k', title: '자리 잡기', verdict: '설비 쪽', candidates: [cand('E5', 'equip', 0.3), cand('R2', 'roll', 0.2), cand('E1', 'equip', 0.15), cand('M4', 'camera', 0.05)],
  sides: { equip: { p: 0.45, pct: '45 %', range: ['30 %', '60 %'] }, roll: { p: 0.35, pct: '35 %', range: ['20 %', '50 %'] } }, other: '15 %', undecided: '5 %', ...over }) as unknown as CauseFamily;
const cause = (families: CauseFamily[]) => ({ equip_id: 'EQ01', level: 2, rolls: [{}, {}, {}], families }) as unknown as Cause;
// (rc8's expression as it was in views/CauseView.tsx before 차례 8 — the old frame's bytes)
const rc8 = (d: Cause) => [`[원인 분석] ${d.equip_id} · 롤 ${d.rolls.length}개 · 근거 수준 ${d.level}`, ...d.families.map((f) =>
  `- ${f.title}: ${f.verdict} — ${f.candidates.slice(0, 3).map((c) => `${name(`hyp_${c.id}`)} ${c.pct} (${c.range[0]} ~ ${c.range[1]})`).join(' · ')}`)].join('\n');

describe('the cause report (차례 8 걸음 1)', () => {
  it("rc8's copy is unchanged, and the window's report starts with it byte for byte", () => {
    const d = cause([fam(), fam({ title: '배율' })]);
    expect(copyText(d, name)).toBe(rc8(d));
    expect(reportText(d, name).startsWith(`${rc8(d)}\n`)).toBe(true);
    expect(reportText(cause([]), name)).toBe(`${rc8(cause([]))}\n- 판정: —`); // (12/2: no family — the verdict's line after rc8's head)
  });
  it("the fishbone line: every side ('–' when none) · 그 밖 · the share not yet split", () => {
    expect(fishLine(fam())).toBe('  어골도 큰 뼈: 롤 쪽 35 % · 설비 쪽 45 % · 측정(카메라) – · 그 밖 15 % · 아직 가르지 못한 몫 5 %');
    expect(fishLine(fam({ undecided: null }))).not.toContain('가르지 못한');
  });
  it('the Sankey line: the likeliest side › its likeliest candidate', () => {
    expect(sankeyLine(fam(), name)).toBe('  Sankey(추정): 설비 쪽 45 % › E5 이름(hyp_E5) 30 %');
    expect(sankeyLine(fam({ sides: {} as CauseFamily['sides'] }), name)).toContain('쪽의 몫이 없음');
  });
  it('no family (no candidate fits the prior): the report says the verdict and what was found — not the head alone', () => {
    const d = { ...cause([]), verdict: '사전에 맞는 후보가 없음', found: ['settle', 'radius'] } as unknown as Cause;
    expect(reportText(d, name)).toBe('[원인 분석] EQ01 · 롤 3개 · 근거 수준 2\n- 판정: 사전에 맞는 후보가 없음 · 찾은 모양 2가지');
    expect(copyText(d, name)).toBe(rc8(d)); // (rc8's own bytes unchanged)
  });
  it('the Markdown is the same text', () => {
    const d = cause([fam()]);
    expect(reportMarkdown(d, name)).toContain(reportText(d, name));
  });
});
