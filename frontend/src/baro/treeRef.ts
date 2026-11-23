// The app's one tree (baro/app/def makes it) — for a window body that sends to the old frame through the bridge
// (step 6: "Bar 보기에서 열기" in the FP 연속 차트 window).
import type { BaroTree } from './tree';

let tree: BaroTree | null = null;
export const setBaroTree = (t: BaroTree): void => { tree = t; };
export const baroTree = (): BaroTree | null => tree;
