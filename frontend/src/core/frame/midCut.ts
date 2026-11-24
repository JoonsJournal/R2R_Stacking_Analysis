// A name cut in the middle (review S4-49): rows that differ at their end stay told apart — "R00101004" → "R0…1004".
/** `text` kept to `n` characters around one "…": more of the end (where names differ), at least one at the front. */
export function midCut(text: string, n: number): string {
  if (n >= text.length) return text;
  if (n <= 1) return '…';
  const end = Math.min(n - 1, Math.max(Math.ceil(n / 2), Math.min(6, n - 1)));
  return `${text.slice(0, n - end)}…${text.slice(text.length - end)}`;
}
