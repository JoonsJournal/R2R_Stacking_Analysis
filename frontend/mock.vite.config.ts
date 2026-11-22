// The mock-up's dev server (3-4): the app's config + the test name r2r.test, so the mock can be opened as a page that
// is not a secure context (docs/v070/arch/SPIKE_2 ③ · review S3-4). Used only with `vite --config mock.vite.config.ts`.
import { mergeConfig } from 'vite';
import base from './vite.config';

export default mergeConfig(base, { server: { allowedHosts: ['r2r.test'] } });
