// v0.7.0 J2 (plan 3장 rc3 J2, 검토 R4-1): the new frame's ③ — what the ribbon already does is folded on screen (the analysis
// tab strip · 나란히 · the chart tool rows' 값 종류 · 층), and the condition rows and the roll matrix fold to one line each so
// the windows fill the body (시안 V3-Roll). Only <html data-fold-*> marks change: the screen and its addresses are untouched,
// the old frame shows everything as rc8.
import { useEffect, useState } from 'react';
import { Icon } from '../icons/Icon';
import { store, stored } from '../lib/browserStore';
import { useShellMode } from '../lib/shellMode';

function useFold(key: string, first: boolean): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => { const s = stored(key); return s == null ? first : s === '1'; });
  useEffect(() => {
    store(key, v ? '1' : '0');
    document.documentElement.toggleAttribute(`data-${key.replace('.', '-')}`, v);
    return () => document.documentElement.removeAttribute(`data-${key.replace('.', '-')}`);
  }, [key, v]);
  return [v, setV];
}

export function RollFoldBar({ summary }: { summary: string }) {
  const mode = useShellMode();
  if (mode !== 'new') return null;
  return <Bar summary={summary} />;
}

function Bar({ summary }: { summary: string }) {
  const [cond, setCond] = useFold('fold.cond', true); // (folded at first: the ribbon and the window heads say what is shown)
  const [mx, setMx] = useFold('fold.mx', false);
  useEffect(() => { document.documentElement.setAttribute('data-fold-ro', ''); return () => document.documentElement.removeAttribute('data-fold-ro'); }, []);
  return (
    <div className="ns-foldbar" data-testid="roll-foldbar">
      <button type="button" aria-expanded={!cond} data-testid="fold-cond" onClick={() => setCond(!cond)}><Icon name={cond ? 'cr' : 'cd'} size={12} />조건</button>
      <span className="sum" title={summary}>{summary}</span>
      <button type="button" aria-expanded={!mx} data-testid="fold-mx" onClick={() => setMx(!mx)}><Icon name={mx ? 'cr' : 'cd'} size={12} />롤 매트릭스</button>
    </div>
  );
}
