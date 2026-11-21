// v0.7.0 H2 (docs/v070/V070_08 2장): the new frame's own quick menus — the explorer's rows, the document tabs, the window
// heads, and every other place (no browser menu, but in a text field or over chosen text). Same order as every menu
// (lib/contextMenu GROUP_ORDER_NEW): 대상의 일 → 보기 → 고르기 → 내보내기 · 편집 → 그 밖. What cannot run now is greyed
// with its reason, never left out. Names are the ribbon's (commands.ts) where the same command exists.
import { type MenuItem, openMenu } from '../lib/contextMenu';
import { barHref, rollCode } from '../lib/format';
import { rollHref } from '../lib/pick';
import { detail } from './detailState';
import { docTabs } from './docTabs';
import { explorerShown, setExplorerShown } from './explorerShown';
import type { CmdCtx } from './cmdCore';

const AFTER = '시연 뒤에 엽니다 (U-46)';

const copy = (t: string) => { void navigator.clipboard?.writeText(t).catch(() => {}); };

export function explorerRowMenu(e: { clientX: number; clientY: number }, row: { level: string; label: string; eq?: string; product?: string; roll?: string; uid?: string },
  chosen: { n: number; summary: string }, ctx: CmdCtx, act: { selectBelow: () => void; clear: () => void }): void {
  const items: MenuItem[] = [];
  const go = (to: string) => ctx.go(to);
  if (row.level === 'r' && row.eq && row.product && row.roll) {
    const h = rollHref([{ equip: row.eq, product: row.product, roll: row.roll }]);
    items.push({ key: 'detail', group: 'open', label: '상세 보기', shortcut: '두 번 클릭', run: () => detail.open() });
    items.push({ key: 'first', group: 'open', label: 'FP 연속 차트에서 열기', shortcut: 'Enter', run: () => { if (h) go(h); } });
    items.push({ key: 'cause', group: 'open', label: '원인 분석에서 열기', run: () => go(`/cause?eq=${encodeURIComponent(row.eq!)}&rolls=${encodeURIComponent(row.roll!)}`) });
    items.push({ key: 'newtab', group: 'open', label: '새 탭에서 열기', run: () => { docTabs.duplicate(); if (h) go(h); } });
  } else if (row.level === 'b' && row.uid) {
    items.push({ key: 'detail', group: 'open', label: '상세 보기', shortcut: '두 번 클릭', run: () => detail.open() });
    items.push({ key: 'first', group: 'open', label: 'Bar 분석에서 열기', shortcut: 'Enter', run: () => go(barHref(row.uid!)) });
    items.push({ key: 'newtab', group: 'open', label: '새 탭에서 열기', run: () => { docTabs.duplicate(); go(barHref(row.uid!)); } });
  } else if (row.level === 'e' && row.eq) {
    items.push({ key: 'first', group: 'open', label: '롤 분석에서 열기', shortcut: 'Enter', run: () => go(`/roll/${encodeURIComponent(row.eq!)}`) });
    items.push({ key: 'timeline', group: 'open', label: '타임라인에서 보기', run: () => go('/equipment') });
  } else if (row.level === 'p' && row.eq && row.product) {
    items.push({ key: 'first', group: 'open', label: '롤 매트릭스에서 열기', shortcut: 'Enter', run: () => go(`/roll/${encodeURIComponent(row.eq!)}?product=${encodeURIComponent(row.product!)}`) });
  }
  if (row.level === 'e' || row.level === 'p' || row.level === 'r')
    items.push({ key: 'below', group: 'select', label: row.level === 'r' ? '이 롤의 bar 모두 선택' : row.level === 'p' ? '이 제품 모델의 롤 모두 선택' : '이 설비의 롤 모두 선택', run: act.selectBelow });
  items.push({ key: 'clear', group: 'select', label: '선택 풀기', shortcut: 'Esc', run: act.clear, off: chosen.n ? false : '고른 것이 없습니다' });
  items.push({ key: 'copy', group: 'edit', label: '이름 복사', run: () => copy(row.uid ?? row.roll ?? row.label) });
  items.push({ key: 'hide', group: 'edit', label: '목록에서 숨기기', run: () => {}, off: AFTER });
  items.push({ key: 'delete', group: 'edit', label: '데이터 세트에서 삭제…', run: () => {}, off: '롤 · bar 하나는 지우지 않습니다 (U-45) — 데이터 세트 통째는 ① 데이터에서' });
  items.push({ key: 'props', group: 'other', label: '속성 (상세 창)', run: () => detail.open(), off: row.level === 'r' || row.level === 'b' ? false : '설비 · 제품 모델의 상세는 다음 판에서' });
  const head = chosen.n > 1 ? chosen.summary : row.level === 'r' && row.roll ? `롤 ${rollCode(row.roll)} · ${row.eq} · ${row.product}` : row.label;
  openMenu({ x: e.clientX, y: e.clientY, head, items, kind: `explorer-${row.level}`, name: 'explorer' });
}

