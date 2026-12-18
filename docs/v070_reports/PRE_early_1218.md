# PRE_early_1218 — 띠 ④ 앞의 조사 (읽기만 · 코드 0)

검토 S8-25 §3 다 · 12/18 · 머리 rc9wt `6353ebf5` · 읽은 것: `docs/v070_review/tools/field_settle.py` · 앱 코드. 큰 사본(`scratch_big9` 의 데이터 세트 2)은 `ls` · `dataset.json` 만 봄. **잰 것은 게이트 r9j 뒤에 아래 §6 에 더함.**

## 1. 가운데 곡선

**답: `P_ep` 로는 안 됨.** 층 번호마다의 곡선은 성분 비교의 묶음 반복(`eqview/parts.compare` 의 `repeat.R`)이 이미 냄 — 다만 신호는 카메라 여덟뿐 · 모드(층 눈금) · `margin_calc` 없음.

| 항목 | 내용 · 근거 |
|---|---|
| `P_ep` | `partsbase.py` 는 저장만(`<ds>/partsbase/<sha1(eq\|model)>.json`). 셈은 `eqview/base.py:96-98` — bar 모양 x_b = trace − D 의 가운데 · **[8 신호 × 40 칸]**(`base.py:17` · `:69-73`) |
| 층 눈금 | **층 번호가 아님** — 칸 40 = bar 의 자리(%) · `heavy.py:91` `linspace(0, n, 40)`. 칸의 층 위치(`heavy.py:99-100`)는 `base.reduce` 에서 버려짐. 600 층이면 칸 하나 = 15 층 → Datum 1 ~ 20 층 안의 경계가 갈리지 않음 |
| 층 번호마다 있는 것 | 롤마다 `repeat {k, R}`(`heavy.py:107` · `rolltrend/repeat.py:14-33`) — 층 k 마다 bar 들의 Datum 상대값 가운데(홀 · 짝 그대로). 설비 × 모델로 모음 = `eqview/parts.py:232-262` · 끝점 `/eqview/parts`(`main.py:3372-3398` · 묶음 6 · 롤 20 한도). 두 무리 곡선이 되려면 '무리 = 설비 여럿의 롤 전부의 가운데' 를 새로 모음(compare 의 묶음 하나를 넓힌 꼴) |
| 신호 여덟 | 카메라 4 × X · Y — field_settle 의 `d_FPn_x · y` 와 같은 바탕. field_settle 은 홀 · 짝 둘을 평균(`field_settle.py:69-80`) · `R` 은 안 함 |
| 모드 | 성분 비교 `kind=mode` 의 여덟(Tx Ty Sx Sy Ax By Kx Ky — `parts.py:26` · 칸 눈금) ≠ field_settle 의 `layer_disp` 모드(`tx ty dx dy rot shear` — `barshape/pipeline.py:19`). **어휘를 정해야 함** |
| `margin_calc` | heavy · partsbase 어디에도 없음 — 층의 표(`layer_disp`)에만(`barshape/dataset.py:244-249` · DB 데이터 세트일 때만) |
| 빈 설비 × 모델 | 큰 사본: 설비 × 모델 357 · partsbase 파일 357(다 있음) · bar 20 개 밑인 묶음 **54 / 357(15 %)** — 하한. `P_ep` 는 쓸 bar 20 밑이면 없음(`base.py:19` · `:95`) |

## 2. 층의 마진

