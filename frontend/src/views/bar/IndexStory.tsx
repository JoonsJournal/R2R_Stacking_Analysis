// ④ 지수 카드의 결론 (PLAN B9): a click on an index card shows that index's one-line conclusion — from the bar's
// stored trend segments and events and its decisive layers (GET /bars/u/{uid}/story) — with those layers to jump to.
import { useEffect, useRef, useState } from 'react';
import { api, type BarDetail, type IndexStory as Story } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { L } from '../../lib/labels';
import { useBarDataset, useBarSet, useBarUI } from '../../lib/barHost';
import { MARK_STYLE } from '../../lib/marks';
import { segStyle } from '../../lib/trend';
import { layerX, storyLanes } from './storyStrip';

const TITLE: Record<string, () => string> = {
  tilt: () => L('tilt'), bow: () => L('bow'), zigzag: () => L('zigzag'), scale: () => L('scale_profile'), twist: () => L('twist'),
  overlap: () => '겹침 손실 (Overlap loss)', bsi: () => L('bsi'),
};
const KIND: Record<string, string> = { step: '계단', kink: '꺾임', spike: '튐', overlap: '교집합 변', margin: 'MARGIN 갱신', tilt: '경사 영향', bow: '휨 영향' };

export function IndexStory({ detail }: { detail: BarDetail }) {
  const index = useBarUI('storyIndex'); // (S7-56b §1-3 · B4: the window's host in a 2판 window — the old store otherwise)
  const set = useBarSet();
  const ds = useBarDataset();
  const [r, err, , retry] = useAsync(() => (index ? api.story(detail.uid, index, ds) : Promise.resolve(null)), [detail.uid, index, ds]);
  if (!index) return null;
  const go = (layer: number) => { const i = detail.layers.layer_idx.indexOf(layer); if (i >= 0) set({ selectedLayer: i }); };
  return (
    <div className="panel index-story" data-testid="index-story">
      <div className="row">
        <span className="panel-title" data-testid="index-story-title">결론 — {TITLE[index]?.() ?? index}</span>
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} aria-label="결론 닫기" onClick={() => set({ storyIndex: null })}>✕</button>
      </div>
      {!r ? <LoadState err={err} onRetry={retry} compact /> : (
        <>
          <div data-testid="index-story-sentence">{r.sentence}</div>
          <StoryStrip detail={detail} r={r} go={go} />{/* (rc10 #30 · U-187: the layers named on one strip first — the buttons behind '자세히') */}
          <details data-testid="index-story-more"><summary className="small muted" style={{ cursor: 'pointer' }}>자세히 — 층 단추</summary>
          <div className="chips">
            {r.segments.filter((s) => s.class !== 'flat').map((s) => (
              <button key={`s${s.metric}${s.k_start}`} type="button" className="btn sm" data-testid="story-seg" onClick={() => go(s.k_start)}
                title={`${L(s.metric)} ${s.k_start}~${s.k_end}층 · ${fmt(s.slope_um_per_100, 2)} µm/100층`}>{s.k_start}~{s.k_end}층</button>
            ))}
            {r.events.filter((e) => e.kind !== 'spike').map((e) => (
              <button key={`e${e.signal}${e.layer}`} type="button" className="btn sm" data-testid="story-event" onClick={() => go(e.layer)}>
                {e.layer}층 {KIND[e.kind] ?? e.kind}</button>
            ))}
            {r.decisive.map((d) => (
              <button key={`d${d.kind}${d.layer}${d.side ?? ''}`} type="button" className="btn sm" data-testid="story-decisive" onClick={() => go(d.layer)}>
                ◆ {d.layer}층 {KIND[d.kind] ?? d.kind}{d.side ? ` ${d.side}` : ''}</button>
            ))}
          </div></details>
        </>
      )}
    </div>
  );
}

const SX = 10, LANE = 12; // (rc10 #30: the strip's side room · a lane's height)

/** rc10 #30 (U-187): one layer strip — x = the bar's layers · a lane per metric with its trend segments (the rail's colours:
 *  up red · down blue) · the events (● 꺾임 · ■ 계단) and the decisive layers (◆) on the bottom lane · pressed → that layer. */
