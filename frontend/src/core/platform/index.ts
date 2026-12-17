// core/platform: the browser underneath the new frame — storage, copying, names (docs/v070/arch/ARCH_08 6.1).
// The only place in the new frame allowed to touch features that need a secure context (ARCH_시험 C-3).
export { openStore, placeOf, memoryRaw, later, shapesOf, type Store, type Rec, type Raw, type PutResult } from './store';
export { makeClock, type Clock } from './clock';
export { copyText, type CopyResult } from './copy';
export { fileName, namePart, stamp, newId } from './names';
export { screensAsk, screensCan } from './screens';
export { pickText, saveText } from './files';
