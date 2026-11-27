// Shared helpers of the ③ roll matrix view (flags, statistics, axis labels, tooltips, time strings).
import type { EpochInfo, RollMatrix } from '../../api';
import { fmt, SHAPE_KO } from '../../lib/format';
import { L } from '../../lib/labels';

export const FLAG = { NG: 1, MISMATCH: 2, UNCERTAIN: 4, RESTARTS: 8, SUSPECT: 16, UNUSABLE: 32, CAM_OFF: 64 };

/** t quantile 0.975 (Cornish–Fisher, good to ~1e-3 for df ≥ 2). */
export function t975(df: number): number {
  const z = 1.959964;
  if (df < 1) return NaN;
  if (df === 1) return 12.706;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df);
}

export function meanCi(v: number[]): { mean: number | null; lo: number | null; hi: number | null } {
  if (!v.length) return { mean: null, lo: null, hi: null };
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  if (v.length < 2) return { mean: m, lo: null, hi: null };
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
  const h = t975(v.length - 1) * sd / Math.sqrt(v.length);
  return { mean: m, lo: m - h, hi: m + h };
}

export function axisLabel(m: RollMatrix, x: number): string {
  if (m.col_mode === 'bar') return String(Math.round(x) + 1);
  if (m.col_mode === 'norm') return `${Math.round(x * 100)}%`;
  if (m.col_mode === 'time') return minutes(x);
  if (m.axis.pitch_mm) return `${fmt((x * m.axis.pitch_mm) / 1000, x * m.axis.pitch_mm >= 10000 ? 0 : 1)} m`;
  return `${Math.round(x).toLocaleString()}층`;
}

const SIG_KO = ['유의하지 않음', '약한 신호 (2 < t 값 ≤ 3)', '확정 (t 값 > 3)']; // t 값 3 / 2: GET /settings t_min / t_weak

/** 경과 시간's label: 0분 · 45분 · 2시간 · 2시간 30분 (S5-21b). */
export function minutes(x: number): string {
  const n = Math.round(x);
  if (n < 60) return `${n}분`;
  const h = Math.floor(n / 60), r = n % 60;
  return r ? `${h}시간 ${r}분` : `${h}시간`;
}

/** 경과 시간's tick step (minutes): 5 · 10 · 15 · 30 · 60 · 120 … — the first not under the room's step. */
export function timeStep(span: number, room: number): number {
  const want = span / Math.max(1, room);
  return [5, 10, 15, 30, 60, 120, 240, 480, 960].find((s) => s >= want) ?? 1440;
}

/** 경과 시간: "시작 hh:mm · 걸린 n분 · 앞 bar 와의 쉼 m분" (the bar before in the same roll). */
function timeLine(m: RollMatrix, i: number): string {
  const c = m.cells;
  const t = c.time[i] ? new Date(c.time[i]) : null;
  const hm = t && Number.isFinite(t.getTime()) ? `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}` : '?';
  let prev: number | null = null;
  for (let j = 0; j < c.row.length; j++) if (c.row[j] === c.row[i] && c.x1[j] <= c.x0[i] + 1e-9 && j !== i && (prev == null || c.x1[j] > c.x1[prev])) prev = j;
  const gap = prev != null ? Math.max(0, c.x0[i] - c.x1[prev]) : null;
  return `· 시작 ${hm} · 걸린 ${minutes(c.x1[i] - c.x0[i])}${gap != null ? ` · 앞 bar 와의 쉼 ${minutes(gap)}` : ''}`;
}

