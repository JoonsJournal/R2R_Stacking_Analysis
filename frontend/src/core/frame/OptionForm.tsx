// The detail pane's option tab (UI_05 Q7 · 3장 #8 — stage 4 step 12): the options of the window in use that the kind
// places in the detail pane, grouped by whose they are (this window · windows of this kind · the windows that move
// together · the app — so the reader knows what else changes). A flag is a check box, a pick its values, a number a
// field (kept on Enter or when it is left); a list is set elsewhere — off, with where (U-46 · U-81).
import { useEffect, useState } from 'react';
import { t } from '../terms';
import type { OptionDef } from '../windows/kind';
import { numberOk } from './optionValue';
import { tip } from './tipProps';

const SCOPES = ['window', 'kind', 'group', 'app'] as const;

function NumberField({ o, v, set }: { o: OptionDef; v: number; set: (n: number) => void }) {
  const [s, setS] = useState(String(v));
  useEffect(() => { setS(String(v)); }, [v]);
  const n = Number(s);
  const bad = !numberOk(o, s);
  const keep = () => { if (!bad && n !== v) set(n); else if (bad) setS(String(v)); };
  return (
    <input className="core-input t-body core-opt-num" type="number" value={s} min={o.min} max={o.max} step={o.step} aria-invalid={bad || undefined}
      {...tip({ name: t(o.term), one: o.min != null ? t('core.opt.range', { min: o.min, max: o.max ?? '', step: o.step ?? 1 }) : undefined })}
      onChange={(e) => setS(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep(); }} /* (Esc is the frame's — one place, ARCH_05 6.7) */
      data-opt={o.key} />
  );
}

/** A range written as text (review S4-50): kept on Enter or when left — not a value it takes: back, with why. */
function RangeField({ o, v, set }: { o: OptionDef; v: unknown; set: (x: unknown) => void }) {
  const shown = v == null ? '' : o.text?.(v) ?? String(v);
  const [s, setS] = useState(shown);
  useEffect(() => { setS(shown); }, [shown]);
  const r = s.trim() === '' ? { v: null } : o.parse!(s.trim());
  const keep = () => { if ('v' in r) { if (r.v !== v) set(r.v); } else setS(shown); };
  return (
    <span className="core-opt-range">
      <input className="core-input t-body core-opt-text" value={s} aria-invalid={'why' in r || undefined} data-opt={o.key}
        {...tip({ name: t(o.term), off: 'why' in r ? t(r.why) : undefined })}
        onChange={(e) => setS(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep(); }} />
      {(o.presets ?? []).map((p) => <button key={p.term} type="button" className={`core-seg-btn t-body${p.value === v ? ' on' : ''}`} aria-pressed={p.value === v} onClick={() => set(p.value)} data-opt={`${o.key}.preset`}>{t(p.term)}</button>)}
      {v != null && <button type="button" className="core-seg-btn t-body" onClick={() => set(null)} data-opt={`${o.key}.clear`}>{t('core.opt.clear')}</button>}
    </span>
  );
}

/** A list of choices (review S4-50): a check box each · [모두] (null = all). */
function ListField({ o, v, set }: { o: OptionDef; v: string[] | null; set: (x: string[] | null) => void }) {
  const ids = o.choices!.map((c) => c.id);
  const on = (id: string) => !v || v.includes(id);
  return (
    <span className="core-opt-list" role="group" aria-label={t(o.term)}>
      {o.choices!.map((c) => (
        <label key={c.id} className="t-body core-opt-check"><input type="checkbox" checked={on(c.id)} data-opt={`${o.key}.${c.id}`}
          onChange={() => { const cur = v ?? ids; const next = on(c.id) ? cur.filter((x) => x !== c.id) : [...cur, c.id]; set(next.length === ids.length ? null : next); }} />{t(c.term)}</label>
      ))}
      <button type="button" className={`core-seg-btn t-body${!v ? ' on' : ''}`} aria-pressed={!v} onClick={() => set(null)} data-opt={`${o.key}.all`}>{t('core.opt.all')}</button>
    </span>
  );
}

export function OptionForm({ options, value, set }: { options: OptionDef[]; value: Record<string, unknown>; set: (key: string, v: unknown) => void }) {
  const shown = options.filter((o) => o.place?.detail);
  if (!shown.length) return <div className="core-detail-say t-body">{t('core.detail.noOption')}</div>;
  return (
    <div className="core-opt-form" data-testid="detail-options">
      {SCOPES.map((sc) => {
        const list = shown.filter((o) => o.scope === sc);
        if (!list.length) return null;
        return (
          <section key={sc} className="core-opt-group" data-scope={sc}>
            <div className="t-label core-opt-head">{t(`core.opt.scope.${sc}`)}</div>
            {list.map((o) => {
              const v = value[o.key];
              return (
                <div key={o.key} className="core-opt-row" data-opt-row={o.key}>
                  {o.type === 'flag' ? (
                    <label className="t-body core-opt-check"><input type="checkbox" checked={!!v} onChange={(e) => set(o.key, e.target.checked)} data-opt={o.key} />{t(o.term)}</label>
                  ) : (
                    <>
                      <span className="t-body core-opt-name">{t(o.term)}</span>
                      {o.type === 'pick' ? (
                        <span className="core-seg" role="group" aria-label={t(o.term)}>
                          {(o.values ?? []).map((x) => (
                            <button key={x.id} type="button" className={`core-seg-btn t-body${v === x.id ? ' on' : ''}`} aria-pressed={v === x.id} onClick={() => set(o.key, x.id)} data-opt={`${o.key}.${x.id}`}>{t(x.term)}</button>))}
                        </span>
                      ) : o.type === 'number' ? <NumberField o={o} v={Number(v)} set={(n) => set(o.key, n)} />
                        : o.type === 'range' && o.parse ? <RangeField o={o} v={v} set={(x) => set(o.key, x)} />
                        : o.type === 'list' && o.choices ? <ListField o={o} v={v as string[] | null} set={(x) => set(o.key, x)} />
                        : <span className="t-label core-opt-off" {...tip({ name: t(o.term), off: t('core.opt.elsewhere') })} aria-disabled="true" tabIndex={0}>{t('core.opt.elsewhereShort')}</span>}
                    </>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
