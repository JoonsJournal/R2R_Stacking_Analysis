# FLOW_TRACE — 분석 결과의 상호 참고 추적표 (v0.6.0-rc4)

기준: `docs/PLAN_v0.6.0_common.md` 2장 (K1 ~ K7). 연결마다 **만드는 함수 → 저장 위치 → 내려 주는 API → 그리는 화면 부품 → 검증하는 테스트**.
빈 칸은 **(없음)** 으로 적고, 맨 아래 "빈 칸 목록"에 모았다. 경로는 저장소 기준, API 는 모두 `backend/app/main.py`.
갱신: 2026-11-14 (rc4 C-2 · D-1 뒤).

## 연결 1 — 카메라별 구간 (cam_segments)

| 단계 | 내용 |
|---|---|
| 만드는 함수 | `backend/barshape/segments_trend.py:cam_segments` ← `backend/app/store.py:_cam_segments` |
| 저장 | 저장하지 않음 — 요청할 때 계산 (보통 구간 `bar_segments` 는 로드 때 저장) |
| API | `GET /bars/u/{uid}/segments?cams=true`, `GET /bars/u/{uid}/results?cams=true` |
| 화면 | ④ `frontend/src/views/bar/FpWindow.tsx` (추세 구간 적합선 겹쳐 그리기) |
| 테스트 | `backend/tests/test_consistency.py::test_trend_segments_are_stored_and_served`, `backend/tests/test_decisive.py` · e2e (없음) |
| **롤·설비 활용** | rc4 12: `backend/app/camlead.py` — ③ FP 연속 차트 [카메라별 구간·사건] (`GET /equipments/{eq}/fp-run-cams`, 차트 위쪽 굵은 선·▼), ② 진단 "먼저 움직이는 카메라"·카메라별 사건 몫·표본 적음 (`GET /equipments/{eq}/cam-lead`, `CompareView.tsx` `cmp-camlead`) · 테스트 `test_camlead.py`, e2e `fprun.spec.ts` · `compare.spec.ts` |

## 연결 2 — 평소 값 (Baseline)

| 단계 | 내용 |
|---|---|
| 만드는 함수 | `backend/app/context.py:_baseline` (bar 30개 이상 = 평소의 n배, 15~29개 = few "참고") |
| 저장 | 저장하지 않음 — 열 때 계산, `store.memo(("context", uid, key))` |
| API | `GET /bars/u/{uid}/context` · 결론 `GET /bars/u/{uid}/conclusion` (R4) |
| 화면 | ④ `views/bar/Panels.tsx:IndexCards` (`card-usual`, few = 흐리게 "참고 n배"), 결론 한 줄 `views/bar/ConclusionLine.tsx:ConclusionStrip` |
| 테스트 | `test_context.py::test_baseline_two_levels_and_matches`, `::test_rule_table` (baseline · baseline few) · e2e `context.spec.ts` |

## 연결 3 — 반복 층 (Recurring layer)

| 단계 | 내용 |
|---|---|
| 만드는 함수 | `context.py:_recurring` (④ bar), `context.py:roll_recurring` (③ 롤) |
| 저장 | 저장하지 않음 — ④ context memo, ③ `store.memo(("recurring", …))` |
| API | ④ `GET /bars/u/{uid}/context`, ③ `GET /equipments/{eq}/recurring` · ③ 롤 결론 `GET /equipments/{eq}/roll-conclusion` (L3) |
| 화면 | ④ `views/bar/EventRail.tsx` ◎ (`rail-recurring`, 분석 표시와 무관하게 항상), ③ `views/roll/LayerHeatmaps.tsx` 보라 점선 + `lh-recurring` ("반복 층 없음" 도 표시) |
| 테스트 | `test_context.py::test_recurring_layer`, `::test_roll_recurring_clusters`, `::test_roll_rule_table` · e2e `context.spec.ts`, `roll_lower.spec.ts` (주어진 답) |

## 연결 4 — 롤·설비 단위 만약 분석 (K7)

