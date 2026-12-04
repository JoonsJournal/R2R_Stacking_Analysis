// Mounts the 2판 frame (`?shell=v07`): the frame's icons and the process colours, then core's frame with this app's
// registration (review S4-4 — the mounting itself is core's).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { FrameApp } from '../../core/app/FrameApp';
import { registerIcons } from '../../core/frame';
import { registerColors } from '../../core/style/theme';
import icons from '../../icons/icons.json';
import colors from '../style/colors.json';
import { baroApp } from './def';
import { loadFieldTerms } from '../fieldTerms';

export function mountV07(el: HTMLElement): void {
  registerIcons(icons as Record<string, { viewBox: string; body: string }>);
  const { _comment: _c, ...pc } = colors as Record<string, unknown>;
  void _c;
  registerColors(pc as Record<string, { dark: string; light: string }>);
  // (U-184 · 검토 S7-94d: the field's word file laid over the words before the first draw — a missing or broken one: the app's own)
  void loadFieldTerms().finally(() => { const def = baroApp(); createRoot(el).render(<StrictMode><FrameApp def={def} /></StrictMode>); });
}
