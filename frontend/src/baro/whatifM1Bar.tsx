// rc7 만약 보기 M1 ⑦ (걸음 0 M1 §2-3): one bar now and with the camera turned back — the shape indices (the changed ones dark),
// the eight modes of the growth (g), the grade · margin · first drop · deciding camera. 180° keeps the grade (the rates see a move's
// size only): what changes is here. The bar: the span's first roll's middle bar at first · [bar 고르기] another of the span's.
import { plateOn } from '../lib/cardPlate';
import { useEffect, useMemo, useState } from 'react';
import type { BarDetail } from '../api';
import { t } from '../core/terms';
import { colorValues, type RGB } from '../lib/colors';
import { autoExaggeration, maxDeviation } from '../lib/ruler';
import Bar3D from '../views/bar/Bar3D';
import { levelOf } from '../lib/glyphs';
import { glyphRow } from './barIndexBody';
import { Glyph } from './glyphs/Glyph';
import { useOldSettings } from './oldSettings';
import { MATRIX_METRIC } from './optCarry';
import { M1MarginLine, type MarginLine } from './m1MarginLine';
import { M1Factors, facName } from './m1Factors';
import { M1Modes } from './m1Modes';
import { flowOf } from './m1Flow';
import { M1Flow } from './m1FlowView';
import { TWIST, orangeCount, rollNames, sayFacts, sayGlue, sayParts } from './m1Say';

type Cause = { status: string; layer?: number | null; camera?: string | null; axis?: string | null; lw?: string | null; main?: string | null; factors?: { key: string; um: number | null }[]; len_um?: number | null };
type Side = { shape: Record<string, number | null> | null; pct?: Record<string, number> | null; modes: Record<'D' | 'g' | 'E', Record<string, number | null>> | null; cause?: Cause | null;
  grade: string | null; margin: number | null; drop: number | null; deciding: string | null; deciding_rates?: Record<string, number> | null };
type Ans = { uid: string; cam: string; turn: number; now?: Side; after?: Side; changed?: string[]; grade_changed?: boolean; left?: string; margin_line?: MarginLine };
const NOW = '#fb923c', ASSUMED = '#60a5fa';
const rgbOf = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const MODES = ['Tx', 'Ty', 'Sx', 'Sy', 'Ax', 'By', 'Kx', 'Ky'];
// (K3 · rc8: a value that rounds to zero is written 0 — never '-0.00')
const f = (v: number | null | undefined, k = 2) => (v == null ? '—' : (Math.abs(v) < 0.5 * 10 ** -k ? 0 : v).toFixed(k));
const ixName = (k: string) => { const m = MATRIX_METRIC[k] ?? k; const w = t(`baro.opt.margin.metric.${m}`); return w.startsWith('baro.') ? m : w; };

