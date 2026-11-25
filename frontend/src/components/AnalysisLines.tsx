// Lines shared by ② 진단 and ③ 마진·Grade: K7 요인 상위 5 and F7 초기 20층 예측력.
import type { EarlyPower, WhatIfItem } from '../api';
import { useWinWords } from '../lib/winStore';
import { fmt } from '../lib/format';

/** K7: the top factors taken out one by one (best first). */
export function TopFactors({ f }: { f?: WhatIfItem[] }) {
  const w = useWinWords(); // (5단계 차례 4 걸음 13: the 2판's factor names in its window — the server's in the old frame)
  if (!f?.length) return <span className="muted">–</span>;
  return <>{f.map((x, i) => <span key={x.key} className={x.gain_pp >= 10 ? 'warn-txt' : undefined}>{i ? ' · ' : ''}{w(`baro.lbl.${x.key}`, {}, x.name)} −{fmt(Math.max(0, x.gain_pp), 0)}</span>)}</>;
}

/** F7 초기 20층 예측력: how much the first 20 layers' indicators tell of the final MARGIN (leave-one-out). */
export function EarlyLine({ e }: { e?: EarlyPower }) {
  const w = useWinWords(); // (5단계 차례 4 걸음 15: the terms' words in a 2판 window — rc8's in the old frame)
  if (!e) return null;
  const r2 = fmt(e.r2_loo ?? NaN, 2);
  return (
    <div className="small" data-testid="early-power" title={w('baro.early.tip', {}, '처음 20층 지표(모서리별 설계 엇갈림 대비 편차 x·y)만으로 최종 MARGIN 을 맞춘 정도 — bar 하나씩 빼고 맞춘 예측(정직한 값). AUC 0.5 = 판별 못 함')}>
      <b>{w('baro.early.title', {}, '초기 20층 예측력')}</b> — {e.available
        ? (e.auc != null ? w('baro.early.lineAuc', { r2, auc: fmt(e.auc, 2), n: e.n ?? '' }, `최종 MARGIN R² ${r2} (교차검증) · C 이하 판별 AUC ${fmt(e.auc, 2)} · bar ${e.n}`)
          : w('baro.early.lineNoC', { r2, n: e.n ?? '' }, `최종 MARGIN R² ${r2} (교차검증) · C 이하 bar 없음 · bar ${e.n}`))
        : e.note}
    </div>
  );
}
