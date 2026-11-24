// The window's [?] (ARCH_05 6.1 `help` · 6.6 — stage 4 step 12): the frame's map, then what the window adds or does
// otherwise — two lists of "keys → what it does".
import { t } from '../terms';
import { keyLabel } from '../commands/registry';

const keysOf = (k: string) => (k.startsWith('core.') || k.includes('.map.') ? t(k) : keyLabel(k));

export function MapTable({ frame, kind }: { frame: { keys: string; does: string }[]; kind: { keys: string; does: string }[] }) {
  const part = (head: string, rows: { keys: string; does: string }[], id: string) => (
    <section className="core-map" data-map={id}>
      <div className="t-label core-opt-head">{head}</div>
      <dl className="core-detail-rows core-map-rows">
        {rows.map((r, i) => [<dt key={`k${i}`} className="t-value core-map-keys">{keysOf(r.keys)}</dt>, <dd key={`v${i}`} className="t-body">{t(r.does)}</dd>])}
      </dl>
    </section>
  );
  return (
    <div className="core-map-wrap" data-testid="win-help">
      {kind.length > 0 && part(t('core.help.kind'), kind, 'kind')}
      {part(t('core.help.frame'), frame, 'frame')}
    </div>
  );
}
