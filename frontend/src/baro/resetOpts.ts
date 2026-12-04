// U-176 ⑤ (RC8 부품 대조 `reset-view` — rc8's 처음 상태로): the window's own options back to their first values — the ones it
// shows (on the ribbon · tool row · quick menu · detail pane) and keeps per window; the pick, the set, the place and the
// kind's · group's · app's options stay. Off with no window. The window's menu (other) and the search.
import type { Command } from '../core/commands/types';
import type { OptionDef } from '../core/windows/kind';
import { t } from '../core/terms';

const shown = (o: OptionDef) => { const p = (o as { place?: Record<string, unknown> }).place ?? {}; return !!(p.ribbon || p.tools || p.menu || p.detail); };

export function resetOptsCommand(optionsOf: (kind: string) => OptionDef[] | undefined): Command {
  return { id: 'baro.win.resetOpts', term: 'baro.c.win.resetOpts', one: 'baro.c1.win.resetOpts', scope: 'window', place: { menu: 'other', search: true },
    when: (c) => (c.kind && c.setOpt ? null : 'core.detail.noWindow'),
    run: (c) => {
      const defs = (c.kind && optionsOf(c.kind)) || [];
      let n = 0;
      for (const o of defs) {
        if (o.scope !== 'window' || !shown(o)) continue;
        const first = o.firstFrom ? o.firstFrom() : o.initial;
        if (JSON.stringify(c.opt?.(o.key)) !== JSON.stringify(first)) { c.setOpt?.(o.key, first); n++; }
      }
      c.say?.(t('baro.win.resetOpts.done', { n }));
    } };
}
