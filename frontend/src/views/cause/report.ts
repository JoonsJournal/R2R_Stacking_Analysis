// 7단계 차례 8 걸음 1 (S7_차례8_걸음0_보고서_옵션 §1-2 · 검토 S7-55 §2): the cause report as text — rc8's copy (`copyText`,
// moved here unchanged: its bytes are the old frame's) and, for the window's [보고서 복사] · [Markdown 으로], two lines more
// per family: the fishbone's big bones (the sides' shares, 그 밖, the share not yet split) and the Sankey's likeliest way
// (side › its first candidate). Probabilities are written — this is the 원인 분석 report itself (rule 144: inside it).
import type { Cause, CauseFamily } from '../../api';

const SIDE_WORD: Record<string, string> = { roll: '롤 쪽', equip: '설비 쪽', camera: '측정(카메라)' };
const SIDES = ['roll', 'equip', 'camera'];

/** rc8's report (the old frame's [보고서 복사] — unchanged). */
export const copyText = (d: Cause, name: (id: string) => string) => [`[원인 분석] ${d.equip_id} · 롤 ${d.rolls.length}개 · 근거 수준 ${d.level}`, ...d.families.map((f) =>
  `- ${f.title}: ${f.verdict} — ${f.candidates.slice(0, 3).map((c) => `${name(`hyp_${c.id}`)} ${c.pct} (${c.range[0]} ~ ${c.range[1]})`).join(' · ')}`)].join('\n');

/** A family's fishbone line: every side's share ('–' when none), 그 밖, the share not yet split (when any). */
export function fishLine(f: CauseFamily): string {
  const sides = SIDES.map((s) => `${SIDE_WORD[s]} ${f.sides[s]?.pct ?? '–'}`);
  return `  어골도 큰 뼈: ${[...sides, `그 밖 ${f.other || '–'}`, ...(f.undecided ? [`아직 가르지 못한 몫 ${f.undecided}`] : [])].join(' · ')}`;
}

/** A family's Sankey line: the likeliest side › its likeliest candidate (none: no side has a share). */
export function sankeyLine(f: CauseFamily, name: (id: string) => string): string {
  const side = SIDES.filter((s) => (f.sides[s]?.p ?? 0) > 0).sort((a, b) => f.sides[b].p - f.sides[a].p)[0];
  const c = side ? [...f.candidates].filter((x) => x.side === side).sort((a, b) => b.p - a.p)[0] : undefined;
  if (!side) return '  Sankey(추정): 쪽의 몫이 없음';
  return `  Sankey(추정): ${SIDE_WORD[side]} ${f.sides[side].pct}${c ? ` › ${c.id} ${name(`hyp_${c.id}`)} ${c.pct}` : ''}`;
}

/** The window's report: rc8's text first (byte for byte), then each family's two lines. */
export function reportText(d: Cause, name: (id: string) => string): string {
  const more = d.families.map((f) => [`- ${f.title}`, fishLine(f), sankeyLine(f, name)].join('\n'));
  // (12/2 · night check: no family (e.g. '사전에 맞는 후보가 없음') — the report was its head alone; it says the verdict and what
  //  was found, as the window does)
  const none = d.families.length ? [] : [`- 판정: ${d.verdict || '—'}${d.found?.length ? ` · 찾은 모양 ${d.found.length}가지` : ''}`];
  return [copyText(d, name), ...none, ...(more.length ? ['', '[어골도 · Sankey]', ...more] : [])].join('\n');
}

/** The Markdown file: the same text under a heading (the lines kept as they are). */
export function reportMarkdown(d: Cause, name: (id: string) => string): string {
  return `# 원인 분석 — ${d.equip_id}\n\n\`\`\`\n${reportText(d, name)}\n\`\`\`\n`;
}
