# STAGE H6 — 말 ("제품 모델" · U-47) (11/22 일 02:05 ~ 02:35)

**문 ① ② 지남** — 줄 9 (시나리오 줄 먼저), 찾은 것 0(설비 비교의 한 줄은 개발 API 를 다시 켜지 않아 생긴 것). ③ 낱말을 보는 시험을 새 말로 고침 + 전체 검사(H1 ~ H6 함께, 아래).

## 한 것

| | |
|---|---|
| "제품 모델" (U-44) | 화면 · 서버가 보내는 글(오류 · 안내 · xlsx 머리)의 "모델" 167 줄을 "제품 모델"로. 데이터의 키 · 주소의 값 · 파일 경로(`pattern_nominal/모델.json` 의 뜻)는 그대로 |
| "회사" (U-47) | 회사 Datum → 표준 Datum, 회사 공식 → 표준 공식, 회사 MARGIN · GRADE → DB 의 MARGIN · GRADE, 회사 배정 → 운영 서버 배정, 회사 기준 · 확인 → 현장 기준 · 확인, 그 밖(주석 · 작업 이름표) → 현장. P1-3: 사용자의 답이 없어 권고대로 |
| 엔진 | `backend/barshape` 의 글은 그대로(V-28) — 설비 비교의 변동 이름 "모델"은 화면에서만 "제품 모델" |
| 묶음 | 옛 작업 기록(rc*_reports · rc*_review · v070 · RC*/V070_ 기록 · STATUS · screenshots)을 뺌: 802 → 696 파일 |

## 검사

| 검사 | 결과 |
|---|---|
| pytest(낱말) | test_report · test_compjobs · test_serve · test_dbcheck · test_compare · test_cause_analysis_scenes · test_db_load_api 통과(되돌린 둘 뒤) |
| vitest · lint · tsc · ruff | 녹색 |
| 전체 검사 | `33b9a47` (H1 ~ H6) 도는 중 |

- 전체 검사 `33b9a47` (11/22 02:27 ~ 02:56) 녹색: pytest 784 · 대조 37 · PERF 5 · ruff · vitest · lint · build · e2e 794 통과. 세마포어 5323. CI 는 U-58 로 `b3f617d` 에서 한 번(44935776831).
