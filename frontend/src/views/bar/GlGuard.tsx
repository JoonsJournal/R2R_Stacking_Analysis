// 검토 S7-168a §2-1: a 3D window whose browser will not give it a WebGL context ('THREE.WebGLRenderer: Error creating WebGL
// context' — the browser blocks 3D after its graphics process restarted several times) said nothing and stayed empty. Now:
// asked first (a context made and let go at once) · the canvas' own failure caught (an error fence) · a context lost and not
// given back within a few seconds → the reason, with [다시 시도] (a new canvas) and the 2D ways (the caller's); given back →
// one picture drawn again (the canvas draws on demand).
import { Component, type ReactNode } from 'react';

export type GlWhy = 'none' | 'lost';

/** Whether this browser gives a WebGL context now (one made and let go at once — the browsers hold only a few). */
export function glAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** The canvas' failure while it is made (r3f throws it to the nearest fence) → `onError` · the children not drawn. */
export class GlFence extends Component<{ onError: (e: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { this.props.onError(e); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** The canvas' lost / given back: lost and not back in `waitMs` → onLost · back → redraw (the demand loop draws one picture). */
export function watchContext(canvas: HTMLCanvasElement, redraw: () => void, onLost: () => void, onBack: () => void, waitMs = 3000): () => void {
  let t: ReturnType<typeof setTimeout> | null = null;
  const lost = (e: Event) => { e.preventDefault(); if (t) clearTimeout(t); t = setTimeout(onLost, waitMs); };
  const back = () => { if (t) clearTimeout(t); t = null; onBack(); redraw(); };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', back);
  return () => { if (t) clearTimeout(t); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); };
}

/** The words when no 3D (the caller adds its 2D ways) — Korean UI words, the caller's terms if it has them. */
export function GlSay({ why, retry, more, w }: { why: GlWhy; retry: () => void; more?: ReactNode; w?: (key: string, fallback: string) => string }) {
  const say = (k: string, f: string) => (w ? w(k, f) : f);
  return (
    <div data-testid="bar3d-nogl" data-why={why} role="status" /* (over the whole drawing — the 3D window's chips · legend drawn over the canvas would cross the words) */
      style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'var(--surface-2)', padding: 16, display: 'flex', flexDirection: 'column', gap: 8, overflow: 'auto' }}><div style={{ maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <b>{why === 'lost' ? say('baro.gl.lost', '3D 그리기(WebGL)를 잃고 돌려받지 못함') : say('baro.gl.none', '이 브라우저가 3D 그리기(WebGL)를 내주지 않음')}</b>
      <span>{say('baro.gl.why', '그래픽 장치가 여러 번 다시 시작되면 브라우저가 3D 를 막음 — 브라우저 창을 모두 닫고 다시 열면 대개 돌아옴 · chrome://gpu 의 WebGL 줄이 Hardware accelerated 인지 보세요')}</span>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="core-btn t-body" data-testid="bar3d-nogl-retry" onClick={retry}>{say('baro.gl.retry', '다시 시도')}</button>
        {more}
      </div>
    </div></div>);
}
