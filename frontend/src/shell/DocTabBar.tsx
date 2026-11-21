// v0.7.0 G4 (docs/v070/V070_06 2.1 · 3장): the document tab row over the screen — `분석 이름 · 대상`, the unit's square and
// top line on the open tab, × and the middle button close, drag to reorder, ▾ lists them all; [+] copies the open tab.
// At its right end the window layouts of ③ (the same commands as 보기 › 창 — roll view offers them).
import { type DragEvent, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../icons/Icon';
import { stored } from '../lib/browserStore';
import { useOffers } from './commandBus';
import { cmdState, COMMANDS, type CmdCtx, runCmd } from './commands';
import { docTabMenu } from './menus';
import { startPanel } from './startPanel';
import { DOM_OF, docTabs, pinRollTab, screenOf, tabTitle, useDocTabs } from './docTabs';

const LAYOUTS: [string, IconName, string][] = [['win.one', 'l1', '하나'], ['win.lr', 'llr', '좌우'], ['win.tb', 'ltb', '위아래'], ['win.g22', 'l22', '2 × 2'], ['win.l13', 'l13', '1 + 3']];

export function DocTabs({ ctx }: { ctx: CmdCtx }) {
  const loc = useLocation();
  const navigate = useNavigate();
  const s = useDocTabs();
  useOffers();
  const [menu, setMenu] = useState(false);
  const drag = useRef<string | null>(null);
  const url = loc.pathname + loc.search;
  const onRoll = /^\/roll\//.test(loc.pathname);
  useEffect(() => { docTabs.address(url); }, [url]); // every address the screens go to lands in its tab
  const go = (id: string) => {
    const t = s.tabs.find((x) => x.id === id);
    if (!t) return;
    docTabs.activate(id);
    if (t.url !== pinRollTab(url, stored('roll.tab'))) navigate(t.url);
  };
  const close = (id: string) => { const next = docTabs.close(id); if (next) navigate(next); };
  const rollTab = stored('roll.tab');
  const onDrop = (e: DragEvent, i: number) => { e.preventDefault(); if (drag.current) docTabs.move(drag.current, i); drag.current = null; };
  return (
    <div className="ns-dtabs" data-testid="doc-tabs">
      <button type="button" className="add st-btn" aria-label="시작" title="시작 — 네 분석과 최근에 본 것" data-testid="doc-start" onClick={() => startPanel.open()}><Icon name="home" size={16} /></button>
      <div className="dt-list" role="tablist" aria-label="문서 탭">
        {s.tabs.map((t, i) => {
          const { name, target } = tabTitle(t.url, rollTab);
          const on = t.id === s.active;
          return (
            <div key={t.id} role="tab" aria-selected={on} tabIndex={0} className={`dt${on ? ' on' : ''}`} data-dom={DOM_OF[screenOf(t.url) ?? 'data']} data-tab={t.id}
              title={`${name} · ${target}`} draggable onDragStart={() => { drag.current = t.id; }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, i)}
              onClick={() => go(t.id)} onContextMenu={(e) => { e.preventDefault(); docTabMenu(e, { id: t.id, title: `${name} · ${target}` }, s.tabs, navigate); }} onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); close(t.id); } }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(t.id); } }}>
              <i className="sq" /><span className="tl">{name} · {target}</span>
              {s.tabs.length > 1 && <button type="button" className="x" aria-label={`${name} · ${target} 닫기`} data-testid="doc-tab-close" onClick={(e) => { e.stopPropagation(); close(t.id); }}><Icon name="x" size={12} /></button>}
            </div>
          );
        })}
        <button type="button" className="add" aria-label="새 탭" title="새 탭 — 지금 탭을 하나 더 (같은 주소에서 시작)" data-testid="doc-tab-add" onClick={() => docTabs.duplicate()}><Icon name="plus" size={16} /></button>
      </div>
      {s.tabs.length > 5 && <button type="button" className="more" aria-label="탭 목록" title="열린 탭 모두" data-testid="doc-tab-more" onClick={() => setMenu((m) => !m)}><Icon name="cd" size={16} /></button>}
      {menu && (
        <div className="dt-menu" role="menu" data-testid="doc-tab-menu" onMouseLeave={() => setMenu(false)}>
          {s.tabs.map((t) => { const { name, target } = tabTitle(t.url, rollTab); return <button key={t.id} type="button" role="menuitem" data-dom={DOM_OF[screenOf(t.url) ?? 'data']} onClick={() => { setMenu(false); go(t.id); }}><Icon name="file" size={16} />{name} · {target}</button>; })}
        </div>
      )}
      <div className="lay" aria-label="창 배열">
        <span>창 배열</span>
        <span className="seg" role="group" aria-label="창 배열">
          {LAYOUTS.map(([id, icon, label]) => {
            const c = COMMANDS[id]; const st0 = cmdState(c, ctx); const st = onRoll ? st0 : { on: false, off: '롤 분석에서 씁니다 (보기 › 창 은 롤 분석을 열어 그 배열로)' }; // (R4-5)
            return <button key={id} type="button" className={st.on ? 'on' : ''} aria-pressed={st.on} aria-disabled={st.off ? true : undefined} data-cmd={id}
              aria-label={label} title={st.off ? `${label} — ${st.off}` : label} onClick={() => { if (!st.off) runCmd(c, ctx); }}><Icon name={icon} size={16} /></button>;
          })}
        </span>
        {(() => { const c = COMMANDS['win.fit']; const st = onRoll ? cmdState(c, ctx) : { on: false, off: '롤 분석에서 씁니다' }; return <button type="button" className="fitb" data-cmd="win.fit" aria-disabled={st.off ? true : undefined} title={st.off ? `배열 맞춤 — ${st.off}` : '열린 창 수에 맞는 배열'} onClick={() => { if (!st.off) runCmd(c, ctx); }}>배열 맞춤</button>; })()}
      </div>
    </div>
  );
}
