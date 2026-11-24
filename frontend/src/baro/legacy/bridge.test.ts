// The bridge to the old frame (ARCH_07 6.1 "새 → 옛" — slice ③-나): the address carries the data set and what is chosen,
// in the old screens' own form; what the old screen cannot hold is narrowed to the first equipment · model, and said.
import { describe, expect, it } from 'vitest';
import type { TargetRef } from '../../core/targets';
import { legacyAddress } from './bridge';
import type { BaroTree } from '../tree';

const roll = (eq: string, p: string, r: string): TargetRef => ({ root: 'ds1', kind: 'roll', id: `${eq}|${p}|${r}` });
const bar = (uid: string): TargetRef => ({ root: 'ds1', kind: 'bar', id: uid });
const tree = { describe: (r: TargetRef) => ({ label: r.id, full: r.id }), path: (r: TargetRef) => (r.kind === 'bar' ? [roll('EQ1', 'CM3', 'R2@t2')] : []) } as unknown as BaroTree;
const q = (url: string) => new URLSearchParams(url.split('?')[1]);

describe('the bridge — the address of the old screen', () => {
  it('rolls → the roll screen with the equipment · model · rolls, the data set and the frame mark; a tab passes', () => {
    const a = legacyAddress(tree, 'roll', 'ds1', [roll('EQ1', 'CM3', 'R1@t1'), roll('EQ1', 'CM3', 'R2@t2')], { tab: 'trend' });
    expect(a.url.startsWith('/roll/EQ1?')).toBe(true);
    expect([q(a.url).get('product'), q(a.url).get('only'), q(a.url).get('dataset'), q(a.url).get('shell'), q(a.url).get('tab')]).toEqual(['CM3', 'R1@t1,R2@t2', 'ds1', 'old', 'trend']);
    expect(a.narrowed).toBeNull();
    expect(a.sel).toMatchObject({ ds: 'ds1', eq: 'EQ1', product: 'CM3', rolls: ['R1@t1', 'R2@t2'], roll: 'R1@t1', from: 'v07' });
  });
  it('rolls of two models: narrowed to the first model\'s, and that is said (from 3 to 2)', () => {
    const a = legacyAddress(tree, 'roll', 'ds1', [roll('EQ1', 'CM3', 'R1@t1'), roll('EQ1', 'CM4', 'R9@t9'), roll('EQ1', 'CM3', 'R2@t2')]);
    expect(q(a.url).get('only')).toBe('R1@t1,R2@t2');
    expect(a.narrowed).toEqual({ from: 3, to: 2 });
  });
  it('a bar → its own Bar screen; the cause screen takes the equipment and rolls; the data screen only the data set', () => {
    expect(legacyAddress(tree, 'bar', 'ds1', [bar('EQ1|CM3|t2|Bar1|S1')]).url).toBe(`/bar/u/${encodeURIComponent('EQ1|CM3|t2|Bar1|S1')}?dataset=ds1&shell=old`);
    const c = legacyAddress(tree, 'cause', 'ds1', [roll('EQ1', 'CM3', 'R1@t1')]);
    expect([c.url.split('?')[0], q(c.url).get('eq'), q(c.url).get('rolls')]).toEqual(['/cause', 'EQ1', 'R1@t1']);
    expect(legacyAddress(tree, 'data', 'ds1', [roll('EQ1', 'CM3', 'R1@t1')]).url).toBe('/data?dataset=ds1&shell=old');
  });
  it('a bar sent to the roll screen stands for its roll; nothing chosen → the screen as it was left (no selection written)', () => {
    expect(q(legacyAddress(tree, 'roll', 'ds1', [bar('EQ1|CM3|t2|Bar1|S1')]).url).get('only')).toBe('R2@t2');
    const none = legacyAddress(tree, 'roll', 'ds1', []);
    expect([none.url, none.sel]).toEqual(['/roll?dataset=ds1&shell=old', null]);
  });
});
