import { describe, expect, it } from 'vitest';
import './terms';
import { t } from '../core/terms';
import { stateWord } from './impactPanels';

describe('stateWord (rc9 S8-27d ③)', () => {
  it('the plane point\'s state in words — never the server\'s key · unknown is —', () => {
    expect(stateWord('big')).toBe(t('baro.g6.state.big'));
    for (const s of ['big', 'small', 'yes', 'none', 'cannot']) expect(stateWord(s)).not.toMatch(/^[a-z_]+$/);
    expect(stateWord('other')).toBe('—');
    expect(stateWord(null)).toBe('—');
  });
});
