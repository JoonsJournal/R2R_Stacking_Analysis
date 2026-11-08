// ④ layer k control: slider + number (Enter) + ◀ ▶ + ↑/↓ keys (Shift = 10 layers), section mode
// [전체 표시+강조 | 단면 | 범위] (default 전체 표시+강조 when this browser has no choice yet, kept in
// r2r.ui.section). k is the selected layer everywhere (3D section, detail, profile lines).
import { useEffect, useState } from 'react';
import type { LayerSeries } from '../../api';
import { indexOfLayer } from '../../lib/geometry';
import { store } from '../../lib/nav';
import { type SectionMode, useUI } from '../../store';

const MODES: [SectionMode, string][] = [['full', '전체 표시+강조'], ['section', '단면'], ['range', '범위']];


export default function LayerControl({ L }: { L: LayerSeries }) {
  const n = L.layer_idx.length;
  const k = useUI((s) => s.selectedLayer);
  const mode = useUI((s) => s.sectionMode);
  const range = useUI((s) => s.layerRange);
  const set = useUI((s) => s.set);
  const [text, setText] = useState('');
  useEffect(() => { setText(k == null ? '' : String(L.layer_idx[k])); }, [k, L]);
  const go = (i: number) => set({ selectedLayer: Math.max(0, Math.min(n - 1, i)) });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && !(t as HTMLInputElement).dataset.layerKeys) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const step = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
      const cur = useUI.getState().selectedLayer;
      useUI.getState().set({ selectedLayer: Math.max(0, Math.min(n - 1, (cur ?? (step > 0 ? -1 : n)) + step)) });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [n]);

  const [lo, hi] = [Math.max(0, range[0]), Math.min(n - 1, range[1])];
  return (
    <div className="row layer-ctl" data-testid="layer-control">
      <span className="seg" role="group" aria-label="3D 표시">
        {MODES.map(([m, l]) => <button key={m} type="button" className={mode === m ? 'on' : ''} onClick={() => { set({ sectionMode: m }); store('ui.section', m); }}>{l}</button>)}
      </span>
      <label className="muted small" htmlFor="layer-k">층 k</label>
      <button type="button" className="btn sm" aria-label="아래 층" onClick={() => go((k ?? 1) - 1)}>◀</button>
      <input type="range" min={0} max={n - 1} value={k ?? n - 1} aria-label="층 k 슬라이더" style={{ width: 150 }}
        onChange={(e) => go(Number(e.target.value))} />
      <button type="button" className="btn sm" aria-label="위 층" onClick={() => go((k ?? n - 2) + 1)}>▶</button>
      <input id="layer-k" type="number" className="select sm" style={{ width: 70 }} value={text} placeholder="—"
        min={L.layer_idx[0]} max={L.layer_idx[n - 1]} aria-label="층 번호 (Enter)"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && text !== '') go(indexOfLayer(L, Number(text))); }}
        onBlur={() => setText(k == null ? '' : String(L.layer_idx[k]))} />
      <span className="small muted">/ {L.layer_idx[n - 1]}층</span>
      {k != null && <button type="button" className="btn sm" title="선택 해제 (상세 창 비움, 3D 전체 표시)" onClick={() => set({ selectedLayer: null })}>×</button>}
      {mode === 'range' && (
        <>
          <label className="muted small" htmlFor="rlo">범위</label>
          <input id="rlo" type="number" className="select sm" style={{ width: 64 }} value={L.layer_idx[lo]}
            onChange={(e) => { const i = indexOfLayer(L, Number(e.target.value)); set({ layerRange: [Math.min(i, hi), hi] }); }} />
          <span className="muted">–</span>
          <input type="number" className="select sm" style={{ width: 64 }} value={L.layer_idx[hi]} aria-label="범위 끝 층"
            onChange={(e) => { const i = indexOfLayer(L, Number(e.target.value)); set({ layerRange: [lo, Math.max(i, lo)] }); }} />
        </>
      )}
    </div>
  );
}
