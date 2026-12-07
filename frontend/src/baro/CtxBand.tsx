// 7-나 걸음 2 (S7_rc6_걸음0_7나 §3-1 R1 · 공통 §1): the context strip under a roll · Bar window's head — what the equipment and cause
// steps already found, read by name (useCtx — app/ctx: read only, nothing reckoned or started here):
//   [설비 EQ017 · 사행 문제] › [롤 · 표지: 자리 잡기] › [구간 2 / 3 롤] › [bar · 평소 범위]
// A chip whose source is not made says so ('원인 분석 전' · '설비 분석 전') — no blank. Another model's verdict: faint, '(다른 모델 CM17)'.
// The judgement and the probabilities stay in the cause window (§1 — here the words only). Narrow (`tight`): shorter words, the
// whole in the tooltip. A head part (def.headLine) — no core line (the frame's line under the head already holds parts).
import { color } from '../core/style/theme';
import { t } from '../core/terms';
import type { TargetRef } from '../core/targets/types';
import { useCtx, type CtxSlot, type CtxTarget } from './ctx';

/** The window's units → the context's target (equipment · model · rolls · bar — from the refs' ids `EQ|MODEL|…`). */
export function ctxTargetOf(units: TargetRef[], root: string | null): CtxTarget | null {
  const u0 = units[0];
  if (!u0 || !root) return null;
  const [eq, product] = u0.id.split('|');
  const rolls = units.filter((u) => u.kind === 'roll').map((u) => u.id.split('|').slice(2).join('|'));
  const bar = units.find((u) => u.kind === 'bar')?.id ?? null;
  return { root, key: units.map((u) => `${u.kind}:${u.id}`).join(','), eq: eq || null, product: product || null, rolls, bar };
}

type Chip = { id: string; text: string; short: string; tip: string; tone: 'ok' | 'muted' | 'faint' };

const ph = (k: string) => t(`baro.eqmap.ph.${k}`);

/** The chips of the seven slots (pure — the test's way in). Slots 'later' or 'none' give no chip. */
export function ctxChips(c: Record<string, CtxSlot>, eq: string | null): Chip[] {
  const out: Chip[] = [];
  const e = c.eq;
  if (e?.state === 'ready') {
    const d = e.data as { verdict?: string; other_model?: string; at?: string };
    const other = d.other_model ? t('baro.ctx.otherModel', { m: d.other_model }) : '';
    out.push({ id: 'ctx.eq', text: t('baro.ctx.eq', { eq: eq ?? '', v: d.verdict ?? '' }) + other, short: eq ?? '', tip: t('baro.ctx.eqTip', { v: d.verdict ?? '', other, at: d.at ?? '' }), tone: d.other_model ? 'faint' : 'ok' });
  } else if (e?.state === 'missing') out.push({ id: 'ctx.eq', text: t('baro.ctx.eqNone', { eq: eq ?? '' }), short: eq ?? '', tip: t('baro.ctx.eqNoneTip'), tone: 'muted' });
  const r = c.roll;
  if ((r?.state === 'ready' || r?.state === 'none') && (r.data as { marked?: unknown } | undefined)?.marked) { // (none without data: the window has no roll — no chip)
    const m = ((r.data as { marked?: Record<string, string[]> } | undefined)?.marked) ?? {};
    const keys = [...new Set(Object.values(m).flat())];
    if (keys.length) out.push({ id: 'ctx.roll', text: t('baro.ctx.roll', { ph: keys.map(ph).join(' · ') }), short: keys.map(ph).join('·'), tip: t('baro.ctx.rollTip', { list: Object.entries(m).filter(([, v]) => v.length).map(([k, v]) => `${k.split('@')[0]}: ${v.map(ph).join(' · ')}`).join('\n') }), tone: 'ok' });
    else out.push({ id: 'ctx.roll', text: t('baro.ctx.rollNone'), short: t('baro.ctx.rollNoneShort'), tip: t('baro.ctx.rollNone'), tone: 'muted' });
  } else if (r?.state === 'missing') out.push({ id: 'ctx.roll', text: t('baro.ctx.l1None'), short: t('baro.ctx.l1None'), tip: t('baro.ctx.l1NoneTip'), tone: 'muted' });
  const s = c.span;
  if (s?.state === 'ready') {
    const d = s.data as { n: number; of: number };
    out.push({ id: 'ctx.span', text: t('baro.ctx.span', { n: d.n, of: d.of }), short: `${d.n}/${d.of}`, tip: t('baro.ctx.spanTip'), tone: 'ok' });
  }
  const b = c.bar;
  if (b?.state === 'ready') {
    const labels = ((b.data as { labels?: { words: string }[] } | undefined)?.labels) ?? [];
    const w = labels.length ? labels.map((x) => x.words).join(' · ') : t('baro.ctx.barUsual');
    out.push({ id: 'ctx.bar', text: t('baro.ctx.bar', { w }), short: w, tip: t('baro.ctx.barTip'), tone: labels.length ? 'ok' : 'muted' });
  }
  return out;
}

export function CtxBand({ win, level, units, root, tight }: { win: string; level: 'roll' | 'bar'; units: TargetRef[]; root: string | null; tight?: boolean }) {
  const tgt = ctxTargetOf(units, root);
  const c = useCtx(win, level, tgt);
  const chips = ctxChips(c, tgt?.eq ?? null);
  if (!chips.length) return null;
  const tone = (x: Chip['tone']) => (x === 'ok' ? color('text-1') : x === 'faint' ? color('text-3') : color('text-2'));
  return (
    <span className="t-body" data-testid="ctx-band" data-n={chips.length} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', whiteSpace: 'nowrap' }}>
      {chips.map((x, i) => (
        <span key={x.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          {i > 0 && <span style={{ color: color('text-3') }}>›</span>}
          <span className="core-chip" data-testid="ctx-chip" data-id={x.id} title={tight ? `${x.text}\n${x.tip}` : x.tip} style={{ color: tone(x.tone), opacity: x.tone === 'faint' ? 0.7 : 1 }}>{tight ? x.short : x.text}</span>
        </span>
      ))}
    </span>
  );
}
