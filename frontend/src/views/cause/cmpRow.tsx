// 걸음 0 견줌줄 §0 ~ §2 (rc9 · step 2 · switch cardcmp): the card's bottom row — this group (equipment × model, bold frame, leftmost)
// beside at most six others (the same model's other equipments · the same equipment's other models), from the phenomenon map only
// (GET /eqview/cardcmp — nothing reckoned). One scale for the row (this group's). Orange frame = its kind differs (the server's
// `other`: sway — the period ratio outside T12's 'fixed' band · radius — the way differs). A click makes that group the one in view.
import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { CardCmp, CardCmpGroup } from '../../api';
import { useWinWords } from '../../lib/winStore';
import { PLATE_BL, PLATE_OR } from '../../lib/cardPlate';

const SW = 132, SH = 54; // (one small picture)

/** Sway: the row's x span = 3 × this group's period (12 ~ 400 layers) · y = ± 2 × its amplitude. */
export function swayScale(me: CardCmpGroup | null): { span: number; amp: number } | null {
  if (!me?.period || !me.amp) return null;
  return { span: Math.min(400, Math.max(12, 3 * me.period)), amp: 2 * me.amp };
}

/** One sine of `period` · `amp` over `span` layers in a w × h box (centre line h / 2) — clipped at the box (over → the caller marks ▶). */
export function sinePath(period: number, amp: number, span: number, yMax: number, w = SW, h = SH): { d: string; over: boolean } {
  const n = 160, pts: string[] = [];
  const k = (h / 2 - 3) / yMax;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * span, y = amp * Math.sin((2 * Math.PI * x) / period);
    pts.push(`${((i / n) * w).toFixed(1)},${(h / 2 - Math.max(-yMax, Math.min(yMax, y)) * k).toFixed(1)}`);
  }
  return { d: `M${pts.join('L')}`, over: amp > yMax };
}

/** Radius: one exaggeration for the row — the largest |dx| · |dy| is a quarter of the square (판 3's film rule). */
export function radiusGain(gs: CardCmpGroup[], side = 40): number {
  const m = Math.max(0, ...gs.flatMap((g) => [Math.abs(g.dx ?? 0), Math.abs(g.dy ?? 0)]));
  return m > 0 ? (side / 4) / m : 1;
}

export const wayArrow = (w: CardCmpGroup['way']) => (w === 'usual' ? '↖' : w === 'reverse' ? '↘' : '—');