export function docTabMenu(e: { clientX: number; clientY: number }, tab: { id: string; title: string }, all: { id: string }[], navigate: (u: string) => void): void {
  const i = all.findIndex((t) => t.id === tab.id);
  const closeMany = (ids: string[]) => { let go: string | null = null; for (const id of ids) go = docTabs.close(id) ?? go; if (go) navigate(go); };
  openMenu({
    x: e.clientX, y: e.clientY, head: tab.title, kind: 'doc-tab', name: 'doc-tabs', items: [
      { key: 'close', group: 'open', label: '닫기', shortcut: '가운데 클릭', run: () => closeMany([tab.id]), off: all.length > 1 ? false : '마지막 탭은 닫지 않습니다' },
      { key: 'others', group: 'open', label: '다른 탭 닫기', run: () => { docTabs.activate(tab.id); closeMany(all.filter((t) => t.id !== tab.id).map((t) => t.id)); }, off: all.length > 1 ? false : '다른 탭이 없습니다' },
      { key: 'right', group: 'open', label: '오른쪽 탭 닫기', run: () => closeMany(all.slice(i + 1).map((t) => t.id)), off: i < all.length - 1 ? false : '오른쪽에 탭이 없습니다' },
      { key: 'copy', group: 'select', label: '이 탭 하나 더', run: () => { docTabs.activate(tab.id); docTabs.duplicate(); } },
      { key: 'detach', group: 'other', label: '별도 창으로', run: () => {}, off: '차트마다의 [별도 창]을 쓰세요 — 탭을 떼는 것은 다음 판에서' },
    ],
  });
}

export function windowMenu(e: { clientX: number; clientY: number }, title: string, w: { close: () => void; only: () => void; float?: () => void; detach?: () => void }): void {
  openMenu({
    x: e.clientX, y: e.clientY, head: title, kind: 'window', name: 'windows', items: [
      { key: 'detail', group: 'open', label: '상세 보기', shortcut: '두 번 클릭', run: () => detail.open() },
      { key: 'only', group: 'range', label: '이 창만 (하나)', run: w.only },
      { key: 'float', group: 'other', label: '떠 있는 창으로', run: w.float ?? (() => {}), off: w.float ? false : '이 차트는 떠 있는 창이 없습니다' },
      { key: 'detach', group: 'other', label: '별도 창으로', run: w.detach ?? (() => {}), off: w.detach ? false : '이 차트는 별도 창이 없습니다' },
      { key: 'close', group: 'other', label: '이 창 닫기', run: w.close },
    ],
  });
}

/** Any other place of the new frame: our menu, never the browser's (V070_08 1장) — the frame's own switches. */
export function frameMenu(e: { clientX: number; clientY: number }, head: string): void {
  openMenu({
    x: e.clientX, y: e.clientY, head, kind: 'frame', name: 'frame', items: [
      { key: 'detail', group: 'open', label: detail.get().open ? '상세 창 닫기' : '상세 창 열기', run: () => detail.toggle() },
      { key: 'explorer', group: 'range', label: explorerShown() ? '탐색기 닫기' : '탐색기 열기', run: () => setExplorerShown(!explorerShown()) },
      { key: 'newtab', group: 'other', label: '새 탭 (지금 탭 하나 더)', run: () => docTabs.duplicate() },
    ],
  });
}

/** Where our menu must not cover the browser's: a text field, chosen text (copy). */
export function browserMenuWanted(t: EventTarget | null): boolean {
  const el = t instanceof Element ? t : null;
  if (el?.closest('input, textarea, select, [contenteditable="true"]')) return true;
  return !!window.getSelection()?.toString();
}
