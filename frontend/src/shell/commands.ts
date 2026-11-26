// v0.7.0 G2 (docs/v070/V070_04 2장 · 5장): the command list and the ribbon made of it. A command is an address change
// (done here), or a command a screen offers (commandBus.useOffer next to the screen's own button — the same handler).
// U-46: what comes after the demo keeps its place, off ("시연 뒤"). U-50: nothing new is made here.
import { type Cmd, type CmdCtx, type Dom } from './cmdCore';
import { openLayout, remembered } from '../lib/windowLayout';
import { useUI } from '../store';
import { explorerShown, setExplorerShown } from './explorerShown';
import { docTabs } from './docTabs';
import { detail } from './detailState';
import { present } from './present';
import { dbWindow } from './dbWindowState';
import { setTheme, theme } from '../lib/theme';
import { startPanel } from './startPanel';

export { cmdState, runCmd } from './cmdCore';
export type { Cmd, CmdCtx } from './cmdCore';

const AFTER = '시연 뒤에 엽니다 (U-46)';
const RC3 = '다음 시험판(rc3)에서 엽니다';

const onRoll = /^\/roll\//;
const onBar = /^\/bar\//;
const onEq = /^\/equipment/;
const onCause = /^\/cause/;

const ROLL = { path: onRoll, name: '롤 분석 화면', open: (c: CmdCtx) => c.screen('/roll') };
const BAR = { path: onBar, name: 'Bar 분석 화면', open: (c: CmdCtx) => c.screen('/bar') };
const EQ = { path: onEq, name: '설비 분석 화면', open: (c: CmdCtx) => c.screen('/equipment') };
const DATA = { path: /^\/data/, name: '① 데이터 화면', open: (c: CmdCtx) => c.screen('/data') };
const CAUSE = { path: onCause, name: '원인 분석 화면', open: (c: CmdCtx) => c.screen('/cause') };

/** ② 의 [타임라인 | 설비 비교] = ?view= on ② (elsewhere: ② at its last address with that view) */
function eqView(view: 'compare' | null): Pick<Cmd, 'on' | 'run'> {
  return {
    on: (c) => onEq.test(c.path) && (c.sp.get('view') ?? null) === view,
    run: (c) => {
      if (onEq.test(c.path)) { c.setParams({ view }); return; }
      const [path, q = ''] = c.screenHref('/equipment').split('?', 2);
      const sp = new URLSearchParams(q);
      if (view) sp.set('view', view); else sp.delete('view');
      c.go(`${path}?${sp}`);
    },
  };
}

/** a roll-view lower tab: on ③ change ?tab=, elsewhere open ③ (its last address) on that tab */
function rollTab(id: string, label: string, icon: Cmd['icon'], tab: string, desc: string): Cmd {
  return {
    id, label, icon, dom: 'ro', desc,
    on: (c) => onRoll.test(c.path) && (c.sp.get('tab') ?? 'fprun') === tab,
    run: (c) => {
      if (onRoll.test(c.path)) c.setParams({ tab });
      else {
        const [path, q = ''] = c.screenHref('/roll').split('?', 2);
        const sp = new URLSearchParams(q);
        sp.set('tab', tab);
        c.go(`${path}?${sp}`);
      }
    },
  };
}

