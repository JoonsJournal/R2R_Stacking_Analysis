// The mock-up's entry (mock.html — dev server only). Composition: it may import core, the invented process and the
// app's existing icon drawings; core imports none of these.
import { createRoot } from 'react-dom/client';
import '../styles/fonts.css';
import '../styles/tokens.css';
import '../styles/app.css';
import icons from '../icons/icons.json';
import { registerIcons } from '../core/frame';
import { apply, registerColors } from '../core/style/theme';
import processColors from './processColors.json';
import { MockApp } from './MockApp';
import { api, setApiDataset } from '../api';
import { setAppSettings } from '../lib/appSettings';
import './mock.css';

if (import.meta.env.VITE_ANDA_MOCK !== '1') {
  document.body.textContent = 'mock-up: start the dev server with VITE_ANDA_MOCK=1';
} else {
  registerIcons(icons as Record<string, { viewBox: string; body: string }>);
  const { _comment: _c, ...pc } = processColors as Record<string, unknown>;
  void _c;
  registerColors(pc as Record<string, { dark: string; light: string }>);
  const q = new URLSearchParams(location.search);
  setApiDataset(q.get('dataset')); // the real chart (3-5) reads the synthetic dataset named in the address
  apply(q.get('theme') === 'light' ? 'light' : 'dark');
  // the real chart (3-5) reads the label dictionary and the analysis settings, as the app's SettingsGate does
  const start = () => createRoot(document.getElementById('root')!).render(<MockApp q={q} />);
  if (q.get('body') === 'fp') void api.settings().then((v) => { setAppSettings(v); start(); }); else start();
}
