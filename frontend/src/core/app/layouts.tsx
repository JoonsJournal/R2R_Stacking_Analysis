// G9 §2 창 배치 저장 · 불러오기 (`layouts` — S8 rc9 걸음 0 §2): the frame's side of core/ws/layout — the menu lines (보기 ›
// 창 배치 ▾ · below the window list ▾ · 시작 판's '최근 창 배치'), the save and manage dialogs, the load with its one-step
// [되돌리기], and the separate windows of a layout (the first at once, the rest one per press · another monitor: asked once).
import { useReducer, useRef, useState, type ReactNode } from 'react';
import type { MenuLine } from '../frame';
import { newId, screensAsk, screensCan } from '../platform';
import { t } from '../terms';
import { applyLayout, before, capture, dropLayout, layoutNamed, layoutsOf, LAYOUT_MAX, renameLayout, saveLayout, type Layout, type Size } from '../ws/layout';
import { allOf, arrangedOf, moveAllHost, shownTab, type Rect } from '../ws/place';
import { view } from '../ws/view';
import type { AppDef } from './def';
import { roomFor } from './places';
import { GROUP } from './selection';
import type { World } from './world';

/** The body the windows sit in (the main area — before it is drawn: the window less the frame's rows). */
export function bodySize(): Size {
  const m = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('main.core-main') : null;
  if (m && m.clientWidth > 0 && m.clientHeight > 0) return { w: m.clientWidth, h: m.clientHeight };
  return { w: Math.max(320, (typeof innerWidth === 'number' ? innerWidth : 1366) - 560), h: Math.max(240, (typeof innerHeight === 'number' ? innerHeight : 768) - 220) };
}
const count = (l: Layout) => l.wins.length + l.outs.reduce((n, x) => n + x.wins.length, 0);
const NO_ASK = 'anda.screens.no'; // (this PC: the leave refused once — never asked again)
const refused = () => { try { return localStorage.getItem(NO_ASK) === '1'; } catch { return false; } };
const refuse = () => { try { localStorage.setItem(NO_ASK, '1'); } catch { /* (no store: asked again next time) */ } };

type Out = { at: Rect; wins: string[]; tab: string | null };

