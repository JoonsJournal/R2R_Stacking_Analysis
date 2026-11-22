// The mock-up's entry (mock.html — dev server only). Composition: it may import core, the invented process and the
// app's existing icon drawings; core imports none of these.
import { createRoot } from 'react-dom/client';
import '../styles/fonts.css';
import icons from '../icons/icons.json';
import { registerIcons } from '../core/frame';
import { apply } from '../core/style/theme';
import { MockApp } from './MockApp';
import './mock.css';

if (import.meta.env.VITE_ANDA_MOCK !== '1') {
  document.body.textContent = 'mock-up: start the dev server with VITE_ANDA_MOCK=1';
} else {
  registerIcons(icons as Record<string, { viewBox: string; body: string }>);
  const q = new URLSearchParams(location.search);
  apply(q.get('theme') === 'light' ? 'light' : 'dark');
  createRoot(document.getElementById('root')!).render(<MockApp q={q} />);
}
