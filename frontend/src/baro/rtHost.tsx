// The analysis condition and its reads for a 2판 window (4단계 차례 4 걸음 7 — moved here from the FP run chart's body in
// 5단계 차례 5, so 롤 경향 · 진단 ask the very same questions and the frame's store asks the server once): the condition is
// the sync group's options (`rtOut` · `rtPick`); the roll trend (the rolls as they are), the trend under the condition
// (when it leaves bars out) and the diagnosis under it are questions of the frame's store, keyed by the rolls' target.
import { useMemo } from 'react';
import type { Diagnosis, RollTrend } from '../api';
import { CellLine, cellWhy } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import { excludeOf } from '../lib/rollTrend';
import type { WinRt } from '../lib/winRt';
import type { RtCond } from '../store';

const OUT_OF: Record<string, RtCond['out']> = { incl: 'in', excl: 'out', only: 'only' };
const OUT_TO: Record<RtCond['out'], string> = { in: 'incl', out: 'excl', only: 'only' };

/** `q`: any question over the rolls (its root · target are what the trend and the diagnosis ask about); `o`: the window's
 *  options (the group's `rtOut` · `rtPick` among them); `setOpt`: writes an option; `ask` false: the condition alone — no
 *  trend, no diagnosis asked (5단계 차례 6: Datum 추세 sets the condition, it does not read the trend). */
export function useRtHost({ win, q, o, setOpt, ask = true }: { win: string; q: Pick<Question, 'root' | 'target'> | null; o: Record<string, unknown>; setOpt: (k: string, v: unknown) => void; ask?: boolean }): WinRt {
  const cond = useMemo<RtCond>(() => {
    const pick = o.rtPick as { only?: string[] | null; drop?: string[] } | null;
    return { out: OUT_OF[o.rtOut as string] ?? 'in', only: pick?.only ?? null, drop: pick?.drop ?? [] };
  }, [o.rtOut, o.rtPick]);
  const target = q?.target ?? '';
  const qRt = useMemo<Question | null>(() => (q && ask ? { what: 'rolltrend', root: q.root, target } : null), [q?.root, target, ask]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = useResult(`${win}:rt`, qRt, 'sum');
  const baseData = (base.cell?.state === 'ready' || base.cell?.state === 'stale') ? (base.cell.data as RollTrend) : null;
  const exclude = useMemo(() => excludeOf(baseData, cond), [baseData, cond]);
  const exKey = exclude.join(',');
  const qCut = useMemo<Question | null>(() => (q && exclude.length ? { what: 'rolltrend', root: q.root, target, opt: { exclude } } : null), [q?.root, target, exKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cut = useResult(`${win}:rtc`, qCut, 'sum');
  const qDiag = useMemo<Question | null>(() => (q && baseData ? { what: 'diagnosis', root: q.root, target, opt: exclude.length ? { exclude } : {} } : null), [q?.root, target, exKey, !!baseData]); // eslint-disable-line react-hooks/exhaustive-deps
  const dg = useResult(`${win}:dg`, qDiag, 'sum');
  const ready = (c: typeof dg.cell) => (c && (c.state === 'ready' || c.state === 'stale') ? c.data : null);
  const trendCell = exclude.length ? cut : base;
  return useMemo<WinRt>(() => ({
    d: (exclude.length ? ready(cut.cell) : baseData) as RollTrend | null,
    cond,
    outliers: new Set((baseData?.rolls ?? []).flatMap((x) => (x.outlier_bars ?? []).map((b) => b.uid))),
    diag: ready(dg.cell) as Diagnosis | null,
    diagErr: dg.cell?.state === 'failed' ? cellWhy(dg.cell.why) : null,
    diagRetry: dg.start,
    set: (c) => {
      const next = { ...cond, ...c };
      if (next.out !== cond.out) setOpt('rtOut', OUT_TO[next.out]);
      if (next.only !== cond.only || next.drop !== cond.drop) setOpt('rtPick', next.only || next.drop.length ? { only: next.only, drop: next.drop } : null);
    },
    drop: (uids) => { const d = [...new Set([...cond.drop, ...uids])]; setOpt('rtPick', { only: cond.only, drop: d }); },
    diagSay: dg.cell && dg.cell.state !== 'ready' ? <CellLine cell={dg.cell} label={t('baro.fprun.diag')} start={dg.start} leave={dg.leave} /> : null,
    err: trendCell.cell?.state === 'failed' ? cellWhy(trendCell.cell.why) : null,
    retry: trendCell.start,
  }), [cond, baseData, exKey, cut.cell, dg.cell, base.cell]); // eslint-disable-line react-hooks/exhaustive-deps
}