export function useLayouts(o: { def: AppDef; W: World; on: boolean; show(title: string, body: ReactNode): void; close(): void }) {
  const { def, W } = o;
  const later = useRef<Out[]>([]); // (the separate windows of the last load not opened yet)
  const loadedSay = useRef<{ text: string; undo?: () => void } | null>(null);
  const list = () => layoutsOf(W.ws.model);
  const noWin = () => allOf(view(W.ws.model), W.host).length === 0;
  const min = (k: string) => def.kinds.get(k)?.min;

  /** The said line of the load — with '별도 창 n 개 더 — [열기]' while some wait. */
  const sayLoaded = () => {
    const s = loadedSay.current; if (!s) return;
    const n = later.current.length;
    W.setSay({ text: n ? `${s.text} · ${t('core.layout.outsMore', { n })}` : s.text, undo: s.undo, ...(n ? { act: { term: 'core.layout.outOpen', run: openNext } } : {}) });
  };
  /** A separate window of a layout: a popup at its saved screen rect that takes its windows (`?take=a,b,…`). */
  const openOut = (x: Out) => {
    const w0 = view(W.ws.model), wins = x.wins.filter((id) => w0.windows[id]?.place?.host === W.host);
    if (!wins.length) return;
    const u = new URL(location.href); u.searchParams.set('take', wins.join(',')); u.searchParams.set('from', W.host);
    window.open(u.toString(), `anda-${wins[0]}`, `popup,noopener,left=${Math.round(x.at.x)},top=${Math.round(x.at.y)},width=${Math.round(x.at.w)},height=${Math.round(x.at.h)}`);
    setTimeout(() => { // (noopener: open says nothing — not taken in time: maybe blocked — the existing line)
      const w1 = view(W.ws.model), host = w1.windows[wins[0]]?.place?.host;
      if (host === W.host) { W.setSay({ text: t('core.say.sepBlocked'), act: { term: 'core.say.sepRetry', run: () => { W.setSay(undefined); openOut(x); } } }); return; }
      // (another monitor: opened elsewhere than saved — the browser needs leave; asked where it can be, and once only)
      const at = host ? (w1.hosts[host]?.at as Rect | null | undefined) : null;
      if (!host || !at || (Math.abs(at.x - x.at.x) <= 40 && Math.abs(at.y - x.at.y) <= 40) || !screensCan() || refused()) return;
      W.setSay({ text: t('core.layout.screenAsk'), act: { term: 'core.layout.screenAllow', run: () => {
        W.setSay(undefined);
        void screensAsk().then((r) => {
          if (r !== 'granted') { refuse(); return; } // (refused: it stays beside the main window, where the browser put it)
          W.act(moveAllHost(view(W.ws.model), { from: host, to: W.host })); // (its windows home — it closes itself — and open again at the saved place)
          openOut(x);
        });
      } } });
    }, 3000);
  };
  // (the said line's button clears the line after its run — the line with one less is said after it)
  function openNext() { const x = later.current.shift(); if (x) openOut(x); setTimeout(sayLoaded, 0); }

  const load = (id: string) => { const L = list().find((x) => x.id === id)?.layout; if (L) loadLayout(L); };
  /** A layout loaded (a saved one · G9 §3 a workspace file's [창 배치만 열기]). */
  const loadLayout = (L: Layout) => {
    const w0 = view(W.ws.model), body = bodySize();
    const arranged = L.wins.filter((x) => x.at === 'float' && x.arr);
    const room = L.arr && arranged.length ? roomFor(L.arr.how, body, arranged.map((x) => min(x.kind))) : undefined;
    const r = applyLayout(w0, { host: W.host, layout: L, body, group: GROUP, newId: () => newId(), min, room });
    const back = before(W.ws.model, r.changes);
    W.act(r.changes);
    const w1 = view(W.ws.model), to = arrangedOf(w1, W.host)[0] ?? shownTab(w1, W.host) ?? r.wins[0];
    if (to) W.sync.focus(to);
    later.current = r.outs.slice(1);
    loadedSay.current = { text: t('core.layout.loaded', { name: L.name, n: count(L), m: r.opened.length }), undo: () => { later.current = []; loadedSay.current = null; W.act(back); W.setSay(undefined); } };
    if (r.outs[0]) openOut(r.outs[0]); // (one press = one popup — the rest wait for [열기])
    sayLoaded();
  };
  /** G9 §3: the separate windows of an opened workspace file — the first at once, the rest one per press ('별도 창 n 개 더'). */
  const outsAfter = (outs: Out[], text: string) => {
    later.current = outs.slice(1);
    loadedSay.current = { text };
    if (outs[0]) openOut(outs[0]);
    sayLoaded();
  };

  const doSave = (name: string): 'full' | null => {
    const L = capture(view(W.ws.model), { host: W.host, body: bodySize(), name, at: Date.now() });
    const r = saveLayout(W.ws.model, { layout: L, newId: () => newId() });
    if (r === 'full') return 'full';
    W.act(r.changes); o.close();
    W.setSay({ text: t('core.layout.saved', { name: L.name, n: count(L) }) });
    return null;
  };
  const save = () => o.show(t('core.layout.save'), <SaveForm taken={(n) => !!layoutNamed(W.ws.model, n)} save={doSave} cancel={o.close} />);
  const manage = () => o.show(t('core.layout.manage'), <Manage list={list} rename={(id, name) => { const c = renameLayout(W.ws.model, { id, name }); if (c === 'taken') return false; W.act(c); return true; }}
    drop={(id) => { const c = dropLayout(W.ws.model, id), name = list().find((x) => x.id === id)?.layout.name ?? ''; const back = before(W.ws.model, c); W.act(c);
      W.setSay({ text: t('core.layout.dropped', { name }), undo: () => { W.act(back); W.setSay(undefined); } }); }} />);

  /** The lines: save · the saved ones (most recent first — press: load) · manage. */
  const lines = (): MenuLine[][] => {
    const l = list();
    return [
      [{ id: 'layout.save', text: t('core.layout.save'), off: noWin() ? t('core.layout.noWin') : undefined, run: save }],
      l.length ? l.map(({ id, layout }) => ({ id: `layout.load.${id}`, text: layout.name, hint: t('core.layout.wins', { n: count(layout) }), run: () => load(id) }))
        : [{ id: 'layout.none', text: t('core.layout.none'), off: t('core.layout.none'), run: () => {} }],
      [{ id: 'layout.manage', text: t('core.layout.manage'), off: l.length ? undefined : t('core.layout.none'), run: manage }],
    ];
  };
  /** 시작 판 '최근 창 배치': up to three, most recent first (none: null — the start panel's words as before). */
  const recent = (): { id: string; name: string; n: number }[] => list().slice(0, 3).map(({ id, layout }) => ({ id, name: layout.name, n: count(layout) }));
  return { on: o.on, lines, recent, load, loadLayout, outsAfter, save, manage, none: () => list().length === 0, noWin };
}

