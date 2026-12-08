// RC6 MULTIWINDOW 2.3 위치 정보 줄 — the same small part under the tools of every ③ chart (in any window): the pointed bar's
// results "Bar 12 · 241층(홀) · GRADE B · MARGIN 93.1 % · 모양 경사 · 사건 1", then the chart's own value (tail). The bars'
// results come from one small table per roll choice (one request per window, shared by the api) — a mouse move never asks the
// server. It re-renders by itself (the pointer store), never the chart above it.
import type { ReactNode } from 'react';
import { useWinView } from '../lib/winView';
import { api } from '../api';
import { useAsync } from '../hooks';
import { fmt, shapeName } from '../lib/format';
import { useLinkPointer, useWinLink } from '../lib/winLink';

export function PositionLine({ eq, product, rolls, head, tail, empty = null, testid = 'position-line' }: {
  eq: string; product: string | null; rolls: string[]; testid?: string; empty?: ReactNode; // what shows while nothing is pointed at
  head?: (uid: string, layer: number | null) => string | null; // the chart's own "Bar · 층" (with what it knows: 홀짝, 시각) — else the table's
  tail?: (uid: string, layer: number | null) => ReactNode; // the chart's own value
}) {
  const { dataset } = useWinView(); // (v0.7 step 4: a 2판 window's data set — none in the old frame)
  const [t] = useAsync(() => (rolls.length ? api.barResults(eq, { product, rolls, dataset }) : Promise.resolve(null)), [eq, product, rolls.join(','), dataset]); // (no rolls yet — a window just reloaded — asks nothing: it was a 422, prerelease RB11) // (the api shares one request per address among the window's charts)
  const key = useLinkPointer(useWinLink(), (p) => `${p.uid ?? ''}§${p.layer ?? ''}`); // (검토 S7-144a: the window's group pointer — the old frame falls back to the global one)
  const [uid, ls] = key.split('§');
  const r = uid ? t?.bars[uid] : undefined;
  const layer = ls === '' ? null : Number(ls);
  if (!uid || (!r && !head?.(uid, layer))) return <span className="small muted position-line" data-testid={testid} data-uid="" style={{ display: 'block', minHeight: 18 }}>{empty ?? ' '}</span>;
  const [label, , grade, margin, shape, , events, moving] = r ?? [uid.split('|')[3] ?? uid, '', null, null, null, null, 0, 0];
  const own = head?.(uid, layer);
  const parts = [...(own ? [own] : [label, layer != null ? `${layer}층` : null]), grade ? `GRADE ${grade}` : null,
    margin != null ? `MARGIN ${fmt(margin, 1)} %` : null, shape ? `모양 ${shapeName(shape, [])}` : null,
    events ? `사건 ${events}` : null, moving ? `움직인 구간 ${moving}` : null].filter(Boolean);
  return (
    <span className="small position-line" data-testid={testid} data-uid={uid} data-layer={ls} style={{ display: 'block', minHeight: 18 }}>
      <b>{parts.join(' · ')}</b>{tail ? <span className="muted"> — {tail(uid, layer)}</span> : null}
    </span>
  );
}
