// The detail pane's view (review S4-14 — FrameApp split; UI_08 1장): its head, path, pin and the four tabs' content from
// the app's registration — the memory and what it follows are detailState.ts.
import type { DetailState } from './detailState';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { DetailPane, DetailRows, DetailSay } from '../frame';
import { OptionForm } from '../frame/OptionForm';
import { optionsOf, setOption } from '../windows/options';
import { view } from '../ws/view';
import type { TreeSource } from '../frame/TreePane';
import type { TargetRef } from '../targets';
import { keyOf } from '../targets/types';
import { t } from '../terms';
import type { AppDef } from './def';
import type { Selection } from './selection';
import type { World } from './world';
import { setDetailSlot } from './detailSlots';
import { detailTabsOf, type DetailTabKey } from '../windows/kind';

export function DetailArea({ def, W, S, D, source, nameOf, winLine }: { def: AppDef; W: World; S: Selection; D: DetailState; source: TreeSource | null; nameOf: (r: TargetRef) => string;
  /** The followed window's own result line (its head's conclusion — S4-25 §2 (나)). */ winLine?: string | null }): ReactNode {
  const { follow, followWin, pin } = D;
  const fs = follow.length ? def.summary?.(follow) : undefined;
  const r = follow.length ? def.resultSay?.(follow) : null;
  // (NOTE_1201b §2: the followed window's kind fills these tabs — a node each, the board draws the part into it)
  const fw = followWin && W.w.windows[followWin] && !(pin?.win && !W.w.windows[pin.win]) ? followWin : null;
  const parts = detailTabsOf(fw ? def.kinds.get(W.w.windows[fw].kind) : undefined);
  const slot = (tab: DetailTabKey) => (parts.includes(tab) ? <div className="core-detail-part" data-testid={`detail-part-${tab}`} data-win={fw ?? undefined} ref={(el) => setDetailSlot(tab, el)} /> : null);
  return (
    <DetailPane width={D.dt.width ?? (window.innerWidth < 1400 ? 260 : 300)} setWidth={(x) => D.put({ width: x })}
      tab={D.dt.tab ?? 'target'} setTab={(x) => D.put({ tab: x })}
      head={follow.length ? [fs?.left ?? t('core.detail.count', { n: follow.length }), fs?.right].filter(Boolean).join(' · ') : t('core.detail.none')} empty={!follow.length}
      path={follow.length === 1 ? [...(source?.path(follow[0]) ?? []).filter((x) => x.kind !== def.tree.rootRef(x.root).kind), follow[0]]
        .map((x) => ({ text: source?.info(x).label ?? x.id, run: source?.info(x).pick ? () => S.pickAll([x]) : undefined })) : []}
      pinned={!!pin} pin={() => D.setPin(pin ? null : { members: follow, win: followWin })} close={D.close}
      body={{
        target: <>{follow.length && (!parts.includes('target') || D.looking) /* (S7-72 §1 ①: a kind with its own '대상' says it — the rows were the same twice · rc5 #5: a double click's — its rows first) */ ? <DetailRows rows={def.detailRows?.(follow) ?? follow.slice(0, 20).map((x) => [x.kind, nameOf(x)] as [string, string])} />
          : !parts.includes('target') && <DetailSay text={t('core.detail.none')} />}{slot('target')}</>,
        picked: parts.includes('picked') ? slot('picked') : follow.length ? (
          <ul className="core-detail-list t-body" data-testid="detail-picked">
            {follow.slice(0, 200).map((x) => <li key={keyOf(x)} className="core-ellipsis">{nameOf(x)}</li>)}
            {follow.length > 200 && <li className="t-label">{t('core.detail.more', { n: follow.length - 200 })}</li>}
          </ul>) : <DetailSay text={t('core.detail.none')} />,
        result: <>{def.resultBand && <ResultBand key={fw ?? ''} states={def.resultBand} />}{pin?.win && !W.w.windows[pin.win] ? <DetailSay text={t('core.detail.winClosed')} action={{ text: t('core.detail.unpin'), run: () => D.setPin(null) }} />
          : winLine ? (<>{/* (S4-25: what the window shows, said here too — then where the rest is) */}
              <div className="core-detail-say t-body" data-testid="detail-winline"><span className="t-label">{t('core.detail.winLine')}</span><span>{winLine}</span></div>
              {r && !parts.includes('result') && <DetailSay text={t(r.more ?? r.term)} action={r.action ? { text: t(r.action.term), run: r.action.run } : undefined} />}</>)
          : parts.includes('result') ? (r ? <DetailSay text={t(r.term)} action={r.action ? { text: t(r.action.term), run: r.action.run } : undefined} /> : null) /* (a kind with its own '결과' says it — not the frame's 'none yet' above it · 검토 S8-20e: the app's own result line stays above it) */
          : r ? <DetailSay text={t(r.term)} action={r.action ? { text: t(r.action.term), run: r.action.run } : undefined} /> : <DetailSay text={t('core.detail.noResult')} />}{slot('result')}</>,
        // step 12: the window's options placed in the detail pane (UI_05 Q7 — 표시 옵션 opens this tab)
        option: (() => {
          const id = W.focused && W.w.windows[W.focused] ? W.focused : followWin && W.w.windows[followWin] ? followWin : null;
          const k = id ? def.kinds.get(W.w.windows[id].kind) : undefined;
          if (!id || !k) return <DetailSay text={t('core.detail.noWindow')} />;
          return <OptionForm options={k.options ?? []} value={optionsOf(W.w, k, id)} set={(key, v) => W.act(setOption(view(W.ws.model), k, id, key, v))} />;
        })(),
      }} />
  );
}

/** rc9 §5 (AppDef.resultBand): one line above '결과' — per state the count of the tab's rows marked `data-band="<id>"` (the
 *  app's ids · words · colours); pressed: only that state's rows (`hidden` — a marked row sets no inline display; again: all).
 *  Not shown while no row is marked. */
function ResultBand({ states }: { states: NonNullable<AppDef['resultBand']> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState<Record<string, number>>({}), [only, setOnly] = useState<string | null>(null);
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const count = () => { const c: Record<string, number> = {};
      box.querySelectorAll<HTMLElement>('[data-band]').forEach((e) => { const k = e.getAttribute('data-band') ?? ''; c[k] = (c[k] ?? 0) + 1; e.hidden = !!only && k !== only; });
      setN((p) => (JSON.stringify(p) === JSON.stringify(c) ? p : c)); };
    count();
    const mo = new MutationObserver(count); mo.observe(box, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [only]);
  const any = states.some((x) => n[x.id]);
  return <div ref={ref} className="core-result-band t-body" data-testid="detail-band" data-only={only ?? ''} role="toolbar" aria-label={t('core.detail.band')} style={{ display: any ? 'flex' : 'none', gap: 4, padding: '2px 8px', flexWrap: 'wrap' }}>
    {states.map((x) => <button key={x.id} type="button" className="core-btn t-body" data-state={x.id} data-n={n[x.id] ?? 0} aria-pressed={only === x.id} disabled={!n[x.id]} onClick={() => setOnly(only === x.id ? null : x.id)}>
      <i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 5, background: x.color, marginRight: 4 }} />{t(x.term)} {n[x.id] ?? 0}</button>)}</div>;
}
