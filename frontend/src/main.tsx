import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/type12.css';
import './styles/dark.css';
import App from './App';
import { shellMode } from './lib/shellMode';

shellMode(); // <html data-shell> before the first paint (the frame's colours and fonts)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