const f1 = (v: number | null | undefined) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1));
const sg = (v: number | null | undefined) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${f1(Math.abs(v))}`);

export function CmpRow({ ph, eq, product, onPick, bare }: { ph: 'sway' | 'radius'; eq: string; product: string | null; onPick?: (eq: string, product: string) => void; bare?: boolean }) {
  const w = useWinWords();
  const [d, setD] = useState<CardCmp | null>(null);
  useEffect(() => {
    if (!eq || !product) return;
    let live = true;
    api.cardCmp(ph, eq, product).then((x) => { if (live) setD(x); }).catch(() => { if (live) setD(null); });
    return () => { live = false; };
  }, [ph, eq, product]);
  if (!d && eq && product) return null; // (asking)
  const title = w('baro.card.cmp.title', {}, '설비 · 모델끼리 견줌');
  if (!d || d.none || !d.me) { // (no model to ask with — a fixture's rolls carry none — said the same way) // (rc9 night 1217: no phenomenon map row for this group (a fixture · a new data set) — said, not an empty panel)
    return (
      <div data-testid={`cmp-${ph}`} data-none="1" className="small muted" style={{ marginTop: 8 }}>
        {!bare && <><b>{title}</b> · </>}{w('baro.card.cmp.none', {}, '견줄 묶음 없음 — 같은 모델 · 같은 설비에서 이 현상이 선 묶음이 없음')}
      </div>
    );
  }
  const all = [d.me, ...d.others];
  const sc = ph === 'sway' ? swayScale(d.me) : null, gain = ph === 'radius' ? radiusGain(all) : 1;
  const one = (g: CardCmpGroup, i: number) => {
    const mine = i === 0;
    const pic = ph === 'sway'
      ? (() => {
        if (!sc || !g.period || !g.amp) return <span className="small muted">—</span>;
        const s = sinePath(g.period, g.amp, sc.span, sc.amp);
        return (
          <svg width={SW} height={SH} data-over={s.over ? '1' : '0'}>
            <line x1={0} x2={SW} y1={SH / 2} y2={SH / 2} stroke="var(--line, rgba(127,127,127,0.35))" strokeDasharray="2 3" />
            <path d={s.d} fill="none" stroke={g.other ? PLATE_OR : 'currentColor'} strokeWidth={1.5} />
            {s.over && <text x={SW - 2} y={10} textAnchor="end" fontSize={10} fill={PLATE_OR}>▶</text>}
          </svg>
        );
      })()
      : (() => {
        const S = 40, o = 6, dx = (g.dx ?? 0) * gain, dy = (g.dy ?? 0) * gain;
        const box = (x0: number, ex: number, ey: number) => ( // (dotted = design · solid = the shape: grown orange · shrunk blue)
          <g>
            <rect x={x0} y={o} width={S} height={S} fill="none" stroke="var(--muted, #888)" strokeDasharray="2 2" />
            <rect x={x0 + S / 2 - (S + ex) / 2} y={o + S / 2 - (S + ey) / 2} width={Math.max(2, S + ex)} height={Math.max(2, S + ey)}
              fill={ex > 0 || ey > 0 ? PLATE_OR : PLATE_BL} fillOpacity={0.25} stroke="currentColor" />
          </g>
        );
        return (
          <svg width={SW} height={SH}>
            {box(4, dx, dy)}
            <text x={SW / 2} y={o + S / 2 + 5} textAnchor="middle" fontSize={16} fill={g.other ? PLATE_OR : 'currentColor'}>{wayArrow(g.way)}</text>
            {box(SW - S - 4, 0, 0)}
          </svg>
        );
      })();
    const num = ph === 'sway'
      ? w('baro.card.cmp.swayNum', { p: g.period == null ? '—' : String(Math.round(g.period)), a: f1(g.amp), k: g.n_hit, n: g.n_seen }, `주기 ${g.period == null ? '—' : Math.round(g.period)} 층 · ± ${f1(g.amp)} µm · 롤 ${g.n_hit} / ${g.n_seen}`)
      : w('baro.card.cmp.radiusNum', { dx: sg(g.dx), dy: sg(g.dy), k: g.n_hit, n: g.n_seen }, `가로 ${sg(g.dx)} · 세로 ${sg(g.dy)} µm · 롤 ${g.n_hit} / ${g.n_seen}`);
    return (
      <button key={`${g.eq}|${g.product}`} type="button" data-testid={`cmp-${ph}-g`} data-me={mine ? '1' : '0'} data-other={g.other ? '1' : '0'}
        disabled={mine || !onPick} onClick={() => onPick?.(g.eq, g.product)}
        style={{ display: 'grid', gap: 2, padding: 6, background: 'transparent', color: 'inherit', textAlign: 'left', cursor: mine || !onPick ? 'default' : 'pointer',
          border: `${mine ? 2 : 1}px solid ${g.other ? PLATE_OR : mine ? 'currentColor' : 'var(--line, rgba(127,127,127,0.35))'}`, borderRadius: 4 }}>
        <span className="small"><b>{g.eq}</b> · {g.product}</span>
        {pic}
        <span className="small muted">{num}</span>
      </button>
    );
  };
  return (
    <div data-testid={`cmp-${ph}`} style={{ marginTop: 8 }}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
        {!bare && <b>{title}</b>}
        {ph === 'radius' && <span className="small muted" data-testid="cmp-radius-gain">{w('baro.card.cmp.gain', { x: Math.round(gain * 10) / 10 }, `× ${Math.round(gain * 10) / 10}`)}</span>}
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>{all.map(one)}</div>
      <div className="small muted" style={{ marginTop: 4 }}>
        {ph === 'sway'
          ? w('baro.card.cmp.swayRead', {}, '같은 주기가 여러 설비에 = 모델(시트) 쪽 · 이 설비만 = 설비(가이드 · 롤러) 쪽 — 판정이 아니라 보는 법')
          : w('baro.card.cmp.radiusRead', {}, '같은 방향이 같은 모델의 여러 설비에 = 시트 · 감김 쪽 · 이 설비만 = 장력 · 설비 쪽 — 보는 법')}
      </div>
    </div>
  );
}

/** The model in view: the most common among the answer's rolls (the card is of one equipment; its rolls carry their model). */
export function modelOf(rolls: { model: string | null }[]): string | null {
  const n = new Map<string, number>();
  for (const r of rolls) if (r.model) n.set(r.model, (n.get(r.model) ?? 0) + 1);
  let best: string | null = null, k = 0;
  for (const [m, c] of n) if (c > k) { best = m; k = c; }
  return best;
}
