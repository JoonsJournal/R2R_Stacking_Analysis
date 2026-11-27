// RC8 F · U-9 (REVIEW_NOTE_1120_1810): the roll trend diagnosis as a document — [Markdown 받기] on the panel. The order of a
// report: 결론 → 근거 → 확인할 것 → 한계 (U-9 4.3). Words only from the diagnosis itself (no measured value is added).
import type { Diagnosis } from '../api';

const SIDE_KO: Record<string, string> = { equip: '설비', roll: '롤', camera: '카메라' };

/** hyp: a hypothesis id → its name (the screens' Lko). */
export function diagMarkdown(d: Diagnosis, hyp: (id: string) => string, now = new Date()): string {
  const one = d.level <= 1;
  const L: string[] = [];
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  L.push(`# 롤 경향 진단 — ${d.equip_id} · ${d.product}`, '', `- 롤 ${d.rolls.length}개: ${d.rolls.join(', ')}`, `- 근거 수준 ${d.level} / 5 · 만든 때 ${stamp}`, '');
  L.push('## 1. 결론', '', `- **bar 안**: ${d.head.inside}${d.head.rho ? ` (${d.head.rho})` : ''}`);
  if (d.margin_line) L.push(`- ${d.margin_line}`);
  L.push(`- **롤 방향**: ${d.head.along}`, `- **판정**: ${d.verdict}`);
  for (const [s, v] of Object.entries(d.sides)) L.push(`- ${SIDE_KO[s] ?? s} 쪽: ${one ? (d.trust.rolls < 1 ? '견줄 롤이 모자람 · ' : `가를 수 없음 (롤 ${d.trust.rolls}개) · `) : `${v.pct} `}(${v.range[0]} ~ ${v.range[1]})`);
  if (d.other != null) L.push(`- 그 밖의 원인 ${d.other}${d.undecided ? ` · 아직 가르지 못한 몫 ${d.undecided}` : ''}`);
  L.push(`- 영향: ${d.impact}`, '', '> 추정 확률 = 근거를 센 점수로 계산한 가능성(1점 = 두 배), 과거 빈도가 아님. 한 쪽의 % = 그 쪽 후보들의 % 의 합.', '');
  L.push('## 2. 근거', '');
  for (const e of d.evidence) L.push(`- ${e.kind === 'support' ? '✔' : e.kind === 'oppose' ? '✘' : e.kind === 'unknown' ? '?' : '·'} ${e.id} ${e.text}`);
  const cands = d.candidates.filter((c) => c.strength === '강함' || c.strength === '보통');
  if (cands.length) {
    L.push('', '### 후보', '', '| 후보 | 쪽 | 추정 | 강도 | 지지 | 반대 |', '|---|---|---|---|---|---|');
    for (const c of cands) L.push(`| ${c.id} ${hyp(c.id)} | ${SIDE_KO[c.side] ?? c.side} | ${c.pct} (${c.range[0]} ~ ${c.range[1]}) | ${c.strength} | ${c.support.map((x) => x.text).join(' · ') || '—'} | ${c.oppose.map((x) => x.text).join(' · ') || '—'} |`);
  }
  L.push('', '## 3. 확인할 것', '');
  for (const c of cands) L.push(`- ${c.id} ${hyp(c.id)}: ${c.check}`);
  const open = d.requests.filter((r) => !r.received);
  if (open.length) { L.push('', '### 더 필요한 자료', ''); open.forEach((r, i) => L.push(`${i + 1}. ${r.what} — ${r.why}${r.ready ? ` (넣는 곳: ${r.where})` : ''}`)); }
  if (!cands.length && !open.length) L.push('- 없음');
  L.push('', '## 4. 한계', '', `- 롤 ${d.trust.rolls}개 · bar ${d.trust.used} / ${d.trust.bars}개 사용`, ...d.trust.limits.map((t) => `- ${t}`), '');
  return L.join('\n');
}

/** This computer's date (yyyy-mm-dd) — a file name in the person's day, not UTC's. */
export function localDay(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Hand the document to the browser as a file (the download folder). */
export function saveMarkdown(text: string, name: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
