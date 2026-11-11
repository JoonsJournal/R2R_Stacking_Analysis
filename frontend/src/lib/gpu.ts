// WebGL renderer of this browser (WEBGL_debug_renderer_info): a software renderer — Edge / Chrome with
// graphics acceleration off (SwiftShader, Microsoft Basic Render Driver), Mesa llvmpipe — makes the
// ④ 3D slow, so the screen warns and switches to the light mode (D1 §16).

const SOFTWARE = /swiftshader|software|basic render driver|llvmpipe/i;

/** True when a renderer name is a software one. */
export function isSoftwareRenderer(name: string | null | undefined): boolean {
  return !!name && SOFTWARE.test(name);
}

let cached: string | null | undefined;

/** The unmasked WebGL renderer name (null without WebGL or the extension); read once. */
export function rendererName(): string | null {
  if (cached !== undefined) return cached;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    cached = gl && ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : null;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    cached = null;
  }
  return cached;
}

export type GfxMode = 'auto' | 'hq' | 'lite';

/** Light rendering: chosen, or automatic with a software renderer. */
export function lightMode(mode: GfxMode, renderer: string | null): boolean {
  return mode === 'lite' || (mode === 'auto' && isSoftwareRenderer(renderer));
}
