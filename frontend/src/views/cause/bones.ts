// 7단계 차례 4 걸음 4 (S7_차례4_걸음4_걸음0_어골도 · U-111): the fishbone's middle bones — rc8's 36 hypotheses grouped by their
// dictionary names (NOTE_1124 6.2's draft, unchanged): side → middle bone → hypothesis ids. 'other' holds what the dictionary
// lacks (recorded cases — U-113, 8단계).
export type Side = 'roll' | 'equip' | 'camera' | 'other';
export const BONES: { side: Side; bone: string; hyps: string[] }[] = [
  { side: 'roll', bone: '두께 · 형상', hyps: ['R1', 'R4'] },
  { side: 'roll', bone: '신축 · 당겨짐', hyps: ['R2', 'R3'] },
  { side: 'roll', bone: '인쇄 패턴', hyps: ['R6', 'R7', 'R10', 'R12'] },
  { side: 'roll', bone: '감김 · 롤의 안팎', hyps: ['R5', 'R11', 'R13'] },
  { side: 'roll', bone: '구간의 결함 · 이음', hyps: ['R8', 'R9'] },
  { side: 'equip', bone: '테이블 · 정렬', hyps: ['E1', 'E2', 'E3', 'E13'] },
  { side: 'equip', bone: '가압 · 쌓는 동작', hyps: ['E4', 'E10', 'E15', 'E16'] },
  { side: 'equip', bone: '이송 · 장력 · 롤러', hyps: ['E5', 'E6', 'E7'] },
  { side: 'equip', bone: '흡착 · 소모품', hyps: ['E9', 'E11'] },
  { side: 'equip', bone: '정지 · 재가동 · 열', hyps: ['E8', 'E12', 'E14'] },
  { side: 'camera', bone: '설정', hyps: ['M1', 'M2', 'M3'] },
  { side: 'camera', bone: '고정 · 재조정', hyps: ['M4', 'M7'] },
  { side: 'camera', bone: '광학 · 인식', hyps: ['M5', 'M6'] },
];
const BY = new Map(BONES.flatMap((b) => b.hyps.map((h) => [h, b] as const)));
/** A hypothesis id's middle bone (none: the 'other' side). */
export const boneOf = (hyp: string) => BY.get(hyp) ?? { side: 'other' as Side, bone: '그 밖', hyps: [] };