| 항목 | 내용 · 근거 |
|---|---|
| 파일 · 열 | `<ds>/parts/<설비>/layer_disp.parquet`(`barshape/dataset.py:1076-1088` · 이름의 글자 · 숫자 · `-_` 밖은 `%XX`). 열 ≈ 50 · 한 줄 ≈ 400 B: uid · layer_idx · l1_x…l4_y · tx ty rot shear dx dy … · d_FPn_x · y · grade · `margin_calc` · grade_calc · outside · l_calc / w_calc(`dataset.py:131-148` · `:244-249`) |
| 앱의 길 | `store.layers` → `LazyLayers`(`store.py:315-358`) → `View.part(eq, "layer_disp")`(`store.py:395-422`) → `dataset.read_part` — **설비 파일의 열 전부**를 읽고 `_split` 이 bar 마다 한 벌 더 복사(`store.py:322-327`) · 캐시 설비 8 · 1024 MB(`store.py:424-432`) |
| 한 모델 | 큰 사본 가장 큰 모델 **CM03: bar 1,661 · 설비 17**(다음 CM09 1,354 · 12). 17 대는 캐시 8 을 넘어 다른 창의 설비가 밀려남 → early 의 호출자는 field_settle `load()`(`:341-358`)처럼 **`pq.read_table(columns=…, filters=uid in …)` 로 직접** 읽는 것이 맞음 |
| 어림 | 1,661 × 500 ~ 600 층 ≈ **0.8 ~ 1.0 M 줄** · 고른 열 15 ~ 19(f64) → **≈ 100 ~ 160 MB** · 변환 · concat 최대 ≈ 300 MB. 앱 길(열 전부 + 복사)로 17 대면 ≈ 1.4 GB 가 지나감. 큰 사본 layer_disp 149 개 · 압축 793 MB |
| 주의 | field_settle `load()` 의 `f.parent.name in eqs`(`:343`)는 폴더 이름의 `%XX` 를 모름 — 맞는 것이 없으면 **모든 설비 파일**을 읽음(현장 설비 이름에 `.` · 빈칸이 있으면 느림) |

## 3. 미리 셈(`/eqview/warm`)

- 지금 걸음 여섯(`main.py:3246-3270`) — 얹는 자리는 `steps` · `calls` 한 줄씩.
- 결과 크기: 모델마다 무리 셋 × ≈ 300 점 × 신호 15 ≈ 13.5 k 수 → 40 모델 ≈ 0.54 M 수(JSON ≈ 3 ~ 4 MB) · 구간의 마진은 무시할 만큼 작음.
- **그러나 셈의 바탕이 층의 표 전부**(압축 793 MB · heavy · partsbase 같은 중간물 없음) — warm 에 40 모델을 얹으면 데이터 세트를 열 때마다 모든 설비의 layer_disp 를 훑음. 권함: ① warm 에서는 고른 모델 하나만 · 또는 ② partsbase 처럼 `<ds>/early/<model>.json` 에 스탬프와 남기고 L1 끝의 훅(`_hook_base` · `main.py:2734-2741`)에서 만듦. 잰 뒤 정함.

## 4. 자리 — `backend/app/eqview/early.py`

| field_settle 함수 | 옮김 |
|---|---|
| `curves`(`:69-80`) 홀 · 짝 평균 | 그대로 |
| `median_curve`(`:83-97`) | 그대로 |
| `find_cuts`(`:100-128`) 곧은 조각(신호 함께 · ≤ 5 조각 · 최소 5 점 · 20 % 규칙) | 그대로 — 다만 C 사전 O(n²) · 파이썬 DP → 시간 잼 |
| `node_vals`(`:131-146`) | 그대로 |
| `analyze` 안의 bar 마다 구간 변화 · 잃은 마진(`:194-206`) | 함수로 빼냄(내용 그대로) |
| `analyze` 의 무리 고르기(`:163-172`) | 옮기지 않음 — `modelfit.default_groups` · `groups_of` 가 있음 |
| `rho` · `r2` · 글 줄(`:212-281`) | 현장 보고용 — 앱에는 C(구간의 마진) · D(카메라 변화) · C'(처음 떨어진 층의 구간 몫)만 |
| `load`(`:321-358`) | 옮기지 않음(I/O) — main.py 쪽 호출자가 읽고 early 는 순수(`base.py` · `parts.py` 와 같은 꼴) |
| `selftest`(`:293-318`) | `backend/tests/test_early.py` 로 |

- **barshape 0 줄로 됨** — field_settle 은 barshape 를 부르지 않음. 읽기로 쓸 것: `barshape.reference.DATUM_N = 20`(`reference.py:32`). `barshape.segments_trend.segment()` 는 bar 하나 · 신호 하나용(β 벌점 DP)이라 여러 신호 · 조각 수 고정인 `find_cuts` 와 다름 — 모델의 가운데 곡선에는 `find_cuts` 를 옮김.

## 5. 그림 — 다시 쓸 부품

