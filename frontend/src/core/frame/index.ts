// core/frame: the frame's parts (stage 3 · 3-4 — the mock-up is the real code; stage 4 binds it to the model).
import '../style/roles.css';
import './frame.css';
import './glyphs';
export { Icon } from './Icon';
export { registerIcons, type Glyph } from './icons';
export { Board, DetailPane, Explorer, Ribbon, SayLine, StatusLine, TitleLine, WindowBox, type Button, type Group, type Layout, type Row, type Tab, type WinState } from './parts';
