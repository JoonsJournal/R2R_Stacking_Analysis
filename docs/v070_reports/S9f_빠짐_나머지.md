# rc5 #6 — 빠짐 나머지 (표 한 장 · 검토 S7-83 §2 · U-160)

- 근거: `RC8_부품_대조.md` §5 · CHECK_rc4 의 70 줄('아직 빠진 것 — rc5 #6') · S7-58b §3 의 6 줄 · S7-83 §2(걸음 0 없이 — 표 한 장).
- 차례 = 작은 것부터 · 항목마다 커밋 · 넷마다 점검 요청. 새 셈 0 · core 0 이 목표(넘으면 그 줄에 적고 알림).

| # | 무엇 | rc8 | 2판 지금 | 2판에서 할 것 | 검사 |
|---|---|---|---|---|---|
| 1 | 설비 비교 격자의 차례 '모델끼리 묶기' · '설비 효과 순' | `views/timeline/CompareGrid.tsx` `cmp-order-*` | 차례 = 이름 · 나쁨 · 수 | 격자의 차례 옵션에 두 값 — 묶기 = 모델이 같은 열끼리(열 차례) · 설비 효과 순 = rc8 /compare 의 효과(설비 순위와 같은 답 — compareOnce) | eqgrid 차례 검사 |
| 2 | 롤 매트릭스 색 범례 · 셀 표시 설명 | `views/RollView.tsx:606–612` Legend · CellLegend | 없음(주석은 '상세 창') | 매트릭스 창의 상세 창 '결과' 탭에 rc8 Legend · CellLegend 그대로 | matrix 상세 검사 |
| 3 | 3D 재생 속도 · ■ · '재생 N층' | `BarView.tsx:522–526` · `barStore.ts:20` | 재생만(다시 누름 = 멈춤) | 옵션 '재생 속도'(층/초 — rc8 의 값들) · 명령 ■(멈추고 머리 지움) · 재생 중 머리 줄 '재생 N층' | bar3d 재생 검사 |
| 4 | 3D 카메라별 선 켜기 · 끄기 칩 | `ViewTools.tsx:200–209` · `barStore.ts:46` `fpOff` | 없음 | 옵션 '끈 카메라'(목록 — 그 데이터의 카메라) · 도구 줄 ▾ | bar3d 검사 |
| 5 | 3D 배지들 — 규격(한 변 mm / 미지정) · 측정의심 · 기본 설계값 · 카메라 배치 · OFF 주의 · 실제 비율 | `BarView.tsx:561–581` | 없음 | 창 머리 아래 줄(틀의 headLine)에 rc8 의 말 그대로 — 있는 것만 | bar3d 검사 |
| 6 | MarginCard(MARGIN 카드) | `BarView.tsx:633` | 없음 | Bar 창의 상세 창 '결과'(BAR_DETAIL) 맨 위에 rc8 카드 | bar_detail |
| 7 | FP 연속 차트의 구간 단추 다섯 — 이 구간 이어 보기 · 구간 값 맞춤 · 재생 · 이 구간 원인 · 구간 xlsx | `RollFpRun.tsx:918–925` | 구간 메뉴가 틀에서 버려짐 | 구간이 있을 때 켜지는 창 명령 다섯(도구 줄 ▾ '구간') — 손이 가는 일은 rc8 의 함수 그대로 | fprun_span |
| 8 | ~~FP 모두의 카메라 강조~~ → **하지 않음 — rc8 에 없음**(12/3 코드로 가림) | rc8 FpAll 의 카메라 제목 누름 = 그 카메라의 FP 창 열기(`views/bar/FpAll.tsx` `onTitle` → `openFp`) · 3D 의 굵은 카메라(`focusCam`)는 요인 폭포에서만(`CausePanel.tsx:86`) | 제목 누름 → `fpchart` 창(대조 72 줄 '옮김') | 없음(새 기능을 지어내지 않음 — CLAUDE.md) | — |
| 9 | 모름 11 정리 — **끝(12/3)** | 대조 §0 '모름' | — | 아홉 줄: 빠짐 6(PointerChip · hint-3d · SaveViewDefault · reset-view · fprun-range-row · 조작 안내 넷) · 옮김 3(ViewHead · fp-pin · rolls-not-here — sel-out-of-set 은 일부러 뺌) · 둘은 12/1 에 이미 됨 · 새 빠짐 여섯은 rc6 의 표로(map 넷 · 3D 는 한 줄씩이라 작음) | — |

**하지 않는 것(이 표 밖)**: 대조 §5 의 나머지(EventRail · IndexStory · ParityDiff · DetailIndices · face-chip · gfx-banner · 줄 · 축 오른쪽 메뉴 · 점 단추 · [선택 영역 확대] · 롤 경향의 이 구간 애니메이션 · 규격 칩 · 롤 나누기 배지 · GradeNotice)는 rc6 의 표로 — 여기서 하나라도 되면 그 줄에 적음.
