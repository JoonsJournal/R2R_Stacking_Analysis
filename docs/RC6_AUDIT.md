# RC6 조사 — 고치기 전의 상태

> 단계 0-1 · 0-2 (11/17 밤). rc5 코드 `48c2fb6` 기준.
> 표의 "근거"
> - **잼**: 실제 Chrome 창에서 마우스·휠·키 입력으로 재거나 본 것. 그림은 `~/r2r_rc6_shots/a*.png`.
> - **코드**: 코드로만 본 것(파일:줄).
>
> 9.2 의 정밀 조사(장면 R1~R13 · B1~B7, 원인 C1~C18)는 묶음 1-0 에서 이 문서에 이어 쓴다. 여기에는 코드로 본 원인 후보만 적는다.

## 0. 데이터와 방법

- **seed**: 데이터셋 `dbf2c1c154`(SK07, 롤 R1·R2, bar 13개). dev 서버 8010/8011.
- **하루치**: 회사 규모 합성 하루(`log.BarsData_scale`, 설비 155대). scratchpad 의 R2R_HOME 에 만들어 18110/18111 로 띄운다.
- **창**: Chrome 창은 Playwright(`channel:'chrome', headless:false`)로 띄운다. Chrome 이 받는 마우스·휠·키 입력을 보낸다.
- **창 여러 개의 빠르기**: Playwright 가 붙은 창은 Chrome 이 늘 "보이고 포커스 있음"으로 처리한다. 잰 값: `visibilityState=visible`, `hasFocus()=true`. 창을 가리거나 최소화해도 초당 120번 그린다.
  - 그래서 뒤 창이 늦춰지는 모습을 볼 수 없다.
  - **창 여러 개의 빠르기는 Playwright 가 붙지 않은 창에서 잰다.** Chrome 을 보통으로 띄우고, 브라우저 표적에만 CDP 로 붙는다. 창마다 스스로 그린 횟수를 세어 BroadcastChannel 로 모은다(`scratchpad/ui/vis_raw.mjs`).
  - 사용자 규칙("뒤 창 늦추기를 플래그로 끄지 않는다")도 함께 지킨다. Playwright 의 기본 플래그 `--disable-background-timer-throttling`, `--disable-backgrounding-occluded-windows`, `--disable-renderer-backgrounding` 를 빼고 띄운다.

## 1. 조작 2판 — RC6_INTERACTION 9.1

