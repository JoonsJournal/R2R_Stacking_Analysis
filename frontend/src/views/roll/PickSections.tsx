// ③ for rolls picked in ② on several equipments · models: one folding section each (header = equipment ·
// model · rolls · mean of the index); only open sections draw their matrix.
import { useEffect, useMemo, useState } from 'react';
import { api, type ColMode, type RollMatrix } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { limitsFor, scaleFor } from '../../lib/matrixColor';
import type { PickGroup } from '../../lib/pick';
import MatrixPanel from './MatrixPanel';
import { FLAG } from './matrixUtil';

const keyOf = (g: PickGroup) => `${g.equip}~${g.product}`;

/** onOpen: the keys of the open sections (in group order) — ③'s lower panels follow the first open one. */
export function PickSections({ groups, metric, col, onBar, onOne, onOpen }: {
  groups: PickGroup[]; metric: string; col: ColMode; onBar: (uid: string) => void; onOne: (g: PickGroup) => void;
  onOpen?: (keys: string[]) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set(groups.length ? [keyOf(groups[0])] : []));
  useEffect(() => { onOpen?.(groups.map(keyOf).filter((k) => open.has(k))); }, [open, groups, onOpen]);
  const all = groups.every((g) => open.has(keyOf(g)));
  const n = groups.reduce((k, g) => k + g.rolls.length, 0);
  return (
    <section className="panel" aria-label="고른 롤 (설비별)" data-testid="pick-sections">
      <div className="row">
        <span className="panel-title">② 에서 고른 롤 {n}개 — 설비·제품 모델 {groups.length}개</span>
        <span className="small muted">구간 머리글 = 설비 · 제품 모델 · 롤 수 · 평균 · 펼친 구간만 그립니다 · 셀 클릭 → ④</span>
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }}
          onClick={() => setOpen(all ? new Set() : new Set(groups.map(keyOf)))}>{all ? '모두 접기' : '모두 펼치기'}</button>
      </div>
      {groups.map((g) => (
        <PickSection key={keyOf(g)} g={g} metric={metric} col={col} open={open.has(keyOf(g))} onBar={onBar} onOne={onOne}
          onToggle={() => setOpen((s) => { const x = new Set(s); if (x.has(keyOf(g))) x.delete(keyOf(g)); else x.add(keyOf(g)); return x; })} />
      ))}
    </section>
  );
}

function PickSection({ g, metric, col, open, onToggle, onBar, onOne }: {
  g: PickGroup; metric: string; col: ColMode; open: boolean; onToggle: () => void; onBar: (uid: string) => void; onOne: (g: PickGroup) => void;
}) {
  const only = g.rolls.join(',');
  // PLAN P3 · P6: a folded section asks for nothing until it is opened (then it keeps its matrix)
  const [seen, setSeen] = useState(open);
  useEffect(() => { if (open) setSeen(true); }, [open]);
  const [m, err, , retry] = useAsync<RollMatrix>(() => (seen
    ? api.matrix(g.equip, { product: g.product, metric, col_mode: col, from: null, to: null, only }) : new Promise<never>(() => {})),
  [g.equip, g.product, metric, col, only, seen]);
  const scale = useMemo(() => (m ? scaleFor(m, 'auto') : null), [m]);
  const order = useMemo(() => (m ? m.rows.map((_, i) => i) : []), [m]);
  const means = (m?.rows ?? []).map((r) => r.mean).filter((v): v is number => v != null);
  const mean = m && m.kind !== 'categorical' && means.length ? means.reduce((a, b) => a + b, 0) / means.length : null;
  return (
    <div className="pick-sec" data-testid="pick-section" data-equip={g.equip}>
      <div className="row pick-head">
        <button type="button" className="btn sm" aria-expanded={open} onClick={onToggle} data-testid="pick-toggle">
          {open ? '▾' : '▸'} <b>{g.equip}</b> · {g.product}
        </button>
        <span className="small">롤 {g.rolls.length}{m ? ` · 평균 ${m.label} ${mean == null ? '–' : `${fmt(mean, 2)} ${m.unit}`}` : ''}</span>
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} onClick={() => onOne(g)}>이 설비만 자세히 →</button>
      </div>
      {open && (!m ? <LoadState err={err} onRetry={retry} compact />
        : (
          <MatrixPanel m={m} scale={scale} dim lim={limitsFor(m.metric)} order={order} selectedRolls={[]} editMode={false}
            onRowHeader={() => {}} onSelect={() => {}}
            onCell={(i) => { if (!(m.cells.flags[i] & FLAG.UNUSABLE)) onBar(m.cells.uid[i]); }} />
        ))}
    </div>
  );
}