function SaveForm({ taken, save, cancel }: { taken: (name: string) => boolean; save: (name: string) => 'full' | null; cancel: () => void }) {
  const [name, setName] = useState('');
  const [ask, setAsk] = useState<string | null>(null); // (the same name: '바꿀까요')
  const [full, setFull] = useState(false);
  const go = (sure: boolean) => {
    const n = name.trim(); if (!n) return;
    if (!sure && taken(n)) { setAsk(n); return; }
    if (save(n) === 'full') setFull(true);
  };
  return (
    <form className="core-layout-save" data-testid="layout-save" onSubmit={(e) => { e.preventDefault(); go(!!ask && ask === name.trim()); }}>
      <label className="t-body">{t('core.layout.name')} <input className="core-input t-body" autoFocus value={name} maxLength={40} data-field="layout.name" onChange={(e) => { setName(e.target.value); setAsk(null); setFull(false); }} /></label>
      {ask && <p className="t-body" data-testid="layout-replace">{t('core.layout.replaceAsk', { name: ask })}</p>}
      {full && <p className="t-body" data-testid="layout-full">{t('core.layout.full', { n: LAYOUT_MAX })}</p>}
      <div className="core-layout-btns">
        <button type="submit" className="core-btn t-body" data-cmd="layout.saveIt" disabled={!name.trim()}>{t(ask ? 'core.layout.replaceBtn' : 'core.layout.saveBtn')}</button>
        <button type="button" className="core-btn t-body" data-cmd="layout.cancel" onClick={cancel}>{t('core.layout.cancel')}</button>
      </div>
    </form>
  );
}

function Manage({ list, rename, drop }: { list: () => { id: string; layout: Layout }[]; rename: (id: string, name: string) => boolean; drop: (id: string) => void }) {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  const [bad, setBad] = useState<string | null>(null);
  const l = list();
  if (!l.length) return <p className="t-body">{t('core.layout.none')}</p>;
  const put = (id: string, el: HTMLInputElement) => { if (!el.value.trim()) { el.value = l.find((x) => x.id === id)?.layout.name ?? ''; return; } const ok = rename(id, el.value); setBad(ok ? null : id); bump(); };
  return (
    <div className="core-layout-manage" data-testid="layout-manage">
      <p className="t-label">{t('core.layout.manageNote')}</p>
      {l.map(({ id, layout }) => (
        <div key={id} className="core-layout-row" data-layout={id}>
          <input className="core-input t-body" defaultValue={layout.name} maxLength={40} aria-label={t('core.layout.name')} aria-invalid={bad === id || undefined}
            onBlur={(e) => put(id, e.currentTarget)} onKeyDown={(e) => { if (e.key === 'Enter') put(id, e.currentTarget); }} />
          <span className="t-label">{t('core.layout.wins', { n: count(layout) })}</span>
          <button type="button" className="core-btn t-body" data-cmd="layout.drop" onClick={() => { drop(id); bump(); }}>{t('core.layout.drop')}</button>
          {bad === id && <span className="t-body" role="alert">{t('core.layout.taken')}</span>}
        </div>
      ))}
    </div>
  );
}
