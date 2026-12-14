// 12/14 S8-4e (현장 · rc8 에 있던 것 되살림): the 3D window's 편차 배율 · 층 높이 배율 as rc8's ScaleControl — a log slider + a number
// each (×1 … ×500 · ×0.1 … ×20), beside the layer slider. The values are the window's options (factor · z · auto) — the slider, the
// number and the detail pane move together. Moving the factor turns 자동 off (rc8: xyAuto false); [자동] fits per bar again and,
// while on, the slider shows the fitted factor. [실제 비율] = Z ×1 when the layer thickness is known.
import { useEffect, useRef, useState } from 'react';
import { t } from '../core/terms';

type Range = [number, number];
const XY: Range = [1, 500];
const Z: Range = [0.1, 20];
const toPos = (v: number, [a, b]: Range) => Math.round(((Math.log(Math.min(b, Math.max(a, v))) - Math.log(a)) / (Math.log(b) - Math.log(a))) * 1000);
const fromPos = (p: number, [a, b]: Range) => Math.exp(Math.log(a) + (p / 1000) * (Math.log(b) - Math.log(a)));
const clamp = (v: number, [a, b]: Range) => Math.min(b, Math.max(a, v));
const xyNice = (v: number) => Math.round(clamp(v, XY)); // (the option's step: 1)
const zNice = (v: number) => Math.round(clamp(v, Z) * 10) / 10; // (the option's step: 0.1)

function LogField({ id, label, value, range, nice, onChange, tipText, sameToo }: {
  id: string; label: string; value: number; range: Range; nice: (v: number) => number; onChange: (v: number) => void; tipText: string; sameToo?: boolean;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const box = useRef<HTMLInputElement>(null), typed = useRef(false);
  const commit = () => { const v = Number(text); if (text.trim() !== '' && Number.isFinite(v) && v > 0) { const n = nice(v); setText(String(n)); if (n !== value || (sameToo && typed.current)) onChange(n); } else setText(String(value)); typed.current = false; }; // (S8-6a ⓓ: sameToo — the shown number typed while 자동 is on still fixes it) // (S8-6a ⓓ: sameToo — the shown number typed while 자동 is on still fixes it)
  // (a press anywhere else lets the field go — the 3D canvas keeps the press to itself, so the field would stay open)
  useEffect(() => {
    const away = (e: PointerEvent) => { if (box.current && document.activeElement === box.current && e.target !== box.current) box.current.blur(); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, []);
  return (
    <span className="row" style={{ gap: 4, whiteSpace: 'nowrap' }} title={tipText}>
      <label className="small" htmlFor={id}>{label}</label>
      <input type="range" min={0} max={1000} value={toPos(value, range)} style={{ width: 84 }} aria-label={label} data-testid={`${id}-slider`}
        onChange={(e) => onChange(nice(fromPos(Number(e.target.value), range)))} />
      <span className="small">×</span>
      <input ref={box} id={id} type="number" className="select sm" style={{ width: 54 }} step="any" min={range[0]} max={range[1]} value={text} data-testid={`${id}-num`}
        onChange={(e) => { typed.current = true; setText(e.target.value); }} onBlur={commit}
        onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') commit(); }} />
    </span>
  );
}

export function Bar3DScale({ factor, auto, autoX, z, thickness, set }: {
  factor: number; auto: boolean; autoX: number | null; z: number; thickness: number | null | undefined; set: (key: string, v: unknown) => void;
}) {
  const shown = auto && autoX != null ? xyNice(autoX) : factor;
  return (
    <span className="badge" data-testid="b3-scale" data-auto={String(auto)} style={{ gap: 10, flexWrap: 'wrap', justifyContent: 'center', pointerEvents: 'auto' }}>
      <span className="row" style={{ gap: 4 }}>
        <LogField id="b3-factor" label={t('baro.b3.sc.factor')} value={shown} range={XY} nice={xyNice} tipText={t('baro.b3.sc.factorTip')} sameToo={auto}
          onChange={(v) => { set('factor', v); if (auto) set('auto', false); }} />
        <button type="button" className={`btn sm${auto ? ' on' : ''}`} aria-pressed={auto} data-testid="b3-auto" title={t('baro.b3.sc.autoTip')}
          onClick={() => { if (auto) { set('factor', shown); set('auto', false); } else set('auto', true); }}>{/* (S8-6a ⓒ: 자동 off keeps the fitted factor — no jump, as 0.6.0) */}{t('baro.b3.sc.auto')}</button>
      </span>
      <span className="row" style={{ gap: 4 }}>
        <LogField id="b3-z" label={t('baro.b3.sc.z')} value={z} range={Z} nice={zNice} onChange={(v) => set('z', v)}
          tipText={thickness ? t('baro.b3.sc.zTip', { um: thickness }) : t('baro.b3.sc.zTipNone')} />
        <button type="button" className="btn sm" data-testid="b3-real" disabled={!thickness} onClick={() => set('z', 1)}
          title={thickness ? t('baro.b3.sc.realTip', { um: thickness }) : t('baro.b3.sc.realNone')}>{t('baro.b3.sc.real')}</button>
      </span>
    </span>
  );
}
