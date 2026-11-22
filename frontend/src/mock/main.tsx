// The mock-up's entry (mock.html — dev server only): core's frame with the invented process (core/testkit/app) — the
// same mounting path as the app (review S4-4: one place mounts the frame). The 3단계 scene gallery (MockApp) is retired;
// its photos stay in docs/v070_review/img.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/fonts.css';
import { FrameApp } from '../core/app/FrameApp';
import { registerIcons } from '../core/frame';
import { testApp } from '../core/testkit/app';
import icons from '../icons/icons.json';

if (import.meta.env.VITE_ANDA_MOCK !== '1') {
  document.body.textContent = 'mock-up: start the dev server with VITE_ANDA_MOCK=1';
} else {
  registerIcons(icons as Record<string, { viewBox: string; body: string }>);
  createRoot(document.getElementById('root')!).render(<StrictMode><FrameApp def={testApp()} /></StrictMode>);
}
