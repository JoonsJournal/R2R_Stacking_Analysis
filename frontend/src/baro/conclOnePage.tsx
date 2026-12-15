// rc8 S8-2a · 판 11 (시안 S7b G11_Concl): 결론 한 장 — behind the switch '결론 한 장' (off at first). Head (the main factor's picture
// letter · 'Bar n · 결론' · the roll and the bar's place · the grade change · the margin's largest group · the largest 'n times the
// usual') → the grade chain band (a cell a layer, its colour the grade then · dummy layers hatched · the recurring events above ·
// the largest trend segment below) → three panels (against the usual · the groups that used the margin · the place in the roll)
// → the explanation chain (as now) → trust chips · Markdown · [자세히 ▸]. Every number from the answers this window already
// asks (the bar's results bundle · its context · the roll's bars) — the conclusion's sentences are not cut; nothing reckoned.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BarContext, BarResults, ConclusionFragment } from '../api';
import { t } from '../core/terms';
import { gradeColor, type Grade } from '../lib/grade';
import { PLATE_BL, PLATE_OR } from '../lib/cardPlate';
import { PlatePanel } from '../views/cause/platePanel';
import './g11.css';
import { saveMarkdown, localDay } from '../lib/diagMarkdown';
import { Lshort } from '../lib/labels';
import { GLYPH_KEYS } from '../lib/glyphs';
import { Glyph } from './glyphs/Glyph';

const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
const GROUP_COLOUR: Record<string, string> = { group_trend: PLATE_OR, group_jitter: PLATE_BL, group_datum: 'rgba(148,163,184,0.85)' }; // (판 11: 형상·추세 주황 · 흔들림 파랑 · 그 밖 회색)
const HATCH = 'rgba(154,160,166,0.35)';
const GROUP_WORD: Record<string, string> = { group_trend: 'baro.g11.grp.trend', group_jitter: 'baro.g11.grp.jitter', group_datum: 'baro.g11.grp.datum' };
const groupName = (k: string) => (GROUP_WORD[k] ? t(GROUP_WORD[k]) : k);
/** S8-4 C-4: a ratio over 10 (the usual near 0) is said as '10 배 넘음 · 위 n %' — the exact number in the tooltip */
const ratioWord = (r: number | null | undefined, pct: number | null | undefined) => (r == null ? '' : r > 10 ? t('baro.g11.over10', { p: Math.max(0, Math.round(100 - (pct ?? 100))) }) : `${r.toFixed(1)} ${t('baro.g11.times')}`);
const nameOf = (k: string | null | undefined): string => { if (!k) return '–'; const a = Lshort(k); return a !== k ? a : Lshort(k.replace(/^f_/, '')); };

export type RollBar = { uid: string; label: string; grade: string | null };

