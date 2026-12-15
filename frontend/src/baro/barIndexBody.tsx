// 6단계 형상 지수 — first light (PRECHECK_6 §1 · §4 · U-140): one bar of the group at a time (paged as the FP chart), its shape
// indices from the app's question 'barnorm' (app/barnorm — not the engine's labels): per index the value · how far from its
// equipment x model's usual (MADs, signed — the colour) · its percentile among the data set's clean bars (the words) · the
// group used (widened under 20 — said). No judgement words (weak · clear) until the user sets k and the percentiles (U-140).
// Several bars (the window pages them): one table — a row per bar, a column per index (MADs from the usual, coloured), the
// current bar's row marked, a last row of the median and the range of each column (PRECHECK_6 §2 ②).
import { useOldSettings } from './oldSettings';
import { useBarDetail, useBarHost, useBarMenu } from './barShared';
import { useEffect, useMemo, useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { BarHostContext } from '../lib/barHost';
import { cumulativeFromPrefix } from '../lib/stats';
import { shapeName } from '../lib/format';
import { IndexCards } from '../views/bar/Panels';
import { IndexStory } from '../views/bar/IndexStory';
import './oldParts.css';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import { keyOf } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { baroTree } from './treeRef';
import { INDEX_GROUP, inGroup } from './barindexOptions';
import { Glyph } from './glyphs/Glyph';

type NormIndex = { key: string; words: string; scale: number; value: number; signed: boolean; level: 'model' | 'equip' | 'all' | null; n: number; median: number | null; mad: number | null; z_mad: number | null; pct: number | null;
  p50?: number | null; p90?: number | null; p95?: number | null; pct_abs?: boolean; out?: boolean }; // (U-140: the data set's percentiles · off = |z| ≥ k)
type Norm = { uid: string; equip_id: string; product: string; min_group: number; k?: number; k_mad?: number; clean: boolean; why: 'ng' | 'unusable' | 'dummy_unknown' | 'dummy_mixed' | null; indices: NormIndex[];
  labels?: { key: string; words: string; z_mad: number }[] };
type Norms = { bars: Norm[]; missing: string[]; min_group: number };
/** A row's name: the bar and, after its first, its segment (Bar13 · S2 — an NG piece; two rows were both 'Bar13'). */
const labelOf = (uid: string) => { const p = uid.split('|'); return p[3] ? (p[4] && p[4] !== 'S1' ? `${p[3]} · ${p[4]}` : p[3]) : uid; };
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

const fmt = (v: number, d = 3) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(d));
/** A distance in MADs as shown: past ±100 it is '≫ +100' (the true value in the tooltip — review S6-3 §3 ②). */
const zText = (z: number | null) => (z == null ? '—' : z >= 100 ? '≫ +100' : z <= -100 ? '≪ −100' : `${z > 0 ? '+' : ''}${z.toFixed(1)}`);
/** The colour of a distance from the usual: below (chart-neg) · above (chart-pos), stronger as it goes — 4 MADs full. */
const wash = (z: number | null) => (z == null ? undefined : `color-mix(in srgb, var(--${z < 0 ? 'chart-neg' : 'chart-pos'}) ${Math.round(Math.min(1, Math.abs(z) / 4) * 55)}%, transparent)`);
/** U-140 (검토 S7-41b §2-2): off the usual (|z| ≥ k) — an outline and bold, said in the cell's title. */
const offStyle = (x: { out?: boolean } | null | undefined) => (x?.out ? { outline: '2px solid var(--text-1, currentColor)', outlineOffset: -2, fontWeight: 700 } : {});
/** The data set's percentiles of the index (shown beside — counted per data set). */
const pctWords = (x: NormIndex) => (x.p50 == null ? '' : ` · ${t(x.pct_abs ? 'baro.bi.pctsAbs' : 'baro.bi.pcts', { a: fmt(x.p50 * x.scale), b: fmt((x.p90 ?? NaN) * x.scale), c: fmt((x.p95 ?? NaN) * x.scale) })}`);
/** The bar's U-140 line (the same in the 결론 window): its labels · '평소 범위' · or not judged (a bar not clean — S7-43 §2-1). */
export function u140Line(n: { clean?: boolean; why?: string | null; k?: number; k_mad?: number; labels?: { words: string; z_mad: number }[] }): string {
  const k = n.k ?? 3, m = (n.k_mad ?? 4.45).toFixed(2);
  if (n.clean === false) return t('baro.bi.notJudged', { why: t(`baro.bi.why.${n.why ?? 'dummy_unknown'}`) }); // (S7-44: the reason the bar is not clean, by `why`)
  return n.labels?.length ? t('baro.bi.labels', { w: n.labels.map((l) => `${l.words} ${l.z_mad > 0 ? t('baro.bi.more') : t('baro.bi.less')}`).join(' · '), k, m }) : t('baro.bi.usualRange', { k, m });
}

