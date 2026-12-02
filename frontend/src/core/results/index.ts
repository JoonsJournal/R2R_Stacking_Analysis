// core/results: questions, the result store and the seven cell states (docs/v070/arch/ARCH_04).
export { MAX_BYTES, openResults, qkey, RETRY_AFTER, WAIT_AFTER, type Results, type ResultsOpt } from './store';
export { ResultsContext, ResultsScope, useResult } from './useResult';
export { AskError, type Answer, type Cell, type CellState, type Job, type JobStatus, type Piece, type Question, type Server, type Stamp } from './types';
