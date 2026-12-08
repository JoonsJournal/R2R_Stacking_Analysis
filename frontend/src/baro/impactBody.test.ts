// 영향 보기 ①: a cell's words — ▼ worse (the margin down · B 이하 up) · ▲ better · the mark by the state · no arrow when not seen.
import { describe, expect, it } from 'vitest';
import { cellWords } from './impactBody';

const c = (y: string, effect: number | null, state: 'big' | 'small' | 'yes' | 'none' | 'cannot') => ({ ph: 'settle', y, effect, lo: null, hi: null, q: null, state, n_rolls: 6, dose: null });

describe('impact cell words', () => {
  it('the margin down is worse · B 이하 up is worse · a shape index up is worse', () => {
    expect(cellWords(c('margin', -3.1, 'big'))).toEqual({ arrow: '▼', glyph: '●', num: '-3.10' });
    expect(cellWords(c('bad', 6, 'small')).arrow).toBe('▼');
    expect(cellWords(c('margin', 1.2, 'small')).arrow).toBe('▲');
    expect(cellWords(c('Tilt', 0.4, 'yes'))).toEqual({ arrow: '▼', glyph: '◐', num: '+0.40' });
  });
  it('none · cannot: no arrow — only the mark', () => {
    expect(cellWords(c('margin', 0.3, 'none'))).toEqual({ arrow: '', glyph: '○', num: '+0.30' });
    expect(cellWords(c('margin', null, 'cannot'))).toEqual({ arrow: '', glyph: '—', num: '' });
  });
});
