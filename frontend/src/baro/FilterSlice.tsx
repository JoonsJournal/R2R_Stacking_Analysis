// 걸음 3-2 (U-152 · S7_차례0_걸음3_걸음0 §3): the filter slice — 설비 · 모델 chips (an empty one light: '설비 전부'), what is
// inside (롤 · bar), [모두 풀기], and in the explorer [걸러진 것 모두 고름] (the data set's row: level F). A chip pressed
// opens its list in place: checks, a name to find, [보이는 것 모두] [비움]; it closes on Enter · a press outside · Esc
// (the frame's useOnTop) and then sets the fence once (one line said, one step back). The fence is the frame's.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, useOnTop } from '../core/frame';
import type { Fence } from '../core/targets/types';
import { t } from '../core/terms';
import { lastDays, sliceLists, withOnly, type SliceKey, type SliceLists } from './sliceLists';
import type { BaroTree } from './tree';
import './slice.css';

type Props = { tree: BaroTree; root: string; fence: Fence; setFence: (f: Fence) => void; where: 'explorer' | 'window'; pickRoot?: () => void; tight?: boolean };
const KEYS: SliceKey[] = ['eq', 'model'];

export function FilterSlice({ tree, root, fence, setFence, where, pickRoot, tight }: Props) {
  const [, setV] = useState(0);
  useEffect(() => tree.subscribe(() => setV((x) => x + 1)), [tree]);
  const [open, setOpen] = useState<SliceKey | 'period' | null>(null);
  const L = sliceLists(tree, root, fence);
  // (S7-15 §2: the filter is kept in the workspace — opened with one on, the explorer's slice says so once, until let go or kept)
  const [stale, setStale] = useState<boolean | null>(null);
  const ready = !!L, onNow = !!fence.period || KEYS.some((k) => (fence.only?.[k]?.length ?? 0) > 0);
  useEffect(() => { if (ready && stale === null) setStale(where === 'explorer' && onNow); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!L) return null;
  const on = (k: SliceKey) => (fence.only?.[k]?.length ?? 0) > 0;
  const any = KEYS.some(on) || !!fence.period;
  // (걸음 3-3: under a window's head when the line is short — '거름 2 · 1 ✕'; ✕ lets all go)
  if (tight) return (
    <span className="core-chip t-body baro-slice-chip" data-testid={`slice-${where}`} data-tight={1}>
      {t('baro.slice.tight', { e: fence.only?.eq?.length || t('baro.slice.allShort'), m: fence.only?.model?.length || t('baro.slice.allShort') })}{fence.period ? ` · ${t('baro.slice.period')}` : ''}
      <button type="button" className="core-chip-x" data-cmd="slice.clearAll" aria-label={t('baro.slice.clearAll')} onClick={() => setFence({})}><Icon name="x" size={16} /></button>
    </span>
  );
  return (
    <div className="baro-slice" data-testid={`slice-${where}`}>
      {KEYS.map((k) => (
        <span key={k} className="core-chip t-body baro-slice-chip" data-slice={k} data-on={on(k) ? 1 : 0}>
          <button type="button" className="baro-slice-open" aria-haspopup="dialog" aria-expanded={open === k} onClick={() => setOpen(open === k ? null : k)}>
            {on(k) ? t('baro.slice.n', { what: t(`baro.slice.${k}`), n: fence.only?.[k]?.length ?? 0 }) : t('baro.slice.all', { what: t(`baro.slice.${k}`) })}
          </button>
          {on(k) && <button type="button" className="core-chip-x" data-cmd={`slice.clear.${k}`} aria-label={t('core.explorer.chipClear', { what: t(`baro.slice.${k}`) })}
            onClick={() => setFence({ ...fence, only: { ...fence.only, [k]: [] } })}><Icon name="x" size={16} /></button>}
          {open === k && <SliceList k={k} L={L} fence={fence} close={(f) => { setOpen(null); if (f) setFence(f); }} />}
        </span>
      ))}
      <span className="core-chip t-body baro-slice-chip" data-slice="period" data-on={fence.period ? 1 : 0} data-period={fence.period?.join("|")}>
        <button type="button" className="baro-slice-open" aria-haspopup="dialog" aria-expanded={open === 'period'} onClick={() => setOpen(open === 'period' ? null : 'period')}>
          {fence.period ? t('baro.slice.periodOn', { a: fence.period[0] ? fence.period[0].slice(5, 10).replace('-', '/') : '…', b: fence.period[1] !== '~' ? fence.period[1].slice(5, 10).replace('-', '/') : '…' }) : t('baro.slice.all', { what: t('baro.slice.period') })}
        </button>
        {fence.period && <button type="button" className="core-chip-x" data-cmd="slice.clear.period" aria-label={t('core.explorer.chipClear', { what: t('baro.slice.period') })}
          onClick={() => setFence({ ...fence, period: undefined })}><Icon name="x" size={16} /></button>}
        {open === 'period' && <PeriodList L={L} fence={fence} close={(f) => { setOpen(null); if (f) setFence(f); }} />}
      </span>
      <span className="t-label baro-slice-n" data-testid="slice-count" data-rolls={L.rolls} data-bars={L.bars}>{t('baro.slice.count', { r: L.rolls, b: L.bars.toLocaleString() })}</span>
      {any && <button type="button" className="core-link t-body" data-cmd="slice.clearAll" onClick={() => setFence({})}>{t('baro.slice.clearAll')}</button>}
      {stale && any && <span className="t-label baro-slice-stale" data-testid="slice-stale">{t('baro.slice.stale')}
        <button type="button" className="core-link t-body" data-cmd="slice.staleKeep" onClick={() => setStale(false)}>{t('baro.slice.staleKeep')}</button></span>}
      {any && where === 'explorer' && pickRoot && <button type="button" className="core-link t-body" data-cmd="slice.pickAll" onClick={pickRoot}>{t('baro.slice.pickAll')}</button>}
    </div>
  );
}

/** A chip's list: checks · find · [보이는 것 모두] [비움] — closes with the fence to set (or nothing when unchanged). */
function SliceList({ k, L, fence, close }: { k: SliceKey; L: SliceLists; fence: Fence; close: (f: Fence | null) => void }) {
  const all = L[k].map((x) => x.id);
  const [ids, setIds] = useState<string[]>(fence.only?.[k] ?? []);
  const [find, setFind] = useState('');
  const shown = L[k].filter((x) => !find || x.id.toLowerCase().includes(find.trim().toLowerCase()));
  const box = useRef<HTMLDivElement>(null), anchor = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => { const r = anchor.current?.parentElement?.getBoundingClientRect(); if (r) setAt({ x: r.left, y: r.bottom + 4 }); }, []);
  const done = useRef(() => {}); done.current = () => { const was = fence.only?.[k] ?? []; const same = was.length === ids.length && was.every((x) => ids.includes(x)); close(same ? null : withOnly(fence, k, ids, all)); };
  useOnTop(true, () => done.current());
  useEffect(() => {
    const out = (e: PointerEvent) => { const n = e.target as Node; if (box.current && !box.current.contains(n) && !anchor.current?.parentElement?.contains(n)) done.current(); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, []);
  const flip = (id: string) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.concat(id)));
  // (on top of everything — a portal at the chip's foot: the tree's rows paint over a list inside the explorer)
  return <span ref={anchor}>{at && createPortal(
    <div ref={box} className="baro-slice-pop" role="dialog" aria-label={t(`baro.slice.${k}`)} data-testid={`slice-list-${k}`} style={{ left: at.x, top: at.y }}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); done.current(); } }}>
      <input className="core-input t-body" autoFocus placeholder={t('baro.slice.find')} value={find} onChange={(e) => setFind(e.target.value)} data-testid="slice-find" />
      <div className="baro-slice-items">
        {shown.map((x) => (
          <label key={x.id} className="baro-slice-item t-body" data-item={x.id}>
            <input type="checkbox" checked={ids.includes(x.id)} onChange={() => flip(x.id)} />
            <span>{x.id}</span><span className="t-label baro-slice-n">{t('baro.unit.roll', { n: x.rolls })}</span>
          </label>
        ))}
      </div>
      <div className="baro-slice-acts">
        <button type="button" className="core-link t-body" data-cmd="slice.shown" onClick={() => setIds((l) => l.concat(shown.map((x) => x.id).filter((x) => !l.includes(x))))}>{t('baro.slice.shown')}</button>
        <button type="button" className="core-link t-body" data-cmd="slice.none" onClick={() => setIds([])}>{t('baro.slice.none')}</button>
      </div>
    </div>, document.body)}</span>;
}