export function ConclOnePage({ uid, res, ctx, rollBars, fragments, dummy, chain, engineN, onOld, onLayer }: {
  uid: string; res: BarResults | null; ctx: BarContext | null; rollBars: RollBar[] | null; fragments: ConclusionFragment[];
  /** the bar's dummy layers at the start (hatched) */ dummy: number; /** the explanation chain as now (ChainPanel) */ chain: ReactNode;
  /** fragments that rest on the engine's own criteria (U-140) */ engineN: number; onOld: () => void; /** a layer pressed (the band's) */ onLayer?: (layer: number) => void;
}) {
  const label = res?.label ?? uid;
  // (the band drawn at the panel's own width — its words keep their size at 1920 · 1366)
  const bandBox = useRef<HTMLDivElement>(null);
  const [bw, setBw] = useState(1000);
  useEffect(() => { const el = bandBox.current; if (!el) return; const ro = new ResizeObserver(() => setBw(Math.max(400, Math.round(el.clientWidth)))); ro.observe(el); return () => ro.disconnect(); }, []);
  const keys = res?.context_keys;
  // (grades per layer — the DB's, else ours (1 ~ 5))
  const L = res?.layers;
  const letter = (v: unknown): string | null => { if (v == null || v === '') return null; const x = String(v); if (/^[A-E]$/.test(x)) return x; const k = Number(x); return Number.isFinite(k) && k >= 1 && k <= 5 ? LETTERS[k - 1] : null; }; // (the store keeps 1 ~ 5)
  const grades: (string | null)[] = L ? L.layer_idx.map((_, i) => letter(L.grade?.[i]) ?? letter(L.grade_calc?.[i])) : [];
  const fin0 = letter(res?.grade.final);
  const hasGrade = fin0 != null && grades.some((g) => g != null); // (no final grade (file data): no grade — the per-layer column is not a grade history then)
  const changes = res?.grade.changes ?? [];
  const last = changes.length ? changes[changes.length - 1] : null;
  const fin = fin0;
  // (the margin's groups — their shares of the sum, the largest first)
  const groups = Object.entries(res?.cause.groups ?? {}).filter(([, v]) => Number.isFinite(v) && v > 0).sort((a, b) => b[1] - a[1]);
  const gSum = groups.reduce((a, [, v]) => a + v, 0);
  const pctOf = (v: number) => (gSum > 0 ? Math.round((100 * v) / gSum) : 0);
  // (against the usual: the three largest ratios — '2 배 넘음' orange)
  const base = Object.entries(ctx?.baseline ?? {}).map(([k, b]) => ({ k, ...b })).filter((b) => b.ratio != null).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0)).slice(0, 3);
  const top = base[0] && (base[0].ratio ?? 0) > 2 ? base[0] : null;
  const n = grades.length;
  // (the band: a recurring event above · the largest trend segment below)
  const seg = [...(res?.segments ?? [])].sort((a, b) => Math.abs(b.delta_um) - Math.abs(a.delta_um))[0] ?? null;
  const rec = (ctx?.recurring ?? []).slice().sort((a, b) => b.n_bars - a.n_bars)[0] ?? null;
  const head = (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}><div className="row" style={{ gap: 26, alignItems: 'center', flexWrap: 'wrap', flex: 1, minWidth: 0 }} data-testid="g11-head">
      {(() => { const k = res?.indices.shape_label; return k && GLYPH_KEYS.solid.includes(k) ? <span style={{ display: 'inline-flex', color: PLATE_OR }} data-testid="g11-glyph" data-k={k}><Glyph set="solid" k={k} size={40} level={2} title={false} /></span> : null; })()}
      <b style={{ fontSize: 24 }} data-testid="g11-title">{t('baro.g11.title', { bar: label })}</b>
      {keys && <span className="chip warn" data-testid="g11-chip">{t('baro.g11.chip', { roll: String(keys.roll_id).split('@')[0], k: keys.position, n: keys.n_in_roll })}</span>}
      <div><b style={{ fontSize: 24 }} data-testid="g11-grade">{!hasGrade ? t('baro.g11.noGrade') : last ? `${last.from ?? '–'} → ${last.to ?? '–'}` : t('baro.g11.sameGrade', { g: fin ?? '–' })}</b>
        <div className="small muted">{!hasGrade ? t('baro.g11.noGradeSub') : last ? t('baro.g11.gradeSub', { layer: last.layer }) : t('baro.g11.gradeSub0')}</div></div>
      {groups.length > 0 && <div><b style={{ fontSize: 24 }} data-testid="g11-group">{`${groupName(groups[0][0])} ${pctOf(groups[0][1])} %`}</b><div className="small muted">{t('baro.g11.groupSub')}</div></div>}
      {top && <div title={`${top.name} ${(top.ratio ?? 0).toFixed(1)} ${t('baro.g11.times')}`}><b style={{ fontSize: 24, color: PLATE_OR }} data-testid="g11-usual">{`${top.name} ${(top.ratio ?? 0) > 10 ? t('baro.g11.over10short') : ratioWord(top.ratio, top.percentile)}`}</b><div className="small muted">{(top.ratio ?? 0) > 10 ? t('baro.g11.usualSubTop', { p: Math.max(0, Math.round(100 - top.percentile)) }) : t('baro.g11.usualSub')}</div></div>}
    </div>
      <span style={{ flex: '0 0 auto' }} data-png-skip><button type="button" className="core-btn t-body" data-testid="g11-old" onClick={onOld}>{t('baro.g11.old')}</button></span>{/* (S8-4 C-6: at the head's end always) */}
    </div>);
  const W = bw, H = 120, X0 = 20, X1 = W - 20, step = n ? (X1 - X0) / n : 0, Xl = (i: number) => X0 + i * step;
  const idxOf = (layer: number) => (L ? Math.max(0, L.layer_idx.indexOf(layer)) : 0);
  const band = (
    <PlatePanel testid="g11-band" title={t('baro.g11.bandT')}><div ref={bandBox}>
      {hasGrade ? <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="xMinYMid meet" data-testid="g11-band-svg" data-n={n} role="img" aria-label={t('baro.g11.bandT')}>
        {grades.map((g, i) => <rect key={i} x={Xl(i)} y={40} width={Math.max(0.5, step + 0.3)} height={22} fill={i < dummy ? HATCH : g ? gradeColor(g as Grade) : 'rgba(154,160,166,0.2)'} />)}
        {(() => { const runs: { g: string; a: number; b: number }[] = []; grades.forEach((g, i) => { if (i < dummy || !g) return; const r = runs[runs.length - 1]; if (r && r.g === g && r.b === i - 1) r.b = i; else runs.push({ g, a: i, b: i }); });
          return runs.filter((r) => (r.b - r.a + 1) * step > 24).map((r) => <text key={r.a} data-testid="g11-band-letter" x={Xl(r.a) + ((r.b - r.a + 1) * step) / 2} y={56} fontSize={13} fontWeight={700} textAnchor="middle" fill="#111827">{r.g}</text>); })()}{/* (S8-3 C-1: the grade's letter in its run) */}
        {last && <g data-testid="g11-band-change"><line x1={Xl(idxOf(last.layer))} x2={Xl(idxOf(last.layer))} y1={30} y2={70} stroke="currentColor" strokeWidth={2} />
          <text x={Xl(idxOf(last.layer))} y={24} fontSize={13} textAnchor="middle" fill="currentColor" fontWeight={700} style={{ cursor: onLayer ? 'pointer' : undefined }} onClick={() => onLayer?.(last.layer)}>{t('baro.g11.changeAt', { layer: last.layer, from: letter(last.from) ?? '–', to: letter(last.to) ?? '–' })}</text></g>}
        {rec && <g data-testid="g11-band-rec"><path d={`M${Xl(idxOf(rec.layer)) - 6} 32 L${Xl(idxOf(rec.layer)) + 6} 32 L${Xl(idxOf(rec.layer))} 38 Z`} fill={PLATE_OR} />
          <text x={Xl(idxOf(rec.layer))} y={14} fontSize={12} textAnchor="middle" fill={PLATE_OR}>{t('baro.g11.recAt', { layer: rec.layer, n: rec.n_bars })}</text></g>}
        {seg && <g data-testid="g11-band-seg"><path d={`M${Xl(idxOf(seg.k_start))} 72 L${Xl(idxOf(seg.k_start))} 78 L${Xl(idxOf(seg.k_end))} 78 L${Xl(idxOf(seg.k_end))} 72`} fill="none" stroke={PLATE_BL} strokeWidth={2} strokeDasharray={seg.class === 'weak' ? '4 3' : undefined} />
          <text x={(Xl(idxOf(seg.k_start)) + Xl(idxOf(seg.k_end))) / 2} y={94} fontSize={12} textAnchor="middle" fill={PLATE_BL}>{t('baro.g11.segAt', { m: nameOf(seg.metric), a: seg.k_start, b: seg.k_end, d: seg.delta_um >= 0 ? '▲' : '▼' })}</text></g>}
        {dummy > 0 && <text x={X0} y={112} fontSize={11} fill="currentColor" opacity={0.7}>{t('baro.g11.dummy', { n: dummy })}</text>}
        <text x={X1} y={112} fontSize={11} textAnchor="end" fill="currentColor" opacity={0.7}>{t('baro.g11.top', { n: L?.layer_idx[n - 1] ?? n })}</text>
      </svg> : <div className="small muted" data-testid="g11-band-none">{t('baro.g11.bandNone')}</div>}
    </div></PlatePanel>);
  const usual = (
    <PlatePanel testid="g11-usual-p" title={t('baro.g11.usualT')} foot={t('baro.g11.usualFoot', { n: engineN })} legend={<>
      <span className="row" style={{ gap: 4, alignItems: 'center' }}><svg width={22} height={12} aria-hidden="true"><rect x={1} y={1} width={20} height={10} rx={3} fill="rgba(148,163,184,0.35)" /></svg>{t('baro.g11.lgBand')}</span>
      <span className="row" style={{ gap: 4, alignItems: 'center' }}><svg width={6} height={14} aria-hidden="true"><line x1={3} x2={3} y1={0} y2={14} stroke="currentColor" strokeWidth={2} /></svg>{t('baro.g11.lgMed')}</span>
      <span className="row" style={{ gap: 4, alignItems: 'center' }}><svg width={12} height={12} aria-hidden="true"><circle cx={6} cy={6} r={5} fill="#fb923c" /></svg>{t('baro.g11.lgOver')}</span>
      <span>{t('baro.g11.lgEngine', { n: engineN })}</span></>}>
      {base.length ? <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {base.map((b) => { const lo = Math.min(b.q1, b.value, b.median), hi = Math.max(b.q3, b.value, b.median), sp = hi - lo || 1, P = (v: number) => 6 + ((v - lo) / sp) * 248, big = (b.ratio ?? 0) > 2;
          return <div key={b.k} className="row" style={{ gap: 8, alignItems: 'center' }} data-testid="g11-usual-row" data-ratio={b.ratio ?? ''}>
            <div style={{ width: 92 }}><div>{b.name}</div><div className="small muted">{b.unit}</div></div>
            <svg width={300} height={30} viewBox="0 0 300 30" aria-hidden="true">
              <line x1={6} x2={254} y1={18} y2={18} stroke="currentColor" strokeOpacity={0.25} />
              <rect x={P(b.q1)} y={12} width={Math.max(2, P(b.q3) - P(b.q1))} height={12} rx={3} fill="rgba(148,163,184,0.35)" />
              <line x1={P(b.median)} x2={P(b.median)} y1={10} y2={26} stroke="currentColor" strokeWidth={2} />
              <title>{b.ratio != null ? `${b.ratio.toFixed(1)} ${t('baro.g11.times')} · ${Math.round(b.percentile)} %` : ''}</title>
              <circle cx={P(b.value)} cy={18} r={6} fill={b.few ? 'none' : big ? PLATE_OR : 'rgba(226,232,240,0.9)'} stroke={big ? PLATE_OR : 'currentColor'} strokeWidth={1.5} />
              <text x={P(b.value) > 200 ? P(b.value) - 10 : P(b.value) + 10} y={10} fontSize={11} textAnchor={P(b.value) > 200 ? 'end' : 'start'} fill={big ? PLATE_OR : 'currentColor'}>{ratioWord(b.ratio, b.percentile)}{b.few ? ` · ${t('baro.g11.few')}` : ''}</text>
            </svg></div>; })}
      </div> : <div className="small muted">{t('baro.g11.usualNone')}</div>}
    </PlatePanel>);
  const used = (
    <PlatePanel testid="g11-used" title={fin && last ? t('baro.g11.usedT', { g: fin }) : fin ? t('baro.g11.usedTmost') : t('baro.g11.usedT0')}>
      {groups.length ? <>
        <div style={{ display: 'flex' }} data-testid="g11-groups">{/* (S8-3 C-2: a name under its own piece · narrow ones in the line below) */}
          {groups.map(([k, v], j) => <div key={k} style={{ flex: `${Math.max(2, pctOf(v))} 0 0`, minWidth: 0 }}>
            <div data-testid="g11-group-seg" data-key={k} title={`${groupName(k)} ${pctOf(v)} %`} style={{ height: 30, background: GROUP_COLOUR[k] ?? 'rgba(100,116,139,0.6)', color: '#111827', fontWeight: 700, fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: j === 0 ? '4px 0 0 4px' : j === groups.length - 1 ? '0 4px 4px 0' : 0 }}>{pctOf(v) >= 8 ? `${pctOf(v)} %` : ''}</div>
            {pctOf(v) >= 15 && <div className="small" style={{ textAlign: 'center', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{groupName(k)}</div>}
          </div>)}
        </div>
        {groups.some(([, v]) => pctOf(v) < 15) && <div className="row small" style={{ gap: 12, marginTop: 4, flexWrap: 'wrap' }}>{groups.filter(([, v]) => pctOf(v) < 15).map(([k, v]) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: GROUP_COLOUR[k] ?? 'rgba(100,116,139,0.6)' }} />{`${groupName(k)} ${pctOf(v)} %`}</span>)}</div>}
      </> : <div className="small muted">{t('baro.g11.usedNone')}</div>}
      {res?.cause.main_factor && <div style={{ marginTop: 10 }} data-testid="g11-main"><b>{t('baro.g11.main', { f: nameOf(res.cause.main_factor) })}</b>
        {ctx?.equipment?.some((e) => e.index === res.cause.main_factor || e.index === `f_${res.cause.main_factor}`) && <div className="small muted">{t('baro.g11.mainEq')}</div>}</div>}
      {res?.grade.decisive_point && <div style={{ marginTop: 6 }} className="small" data-testid="g11-cam">{t('baro.g11.cam', { c: res.grade.decisive_point })}</div>}
    </PlatePanel>);
  const place = (
    <PlatePanel testid="g11-place" title={t('baro.g11.placeT')} foot={t('baro.g11.placeFoot')}>
      {rollBars && rollBars.length > 1 ? (() => { const m = rollBars.length, per = m > 30 ? Math.ceil(m / 2) : m, gap = 16, RW = per * gap + 20, RH = m > per ? 92 : 60, at = rollBars.findIndex((b) => b.uid === uid);
        const pos = (i: number) => ({ x: 12 + (i % per) * gap, y: 30 + Math.floor(i / per) * 34 }); // (S8-3 C-3: 10 px dots · two rows over 30)
        const stopAt = ctx?.stop?.position != null && (ctx.stop.restarted || (ctx.stop.pause_before_min ?? 0) > 0) ? ctx.stop.position - 1 : null, chAt = ctx?.change?.position != null && (ctx.change.hits ?? []).length > 0 ? ctx.change.position - 1 : null;
        return <>
          <svg viewBox={`0 0 ${RW} ${RH}`} width={RW} style={{ maxWidth: '100%' }} data-testid="g11-roll" data-n={m} data-at={at} role="img" aria-label={t('baro.g11.placeT')}>
            {chAt != null && chAt >= 0 && <><line x1={pos(chAt).x - gap / 2} x2={pos(chAt).x - gap / 2} y1={pos(chAt).y - 16} y2={pos(chAt).y + 14} stroke={PLATE_BL} strokeDasharray="3 3" /><text x={pos(chAt).x - gap / 2} y={pos(chAt).y - 19} fontSize={10} textAnchor="middle" fill={PLATE_BL}>{t('baro.g11.change')}</text></>}
            {rollBars.map((b, i) => <circle key={b.uid} cx={pos(i).x} cy={pos(i).y} r={5} fill={b.grade ? gradeColor(b.grade as Grade) : 'rgba(154,160,166,0.4)'}><title>{`${b.label} · ${b.grade ?? '–'}`}</title></circle>)}
            {at >= 0 && <circle cx={pos(at).x} cy={pos(at).y} r={8} fill="none" stroke="currentColor" strokeWidth={2} data-testid="g11-roll-this"><title>{rollBars[at].label}</title></circle>}
            {stopAt != null && stopAt >= 0 && <text x={pos(stopAt).x} y={pos(stopAt).y + 20} fontSize={10} textAnchor="middle" fill="currentColor" opacity={0.85}>{t('baro.g11.stop', { m: Math.round(ctx?.stop?.pause_before_min ?? 0) })}</text>}
          </svg>
          {stopAt == null && chAt == null && <div className="small muted" data-testid="g11-roll-calm" style={{ marginTop: 4 }}>{t('baro.g11.calm')}</div>}
        </>; })() : <div className="small muted">{t('baro.g11.placeNone')}</div>}
    </PlatePanel>);
  const md = () => saveMarkdown([`# ${label} · 결론`, '', ...fragments.map((f) => `- ${f.text}`)].join('\n'), `결론_${label}_${localDay()}.md`);
  return (
    <div className="panel" data-testid="g11" data-uid={uid} style={{ padding: 16 }}>
      {head}{band}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 12 }}>{usual}{used}{place}</div>
      <div className="g11-chain" style={{ marginTop: 12 }} data-testid="g11-chain">{chain}</div>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }} data-testid="g11-foot">
        <b>{t('baro.g11.trust')}</b>
        {(ctx?.flags ?? []).map((f) => <span key={f.key} className={`chip${f.tone === 'warn' ? ' warn' : ''}`} data-testid="g11-flag" title={`${f.why} — ${f.affects}`}>{f.text}</span>)}
        {engineN > 0 && <span className="chip" data-testid="g11-engine">{t('baro.g11.engineN', { n: engineN })}</span>}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }} data-png-skip>
          <button type="button" className="core-btn t-body" data-testid="g11-md" onClick={md}>{t('baro.dg.md')}</button>
          <button type="button" className="core-btn t-body" onClick={onOld}>{t('baro.g11.old')}</button>
        </span>
      </div>
      <div className="small muted" style={{ marginTop: 8 }}>{t('baro.g11.src')}</div>
    </div>);
}
