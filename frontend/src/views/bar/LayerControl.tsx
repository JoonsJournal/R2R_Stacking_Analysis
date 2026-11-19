// ④ layer k control: slider + number (Enter) + ◀ ▶ + ↑/↓ keys (Shift = 10 layers), section mode
// [전체 표시+강조 | 단면 | 범위] (an analysis setting, default 전체 표시+강조). k is the selected layer everywhere
// (3D section, detail, profile lines). Parity view (D2 2.8): every step is over the shown layers only.
import { useEffect, useState } from 'react';
import type { LayerSeries } from '../../api';
import { indexOfLayer } from '../../lib/geometry';
import type { Parity } from '../../lib/analysisSettings';
import { nearestVisible, stepVisible, visiblePos } from '../../lib/parityView';
import { type SectionMode, useUI } from '../../store';

const MODES: [SectionMode, string][] = [['full', '전체 표시+강조'], ['section', '단면'], ['range', '범위']];


export default function LayerControl({ L, vis, parity, ticks = [] }: { L: LayerSeries; vis: number[]; parity: Parity; ticks?: number[] }) {
  const n = L.layer_idx.length;
  const k = useUI((s) => s.selectedLayer);
  const mode = useUI((s) => s.sectionMode);
  const range = useUI((s) => s.layerRange);
  const set = useUI((s) => s.set);
  const [text, setText] = useState('');
  useEffect(() => { setText(k == null ? '' : String(L.layer_idx[k])); }, [k, L]);
  const nv = vis.length;
  // array index i → the nearest shown layer (the parity view hides the others)
  const go = (i: number) => set({ selectedLayer: nearestVisible(vis, Math.max(0, Math.min(n - 1, i)), L.layer_idx) });
  const step = (d: number) => set({ selectedLayer: stepVisible(vis, useUI.getState().selectedLayer, d, L.layer_idx) });
  const pos = k == null ? nv - 1 : visiblePos(vis, k, L.layer_idx);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && !(t as HTMLInputElement).dataset.layerKeys) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const d = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
      useUI.getState().set({ selectedLayer: stepVisible(vis, useUI.getState().selectedLayer, d, L.layer_idx) });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vis, L]);

  const [lo, hi] = [Math.max(0, range[0]), Math.min(n - 1, range[1])];
  return (
    <div className="row layer-ctl" data-testid="layer-control" data-mode={mode}>
      <span className="seg" role="group" aria-label="3D 표시">
        {MODES.map(([m, l]) => <button key={m} type="button" className={mode === m ? 'on' : ''} onClick={() => set({ sectionMode: m })}>{l}</button>)}
      </span>
      <label className="muted small" htmlFor="layer-k">층 k</label>
      <button type="button" className="btn sm" aria-label="아래 층" onClick={() => step(-1)}>◀</button>
      {ticks.length > 0 && (  // B2: the events as ticks on the slider (layer numbers → slider positions)
        <datalist id="layer-event-ticks" data-testid="slider-ticks">
          {ticks.map((t) => { const i = vis.findIndex((v) => L.layer_idx[v] === t); return i < 0 ? null : <option key={t} value={i} />; })}
        </datalist>
      )}
      <input type="range" min={0} max={Math.max(0, nv - 1)} value={pos} aria-label="층 k 슬라이더" style={{ width: 150 }} list={ticks.length ? 'layer-event-ticks' : undefined}
        onChange={(e) => set({ selectedLayer: vis[Number(e.target.value)] ?? null })} />
      <button type="button" className="btn sm" aria-label="위 층" onClick={() => step(1)}>▶</button>
      <input id="layer-k" type="number" className="select sm" style={{ width: 70 }} value={text} placeholder="—"
        min={L.layer_idx[0]} max={L.layer_idx[n - 1]} aria-label="층 번호 (Enter)"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && text !== '') go(indexOfLayer(L, Number(text))); }}
        onBlur={() => setText(k == null ? '' : String(L.layer_idx[k]))} />
      <span className="small muted layer-count" data-testid="layer-count">/ {L.layer_idx[n - 1]}층{parity !== 'all' && ` · ${parity === 'odd' ? '홀수층' : '짝수층'} ${k == null ? '–' : pos + 1} / ${nv}`}</span>
      {k != null && <button type="button" className="btn sm" title="선택 해제 (상세 창 비움, 3D 전체 표시)" onClick={() => set({ selectedLayer: null })}>×</button>}
      {mode === 'range' && (
        <>
          <label className="muted small" htmlFor="rlo">범위</label>
          <input id="rlo" type="number" className="select sm" style={{ width: 64 }} value={L.layer_idx[lo]}
            onChange={(e) => { const i = nearestVisible(vis, indexOfLayer(L, Number(e.target.value)), L.layer_idx) ?? 0; set({ layerRange: [Math.min(i, hi), hi] }); }} />
          <span className="muted">–</span>
          <input type="number" className="select sm" style={{ width: 64 }} value={L.layer_idx[hi]} aria-label="범위 끝 층"
            onChange={(e) => { const i = nearestVisible(vis, indexOfLayer(L, Number(e.target.value)), L.layer_idx) ?? 0; set({ layerRange: [lo, Math.max(i, lo)] }); }} />
        </>
      )}
    </div>
  );
}
