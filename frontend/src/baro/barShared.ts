// 6단계 (Bar 분석의 창들): what each window of one bar needs — the bar asked as the FP chart asks it (the frame's question
// 'bar' — its waiting · failing the frame's words; the last answer kept while the next is asked), and the window's host of
// the moved values (barStore.MOVED): the group's layer number → its place in this bar (rc8's store speaks the place —
// PRECHECK_6 §2 ①; none when this bar has no such layer).
import { useMemo, useRef } from 'react';
import type { BarDetail } from '../api';
import { useResult, type Question } from '../core/results';
import { keyOf } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import type { BarHost } from '../lib/barHost';
import type { Selection } from '../lib/link';

export function useBarDetail(resolved: BodyProps['resolved'], win: string) {
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const q = useMemo<Question | null>(() => (uid && dataset ? { what: 'bar', root: dataset, target, opt: { mode: 'all' } } : null), [uid, dataset, target]);
  const r = useResult(win, q, 'sum');
  const last = useRef<{ uid: string | null; d: BarDetail | null }>({ uid: null, d: null });
  const got = (r.cell?.data ?? null) as BarDetail | null;
  if (got) last.current = { uid, d: got }; else if (last.current.uid !== uid) last.current = { uid, d: null };
  return { uid, dataset, detail: got ?? last.current.d, r };
}

export function useBarHost(view: BodyProps['view'], uid: string | null, detail: BarDetail | null) {
  const sel = (view.get('sel') as Selection | undefined) ?? null;
  const layer = sel && sel.uid === uid ? sel.layer : null;
  const k = layer != null && detail ? detail.layers.layer_idx.indexOf(layer) : -1;
  const host = useMemo<BarHost>(() => ({
    get: (key) => (key === 'selectedLayer' ? ((k >= 0 ? k : null) as never) : undefined), // (the moved values — barStore.MOVED)
  }), [k]);
  return { layer, k, host };
}
