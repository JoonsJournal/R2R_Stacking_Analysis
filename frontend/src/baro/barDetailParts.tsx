// NOTE_1201b §5 (검토 S7-57a — 되살림의 자리): the Bar windows' detail pane — one part for the nine kinds.
// 대상 = the bar's name label (where · state · grade · margin · the badges' meaning) — what rc8 put in the MARGIN card · the
//        context badges · the 3D's badges; several bars: the group's list with the one in view.
// 선택 항목 = the layer chosen (or under the pointer — said so): its values in name–value rows; nothing chosen: the three
//        layers that stand out most, each a button (→ the group's chosen layer).
// The window's own props: the same bar answer · the group's values (barShared) — nothing reckoned here.
import { shapeName } from '../lib/format';
import { useMemo, type ComponentType } from 'react';
import { MarginCard } from '../views/bar/Panels';
import { DetailRows } from '../core/frame';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { cornerLabel } from '../lib/geometry';
import { fmt } from '../lib/format';
import { shownLayer } from '../lib/layerName';
import { isOdd } from '../lib/parity';
import { baroTree } from './treeRef';
import { useBarDetail, useBarHost, useGroupHover } from './barShared';

const last = (xs: (number | null)[] | undefined): number | null => { if (!xs) return null; for (let i = xs.length - 1; i >= 0; i--) if (xs[i] != null) return xs[i]; return null; };

/** A roll id 'R00107259@20261105T0800' → its name · its start ('11-05 08:00') — none when the id has no time. */
export const rollName = (id: string): string => id.split('@')[0];
export const rollStart = (id: string): string | null => { const m = /@\d{4}(\d{2})(\d{2})T(\d{2})(\d{2})/.exec(id); return m ? `${m[1]}-${m[2]} ${m[3]}:${m[4]}` : null; };

/** '대상': the bar's name label (rows) · several bars: the group's list. */
export function BarTargetPart({ resolved, win, pick }: BodyProps) {
  const { detail } = useBarDetail(resolved, `${win}:dt`);
  const ref = resolved.units[0]?.ref;
  const pages = (resolved.pages ?? []).filter((x) => x.kind === 'bar');
  if (!detail) return null;
  const d = detail, n = d.layers.layer_idx.length, m = d.margin;
  const rows: [string, string][] = [
    // (S7-59 §2 ①: the roll by its name — its id carries the start time '@YYYYMMDDTHHMM', said on its own line)
    [t('baro.bd.where'), `${d.equip_id} › ${d.product} › ${rollName(d.roll_id)} › ${d.label}`],
    ...(rollStart(d.roll_id) ? [[t('baro.bd.rollStart'), rollStart(d.roll_id)!] as [string, string]] : []),
    [t('baro.bd.status'), d.status === 'valid' ? t('baro.bd.valid') : d.status === 'ng' ? t('baro.bd.ng') : '—'],
    [t('baro.bd.layers'), d.dummy ? t('baro.bd.layersDummy', { n, k: d.dummy }) : String(n)],
    [t('baro.bd.reference'), d.reference.label],
    [t('baro.bd.shape'), `${shapeName(d.shape_label, d.shape_kinds)}${d.bsi != null ? ` · BSI ${fmt(d.bsi, 2)}` : ''}`], // (the cards' word — '정상', not 'normal')
    ...(m ? [[t('baro.bd.margin'), `${fmt(last(m.margin_db) ?? last(m.margin_calc) ?? NaN, 1)} %${last(m.grade_calc) != null ? ` · ${'ABCDE'[(last(m.grade_calc) as number) - 1] ?? ''}` : ''}`] as [string, string]] : [[t('baro.bd.margin'), t('baro.bd.noMargin')] as [string, string]]),
    [t('baro.bd.size'), d.size_mm ? `${fmt(d.size_mm, 1)} mm` : t('baro.bd.noSize')],
    ...(d.measurement_suspect ? [[t('baro.bd.suspect'), t('baro.bd.suspectWhy')] as [string, string]] : []),
  ];
  const tree = baroTree();
  return (
    <div className="baro-detail-part" data-testid="bar-target-part" data-uid={d.uid}>
      <DetailRows rows={rows} />
      {pages.length > 1 && (
        <ul className="core-detail-list t-body" data-testid="bar-target-list" style={{ marginTop: 8 }}>
          {pages.map((b) => (
            <li key={b.id} aria-current={b.id === ref?.id || undefined} className="core-ellipsis" style={{ fontWeight: b.id === ref?.id ? 700 : 400, cursor: 'pointer' }}
              onClick={() => pick(b, {})}>{tree?.describe(b).label ?? b.id.split('|')[3]}</li>))}
        </ul>)}
    </div>
  );
}

