// The process side's words (docs/v070/arch/ARCH_08 6.5 — keys under the app id `baro`). Korean UI text.
import { registerTerms } from '../core/terms';

registerTerms({
  'baro.app': 'Sherlock BARo ANDA',
  'baro.kind.fprun': 'FP 연속 차트',
  'baro.group.windows': '창',
  'baro.group.board': '작업판',
  'baro.group.view': '보기',
  'baro.cmd.layout.one': '하나',
  'baro.cmd.layout.two': '좌우',
  'baro.cmd.layout.four': '2 × 2',
  'baro.explorer.datasets': '데이터 세트',
  'baro.explorer.loading': '데이터 세트를 읽는 중',
  'baro.explorer.failed': '데이터 세트를 읽지 못함 — {why}',
  'baro.explorer.notYet': '설비 · 롤 · bar 의 나무는 다음 조각에서',
  'baro.win.more': '창의 명령은 다음 조각에서',
  'baro.k.dataset': '데이터 세트',
  'baro.k.eq': '설비',
  'baro.k.product': '제품 모델',
  'baro.k.roll': '롤',
  'baro.k.bar': 'Bar',
  'baro.unit.bar': 'bar {n}',
  'baro.unit.layer': '{n}층',
  'baro.explorer.others': '다른 데이터 세트',
  'baro.explorer.switchTo': '{name} 으로 바꿈 — 지금 선택은 비움(창은 그대로)',
  'baro.say.switched': '데이터 세트를 바꿨습니다 — 선택한 {n}개를 비움',
  'baro.fprun.notYet': '롤 {n}개 — 차트는 첫 본보기(4단계 차례 4)에서',
}, 'baro');
