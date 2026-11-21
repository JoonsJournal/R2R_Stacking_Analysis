// v0.7.0 G2 (docs/v070/V070_04 5장): the command list's types and how a command is checked and run. One list for the
// ribbon now, and the quick menu · search · shortcuts later: id · name · icon · analysis unit · when it can run · what it does.
import type { IconName } from '../icons/Icon';
import { offered, requestRun } from './commandBus';

export type Dom = 'eq' | 'ro' | 'ba' | 'ca' | 'no';

/** What a command may look at: the address, and how to move. */
export type CmdCtx = {
  path: string;
  sp: URLSearchParams;
  ds: string | null;
  /** go to a screen the way the old side bar does (its last address, following what was looked at) */
  screen: (to: '/data' | '/equipment' | '/roll' | '/bar' | '/cause') => void;
  /** the address `screen` would go to */
  screenHref: (to: '/data' | '/equipment' | '/roll' | '/bar' | '/cause') => string;
  /** go to an exact address (keeps dataset) */
  go: (to: string) => void;
  /** change search params of the current address (null deletes), replacing the history entry when asked */
  setParams: (p: Record<string, string | null>, replace?: boolean) => void;
  /** open a frame panel (help · about · changes · settings) */
  panel: (p: 'help' | 'about' | 'changes' | 'settings') => void;
};

export type Cmd = {
  id: string;
  label: string; // '\n' = where a big button breaks its name
  icon: IconName;
  dom: Dom;
  desc: string; // tooltip · search
  /** the reason it cannot run now (null = it can). Without `off`/`run`: the command a screen offers (commandBus) */
  off?: (c: CmdCtx) => string | null;
  run?: (c: CmdCtx) => void;
  /** a toggle / one-of: shown pressed */
  on?: (c: CmdCtx) => boolean;
  /** off for this version (U-46: the place is kept, the button is off) */
  later?: string;
  /** an offered command: where the viewer must be for it (the reason when not), and how to get there first */
  screen?: { path: RegExp; name: string; open?: (c: CmdCtx) => void; missing?: string };
};

export function cmdState(c: Cmd, ctx: CmdCtx): { off: string | null; on: boolean } {
  if (c.later) return { off: c.later, on: false };
  const o = offered(c.id); // a screen's own offer first: it is the in-screen control itself
  if (o) return { off: o.off ?? null, on: o.on ?? (c.on ? c.on(ctx) : false) };
  const on = c.on ? c.on(ctx) : false;
  if (c.run || c.off) return { off: c.off ? c.off(ctx) : null, on };
  if (c.screen && !c.screen.path.test(ctx.path)) return { off: c.screen.open ? null : `${c.screen.name}에서 씁니다`, on };
  return { off: c.screen?.missing ?? (c.screen ? `${c.screen.name}에서 지금 쓸 수 없습니다` : '지금 쓸 수 없습니다'), on };
}

export function runCmd(c: Cmd, ctx: CmdCtx): void {
  const o = offered(c.id);
  if (o) { if (!o.off) o.run(); return; }
  if (c.run) { c.run(ctx); return; }
  if (c.screen?.open && !c.screen.path.test(ctx.path)) {
    requestRun(c.id);
    c.screen.open(ctx);
  }
}
