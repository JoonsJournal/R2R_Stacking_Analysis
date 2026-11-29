// 6단계 걸음 1 (S6_걸음0 §1 · PRECHECK_6 §2): rc8's Bar screen shares its values through the old store (`useUI`) — part with
// part. In the 2판 frame each value has an owner first (ARCH_05 6.2 R1): the group's pointer (a live value — the FP run chart's
// and the animation's very channel) · the group's selection · the group's zoom of the layer axis · a window's option · a kind's
// option (the 3D view's) · the app · or none (a place the frame's board now is). Layers are matched by the product layer number
// (PRECHECK_6 §2 ①); the field's number is only the words. The values change one at a time, each with the old frame's door
// (§2 ④) — this table is the order's source; the test keeps it whole (every store value the Bar screen reads or sets is here).

export type Owner = 'pointer' | 'selection' | 'zoom' | 'window' | 'kind' | 'app' | 'none';
export type BarValue = { owner: Owner; /** the window kinds it belongs to (window · kind options) */ of?: string[]; why: string };

const w = (of: string[], why: string): BarValue => ({ owner: 'window', of, why });
const k3d = (why: string): BarValue => ({ owner: 'kind', of: ['bar3d'], why });
const none = (why: string): BarValue => ({ owner: 'none', why });

export const BAR_STORE: Record<string, BarValue> = {
  // the group's — shared by every window of the group, as the roll windows'
  hoverLayer: { owner: 'pointer', why: 'the layer under the pointer — live, not kept · rAF-batched in the 3D (PRECHECK_6 §2 ③)' },
  playLayer: { owner: 'pointer', why: 'the play head — the animation\'s channel (setPlay)' },
  playing: { owner: 'pointer', why: 'the play state — the group\'s view (playing)' },
  playSpeed: k3d('the 3D\'s own playback speed (layers / s) — how it plays'),
  selectedLayer: { owner: 'selection', why: 'the chosen layer — the group\'s selection speaks its number; rc8\'s store an index into the bar\'s layers (the host turns one into the other — 6단계 걸음 4 고침)' },
  selSeg: { owner: 'selection', why: 'a trend segment chosen on the rail or the table — the group\'s span of layers' },
  explain: { owner: 'selection', why: 'an event · grade change point chosen — the group\'s layer with its reason' },
  layerRange: { owner: 'zoom', why: 'the layer axis\' range — the group\'s zoom (product layers)' },
  // a window's — what it shows
  coord: w(['bar3d', 'layerprof', 'layerdetail'], 'the coordinates shown'),
  focusCam: { owner: 'selection', why: 'a camera focused from the cause waterfall — the group\'s (the 3D draws it bold — seen together as rc8 · review S6-5 §3)' },
  focusCol: { owner: 'selection', why: 'a profile column focused from the cause waterfall — the group\'s (the layer profiles mark it — review S6-5 §3)' },
  sectionMode: w(['bar3d', 'layerprof'], 'section at k · full bar with k · the range'),
  ma: w(['layerprof', 'bar3d'], 'the moving average\'s layers'),
  offMode: w(['bar3d', 'layerdetail'], 'a camera off: estimated · 0,0 · measured'),
  storyIndex: { owner: 'selection', why: 'the index whose story the chain explains — the group\'s (6단계 설명 사슬 — the conclusion\'s index fragment)' },
  // (6단계 FP 모두: rc8's FpAll read the whole old store (useUI()) — value by value now, these three came to light)
  parity: w(['fpall', 'layerprof', 'bar3d'], 'the parity shown: all · odd · even'),
  fpMark: w(['fpall'], 'the FP charts\' point marks'), fpJoinAll: w(['fpall'], 'the FP charts\' line joining every layer'),
  whatIf: { owner: 'selection', why: 'the margin without the checked factors — the group\'s (the profiles\' margin column dashes it — review S6-5 §3)' },
  causeOpen: none('rc8\'s cause panel open — a window in the 2판 frame'),
  showAnalysis: w(['bar3d', 'layerprof'], 'event points on the rail · segment lines'),
  // the 3D view's — how it draws
  exaggeration: k3d('the deviation factor'), zScale: k3d('the layer axis\' scale'), xyAuto: k3d('the factor fitted per bar'),
  xyFitBar: k3d('the bar the fit was made for'), gfx: { owner: 'app', why: 'quality: auto · high · light — this browser\'s (6단계 걸음 7 — an app option)' }, preset: k3d('front · side · top · iso'),
  axesMode: { owner: 'app', why: 'the floor\'s direction marks — this browser\'s (an app option)' }, hiddenDash: k3d('hidden camera lines dashed'), az: k3d('the azimuth step'),
  perspective: k3d('perspective in iso'), rotate: k3d('a ⟲ ⟳ request (a command, not kept)'), layerColor: k3d('the layers\' colour'),
  ghost: w(['bar3d', 'fpall'], 'the other parity faint (the 3D · FP 모두 — read there too, 6단계 FP 모두)'), fpMode: k3d('camera lines: front · all · none'), fpOff: k3d('camera lines switched off'),
  railHide: k3d('rail lanes off'), railSpike: k3d('spikes on the rail'), railWeak: k3d('weak trends faint'), railWide: k3d('a name per lane'),
  // none — the frame's board and windows are the place now
  fpOpen: none('rc8\'s floating FP windows — 2판 FP 차트 windows'), fpPlace: none('their place — the board'),
  fpDockFold: none('the dock — the board'), fpDockH: none('the dock — the board'), fpDockSide: none('the dock — the board'), fpDockTab: none('the dock — the board'),
  fpChipMode: none('the camera chips\' click — 2판 FP 차트\'s own'), fpXScale: none('the FP windows\' common axis — FP 차트\'s option'),
  fpSpans: none('their spans — FP 차트\'s'), fpOverlays: none('their 표시 ▾ — FP 차트\'s options'), fpBar: none('the bar ④ shows — the group\'s current bar'),
  barFp: none('④\'s own FP tab — 2판 FP 차트 · FP 모두 windows'), barChain: none('④\'s 이전 · 다음 — the group\'s ‹ i / k ›'),
  followWindows: none('④ following a separate window — the group does'), profFold: none('profiles folded — windows are apart'),
};

