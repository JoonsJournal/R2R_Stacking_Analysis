// v0.7.0 J3 (docs/v070/V070_10 1.1): the title bar's search box (Ctrl + K) — 기능 · 설비 · 제품 모델 · 롤 · Bar in one box.
// ↑ ↓ move · Enter = go (a thing: chosen in the explorer and framed, no analysis opened; a function: run, as the ribbon's
// button) · Ctrl + Enter = choose and open its first analysis · Tab = filter the explorer by the text · Esc = close.
// Bookmarks (1.3) are after the demo (U-46).
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type ExplorerBar, type ExplorerTree, useDatasetId } from '../api';
import { Icon, type IconName } from '../icons/Icon';
import { barHref } from '../lib/format';
import { getSelection } from '../lib/link';
import { rollHref } from '../lib/pick';
import { useUI } from '../store';
import { type CmdCtx, cmdState, COMMANDS, runCmd } from './commands';
import { explorerGo } from './explorerGo';
import { type Group, type Hit, search } from './searchModel';

const ICON: Record<Group['key'], IconName> = { cmd: 'search', eq: 'o-eq', prod: 'o-pm', roll: 'o-ro', bar: 'o-ba' };

function hitText(h: Hit): [string, string] {
  switch (h.kind) {
    case 'cmd': return [h.label, h.off ? `${h.desc} — ${h.off}` : h.desc];
    case 'eq': return [h.eq, `롤 ${h.n}`];
    case 'prod': return [h.product, `${h.eq} · 롤 ${h.n}`];
    case 'roll': return [h.roll.split('@')[0], `${h.eq} · ${h.product} · bar ${h.n}${h.worst ? ` · 최저 ${h.worst}` : ''}`];
    case 'bar': return [h.label.replace(/^Bar(\d)/, 'Bar $1'), `${h.eq} · ${h.product} · ${h.roll.split('@')[0]}${h.grade ? ` · ${h.grade}` : ''}`];
  }
}

