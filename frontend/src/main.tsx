import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/type12.css';
import './styles/dark.css';
import App from './App';
import { shellMode } from './lib/shellMode';
import { mountDoor } from './baro/legacy/door';
import { installCanvasKeep } from './lib/canvasKeep';

installCanvasKeep(); // (검토 S7-163d B: every canvas drawn again after the GPU lost it — before anything draws)

shellMode(); // <html data-shell> before the first paint (the frame's colours and fonts)

// the 2판 frame is its own app root (ARCH_07 6.1-가 — the third frame value until G4); the others are the App
if (shellMode() === 'v07') void import('./baro/app/mount').then((m) => m.mountV07(document.getElementById('root')!));
else createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

mountDoor(); // the door back from the old frame — its own root, outside the old screens (review S2-27)