| # | 조사 | 지금 (rc5) | 근거 |
|---|---|---|---|
| 1 | 차트마다 입력의 지금 동작 | **③ FP 연속 차트**(`useChartNav.ts`) | 코드 + 잼 |
| | | - 키 없는 휠 = 페이지 | |
| | | - 확대 키+휠 = 주축 확대. 값 축 이름 칸 위면 값 확대(`:65`) | |
| | | - Shift+휠 = 주축 이동(`:69-74`) | |
| | | - Shift+끌기 = 구간 선택(`:82`) | |
| | | - Space·가운데 버튼 = 이동 | |
| | | - 클릭 = 선택, 두 번 클릭 = ④ | |
| | | - Esc → 도구가 [이동] 으로(`:134`) | |
| | | **④ FP 창 · FP 전체**: 같은 부품. 값 축이 가로 | |
| | | **층 성분 보기 · 추세 띠**: rc5 묶음 8 규칙 | |
| | | **2판과 다른 곳**: Shift+휠(2판 = 값 축 확대), Shift+끌기(2판 = 이동), 왼쪽 끌기(2판 = 구간 선택), 오른쪽 클릭(없음) | |
| 2 | 확대에 따라 점·이동평균선이 보였다 안 보였다 하는 조건 | 서버가 `max_points = 화면 폭 × 2` 로 솎는다(`RollFpRun.tsx:86,98`, `fprun.py:69-112`) | 코드 |
| | | - **솎임 없음**(`step = 1`): 층별 값은 1 px 세로 틱(점이 아님), 이동평균은 홀·짝 따로 | |
| | | - **솎임 있음**(`step > 1`): 층별 값은 열마다 최소~최대 막대, 이동평균은 홀짝을 섞은 열 값이고 홀짝 거르기가 꺼진다(`:565` `&& step === 1`) | |
| | | - 확대하면서 `step` 이 1 ↔ 2 를 넘나드는 순간 그림의 짜임이 바뀐다. 새 응답이 오기 전에는 낡은 `part` 로 그린다(`useAsync`, `hooks.ts:14`, `RollFpRun.tsx:101`) | |
| | | - **깜빡임의 원인 후보: 솎기 경계 + 한 걸음 늦은 데이터.** 화면 폭 1920 에서 열 하나가 0.5 px 아래(층 3,840 개 넘게 보일 때)면 솎인다. 1-0 에서 잰다 | |
| 3 | 별도 창에서 "Bar 보기"를 하면 어느 창이 바뀌나 (7.1) | **재현함.** seed 별도 창(`/roll-fp`)에서 두 번 클릭 → **별도 창 자신이 ④ Bar 보기로 바뀌고 FP 연속 차트가 사라짐**(차트 0개). 본 창은 그 bar 를 선택(`sel=`)만 함 | 잼: `a03_seed_detached_before.png` → `a04_seed_detached_after_dblclick.png` |
| | | 원인: `RollFpRun.toBar`(`RollFpRun.tsx:160-168`)가 react-router `nav()` 를 부르고, 별도 창(`FprunDetached.tsx:32`)도 같은 RollFpRun 을 그대로 쓴다. 같은 길: 두 번 클릭(`:209`), [Bar 보기] 끌기(`:205`), 상태 줄의 버튼(`:273`, `:278`) | 코드 |
| | | ④ 의 별도 창(`FpDetached`)은 `onOpen` 이 층을 고르기만 하고 주소를 바꾸지 않는다. 같은 버그 없음 | 코드 |
| | | 같이 본 것: 별도 창이 본 창의 확대를 받는데, 칩은 "확대: Bar1~Bar1" 이고 화면에는 Bar5~Bar8. 값 축은 −1061…112 µm 라서 선이 평평하게 보임 | 잼: `a03`. 1-0 의 재료 |
| 4 | 오른쪽 클릭 | 차트 영역에 `contextmenu` 처리가 없다(grep 0). 차트 위의 오른쪽 클릭은 브라우저 메뉴 | 코드 + 잼(이벤트 `defaultPrevented=false`) |
| 5 | Ctrl + 휠이 차트 밖에서 브라우저 전체 확대를 일으키나 | 차트(canvas) 위의 Ctrl+휠은 `preventDefault` 됨(잰 값 `prevented=true`) | 잼 |
| | | 차트 밖의 Ctrl+휠: 이 Mac 의 Chrome 은 ⌘/Ctrl+휠로 페이지를 확대하지 않는다. 그래서 브라우저 확대가 일어나는지는 **못 봄**(Windows 전용). 코드로는 `useChartNav.ts:141` 이 차트 요소에서만 막는다 → 패널 틈·도구 줄에서는 막지 않는다 | 코드. 회사 확인표 |
| 6 | Shift + 휠이 어느 쪽으로 오나 | 이 Mac Chrome 에 보낸 Shift+휠: `deltaY` 로 옴(`dx 0 · dy 200 · shift`) | 잼 |
| | | Windows 마우스의 Shift+휠은 `deltaX` 로 온다고 알려져 있다 → **못 봄**(회사 확인표). 2판은 두 방향을 모두 받아야 한다 | |
| 7 | 층별 값 [점 \| 선] 의 역사 | **③ 에는 없었다.** rc4 C-1(`c9f989a`, 11/14)에서 ④ FP 창에만 생김(`store.ts:44,127 fpMark`, 처음 값 점, 이 브라우저 기억). 수신함 #13 의 "rc5 에서 사라짐"은 ③ 에서 사라진 것이 아니다 → D14 대로 ③ 에 새로 넣는다 | 코드(git 기록) |

## 2. 여러 창 — RC6_MULTIWINDOW 8

