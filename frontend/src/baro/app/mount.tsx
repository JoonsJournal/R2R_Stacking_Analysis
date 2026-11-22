// Mounts the 2판 frame (stage 4 step 2 ①): the frame's own styles, icons and colours, then the app.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import icons from '../../icons/icons.json';
import { registerIcons } from '../../core/frame';
import { registerColors } from '../../core/style/theme';
import colors from '../style/colors.json';
import { V07App } from './V07App';

export function mountV07(el: HTMLElement): void {
  registerIcons(icons as Record<string, { viewBox: string; body: string }>);
  const { _comment: _c, ...pc } = colors as Record<string, unknown>;
  void _c;
  registerColors(pc as Record<string, { dark: string; light: string }>);
  createRoot(el).render(<StrictMode><V07App /></StrictMode>);
}
