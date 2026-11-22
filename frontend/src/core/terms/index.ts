// Terms: every word the frame shows comes from a key (docs/v070/arch/ARCH_08 6.5 · ARCH_05 6.11). `core.*` keys are
// the frame's own words; the process side registers its keys under its app id. Templates put a slot in braces and
// never a particle right after a slot — the frame does not know the noun that will fill it.

const words = new Map<string, string>();

export function registerTerms(add: Record<string, string>, owner: string): void {
  for (const [k, v] of Object.entries(add)) {
    if (!k.startsWith(`${owner}.`)) throw new Error(`term ${k} must start with ${owner}.`);
    if (/\{\w+\}[은는이가을를와과의도로에]/.test(v)) throw new Error(`term ${k}: no particle right after a slot`);
    words.set(k, v);
  }
}

/** The text of a key, slots filled. A missing key shows itself (seen at once in a screenshot), never silently empty. */
export function t(key: string, slots: Record<string, string | number> = {}): string {
  const v = words.get(key);
  if (v === undefined) return `⟨${key}⟩`;
  return v.replace(/\{(\w+)\}/g, (_, s: string) => (s in slots ? String(slots[s]) : `{${s}}`));
}

export const hasTerm = (key: string): boolean => words.has(key);
export const termKeys = (): string[] => [...words.keys()];

/** The frame's own words (Korean UI text). */
registerTerms({
  'core.tab.file': '파일',
  'core.tab.home': '홈',
  'core.tab.view': '보기',
  'core.tab.tools': '도구',
  'core.tab.help': '도움말',
  'core.explorer': '탐색기',
  'core.explorer.filter': '이름으로 거르기',
  'core.detail': '상세',
  'core.detail.target': '대상',
  'core.detail.picked': '선택 항목',
  'core.detail.result': '결과',
  'core.status.ready': '준비됨',
  'core.status.jobs': '계산 {n}개',
  'core.status.waiting': '기다리는 중 — 앞에 {n}개',
  'core.win.count': '{n}개',
  'core.win.changing': '바뀌는 중',
  'core.win.stale': '낡음 — 설정이 바뀌었습니다',
  'core.win.recalc': '다시 계산',
  'core.state.empty': '선택한 것이 없습니다 — 탐색기에서 선택하세요',
  'core.state.over': '{n}개 — 이 창은 {max}개까지 그립니다 · 탐색기에서 {max}개 이하로',
  'core.state.loading': '불러오는 중',
  'core.state.few': '{min}개 이상 선택하세요',
  'core.state.unfit': '이 창이 받지 않는 종류 {n}개',
  'core.state.mixed': '{kind} 하나만 — 지금 {n}종류',
  'core.state.gone': '선택한 것을 다시 찾지 못했습니다 — {n}개',
  'core.state.otherRoot': '다른 뿌리의 것이 섞였습니다',
  'core.left.outside': '기간 밖 {n}개',
  'core.left.outside.short': '밖 {n}',
  'core.left.thinned': '축소되어 점을 솎아 그림',
  'core.left.thinned.name': '점을 솎아 그림',
  'core.left.thinned.one': '축소된 보기라 점을 줄여 그렸습니다',
  'core.say.replaced': '선택한 {n}개를 바꿨습니다',
  'core.say.undo': '되돌리기',
  'core.sync.group': '함께 움직임 {tag}',
  'core.layout.one': '하나',
  'core.layout.two': '좌우',
  'core.layout.four': '2 × 2',
  'core.cmd.unpick': '선택 해제',
  'core.cmd.fit': '전체 보기',
  'core.cmd.copy': '복사',
  'core.cmd.download': '그림 내려받기',
  'core.cmd.detail': '상세 보기',
  'core.cmd.open': '열기',
  'core.cmd.theme': '테마',
  'core.cmd.page': '넘겨 보기',
  'core.cmd.more': '창의 명령',
  'core.cmd.close': '닫기',
  'core.cmd.detailToggle': '상세 창 접기 · 펴기',
  'core.off.noClose': '이 창은 여기서 닫지 않음',
  'core.off.later': '이 판에는 아직 없음',
  'core.board.tabs': '작업판',
  'core.board.add': '새 작업판',
  'core.board.name': '작업판 {n}',
  'core.say.newBoard': '작업판이 차서 새 작업판에 열었습니다',
  'core.say.movedBoard': '창 {n}개를 새 작업판으로 옮겼습니다',
  'core.board.empty': '탐색기에서 선택하면 그립니다',
  'core.board.noWindow': '열린 창이 없습니다 — 리본 › 홈 › 창에서 엽니다',
  'core.explorer.go': '탐색기로',
  'core.group.windows': '창',
  'core.group.board': '작업판',
  'core.group.view': '보기',
  'core.cmd.layout.one': '하나',
  'core.cmd.layout.two': '좌우',
  'core.cmd.layout.four': '2 × 2',
  'core.say.switchedRoot': '바꿨습니다 — 선택한 {n}개를 비움',
  'core.roots.loading': '목록을 읽는 중',
  'core.roots.failed': '목록을 읽지 못함 — {why}',
  'core.win.moreLater': '창의 명령은 다음 판에서',
  'core.ws.unsaved': '이 브라우저에 남기지 못한 것이 {n}개 있습니다 — 닫으면 다른 창이 든 것만 남습니다',
  'core.ws.readOnly': '이 창에서 바꾼 것은 남지 않습니다 — 더 새 판이 열려 있습니다',
  'core.tree.loading': '읽는 중',
  'core.tree.failed': '읽지 못함 — {why}',
  'core.tree.reread': '다시 읽기',
  'core.explorer.filterBtn': '필터',
  'core.explorer.filtered': '걸러서 안 보이는 것이 있음',
  'core.explorer.collapse': '모두 접기',
  'core.explorer.close': '탐색기 닫기',
  'core.explorer.closeOne': '보기 › 탐색기로 다시',
  'core.explorer.all': '모두',
  'core.explorer.panelClose': '닫기',
  'core.explorer.chipClear': '{what} 풀기',
  'core.explorer.nothing': '선택한 것이 없습니다',
  'core.explorer.width': '끌어서 폭을 바꿈 — {min} ~ {max} px',
  'core.explorer.none': '거른 결과가 없습니다',
  'core.explorer.unfilter': '필터 풀기',
  'core.explorer.show': '탐색기',
  'core.explorer.picked': '{n}개 선택',
  'core.explorer.sortNone': '정렬',
  'core.theme.dark': '어둡게',
  'core.theme.light': '밝게',
}, 'core');