| # | 조사 | 지금 (rc5) | 근거 |
|---|---|---|---|
| 1 | 창 사이 연결이 주고받는 것 | 채널 둘. `r2r-fprun`(③ ↔ 별도 창): 홀짝 · 확대 · 축 방식 · 마우스 bar · 맥락(본 창 → 별도 창) · `place` · `pick`(`fprunWindow.ts:27-60`). `r2r-fp`(④ FP 창). | 코드 |
| | | 선택·값 종류는 주고받지 않는다. 창 id 가 없다 → `from === side` 로 거르므로 별도 창 둘은 서로를 무시한다 | |
| | | ③ ↔ ④ 사이에는 연결이 없다 | |
| 2 | 마우스 위치의 저장과 다시 그리는 범위 | 마우스가 움직일 때마다 zustand(`rollHover`) → 차트 캔버스 전체를 다시 그림(`RollFpRun.tsx:243,634`). 한 그림판(바탕 + 표시선) | 코드 |
| | | seed, 1920: 마우스를 차트 위로 81걸음 옮기는 동안 화면 간격 p50 8.3 · p95 9.3 · 최대 9.4 ms, 33 ms 넘김 0, 긴 작업 0 | 잼 |
| | | 다시 그리기 한 번(이동평균 켜고 끄기 → 두 프레임 뒤): 5.6~17.7 ms | 잼 |
| | | 하루치: 2.1 (p50 8.3 · p95 10.3 · 최대 16.6 ms) | |
| 3 | 바탕과 표시선 | 한 그림판(③ FP 연속 차트, 층 히트맵, 프로파일). ④ FpChart 는 SVG(표시선이 같은 SVG) | 코드 |
| 4 | 확대할 때 데이터를 다시 받는 조건, 낡은 요청 취소 | 확대 범위가 바뀔 때마다 `x0..x1` 로 다시 받는다(`RollFpRun.tsx:98`, `max_points = W×2`) | 코드 + 잼 |
| | | seed: ⌘+휠 6번 → 요청 6개 가운데 5개는 다음 요청이 오며 **취소됨**(`FAILED`, 이미 취소함), 마지막 1개 55 ms | |
| 5 | 같은 주소를 두 창이 요청할 때 다시 쓰나 | 응답에 `Cache-Control`·`ETag` 가 없다(`content-type`·`content-length` 만, seed fp-run 498 kB) → 두 창이 같은 것을 따로 받는다 | 잼(curl) |
| 6 | 창 4개의 메모리, 서버 요청 수 | seed 창 하나 JS 힙 22 MB. 4개는 2-7 에서 잰다 | 잼(일부) |
| 7 | 다른 모니터에 창을 열 수 있나 | 이 Mac 은 모니터 하나(`screen.isExtended=false`). `window.getScreenDetails` 는 있다(권한 필요). 실제 두 모니터는 **못 봄** | 잼(일부). 회사 확인표 |
| 8 | 뒤에 가려진 창이 초당 몇 번 그리나 | Playwright 가 붙지 않은 창으로 잼(0장): | 잼 |
| | | - **나란히, 둘 다 보임**(포커스 없는 창 포함): 120 · 120 /s. 늦추지 않음 | |
| | | - **다른 창에 완전히 가려짐**: `hidden`, 0~27 /s | |
| | | - **최소화**: 0 /s | |
| | | → 두 모니터처럼 나란히 놓은 창은 늦춰지지 않는다. 가려진 창은 멈추므로 다시 보일 때 마지막 상태로 따라잡게 만든다(재생 선 포함) | |
| 9 | 지금 쓰는 색 | 3장 | 코드 |

### 2.1 하루치

하루치 데이터셋 `3acb2f37ac`: 설비 155대, bar 4,469개, 만드는 데 194 s. 설비 EQ080, 롤 R08004476 · R08004477(bar 51), 1920. 잰 것은 모두 실제 Chrome 창(그림 `a01_day_fprun.png` · `a02_day_zoomed.png`).