export function BarIndexBody({ resolved, win, view, opt, menu, look }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, placeOf: (el) => { const tr = el.closest('tr[data-key]'); if (!tr) return null; const td = tr.querySelectorAll('td');
    return { place: 'cell', key: tr.getAttribute('data-key') ?? '', head: (td[0]?.textContent ?? '').trim(), value: (td[1]?.textContent ?? '').trim() }; } }); // (② a row of the bar's table — 이 값 복사) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settingsOld = useOldSettings(); // (검토 S7-140 · 밤 barindex · scenario_walk: rc8's cards read the old settings — asked here, drawn when they are in; it threw and took the app down)
  const g = (opt.cols as string) ?? 'all'; // (걸음 7: the group of columns shown — the window's option)
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const q = useMemo<Question | null>(() => (uid && dataset ? { what: 'barnorm', root: dataset, target } : null), [uid, dataset, target]);
  const r = useResult(win, q, 'sum');
  const pages = (resolved.pages ?? []).filter((x) => x.kind === 'bar');
  const many = pages.length > 1;
  const qAll = useMemo<Question | null>(() => (many && dataset ? { what: 'barsnorm', root: dataset, target: `pages|${pages.length}|${keyOf(pages[0])}`, opt: { uids: pages.map((x) => x.id) } } : null), [many, dataset, pages.map((x) => x.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const rAll = useResult(`${win}:all`, qAll, 'sum');
  const all = (rAll.cell?.state === 'ready' ? rAll.cell.data : null) as Norms | null;
  const d = (r.cell?.state === 'ready' ? r.cell.data : null) as Norm | null;
  // (S7-56b §1-3 · B4: rc8's cards — one bar; the table for several (자동) — the cards read the bar's answer (rc8's detail) and its
  //  결론 (rc8 IndexStory) through the window's host: the group's storyIndex)
  const vw = (opt.view as string) ?? 'auto', cards = vw === 'card' || (vw === 'auto' && !many);
  const { detail } = useBarDetail(cards ? resolved : { ...resolved, units: [] }, `${win}:bar`); // (its own result slot — the window's is the table's question)
  const { host } = useBarHost(view, cards ? uid : null, cards ? detail : null, win, dataset);
  // 검토 S8-9a Q-1 (field 12/15b): a card pressed → its story shows — the detail pane opened on '결과' (the story is drawn there only)
  const lookR = useRef(look); lookR.current = look;
  const refR = useRef(resolved.units[0]?.ref); refR.current = resolved.units[0]?.ref;
  const hostL = useMemo(() => (host.set ? { ...host, set: (patch: Parameters<NonNullable<typeof host.set>>[0]) => {
    const rest = host.set!(patch); if (typeof patch.storyIndex === 'string' && refR.current) lookR.current(refR.current, 'result'); return rest; } } : host), [host]);
  const storyAt = (k: string) => { host.set?.({ storyIndex: k, showAnalysis: true, explain: null }); if (refR.current) lookR.current(refR.current, 'result'); };
  const cum = useMemo(() => cumulativeFromPrefix(null, detail?.layers.layer_idx.length ?? 0), [detail]);
  const groupWords = (x: NormIndex) => (x.level === 'model' ? t('baro.bi.levelModel', { n: x.n }) : x.level === 'equip' ? t('baro.bi.levelEquip', { n: x.n, min: d?.min_group ?? 20 }) : x.level === 'all' ? t('baro.bi.levelAll', { n: x.n, min: d?.min_group ?? 20 }) : t('baro.bi.levelNone'));
  return (
    <div className="baro-index-body" data-testid="barindex-body" {...barMenu} data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-cols={g} data-n={d?.indices.length ?? undefined} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {many && all && !cards && (() => { // (several bars: one table — a row per bar)
        const keys = (all.bars[0]?.indices.map((x) => x.key) ?? []).filter((k) => inGroup(k, g));
        const head = (all.bars[0]?.indices ?? []).filter((x) => inGroup(x.key, g));
        const zOf = (b: Norm, k: string) => b.indices.find((x) => x.key === k) ?? null;
        const cleanBars = all.bars.filter((b) => b.clean || b.why === 'dummy_mixed'); // (a data set loaded before the dummy split: every bar says so — still counted, as the usual is — review S6-9 §4)
        // (review S6-3 §3 ④: the explorer's very name — 'Bar 13-NG1' — a piece's number only where two would read the same)
        const tree = baroTree();
        const base = all.bars.map((b) => [b.uid, dataset ? tree?.describe({ root: dataset, kind: 'bar', id: b.uid }).label ?? labelOf(b.uid) : labelOf(b.uid)] as const);
        const seen = new Map<string, number>(); for (const [, n] of base) seen.set(n, (seen.get(n) ?? 0) + 1);
        const names = new Map(base.map(([u, n]) => [u, (seen.get(n) ?? 0) > 1 ? labelOf(u) : n]));
        return (
          <table className="core-table t-body baro-index-table baro-index-many" data-testid="barindex-many" data-bars={all.bars.length} style={{ borderCollapse: 'collapse', marginBottom: 12 }}>
            <thead><tr className="t-label"><th style={{ textAlign: 'left' }}>{t('baro.bi.bar')}</th>{head.map((x) => { // (review S6-3 §3 ①: the column's MAD said — a column all one colour is a tight group)
              const mads = all.bars.map((b) => zOf(b, x.key)?.mad).filter((m): m is number => m != null); const m = median(mads);
              const tip = `${m == null || m === 0 ? t('baro.bi.colFlat', { w: x.words }) : t('baro.bi.colTip', { w: x.words, mad: fmt(m * x.scale) })}${INDEX_GROUP[x.key] ? ` · ${t('baro.bi.colGroup')} ${t(`baro.opt.barindex.cols.${INDEX_GROUP[x.key]}`)}` : ''}`;
              const ck = CARD_OF[x.key]; // (S8-9a Q-1: a column head of a card's index → the story in the detail pane, as the card)
              return <th key={x.key} data-key={x.key} data-mad={m ?? ''} data-story={ck ?? undefined} style={{ textAlign: 'right', whiteSpace: 'nowrap', cursor: ck ? 'pointer' : undefined }} title={ck ? `${tip} · ${t('baro.bi.cardPress')}` : tip}
                onClick={ck ? () => storyAt(ck) : undefined}>{x.words}</th>; })}</tr></thead>
            <tbody>
              {all.bars.map((b) => (
                <tr key={b.uid} data-uid={b.uid} data-clean={b.clean ? '1' : '0'} className={b.uid === uid ? 'baro-index-cur' : undefined} aria-current={b.uid === uid || undefined}>
                  <td className={b.uid === uid ? 't-value' : undefined} style={{ whiteSpace: 'nowrap' }}>{names.get(b.uid)}
                    {!b.clean && <span data-testid="barindex-warn" title={t(`baro.bi.unclean.${b.why}`)} style={{ color: 'var(--status-warn)', marginLeft: 4 }}>⚠</span>}</td>
                  {keys.map((k) => { const x = zOf(b, k); return (
                    <td key={k} data-key={k} data-z={x?.z_mad ?? ''} data-out={x?.out ? 1 : 0} style={{ textAlign: 'right', background: wash(x?.z_mad ?? null), ...offStyle(x) }}
                      title={x ? t('baro.bi.cellTip', { v: fmt(x.value * x.scale), p: x.pct == null ? '—' : x.pct.toFixed(0) }) + (x.z_mad != null && Math.abs(x.z_mad) >= 100 ? ` · ${x.z_mad.toFixed(1)} MAD` : '') + (x.out ? ` · ${t('baro.bi.off')}` : '') + pctWords(x) : undefined}>{zText(x?.z_mad ?? null)}</td>); })}
                </tr>))}
              <tr className="t-label baro-index-sum" data-testid="barindex-sum">
                <td>{cleanBars.length === all.bars.length ? t('baro.bi.sum', { n: all.bars.length }) : t('baro.bi.sumClean', { n: cleanBars.length, out: all.bars.length - cleanBars.length })}</td>
                {keys.map((k) => { const zs = cleanBars.map((b) => zOf(b, k)?.z_mad).filter((z): z is number => z != null); const m = median(zs); return ( // (the clean bars only — review S6-3 §3 ③)
                  <td key={k} data-key={k} data-median={m ?? ''} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{m == null ? '—' : `${m > 0 ? '+' : ''}${m.toFixed(1)} (${zs.reduce((a, b) => Math.min(a, b), Infinity).toFixed(1)} ~ ${zs.reduce((a, b) => Math.max(a, b), -Infinity).toFixed(1)})`}</td>); })}
              </tr>
            </tbody>
          </table>);
      })()}
      {d && !d.clean && <div className="t-label" data-testid="barindex-unclean" data-why={d.why ?? ''} style={{ color: 'var(--status-warn)', marginBottom: 6 }}>{t(`baro.bi.unclean.${d.why}`)}</div>}
      {d && (() => { // (U-186 ① #4: the indices as 3D picture letters — level and gauge from the percentile · the largest two (three when the third is 80 or more) dark)
        const gl = glyphRow(d.indices), strong = gl.length > 2 && (gl[2].pct ?? 0) >= 80 ? 3 : 2;
        return gl.length ? <div data-testid="barindex-glyphs" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '2px 0 6px' }}>
          {gl.map((x, i) => <span key={x.k} data-k={x.k} data-pct={x.pct ?? ''} data-strong={i < strong ? 1 : 0} style={{ opacity: i < strong ? 1 : 0.3, display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <Glyph set="solid" k={x.k} size={40} pct={x.pct} sign={x.sign} tone={x.out ? 'hit' : 'plain'} /><span className="t-label">{t(`baro.glyph.solid.${x.k}`)}</span></span>)}
        </div> : null; })()}
      {d && ( /* (U-140 ②: the bar's largest one or two kinds against its usual — or '평소 범위') */
        <div className="t-body" data-testid="barindex-labels" data-n={d.labels?.length ?? 0} style={{ margin: '4px 0 6px', fontWeight: 600 }}>
          {cards && detail ? t('baro.bi.cardLine', { rule: `${shapeName(detail.shape_label, detail.shape_kinds)}${detail.bsi != null ? ` (BSI ${detail.bsi.toFixed(2)})` : ''}`, u: u140Line(d) }) : u140Line(d)}{/* (검토 S7-58 §2-1: the two judgements named, one line — the rule's label · against the usual) */}
        </div>)}
      {cards && detail && settingsOld.k === 'ready' && (
        <div data-testid="barindex-cards" className="baro-old baro-index-cards">
          {d && <style>{d.indices.filter((x) => x.out && CARD_OF[x.key]).map((x) => `.baro-index-cards [data-testid=card-${CARD_OF[x.key]}] { outline: 2px solid var(--text-1); outline-offset: -2px; }`).join('\n')}</style>}{/* (S7-58 §2-1: a card off the usual marked as the table marks it) */}
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{/* (rc8's parts use the router's hooks — as the 원인 분석 window) */}
            <BarHostContext.Provider value={hostL}><IndexCards detail={detail} cum={cum} head={null} /></BarHostContext.Provider>
          </MemoryRouter>
        </div>)}
      {d && !cards && (
        <table className="core-table t-body baro-index-table" data-testid="barindex-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr className="t-label">
            <th style={{ textAlign: 'left' }}>{t('baro.bi.index')}</th><th style={{ textAlign: 'right' }}>{t('baro.bi.value')}</th>
            <th style={{ textAlign: 'right' }} title={t('baro.bi.zTip')}>{t('baro.bi.z')}</th><th style={{ textAlign: 'right' }} title={t('baro.bi.pctTip')}>{t('baro.bi.pct')}</th>
            <th style={{ textAlign: 'left' }}>{t('baro.bi.group')}</th>
          </tr></thead>
          <tbody>{d.indices.filter((x) => inGroup(x.key, g)).map((x) => (
            <tr key={x.key} data-key={x.key} data-z={x.z_mad ?? ''} data-pct={x.pct ?? ''} data-level={x.level ?? ''} data-out={x.out ? 1 : 0}>
              <td>{x.words}</td>
              <td style={{ textAlign: 'right' }} className="t-value">{fmt(x.value * x.scale)}</td>
              <td style={{ textAlign: 'right', background: wash(x.z_mad), ...offStyle(x) }} title={(x.median != null && x.mad != null ? t('baro.bi.usual', { m: fmt(x.median * x.scale), mad: fmt(x.mad * x.scale) }) : '') + (x.out ? ` · ${t('baro.bi.off')}` : '')}>
                {zText(x.z_mad)}{x.out ? ` ${t('baro.bi.offShort')}` : ''}</td>
              <td style={{ textAlign: 'right' }} title={pctWords(x).replace(/^ · /, '') || undefined}>{x.pct == null ? '—' : `${x.pct.toFixed(0)} %`}</td>
              <td className="t-label">{groupWords(x)}</td>
            </tr>))}</tbody>
        </table>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
      {many && <CellSay cell={rAll.cell} start={rAll.start} leave={rAll.leave} />}
    </div>
  );
}

/** U-186 ① (걸음 0 §4 #4): an index key → its 3D picture letter (set D — the code's keys by their stem) · the sign of a profile
 *  (waist − · barrel +) · several of one letter: the highest percentile. */
const SOLID_OF: [RegExp, string][] = [[/^tilt/, 'tilt'], [/^bow/, 'bow'], [/^twist/, 'twist'], [/^scale_drift/, 'scale_drift'], [/^scale_profile/, 'scale_profile'],
  [/^zigzag/, 'zigzag'], [/^shear/, 'shear_drift'], [/^anisotropy/, 'anisotropy'], [/^period/, 'periodic'], [/^step/, 'step'], [/^kink/, 'kink'], [/^overlap/, 'overlap']];
export function glyphRow(ix: { key: string; value: number; pct: number | null; out?: boolean }[]): { k: string; pct: number | null; sign: 1 | -1; out: boolean }[] {
  const by = new Map<string, { k: string; pct: number | null; sign: 1 | -1; out: boolean }>();
  for (const x of ix) { const k = SOLID_OF.find(([re]) => re.test(x.key))?.[1]; if (!k) continue;
    const was = by.get(k); if (!was || (x.pct ?? -1) > (was.pct ?? -1)) by.set(k, { k, pct: x.pct, sign: x.value < 0 ? -1 : 1, out: !!x.out }); }
  return [...by.values()].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
}

/** (U-140's indices → the rc8 card that shows them — S7-58 §2-1) */
const CARD_OF: Record<string, string> = { tilt_um_per_layer: 'tilt', tilt_x_um_per_layer: 'tilt', tilt_y_um_per_layer: 'tilt', bow_um: 'bow', zigzag_um_per_100: 'zigzag', scale_profile_um: 'scale', overlap_loss_um: 'overlap' };

/** NOTE_1201b §3 · §5 (검토 S7-57a): the 형상 지수 window's '결과' tab — rc8's 지수의 이야기 (IndexStory) of the card chosen (the
 *  group's storyIndex): its one line and the layers it names (pressed → the group's layer). The window's own bar answer. */
/** (12/2 · night scenario_walk: the detail pane draws this before the analysis settings arrive — rc8's parts read them
 *  (views/bar/Panels lab() → appSettings) and threw 351 times; the body waits for them, the part now too) */
export function BarIndexResult(p: BodyProps) {
  const settings = useOldSettings();
  return settings.k === 'ready' ? <BarIndexResultInner {...p} /> : null;
}

function BarIndexResultInner({ resolved, win, view }: BodyProps) {
  const { uid, dataset, detail } = useBarDetail(resolved, `${win}:bar`);
  const { host } = useBarHost(view, uid, detail, win, dataset);
  const story = host.get('storyIndex'), box = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (story) box.current?.querySelector('[data-testid=index-story], .index-story')?.scrollIntoView({ block: 'start' }); }, [story]); // (S8-9a Q-1: the story in view)
  const ref = resolved.units[0]?.ref;
  const qn = useMemo<Question | null>(() => (uid && dataset && ref?.kind === 'bar' ? { what: 'barnorm', root: dataset, target: `ok|whole|${keyOf(ref)}[]` } : null), [uid, dataset, ref]);
  const n = useResult(win, qn, 'sum'); const nd = (n.cell?.state === 'ready' ? n.cell.data : null) as Norm | null; // (the body's own question — asked once)
  if (!detail) return null;
  return (
    <div ref={box} className="baro-old baro-detail-part" data-testid="barindex-result" data-story={story ?? ''}>
      {nd && <div className="t-label" style={{ marginBottom: 8 }} data-testid="barindex-note">{t('baro.bi.note')} · {t('baro.bi.kNote', { k: nd.k ?? 3, m: (nd.k_mad ?? 4.45).toFixed(2) })}</div>}{/* (S7-58 §2-3: the long note left the body) */}
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <BarHostContext.Provider value={host}><IndexStory detail={detail} /></BarHostContext.Provider>
      </MemoryRouter>
    </div>);
}
