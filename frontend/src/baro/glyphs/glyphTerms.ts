// U-186 ① (걸음 0 §3): the picture letters' names and one-line meanings — baro.glyph.<set>.<key> · .tip — in three languages
// (first drafts by the implementer; the field corrects them in config/terms.json · they are in [낱말 표 내보내기]).
import { registerTerms } from '../../core/terms';

type W = Record<string, [string, string]>; // key → [name, one line]
const KO: Record<string, W> = {
  shape: { normal: ['정상', '곧게 쌓임'], tilt: ['경사', '층이 한쪽으로 차례차례 밀림'], bow: ['휨', '가운데가 한쪽으로 불룩'], waist: ['호리병', '가운데가 잘록'],
    barrel: ['배럴', '가운데가 양쪽으로 불룩'], zigzag: ['엇갈림 드리프트', '층마다 좌우로 엇갈림'], twist: ['비틀림', '위로 갈수록 돌아감'], periodic: ['주기', '같은 굽이가 되풀이'],
    s_shape: ['S자', '한쪽으로 휜 뒤 반대로'], step: ['계단', '한 층에서 한 번 뜀'], kink: ['꺾임', '곧다가 한 곳에서 꺾임'] },
  mode: { Tx: ['이동 MD', '판이 MD 로 옮겨짐'], Ty: ['이동 CD', '판이 CD 로 옮겨짐'], Sx: ['간격 MD', '판이 MD 로 늘거나 줄어듦'], Sy: ['간격 CD', '판이 CD 로 늘거나 줄어듦'],
    rot: ['회전', '판이 돌아감'], shear: ['전단', '판이 평행사변형으로 밀림'], Kx: ['사다리꼴 X', '위 · 아래의 폭이 다름'], Ky: ['사다리꼴 Y', '왼쪽 · 오른쪽의 높이가 다름'], Ax: ['가로 밀림', '위 · 아래 변이 MD 로 서로 반대로 밀림'], By: ['세로 밀림', '앞 · 뒤 변이 CD 로 서로 반대로 밀림'] },
  ph: { settle: ['초반 자리 잡기', '롤의 처음 몇 bar 가 자리 잡으며 평평해짐'], radius: ['간격 변화', '롤이 풀리며(바깥 → 심) 간격이 바뀜'], sway: ['사행', '시트가 좌우로 물결치며 감'],
    cam_noise: ['카메라 한 대만 흔들림', '모서리 하나의 값만 흩어짐'], cam_flip: ['카메라가 돌아가 설치됨', '모서리 하나가 두 축 모두 돌아감'], cam_step: ['카메라 시작값이 뜀', '시작값이 한 번 계단처럼 바뀜'],
    jig: ['bar 번호 주기', '같은 무늬가 몇 bar 마다 되풀이(받침)'] },
  solid: { normal: ['정상', '위아래가 곧게 포개짐'], tilt: ['기울기', '위로 갈수록 한쪽으로 밀림'], bow: ['휨', '옆면이 한쪽으로 굽음'], twist: ['비틀림', '위로 갈수록 돌아감'],
    scale_drift: ['간격 흐름', '위로 갈수록 판이 커지거나 작아짐'], scale_profile: ['허리 · 배럴', '가운데 층이 잘록하거나 불룩'], zigzag: ['엇갈림', '층마다 좌우로 엇갈림'],
    shear_drift: ['전단 흐름', '위로 갈수록 평행사변형으로 밀림'], anisotropy: ['이방성', 'MD · CD 의 늘어남이 다름'], periodic: ['주기', '옆면이 물결처럼 되풀이'],
    step: ['계단', '한 층에서 한 번 뜀'], kink: ['꺾임', '곧다가 한 곳에서 꺾임'], overlap: ['겹침 손실', '층이 서로 덜 포개짐'] },
};
const EN: Record<string, W> = {
  shape: { normal: ['Normal', 'Stacked straight'], tilt: ['Tilt', 'Layers shift to one side step by step'], bow: ['Bow', 'The middle bulges to one side'], waist: ['Waist', 'The middle is narrow'],
    barrel: ['Barrel', 'The middle bulges both ways'], zigzag: ['Zigzag drift', 'Layers alternate left and right'], twist: ['Twist', 'Turns more toward the top'], periodic: ['Periodic', 'The same bend repeats'],
    s_shape: ['S-shape', 'Bends one way, then the other'], step: ['Step', 'One jump at one layer'], kink: ['Kink', 'Straight, then bends at one place'] },
  mode: { Tx: ['Shift MD', 'The plate moves in MD'], Ty: ['Shift CD', 'The plate moves in CD'], Sx: ['Spacing MD', 'The plate stretches or shrinks in MD'], Sy: ['Spacing CD', 'The plate stretches or shrinks in CD'],
    rot: ['Rotation', 'The plate turns'], shear: ['Shear', 'The plate leans into a parallelogram'], Kx: ['Trapezoid X', 'Top and bottom widths differ'], Ky: ['Trapezoid Y', 'Left and right heights differ'], Ax: ['Sideways slide', 'Top and bottom sides slide opposite along MD'], By: ['Upright slide', 'Front and back sides slide opposite along CD'] },
  ph: { settle: ['Initial settling', 'The first bars of a roll settle and flatten'], radius: ['Spacing change', 'Spacing changes as the roll unwinds (outside → core)'], sway: ['Meander', 'The sheet runs in a wave from side to side'],
    cam_noise: ['One camera shakes', 'Only one corner\'s values scatter'], cam_flip: ['One camera reversed', 'Only one corner moves the other way'], cam_step: ['Camera start value jumps', 'The start value changes once like a step'],
    jig: ['Bar-number cycle', 'The same pattern repeats every few bars (jig)'] },
  solid: { normal: ['Normal', 'Top and bottom stack straight'], tilt: ['Tilt', 'Shifts to one side toward the top'], bow: ['Bow', 'The sides curve one way'], twist: ['Twist', 'Turns more toward the top'],
    scale_drift: ['Spacing drift', 'The plate grows or shrinks toward the top'], scale_profile: ['Waist · barrel', 'The middle layers are narrow or bulge'], zigzag: ['Zigzag', 'Layers alternate left and right'],
    shear_drift: ['Shear drift', 'Leans into a parallelogram toward the top'], anisotropy: ['Anisotropy', 'MD and CD stretch differently'], periodic: ['Periodic', 'The sides repeat like a wave'],
    step: ['Step', 'One jump at one layer'], kink: ['Kink', 'Straight, then bends at one place'], overlap: ['Overlap loss', 'Layers lie less over each other'] },
};
const ZH: Record<string, W> = {
  shape: { normal: ['正常', '笔直堆叠'], tilt: ['倾斜', '各层逐层偏向一侧'], bow: ['弯曲', '中间向一侧鼓出'], waist: ['细腰', '中间变窄'],
    barrel: ['桶形', '中间向两侧鼓出'], zigzag: ['交错漂移', '各层左右交错'], twist: ['扭转', '越往上转得越多'], periodic: ['周期', '同样的弯曲反复出现'],
    s_shape: ['S形', '先向一侧弯再反向'], step: ['台阶', '在某一层跳变一次'], kink: ['折弯', '先直后在一处折弯'] },
  mode: { Tx: ['平移 MD', '板沿 MD 移动'], Ty: ['平移 CD', '板沿 CD 移动'], Sx: ['间距 MD', '板沿 MD 伸长或缩短'], Sy: ['间距 CD', '板沿 CD 伸长或缩短'],
    rot: ['旋转', '板转动'], shear: ['剪切', '板斜成平行四边形'], Kx: ['梯形 X', '上下宽度不同'], Ky: ['梯形 Y', '左右高度不同'], Ax: ['横向滑移', '上下两边沿 MD 反向滑移'], By: ['纵向滑移', '前后两边沿 CD 反向滑移'] },
  ph: { settle: ['初期定位', '卷的前几个 bar 逐渐定位变平'], radius: ['间距变化', '卷展开时（外 → 芯）间距变化'], sway: ['蛇行', '片材左右波动前进'],
    cam_noise: ['一台相机抖动', '只有一个角的值分散'], cam_flip: ['一台相机方向相反', '只有一个角的移动相反'], cam_step: ['相机起始值跳变', '起始值像台阶一样变一次'],
    jig: ['bar 编号周期', '每隔几个 bar 重复同样的图案（托架）'] },
  solid: { normal: ['正常', '上下笔直重叠'], tilt: ['倾斜', '越往上越偏向一侧'], bow: ['弯曲', '侧面向一侧弯'], twist: ['扭转', '越往上转得越多'],
    scale_drift: ['间距漂移', '越往上板变大或变小'], scale_profile: ['细腰 · 桶形', '中间层变窄或鼓出'], zigzag: ['交错', '各层左右交错'],
    shear_drift: ['剪切漂移', '越往上斜成平行四边形'], anisotropy: ['各向异性', 'MD 与 CD 的伸长不同'], periodic: ['周期', '侧面像波浪一样重复'],
    step: ['台阶', '在某一层跳变一次'], kink: ['折弯', '先直后在一处折弯'], overlap: ['重叠损失', '各层彼此重叠变少'] },
};

const flat = (d: Record<string, W>) => Object.fromEntries(Object.entries(d).flatMap(([set, ks]) => Object.entries(ks).flatMap(([k, [n, tip]]) => [[`baro.glyph.${set}.${k}`, n], [`baro.glyph.${set}.${k}.tip`, tip]])));
/** The glyph words' keys (in [낱말 표 내보내기] with the cards'). */
export const GLYPH_TERM_KEYS = Object.keys(flat(KO));
registerTerms(flat(KO), 'baro');
registerTerms(flat(EN), 'baro', 'en');
registerTerms(flat(ZH), 'baro', 'zh-CN');
export const _forTests = { KO, EN, ZH };