| 잰 것 | seed | 하루치 |
|---|---|---|
| 마우스를 차트 위로 81걸음, 화면 간격 p50 · p95 · 최대 | 8.3 · 9.3 · 9.4 ms | 8.3 · 10.3 · 16.6 ms |
| 33 ms 넘김 · 긴 작업(50 ms 넘음) | 0 · 0 | 0 · 0 |
| 다시 그리기 한 번(두 프레임 뒤까지) | 5.6~17.7 ms | 13.4~29.8 ms |
| ⌘+휠 확대 6번 → 마지막 요청 | 55 ms(5개 취소) | 228 ms(앞선 것 취소) |
| 창 하나의 JS 힙 | 22 MB | 32 MB |
| 7.1 별도 창 두 번 클릭 | 별도 창이 ④ 로 바뀜 · 차트 0 | 같음 |
| 층 데이터 읽기 — 롤 10개 · 51개(서버 새로 켬, fp-run 차례로) | — | 1.1 s · 6.3 s |

- 처음 열 때 `settings` · `equipments` · `fp-run` 요청이 한 번씩 "FAILED" 로 보인다. 개발 모드(React StrictMode)가 두 번 그리며 앞의 것을 취소한 것이고, 묶음 빌드에는 없다.
- 422 는 이 PC 의 시험 사이트 설정에 비밀번호가 없어서 `/sites/*/ping` 이 낸 것이다. 제품의 오류가 아니다.

## 3. 지금 쓰는 색 — D11 (사용자가 layer.* · playhead · side.* 를 정할 재료)

`frontend/src/styles/tokens.css` 와 `lib/palette.ts`(같은 값), 그리고 화면 코드에 직접 적힌 것.

| 무리 | 이름 | 색 | 쓰는 곳 |
|---|---|---|---|
| 축 | MD · `--axis-md` · 경사 `--c-tilt` | `#C25E00` 주황 | 3D 축, t_x, 층 상세, ④ 프로파일 |
| 축 | CD · `--axis-cd` · `--accent` | `#1F5FBF` 파랑 | 3D 축, t_y, 강조·버튼 |
| 축 | θ | `#475569` | 회전 |
| 카메라 | TL · TR · BR · BL | `#0F766E` 청록 · `#6B3FA0` 보라 · `#BE185D` 자주 · `#65A30D` 연두 | 카메라 선·칩 (`CAM_COLORS`) |
| 카메라 | ML · MR (5·6대) | `#0E7490` · `#A16207` | 같음 |
| 홀짝 (③) | 홀수 · 짝수 | `#C2410C` 주황 · `#1F5FBF` 파랑 | ③ 이동평균, Datum ± SD 띠, 요약 줄(`RollFpRun.tsx:33,524,628`) |
| 선택·표시선 | 마우스 세로선 · 값 표지 | `#1C1F24` | ③ |
| 선택·표시선 | 고른 점 | `#1F5FBF` 점선 | ③ |
| 선택·표시선 | 고른 구간 | `rgba(31,95,191,.12~.18)` | ③ |
| 선택·표시선 | 끌기 | 확대 보라 · Bar 초록 · 선택 파랑 `.15` | ③ |
| 선택·표시선 | ④ 3D 고른 층 | `K_COLOR #00A3FF` | 3D |
| 선택·표시선 | ④ 3D 마우스 층 · 구간 경계 | `#1C1F24` | 3D |
| 선택·표시선 | ④ 프로파일 고른 구간 | `#5B8FD9` | 프로파일 |
| 등급 | A · B · C · D · E · 없음 | `#2E7D32` · `#8BC34A` · `#FBC02D` · `#F57C00` · `#D32F2F` · `#C8CDD3` | 매트릭스, 띠, 칩 |
| 상태 | 좋음 · 주의 · 경고 | `#2E7D32` · `#B45309` · `#B91C1C` | 칩, 표시 한계 |
| 사건·표식 | 등급 바뀜 ▶ · 꺾임 ● · 계단 ■ · 튐 · · 결정 층 ◆ · 구간 \| | `#C2410C` · `#1C1F24` · `#1C1F24` · `#9AA3AF` · `#7A4FD0` · `#D9480F` | 추세 띠, 연속 차트(`lib/marks.ts`) |
| 사건·표식 | ⏸ 정지 · 반복 층 ◎ | `#7A4FD0` | ③ |
| NG | 글자 · 바탕 | `--ng #7C3AED` · `rgba(156,163,175,.45)`. ③ bar 이름 NG `#B45309`, 바탕 `rgba(180,83,9,.07)` | ② ③ |
| 갈래 | 형상·추세 · 층별 흔들림 · 초기 | `#D9480F` · `#7048E8` · `#1F5FBF` | 원인 패널, 폭포 |
| 그 밖 | 값 없음 · 측정 의심 · 글자 회색 | `#C8CDD3` · `#6B7280` · `#5B6470` | 전체 |
| 그 밖 | 보정 표식 | `#B45309` | ③ ④ |

