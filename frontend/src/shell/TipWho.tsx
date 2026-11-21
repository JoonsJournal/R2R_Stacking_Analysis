// v0.7.0 H3 (docs/v070/V070_08 3.1): a tooltip's first line — 설비 · 제품 모델, bold — so a window taken to another screen or
// a picture sent on still says what it is. The new frame only (the old frame's tooltips stay rc8's).
import { useSelection } from '../lib/link';
import { useShellMode } from '../lib/shellMode';

export function TipWho({ eq, product }: { eq?: string | null; product?: string | null }) {
  const s = useSelection();
  const mode = useShellMode();
  if (mode !== 'new') return null;
  const e = eq ?? s.eq, p = product ?? s.product;
  if (!e) return null;
  return <div className="b tip-who" data-testid="tip-who">{e}{p ? ` · ${p}` : ''}</div>;
}
