// 7단계 차례 4 걸음 2 (S7_차례4_걸음0_원인분석 · 검토 S7-45 §2-4): 증거의 표 — the chosen family's candidates against the evidence
// they were weighed on, in one table: rows = the evidence named in the candidates' support · oppose · unknown (rows with a
// support or an oppose first), columns = the candidates by their estimated probability, a cell = ✔ supports · ✘ opposes ·
// ? not known · — not weighed. A row whose evidence has its own tab opens it. The same answer as the view (no new numbers);
// rc8's answer holds no roll count per evidence — the head says the rolls the analysis read (n_ok) and the evidence level.
import type { Cause, CauseFamily } from '../../api';
import { Lko } from '../../lib/labels';
import { usePaint } from '../../lib/chartPaint';
import { useWinHost } from '../../lib/winStore';
import { placeOf } from './place';

/** The evidence words of rc8's candidates → the view's tab that shows that evidence (none: no link). */
export const EVIDENCE_TAB: Record<string, string> = { '다시 시작': 'restart', '롤 경계': 'position', '롤 위치': 'position', '여러 롤': 'eq_roll', '사행': 'sway', '카메라': 'camera', '받침': 'jig', '설비 시간표': 'timeline', '비슷한 사례': 'similar' };

export type EvRow = { name: string; cells: Record<string, 'support' | 'oppose' | 'unknown' | null>; weighed: boolean };
/** The table's rows (pure): every evidence named, rows weighed (a support or an oppose somewhere) first, then by name. */
export function evidenceRows(f: CauseFamily): { cands: CauseFamily['candidates']; rows: EvRow[] } {
  const cands = [...f.candidates].sort((a, b) => b.p - a.p);
  const names = new Set<string>();
  for (const c of cands) for (const x of [...c.support, ...c.oppose, ...c.unknown]) names.add(x);
  const rows: EvRow[] = [...names].map((name) => {
    const cells: EvRow['cells'] = {};
    for (const c of cands) cells[c.id] = c.support.includes(name) ? 'support' : c.oppose.includes(name) ? 'oppose' : c.unknown.includes(name) ? 'unknown' : null;
    return { name, cells, weighed: Object.values(cells).some((v) => v === 'support' || v === 'oppose') };
  });
  rows.sort((a, b) => Number(b.weighed) - Number(a.weighed) || a.name.localeCompare(b.name));
  return { cands, rows };
}

const MARK = { support: '✔', oppose: '✘', unknown: '?' } as const;

export function EvidenceTable({ d, f, onTab, picked = null }: { d: Cause; f: CauseFamily | null; onTab: (tab: string) => void; picked?: string | null }) {
  const { pc } = usePaint(); // (S7-46 §2: ✔ · ✘ in the good / bad colours — they read alike in white on dark)
  const tone = { support: pc('rank-1', '#2E7D32'), oppose: pc('rank-5', '#C2410C') } as const;
  const host = useWinHost();
  const place = f ? placeOf(f, d) : null; // (차례 7 걸음 3: the family's evidence rolls · camera — the answer's, as it is)
  if (!f) return <div className="small muted" data-testid="evidence-none">찾은 것이 없어 증거의 표가 없음</div>;
  const { cands, rows } = evidenceRows(f);
  return (
    <div data-testid="evidence-table" data-rows={rows.length}>
      <div className="small muted" style={{ marginBottom: 4 }}>
        {f.title} — 롤 {d.n_ok ?? d.rolls.length}개(판정할 만큼 bar 가 있는 롤) · 근거 수준 {d.level} · <span style={{ color: tone.support, fontWeight: 700 }}>✔ 받침</span> · <span style={{ color: tone.oppose, fontWeight: 700 }}>✘ 거스름</span> · ? 모름 · — 따지지 않음 · 줄을 누르면 그 증거의 탭
      </div>
      {host?.toRolls && place && place.rolls.length > 0 && (
        <div className="row small" style={{ gap: 8, alignItems: 'center', margin: '2px 0 6px' }} data-testid="evidence-place">
          <button type="button" className="btn sm" data-testid="evidence-go" data-rolls={place.rolls.join(',')} data-camera={place.camera ?? ''}
            onClick={() => host.toRolls!(place.rolls, `근거 롤 ${place.rolls.length}개를 고르고 FP 연속 차트를 엶${place.camera ? ` · 카메라 ${place.camera} 를 보세요` : ''} · 층 범위는 답에 없음`)}>
            근거 롤 {place.rolls.length}개로 ▸ FP 연속 차트</button>
          <span className="muted">{place.camera ? `카메라 ${place.camera} · ` : ''}층 범위는 답에 없음(롤{place.camera ? ' · 카메라' : ''}까지)</span>
        </div>)}
      <table className="tbl small">
        <thead><tr><th>증거</th>{cands.map((c) => <th key={c.id} title={Lko(`hyp_${c.id}`)} data-picked={picked === c.id ? 1 : 0} style={{ textAlign: 'center', ...(picked === c.id ? { outline: '2px solid var(--accent, #1F5FBF)' } : {}) }}>{c.id}<br /><span className="muted">{c.pct}</span></th>)}</tr></thead>
        <tbody>{rows.map((r) => { const tab = EVIDENCE_TAB[r.name]; return (
          <tr key={r.name} data-testid="evidence-row" data-name={r.name} data-weighed={r.weighed ? 1 : 0} style={{ cursor: tab ? 'pointer' : undefined }} onClick={() => tab && onTab(tab)} title={tab ? '그 증거의 탭으로' : undefined}>
            <td>{r.name}{tab ? ' ▸' : ''}</td>
            {cands.map((c) => { const v = r.cells[c.id]; return <td key={c.id} data-cell={v ?? ''} style={{ textAlign: 'center', ...(v === 'support' || v === 'oppose' ? { color: tone[v], fontWeight: 700 } : {}) }} className={v === 'support' ? 'ok' : v === 'oppose' ? 'bad' : 'muted'}>{v ? MARK[v] : '—'}</td>; })}
          </tr>); })}</tbody>
      </table>
    </div>
  );
}
