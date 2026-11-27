// Dev-only synthetic matrix (?demo=200x50) for rendering-performance checks of the canvas.
import type { RollMatrix } from '../../api';
import { formatLocal } from '../../lib/brush';

export function demoMatrix(spec: string, mode: 'bar' | 'norm' | 'cum' | 'time'): RollMatrix {
  const colMode = mode === 'time' ? 'bar' : mode; // (the demo bars have no times — 경과 시간 draws as bar 순번)
  const [nr, nc] = spec.split('x').map((v) => Math.max(1, Number(v) || 0));
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const cells: RollMatrix['cells'] = { row: [], x0: [], x1: [], uid: [], label: [], time: [], value: [], lo: [], hi: [], sig: [], shape: [], flags: [], n_layers: [], ref_layers: [], aborted: [], use: [], epoch_id: [] };
  const rows: RollMatrix['rows'] = [];
  const t0 = new Date(2026, 9, 23, 6).getTime();
  let xMax = 0;
  for (let r = 0; r < nr; r++) {
    const n = nc - Math.floor(rnd() * 6);
    let cum = 0;
    const vals: number[] = [];
    for (let p = 0; p < n; p++) {
      const lay = 600 - (rnd() < 0.03 ? 2 : 0);
      const v = 2 + (p / n) * 6 + (rnd() - 0.5) * 3 + (r % 7 === 3 ? 3 : 0);
      vals.push(v);
      cells.row.push(r);
      const [a, b] = colMode === 'bar' ? [p, p + 1] : colMode === 'norm' ? [p / n, (p + 1) / n] : [cum, cum + lay];
      cells.x0.push(a); cells.x1.push(b);
      cum += lay;
      cells.uid.push(`D|${r}|${p}`); cells.label.push(`Bar${p + 1}`);
      cells.time.push(formatLocal(t0 + (r * 100 + p * 2) * 60000));
      cells.value.push(v); cells.lo.push(v - 0.6); cells.hi.push(v + 0.6);
      cells.sig.push(v > 3 ? 2 : v > 2 ? 1 : 0); cells.shape.push(v > 5 ? 'tilt' : 'normal');
      cells.flags.push((lay !== 600 ? 2 : 0) | (rnd() < 0.02 ? 8 : 0) | (rnd() < 0.01 ? 4 : 0));
      cells.n_layers.push(lay); cells.ref_layers.push(600); cells.aborted.push(-1); cells.use.push(true); cells.epoch_id.push('D-E0');
    }
    xMax = Math.max(xMax, colMode === 'bar' ? n : colMode === 'norm' ? 1 : cum);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    rows.push({ roll_id: `R${r + 1}`, start: formatLocal(t0 + r * 100 * 60000), end: null, epoch_id: 'D-E0', epoch_ids: ['D-E0'],
      n_valid: n, n_ng: 0, x_max: colMode === 'bar' ? n : colMode === 'norm' ? 1 : cum, manual: [], n_cells: n, n,
      mean, ci_lo: mean - 0.5, ci_hi: mean + 0.5, label_counts: {} });
  }
  return {
    equip_id: 'DEMO', product: 'DEMO', metric: 'Tilt', label: 'Tilt 크기 |g|', unit: 'µm/100층', kind: 'sequential', lower_is_worse: false,
    col_mode: colMode, axis: { unit: colMode === 'bar' ? 'bar' : colMode === 'norm' ? 'frac' : 'layers', max: xMax, pitch_mm: null, bin: 2000, ng_consumed: true },
    roll_source: 'estimated', roll_rule: 'bar1', gap_enabled: false, gap_minutes: 60, gap_default: 60, gap_overridden: false, overrides: [], n_overrides: 0, rolls_version: null, rolls_by: null,
    rows, cells, aborted: [], profile: [], ranges: { auto: [1, 11], all: [1, 11] }, floor: 2.5, epochs: [],
    hist: { start: null, bin_minutes: 60, counts: [] }, period: null, n_rolls: nr, n_bars: cells.uid.length, n_rolls_total: nr,
  };
}
