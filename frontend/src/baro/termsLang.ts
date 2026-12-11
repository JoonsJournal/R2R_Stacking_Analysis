// U-184 (검토 S7-94c): the field cards' words in English and Chinese (simplified) — the first words in three languages; every
// other key stays Korean (a key not here falls back to Korean). First drafts by the implementer: the field corrects them in
// config/terms.json (검토 S7-94d — the app lays that file over these). Slots as in Korean; no particle rule here.
import { registerTerms, termIn } from '../core/terms';
import EN_ALL from './lang/en.json';
import ZH_ALL from './lang/zh-CN.json';
import T1211 from './lang/table_1211.json';

/** The keys of the cards (what [낱말 표 내보내기] gives — the field's table to correct). */
export const CARD_KEYS = [
  'baro.card.turn.title', 'baro.card.turn.glyph', 'baro.card.turn.when', 'baro.card.turn.until', 'baro.card.turn.flow', 'baro.card.turn.flowNone', 'baro.card.turn.thin', 'baro.card.turn.score', // (rc7 ② · U-196 the turn card — words from 검토 S7-153a terms_work)
  'baro.card.flip.title', 'baro.card.check', 'baro.card.top', 'baro.card.axis.X', 'baro.card.axis.Y', 'baro.card.flip.legend',
  'baro.card.period.all', 'baro.card.period.split', 'baro.card.period.back', 'baro.card.period.mixed',
  'baro.card.shake.title', 'baro.card.shake.this', 'baro.card.shake.others', 'baro.card.shake.all', 'baro.card.shake.target', 'baro.card.shake.rank',
  'baro.cam.band.title', 'baro.cam.band.aria', 'baro.cam.band.none', 'baro.cam.band.rel', 'baro.cam.band.unread',
  'baro.cam.split', 'baro.cam.split.before', 'baro.cam.split.after', 'baro.eqmap.ph.cam_noise', 'baro.eqmap.ph.cam_flip', 'baro.card.flip.fp',
  'baro.cam.band.multi', 'baro.cam.split.many', 'baro.card.shake.titleSome', 'baro.card.shake.rankUsual', 'baro.card.shake.rolls', 'baro.card.shake.rollsAria', // (검토 S7-96)
  'baro.card.settle.title', 'baro.card.settle.band', 'baro.card.settle.bandAria', 'baro.card.settle.cannot', 'baro.card.settle.found', 'baro.card.settle.none', 'baro.card.settle.first', 'baro.card.settle.at', 'baro.card.settle.nth', 'baro.card.settle.ng', 'baro.card.settle.film', 'baro.card.settle.filmAria', 'baro.card.settle.over', 'baro.card.settle.overAria', 'baro.card.settle.heat', 'baro.card.settle.heatAria', 'baro.card.settle.firstN', 'baro.card.settle.rest', 'baro.card.settle.later', 'baro.card.settle.filmScale', 'baro.card.settle.heatLegend', 'baro.card.settle.repLate', 'baro.card.settle.midOf', 'baro.card.pdf', // (걸음 0 S7 자리 잡기 · S7-107 · S7-108 · 카드 PDF)
  'baro.card.radius.title', 'baro.card.radius.bandAria', 'baro.card.radius.x', 'baro.card.radius.y', 'baro.card.radius.way', 'baro.card.radius.usual', 'baro.card.radius.reverse', 'baro.card.radius.mixed', 'baro.card.radius.usualTip', 'baro.card.radius.reverseTip', 'baro.card.radius.film', 'baro.card.radius.filmAria', 'baro.card.radius.sc', 'baro.card.radius.scBar', 'baro.card.radius.scAria', 'baro.card.radius.outside', 'baro.card.radius.core', 'baro.card.radius.path', 'baro.card.radius.pathAria', 'baro.card.radius.tOut', 'baro.card.radius.tMid', 'baro.card.radius.tCore', 'baro.card.radius.note', 'baro.card.radius.layers', 'baro.card.radius.bars', 'baro.card.radius.noGrade', // (걸음 0 S7 변하는 모양 · S7-116)
  'baro.card.sway.title', 'baro.card.sway.bandAria', 'baro.card.sway.amp', 'baro.card.sway.period', 'baro.card.sway.periodN', 'baro.card.sway.fixed', 'baro.card.sway.unwind', 'baro.card.sway.found', 'baro.card.sway.film', 'baro.card.sway.filmScale', 'baro.card.sway.filmAria', 'baro.card.sway.flow', 'baro.card.sway.flowPlace', 'baro.card.sway.flowAria', 'baro.card.sway.dots', 'baro.card.sway.fold', 'baro.card.sway.foldAria', 'baro.card.sway.noGrade', 'baro.card.sway.note', // (걸음 0 S7 사행 §B-2)
  'baro.cam.grid.title', 'baro.cam.grid.note', 'baro.cam.grid.aria', // (W-1)
] as const;

