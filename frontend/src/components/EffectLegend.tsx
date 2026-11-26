// RC8 U-15 · U-16: the type band's growth colours in words — the design margin the growth uses (never colour alone).
import { LEVEL_KO } from '../lib/effect';
import { EFFECT_LEVEL } from '../lib/palette';
import { useWinWords, useWinWordsNode } from '../lib/winStore';

/** bounds: 없음 | 작음 | 큼 | 등급 한 칸 (%p) from the server (U-34: the first is min_effect_pct). */
export function EffectLegend({ style, bounds = [2, 5, 10] }: { style?: React.CSSProperties; bounds?: number[] }) {
  const [a, b, c] = bounds;
  const w = useWinWords(), wn = useWinWordsNode(); // (5단계 차례 5 걸음 13: the terms' words in a 2판 window — rc8's in the old frame, its very nodes)
  const sw = (c: string) => <span style={{ display: 'inline-block', width: 10, height: 10, background: c, opacity: 0.75, marginRight: 3, verticalAlign: -1 }} />;
  return (
    <div className="small muted" data-testid="effect-legend" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', ...style }}>
      <span>{w('baro.ef.head', {}, '자람의 색 = 쓰는 설계 마진:')}</span>
      {(['small', 'big', 'grade'] as const).map((k) => <span key={k}>{sw(EFFECT_LEVEL[k])}{wn('baro.ef.level', { level: w(`baro.fprun.level.${k}`, {}, LEVEL_KO[k]), range: k === 'small' ? `${a} ~ ${b}` : k === 'big' ? `${b} ~ ${c}` : `≥ ${c}` }, <>{LEVEL_KO[k]} ({k === 'small' ? `${a} ~ ${b}` : k === 'big' ? `${b} ~ ${c}` : `≥ ${c}`} %p)</>)}</span>)}
      <span>{sw(EFFECT_LEVEL.um)}{w('baro.ef.none', {}, '설계 마진 없음(µm 기준)')}</span>
    </div>
  );
}