**문서(MULTIWINDOW 2.5)의 권고 색과 가장 가까운 기존 색** (CIE76 ΔE, 10 아래 = 거의 같아 보임)

| 새 이름 · 권고 색 | 가까운 기존 색 (ΔE) |
|---|---|
| `layer.ref` 회색 `#5F6B7A` | 글자 회색 `#5B6470` (3) · 측정 의심 `#6B7280` (4) |
| `layer.bar_start` 파랑 `#2B6CB0` | CD 축 · 강조 · ③ 짝수 `#1F5FBF` (19) · 3D 고른 층 `#00A3FF` (24) |
| `layer.now` · `playhead` 주황 `#DD6B20` | **MD 축 · 경사 `#C25E00` (8)** · 등급 D `#F57C00` (15) · ③ 홀수·등급 ▶ `#C2410C` (16) |
| `side.equipment` 청록 `#2C7A7B` | **카메라 TL `#0F766E` (8)** · 카메라 ML `#0E7490` (17) |
| `side.roll` 자주 `#B83280` | 카메라 BR `#BE185D` (19) |
| `side.camera` 남보라 `#5A67D8` | CD 축 `#1F5FBF` (14) · 결정 층 `#7A4FD0` (19) |
| `side.other` 회색 `#A0AEC0` | 튐 `#9AA3AF` (5) |

**부딪히는 곳 (ΔE 10 아래)**

- `layer.now`/`playhead` ↔ MD 축
  - 애니메이션 창에는 MD·CD 축 화살표가 있다.
  - ③ 차트의 재생 선은 홀수 이동평균 `#C2410C` 와 ΔE 16 이다.
- `side.equipment` ↔ 카메라 TL
  - 원인 분석의 [카메라] 탭에 카메라 색과 설비 쪽 색이 함께 나온다.
- `layer.ref` ↔ 글자 회색, `side.other` ↔ 튐: 회색끼리라 무늬·글로 가른다(이미 점선·빗금).

## 4. 롤 경향 분석기 — 설계 13장 묶음 0