| 단위 | 만드는 함수 | 저장 | API | 화면 | 테스트 |
|---|---|---|---|---|---|
| bar | `store.py:bar_whatif` | 없음(요청 시) | `GET /bars/u/{uid}/whatif` | ④ `CausePanel.tsx` | `test_whatif.py`, e2e `cause.spec.ts` |
| 롤 | `app/rollwhatif.py:roll_whatif` → `gather` (갈래 3 + 요인 상위 5) | `store.memo(("whatif-rolls", …))` | `GET /equipments/{eq}/whatif-rolls` | ③ `views/roll/MarginGrade.tsx` (`mg-whatif`, [계산] 때만, 요인 상위 5 열) | `test_consistency.py::test_roll_whatif_gathers_the_bars` (요인 = bar 만약 분석) · e2e `margingrade.spec.ts` |
| 설비 | `rollwhatif.py:equip_whatif` (최근 150 bar) | `store.memo(("whatif-equip", …))` | `GET /equipments/{eq}/whatif-equip` | ② `views/timeline/CompareView.tsx:EquipWhatIf` (`cmp-whatif`, [계산] 때만) | `test_consistency.py::test_roll_whatif_gathers_the_bars` (설비 답) · e2e `compare.spec.ts` (주어진 답) |

- PLAN 2.8 의 "로드 때 미리 계산해 묶음에 저장"은 하지 않았다 — 요청할 때 계산(롤 20 bar × 갈래 3 ≈ 0.4 초, 요인 7개 후보 더하면 ≈ 1.4 초)으로 충분하고 로드 시간을 늘리지 않는다.

## 연결 5 — Datum 흐름

| 단계 | 만드는 함수 | 저장 | API | 화면 | 테스트 |
|---|---|---|---|---|---|
| ③ Datum 추세 | `app/datumtrend.py:datum_trend` (변화점·관계·결론에서 NG·재시작·동떨어진 bar 제외, `outliers`) | `store.memo(("datum-trend", …))` | `GET /equipments/{eq}/datum-trend`, `/datum-map` | `views/roll/RollDatum.tsx` (`datum-trend`, `datum-conclusion` = D 규칙 조각) | `test_datumtrend.py` (7), `test_consistency.py::test_fp_run_and_datum_trend_join_two_rolls` · e2e `datum.spec.ts` |
| ④ 작은 추세선 | `context.py:_datum` (같은 memo) | context memo | `GET /bars/u/{uid}/context` (`datum`) | `views/bar/CausePanel.tsx` `DatumFlow` (`datum-flow`) | e2e `context_flow.spec.ts` (DB bar, 주어진 맥락: 점 수·이 bar 표시·순위) · backend 단독 테스트 없음 |

## 연결 6 — 설비 특성

| 단계 | 만드는 함수 | 저장 | API | 화면 | 테스트 |
|---|---|---|---|---|---|
| ② 진단 | `app/compare.py:diagnose` (요인 프로파일 · 결정 카메라 · E 규칙 조각) | `store.memo(("compare-equip", …))` | `GET /compare/equip/{eq}` | `CompareView.tsx:Diagnosis` (`cmp-diag-conclusion` 조각, 맨 위 [③ 에서 이 설비 보기]) | `test_compare.py`, `test_consistency.py::test_equipment_compare_matches_the_bars` · e2e `compare.spec.ts` |
| ④ 맥락 | `context.py:_equipment` (지수 중앙값 1.5배), `context.py:_equip_profile` (진단의 상위 요인·결정 카메라) | context memo | `GET /bars/u/{uid}/context` | 결론 조각만 (R8 "이 설비 공통 / 이 bar 만의 것", 결정 카메라) | `test_context.py::test_rule_table` (equipment common · this bar alone) · e2e `context_flow.spec.ts` (제목 아래 결론 줄의 R8 조각 → ②) |

## 연결 7 — ④ 화면 안 흐름