export function cellTip(m: RollMatrix, i: number): string[] {
  const c = m.cells;
  const f = c.flags[i];
  const row = m.rows[c.row[i]];
  const ng = (f & FLAG.NG) !== 0;
  const out = [`${c.label[i]} · ${row.roll_id} · ${c.time[i] ? c.time[i]!.replace('T', ' ').slice(0, 19) : '시각 없음'}`];
  if (ng) out.push(`NG 세그먼트 (재시작으로 버려진 앞부분) — ${c.n_layers[i]}층 · 집계 제외`);
  else if (m.kind === 'categorical') out.push(m.metric === 'main_factor' ? `주 요인 (Main factor): ${c.shape[i] === 'none' ? '분해 없음' : L(c.shape[i])}${c.main_factor?.[i] ? ` — ${L(c.main_factor[i]!)}` : ''}` : `형상 유형: ${SHAPE_KO[c.shape[i]] ?? c.shape[i]}`);
  else if (m.kind === 'grade') {
    const r = c.grade_ratio?.[i];
    out.push(`최종 등급 ${c.final_grade?.[i] ?? '없음'}`);
    if (r) out.push(`· 층 등급 비율 ${['A', 'B', 'C', 'D', 'E'].map((g, j) => `${g} ${fmt(100 * r[j], 0)}%`).join(' · ')}`);
    out.push(`· 형상 유형 ${SHAPE_KO[c.shape[i]] ?? c.shape[i]} · 위치 ${axisLabel(m, c.x0[i])}`);
  } else {
    const ci = c.lo[i] != null && c.hi[i] != null ? ` (95% CI ${fmt(c.lo[i], 2)} … ${fmt(c.hi[i], 2)})` : '';
    const v = c.value[i];
    const dir = /_(MD|CD)$/.test(m.metric) && v != null && v !== 0 ? ` (${v > 0 ? '+' : '−'}${m.metric.endsWith('MD') ? 'MD' : 'CD'} 방향)` : ''; // H15
    out.push(`${m.label} = ${fmt(v, 2)} ${m.unit}${dir}${ci}`);
    if (c.sig[i] >= 0) out.push(`· ${SIG_KO[c.sig[i]]}`);
    out.push(`· 형상 유형 ${SHAPE_KO[c.shape[i]] ?? c.shape[i]} · 위치 ${axisLabel(m, c.x0[i])}${m.col_mode === 'cum' ? ` ~ ${axisLabel(m, c.x1[i])}` : ''}`);
  }
  if (m.col_mode === 'time') out.push(timeLine(m, i));
  const nd = c.dummy?.[i] ?? 0;
  if (nd > 0) out.push(`더미 ${nd}층 — 먼저 쌓음${m.col_mode === 'cum' ? ' (칸 앞의 빗금 띠)' : m.col_mode === 'time' ? (c.d0?.[i] != null ? ` (칸 앞의 빗금 띠 — ${minutes(c.x0[i] - c.d0[i]!)})` : ' (쌓은 시각이 없는 옛 데이터셋 — 띠 없음)') : ' (왼쪽 아래 □)'} · 누적 층수에만 넣음 · 등급 · 집계에는 넣지 않음`);
  if (f & FLAG.MISMATCH) out.push(`층수 불일치 ${c.n_layers[i]}/${c.ref_layers[i] ?? '?'}층 — 풀링 제외 (매트릭스 집계에는 포함)`);
  if (f & FLAG.UNCERTAIN) out.push(m.metric === 'Placement' ? 'epoch 불확실 — 배치 B 집계(열·롤 평균, 색 범위)에서 제외' : 'epoch 불확실 — 경계 구간 안에 적층 (형상 지수 집계에는 포함)');
  if (f & FLAG.SUSPECT) out.push('측정의심 (결측·이상치 층 있음)');
  if (f & FLAG.UNUSABLE) out.push('지수 계산 불가 — 집계 제외');
  if (f & FLAG.RESTARTS) out.push('● 재시작이 있었던 bar (보라 점)');  // C2
  if (f & FLAG.CAM_OFF) out.push('● 카메라 OFF 가 있었던 bar (주황 점)');
  if (c.aborted[i] >= 0) {
    out.push('재시작 전 중단분:');
    m.aborted[c.aborted[i]].forEach((a) => out.push(`· ${a.label} — ${a.n_layers}층, 중단 ${a.end_time ? a.end_time.replace('T', ' ').slice(5, 19) : '?'}`));
  }
  if (c.epoch_id[i]) out.push(`· ${c.epoch_id[i]}`);
  return out;
}

const hm = (t: string) => t.replace('T', ' ').slice(5, 16);

export function epochTitle(e: EpochInfo): string {
  const src = e.source === 'maintenance' ? '유지보수 기록' : {
    maintenance: '유지보수 기록', detected: '이 제품 모델에서 자동 검출',
    self: `다른 제품 모델(${e.detected_in.join(', ')})에서 검출 → 이 제품 모델의 계단으로 위치 결정(자체 검출)`,
    propagated: `다른 제품 모델(${e.detected_in.join(', ')})에서 검출됨`,
  }[e.evidence] ?? e.source;
  const iv = e.interval && e.interval[0] !== e.interval[1] ? ` · 경계 구간 ${hm(e.interval[0])} ~ ${hm(e.interval[1])}` : '';
  const unc = e.n_uncertain ? ` · epoch 불확실 bar ${e.n_uncertain}개` : '';
  return `${e.epoch_id} 시작 · ${src}${e.confirmed_by_detection && e.source === 'maintenance' ? ' · 배치 점프 검출 확인' : ''}${iv}${unc}`;
}

export const POOLED_FOR: Record<string, string> = { Tilt: 'tilt', Bow: 'bow', Scale: 'scale_profile', Twist: 'twist' };


export const MAX_COL_PX = 200;

/** px per axis unit that fits the whole x range into W (bar mode: cells capped at MAX_COL_PX). */
export function fitKx(colMode: 'bar' | 'norm' | 'cum' | 'time', W: number, xMax: number): number {
  const k = W / Math.max(1e-9, xMax);
  return colMode === 'bar' ? Math.min(k, MAX_COL_PX) : k;
}

/** Column label step in bar mode: 1 when a label fits in a cell (≥ 22 px), else 2, 5, 10, … */
export function colStep(kx: number): number {
  for (const s of [1, 2, 5, 10, 20, 50, 100, 200, 500]) if (s * kx >= 22) return s;
  return 1000;
}
