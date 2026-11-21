import { beforeEach, describe, expect, it } from 'vitest';
import { knownSite } from './sites';

const mem = new Map<string, string>();
const ls = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); },
  key: (i: number) => [...mem.keys()][i] ?? null, get length() { return mem.size; }, clear: () => mem.clear(),
};
(globalThis as unknown as { localStorage: typeof ls }).localStorage = ls;

describe('the remembered DB site', () => {
  beforeEach(() => mem.clear());
  it('is kept while sites.yaml has it', () => {
    mem.set('r2r.db.site', 'home');
    expect(knownSite({ default: 'busan', sites: [{ id: 'busan' }, { id: 'home' }] })).toBe('home');
    expect(mem.get('r2r.db.site')).toBe('home');
  });
  it('an old name is dropped with its saved form and last load; the default site takes its place', () => {
    mem.set('r2r.db.site', 'old'); mem.set('r2r.db.form.old', '{}'); mem.set('r2r.db.last.old', 'x'); mem.set('r2r.db.form.busan', '{}');
    expect(knownSite({ default: 'busan', sites: [{ id: 'busan' }, { id: 'home' }] })).toBe('busan');
    expect(mem.has('r2r.db.site')).toBe(false);
    expect(mem.has('r2r.db.form.old')).toBe(false);
    expect(mem.has('r2r.db.last.old')).toBe(false);
    expect(mem.get('r2r.db.form.busan')).toBe('{}');
  });
  it('a default that is not configured falls back to the first site, none = null', () => {
    expect(knownSite({ default: 'gone', sites: [{ id: 'home' }] })).toBe('home');
    expect(knownSite({ default: null, sites: [] })).toBeNull();
  });
});
