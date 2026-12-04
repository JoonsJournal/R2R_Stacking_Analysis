// Mounts the 2판 frame (`?shell=v07`): the frame's icons and the process colours, then core's frame with this app's
// registration (review S4-4 — the mounting itself is core's).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FrameApp } from '../../core/app/FrameApp';
import { registerIcons } from '../../core/frame';
import { apply as applyTheme, color, registerColors } from '../../core/style/theme';
import icons from '../../icons/icons.json';
import colors from '../style/colors.json';
import { baroApp } from './def';
import { loadFieldTerms } from '../fieldTerms';
import { GlyphSheet } from '../glyphs/GlyphSheet';

export function mountV07(el: HTMLElement): void {
  registerIcons(icons as Record<string, { viewBox: string; body: string }>);
  const { _comment: _c, ...pc } = colors as Record<string, unknown>;
  void _c;
  registerColors(pc as Record<string, { dark: string; light: string }>);
  // (U-184 · 검토 S7-94d: the field's word file laid over the words before the first draw — a missing or broken one: the app's own)
  // (U-186 ① · 걸음 0 §5 ③: the picture letters' sheet for the check's picture — `?glyphsheet=1[&theme=light]`, no frame)
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q?.get('glyphsheet') === '1') {
    const th = q.get('theme') === 'light' ? 'light' : 'dark'; applyTheme(th);
    document.body.style.background = color('surface-0', th); document.body.style.color = color('text-1', th);
    void loadFieldTerms().finally(() => createRoot(el).render(<StrictMode><GlyphSheet /></StrictMode>));
    return;
  }
  void loadFieldTerms().finally(() => { const def = baroApp(); createRoot(el).render(<StrictMode><FrameApp def={def} /></StrictMode>); });
}