| 쓸 곳 | 부품 |
|---|---|
| 두 무리의 가운데 곡선(신호마다 작은 판 여덟 · 띠 · Datum 칠) | 성분 비교 `Panel`(`baro/partcmpBody.tsx:129-195`) · `Line {xs, ys, band}`(`:76`) · Datum 1 ~ 20 칠(`:35` · `:166-169`) — 꺾이는 층의 세로선만 더함 |
| 공통 모양 + 25 ~ 75 % 띠 + 겹침 | `similarBody.tsx` `Small`(`:208`) · `ShapeSmall`(`:383`) — 40 칸 눈금이라 층 눈금으로 바꿔야 |
| 층마다 마진 줄(A B C 한계 · 처음 떨어진 층) | `M1MarginLine`(`baro/m1MarginLine.tsx:18`) — bar 하나용 → 무리 둘(파랑 · 주황)로 넓힘 |
| FP 연속 차트 | `RollFpRun`(`views/roll/RollFpRun.tsx:140`) · `FprunBody`(`baro/fprunBody.tsx:56`) — 가운데 곡선엔 Panel 이 맞고 이것은 '그 bar 로 가기' |
| 구간마다 잃은 마진 폭포 | 모델 맞춤 `FallBar`(`baro/modelfitBody.tsx`) · `waterfallSteps`(`baro/modelfit.ts`) — 걸음 = 구간. 비슷한 것: `M1Factors` · `ImpactFall` |

## 6. 잰 것 (게이트 r9j 뒤 · 12/18 15:4x · 큰 사본 복제 · field_settle 을 scratchpad 사본으로 — 검토자 폴더에 쓰지 않음)

| 모델 | 설비 · bar | 걸린 때(real) | 최대 RSS |
|---|---|---|---|
| CM09 | 12 · 1,354 | **1.3 s** | **475 MB** |
| CM03(가장 큼) | 17 · 1,661 | **2.3 s** | **1.01 GB** |

- 때는 넉넉함(창의 첫 답으로 1 ~ 2 s · 무리 바꿈은 읽은 표를 두면 셈만). **메모리가 어림(§2 의 최대 ≈ 300 MB)보다 큼** — CM03 에서 1 GB. 앱에 넣으면 ① 고른 열만 · uid 거름으로 읽기(field_settle 그대로) ② bar 마다 두 층씩 줄인 뒤 원래 표는 놓기 ③ warm 에는 얹지 않음(모델 40 이면 데이터 세트를 열 때마다 1 GB 급을 되풀이) — 창을 열 때 그 모델 하나만.
- partsbase 357 가운데 `P_ep` 없는 것 **63(18 %)** — §1 의 하한 54 와 맞음(bar 20 밑 · 상태 거름).
- 큰 사본의 결과 글(합성이라 뜻은 없음 — 길이 도는지만): F′ · G · H 줄이 모두 나옴 · 마디 마진 98 → 98 → 98 → 96 → 95 꼴.
- 나눈 시간(load · curves · find_cuts · node_vals)은 1 ~ 2 s 전체라 따로 재지 않음 — 걸음 0 에서 필요하면.

## 7. S8-25a 의 둘 — 그림의 재료 (읽기로 답할 수 있는 것)

| 재료 | 읽기로 본 답 | 잴 것(게이트 뒤) |
|---|---|---|
| 설비마다 '층을 따라 마진' 한 줄(층 → 그 층까지의 마진 · bar 의 가운데 · 두 층씩) | `layer_disp.margin_calc` 에서만 남(§1 · §2 — heavy · partsbase 에 없음). field_settle 의 `curves`(두 층씩 평균) → 설비마다 `median_curve` 그대로. 답 크기 = 설비 12 × ≈ 288 점(576 층 ÷ 2) ≈ 3.5 k 수(JSON ≈ 30 KB) — 작음. 셈의 무게는 읽기(§2 의 100 ~ 160 MB) | 큰 사본 CM09(설비 12)에서 읽기 + 곡선 시간 |
| 설비마다 '층을 따라 모드 여섯'(같은 눈금) | **partsbase 로는 안 됨** — 40 칸 눈금 · 모드 어휘도 다름(Tx Ty Sx Sy Ax By Kx Ky ≠ layer_disp 의 tx ty dx dy rot shear). **층의 표에서 새로 냄** — 같은 읽기에 열 여섯만 더함(마진 줄과 한 번에) · 답 크기 설비 12 × 288 × 6 ≈ 21 k 수(≈ 170 KB) | 같은 읽기에서 열 여섯을 더했을 때의 늘어남 |

- 두 재료는 한 번 읽기로 함께 나옴 — `pq.read_table(columns=[uid, layer_idx, margin_calc, tx, ty, dx, dy, rot, shear], filters=uid in …)` → 두 층씩 → 설비마다 가운데. 무리 곡선(§1)은 그 위에서 설비를 모은 것.
