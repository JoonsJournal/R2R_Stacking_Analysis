/** The analysis unit of a screen (U-41: one colour per screen) — data-dom on the frame's root. */
export function screenDomain(path: string): 'eq' | 'ro' | 'ba' | 'ca' | 'no' {
  if (path.startsWith('/equipment')) return 'eq';
  if (path.startsWith('/roll')) return 'ro';
  if (path.startsWith('/bar')) return 'ba';
  if (path.startsWith('/cause')) return 'ca';
  return 'no';
}