| 단계 | 만드는 함수 | API | 화면 | 테스트 |
|---|---|---|---|---|
| 층 분해 | `barshape/decompose.py` (로드 때) → `store.py:bar_margin_cause` | `/bar`, `/bars/u/{uid}/margin-cause` | `Bar3D.tsx`, `LayerProfiles.tsx`, `CausePanel.tsx` | `test_cause.py`, e2e `cause.spec.ts` |
| 사건·추세 구간 | `barshape/segments_trend.py` (로드 때 저장) | `/bars/u/{uid}/segments` | `EventRail.tsx`, `LayerProfiles.tsx` 적합선 | `test_segments_trend.py`, `test_consistency.py::test_trend_segments_are_stored_and_served`, e2e `events.spec.ts`, `trend.spec.ts` |
| 형상 지수 | 엔진 (로드 때) | `/bar`, `/bars/u/{uid}/results`, `/story` | `Panels.tsx:IndexCards`, `IndexStory.tsx` | `test_consistency.py`, e2e `trend.spec.ts` |
| 요인 분해 | `bar_margin_cause`, `app/explain.py:explain` | `/margin-cause`, `/bars/u/{uid}/chain` | `CausePanel.tsx`, `ChainPanel.tsx` | `test_explain.py`, `test_consistency.py::test_explanation_chain_matches_the_cause_panel`, e2e `explain.spec.ts` |
| 만약 분석 | `bar_whatif` | `/bars/u/{uid}/whatif` | `CausePanel.tsx` | `test_whatif.py`, e2e `cause.spec.ts` |

## 연결 8 — 결론 생성기 (K5, `backend/app/conclude.py`, 규칙표 `docs/D3_conclusion_rules.md`)

| 화면 | 규칙 | API | 부품 | 테스트 |
|---|---|---|---|---|
| ④ bar 결론 | R0~R9 `conclude` | `/bars/u/{uid}/conclusion` | `ConclusionLine.tsx` (`concl-strip` 항상, [결론 ▾]) | `test_context.py::test_rule_table`, e2e `context.spec.ts` |
| ③ 품질 사슬 | Q0~Q3 `conclude_chain` | `/equipments/{eq}/quality-chain` (`conclusion_fragments`) | `QualityChain.tsx` (`chain-conclusion`) | `test_chain.py::test_conclusion_rules`, e2e `rollchain.spec.ts` |
| ③ 롤 요약 | L0~L5 `conclude_roll` | `/equipments/{eq}/roll-conclusion` | `Cards.tsx:RollConclusion` (`roll-conclusion`) | `test_context.py::test_roll_rule_table`, e2e `datum.spec.ts` |
| ③ Datum 종합 | D1~D3 `datum_fragments` | `/equipments/{eq}/datum-trend` (`conclusion.fragments`) | `RollDatum.tsx` (`datum-conclusion`) | `test_context.py::test_datum_fragments_link_their_bars`, e2e `datum.spec.ts` |
| ② 설비 진단 | E0~E7 (`compare.py:diagnose`) | `/compare/equip/{eq}` (`fragments`) | `CompareView.tsx` (`cmp-diag-conclusion`) | `test_consistency.py` (진단), e2e `compare.spec.ts` |

## 빈 칸 목록 (만들지만 쓰지 않음 · 그리지만 테스트 없음)

| # | 칸 | 상태 |
|---|---|---|
| 1 | 카메라별 구간의 롤·설비 활용 | rc4 12 에서 구현 (③ 연속 차트 겹치기, ② 진단 먼저 움직이는 카메라) |
| 2 | 카메라별 구간의 e2e | 있음 (`fprun.spec.ts` 카메라별 구간 수, `compare.spec.ts` 먼저 움직이는 카메라) |
| 3 | ④ Datum 진단의 작은 추세선 (`datum-flow`) | e2e 있음 (rc4, `context_flow.spec.ts`) · backend 단독 테스트는 없음 |
| 4 | ④ 설비 특성 조각 (R8) 의 e2e | 있음 (rc4, `context_flow.spec.ts`) |
| 5 | K7 "로드 때 미리 계산해 저장" | 하지 않음 — 요청할 때 계산(위 4 의 이유) |

- 해결된 칸 (이번 rc4): 설비 단위 만약 분석(연결 4, D-1), ③ 롤 요약·Datum 종합·② 진단의 결론 생성기(연결 8, D-1 G9), 반복 층이 없을 때의 표시(연결 3, C 25), 평소 값 두 단계와 설비 공통 구분(연결 2·6, C 24).
