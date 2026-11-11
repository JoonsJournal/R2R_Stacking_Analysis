// ① DB load form per site, kept in this browser: period, equipments, models, boundary, add-to target.
import type { DbFilter } from '../api';
import { store, stored } from './nav';

export interface FormMemo { from: string; to: string; equips: string[]; typed: string; models: string; boundary: DbFilter['boundary']; target: string }
const formKey = (site: string) => `db.form.${site}`;

export function readForm(site: string): FormMemo | null {
  try { return JSON.parse(stored(formKey(site)) ?? 'null') as FormMemo | null; } catch { return null; }
}

export function saveForm(site: string, memo: FormMemo): void {
  store(formKey(site), JSON.stringify(memo));
}

/** A load into `dataset` finished: the next load of this site adds to it (also after the form remounts). */
export function formLoadedInto(site: string, dataset: string): void {
  store(`db.last.${site}`, dataset);
  const f = readForm(site);
  if (f) saveForm(site, { ...f, target: dataset });
}
