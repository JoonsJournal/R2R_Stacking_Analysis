// G9 §3 작업 공간 파일 (`wsFile` — S8 rc9 걸음 0 §3): the frame's side of core/ws/file — 작업 공간 저장 (a name · the line on
// what goes in · a download `이름.anda-ws.json`) and 작업 공간 열기 (a file picked · its shape checked · its roots asked of the
// server · one question before what is open closes · one act). A root not here: [창 배치만 열기] — §2's load of its layout.
import { useState, type ReactNode } from 'react';
import { namePart, newId, pickText, saveText, stamp } from '../platform';
import { t } from '../terms';
import type { TargetRef } from '../targets/types';
import { capture } from '../ws/layout';
import { dropMissing, fromFile, openChanges, openNow, toFile, type FileRead, type RootStamp } from '../ws/file';
import { allOf, shownTab } from '../ws/place';
import { view } from '../ws/view';
import type { AppDef } from './def';
import { bodySize, type useLayouts } from './layouts';
import { GROUP } from './selection';
import type { World } from './world';

const EXT = '.anda-ws.json';
type Read = Extract<FileRead, { err: null }>;
type Btn = { cmd: string; term: string; run: () => void };

export function useWsFile(o: { def: AppDef; W: World; LY: ReturnType<typeof useLayouts>; on: boolean; show(title: string, body: ReactNode): void; close(): void }) {
  const { def, W, LY } = o;
  const defaultName = () => t('core.wsfile.defaultName', { at: stamp(new Date()) });
  /** The roots with their stamps now (the server asked) — null: it did not answer. */
  const rootsNow = async (): Promise<RootStamp[] | null> => {
    try { return (await def.roots()).map((r) => ({ id: r.id, stamp: r.stamp ?? null })); } catch { return null; }
  };

  /** Write the workspace now under the name given (a download). */
  const write = async (name: string) => {
    const roots = (await rootsNow()) ?? [];
    const text = toFile(W.ws.model, { roots, madeBy: def.build?.name ?? '', app: def.id, shape: def.shape, host: W.host, at: Date.now() });
    const file = `${namePart(name) || namePart(defaultName())}${EXT}`;
    saveText(file, text);
    W.setSay({ text: t('core.wsfile.saved', { name: file }) });
  };
  const save = () => o.show(t('core.wsfile.save'), <SaveWs first={defaultName()} note={t(def.wsNote ?? 'core.wsfile.note')} cancel={o.close} save={(name) => { o.close(); void write(name); }} />);

  /** The file put in place of what is open — one act (the data changed: the targets not here leave its sets in it). */
  const put = (r: Read, name: string, differ: boolean) => {
    const gone = (x: TargetRef) => def.tree.find(x).k === 'gone';
    const d = differ ? dropMissing(r.file, r.sets, gone) : null;
    const fixed = new Map((d?.changes ?? []).map((c) => [c.key, c]));
    W.act(openChanges(W.ws.model, r, W.host).map((c) => fixed.get(c.key) ?? c));
    const w1 = view(W.ws.model), to = shownTab(w1, W.host) ?? allOf(w1, W.host)[0];
    if (to) W.sync.focus(to);
    const text = d ? t('core.wsfile.differ', { n: d.n }) : t('core.wsfile.opened', { name, n: r.wins.length });
    if (r.outs.length) LY.outsAfter(r.outs, text); else W.setSay({ text });
  };

  const open = async () => {
    const got = await pickText(`${EXT},.json,application/json`);
    if (!got) return;
    const name = got.name.replace(/\.anda-ws\.json$|\.json$/i, '');
    const r = fromFile(got.text, { shape: def.shape, ups: def.ups ?? {}, host: W.host, newId: () => newId(), app: def.id, keep: [GROUP] });
    if (r.err) { W.setSay({ text: t(r.err === 'newer' ? 'core.wsfile.newer' : 'core.wsfile.notWs') }); return; } // (nothing changed)
    const here = await rootsNow();
    if (!here) { W.setSay({ text: t('core.wsfile.noCheck') }); return; }
    const ask = (text: string, btns: Btn[]) => o.show(t('core.wsfile.open'), <Ask text={text} btns={btns.concat([{ cmd: 'wsfile.cancel', term: 'core.wsfile.cancel', run: o.close }])} />);
    if (r.roots.some((x) => !here.some((h) => h.id === x.id))) {
      ask(t('core.wsfile.otherAsk'), [{ cmd: 'wsfile.layoutOnly', term: 'core.wsfile.layoutOnly', run: () => {
        o.close(); LY.loadLayout(capture(view(r.file), { host: r.main, body: bodySize(), name, at: Date.now() }));
      } }]);
      return;
    }
    const differ = r.roots.some((x) => { const h = here.find((y) => y.id === x.id); return !!h && h.stamp != null && x.stamp != null && h.stamp !== x.stamp; });
    const n = openNow(view(W.ws.model));
    if (!n) { put(r, name, differ); return; }
    ask(t('core.wsfile.closeAsk', { n }), [
      { cmd: 'wsfile.saveFirst', term: 'core.wsfile.saveFirst', run: () => { o.close(); void write(defaultName()).then(() => put(r, name, differ)); } },
      { cmd: 'wsfile.openIt', term: 'core.wsfile.openBtn', run: () => { o.close(); put(r, name, differ); } },
    ]);
  };
  return { on: o.on, save, open: () => { void open(); } };
}

function SaveWs({ first, note, save, cancel }: { first: string; note: string; save: (name: string) => void; cancel: () => void }) {
  const [name, setName] = useState(first);
  return (
    <form className="core-layout-save" data-testid="wsfile-save" onSubmit={(e) => { e.preventDefault(); if (name.trim()) save(name.trim()); }}>
      <label className="t-body">{t('core.wsfile.name')} <input className="core-input t-body" autoFocus value={name} maxLength={60} data-field="wsfile.name" onChange={(e) => setName(e.target.value)} />{EXT}</label>
      <p className="t-body" data-testid="wsfile-note">{note}</p>
      <div className="core-layout-btns">
        <button type="submit" className="core-btn t-body" data-cmd="wsfile.saveIt" disabled={!name.trim()}>{t('core.wsfile.saveBtn')}</button>
        <button type="button" className="core-btn t-body" data-cmd="wsfile.cancel" onClick={cancel}>{t('core.wsfile.cancel')}</button>
      </div>
    </form>
  );
}

function Ask({ text, btns }: { text: string; btns: Btn[] }) {
  return (
    <div className="core-layout-save" data-testid="wsfile-ask">
      <p className="t-body">{text}</p>
      <div className="core-layout-btns">
        {btns.map((b, i) => <button key={b.cmd} type="button" className="core-btn t-body" data-cmd={b.cmd} autoFocus={i === 0} onClick={b.run}>{t(b.term)}</button>)}
      </div>
    </div>
  );
}