export function WhatifM1Bar({ root, cam, turn, bars, twistPct, twistRaw, allRolls }: { root: string; cam: number; turn: number; bars: { uid: string; roll: string }[];
  /** rc10 판 8 §2 (the matrix's own answer — /assume/bars): per bar the twist place now · assumed · and [twist0, twist1, tilt0, tilt1] */ twistPct?: Record<string, [number | null, number | null]> | null; twistRaw?: Record<string, (number | null)[]> | null; /** the matrix's row order */ allRolls?: string[] }) {
  // (the span's bars in their order · the first roll's middle one first)
  const first = useMemo(() => { const r0 = bars[0]?.roll; const of = bars.filter((b) => b.roll === r0); return of[Math.floor(of.length / 2)]?.uid ?? bars[0]?.uid ?? null; }, [bars]);
  const [uid, setUid] = useState<string | null>(first);
  useEffect(() => setUid(first), [first]);
  const [a, setA] = useState<Ans | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!uid) return;
    let live = true; setA(null); setErr(null);
    fetch(`/api/assume/bar-m1?dataset=${encodeURIComponent(root)}&uid=${encodeURIComponent(uid)}&cam=${cam}&turn=${turn}`)
      .then(async (r) => { const j = await r.json(); if (!live) return; if (r.ok) setA(j as Ans); else setErr(String(j.detail ?? r.status)); })
      .catch((e: unknown) => { if (live) setErr(String(e)); });
    return () => { live = false; };
  }, [root, uid, cam, turn]);
  // (3D [지금 | 가정] · NOTE_1205 §4-2: the bar with the camera turned back drawn solid, as it is now in faint rings)
  const [det, setDet] = useState<BarDetail | null>(null), [after, setAfter] = useState<Record<string, (number | null)[]> | null>(null);
  useEffect(() => {
    if (!uid) return;
    let live = true; setDet(null); setAfter(null);
    const q = `dataset=${encodeURIComponent(root)}&uid=${encodeURIComponent(uid)}`;
    void Promise.all([fetch(`/api/bar?${q}`).then((r) => (r.ok ? r.json() : null)), fetch(`/api/assume/bar-m1/d?${q}&cam=${cam}&turn=${turn}`).then((r) => (r.ok ? r.json() : null))])
      .then(([d, m]) => { if (!live) return; setDet(d as BarDetail | null); setAfter((m as { after?: Record<string, (number | null)[]> } | null)?.after ?? null); }).catch(() => {});
    return () => { live = false; };
  }, [root, uid, cam, turn]);
  const settings = useOldSettings(); // (the colours read the analysis settings — the 3D waits for them as the Bar 3D window does; the window threw before: 12/12 M1_3d)
  const three = useMemo(() => {
    if (!det || !after || settings.k !== 'ready') return null;
    const d = Object.fromEntries(Object.entries(after).map(([k, v]) => [k, v.map((x) => (x == null ? NaN : x))]));
    const assumed: BarDetail = { ...det, layers: { ...det.layers, d } };
    const exag = autoExaggeration(Math.max(maxDeviation(det.layers.d), maxDeviation(d)), 2 * det.nominal.a_um);
    // (S7-190 §2: the plate 8's meaning — now orange · assumed blue; the time colours mean nothing in this panel)
    const base = colorValues(assumed.layers, 't');
    return { assumed, exag, color: { ...base, rgb: assumed.layers.layer_idx.map(() => rgbOf(ASSUMED)) } };
  }, [det, after, settings.k]);
  if (!uid) return null;
  const ch = new Set(a?.changed ?? []);
  const keys = a?.now?.shape ? Object.keys(a.now.shape) : [];
  const col = (s: Side | undefined, which: 'now' | 'after') => (
    <div data-testid={`whatif-m1bar-${which}`} style={{ minWidth: 260 }}>
      <b>{which === 'now' ? t('baro.wi.m1bar.now') : t('baro.wi.m1bar.after', { cam: a?.cam ?? '', deg: turn })}</b>
      <div data-testid={`whatif-m1bar-${which}-grade`} data-deciding={s?.deciding ?? ''} data-rates={s?.deciding_rates ? JSON.stringify(s.deciding_rates) : ''}>{t('baro.wi.m1bar.grade', { g: s?.grade ?? '—', m: f(s?.margin, 1), drop: s?.drop ?? '—', cam: s?.deciding ?? '—' })}</div>
      <table className="small" style={{ marginTop: 4, borderCollapse: 'collapse', width: '100%' }}><tbody>
        {keys.map((k) => <tr key={k} data-key={k} data-changed={ch.has(k) ? 1 : 0} style={{ fontWeight: ch.has(k) ? 700 : 400, opacity: ch.has(k) ? 1 : 0.7 }}>
          <td style={{ padding: '2px 8px 2px 0', borderBottom: '1px solid var(--stroke-1)' }}>{ixName(k)}</td><td style={{ textAlign: 'right', padding: '2px 0', borderBottom: '1px solid var(--stroke-1)' }}>{f(s?.shape?.[k])}</td></tr>)}
      </tbody></table>
      {s?.cause?.status === 'ok' && <details className="small" data-testid={`whatif-m1bar-${which}-cause`} data-main={s.cause.main ?? ''} style={{ marginTop: 4 }}>{/* (rc10 #1 · U-187: the overlaid factor waterfall below already draws it — the words folded under '자세히') */}
        <summary style={{ cursor: 'pointer', color: 'var(--text-2)' }}>{t('baro.dbs.detail')}</summary>
        {t('baro.wi.m1bar.cause', { layer: s.cause.layer ?? '—', cam: s.cause.camera ?? '—', ax: (s.cause.axis ?? '').toUpperCase(), main: (s.cause.main ? facName(s.cause.main) : '—') })}
        <div style={{ color: 'var(--text-2)' }}>{(s.cause.factors ?? []).map((x) => `${facName(x.key)} ${x.um == null ? '—' : `${x.um >= 0 ? '+' : ''}${x.um.toFixed(1)}`}`).join(' · ')} µm</div></details>}
    </div>);
  return (
    <div data-testid="whatif-m1bar" data-uid={uid} data-changed={a?.changed?.length ?? ''} /* (the window's own colours — a 'panel' is light in the dark theme) */
      style={{ marginTop: 8, padding: 8, border: '1px solid var(--stroke-2)', borderRadius: 6, color: 'var(--text-1)' }}>
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b>{t('baro.wi.m1bar.head')}</b>
        <select className="core-input t-body" data-testid="whatif-m1bar-pick" value={uid} onChange={(e) => setUid(e.target.value)}>
          {bars.slice(0, 300).map((b) => <option key={b.uid} value={b.uid}>{b.uid.split('|').slice(2, 4).join(' · ')}</option>)}
        </select>
        {a && !a.left && <span data-testid="whatif-m1bar-say" style={{ color: 'var(--text-2)' }}>{a.grade_changed ? t('baro.wi.m1bar.gradeMoved') : t('baro.wi.m1bar.gradeSame', { n: a.changed?.length ?? 0 })}</span>}
      </div>
      {err && <div className="muted" data-testid="whatif-m1bar-err">{err}</div>}
      {a?.left && <div className="muted" data-testid="whatif-m1bar-left">{t('baro.wi.m1bar.left', { why: a.left })}</div>}
      {a && !a.left && <div className="row" style={{ gap: 24, alignItems: 'flex-start', flexWrap: 'wrap', marginTop: 6 }}>{col(a.now, 'now')}{col(a.after, 'after')}
        {(() => { // (S7-190b ① 판 8 'bar 의 형상 — 지금 → 가정': each side's biggest shape index (its place among the data set's bars) as its glyph)
          const top = (sd: Side | undefined) => glyphRow(Object.entries(sd?.shape ?? {}).filter(([, v]) => v != null).map(([key, value]) => ({ key, value: value as number, pct: sd?.pct?.[key] ?? null })))[0];
          const n0 = top(a.now), n1 = top(a.after);
          if (!n0 || !n1) return null;
          const one = (g: NonNullable<typeof n0>, which: 'now' | 'after') => (
            <div data-testid={`whatif-m1bar-glyph-${which}`} data-k={g.k} data-pct={g.pct ?? ''} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, color: which === 'now' ? NOW : ASSUMED }}>
              <Glyph set="solid" k={g.k} size={96} pct={g.pct} sign={g.sign} gauge={[2, 3, 4][levelOf(g.pct) - 1]} />
              <b style={{ color: 'var(--text-1)', fontSize: 16 }}>{t(`baro.glyph.solid.${g.k}`)}</b>
              <span style={{ color: 'var(--text-2)', fontSize: 14 }}>{t(`baro.wi.m1bar.lv${levelOf(g.pct)}`)}</span>
              <span style={{ color: 'var(--text-2)', fontSize: 13 }} data-testid={`whatif-m1bar-glyph-${which}-v`}>{(() => { const sd = which === 'now' ? a.now : a.after; // (the index behind the glyph: the side's entries that make this glyph — the highest place, as glyphRow takes)
                const es = Object.entries(sd?.shape ?? {}).filter(([key, v]) => v != null && glyphRow([{ key, value: v as number, pct: sd?.pct?.[key] ?? null }])[0]?.k === g.k).sort((p, q) => (sd?.pct?.[q[0]] ?? -1) - (sd?.pct?.[p[0]] ?? -1));
                return es.length ? f(es[0][1] as number) : '–'; })()}</span>{/* (S7-192 §3 e: the index's number — a change seen when the level stays) */}
            </div>);
          return (
            <div data-testid="whatif-m1bar-glyphs" style={{ minWidth: 280 }}>
              <b>{t('baro.wi.m1bar.shapeHead')}</b>
              <div className="row" style={{ gap: 16, alignItems: 'center', marginTop: 8 }}>{one(n0, 'now')}<span style={{ fontSize: 22, color: 'var(--text-2)' }}>→</span>{one(n1, 'after')}</div>
            </div>);
        })()}
        {three && det && plateOn('m1top') && (() => { // (S7-193a C · 판 8 '위에서 본 bar — 층이 쌓이며 모서리가 가는 쪽 · 지금 → 가정': each corner's arrow = its last five layers' middle
          //  in the datum view (the start ≈ 0) · now and assumed on one scale · the corner that changes most orange — read from the two answers only)
          const C = ['l1', 'l2', 'l3', 'l4'] as const, POS: Record<string, [number, number]> = { l1: [0, 0], l2: [1, 0], l3: [1, 1], l4: [0, 1] }; // (TL · TR · BR · BL)
          const tail = (v: number[] | undefined) => { const xs = (v ?? []).filter(Number.isFinite).slice(-5).sort((p, q) => p - q); return xs.length ? xs[xs.length >> 1] : 0; };
          const mv = (d: Record<string, number[]>) => Object.fromEntries(C.map((c) => [c, [tail(d[`${c}_x`]), tail(d[`${c}_y`])] as [number, number]]));
          const m0 = mv(det.layers.d as unknown as Record<string, number[]>), m1 = mv(three.assumed.layers.d as unknown as Record<string, number[]>);
          const big = Math.max(1e-9, ...C.flatMap((c) => [Math.hypot(...m0[c]), Math.hypot(...m1[c])])), S = 34 / big;
          const hot = C.reduce((m, c) => (Math.hypot(m0[c][0] - m1[c][0], m0[c][1] - m1[c][1]) > Math.hypot(m0[m][0] - m1[m][0], m0[m][1] - m1[m][1]) ? c : m), C[0]);
          const box = (m: Record<string, [number, number]>, ox: number, colour: string) => (<g>
            <rect x={ox + 30} y={30} width={110} height={80} fill="none" stroke="currentColor" strokeOpacity={0.4} strokeDasharray="4 3" />
            {C.map((c) => { const [i, j] = POS[c], x = ox + 30 + i * 110, y = 30 + j * 80, [dx, dy] = m[c], L = Math.hypot(dx, dy) * S, ux = L ? (dx * S) / L : 0, uy = L ? (-dy * S) / L : 0, ex = x + dx * S, ey = y - dy * S, col = c === hot ? '#fb923c' : colour;
              return <g key={c} data-testid="whatif-m1bar-top-corner" data-c={c} data-hot={c === hot ? 1 : 0}><circle cx={x} cy={y} r={4} fill="none" stroke={col} strokeWidth={1.6} />
                {L >= 3 && <><line x1={x} y1={y} x2={ex - ux * 5} y2={ey - uy * 5} stroke={col} strokeWidth={2} /><polygon points={`${ex},${ey} ${ex - ux * 6 - uy * 3.5},${ey - uy * 6 + ux * 3.5} ${ex - ux * 6 + uy * 3.5},${ey - uy * 6 - ux * 3.5}`} fill={col} /></>}</g>; })}
          </g>);
          return (<div data-testid="whatif-m1bar-top" style={{ minWidth: 390 }}>
            <div><b>{t('baro.wi.m1bar.topHead')}</b></div>
            <svg viewBox="0 0 390 150" width={390} height={150} role="img" aria-label={t('baro.wi.m1bar.topHead')} style={{ display: 'block', marginTop: 6 }}>
              {box(m0, 0, 'currentColor')}<text x={195} y={74} fontSize={18} textAnchor="middle" fill="currentColor" fillOpacity={0.6}>→</text>{box(m1, 210, ASSUMED)}
              <text x={85} y={144} fontSize={12} textAnchor="middle" fill="currentColor">{t('baro.wi.m1bar.keyNow')}</text>
              <text x={295} y={144} fontSize={12} textAnchor="middle" fill={ASSUMED}>{t('baro.wi.m1bar.keyAfter', { cam: a.cam, deg: turn })}</text>
            </svg>
            <div className="small" style={{ color: 'var(--text-2)' }}>{t('baro.wi.m1bar.topFoot')}</div>
          </div>); })()}
        {(a.now?.modes || a.after?.modes) && <M1Modes keys={MODES} now={a.now?.modes?.g ?? undefined} after={a.after?.modes?.g ?? undefined} colNow={NOW} colAfter={ASSUMED} />}{/* (rc10 #2: the growth modes as bars) */}
        {a.margin_line && a.margin_line.z.length > 1 && <M1MarginLine m={a.margin_line} drop0={a.now?.drop ?? null} drop1={a.after?.drop ?? null} />}{/* (걸음 0 판 8 §2) */}
        {a.now?.cause?.status === 'ok' && a.after?.cause?.status === 'ok' && <M1Factors now={{ ...a.now.cause, margin: a.now.margin }} after={{ ...a.after.cause, margin: a.after.margin }} />}{/* (걸음 0 판 8 §4) */}
        {three && det && <div data-testid="whatif-m1bar-3d" data-exag={three.exag} style={{ width: 280 }}>
          <div style={{ height: 260, position: 'relative' }}><Bar3D mini detail={three.assumed} before={det.layers} beforeColor={NOW} colorSpec={three.color} exaggeration={three.exag} glWords={(k, f) => { const x = t(k); return x === k ? f : x; }} /></div>
          <div className="small" data-testid="whatif-m1bar-3d-key" style={{ marginTop: 4, color: 'var(--text-2)' }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, background: NOW, marginRight: 4, verticalAlign: 'middle' }} />{t('baro.wi.m1bar.keyNow')}
            <span style={{ display: 'inline-block', width: 10, height: 10, background: ASSUMED, margin: '0 4px 0 10px', verticalAlign: 'middle' }} />{t('baro.wi.m1bar.keyAfter', { cam: a.cam, deg: turn })}
            <div>{t('baro.wi.m1bar.three', { cam: a.cam, deg: turn, x: three.exag })}</div></div>
        </div>}</div>}
      {a && !a.left && (() => { // (rc10 판 8 §2-1: '함께 달라지는 것' — the span's bars along the rolls, the matrix's own twist · tilt now / assumed)
        const fl = flowOf(bars, twistRaw, allRolls ?? []);
        return fl ? <M1Flow flow={fl} allRolls={allRolls ?? []} /> : null;
      })()}
      {a && !a.left && (() => { // (rc10 판 8 §2-2: '현장이 읽는 한 줄' — the answers on the screen only · '판정이 아니라 가정' last)
        const span = [...new Set(bars.map((b) => String(b.roll)))];
        const band = orangeCount(bars.map((b) => b.uid), twistPct), rolls = rollNames(span, allRolls ?? span);
        const x = sayFacts(a.now, a.after, band, rolls), parts = sayParts(x, a.cam, turn, t, (k) => (k === TWIST ? t('baro.wi7.m4.twist') : ixName(k)));
        return <div data-testid="whatif-m1bar-say-line" data-grade-moved={x.gradeMoved ? 1 : 0} data-g0={x.g0} data-g1={x.g1} data-m0={x.m0 ?? ''} data-m1={x.m1 ?? ''}
          data-v0={x.ix?.v0 ?? ''} data-v1={x.ix?.v1 ?? ''} data-band-n={x.band?.n ?? ''} data-band-m={x.band?.m ?? ''} data-rolls={x.band?.rolls ?? ''}
          style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--stroke-1)', fontSize: 15, lineHeight: 1.5, color: 'var(--text-1)' }}>
          {parts.map((q, i) => <span key={q.k} data-k={q.k}>{sayGlue(q.k, i)}{q.strong ? <b>{q.text}</b> : q.text}</span>)}</div>;
      })()}
    </div>);
}