/** The period's list: the last 1 · 2 · 4 weeks of the data · all, and the two dates — closes as a chip's list (one change). */
function PeriodList({ L, fence, close }: { L: SliceLists; fence: Fence; close: (f: Fence | null) => void }) {
  const [p, setP] = useState<[string, string] | undefined>(fence.period);
  const box = useRef<HTMLDivElement>(null), anchor = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => { const r = anchor.current?.parentElement?.getBoundingClientRect(); if (r) setAt({ x: r.left, y: r.bottom + 4 }); }, []);
  const done = useRef(() => {}); done.current = () => { const same = (p?.join() ?? '') === (fence.period?.join() ?? ''); close(same ? null : { ...fence, period: p && p[0] <= p[1] ? p : undefined }); };
  useOnTop(true, () => done.current());
  useEffect(() => {
    const out = (e: PointerEvent) => { const n = e.target as Node; if (box.current && !box.current.contains(n) && !anchor.current?.parentElement?.contains(n)) done.current(); };
    document.addEventListener('pointerdown', out, true);
    return () => document.removeEventListener('pointerdown', out, true);
  }, []);
  const lo = L.days?.[0] ?? '', hi = L.days?.[1] ?? '';
  const a = p?.[0] ? p[0].slice(0, 10) : lo, b = p?.[1] && p[1] !== '~' ? p[1].slice(0, 10) : hi; // (a time from the matrix · an open end: the date input's day)
  return <span ref={anchor}>{at && createPortal(
    <div ref={box} className="baro-slice-pop" role="dialog" aria-label={t('baro.slice.period')} data-testid="slice-list-period" style={{ left: at.x, top: at.y }}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); done.current(); } }}>
      <div className="baro-slice-acts">
        {([7, 14, 28, null] as const).map((d) => (
          <button key={d ?? 'all'} type="button" className="core-link t-body" data-period={d ?? 'all'} onClick={() => setP(lastDays(L, d))}>{t(d ? 'baro.slice.weeks' : 'baro.slice.allShort', { n: (d ?? 0) / 7 })}</button>
        ))}
      </div>
      <label className="baro-slice-item t-body">{t('baro.slice.from')}<input type="date" className="core-input t-body" data-testid="period-from" min={lo} max={hi} value={a} onChange={(e) => setP([e.target.value, b])} /></label>
      <label className="baro-slice-item t-body">{t('baro.slice.to')}<input type="date" className="core-input t-body" data-testid="period-to" min={lo} max={hi} value={b} onChange={(e) => setP([a, e.target.value])} /></label>
    </div>, document.body)}</span>;
}

