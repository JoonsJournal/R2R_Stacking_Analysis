import { useDatasetId } from '../api';
import { lastScreen, withSticky } from './nav';
import { barWithLook, barWithTarget, causeWithLook, followOn, type FollowNotice, loadTarget, rollWithLook, rollWithTarget, screenUrl } from './viewState';
import { lookedAt } from './link';
import { pickForSidebar, rollHref } from './pick';
import { useUI } from '../store';

/** Where a screen button goes (the sidebar steps of the old frame, the ribbon · document tabs of the new one): the
 *  address that screen was left at, following what was looked at last (lib/link). Shared by both frames. */
export function useScreenRoute(): (to: string) => { to: string; notice: FollowNotice | null } {
  const ds = useDatasetId();
  const rollPick = useUI((s) => s.rollPick);
  // ③ in the sidebar = the rolls picked in ② (else the last pick of this dataset), like [③ 롤 보기로 비교];
  // without any pick ③ / ④ return to the last equipment · model · bar of this dataset
  // S1 · S2 · S3 (common 1장): a screen opens in its last state (this browser tab), ③ and ④ following the bar /
  // roll the viewer looked at last (setting "따라가기", on by default)
  // (worked out when clicked: ④ saves what it shows after this bar was drawn)
  // RC8 묶음 A (U-8): the set looked at (lib/link — the rolls chosen on any screen, the bar · layer chosen in any view or
  // window) decides ③ ④ ⑤; each screen keeps only its own settings (tab, metric …) from its last address
  const routeTo = (to: string): { to: string; notice: FollowNotice | null } => {
    const target = loadTarget(ds), look = followOn() ? lookedAt(ds) : null; // (따라가기 off: each screen as it was left)
    if (to === '/roll') {
      const saved = screenUrl('roll', ds) ?? lastScreen('roll', ds) ?? rollHref(pickForSidebar(ds, rollPick));
      const r = look ? rollWithLook(saved, look) : rollWithTarget(saved, target);
      return { to: withSticky(r.to || to), notice: r.notice };
    }
    if (to === '/bar') {
      const saved = screenUrl('bar', ds) ?? lastScreen('bar', ds);
      return { to: withSticky((look?.uid ? barWithLook(saved, look) : barWithTarget(saved, target)) || to), notice: null };
    }
    if (to === '/cause') return { to: withSticky(causeWithLook(null, look) || to), notice: null };
    if (to === '/equipment') return { to: withSticky(screenUrl('timeline', ds) || to), notice: null };
    return { to: withSticky(to), notice: null };
  };
  return routeTo;
}
