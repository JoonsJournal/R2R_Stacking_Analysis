// vitest: the settings the server would send (GET /settings), built from the same files.
import display from '../../../backend/app/display.json';
import loader from '../../../backend/barshape/loader.json';
import thresholds from '../../../backend/barshape/thresholds.json';
import { type AppSettings, setAppSettings } from '../lib/appSettings';

const labels = Object.fromEntries(Object.entries(thresholds.labels).filter(([k]) => !k.startsWith('_'))) as Record<string, number>;
setAppSettings({
  roll_gap_minutes_db: loader.roll_gap_minutes_db, roll_in_progress_minutes: loader.roll_in_progress_minutes, datum_n: 20,
  t_min: labels.t_min, t_weak: labels.t_weak, labels,
  metrics: display.metrics as unknown as AppSettings['metrics'], layers: display.layers as unknown as AppSettings['layers'],
});