export const EN: Record<(typeof CARD_KEYS)[number], string> = {
  'baro.card.sway.title': '{eq} · Meander', 'baro.card.sway.bandAria': 'Meander per roll — orange found · grey not seen · hatched cannot tell', 'baro.card.sway.amp': 'Wave', 'baro.card.sway.period': 'Period', 'baro.card.sway.periodN': 'about {n} layers', 'baro.card.sway.fixed': 'Steady', 'baro.card.sway.unwind': 'Shortens as it unwinds — last ÷ first {r}', 'baro.card.sway.found': 'Rolls found', 'baro.card.sway.film': '① One period in six scenes — from above ({roll} · dotted = in place · orange moved out · blue left empty)', 'baro.card.sway.filmScale': 'Wave height {pp} µm = ¼ of the side · numbers below = CD µm at that phase', 'baro.card.sway.filmAria': 'The plate at six phases of one period', 'baro.card.sway.flow': '② From above — across stacked layers · up CD µm (aligned at the start)', 'baro.card.sway.flowPlace': '② From above — across layers in the roll · up CD µm (aligned at the start)', 'baro.card.sway.flowAria': 'The CD path along the roll', 'baro.card.sway.dots': 'Period (layers) — level = steady · falling = shortens as it unwinds', 'baro.card.sway.fold': '③ Folded on the period — across one period · up µm', 'baro.card.sway.foldAria': "Each roll's wave folded on one period", 'baro.card.sway.noGrade': 'NG — no grade data', 'baro.card.sway.note': 'A wave without more NG may not be a problem — within-roll comparison in the impact view (rc6)',
  'baro.card.radius.layers': 'layers · core →', 'baro.card.radius.bars': 'bars · core →', 'baro.card.radius.noGrade': 'NG by thirds — no grade data',
  'baro.card.radius.title': '{eq} · Shape changing as the roll unwinds', 'baro.card.radius.bandAria': 'Per roll — orange found · grey not seen · hatched cannot tell', 'baro.card.radius.x': 'X outside → core', 'baro.card.radius.y': 'Y outside → core', 'baro.card.radius.way': 'Direction', 'baro.card.radius.usual': 'Usual', 'baro.card.radius.reverse': 'Reverse', 'baro.card.radius.mixed': 'Mixed', 'baro.card.radius.usualTip': 'X shrinks and Y grows as it unwinds', 'baro.card.radius.reverseTip': 'X grows and Y shrinks as it unwinds', 'baro.card.radius.film': '① Six places along the roll — from above ({roll} · dotted = the core\'s shape · orange grown · blue shrunk)', 'baro.card.radius.filmAria': 'The plate at six places along the roll', 'baro.card.radius.sc': '② Across stacked layers · up µm from the core — X orange ● · Y blue ■', 'baro.card.radius.scBar': '② Across bar order · up µm from the core — X orange ● · Y blue ■', 'baro.card.radius.scAria': 'X and Y meet at the core along the roll', 'baro.card.radius.outside': 'Outside', 'baro.card.radius.core': 'Core', 'baro.card.radius.path': '③ The shape\'s path — across X · up Y (µm from the core) · ○ outside → ▶ core', 'baro.card.radius.pathAria': 'Each roll\'s shape on its way to the core', 'baro.card.radius.tOut': 'Outer ⅓', 'baro.card.radius.tMid': 'Middle ⅓', 'baro.card.radius.tCore': 'Core ⅓', 'baro.card.radius.note': 'Bar size differs X {x} · Y {y} µm — may become cutting variation · within-roll comparison · size spread in the impact view (rc6)',
  'baro.card.pdf': 'As PDF',
  'baro.cam.grid.title': 'Do the cameras move together?', 'baro.cam.grid.note': '1 = together · −1 = opposite · red = the flipped camera\'s row · column — moving together is not a cause', 'baro.cam.grid.aria': 'How the cameras move together — 1 together · −1 opposite',
  'baro.card.settle.repLate': 'This roll settles at bar {n}', 'baro.card.settle.midOf': 'middle of {k} rolls',
  'baro.card.settle.filmScale': 'Largest offset {big} µm = ¼ of the side · numbers below = µm per bar', 'baro.card.settle.heatLegend': 'Light 0 — dark {top} µm · white edge = after a long stop',
  'baro.card.settle.title': '{eq} · Settling at the start', 'baro.card.settle.band': 'Roll {k} / {n}', 'baro.card.settle.bandAria': 'Settling per roll — red found · grey not seen · hatched cannot tell', 'baro.card.settle.cannot': '{roll} — cannot tell', 'baro.card.settle.found': '{roll} — settling {a} µm', 'baro.card.settle.none': '{roll} — not seen', 'baro.card.settle.first': 'First bar\'s offset', 'baro.card.settle.at': 'Settled at', 'baro.card.settle.nth': 'bar {n}', 'baro.card.settle.ng': 'NG of the first {n} bars vs the rest', 'baro.card.settle.film': '① First eight bars from above ({roll} · exaggerated)', 'baro.card.settle.filmAria': 'The first eight bars seen from above', 'baro.card.settle.over': '② Roll starts laid over — across bar order · up offset from its level (µm)', 'baro.card.settle.overAria': 'Each roll\'s start — middle line and band', 'baro.card.settle.heat': '③ Rolls × first 12 bars — size of offset · white edge = after a long stop', 'baro.card.settle.heatAria': 'Offset of the first 12 bars per roll', 'baro.card.settle.firstN': 'First {n} bars', 'baro.card.settle.rest': 'The rest', 'baro.card.settle.later': 'Within-roll comparison: in the impact view (rc6)',
  'baro.card.turn.title': '{eq} · {cam} · installed turned {turn}°',
  'baro.card.turn.glyph': 'Faint = correct installation · strong = now',
  'baro.card.turn.when': 'From the roll of {since} · {n} rolls',
  'baro.card.turn.until': ' · correct from the roll of {until}',
  'baro.card.turn.flow': 'Movement {m} · flow {f} (correct {ok})',
  'baro.card.turn.flowNone': 'Cannot be read from the flow',
  'baro.card.turn.thin': 'Rolls read {n} / {of} — check on site',
  'baro.card.turn.score': 'Score {s} ({turn}°) · second {s2} ({h2}) · {axes} · roll {n} / {of}',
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
  'baro.card.shake.rank': 'No. {k} from the top of all {n} cameras ({ax} direction)',
  'baro.card.shake.rankUsual': 'Usually (median of rolls) No. {k} from the top of all {n} cameras ({ax} direction)',
  'baro.card.shake.titleSome': '{eq} · {cam} shakes a lot in {k} / {n} rolls',
  'baro.card.shake.rolls': 'By roll (in time order) — bar = this camera · red = rolls the verdict saw · line = median of the other three',
  'baro.card.shake.rollsAria': 'Shaking by roll',
  'baro.cam.band.title': 'Relation by roll — cell = roll (in time order) · green = together · red = opposite (this camera only) · purple dots = several apart (not a camera flip) · hatched = cannot be read',
  'baro.cam.band.multi': '{k} cameras move against each other on this axis — may be a shape of the bar such as spacing or turning',
  'baro.cam.split.many': '{ax}: the relation of {n} cameras differs from {d}',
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
  'baro.card.sway.title': '{eq} · 蛇行', 'baro.card.sway.bandAria': '每卷蛇行 — 橙色 发现 · 灰色 未出现 · 斜线 无法判断', 'baro.card.sway.amp': '波动', 'baro.card.sway.period': '周期', 'baro.card.sway.periodN': '约 {n} 层', 'baro.card.sway.fixed': '始终相同', 'baro.card.sway.unwind': '越展开越短 — 末 ÷ 初 {r}', 'baro.card.sway.found': '发现的卷', 'baro.card.sway.film': '① 一个周期的六个场景 — 俯视 ({roll} · 虚线 = 原位 · 橙色 移出部分 · 蓝色 空出部分)', 'baro.card.sway.filmScale': '波高 {pp} µm = 边长的 ¼ · 下方数字 = 该相位的 CD µm', 'baro.card.sway.filmAria': '一个周期六个相位的板', 'baro.card.sway.flow': '② 俯视路径 — 横轴 累计层数 · 纵轴 CD µm (起点对齐)', 'baro.card.sway.flowPlace': '② 俯视路径 — 横轴 卷内层 · 纵轴 CD µm (起点对齐)', 'baro.card.sway.flowAria': '沿卷在 CD 方向的往返路径', 'baro.card.sway.dots': '周期(层) — 水平 = 始终相同 · 下降 = 越展开越短', 'baro.card.sway.fold': '③ 按周期折叠 — 横轴 一个周期内 · 纵轴 µm', 'baro.card.sway.foldAria': '每卷按一个周期折叠的波', 'baro.card.sway.noGrade': 'NG — 无等级数据', 'baro.card.sway.note': '有波动但 NG 未增加时可能不是问题 — 同卷内比较见影响视图 (rc6)',
  'baro.card.radius.layers': '层 · 芯 →', 'baro.card.radius.bars': 'bar · 芯 →', 'baro.card.radius.noGrade': '三等分的 NG — 无等级数据',
  'baro.card.radius.title': '{eq} · 随卷展开而变化的形状', 'baro.card.radius.bandAria': '每卷 — 橙色 发现 · 灰色 未出现 · 斜线 无法判断', 'baro.card.radius.x': 'X 外 → 芯', 'baro.card.radius.y': 'Y 外 → 芯', 'baro.card.radius.way': '方向', 'baro.card.radius.usual': '常见', 'baro.card.radius.reverse': '相反', 'baro.card.radius.mixed': '混合', 'baro.card.radius.usualTip': '越展开 X 越小 Y 越大', 'baro.card.radius.reverseTip': '越展开 X 越大 Y 越小', 'baro.card.radius.film': '① 沿卷六处 — 俯视 ({roll} · 虚线 = 芯的形状 · 橙色 变大 · 蓝色 变小)', 'baro.card.radius.filmAria': '沿卷六处的板', 'baro.card.radius.sc': '② 横轴 累计层数 · 纵轴 相对芯的 µm — X 橙 ● · Y 蓝 ■', 'baro.card.radius.scBar': '② 横轴 bar 顺序 · 纵轴 相对芯的 µm — X 橙 ● · Y 蓝 ■', 'baro.card.radius.scAria': 'X · Y 沿卷汇向芯', 'baro.card.radius.outside': '外', 'baro.card.radius.core': '芯', 'baro.card.radius.path': '③ 形状的路径 — 横 X · 纵 Y(相对芯的 µm) · ○ 外 → ▶ 芯', 'baro.card.radius.pathAria': '各卷形状走向芯的路径', 'baro.card.radius.tOut': '外 ⅓', 'baro.card.radius.tMid': '中 ⅓', 'baro.card.radius.tCore': '芯 ⅓', 'baro.card.radius.note': 'bar 尺寸差 X {x} · Y {y} µm — 可能成为切割偏差 · 同卷内比较 · 尺寸离散见影响视图 (rc6)',
  'baro.card.pdf': '导出 PDF',
  'baro.cam.grid.title': '相机之间是否同步移动', 'baro.cam.grid.note': '1 = 同向 · −1 = 反向 · 红色 = 反转相机的行 · 列 — 同步不等于原因', 'baro.cam.grid.aria': '相机之间同步移动的程度 — 1 同向 · −1 反向',
  'baro.card.settle.repLate': '该卷在第 {n} 个 bar 稳定', 'baro.card.settle.midOf': '{k} 卷的中位数',
  'baro.card.settle.filmScale': '最大偏移 {big} µm = 边长的 ¼ · 下方数字 = 每个 bar 的 µm', 'baro.card.settle.heatLegend': '浅 0 — 深 {top} µm · 白框 = 长时间停机后',
  'baro.card.settle.title': '{eq} · 初期稳定', 'baro.card.settle.band': '卷 {k} / {n}', 'baro.card.settle.bandAria': '每卷的初期稳定 — 红色 发现 · 灰色 未出现 · 斜线 无法判断', 'baro.card.settle.cannot': '{roll} — 无法判断', 'baro.card.settle.found': '{roll} — 初期稳定 {a} µm', 'baro.card.settle.none': '{roll} — 未出现', 'baro.card.settle.first': '首个 bar 的偏移', 'baro.card.settle.at': '稳定于', 'baro.card.settle.nth': '第 {n} 个 bar', 'baro.card.settle.ng': '前 {n} 个 bar 与其余的 NG', 'baro.card.settle.film': '① 前八个 bar 俯视 ({roll} · 放大)', 'baro.card.settle.filmAria': '前八个 bar 的俯视图', 'baro.card.settle.over': '② 对齐各卷起点重叠 — 横轴 bar 顺序 · 纵轴 相对自身水平的偏移 (µm)', 'baro.card.settle.overAria': '各卷起点 — 中线与区间', 'baro.card.settle.heat': '③ 卷 × 前 12 个 bar — 偏移大小 · 白框 = 长时间停机后', 'baro.card.settle.heatAria': '各卷前 12 个 bar 的偏移', 'baro.card.settle.firstN': '前 {n} 个 bar', 'baro.card.settle.rest': '其余', 'baro.card.settle.later': '同卷内比较：见影响视图 (rc6)',
  'baro.card.turn.title': '{eq} · {cam} · 安装旋转了 {turn}°',
  'baro.card.turn.glyph': '浅色 = 正确安装 · 深色 = 当前',
  'baro.card.turn.when': '自 {since} 的卷起 · {n} 个卷',
  'baro.card.turn.until': ' · 自 {until} 的卷起正确',
  'baro.card.turn.flow': '移动 {m} · 流 {f}(正确 {ok})',
  'baro.card.turn.flowNone': '无法从流读取',
  'baro.card.turn.thin': '已读取卷 {n} / {of} — 请现场确认',
  'baro.card.turn.score': '得分 {s}({turn}°) · 第二 {s2}({h2}) · {axes} · 卷 {n} / {of}',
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
  'baro.card.shake.rank': '在全部 {n} 台相机中从上数第 {k} 台（{ax} 方向）',
  'baro.card.shake.rankUsual': '平时（各卷中位数）在全部 {n} 台相机中从上数第 {k} 台（{ax} 方向）',
  'baro.card.shake.titleSome': '{eq} · {cam} 在 {k} / {n} 卷中抖动大',
  'baro.card.shake.rolls': '各卷（按时间顺序）— 柱 = 本相机 · 红色 = 判定所见的卷 · 线 = 其他三台的中位数',
  'baro.card.shake.rollsAria': '各卷的抖动',
  'baro.cam.band.title': '各卷的关系 — 格 = 卷（按时间顺序）· 绿色 = 一致 · 红色 = 相反（仅本相机）· 紫色点 = 多台交错（非相机反向）· 斜线 = 无法读取',
  'baro.cam.band.multi': '此轴上 {k} 台相机彼此反向移动 — 可能是 bar 的间距 · 旋转等形状',
  'baro.cam.split.many': '{ax}：自 {d} 起 {n} 台相机的关系不同',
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

// U-199 (검토 S7-152e · 153a): every word in English (the Philippines) and simplified Chinese — the reviewer's tables as given
// (docs/v070_review/terms_work · rc6 17570e5e's 2,465 keys · never edited here: what to change goes to NOW, the reviewer changes it).
// Laid after the drafts above (the reviewer's word wins); the field's config/terms.json lays over both. Keys made since rc6 are
// the missing-key list (lang/missing.json — the reviewer fills them).
for (const [l, all] of [['en', EN_ALL], ['zh-CN', ZH_ALL]] as const) {
  const by: Record<string, Record<string, string>> = {};
  for (const [k, v] of Object.entries(all as Record<string, string>)) (by[k.split('.')[0]] ??= {})[k] = v;
  for (const [owner, words] of Object.entries(by)) registerTerms(words, owner, l);
}

// (U-199 · 검토 S7-175 §5: the reviewer's table of the keys made after rc6 — as given · a key whose Korean has changed since the
//  table was made is left out (on the missing list, for the next table))
export function applyTable1211(): void { // (called once the Korean words are in — baro/terms' end: a module's imports run before its body)
  for (const [k, row] of Object.entries((T1211 as { keys: Record<string, { ko: string; en: string; 'zh-CN': string }> }).keys)) {
  if (termIn(k, 'ko') !== row.ko) continue;
  registerTerms({ [k]: row.en }, k.split('.')[0], 'en');
  registerTerms({ [k]: row['zh-CN'] }, k.split('.')[0], 'zh-CN');
  }
}
