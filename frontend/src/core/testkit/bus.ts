// A fake channel hub for the bus tests (ARCH_03 · ARCH_시험): messages wait until the test delivers them, in order,
// reversed, or one by one — so late messages and crossings can be made on purpose. Test code only (L-4).
import type { Channel, Msg } from '../sync/types';

type Waiting = { to: number; m: Msg };

export function fakeHub() {
  const ends: { fn: ((m: Msg) => void) | null; open: boolean }[] = [];
  let waiting: Waiting[] = [];
  const posted: Msg[] = [];
  const hub = {
    /** Every message posted so far (for counting). */
    posted,
    open(): Channel {
      const me = ends.length;
      ends.push({ fn: null, open: true });
      return {
        // a structured copy, as the browser does — the receiver never shares the sender's object
        post: (m) => { posted.push(m); ends.forEach((e, i) => { if (i !== me && e.open) waiting.push({ to: i, m: structuredClone(m) }); }); },
        listen: (fn) => { ends[me].fn = fn; },
        close: () => { ends[me].open = false; },
      };
    },
    /** How many wait. */
    get waiting() { return waiting.length; },
    /** Deliver everything (and what that causes) in posting order, or newest first. */
    flush(order: 'fifo' | 'lifo' = 'fifo', max = 10_000) {
      for (let n = 0; waiting.length && n < max; n++) {
        const w = order === 'fifo' ? waiting.shift()! : waiting.pop()!;
        if (ends[w.to].open) ends[w.to].fn?.(w.m);
      }
    },
    /** Take the waiting messages out (to deliver later — a late message). */
    hold(pick: (m: Msg) => boolean): Waiting[] {
      const out = waiting.filter((w) => pick(w.m));
      waiting = waiting.filter((w) => !pick(w.m));
      return out;
    },
    /** Deliver held messages now. */
    give(ws: Waiting[]) { for (const w of ws) if (ends[w.to].open) ends[w.to].fn?.(w.m); },
  };
  return hub;
}