function StoryStrip({ detail, r, go }: { detail: BarDetail; r: Story; go: (layer: number) => void }) {
  const box = useRef<HTMLDivElement | null>(null), [cw, setCw] = useState(300);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setCw(el.clientWidth)); ro.observe(el); setCw(el.clientWidth); return () => ro.disconnect(); }, []);
  const z = detail.layers.layer_idx;
  let lo = Infinity, hi = -Infinity;
  for (const v of z) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) { lo = 1; hi = 1; }
  const W = Math.max(120, cw - 2 * SX), X = (l: number) => layerX(l, lo, hi, SX, W);
  const segs = r.segments.filter((s) => s.class !== 'flat'), evs = r.events.filter((e) => e.kind !== 'spike'), dec = r.decisive;
  const lanes = segs.length ? storyLanes(segs) : [], yMark = 4 + lanes.length * LANE + LANE / 2, H = yMark + LANE / 2 + 4;
  return (
    <div ref={box} data-testid="index-story-strip" style={{ margin: '4px 0' }}>
      <svg width={W + 2 * SX} height={H} data-testid="index-story-svg" data-lo={lo} data-hi={hi} data-x0={SX} data-w={W} data-n-seg={segs.length} data-n-event={evs.length} data-n-dec={dec.length} style={{ display: 'block' }}>
        {lanes.map((m, i) => <line key={m || i} x1={SX} x2={SX + W} y1={4 + i * LANE + LANE / 2} y2={4 + i * LANE + LANE / 2} stroke="currentColor" strokeOpacity={0.12} />)}
        <line x1={SX} x2={SX + W} y1={yMark} y2={yMark} stroke="currentColor" strokeOpacity={0.25} />
        {segs.map((s) => { const st = segStyle(s, true), y = 4 + lanes.indexOf(s.metric) * LANE + LANE / 2;
          return <line key={`s${s.metric}${s.k_start}`} data-testid="story-strip-seg" data-from={s.k_start} data-to={s.k_end} data-x1={X(s.k_start)} x1={X(s.k_start)} x2={Math.max(X(s.k_start) + 2, X(s.k_end))} y1={y} y2={y}
            stroke={st?.color ?? '#9AA3AF'} strokeWidth={Math.min(6, st?.width ?? 3)} strokeOpacity={st?.opacity ?? 1} strokeDasharray={st?.dash ?? undefined} style={{ cursor: 'pointer' }} onClick={() => go(s.k_start)}>
            <title>{`${L(s.metric)} ${s.k_start}~${s.k_end}층 · ${fmt(s.slope_um_per_100, 2)} µm/100층`}</title></line>; })}
        {evs.map((e) => { const x = X(e.layer), t = `${e.layer}층 ${KIND[e.kind] ?? e.kind}`;
          return <g key={`e${e.signal}${e.layer}`} data-testid="story-strip-event" data-layer={e.layer} data-kind={e.kind} data-x={x} style={{ cursor: 'pointer' }} onClick={() => go(e.layer)}><title>{t}</title>
            {e.kind === 'step' ? <rect x={x - 3.5} y={yMark - 3.5} width={7} height={7} fill="currentColor" /> : <circle cx={x} cy={yMark} r={3.8} fill="currentColor" />}</g>; })}
        {dec.map((d) => { const x = X(d.layer), t = `◆ ${d.layer}층 ${KIND[d.kind] ?? d.kind}${d.side ? ` ${d.side}` : ''}`;
          return <path key={`d${d.kind}${d.layer}${d.side ?? ''}`} data-testid="story-strip-dec" data-layer={d.layer} data-x={x} d={`M${x},${yMark - 6} l5,6 l-5,6 l-5,-6 z`} fill={MARK_STYLE.decisive.color} stroke="var(--surface-1)" strokeWidth={0.8} style={{ cursor: 'pointer' }} onClick={() => go(d.layer)}><title>{t}</title></path>; })}
      </svg>
      <div className="small muted" style={{ display: 'flex', justifyContent: 'space-between', padding: `0 ${SX}px` }}><span>{lo}층</span><span>{hi}층</span></div>
      <div className="small muted" data-testid="index-story-read">읽는 법: 가로 = 층 · 선 = 추세 구간(빨강 오름 · 파랑 내림 · 줄 = 신호) · ● 꺾임 · ■ 계단 · ◆ 결정 층 — 누르면 그 층으로</div>
    </div>);
}
