// 7단계 차례 8 걸음 4: prints the 7단계 windows' option table (baro/optionTable) — pasted into
// docs/v070_reports/S7_차례8_옵션_대조표.md. Usage (frontend/): npx vite-node ../scripts/option_table.ts
import { KINDS } from '../frontend/src/baro/kinds';
import { optionTable } from '../frontend/src/baro/optionTable';
import '../frontend/src/baro/terms';

console.log(optionTable(KINDS.list));
