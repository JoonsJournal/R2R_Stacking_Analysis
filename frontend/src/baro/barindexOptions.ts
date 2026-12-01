// 6단계 걸음 7 — 형상 지수's option (review S6-11 §2: the columns shown, one of three groups — the field survey B1's indices):
// all · shape (tilt · bow · S · edge bow · twist · scale · anisotropy · shear · rotation) · jitter (zigzag · odd / even ·
// envelope · period). The window's. The colour's k comes after 12/1 (U-140).
import type { OptionDef } from '../core/windows/kind';

export const INDEX_GROUP: Record<string, 'shape' | 'jitter'> = {
  tilt_um_per_layer: 'shape', tilt_x_um_per_layer: 'shape', tilt_y_um_per_layer: 'shape', bow_um: 'shape', s_shape_um: 'shape', edge_bow_um: 'shape',
  twist_um_per_100: 'shape', scale_profile_um: 'shape', scale_drift_um_per_100: 'shape', anisotropy_drift_um_per_100: 'shape', anisotropy_profile_um: 'shape',
  shear_drift_um_per_100: 'shape', anisotropy_mean_um: 'shape', shear_mean_um: 'shape', rot_mean_um: 'shape', scale_mean_um: 'shape',
  zigzag_um_per_100: 'jitter', zigzag_alt_rms_um: 'jitter', parity_offset_error_um: 'jitter', period_amp_um: 'jitter', envelope_rms_um: 'jitter', envelope_p99_um: 'jitter',
};
/** The index shown under the group chosen (an index the table does not know: shown under 'all' only). */
export const inGroup = (key: string, g: string): boolean => g === 'all' || INDEX_GROUP[key] === g;

export const BARINDEX_OPTIONS: OptionDef[] = [
  { key: 'cols', term: 'baro.opt.barindex.cols', scope: 'window', type: 'pick', values: ['all', 'shape', 'jitter'].map((id) => ({ id, term: `baro.opt.barindex.cols.${id}` })),
    initial: 'all', calc: false, onTarget: 'keep', place: { tools: 10, ribbon: true, menu: true } },
  // 검토 S7-56b §1-3 (FEEDBACK_1201 B4 — rc8 의 '형상 · 핵심 지수'): rc8's cards (an index a card · its one line · pressed: its 결론) ·
  // the table (now) — 자동: the cards for one bar, the table for several
  { key: 'view', term: 'baro.opt.barindex.view', scope: 'window', type: 'pick', toolsOne: true, values: ['auto', 'card', 'table'].map((id) => ({ id, term: `baro.opt.barindex.view.${id}` })),
    initial: 'auto', calc: false, onTarget: 'keep', place: { tools: 5, detail: true } }, // (not in the quick menu — it made the bar's menu 13 lines (≤ 12 — 차례 0); the tool row and the detail pane have it)
];
