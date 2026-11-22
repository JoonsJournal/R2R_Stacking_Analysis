// core/frame: the frame's parts (stage 3 · 3-4 — the mock-up is the real code; stage 4 binds it to the model).
import '../style/roles.css';
import './frame.css';
import './glyphs';
export { Icon } from './Icon';
export { TipHost } from './Tip';
export { Chips, ExplorerFoot, ExplorerTools, FilterPanel, WidthGrip, type Chip, type FilterGroup } from './ExplorerBits';
export { ROW_H, TreePane, type Load, type RowInfo, type TreePaneProps, type TreeSource } from './TreePane';
export { offProps, tip, TIP_DELAY, TIP_HIDE, type TipText } from './tipProps';
export { registerIcons, type Glyph } from './icons';
export { Board, BoardTabs, DetailPane, Explorer, Ribbon, SayLine, StatusLine, TitleLine, WindowBox, type Button, type Group, type Layout, type Note, type Row, type Tab, type WinState } from './parts';
