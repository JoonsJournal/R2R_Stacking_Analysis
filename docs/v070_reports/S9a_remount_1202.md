# S9a 첫날 — 몸을 떼었다 붙이면 무엇을 잃나 (`remount_check` · 12/2 · rc5 #1 · 검토 S7-63 §4 · S7-68 §2-1)

- 무엇: 지금 틀(rc4 = rc5 의 시작)에서 **작업판을 오가는 것 = 탭을 오가는 것**(둘 다 몸을 뗌 — `core/app/windows.tsx`). 종류마다 ① 맞는 고름으로 엶 ② 사람처럼 몸을 만짐(굴림 · 안 고른 탭 · 접힌 줄 · 안 누른 단추 · 첫 상자 · 첫 목록) ③ 지문 ④ 다른 작업판에 갔다 돌아옴 ⑤ 지문 — 다른 것 = 잃는 것.
- 어디서: scratch 사본(8070 · 8071 — rc5wt 의 빌드 · 사용자의 자료가 아님) · 1920 × 1065 · 어두운 꼴. 날 값 `~/r2r_v070/rc5_remount/r3.json`.
- 결과(잰 값): **종류 37 · 모두 뗌(37/37) · 그림 0 실패 · 페이지 오류 0 · 무엇을 잃는 종류 7**. 만져서 바뀐 것이 있는 종류는 10 — 나머지 27 은 몸 안에 일반 손길(굴림 · 탭 · 접기 · 단추 · 상자 · 목록)이 닿는 것이 없음(옵션은 도구 줄 · 상세 창 = 모델에 있어 떼어도 남음).

## 1. 잰 것 — 잃는 일곱

| 종류 | 만진 것 | 잃는 것 | 거슬림(권고) |
|---|---|---|---|
| `rolltrend` · `rolldatum` · `rolldiag` | 굴림 | 몸의 세로 굴린 자리 → 맨 위 | **거슬림** — 긴 표 · 긴 그림에서 돌아올 때마다 처음부터 |
| `eqsummary` · `relation` | 굴림 | 같음 | **거슬림** |
| `barindex` | 굴림(가로) | 가로 굴린 자리 → 왼쪽 끝 | **거슬림** |
| `eqtimeline` | 단추 · 상자 · 목록 | 촘촘 / 보통(줄 높이) · 상자 하나 · 접은 묶음(설비) 둘 → 처음 값 | **거슬림** — rc8 의 `TimelineView` 가 제 안에 듦 |

## 2. 일반 손길이 닿지 않는 것 — 코드로 셈 (`useState` · baro 의 몸)

몸 안의 상태 가운데 사람이 고른 것(크기 · 틱 · 그린 수처럼 다시 세는 것은 뺌):

| 종류(파일) | 상태 | 잃으면 |
|---|---|---|
| `eqcand` | 표의 줄 세우기(`by`) · 누른 줄(`picked`) | **거슬림**(줄 세우기) · 누른 줄은 작음 |
| `rollmatrix`(`matrixBody`) | 펼친 모델 띠(`open`) · 고른 칸(`region`) · 쓰는 모델(`use`) | **거슬림**(펼친 띠) · 고른 칸은 작음 |
| `eqmap` · `eqmapb`(`EqGrid` · `eqgridBody` · `eqmapBody`) | 확대(`z`) · 굴린 자리(`scroll`) · 고른 줄 · 칸 · 카드의 칸 | **거슬림**(확대 · 굴림) |
| `eqtimeline` | 고른 롤(`mine`) | 작음 |
| `eqrank` · `eqfactors` · `relation` · `eqcontrol` | 누른 줄 · 점(`picked` · `px` · `recAt`) | 작음 |
| `rolldatum`(`datumBody`) | 고른 쌍(`pair`) · 재생 중(`play`) | 작음(재생은 멈춤이 맞음) |
| `rollmargin`(`marginBody`) | 물은 줄(`asked`) | 작음 |
| `causeflow` | '찾은 유형 없음' 펼침(`all`) | 작음 |
| `bar3d` | 보는 자리(`vs` — rc8 의 Bar3D 가 알리는 것) | 모름 — 카메라가 처음으로 돌아가면 거슬림(구현 때 손으로 봄) |

## 3. 권고 (판정 — 검토자)

| # | 무엇 | 어디 | 줄 |
|---|---|---|---|
| R1 | **굴린 자리를 틀이 기억**: 몸을 뗄 때 몸 안의 굴린 요소(차례 번호)의 `scrollTop · scrollLeft` 를 틀의 기억(`reports[id]` 와 같은 곳 — 모델에 쓰지 않음 · 새로 고치면 잃음)에 두고, 붙여 그림이 선 뒤 되돌림. 종류마다 하면 여섯 곳 + 앞으로 생길 모든 표 | core(`app/windows.tsx` · `frame/parts.tsx` WindowBox) — 공정 낱말 0 | core +25 ~ 35 |
| R2 | `eqtimeline` 의 촘촘 · 상자 · 접은 묶음 · 고른 롤 → 창의 보기(`view.set`) | baro(`eqtimelineBody`) + rc8 `TimelineView` 에 값 · 알림 한 쌍 | baro +20 ~ 30 · views +10 |
| R3 | `eqcand` 의 줄 세우기 · `rollmatrix` 의 펼친 띠 · `eqmap` 의 확대 → `view.set` | baro | +15 ~ 25 |
| R4 | 나머지(누른 줄 · 고른 점 · 재생) — 그대로 잃음(탭을 오가면 '고름'이 풀림 — 앱의 고름은 남음) | — | 0 |

- 차례(권고): R1 은 '탭 = 창'(첫 커밋)과 함께 — 탭을 누를 때마다 떼기 시작하는 바로 그 커밋. R2 · R3 은 단추 셋 · 떠 있는 겹 다음.
- 검사: `remount_check` 를 R1 ~ R3 뒤에 다시 돌려 '잃는 종류 0'(만진 것 기준) — rc5 의 받는 값에 한 줄.

## 4. 한 것 (12/2 오전 — rc5)

| # | 한 것 | 잰 값 |
|---|---|---|
| R1 | 틀이 몸의 굴린 자리를 기억(`core/frame/parts.tsx` `useScrollKept` — 틀의 기억 · 모델에 안 씀 · 창을 닫으면 지움) | `remount_check` rolltrend · barindex: 잃음 0 |
| R2 | eqtimeline: rc8 화면의 주소(촘촘 · 묶기 · 상자)와 접은 묶음을 창의 보기 `eqtimeline.screen` 에 | `remount_check eqtimeline`: 잃음 0(만진 것 6) |
| R3 | eqcand 의 줄 세우기(`eqcand.by`) · rollmatrix 의 손으로 펼친 띠(`rollmatrix.open` — 같은 띠들일 때만) | 일반 손길이 닿지 않음 — 코드로 봄 |
| 남김 | eqmap · eqmapb 의 확대(EqGrid 의 `z`) · 누른 줄 · 고른 점(R4) | — |

- 적을 것: 보기 값은 동기화 묶음의 것 — 같은 묶음의 eqtimeline 창 둘은 화면 설정을 함께 씀(다른 보기 값과 같음).
