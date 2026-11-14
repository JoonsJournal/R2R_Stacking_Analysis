// S4 최근 본 위치 (PLAN common 1.7): the last 5 places (③ equipment · rolls, ④ bar, ② diagnosis) under the status line;
// a click opens that screen at that target. In this browser (lib/recent).
import { useEffect, useState } from 'react';
import { onRecent, type Place, recent } from '../lib/recent';
import { useAppNav } from '../lib/nav';

export function RecentMenu() {
  const [list, setList] = useState<Place[]>(() => recent());
  const nav = useAppNav();
  useEffect(() => onRecent(setList), []);
  if (!list.length) return null;
  return (
    <details className="recent small" data-testid="recent">
      <summary className="muted" style={{ cursor: 'pointer' }}>최근 {list.length}곳 ▾</summary>
      {list.map((p) => (
        <button key={p.href} type="button" className="btn sm link" data-testid="recent-item" data-kind={p.kind} style={{ display: 'block', textAlign: 'left' }}
          title={new Date(p.at).toLocaleString()} onClick={() => nav(p.href)}>{p.label}</button>))}
    </details>
  );
}
