# 7단계 차례 0 — core 에 든 것의 목록 (검토 S7-12 §1 · S7-16 §3 ② — RETRO_7 의 재료 · 2026-11-29 17:23)

줄 수 = 그 commit 의 `frontend/src/core` 더한 줄 · 뺀 줄(시험 `.test.ts` 빼고 — `git show --numstat` 에서 셈). '둘째 공정' = 다른 ANDA(건조 시뮬레이션 등 — U-87)가 이 공정 낱말 없이 그대로 쓰는가.

| commit | 기능 | core | 어디 | 쓰는 창 · 곳 | 둘째 공정 |
|---|---|---|---|---|---|
| 14b45610 | 레벨의 표가 여는 줄을 정함(gate · hide) | +11 −4 | commands · def · types | 탐색기 · 리본 · 퀵 메뉴의 여는 줄 전부 | 씀(앱이 레벨 표를 줌) |
| 883b671c | 메뉴의 묶음(분석마다 한 줄 · 섞인 고름의 머리 말) · 넘기기 ▸ | +41 −7 | FrameApp · commands · def · types · terms | 모든 퀵 메뉴 | 씀 |
| 0f620244 | 창의 거절 말 아래 단추(Kind.offer) | +11 −6 | FrameApp · winState · windows · kind | Bar 창 아홉(롤을 만나면 '이 롤의 bar') | 씀 |
| 7728e6ee | 늦은 읽기를 버림(CmdCtx.picked) · 한 단계 위로 읽기 | +5 −1 | FrameApp · types | 넘기기 · 롤 창 | 씀 |
| 922cbbd6 | 한 단계 위로 읽은 창의 머리 말(targetName from) | +5 −2 | def · windows | 롤 창(bar 에서 연 것) | 씀 |
| f6578ad6 | 창의 메뉴를 자판으로(Shift + F10) · 초점 돌려줌 | +14 −1 | FrameApp · commands · terms | 모든 창 | 씀 |
| 4f2c186e | 도구 줄의 '옵션' 고정 칸 · 열 넘침(toolRow) | +22 −2 | registry · types · parts · toolRow | 도구 줄이 있는 창 전부 | 씀 |
| a18d8455 | 메뉴 12 줄 접기 · 탐색기 줄 빼기 · 메뉴 두 겹 | +55 −8 | FrameApp · commands · types · QuickMenu · terms | 모든 퀵 메뉴 | 씀 |
| 5ca26c7d | 알림 6 초 · 한 고름의 값들을 한 자리(seg) | +30 −11 | windows · registry · frame.css · parts · toolRow | 상태 줄 · FP 연속 차트의 세 단추 | 씀 |
| 5849950b | 넘겨 보기 ▸ · 틀의 창 줄 '창 ▸' | +12 −4 | FrameApp · commands · terms | 넘기는 창(Bar 창) · 12 줄 넘는 메뉴 | 씀 |
| 49d4dd5e | 자리의 줄이 맨 위 | +8 −2 | commands | 자리 메뉴(Bar 창 · 롤 매트릭스) | 씀 |
| **걸음 2 합** | | **+214 −48** | | | |
| eee1c571 | 거르개 상태 = 세트의 울타리(only) · setFence · 되돌리기 · 알림의 [되돌리기] | +19 −12 | FrameApp · def · explorerState · selection · world · types · act · terms | 탐색기 · 창 전부(resolve) | 씀(열쇠는 앱의 것) |
| 6ea494d1 | 탐색기 머리 아래 앱의 조각 자리(Slice) | +4 −0 | def · explorer | 탐색기 | 씀 |
| 134d6cfd | 창 머리 아래 한 줄(headLine · tight) | +22 −2 | def · windows · frame.css · index · parts | 거르개가 좁히는 창 · 📌 | 씀(7-나 의 맥락 띠 · bar 띠도) |
| 5192d47a | 창 몸이 울타리를 받음(BodyProps.fence) | +3 −2 | windows · kind | 롤 창 아홉(기간) | 씀 |
| bc592dab | 📌 창 고정(pinWindow · Origin pin) | +18 −6 | FrameApp · def · windows · types · terms · board | 모든 창 | 씀 |
| **걸음 3 합** | | **+66 −22**(한도 75) | | | |
| **차례 0 합** | | **+280 −70** | | | |

**어림과 다른 곳**: 걸음 2 는 어림 +62 ~ 66 의 세 배 남짓(S7-12 §1 에서 받음 — 두 겹 메뉴 · 12 줄 접기 · 알림 · 옵션 칸 · 늦은 읽기 · 머리 말 · 자판이 어림에 없었음). 걸음 3 은 걸음마다 어림 안(3-3 · 3-1 은 줄을 접어 맞춤 — 그 일 자체가 RETRO 의 재료: '줄 수를 맞추려 주석을 한 줄로 접은 것'은 기능의 크기가 아님).
**공정 낱말**: 모두 없음(L-1 시험이 지킴 — 자리 줄 시험(49d4dd5e)의 낱말 'layer' 를 잡았음). id 겹침은 L-2 가 둘 잡음('filter' · 'pin' → baro.filter · baro.pin).


## 차례 1 ~ 7 — core 는 차례 1 의 한 번뿐 (12/1 아침 · `git log bc592dab..HEAD -- frontend/src/core` 로 셈)

| 차례 | core | 대신 쓴 것(전용 층 · 옛 부품의 창 쪽 자리) |
|---|---|---|
| 1(현상 지도) | **+8 −4**(+ 시험 7 — git 의 수로는 +15 −4) — `967c8b39` takes.empty: 'root'(고른 것이 없으면 데이터 세트 전부 — 검토 S7-29 §3 에서 받음) | — |
| 2 ~ 3(순위 · 기여 · 타임라인 · 설비 요약 · 관리도) | 0 | `baro/` 의 창 · `baro/eqview/` · `lib/winStore` 의 WinHost 칸 |
| 4(원인 분석 · 증거의 표 · 어골도 · 1b · 기록 앞뒤) | 0 | WinHost.keep · unfinished · 숨은 옵션 셋(R2 의 이름 붙인 예외) |
| 5(Sankey 한 건 B · 집단) | 0 | `views/cause/sankeyLayout`(순수) |
| 6(실험 후보 · 관계 보기 한눈표) | 0 | 창 둘 · `eqview/candidates` · `eqview/relation` |
| 7(넘기기 → 새 창 · R6 · 증거 → 그 자리 · s7.R · cause.line) | **0** | `baro/pass.ts` goWindow · MatrixPanel 의 rowMarks(창 안일 때만) · WinHost.toRolls — 걸음 0 의 위험('sel' 이 FP 연속 차트에 닿는가)은 고름 + 창 열기 + 알림으로 비켜 감(core +6 ~ 8 의 둘째 안은 쓰지 않음) |