| # | 조사 | 지금 | 근거 |
|---|---|---|---|
| 1 | 층 분해를 엔진 밖에서 읽는 길 | 데이터셋의 층 표 `LAYER_PARAM_COLUMNS`(tx, ty, Sx, Sy, Ax, By …)을 `store.layers` · `bar_layers`(`app/store.py:516`)로 읽는다. 엔진(`barshape/decompose.py`)을 다시 부르지 않는다. 대조: Sx = dx/2, Sy = dy/2, Ax = mxy, By = myx(회전 = By − Ax, 전단 = By + Ax) | 코드 |
| | | Kx·Ky 의 부호는 엔진에 없다(잔차 RMS 만, √(2(Kx² + Ky²))) | |
| 2 | 추세 구간 · 사건 | 데이터셋 표 `bar_segments` · `bar_events`(`dataset.py:900`, `store.bar_segments` `:827`). 옛 데이터셋(`1c2dfd18de` 등)에는 없다 → "자료 없음" 처리 | 코드 |
| 3 | 맥락 | `app/context.py`(정지 · 재시작 · 롤 안 순서 · 반복 층), `app/datumtrend.py`(변화점), `app/chain.py`, `app/conclude.py`(D3 규칙 조각) | 코드 |
| | | 정지는 bar 단위·30분 이상만. 층 시각 틈으로 5·10분 정지를 아는 길은 없다 → 분석기에서 새로 계산(층 `time` 은 있음, `dataset.py:525`) | |
| 4 | FP 연속 차트의 줄 부품이 모드 신호를 그릴 수 있나 | 줄(`FpRunSeries`)은 카메라 × 축 고정. 서버 `fprun.py` 가 줄을 만들므로 모드 신호(tx·Sx…)는 서버에 `view=mode` 줄을 더하면 같은 그리기로 된다 | 코드 |
| 5 | 캐시 자리 | `data/cache` 는 DB 행 캐시. 분석기는 `data/datasets/<id>/rolltrend/`(D17) | 코드 |
| 6 | 엔진 키 | `dataset.py:53-63` 이 barshape/*.py·*.json, nominal 해시, `roll_map.csv` · `maintenance.csv` 를 해시한다 → 물리량·롤 이력은 app 쪽(D27) | 코드 |

## 5. 애니메이션 — RC6_ANIMATION 9

| # | 조사 | 지금 | 근거 |
|---|---|---|---|
| 1 | ④ 3D 의 XY 편차 막대 | ④ 아래 줄 "편차 확대" 슬라이드 막대 + 숫자 입력(seed 에서 ×249 자동). 같은 짜임을 쓸 수 있다 | 잼: `a04` 아래 줄 |
| 2 | 층별 값 전부를 한 번에 받는 길 | 없다. `fp-run` 은 `max_points`(기본 4000, 최소 200)로 솎고, 값 종류는 한 번에 하나, JSON 목록이다(`main.py:709`, `fprun.py:69-112`). xlsx 만 `10**9` 로 전부 받는다(`:737`) → 새 끝점 `fp-layers`(D31) | 코드 |
| 3 | FP 연속 차트를 옆으로 밀어 그릴 수 있나, 한 번 그리는 시간 | 한 그림판에 매번 전부 그린다(미리 그린 그림을 미는 짜임이 아님). seed 다시 그리기 한 번 5.6~17.7 ms, 하루치 13.4~29.8 ms(2.1). 재생 중 매 프레임 다시 그리면 하루치에서 30 ms 를 넘을 수 있다 → 미리 그린 그림을 밀거나 표시 겹을 나눈다(2-2) | 코드 + 잼 |
| 4 | 그림판 녹화 | Chrome: `canvas.captureStream` 있음, `MediaRecorder` 있음, `video/webm;codecs=vp9` 됨, `video/mp4` 됨 | 잼 |
| 5 | 지금 쓰는 색 | 3장 | 코드 |
| 6 | 슬라이드 막대 + 숫자 입력 부품 | ④ "편차 확대"·"층 간격 Z"·층 k 줄이 이 짜임(슬라이드 + 숫자). 공통 부품으로 묶여 있지는 않다(BarView 안). ③ 이동평균 창은 숫자 입력만 | 코드 + 잼 |

## 6. 원인 분석 — RC6_CAUSE_ANALYSIS 11

| # | 조사 | 지금 | 근거 |
|---|---|---|---|
| 1 | 사이드 바 메뉴 | 이름 "원인 탐색", 주소 `/cause`, 빈 화면(`App.tsx:109` Placeholder "⑤ 원인 탐색 — 설비 파라미터 정렬 · SHAP · 가설 카드"). 사이드 바 번호 5(`Shell.tsx:20`) → ⑤ "원인 분석"으로(D25) | 코드 + 잼(`a04` 사이드 바) |
| 2 | 이미 있는 것과 겹치는 곳 | ④ 원인 패널(마진 원인 분해, `barshape/cause.py`, `/bars/u/{uid}/margin-cause`), ② 설비 비교·설비 진단(`app/compare.py`), Datum 진단 | 코드 |
| | | 이름 "원인"이 겹친다 → ⑤ 는 "원인 분석", ④ 패널은 "마진 원인"으로 부른다. 모듈은 `app/causeanalysis/`(D25) | |
| 3 | 여러 롤의 bar 특징을 읽는 길, 시간 | `store.layers`(설비마다 층 표). 하루치에서 롤 10개 1.1 s · 51개 6.3 s(서버 새로 켬, 설비마다 fp-run 으로 차례로 읽음 — 2.1). 롤마다 결과를 저장해 두어야 한다(설계 10장 · D17) | 코드 |
| 4 | 정지·받침·로트·모델 | 정지: bar 단위 30분(`context.PAUSE_MIN`), `fprun` 의 bar 앞 틈(`gap_before_min`) | 코드 |
| | | 받침·지그 번호: DB 열에 없다 | |
| | | 모델: 롤의 product | |
| | | 인쇄 로트: 없다 → 롤 이력 표(D7) | |
| 5 | 롤 이력 · 설비 기록 표의 자리 | 없다. 데이터셋 폴더 옆(`rolls_override.json` 처럼)에 둔다. 설정 화면은 ① `DisplayPanel`·`SizesPanel` | 코드 |

## 7. 문서와 코드가 어긋나는 곳 (0-2)

| # | 문서가 말한 것 | 코드 | 정한 것 |
|---|---|---|---|
| A1 | INTERACTION 4.8: `visibleValues` · `useValueAxis` · `data-*` 표식 | 없다(`data-yz`, `data-span`, `data-vzoom` 만) | 1-1 에서 만든다 |
| A2 | `display.json` interaction 의 fit_* · equal_scale · axis_keys | `zoom_key`, `wheel_plain`, `default_tool`, `dblclick`, `auto_value_fit` 만 | D15 |
| A3 | MULTIWINDOW 1: ChartWindow 의 자리 단추·🔗 | `ChartWindow.tsx:7-57` 에 없다 | 2-5, D8 |
| A4 | INTERACTION 8.1: "rc5 에서 사라진 [점 \| 선]" | ③ 에는 없었다(1장 #7) | D14 |
| A5 | 층 히트맵·품질 사슬·Datum 의 창 방식 | RollFpRun 만 셋. `QualityChain.tsx:62`, `RollDatum.tsx:139` 가 `nav()` 를 직접 부름 → 떼어 내면 7.1 과 같은 버그 | 2-3 에서 7.1 의 고침을 함께 |
| A6 | MULTIWINDOW 4.3: 응답의 캐시 표식 | 없다(2장 #5) | 2-5 에서 새 HTTP 표식(엔진 키·memo 열쇠와 무관) |
| A7 | ROLL_TREND 10: `/rolls/trend`, `GET /rolls/fp-run` | 롤은 설비·모델 안에서만 고유. fp-run 은 `/equipments/{eq}/fp-run` | D16 |
| A8 | ROLL_TREND 10: 캐시 `data\<ds>\cache\rolltrend` | `data/cache` 는 DB 행 캐시 | D17 |
| A9 | ROLL_TREND · CAUSE 의 설정 파일 `app/rolltrend.json` · `app/cause.json` | 없다 | D15 의 덮어쓰기 방식으로 새로 |
| A10 | CAUSE 의 사이드 바 "원인 분석" | "원인 탐색" 빈 화면 | D25 |
| A11 | ANIMATION 7.3: 층별 값을 숫자 배열로 | fp-run 은 솎은 JSON | D31 |
| A12 | ANIMATION 2.2: 테마의 색 이름 `layer.*` · `playhead` | CSS 변수에 점 이름을 쓸 수 없다, 어두운 테마 없음 | `--layer-*` · `--playhead` + `palette.ts`. 값은 D11(사용자) |
| A13 | `rolltrend_cases.py`: bar 수 8 고정 | 사용자가 `set_nb(n)` 판으로 바꿔 넣음(D1). bar 8·20·40 모두 오류 없음 | — |
| A14 | ANALYSIS_STATS_LAYOUT 의 지수 이름 | 코드와 다름(ANALYSIS_STATS_MEMO 5장) | 1-9 |
| A15 | 사용자 정할 것 8장 #1 `axis_keys` | 없음 | `role`(D15) |