export function SearchBox({ ctx }: { ctx: CmdCtx }) {
  const ds = useDatasetId();
  const version = useUI((s) => s.dsVersion);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState(0);
  const [more, setMore] = useState<Partial<Record<Group['key'], boolean>>>({});
  const [tree, setTree] = useState<ExplorerTree | null>(null);
  const [bars, setBars] = useState<{ key: string; list: ExplorerBar[] } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => { setTree(null); }, [ds, version]);
  useEffect(() => { // read the tree when the box is first used (the explorer's own answer — memo on the server)
    if (!open || tree || !ds) return;
    api.explorer().then(setTree).catch(() => setTree(null));
  }, [open, tree, ds]);
  useEffect(() => { // Ctrl + K (⌘ K) from anywhere, also from another input
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); input.current?.select(); setOpen(true); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { // close on a press outside
    if (!open) return undefined;
    const d = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', d);
    return () => window.removeEventListener('pointerdown', d);
  }, [open]);

  const sel = getSelection();
  const looked = sel.eq && sel.product && (sel.rolls?.length ?? 0) === 1 && (!sel.ds || sel.ds === ds) ? { eq: sel.eq, product: sel.product, roll: sel.rolls![0] } : null;
  const rollKey = looked ? `${looked.eq}~${looked.product}~${looked.roll}` : '';
  const wantBars = open && !!looked; // (read when the box opens: "bar 2" + Enter right away finds it)
  useEffect(() => {
    if (!wantBars || !looked || bars?.key === rollKey) return;
    api.explorerBars(looked.eq, looked.product, looked.roll).then((list) => setBars({ key: rollKey, list })).catch(() => setBars({ key: rollKey, list: [] }));
  }, [wantBars, rollKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const cmds = useMemo(() => Object.values(COMMANDS).filter((c) => !c.later).map((c) => ({ id: c.id, label: c.label, desc: c.desc, off: cmdState(c, ctx).off })), [ctx]);
  const groups = useMemo(() => search(q, { tree, cmds, bars: bars?.key === rollKey ? bars.list : null, roll: looked }, more),
    [q, tree, cmds, bars, rollKey, more]); // eslint-disable-line react-hooks/exhaustive-deps
  const flat = groups.flatMap((g) => g.hits);
  useEffect(() => { setCur(0); }, [q]);

  const done = () => { setOpen(false); input.current?.blur(); };
  const go = (h: Hit, first: boolean) => {
    if (h.kind === 'cmd') { const c = COMMANDS[h.id]; if (c && !cmdState(c, ctx).off) { runCmd(c, ctx); done(); } return; }
    explorerGo(h.kind === 'eq' ? { kind: 'eq', eq: h.eq } : h.kind === 'prod' ? { kind: 'prod', eq: h.eq, product: h.product }
      : h.kind === 'roll' ? { kind: 'roll', eq: h.eq, product: h.product, roll: h.roll } : { kind: 'bar', eq: h.eq, product: h.product, roll: h.roll, uid: h.uid });
    if (first) { // and open its first analysis — after the choice has settled (the screen under writes the choice to its address)
      const to = h.kind === 'eq' ? `/roll/${encodeURIComponent(h.eq)}` : h.kind === 'prod' ? `/roll/${encodeURIComponent(h.eq)}?product=${encodeURIComponent(h.product)}`
        : h.kind === 'roll' ? rollHref([{ equip: h.eq, product: h.product, roll: h.roll }]) : barHref(h.uid);
      if (to) window.setTimeout(() => ctx.go(to), 0);
    }
    done();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCur((c) => Math.min(flat.length - 1, c + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); const h = flat[cur]; if (h) go(h, e.ctrlKey || e.metaKey); }
    else if (e.key === 'Tab' && q.trim()) { e.preventDefault(); explorerGo({ kind: 'filter', text: q.trim() }); done(); }
    else if (e.key === 'Escape') { e.preventDefault(); setQ(''); done(); }
  };

  let i = -1;
  return (
    <div className="ns-findbox" ref={box}>
      <label className="ns-find" data-testid="search">
        <Icon name="search" size={16} />
        <input ref={input} type="search" value={q} placeholder="검색 — 설비 · 제품 모델 · 롤 · Bar · 기능" aria-label="검색" data-testid="search-input"
          role="combobox" aria-expanded={open && !!q.trim()} aria-controls="ns-find-list" aria-autocomplete="list"
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} />
        <kbd>Ctrl K</kbd>
      </label>
      {open && q.trim() && (
        <div className="ns-find-list" id="ns-find-list" role="listbox" data-testid="search-list">
          {!groups.length && <div className="fl-none" data-testid="search-none">찾은 것 없음 — 받아 둔 자료 안에서만 찾습니다</div>}
          {groups.map((g) => (
            <div key={g.key} className="fl-g" data-group={g.key}>
              <div className="fl-h"><Icon name={ICON[g.key]} size={14} />{g.title}<span className="i3">{g.total}</span></div>
              {g.note && <div className="fl-note" data-testid="search-note">{g.note}</div>}
              {g.hits.map((h) => {
                i += 1; const k = i; const [a, b] = hitText(h);
                const off = h.kind === 'cmd' && !!h.off;
                return (
                  <div key={`${g.key}${k}`} role="option" aria-selected={k === cur} aria-disabled={off || undefined} className={`fl-r${k === cur ? ' on' : ''}${off ? ' off' : ''}`}
                    data-testid="search-hit" data-kind={h.kind} onPointerEnter={() => setCur(k)} onMouseDown={(e) => { e.preventDefault(); go(h, e.ctrlKey || e.metaKey); }}>
                    <b className="mono">{a}</b><span className="i3 el">{b}</span>
                  </div>
                );
              })}
              {g.total > g.hits.length && <button type="button" className="fl-more" data-testid="search-more" onMouseDown={(e) => { e.preventDefault(); setMore((m) => ({ ...m, [g.key]: true })); }}>더 보기 ({g.total - g.hits.length})</button>}
            </div>
          ))}
          <div className="fl-foot i3">↑ ↓ 옮김 · Enter 이동(탐색기에서 고름) · Ctrl + Enter 열기 · Tab 거르기 · Esc 닫기</div>
        </div>
      )}
    </div>
  );
}