const list: Cmd[] = [
  // ── screens (the old side bar's steps) ──
  { id: 'go.data', label: '데이터\n세트', icon: 'o-db', dom: 'no', desc: '받아 둔 데이터 세트 — 고르기 · 삭제 · 받기 (① 데이터)', run: (c) => c.screen('/data'), on: (c) => c.path.startsWith('/data') },
  { id: 'go.equipment', label: '설비 분석\n으로', icon: 'a-timeline', dom: 'eq', desc: '② 적층 설비 보기', run: (c) => c.screen('/equipment') },
  { id: 'go.roll', label: '롤 분석\n으로', icon: 'o-ro', dom: 'ro', desc: '③ 롤 보기 — 마지막에 본 설비 · 제품 모델 · 롤', run: (c) => c.screen('/roll') },
  { id: 'go.bar', label: 'Bar 분석\n으로', icon: 'o-ba', dom: 'ba', desc: '④ Bar 보기 — 마지막에 본 bar', run: (c) => c.screen('/bar') },
  { id: 'go.cause', label: '원인 분석\n으로', icon: 'a-verdict', dom: 'ca', desc: '⑤ 원인 분석 — 마지막에 본 설비 · 롤', run: (c) => c.screen('/cause') },

  // ── file / home ──
  { id: 'data.db', label: 'DB 연결', icon: 'a-dbin', dom: 'no', desc: 'DB 에서 받기 — 사이트 · 범위 · 미리보기 · 받기 (창, 닫아도 받기는 계속)', run: () => dbWindow.open() },
  { id: 'data.file', label: '파일 열기', icon: 'a-filein', dom: 'no', desc: 'CSV 파일 · 폴더에서 읽기 (① 데이터의 파일 로드)', screen: DATA },
  { id: 'ws.save', label: '작업 공간\n저장', icon: 'save', dom: 'no', desc: '지금 고른 것 · 창 배열을 파일로', later: AFTER },
  { id: 'ws.open', label: '작업 공간\n열기', icon: 'folder', dom: 'no', desc: '저장한 작업 공간 열기', later: AFTER },
  { id: 'home.add', label: '도구 추가', icon: 'plus', dom: 'no', desc: '홈에 단추 더하기', later: AFTER },
  { id: 'home.edit', label: '홈 편집', icon: 'tool', dom: 'no', desc: '홈의 단추 차례 · 빼기', later: AFTER },
  { id: 'find.search', label: '찾기', icon: 'search', dom: 'no', desc: '설비 · 제품 모델 · 롤 · Bar · 기능 찾기 (Ctrl K)', later: RC3 },
  { id: 'find.goto', label: '이동', icon: 'goto', dom: 'no', desc: '설비 · 롤 · Bar · 층을 적어 곧바로', later: RC3 },
  { id: 'find.bookmark', label: '책갈피', icon: 'star', dom: 'no', desc: '자주 가는 곳', later: AFTER },
  { id: 'export.img', label: '그림으로', icon: 'img', dom: 'no', desc: '지금 쓰는 차트를 그림(PNG)으로', later: AFTER },
  { id: 'export.xlsx', label: 'Excel 로', icon: 'xls', dom: 'no', desc: '지금 화면의 표 · 차트를 Excel 로 (FP 연속 차트 · 품질 보고서)',
    screen: { path: /^\/(equipment|roll\/)/, name: '② 설비 · ③ 롤 분석 화면', missing: '이 화면에는 Excel 로 내보낼 표가 없습니다 (② 품질 보고서 · ③ FP 연속 차트)' } },
  { id: 'export.md', label: 'Markdown\n으로', icon: 'md', dom: 'no', desc: '진단을 Markdown 문서로',
    screen: { path: /^\/roll\//, name: '③ 롤 분석 화면', missing: '진단을 연 뒤에 씁니다 (롤 분석 › 진단)' } },

  // ── equipment ──
  { id: 'eq.timeline', label: '타임라인', icon: 'a-timeline', dom: 'eq', desc: '설비마다 bar 가 쌓인 때 (② 타임라인)', ...eqView(null) },
  { id: 'eq.compare', label: '설비 비교', icon: 'a-compare', dom: 'eq', desc: '설비 둘 이상을 나란히 (② 비교)', ...eqView('compare') },
  { id: 'eq.report', label: '품질\n보고서', icon: 'a-report', dom: 'eq', desc: '설비 · 롤 · bar 의 등급 분포와 주 요인 (xlsx)', screen: EQ },

  // ── roll ──
  { id: 'roll.matrix', label: '롤\n매트릭스', icon: 'a-matrix', dom: 'ro', desc: '롤 × bar 위치의 칸 (③ 위쪽)', screen: ROLL },
  rollTab('roll.fprun', 'FP 연속\n차트', 'a-fprun', 'fprun', '층이 쌓이는 동안 카메라마다 FP 가 움직인 모습'),
  rollTab('roll.trend', '롤 경향', 'a-trend', 'trend', '롤 안에서 bar 마다 자라는 양 (bar 8개 이상이라야 판정)'),
  rollTab('roll.datum', 'Datum\n추세', 'a-datum', 'datum', 'bar 마다 Datum 의 움직임'),
  rollTab('roll.layers', '층\n히트맵', 'a-heat', 'layers', '층 × bar 의 값'),
  rollTab('roll.pooled', '풀링\n추세', 'a-pool', 'pooled', '고른 롤들을 모은 추세'),
  rollTab('roll.chain', '품질\n사슬', 'a-chain', 'chain', '점 → 층 → 등급'),
  rollTab('roll.margin', '마진·Grade', 'a-margin', 'margin', '설계 마진에 대한 쓴 몫과 등급'),
  { id: 'roll.anim', label: '애니메이션', icon: 'a-anim', dom: 'ro', desc: '층이 쌓이는 모습을 재생 (별도 창)', screen: ROLL },
  { id: 'roll.diag', label: '진단', icon: 'info', dom: 'ro', desc: '이 롤의 결론 · 근거 · 확인할 것', screen: ROLL },
  { id: 'roll.side', label: '나란히', icon: 'llr', dom: 'ro', desc: '롤 분석의 차트 둘 이상을 나란히', screen: ROLL },

  // ── bar ──
  { id: 'bar.3d', label: '3D 보기', icon: 'a-3d', dom: 'ba', desc: 'bar 의 층을 쌓은 모양', screen: BAR },
  { id: 'bar.layers', label: '층 성분', icon: 'a-layers', dom: 'ba', desc: '층마다 Tx · Ty · Sx · Sy …', screen: BAR },
  { id: 'bar.index', label: '형상\n지수', icon: 'a-index', dom: 'ba', desc: 'bar 의 형상 지수', screen: BAR },
  { id: 'bar.water', label: '요인\n폭포', icon: 'a-water', dom: 'ba', desc: '마진을 쓴 요인의 몫', screen: BAR },
  { id: 'bar.fp', label: 'FP 창', icon: 'a-fp', dom: 'ba', desc: '카메라 넷의 FP 창', screen: BAR },

  // ── cause ──
  { id: 'cause.verdict', label: '판정', icon: 'a-verdict', dom: 'ca', desc: '설비 쪽인지 롤 쪽인지', screen: CAUSE },
  { id: 'cause.cand', label: '후보', icon: 'a-cand', dom: 'ca', desc: '원인 후보의 순위', screen: CAUSE },
  { id: 'cause.table', label: '설비 × 롤\n표', icon: 'a-eqroll', dom: 'ca', desc: '설비 대 롤 표', screen: CAUSE },
  { id: 'cause.data', label: '설비\n기록', icon: 'a-data', dom: 'ca', desc: '설비 기록 (자료)', screen: CAUSE },
  { id: 'cause.copy', label: '보고서 복사', icon: 'copy', dom: 'ca', desc: '원인 분석 보고서를 글로 복사', screen: CAUSE },

  // ── tools / view / help ──
  { id: 'tool.tune', label: '조정 요약', icon: 'a-tune', dom: 'no', desc: '롤 경향의 조정 요약 · 1 · 2 · 3 % 견주기 (① 데이터)', screen: { ...DATA, missing: '조정 요약은 데이터 세트가 열려 있을 때 ① 에 있습니다' } },
  { id: 'tool.layout', label: '기억한\n배치 열기', icon: 'newwin', dom: 'no', desc: '별도 창들을 기억한 자리에 다시 엶 (기억하기는 화면 줄의 [창 배치 ▾])',
    off: () => (remembered().length ? null : '기억한 별도 창이 없습니다 — 별도 창을 연 뒤 [창 배치 ▾] 에서 기억'), run: () => { openLayout(); } },
  // ── windows (③ offers the layouts — V070_06 3장) ──
  { id: 'view.newtab', label: '새 창', icon: 'newwin', dom: 'no', desc: '지금 탭을 하나 더 (문서 탭 [+])', run: () => docTabs.duplicate() },
  { id: 'win.fit', label: '모두 정렬', icon: 'fit', dom: 'ro', desc: '열린 창 수에 맞는 배열 (배열 맞춤)', screen: { ...ROLL, missing: '롤 분석에서 제품 모델을 고른 뒤에 씁니다' } },
  { id: 'win.one', label: '하나', icon: 'l1', dom: 'ro', desc: '창 하나 (롤 분석)', screen: { ...ROLL, missing: '롤 분석에서 제품 모델을 고른 뒤에 씁니다' } },
  { id: 'win.lr', label: '좌우', icon: 'llr', dom: 'ro', desc: '둘을 나란히 (롤 분석)', screen: { ...ROLL, missing: '롤 분석에서 제품 모델을 고른 뒤에 씁니다' } },
  { id: 'win.tb', label: '위아래', icon: 'ltb', dom: 'ro', desc: '둘 이상을 위아래로 (rc6 의 나란히)', screen: { ...ROLL, missing: '롤 분석에서 제품 모델을 고른 뒤에 씁니다' } },
  { id: 'win.g22', label: '2 × 2', icon: 'l22', dom: 'ro', desc: '넷 (롤 분석)', screen: { ...ROLL, missing: '롤 분석에서 제품 모델을 고른 뒤에 씁니다' } },
  { id: 'win.l13', label: '1 + 3', icon: 'l13', dom: 'ro', desc: '큰 창 하나와 작은 창들 (롤 분석)', screen: { ...ROLL, missing: '롤 분석에서 제품 모델을 고른 뒤에 씁니다' } },
  // ── a chart's tool row (ChartTools offers them — the chart pressed last answers; G4: the active window) ──
  ...chartCmds(),
  { id: 'view.explorer', label: '탐색기', icon: 'sbl', dom: 'no', desc: '왼쪽의 탐색기 켜고 끄기', on: () => explorerShown(), run: () => setExplorerShown(!explorerShown()) },
  { id: 'view.detail', label: '상세 창', icon: 'sbr', dom: 'no', desc: '오른쪽의 상세 창 켜고 끄기 (두 번 클릭으로도 열림)', on: () => detail.get().open, run: () => detail.toggle() },
  { id: 'view.light', label: '밝게', icon: 'sun', dom: 'no', desc: '밝은 화면 (제목 줄의 테마 단추와 같음)', on: () => theme() === 'light', run: () => setTheme('light') },
  { id: 'view.dark', label: '어둡게', icon: 'moon', dom: 'no', desc: '어두운 화면 (제목 줄의 테마 단추와 같음)', on: () => theme() === 'dark', run: () => setTheme('dark') },
  // (rc1 field F8: closing it the other way left the menus gone — off in this build, its reason said; the fix in 8단계)
  { id: 'view.present', label: '발표 보기', icon: 'eye', dom: 'no', later: '이번 판에서는 준비 중 — 발표 보기에서 나오는 길을 고치는 중', desc: '탐색기 · 상세 창을 접고 리본은 탭 줄만, 틀의 글자 1.15 배 — Esc 로 돌아옴. 화면 전체를 더 크게는 브라우저 확대(Ctrl +)', on: () => present.on(), run: () => present.toggle() },
  { id: 'view.start', label: '시작', icon: 'home', dom: 'no', desc: '네 분석의 큰 단추와 최근에 본 것', run: () => startPanel.open() },
  { id: 'help.changes', label: '바뀐 것', icon: 'book', dom: 'no', desc: '이번 버전에서 바뀐 것', run: (c) => c.panel('changes') },
  { id: 'help.about', label: '정보', icon: 'info', dom: 'no', desc: '버전 · 데이터 세트 · 이 브라우저', run: (c) => c.panel('about') },
  { id: 'help.docs', label: '설명서', icon: 'help', dom: 'no', desc: '시작하기 · 형상 지표 · 분석 방법 · 조작', later: AFTER },
  { id: 'help.keys', label: '단축키', icon: 'kbd', dom: 'no', desc: '마우스 · 키보드 조작 대조표', later: AFTER },
];

function chartCmds(): Cmd[] {
  const S = { path: /^\/(roll|bar)\//, name: '③ 롤 · ④ Bar 분석 화면', missing: '차트를 한 번 누른 뒤에 씁니다 (그 차트의 도구 줄)' };
  const par = (k: 'all' | 'odd' | 'even', label: string): Cmd => ({ id: `chart.parity.${k}`, label, icon: k === 'all' ? 'l1' : k === 'odd' ? 'ltb' : 'ltb', dom: 'no',
    desc: '층: 전체 · 홀수층 · 짝수층 (프로그램 전체의 하나)', on: () => useUI.getState().parity === k, run: () => useUI.getState().set({ parity: k }) });
  return [
    { id: 'chart.value.raw', label: '측정값', icon: 'check', dom: 'no', desc: '값 종류: 측정값', screen: { ...S, missing: '값 종류는 FP 연속 차트에서 고릅니다' } },
    { id: 'chart.value.actual', label: '보정값', icon: 'check', dom: 'no', desc: '값 종류: 보정값(측정값과 같음, 보정한 bar 만 다름)', screen: { ...S, missing: '값 종류는 FP 연속 차트에서 고릅니다' } },
    { id: 'chart.value.rel', label: 'Datum 상대값', icon: 'check', dom: 'no', desc: '값 종류: Datum 상대값', screen: { ...S, missing: '값 종류는 FP 연속 차트에서 고릅니다' } },
    par('all', '전체 층'), par('odd', '홀수층'), par('even', '짝수층'),
    { id: 'chart.tool.zoom', label: '확대 · 축소', icon: 'zin', dom: 'no', desc: '끌어서 확대 · 휠로 축소 (차트의 도구)', screen: S },
    { id: 'chart.full', label: '전체 보기', icon: 'fit', dom: 'no', desc: '가로 전체 범위 (Home)', screen: S },
    { id: 'chart.fit', label: '값 맞춤', icon: 'fity', dom: 'no', desc: '세로 축을 보이는 값에 맞춤', screen: S },
    { id: 'chart.tool.select', label: '구간 선택', icon: 'span', dom: 'no', desc: '끌어서 구간을 고름 (차트의 도구)', screen: S },
    { id: 'chart.tool.pan', label: '이동', icon: 'pan', dom: 'no', desc: '끌어서 옮김 (차트의 도구)', screen: S },
    { id: 'chart.bar', label: 'Bar 보기', icon: 'o-ba', dom: 'ba', desc: '고른 점 · 구간의 bar 를 Bar 분석에서 엶', screen: S },
  ];
}

export const COMMANDS: Record<string, Cmd> = Object.fromEntries(list.map((c) => [c.id, c]));

/** a big button id, or a column of up to three small button ids */
export type RibbonItem = string | string[];
export type RibbonTab = { id: string; label: string; dom?: Dom; soon?: string; groups: { label: string; items: RibbonItem[] }[] };

export const RIBBON: RibbonTab[] = [
  { id: 'file', label: '파일', groups: [
    { label: '데이터', items: ['go.data', 'data.db', 'data.file'] },
    { label: '작업 공간', items: ['ws.save', 'ws.open'] },
    { label: '내보내기', items: [['export.img', 'export.xlsx', 'export.md']] },
    { label: '정보', items: ['help.about'] },
  ] },
  { id: 'home', label: '홈', groups: [
    { label: '시작', items: ['view.start'] },
    { label: '데이터 가져오기', items: ['data.db', 'data.file'] },
    { label: '저장', items: ['ws.save'] },
    { label: '자주 쓰는 도구', items: ['roll.fprun', 'roll.trend', 'bar.3d', 'cause.verdict', 'eq.report', ['home.add', 'home.edit']] },
    { label: '찾기', items: [['find.search', 'find.goto', 'find.bookmark']] },
    { label: '내보내기', items: [['export.img', 'export.xlsx', 'export.md']] },
  ] },
  { id: 'eq', label: '설비 분석', dom: 'eq', groups: [
    { label: '보기', items: ['eq.timeline', 'eq.compare'] },
    { label: '품질', items: ['eq.report', 'roll.margin'] },
    { label: '넘기기', items: ['go.roll'] },
  ] },
  { id: 'ro', label: '롤 분석', dom: 'ro', groups: [
    { label: '개요', items: ['roll.matrix'] },
    { label: '층 흐름', items: ['roll.fprun', 'roll.trend', 'roll.datum'] },
    { label: '분포', items: ['roll.layers', 'roll.pooled'] },
    { label: '품질', items: ['roll.chain', 'roll.margin'] },
    { label: '값 종류', items: [['chart.value.raw', 'chart.value.actual', 'chart.value.rel']] },
    { label: '층', items: [['chart.parity.all', 'chart.parity.odd', 'chart.parity.even']] },
    { label: '확대 · 선택', items: [['chart.tool.zoom', 'chart.full', 'chart.fit'], ['chart.tool.select', 'chart.tool.pan', 'chart.bar']] },
    { label: '보기', items: [['roll.diag', 'roll.side']] },
    { label: '재생', items: ['roll.anim'] },
    { label: '넘기기', items: ['go.bar', 'go.cause'] },
  ] },
  { id: 'ba', label: 'Bar 분석', dom: 'ba', groups: [
    { label: '형상', items: ['bar.3d', 'bar.layers'] },
    { label: '지표', items: ['bar.index', 'bar.water'] },
    { label: '카메라', items: ['bar.fp'] },
    { label: '층', items: [['chart.parity.all', 'chart.parity.odd', 'chart.parity.even']] },
    { label: '넘기기', items: ['go.roll', 'go.cause'] },
  ] },
  { id: 'ca', label: '원인 분석', dom: 'ca', groups: [
    { label: '판정', items: ['cause.verdict', 'cause.cand'] },
    { label: '근거', items: ['cause.table', 'cause.data'] },
    { label: '보고', items: [['cause.copy', 'export.md']] },
    { label: '넘기기', items: ['go.roll', 'go.bar'] },
  ] },
  { id: 'mon', label: '모니터링', soon: '설비의 지금 상태를 지켜보는 화면입니다. 다음 판에서 엽니다.', groups: [] },
  { id: 'tool', label: '도구', groups: [
    { label: '내보내기', items: [['export.img', 'export.xlsx', 'export.md']] },
    { label: '재생', items: ['roll.anim'] },
    { label: '조정', items: ['tool.tune'] },
    { label: '창 배치', items: ['tool.layout'] },
  ] },
  { id: 'view', label: '보기', groups: [
    { label: '확대/축소', items: [['chart.tool.zoom', 'chart.full', 'chart.fit']] },
    { label: '창', items: ['view.newtab', 'win.fit', ['win.one', 'win.lr', 'win.tb'], ['win.g22', 'win.l13']] },
    { label: '표시', items: [['view.explorer', 'view.detail']] },
    { label: '화면', items: [['view.light', 'view.dark', 'view.present']] },
  ] },
  { id: 'help', label: '도움말', groups: [
    { label: '도움말', items: ['help.docs', 'help.keys'] },
    { label: '판', items: ['help.changes', 'help.about'] },
  ] },
];

/** the ribbon tab that belongs to a screen (chosen when the screen changes, never by a selection — V070_04 1장) */
export function ribbonTabFor(path: string): string {
  if (onEq.test(path)) return 'eq';
  if (path.startsWith('/roll')) return 'ro';
  if (path.startsWith('/bar')) return 'ba';
  if (onCause.test(path)) return 'ca';
  return 'home';
}
