// ④ 지수 카드의 결론 (PLAN B9): a click on an index card shows that index's one-line conclusion — from the bar's
// stored trend segments and events and its decisive layers (GET /bars/u/{uid}/story) — with those layers to jump to.
import { api, type BarDetail } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { L } from '../../lib/labels';
import { useBarDataset, useBarSet, useBarUI } from '../../lib/barHost';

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
          </div>
        </>
      )}
    </div>
  );
}
