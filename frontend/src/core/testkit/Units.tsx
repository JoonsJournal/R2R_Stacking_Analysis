// The invented process's window body (core/testkit/app) — test code and the mock-up only (L-4).
import { t } from '../terms';
import type { BodyProps } from '../windows/kind';

/** A body that lists what it was given (a table of the units) — enough to see the frame work. */
export function Units({ resolved }: BodyProps) {
  return (
    <table className="core-table" data-testid="test-units">
      <tbody>{resolved.units.map((u) => <tr key={`${u.ref.kind}:${u.ref.id}`}><td className="t-body">{t(`test.kind.${u.ref.kind}`)}</td><td className="t-value">{u.ref.id}</td></tr>)}</tbody>
    </table>
  );
}
