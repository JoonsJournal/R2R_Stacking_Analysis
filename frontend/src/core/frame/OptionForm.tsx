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
