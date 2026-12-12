// rc7 만약 보기 M1 ⑦ (걸음 0 M1 §2-3): one bar now and with the camera turned back — the shape indices (the changed ones dark),
// the eight modes of the growth (g), the grade · margin · first drop · deciding camera. 180° keeps the grade (the rates see a move's
// size only): what changes is here. The bar: the span's first roll's middle bar at first · [bar 고르기] another of the span's.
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

type Cause = { status: string; layer?: number | null; camera?: string | null; axis?: string | null; lw?: string | null; main?: string | null; factors?: { key: string; um: number | null }[] };
type Side = { shape: Record<string, number | null> | null; pct?: Record<string, number> | null; modes: Record<'D' | 'g' | 'E', Record<string, number | null>> | null; cause?: Cause | null;
  grade: string | null; margin: number | null; drop: number | null; deciding: string | null };
type Ans = { uid: string; cam: string; turn: number; now?: Side; after?: Side; changed?: string[]; grade_changed?: boolean; left?: string };
const NOW = '#fb923c', ASSUMED = '#60a5fa';
const rgbOf = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const MODES = ['Tx', 'Ty', 'Sx', 'Sy', 'Ax', 'By', 'Kx', 'Ky'];
const f = (v: number | null | undefined, k = 2) => (v == null ? '—' : v.toFixed(k));
const ixName = (k: string) => { const m = MATRIX_METRIC[k] ?? k; const w = t(`baro.opt.margin.metric.${m}`); return w.startsWith('baro.') ? m : w; };

export function WhatifM1Bar({ root, cam, turn, bars }: { root: string; cam: number; turn: number; bars: { uid: string; roll: string }[] }) {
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
      <div data-testid={`whatif-m1bar-${which}-grade`}>{t('baro.wi.m1bar.grade', { g: s?.grade ?? '—', m: f(s?.margin, 1), drop: s?.drop ?? '—', cam: s?.deciding ?? '—' })}</div>
      <table className="small" style={{ marginTop: 4, borderCollapse: 'collapse', width: '100%' }}><tbody>
        {keys.map((k) => <tr key={k} data-key={k} data-changed={ch.has(k) ? 1 : 0} style={{ fontWeight: ch.has(k) ? 700 : 400, opacity: ch.has(k) ? 1 : 0.7 }}>
          <td style={{ padding: '2px 8px 2px 0', borderBottom: '1px solid var(--stroke-1)' }}>{ixName(k)}</td><td style={{ textAlign: 'right', padding: '2px 0', borderBottom: '1px solid var(--stroke-1)' }}>{f(s?.shape?.[k])}</td></tr>)}
      </tbody></table>
      {s?.cause?.status === 'ok' && <div className="small" data-testid={`whatif-m1bar-${which}-cause`} data-main={s.cause.main ?? ''} style={{ marginTop: 4 }}>
        {t('baro.wi.m1bar.cause', { layer: s.cause.layer ?? '—', cam: s.cause.camera ?? '—', ax: (s.cause.axis ?? '').toUpperCase(), main: (s.cause.main ?? '—').replace(/^f_/, '') })}
        <div style={{ color: 'var(--text-2)' }}>{(s.cause.factors ?? []).map((x) => `${x.key.replace(/^f_/, '')} ${x.um == null ? '—' : `${x.um >= 0 ? '+' : ''}${x.um.toFixed(1)}`}`).join(' · ')} µm</div></div>}
      {s?.modes && <div className="small" style={{ marginTop: 4, color: 'var(--text-2)' }} data-testid={`whatif-m1bar-${which}-modes`}>{t('baro.wi.m1bar.modes')} {MODES.map((m) => `${m} ${f(s.modes!.g[m], 2)}`).join(' · ')}</div>}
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
              <span style={{ color: 'var(--text-2)', fontSize: 13 }} data-testid={`whatif-m1bar-glyph-${which}-v`}>{(() => { const v = (which === 'now' ? a.now : a.after)?.shape?.[g.k]; return v == null ? '–' : (v as number).toFixed(2); })()}</span>{/* (S7-192 §3 e: the index's number — a change seen when the level stays) */}
            </div>);
          return (
            <div data-testid="whatif-m1bar-glyphs" style={{ minWidth: 280 }}>
              <b>{t('baro.wi.m1bar.shapeHead')}</b>
              <div className="row" style={{ gap: 16, alignItems: 'center', marginTop: 8 }}>{one(n0, 'now')}<span style={{ fontSize: 22, color: 'var(--text-2)' }}>→</span>{one(n1, 'after')}</div>
            </div>);
        })()}
        {three && det && <div data-testid="whatif-m1bar-3d" data-exag={three.exag} style={{ width: 280 }}>
          <div style={{ height: 260, position: 'relative' }}><Bar3D mini detail={three.assumed} before={det.layers} beforeColor={NOW} colorSpec={three.color} exaggeration={three.exag} glWords={(k, f) => { const x = t(k); return x === k ? f : x; }} /></div>
          <div className="small" data-testid="whatif-m1bar-3d-key" style={{ marginTop: 4, color: 'var(--text-2)' }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, background: NOW, marginRight: 4, verticalAlign: 'middle' }} />{t('baro.wi.m1bar.keyNow')}
            <span style={{ display: 'inline-block', width: 10, height: 10, background: ASSUMED, margin: '0 4px 0 10px', verticalAlign: 'middle' }} />{t('baro.wi.m1bar.keyAfter', { cam: a.cam, deg: turn })}
            <div>{t('baro.wi.m1bar.three', { cam: a.cam, deg: turn, x: three.exag })}</div></div>
        </div>}</div>}
    </div>);
}