/** 걸음 3-4 (§5): a pinned window's line — '📌 고정됨 · 설비 2 · 기간 …' (read only — let go to change it) · [풀기]. */
export function PinLine({ fence, unpin, tight }: { fence: Fence; unpin: () => void; tight?: boolean }) {
  const parts = [
    ...(fence.only?.eq?.length ? [t('baro.slice.n', { what: t('baro.slice.eq'), n: fence.only.eq.length })] : []),
    ...(fence.only?.model?.length ? [t('baro.slice.n', { what: t('baro.slice.model'), n: fence.only.model.length })] : []),
    ...(fence.period ? [t('baro.slice.periodOn', { a: fence.period[0] ? fence.period[0].slice(5, 10).replace('-', '/') : '…', b: fence.period[1] !== '~' ? fence.period[1].slice(5, 10).replace('-', '/') : '…' })] : []),
  ];
  return (
    <span className="core-chip t-body baro-slice-chip" data-testid="pin-line" data-on={1}>
      {t('baro.pin.on')}{!tight && ` · ${parts.length ? parts.join(' · ') : t('baro.pin.all')}`}
      <button type="button" className="core-link t-body" data-cmd="pin.off" style={{ marginLeft: 6 }} onClick={unpin}>{t('baro.pin.off')}</button>
    </span>
  );
}
