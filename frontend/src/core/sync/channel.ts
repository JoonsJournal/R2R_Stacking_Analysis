// The browser's channel between windows of one origin. Works on a plain-http origin too (not a secure-only feature —
// ARCH_08 C-3). The name holds the app id, so another ANDA app on the same origin and the old frame never hear it.
import type { Channel, Msg } from './types';

export const channelName = (app: string): string => `anda.${app}.bus`;

export function openChannel(app: string): Channel {
  const bc = new BroadcastChannel(channelName(app));
  let closed = false; // (rc5: the page going — a tick after pagehide posted on the closed channel and threw)
  return {
    post: (m: Msg) => { if (!closed) bc.postMessage(m); },
    listen: (fn) => { bc.onmessage = (e: MessageEvent) => fn(e.data as Msg); },
    close: () => { closed = true; bc.close(); },
  };
}