/** The values read through the window's host so far (`lib/barHost` useBarUI) — one at a time, each with the old frame's door. */
export const MOVED: string[] = ['selectedLayer', 'focusCol', 'focusCam', 'whatIf', 'hoverLayer', 'explain', 'selSeg', 'storyIndex', 'coord', 'ma', 'offMode', 'preset', 'perspective', 'fpMode', 'fpOff', 'hiddenDash', 'gfx', 'axesMode', 'ghost', 'layerRange', 'sectionMode'];
/** Where each moved value is read through the host so far (file by file, as their windows come). */
export const MOVED_IN: Record<string, string[]> = {
  'views/bar/Bar3D.tsx': ['layerRange', 'sectionMode', 'selectedLayer', 'hoverLayer', 'focusCam', 'selSeg', 'preset', 'perspective', 'fpMode', 'fpOff', 'hiddenDash', 'gfx', 'axesMode'], 'views/bar/Panels.tsx': ['selectedLayer', 'storyIndex', 'coord', 'offMode'], 'views/bar/LayerSplit.tsx': ['selectedLayer'],
  'views/bar/CausePanel.tsx': ['selectedLayer', 'focusCol', 'focusCam', 'whatIf'],
  'views/bar/OverlapView.tsx': ['selectedLayer'], // (6단계 상면 겹침)
  'views/bar/FpAll.tsx': ['selectedLayer', 'coord', 'ghost', 'layerRange', 'sectionMode'], // (6단계 FP 모두)
  'views/bar/LayerProfiles.tsx': ['layerRange', 'sectionMode', 'selectedLayer', 'hoverLayer', 'focusCol', 'whatIf', 'selSeg', 'coord', 'ma'],
  'views/bar/ChainPanel.tsx': ['explain', 'selSeg', 'storyIndex', 'selectedLayer'], // (6단계 설명 사슬) // (6단계 층 성분 · the pointer — the rest of its values next, one at a time) // (6단계 요인 폭포 — read and set: useBarUI · useBarSet)
};
