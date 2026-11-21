// v0.7.0 G2 (docs/v070/V070_04): the ribbon — the tab row (10 tabs, analysis tabs with their unit's square, 모니터링
// off with "준비 중") and the selected tab's groups of big (32 px icon, up to two lines) and small (16 px, one line,
// stacked by three) buttons. A button that cannot run is dimmed and says why (title = the reason). Collapsible (∧).
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../icons/Icon';
import { store, stored } from '../lib/browserStore';
import { type Cmd, type CmdCtx, type RibbonItem, type RibbonTab, cmdState, COMMANDS, RIBBON, runCmd } from './commands';
import { useOffers } from './commandBus';
import { useUI } from '../store';
import { useExplorerShown } from './explorerShown';
import { useDetailState } from './detailState';

function Btn({ id, size, ctx }: { id: string; size: 'big' | 'small'; ctx: CmdCtx }) {
  const c: Cmd | undefined = COMMANDS[id];
  if (!c) return null;
  const st = cmdState(c, ctx);
  const label = size === 'big' ? c.label : c.label.replace(/\n/g, ' ');
  const tip = [c.label.replace(/\n/g, ' '), c.desc, st.off ? `— ${st.off}` : null].filter(Boolean).join('\n');
  return (
    <button type="button" className={`${size === 'big' ? 'rb' : 'rs'}${st.on ? ' on' : ''}${st.off ? ' dim' : ''}`} data-dom={c.dom}
      data-cmd={c.id} aria-disabled={st.off ? true : undefined} aria-pressed={c.on ? !!st.on : undefined} title={tip}
      onClick={() => { if (!st.off) runCmd(c, ctx); }}>
      <Icon name={c.icon} size={size === 'big' ? 32 : 16} />
      <span>{size === 'big' ? label.split('\n').map((l, i) => <span key={i} className="ln">{l}</span>) : label}</span>
    </button>
  );
}

function Item({ it, ctx }: { it: RibbonItem; ctx: CmdCtx }) {
  if (typeof it === 'string') return <Btn id={it} size="big" ctx={ctx} />;
  return <div className="rcol">{it.map((id) => <Btn key={id} id={id} size="small" ctx={ctx} />)}</div>;
}

export function Ribbon({ ctx, tab, setTab }: { ctx: CmdCtx; tab: string; setTab: (t: string) => void }) {
  useOffers(); // re-render when a screen offers / withdraws a command
  useUI((s) => s.parity); // (the 층 buttons show the program's one parity)
  useExplorerShown(); // (보기 › 탐색기 shows it)
  useDetailState(); // (보기 › 상세 창)
  const [folded, setFolded] = useState(() => stored('ribbon.folded') === '1');
  useEffect(() => { store('ribbon.folded', folded ? '1' : null); }, [folded]);
  useEffect(() => { // H7: 발표 보기 folds the ribbon and gives it back
    const f = (e: Event) => setFolded(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener('r2r:ribbon-fold', f);
    return () => window.removeEventListener('r2r:ribbon-fold', f);
  }, []);
  const cur: RibbonTab = RIBBON.find((t) => t.id === tab) ?? RIBBON[1];
  const justOpened = useRef(0); // a click that unfolded: the double click it belongs to must not fold again
  return (
    <div className="ns-ribbon" data-folded={folded ? 1 : undefined}>
      <nav className="rt" aria-label="리본 탭">
        <div role="tablist" aria-label="리본 탭" className="rt-tabs">
        {RIBBON.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === cur.id} data-dom={t.dom ?? 'no'} data-rtab={t.id}
            className={`t${t.id === cur.id ? ' on' : ''}${t.soon ? ' off' : ''}`} aria-disabled={t.soon ? true : undefined}
            title={t.soon ?? undefined}
            onClick={() => { if (t.soon) return; if (folded) { setFolded(false); justOpened.current = Date.now(); } setTab(t.id); }}
            onDoubleClick={() => { if (!t.soon && Date.now() - justOpened.current > 500) setFolded((f) => !f); }}>
            {t.dom && <i className="sq" />}{t.label}{t.soon && <span className="soon">준비 중</span>}
          </button>
        ))}
        </div>
        <span className="grow" />
        <button type="button" className="ib" data-testid="ribbon-fold" aria-label={folded ? '리본 펼치기' : '리본 접기'} title={folded ? '리본 펼치기 (탭을 두 번 클릭해도 됨)' : '리본 접기 — 탭 줄만 남김'}
          onClick={() => setFolded((f) => !f)}>
          <Icon name={folded ? 'cd' : 'cu'} size={16} />
        </button>
      </nav>
      {!folded && (
        <div className="rbn" role="tabpanel" aria-label={cur.label} data-dom={cur.dom ?? 'no'}>
          {cur.groups.map((g) => (
            <div key={g.label} className="grp" data-grp={g.label}>
              <div className="gi">{g.items.map((it, i) => <Item key={i} it={it} ctx={ctx} />)}</div>
              <div className="gn">{g.label}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
