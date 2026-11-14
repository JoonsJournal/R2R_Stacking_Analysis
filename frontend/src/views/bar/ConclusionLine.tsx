// ④ 머리줄의 맥락 배지와 한 줄 결론 (PLAN K3 · K4 · K5, common 2.9): beside the bar's name, its place in the roll, a
// pause before it and every reliability flag as small badges; [결론 ▾] opens the one-line conclusion of the rule
// table (GET /bars/u/{uid}/conclusion) — each fragment a link: a layer → selected, a segment → chosen on the trend
// rail, the cause / Datum panel → opened, the roll → ③ at that bar, the equipment → ②. Never taller than the row.
import { useEffect, useState } from 'react';
import { api, type BarContext, type BarDetail, type ConclusionFragment } from '../../api';
import { useAsync } from '../../hooks';
import { useAppNav } from '../../lib/nav';
import { chooseSeg } from '../../lib/trend';
import { useUI } from '../../store';

export function ContextBadges({ ctx }: { ctx: BarContext | null }) {
  if (!ctx) return null;
  const st = ctx.stop;
  return (
    <span className="row ctx-badges" style={{ gap: 3 }} data-testid="ctx-badges">
      {st?.position != null && <span className="badge" data-testid="ctx-position" title="롤 안 순서">{st.n_in_roll}개 중 {st.position}번째</span>}
      {st?.pause_before_min != null && <span className="badge" data-testid="ctx-pause">정지 {Math.round(st.pause_before_min)}분 뒤</span>}
      {ctx.flags.map((f) => (
        <span key={f.key} className={`badge${f.tone === 'caution' ? ' warn' : ''}`} data-testid="ctx-flag" data-key={f.key}
          title={`${f.why} — 영향: ${f.affects} (값은 그대로, 가려서 읽을 것)`}>{f.text}</span>))}
    </span>
  );
}

function useGo(detail: BarDetail, done?: () => void) {
  const set = useUI((s) => s.set);
  const nav = useAppNav();
  return (f: ConclusionFragment) => {
    const l = f.link;
    if (!l) return;
    const z = detail.layers.layer_idx;
    if (l.layer != null && !l.view) { const i = z.indexOf(l.layer); if (i >= 0) set({ selectedLayer: i }); }
    if (l.segment) {
      const [metric, rng] = l.segment.split(':');
      const [a, b] = rng.split('-').map(Number);
      const u = useUI.getState();
      set({ showAnalysis: true, ...chooseSeg({ metric, k_start: a, k_end: b } as never, z, u) });
    }
    if (l.panel === 'cause') set({ causeOpen: true });
    if (l.panel === 'datum') set({ causeOpen: true });
    if (l.view === 'roll') nav(`/roll/${encodeURIComponent(detail.equip_id)}?product=${encodeURIComponent(detail.product)}&rolls=${encodeURIComponent(detail.roll_id)}&sel=${encodeURIComponent(detail.uid)}`);
    if (l.view === 'equip') nav('/equipment');
    done?.();
  };
}

const STRIP_MAX = 3; // rc4: the strip's fragments by default (the rest behind 더 보기)

/** Fix 27: the conclusion always under the bar's title — one line (the rest on hover), each fragment a link; at
 *  most STRIP_MAX fragments until [더 보기]. */
export function ConclusionStrip({ detail }: { detail: BarDetail }) {
  const [r] = useAsync(() => api.conclusion(detail.uid), [detail.uid]);
  const [all, setAll] = useState(false);
  const go = useGo(detail);
  useEffect(() => setAll(false), [detail.uid]);
  if (!r) return <div className="concl-strip small muted" data-testid="concl-strip"> </div>;
  const shown = all ? r.fragments : r.fragments.slice(0, STRIP_MAX);
  const more = r.fragments.length - shown.length;
  return (
    <div className="concl-strip small" data-testid="concl-strip" title={r.text}>
      <b>결론</b>{' '}
      {shown.map((f, i) => (
        <button key={i} type="button" className={`concl-frag${f.tone ? ` ${f.tone}` : ''}`} data-testid="concl-strip-frag" data-rule={f.rule}
          disabled={!f.link} title={f.why ?? undefined} onClick={() => go(f)}>{f.text}</button>))}
      {more > 0 && <button type="button" className="btn sm" data-testid="concl-more" onClick={() => setAll(true)}>더 보기 (+{more})</button>}
      {all && r.fragments.length > STRIP_MAX && <button type="button" className="btn sm" data-testid="concl-less" onClick={() => setAll(false)}>접기</button>}
    </div>
  );
}

export function ConclusionButton({ detail }: { detail: BarDetail }) {
  const [open, setOpen] = useState(false);
  const [r] = useAsync(() => api.conclusion(detail.uid), [detail.uid]);
  const go = useGo(detail, () => setOpen(false));
  if (!r) return null;
  return (
    <span className="concl" style={{ position: 'relative' }}>
      <button type="button" className="btn sm" data-testid="concl-open" title={r.text} onClick={() => setOpen(!open)}>결론 ▾</button>
      {open && (
        <div className="panel concl-pop" data-testid="concl-pop">
          {r.fragments.map((f, i) => (
            <button key={i} type="button" className={`concl-frag${f.tone ? ` ${f.tone}` : ''}`} data-testid="concl-frag" data-rule={f.rule}
              disabled={!f.link} title={f.why ?? undefined} onClick={() => go(f)}>{f.text}</button>))}
        </div>
      )}
    </span>
  );
}