/** '선택 항목': the chosen (or pointed) layer's values · none: the three that stand out (buttons). */
export function BarPickedPart({ resolved, win, view }: BodyProps) {
  const { uid, dataset, detail } = useBarDetail(resolved, `${win}:dt`);
  const { k, host } = useBarHost(view, uid, detail, win, dataset);
  const hov = useGroupHover(view, uid);
  const L = detail?.layers;
  const hi = L && hov != null ? L.layer_idx.indexOf(hov) : -1;
  const i = k >= 0 ? k : hi;
  const top = useMemo(() => (L ? L.layer_idx.map((_, j) => j).sort((a, b) => Math.abs(L.residual[b] ?? 0) - Math.abs(L.residual[a] ?? 0)).slice(0, 3) : []), [L]);
  if (!detail || !L) return null;
  const name = (j: number) => shownLayer(L.layer_idx[j], detail.dummy ?? 0);
  if (i < 0) return (
    <div className="baro-detail-part t-body" data-testid="bar-picked-part" data-k="">
      <div className="t-label" style={{ marginBottom: 6 }}>{t('baro.bd.noLayer')}</div>
      {top.map((j) => <button key={j} type="button" className="core-btn t-body" data-testid="bar-picked-top" style={{ marginRight: 6, marginBottom: 6 }} onClick={() => host.set?.({ selectedLayer: j })}>
        {t('baro.bd.layerN', { n: name(j) })} · {fmt(L.residual[j], 2)} µm</button>)}
    </div>);
  const rows: [string, string][] = [
    [t('baro.bd.parity'), isOdd(L, i) ? t('baro.b3.odd') : t('baro.b3.even')],
    ['t (MD · CD)', `${fmt(L.tx[i], 2)} · ${fmt(L.ty[i], 2)} µm`],
    [t('baro.bd.rot'), `${fmt(L.rot[i], 2)} µm`], [t('baro.bd.shear'), `${fmt(L.shear[i], 2)} µm`],
    [t('baro.bd.spacing'), `Δx ${fmt(L.dx[i], 2)} · Δy ${fmt(L.dy[i], 2)} µm`], [t('baro.bd.residual'), `${fmt(L.residual[i], 2)} µm`],
    ...(i > 0 ? [[t('baro.bd.step'), `${fmt(Math.hypot(L.tx[i] - L.tx[i - 1], L.ty[i] - L.ty[i - 1]), 2)} µm`] as [string, string]] : []),
    ...(L.grade?.[i] ? [['LayerGrade', L.grade[i]] as [string, string]] : []),
    ...(L.outlier_corner[i] >= 0 ? [[t('baro.bd.suspect'), cornerLabel(detail.nominal, L.outlier_corner[i])] as [string, string]] : []),
  ];
  return (
    <div className="baro-detail-part" data-testid="bar-picked-part" data-k={i}>
      <div className="t-strong" style={{ marginBottom: 6 }}>{t('baro.bd.layerN', { n: name(i) })}{k < 0 ? ` · ${t('baro.bd.pointed')}` : ''}</div>
      <DetailRows rows={rows} />
    </div>
  );
}

/** The nine Bar windows' parts. */
/** rc5 #6 · S9f 6 (rc8 BarView's top card): '결과' — the MARGIN card at the top (a bar with a margin); pressed: the cause window. */
export function BarMarginPart({ resolved, win, open }: BodyProps) {
  const { detail } = useBarDetail(resolved, `${win}:dt`);
  if (!detail?.margin) return null;
  return <div className="baro-old" data-testid="bar-margin-part" style={{ padding: '0 12px 8px' }}><MarginCard detail={detail} onPress={open ? () => open('barcause') : undefined} words={(k) => t(k)} /></div>;
}

/** A kind's own '결과' with the MARGIN card above it. */
export const withMargin = (R: ComponentType<BodyProps>) => { const W = (p: BodyProps) => <><BarMarginPart {...p} /><R {...p} /></>; return W; };

export const BAR_DETAIL = { target: BarTargetPart, picked: BarPickedPart, result: BarMarginPart };
