// U-184 (검토 S7-94c): the field cards' words in English and Chinese (simplified) — the first words in three languages; every
// other key stays Korean (a key not here falls back to Korean). First drafts by the implementer: the field corrects them in
// config/terms.json (검토 S7-94d — the app lays that file over these). Slots as in Korean; no particle rule here.
import { registerTerms } from '../core/terms';

/** The keys of the cards (what [낱말 표 내보내기] gives — the field's table to correct). */
export const CARD_KEYS = [
  'baro.card.flip.title', 'baro.card.check', 'baro.card.top', 'baro.card.axis.X', 'baro.card.axis.Y', 'baro.card.flip.legend',
  'baro.card.period.all', 'baro.card.period.split', 'baro.card.period.back', 'baro.card.period.mixed',
  'baro.card.shake.title', 'baro.card.shake.this', 'baro.card.shake.others', 'baro.card.shake.all', 'baro.card.shake.target', 'baro.card.shake.rank',
  'baro.cam.band.title', 'baro.cam.band.aria', 'baro.cam.band.none', 'baro.cam.band.rel', 'baro.cam.band.unread',
  'baro.cam.split', 'baro.cam.split.before', 'baro.cam.split.after', 'baro.eqmap.ph.cam_noise', 'baro.eqmap.ph.cam_flip', 'baro.card.flip.fp',
] as const;

export const EN: Record<(typeof CARD_KEYS)[number], string> = {
  'baro.card.flip.title': '{eq} · {cam} · {axis} direction reversed',
  'baro.card.check': 'Check needed',
  'baro.card.top': 'Bar seen from above',
  'baro.card.axis.X': 'X (MD)',
  'baro.card.axis.Y': 'Y (CD)',
  'baro.card.flip.legend': 'Solid = actual movement · Dashed = direction the other three indicate · Green = together · Red = opposite',
  'baro.card.period.all': 'Reversed in every roll ({n} rolls)',
  'baro.card.period.split': '{a} ~ {b} reversed · normal from {c}',
  'baro.card.period.back': '{a} ~ {b} normal · reversed from {c}',
  'baro.card.period.mixed': 'Mixed by roll — see the roll band above',
  'baro.card.shake.title': '{eq} · {cam} shakes a lot',
  'baro.card.shake.this': '{cam} (this camera)',
  'baro.card.shake.others': 'Other three on the same equipment',
  'baro.card.shake.all': 'Median of all cameras',
  'baro.card.shake.target': 'Lower by {v} µm to reach the target (the other three)',
  'baro.card.shake.rank': 'No. {k} from the top of {n} (equipment × camera × axis)',
  'baro.cam.band.title': 'Relation by roll — cell = roll (in time order) · green = together · red = opposite · hatched = cannot be read',
  'baro.cam.band.aria': 'Camera relation by roll',
  'baro.cam.band.none': 'No value',
  'baro.cam.band.rel': 'Relation {v}',
  'baro.cam.band.unread': 'Movement smaller than this camera\'s layer jitter — cannot be read',
  'baro.cam.split': '{name}: different from {d}',
  'baro.cam.split.before': 'Earlier rolls only',
  'baro.cam.split.after': 'Later rolls only',
  'baro.eqmap.ph.cam_noise': 'One camera shakes',
  'baro.eqmap.ph.cam_flip': 'One camera reversed',
  'baro.card.flip.fp': '{n} rolls ▸ FP continuous chart',
};

export const ZH: Record<(typeof CARD_KEYS)[number], string> = {
  'baro.card.flip.title': '{eq} · {cam} · {axis} 方向相反',
  'baro.card.check': '需要确认',
  'baro.card.top': '从上方看的 bar',
  'baro.card.axis.X': 'X(MD)',
  'baro.card.axis.Y': 'Y(CD)',
  'baro.card.flip.legend': '实线 = 实际移动 · 虚线 = 其他三台相机所指的方向 · 绿色 = 一致 · 红色 = 相反',
  'baro.card.period.all': '所有卷都相反（{n} 卷）',
  'baro.card.period.split': '{a} ~ {b} 相反 · 自 {c} 起正常',
  'baro.card.period.back': '{a} ~ {b} 正常 · 自 {c} 起相反',
  'baro.card.period.mixed': '各卷不同 — 请看上方的卷带',
  'baro.card.shake.title': '{eq} · {cam} 抖动大',
  'baro.card.shake.this': '{cam}（本相机）',
  'baro.card.shake.others': '同一设备的其他三台',
  'baro.card.shake.all': '全部相机的中位数',
  'baro.card.shake.target': '需降低 {v} µm 才能达到目标（其他三台）',
  'baro.card.shake.rank': '在 {n} 个（设备 × 相机 × 轴）中从上数第 {k} 个',
  'baro.cam.band.title': '各卷的关系 — 格 = 卷（按时间顺序）· 绿色 = 一致 · 红色 = 相反 · 斜线 = 无法读取',
  'baro.cam.band.aria': '各卷的相机关系',
  'baro.cam.band.none': '无值',
  'baro.cam.band.rel': '关系 {v}',
  'baro.cam.band.unread': '移动小于本相机的层间抖动 — 无法读取',
  'baro.cam.split': '{name}：自 {d} 起不同',
  'baro.cam.split.before': '仅前面的卷',
  'baro.cam.split.after': '仅后面的卷',
  'baro.eqmap.ph.cam_noise': '一台相机抖动',
  'baro.eqmap.ph.cam_flip': '一台相机方向相反',
  'baro.card.flip.fp': '{n} 卷 ▸ FP 连续图',
};

registerTerms(EN, 'baro', 'en');
registerTerms(ZH, 'baro', 'zh-CN');
