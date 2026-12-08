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
  it('U-197: the 2판 frame first · a 1판 remembered from before goes to the 2판 · one chosen by its mark here stays', () => {
    expect(resolveShellMode('', null, 'v07')).toBe('v07');
    expect(resolveShellMode('', 'old', 'v07')).toBe('old');
    expect(resolveShellMode('', 'new', 'v07')).toBe('v07');
    expect(resolveShellMode('', 'new', 'v07', true)).toBe('new');
    expect(resolveShellMode('', 'new.mark', 'v07')).toBe('new'); // (the mark kept in r2r.shell itself — no other r2r.* key)
    expect(resolveShellMode('?shell=new', 'v07', 'v07')).toBe('new');
    expect(resolveShellMode('', null, 'old')).toBe('old'); // (the old e2e run: VITE_R2R_SHELL=old)
  });
  it('ignores unknown values', () => {
    expect(resolveShellMode('?shell=xyz', 'bogus', 'new')).toBe('new');
  });
});
