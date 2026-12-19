// core/frame: the frame's parts (stage 3 · 3-4 — the mock-up is the real code; stage 4 binds it to the model).
import '../style/roles.css';
import './frame.css';
import './glyphs';
export { Icon } from './Icon';
export { TipHost } from './Tip';
export { tipAt } from './tipAt';
export { Chips, ExplorerFoot, ExplorerTools, FilterPanel, WidthGrip, type Chip, type FilterGroup } from './ExplorerBits';
export { ROW_H, TreePane, type Load, type RowInfo, type TreePaneProps, type TreeSource } from './TreePane';
export { offProps, tip, TIP_DELAY, TIP_HIDE, type TipText } from './tipProps';
export { registerIcons, type Glyph } from './icons';
export { Explorer, forgetScroll, Ribbon, SayLine, StatusLine, TitleLine, WindowBox, type Button, type Group, type HeadPart, type Note, type Row, type Tab, type WinState } from './parts';
export { cellsOf, FloatBox, Main, MinStrip, TabStrip, type Rect, type TabLine } from './Places';
export { DetailPane, DetailRows, DetailSay, type DetailTab } from './DetailPane';
export { QuickMenu, type MenuLine } from './QuickMenu';
export { closeTop, onTopCount, useOnTop } from './onTop';
export { SearchBox, type FindGroup, type FindLine } from './SearchBox';
export { Dialog, JobList, StartPanel, type StartCard } from './Panels';
export { CellLine, CellSay, cellWhy } from './CellSay';
