import { describe, expect, it } from 'vitest';
import { isSoftwareRenderer, lightMode } from './gpu';

describe('software renderer', () => {
  it('recognises SwiftShader, Microsoft Basic Render Driver, llvmpipe and "Software"', () => {
    for (const n of [
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)',
      'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)',
      'llvmpipe (LLVM 15.0.7, 256 bits)', 'Google SwiftShader', 'Software Adapter',
    ]) expect(isSoftwareRenderer(n), n).toBe(true);
    for (const n of ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Apple M2', null, '']) {
      expect(isSoftwareRenderer(n), String(n)).toBe(false);
    }
  });
  it('light mode: chosen, or automatic on a software renderer', () => {
    expect(lightMode('auto', 'Google SwiftShader')).toBe(true);
    expect(lightMode('auto', 'Apple M2')).toBe(false);
    expect(lightMode('hq', 'Google SwiftShader')).toBe(false);
    expect(lightMode('lite', 'Apple M2')).toBe(true);
  });
});
