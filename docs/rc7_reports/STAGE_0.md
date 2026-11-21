# 묶음 0 · 준비 — 끝 (목 11/19 23:55)

| 항목 | 결과 |
|---|---|
| 0-1 기록 파일 | `RC7_PROGRESS` · `RC7_DECISIONS` · `RC7_BUGS` · `RC7_IDEAS` · `RC7_CHROME_CHECK` · `rc7_reports/` |
| 0-2 수신함 | #59 ~ #93 (RC7_PLAN 1-1 ~ 6-6 · 0-5) |
| 0-3 대조표 | `RC7_MATRIX.md` — 실제 Chrome 1920 × 1080 으로 채움. **안 됨: 조작 51칸 · 선택 86칸**(빈칸 0) |
| 0-4 칸마다 한 검사 | `frontend/e2e/rc7_matrix.spec.ts` — 66칸 × 2 시간대, 안 됨 칸은 fixme(묶음이 고치면 TODO 에서 뺌) |
| 0-5 이름 | Sherlock BARo ANDA — 머리 · 탭 · 별도 창 셋의 탭(두 곳은 이번에 앱 이름을 붙임) |
| 전체 검사 | pytest 743 · 같은 값 대조 37 · R2R_PERF 5 · ruff · vitest 158 · lint · build · e2e 522 통과(건너뜀 92 = fixme 88 + 기존 4) |
| Chrome 점검 | 받는 기준 4 · 시나리오 네 갈래 14 — `RC7_CHROME_CHECK.md` 묶음 0 |
| 찾은 것 | B1 고침(묶음 2) · B2 불편(도구) · **B3 막음: [20개 더 계산] 의 진짜 원인**(화면의 POST 에 dataset 이 빠져 422 + 요약을 보관된 답으로 다시 읽음) — 묶음 1 에서 고침 |
| 계획과 다른 것 | Q2 를 고침: `heavy` 의 열쇠는 설정의 해시이지 [자료] 의 지문이 아님 |
| 세마포어 | 남은 9971 / 10000 |
| 시간 | 계획 1 h · 실제 약 2 h(대조표를 실제 Chrome 으로 채우는 데 — 점검 도구에서 Chrome 이 통째로 닫히는 일 네 번) |
