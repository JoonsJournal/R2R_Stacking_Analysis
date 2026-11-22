// The frame's own drawings (docs/v070/ui/UI_03 — status by shape, not colour alone): good · warn · crit · wait · info
// (UI_06 ① 3 — five: something to do · cannot · waiting · done · only telling).
// Registered by the frame itself; a process registers its own icons with registerIcons.
import { registerIcons } from './icons';

registerIcons({
  's-good': { viewBox: '0 0 24 24', body: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.7 5.2-5.5"/>' },
  's-warn': { viewBox: '0 0 24 24', body: '<path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>' },
  's-crit': { viewBox: '0 0 24 24', body: '<path d="M8.5 3.5h7l5 5v7l-5 5h-7l-5-5v-7z"/><path d="M12 7.5v6"/><circle cx="12" cy="16.5" r=".9" fill="currentColor" stroke="none"/>' },
  's-wait': { viewBox: '0 0 24 24', body: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>' },
  's-info': { viewBox: '0 0 24 24', body: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>' },
});
