// The search box in the middle of the title line (docs/v070/ui/UI_08 3장 Q-1 ~ Q-19 — U-40): Ctrl + K anywhere (the
// frame's keys), groups with five lines each + a count and [더 보기], ↑ ↓ to move, Enter runs the line, Ctrl + Enter
// runs it "and open", Tab gives the text to the explorer's filter, Esc (the frame's — what is on top first) empties
// and closes, a press outside closes. What the lines are is given (the frame makes them from the command list and the
// app's tree).
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from './Icon';
import { useOnTop } from './onTop';
import { tip } from './tipProps';
import { t } from '../terms';

export type FindLine = { id: string; text: string; sub?: string; off?: string; badge?: string; run(o: { ctrl: boolean }): void };
export type FindGroup = { id: string; head: string; icon?: string; total: number; lines: FindLine[] };

export function SearchBox({ find, onTab, inputRef, hint, place }: {
  find: (text: string) => FindGroup[]; onTab: (text: string) => void; inputRef: RefObject<HTMLInputElement>; hint: string; place: string;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState<Record<string, boolean>>({});
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement | null>(null);
  const close = () => { setText(''); setOpen(false); setMore({}); inputRef.current?.blur(); };
  useOnTop(open, close);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) { setOpen(false); } };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  const groups = open && text.trim() ? find(text.trim()) : [];
  const shown = groups.map((g) => ({ ...g, lines: more[g.id] ? g.lines.slice(0, 50) : g.lines.slice(0, 5) }));
  const flat = shown.flatMap((g) => g.lines);
  const cur = Math.min(at, Math.max(0, flat.length - 1));
  const run = (l: FindLine | undefined, ctrl: boolean) => { if (!l || l.off) return; close(); l.run({ ctrl }); };
  return (
    <div className="core-search" ref={box} data-testid="search">
      <Icon name="search" size={16} />
      <input ref={inputRef} className="t-body core-search-input" role="combobox" aria-expanded={open && !!text.trim()} aria-controls="core-search-list"
        aria-autocomplete="list" aria-activedescendant={flat[cur] ? `find-${flat[cur].id}` : undefined}
        placeholder={place} value={text} data-testid="search-input"
        onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true); setAt(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(cur + 1, flat.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(cur - 1, 0)); }
          else if (e.key === 'Enter') { e.preventDefault(); run(flat[cur], e.ctrlKey || e.metaKey); }
          else if (e.key === 'Tab' && text.trim()) { e.preventDefault(); const x = text.trim(); close(); onTab(x); }
        }} />
      <span className="t-tick core-search-key" aria-hidden="true">Ctrl K</span>
      {open && text.trim() && (
        <div className="core-search-list" id="core-search-list" role="listbox" aria-label={t('core.search.name')} data-testid="search-list">
          {!flat.length && <div className="t-body core-search-none">{t('core.search.none')}</div>}
          {shown.filter((g) => g.lines.length).map((g) => (
            <div key={g.id} role="group" aria-label={g.head} className="core-search-group" data-group={g.id}>
              <div className="t-label core-search-head">{g.icon && <Icon name={g.icon} size={16} />}<span>{g.head}</span><span className="core-grow" /><span>{g.total}</span></div>
              {g.lines.map((l) => {
                const i = flat.indexOf(l);
                return (
                  <div key={l.id} id={`find-${l.id}`} role="option" aria-selected={i === cur} aria-disabled={l.off ? true : undefined} data-find={l.id}
                    className={`core-search-line${i === cur ? ' cur' : ''}${l.off ? ' off' : ''}`} {...(l.off ? tip({ name: l.text, off: l.off }) : l.badge ? tip({ name: l.text, note: l.badge }) : {})}
                    onPointerEnter={() => setAt(i)} onPointerDown={(e) => e.preventDefault()} onClick={(e) => run(l, e.ctrlKey || e.metaKey)}>
                    <span className="t-body core-ellipsis">{l.text}</span>
                    {l.badge && <span className="core-badge" aria-hidden="true"><Icon name="newwin" size={12} /></span>}
                    {l.sub && <span className="t-label core-ellipsis core-search-sub">{l.sub}</span>}
                  </div>
                );
              })}
              {g.total > g.lines.length && !more[g.id] && (
                <button type="button" className="core-link t-label core-search-more" onPointerDown={(e) => e.preventDefault()}
                  onClick={() => setMore({ ...more, [g.id]: true })}>{t('core.search.more', { n: g.total - g.lines.length })}</button>
              )}
            </div>
          ))}
          <div className="t-label core-search-hint">{hint}</div>
        </div>
      )}
    </div>
  );
}
