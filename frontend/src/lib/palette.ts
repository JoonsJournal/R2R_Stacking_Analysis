// One palette for every screen (#13, D2 2.7 — same colour = same meaning); styles/tokens.css mirrors it.
//   axes      MD orange · CD blue on the 3D axes, the t_x / t_y profiles and the layer-detail figure
//   corners   four colours that are none of the axis colours
//   ramps     one sequential and one diverging ramp for ③ (matrix, layer heatmap) and ④ (3D colour)
//   none      one 'no value' grey; suspect layers a darker grey
//   compare   roll comparison lines — none of them the warning red
//   shapes    one colour per shape kind, no two the same

import { theme } from './theme';

export const AXIS = { md: '#C25E00', mdDark: '#7A3B00', cd: '#1F5FBF', cdDark: '#123A75', z: '#5B6470' } as const;
export const ROT = { color: '#475569', dark: '#1E293B' } as const; // θ (neither axis colour)
export const CORNER_COLORS = ['#0F766E', '#6B3FA0', '#BE185D', '#65A30D'];
/** Camera line / chip colour per camera position: the four corners as CORNER_COLORS (engine order TL, TR, BR, BL), the
 *  5 · 6 camera middle ones two more (none of them an axis colour). */
export const CAM_COLORS: Record<string, string> = { TL: CORNER_COLORS[0], TR: CORNER_COLORS[1], BR: CORNER_COLORS[2], BL: CORNER_COLORS[3], ML: '#0E7490', MR: '#A16207' };

export const SEQ_STOPS = ['#FFF4E5', '#F2A65A', '#8A3B00'];
export const DIV_STOPS = ['#1F5FBF', '#ECEEF1', '#B91C1C'];
// v0.7.0 H5: the dark theme's ramps — the low end dark (a dark paper), more = brighter; the diverging middle a mid grey
export const SEQ_STOPS_DARK = ['#2A2014', '#C27A30', '#FFC98A'];
// (6단계 걸음 12 — review S6-20 §3 ①: the ends more saturated, the middle darker — 600 layers near 0 sank into a light
// blue-grey haze and the ends read pastel; now the middle recedes into the dark paper and the pattern reads (U-61). One ramp
// for every dark diverging drawing — 3D · matrix · layer heatmap · cards (#13). Was #4C8DE8 · #4A5570 · #F87171.)
export const DIV_STOPS_DARK = ['#3B82F6', '#3A4258', '#EF4444'];
export const seqStops = (): string[] => (theme() === 'dark' ? SEQ_STOPS_DARK : SEQ_STOPS);
export const divStops = (): string[] => (theme() === 'dark' ? DIV_STOPS_DARK : DIV_STOPS);

export const NONE_COLOR = '#C8CDD3'; // 값 없음 (also --grade-none)
export const SUSPECT_COLOR = '#6B7280'; // 측정의심 layer
export const WARNING_RED = '#B91C1C';
export const COMPARE_COLORS = ['#1F5FBF', '#0F766E', '#6B3FA0', '#BE185D', '#A16207'];

// the three cause groups (PLAN A11 / C1 / H8): 형상·추세 · 층별 흔들림 · 초기 — the waterfall's arrows use the same
export const CAUSE_COLORS: Record<string, string> = { group_trend: '#D9480F', group_jitter: '#7048E8', group_datum: '#1F5FBF', none: '#C8CDD3' };

export const SHAPE_COLORS: Record<string, string> = {
  normal: '#2E7D32', tilt: '#C25E00', bow: '#6B3FA0', waist: '#0891B2', barrel: '#65A30D',
  zigzag: '#78350F', twist: '#BE185D', periodic: '#4338CA', s_shape: '#0E7490', step: '#9A3412', kink: '#7C2D12', mixed: WARNING_RED,
};

// RC6 (검토 R0-1, MULTIWINDOW 2.5): the layer roles · the play position · the cause sides (tokens.css --layer-* · --playhead · --side-*)
export const LAYER = { ref: '#5F6B7A', barStart: '#666600', now: '#D100B0', arrow: '#9D0085' } as const;
/** RC8 U-15 · U-16: the growth's level of the design margin it uses — shades of the growth colour (with the words beside: never colour alone). */
export const EFFECT_LEVEL = { none: '#C9CED6', small: '#EBA8DF', big: '#D100B0', grade: '#6E005C', um: '#7E8FD8' } as const; // (um: no design margin — the µm floor)
export const PLAYHEAD = LAYER.now; // the play position is "the layer now" (the same meaning, the same colour): a solid line, ▼ handle, white edge
export const SIDE = { equipment: '#804038', roll: '#243B6B', camera: SUSPECT_COLOR, other: NONE_COLOR } as const;
