// rc10 #37 (U-187 · 원인 분석 사행 · 시각 · 다시 시작 · 롤 위치 탭): the tabs' words as small pictures — a test's answer as a
// circle (the body's Mark: filled = found · empty = looked, not found · '—' = cannot judge) · the rolls as dots on their dates with
// the equipment records as ticks. The answers' own values (tests · rolls[].t0 · records[].at) — no new reckoning.
import { PLATE_OR } from '../../lib/cardPlate';

export type MarkState = 'yes' | 'none' | 'cannot';
/** The value of each test that means "found" (the others: looked, not found). */
const FOUND: Record<string, string[]> = { T4: ['again'], T14: ['grows'], T17: ['radius'] };

export function markState(key: string, v: unknown): MarkState {
  if (v == null) return 'cannot';
  return (FOUND[key] ?? []).includes(String(v)) ? 'yes' : 'none';
}

export function TestMark({ k, v, label }: { k: string; v: unknown; label: string }) {
  const st = markState(k, v), r = 6;
  return (
    <span data-testid="cause-test-mark" data-key={k} data-v={v == null ? '' : String(v)} data-state={st} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
      {st === 'cannot' ? <span className="muted">—</span>
        : <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true"><circle cx={7} cy={7} r={r} fill={st === 'yes' ? PLATE_OR : 'none'} stroke={st === 'yes' ? PLATE_OR : 'currentColor'} strokeOpacity={st === 'yes' ? 1 : 0.6} strokeWidth={1.4} /></svg>}
      {label}</span>);
}

/** x of a time on [x0, x0 + w] between the first and the last of the given times (one time: the middle). */
export function timeX(t: number, lo: number, hi: number, x0: number, w: number): number {
  return hi > lo ? x0 + ((t - lo) / (hi - lo)) * w : x0 + w / 2;
}

/** The span of the rolls' starts and the records' times (ms) — nulls and bad dates left out; null when nothing. */
export function timeSpan(ts: (string | null | undefined)[]): [number, number] | null {
  let lo = Infinity, hi = -Infinity;
  for (const s of ts) { const v = s ? Date.parse(s) : NaN; if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }
  return Number.isFinite(lo) ? [lo, hi] : null;
}

const W = 560, X0 = 20, XW = W - 40;
export function RollDates({ rolls, records, kinds }: { rolls: { roll: string; t0?: string | null }[]; records: { id: string; at: string; kind: string; memo: string }[]; kinds: Record<string, string> }) {
  const sp = timeSpan([...rolls.map((r) => r.t0), ...records.map((r) => r.at)]);
  if (!sp) return null;
  const X = (s: string) => timeX(Date.parse(s), sp[0], sp[1], X0, XW), day = (ms: number) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const rs = rolls.filter((r) => r.t0 && Number.isFinite(Date.parse(r.t0)));
  return (
    <svg width={W} height={58} data-testid="cause-timeline-dates" data-rolls={rs.length} data-records={records.length} style={{ display: 'block', margin: '4px 0' }} role="img" aria-label="롤의 시작 날짜(점) · 설비 기록(눈금)">
      <line x1={X0} x2={X0 + XW} y1={24} y2={24} stroke="currentColor" strokeOpacity={0.3} />
      {records.map((r) => <g key={r.id} data-testid="cause-timeline-tick" data-at={r.at}><line x1={X(r.at)} x2={X(r.at)} y1={8} y2={30} stroke={PLATE_OR} strokeWidth={2} /><title>{`${r.at.replace('T', ' ')} · ${kinds[r.kind] ?? r.kind}${r.memo ? ` — ${r.memo}` : ''}`}</title></g>)}
      {rs.map((r, i) => <g key={r.roll} data-testid="cause-timeline-dot" data-roll={r.roll} data-t={r.t0}><circle cx={X(r.t0!)} cy={24} r={4} fill="currentColor" /><title>{`${r.roll} · ${r.t0!.replace('T', ' ').slice(0, 16)}`}</title>
        <text x={X(r.t0!)} y={i % 2 ? 50 : 40} fontSize={10} textAnchor="middle" fill="currentColor" fillOpacity={0.75}>{r.roll.split('@')[0].slice(-4)}</text></g>)}
      <text x={X0} y={12} fontSize={10} fill="currentColor" fillOpacity={0.6}>{day(sp[0])}</text>
      <text x={X0 + XW} y={12} fontSize={10} textAnchor="end" fill="currentColor" fillOpacity={0.6}>{day(sp[1])}</text>
    </svg>);
}
