import { describe, expect, it } from 'vitest';
import { resolveShellMode } from './shellMode';

describe('resolveShellMode', () => {
  it('the mark in the address wins', () => {
    expect(resolveShellMode('?shell=old', 'new', 'new')).toBe('old');
    expect(resolveShellMode('?dataset=x&shell=new', 'old', 'old')).toBe('new');
  });
  it('then the remembered choice, then the default', () => {
    expect(resolveShellMode('?dataset=x', 'old', 'new')).toBe('old');
    expect(resolveShellMode('', null, 'new')).toBe('new');
    expect(resolveShellMode('', null, 'old')).toBe('old');
  });
  it('ignores unknown values', () => {
    expect(resolveShellMode('?shell=xyz', 'bogus', 'new')).toBe('new');
  });
});
