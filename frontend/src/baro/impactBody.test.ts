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

// rc8 판 6 ①: the plate's marks — big a full orange disc · small (and 'seen') a half · none a ring · cannot a dash
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { Mark } from './impactBody';
import { PLATE_OR } from '../lib/cardPlate';

describe('impact cell marks (판 6)', () => {
  const html = (s: 'big' | 'small' | 'yes' | 'none' | 'cannot') => renderToStaticMarkup(createElement(Mark, { state: s }));
  it('big = the disc filled · small · yes = a half · none = a ring · cannot = a dash', () => {
    expect(html('big')).toContain(`fill="${PLATE_OR}"`);
    expect(html('big')).not.toContain('<path');
    expect(html('small')).toContain('<path');
    expect(html('yes')).toContain('<path');
    expect(html('none')).toContain('fill="none"');
    expect(html('none')).not.toContain('<path');
    expect(html('cannot')).toContain('—');
    expect(html('cannot')).not.toContain('<svg');
  });
});
