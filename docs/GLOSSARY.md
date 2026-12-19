# 용어집 (화면·문서·API 공통)

화면 문구·툴팁·배지·범례·문서는 이 표의 **표준 용어**만 쓴다. "금지·대체" 열의 표현은 쓰지 않는다. e2e `glossary.spec.ts` 가 화면에 금지 용어가 없는지 검사한다.

**API 필드 방침**
- 기존 필드 이름(`product`, `equip_id`, `roll_id`, `layer_idx` …)은 호환을 위해 유지한다.
- 새 필드는 이 표의 "API 필드" 열 이름으로 짓는다.
- 화면 라벨은 화면마다 따로 쓰지 않고, 분석 설정 객체(`lib/analysisSettings.ts`)와 이 표에서 가져온다.

## 대상

| 표준 용어 | 금지·대체 | API 필드 | DB 열 / 파일 | 정의 |
|---|---|---|---|---|
| **설비** | 장비, 호기 | `equip_id` (= EquipmentName 문자열) | `EquipmentName` | 적층 설비 1대. 설비 숫자 ID(`EquipmentId`)는 화면에 쓰지 않는다(`equip_id_db`) |
| **모델** | 품번, 제품 | `product` (② URL 은 `model`) | `Model` / 파일명 | 적층하는 제품 종류. 설계값(`pattern_nominal/{모델}.json`)의 단위 |
| **롤** | — | `roll_id` (= 롤 코드@첫 시각) | `Roll` | 롤 코드 + 연속성(DB 180분)으로 나눈 연속 생산 단위. 화면에는 롤 코드만, 같은 코드가 다시 나오면 첫 시각을 붙인다 |
| **롤 코드** | — | `roll_db` | `Roll` | DB 의 롤 문자열(날마다 되풀이될 수 있음) |
| **추정 롤** | R1, R2 … (롤 이름으로) | `roll_id = R{n}` | — | DB 롤 코드가 없는 파일 데이터의 롤(bar 1 기준). 화면에는 "롤 1, 롤 2 …" |
| **bar** | 세그먼트(화면에서) | `bar_id`, `uid` | `BAR_NO` / 파일 1개 | N층 적층물 1개. 화면의 행·셀·카드 단위 |
| **세그먼트** | — | `uid`, `seg_no` | — | 한 bar 를 재시작·중단으로 나눈 조각. 화면에는 "BarN-NG1"·"BarN-미완" 처럼 bar 이름 뒤에 붙여서만 쓴다 |
| **층** | 레이어 | `layer_idx` (층 번호, 1부터) | `LAYER_NO` / `LayerNum` | bar 의 한 층. 화면의 "층 k" 는 층 번호다(배열 순번 아님) |
| **홀수층 / 짝수층** (홀/짝) | A층·B층, true/false | `odd` (층 행) | `LAYER_NAME` ('true' = 홀) | 홀짝 판정은 LAYER_NAME 이 우선이고, 비어 있으면 층 번호다. 모든 계산·화면이 저장된 `odd` 열만 쓴다 |
| **홀짝 보기** [전체 \| 홀수층 \| 짝수층] | 층 선택(뜻이 다를 때), 모드 | URL `parity` | — | 지수는 그 홀짝 층만으로 계산하고, 그림도 그 홀짝 층만 보인다(④ 3D 는 자리를 비우고, ③ 히트맵은 그 층만으로 다시 그림, D2 2.8). 배지 "홀수층만 / 짝수층만" |
| **나머지 층 흐리게 겹치기** | 흐리게 보기 | URL `ghost` | — | 홀짝 보기에서 다른 홀짝 층을 흐리게 함께 그림. ④ 3D·프로파일만, 기본 꺼짐 |
| **카메라 선** | 모서리 기둥, 기둥 선 | URL `fpmode`·`fpoff` | — | ④ 3D 에서 카메라(FP 점)마다 층을 가로질러 잇는 선. 칩은 설비 카메라 배치대로 |
| **앞쪽만** | — | `fpmode=front` | — | 지금 시선에서 bar 중심보다 앞(또는 옆 경계)에 있는 카메라의 선만 |
| **가려진 선** | — | URL `hidden` | — | 카메라 선 중 층판 뒤에 가려진 구간. 기본은 옅은 점선 |
| **방위 / 면** (앞면·오른쪽면·뒷면·왼쪽면) | — | URL `az` | — | ④ 3D 를 세로(층) 축으로 돌린 90° 단계. 0° = 정면 |

## 기준과 좌표

| 표준 용어 | 금지·대체 | API 필드 | 정의 |
|---|---|---|---|
| **Datum** (회사 Datum) | 기준(다른 뜻으로), R0, 기존 기준, bar 중앙값 기준 | `reference` | 카메라마다 처음 20층의 홀수층 평균과 짝수층 평균. 각 층은 자기 홀짝의 Datum 에서 뺀다. **"기준" 이라는 말은 Datum 에만 쓴다** |
| **Datum N=20** | 기준 N, 탐색 N | `reference.n_layers` | Datum 층 수. 20 고정(2026-11-08 탐색 N 제거). 저장 지수·마진·GRADE·모든 화면이 이 값. 화면 배지 "Datum N=20" |
| **공통 기준** | — | `common__parity_offset_error*` | 홀짝 오프셋 오차를 정의하는 bar 전체 층의 공통 원점(엔진 내부 R0). 이 지수 하나에만 "(공통 기준)" 을 붙인다 |
| **측정값 · 보정값 · Datum 상대값** (Measured · Corrected · Datum-relative) — 이 순서로 | DB 원값, 원값, Raw, 실제 좌표, 실제값, Datum 상대좌표, 절대좌표 | `raw_dx/dy` (측정값), `cams[].x/y`·`ax/ay` (보정값), `dx/dy` (Datum 상대값); API 값 `raw` · `actual` · `rel` 은 그대로 | 측정값 = DB·파일의 FP 그대로. 보정값 = 측정값에서 엇갈림 보정과 측정 의심 정리를 거친 값(카메라 이미지 중심 기준, 설치 오프셋 포함). Datum 상대값 = 보정값 − 그 층 홀짝의 Datum(변위). 두 값이 같으면 [보정값] 에 "측정값과 같음", 다르면 "보정 n층" (RC5 3) |
| **변위 d** | 편차(변위 뜻으로), 이동 | `d`, `dx`, `dy` | 한 카메라 점의 Datum 상대 위치(µm). 크기는 \|d\| |
| **중심 이동 t** | 중심 \|t\| 만으로 | `tx`, `ty` | 층의 강체 이동(쓰는 카메라 분해). t_x = MD, t_y = CD |
| **t 값** (유의성) | \|t\| (유의성 뜻으로) | `*_t` | 지수 / 표준오차. 확정 = t 값 > 3, 약한 신호 = 2 < t 값 ≤ 3 |

## 형상 지수와 표시

| 표준 용어 | 금지·대체 | API 필드 | 단위 | 정의 |
|---|---|---|---|---|
| **경사 (Tilt)** | 기울기(지수 뜻으로) | `tilt_um_per_layer` | µm/100층 | 층이 쌓이며 중심이 한쪽으로 흐르는 정도. "기울기" 는 회귀 기울기에만 쓴다 |
| **휨 (Bow)** | — | `bow_um` | µm | |
| **엇갈림 드리프트 (Zigzag)** | — | `zigzag_um_per_100` | µm/100층 | |
| **간격 변화 Δx·Δy·Δ̄** | Scale(화면에서), 예전 "배율 s̄" | `dx`, `dy`, `scale_profile_um` | µm | 좌우(상하) 카메라 사이 거리의 Datum 대비 변화. Δ̄ = (Δx+Δy)/2. 이동평균이면 "간격 변화 Δ̄ (n층 이동평균)", 층값이면 "(층값)". 규격과 무관(v0.6) |
| **회전 변위** | 예전 "회전 θ" | `rot` | µm | 회전으로 생긴 맞은편 카메라 사이 위치 차. 전단 변위(`shear`)도 µm |
| **겹침 손실** | 예전 Overlap(%) | `overlap_loss_um` (`_md_um`·`_cd_um`) | µm | 전 층 교집합의 폭이 설계보다 줄어든 양(MD·CD 중 큰 쪽). 클수록 나쁨 |
| **편차 확대** | 예전 "XY ×n" | URL `xy` | 배 | ④ 3D 가 설계 사각형에 더하는 편차의 확대 배율. 기본 자동 맞춤, 눈금자로 실제 크기 |
| **규격 참고값** | — | `size_mm` (`config/equipment_sizes.yaml`) | ppm·µrad·% | 규격이 지정된 설비에서만 µm 옆 괄호에 보이는 참고값 |
| **과장** | 배율(화면 확대 뜻으로) | `xy`, `z` (URL) | × | 3D·그림에서 변위를 크게 그리는 화면 배수. 지수가 아니다 |
| **비틀림 (Twist)** | — | `twist_um_per_100` | µm/100층 | 회전 변위의 기울기 |
| **홀짝 오프셋 오차 (공통 기준)** | — | `common__parity_offset_error_um` | µm | 짝수층 − 홀수층 변위 차에서 설계 엇갈림을 뺀 값(전체 층) |
| **설계 엇갈림 대비 편차 (처음 20층)** | — | `datum.deviation_um` | µm | (짝수층 Datum − 홀수층 Datum) − 설계 엇갈림 |

## 마진과 등급

| 표준 용어 | 금지·대체 | API 필드 | 단위 | 정의 |
|---|---|---|---|---|
| **마진율 L / W** | — | `l_pct`, `w_pct`, `l_db`, `w_db` | % | 100(설계 마진 − \|변위\|) / 설계 마진. 항상 공식 N=20 |
| **MARGIN** | — | `margin_db`, `margin_calc` | % | 이 층까지 점별 최소 마진율의 누적 최소 |
| **GRADE A~D (계산)** | 계산 E | `grade_calc` | — | MARGIN 을 bar 의 A·B·C 하한으로 판정. C 하한 미만은 마진율이 음수여도 D |
| **GRADE E = 경사 불량** | 계산 E | `grade` (DB 5) | — | DB GRADE 5 에만 쓴다(규칙 미공개). "경사(Tilt)" 지수와 다른 것 |
| **허용 상자 밖** | E(마진 뜻으로) | `outside` | — | 마진율 < 0(화살표가 허용 상자 밖). GRADE 와 따로 표시 |
| **A·B·C 하한** | — | `grade_a/b/c` | % | GRADE 판정 하한(DB 행 값). 홀짝을 A/B 로 부르지 않는 이유 |
| **층 등급** | GRADE (A~E) | `grade` → 없으면 `grade_calc` | — | 층마다의 등급. DB GRADE 우선, 없으면 우리 계산(A~D). ③ 층 히트맵 값 이름(v0.6) |
| **최종 등급** | bar 등급 | `final_grade` (`app/quality.py`) | — | 그 bar 의 마지막(등급이 있는) 층의 등급. ② ③ 의 기본 색(v0.6) |
| **층 등급 비율** | — | `r_A`…`r_E`, `r_le_b`, `r_le_c` | % | 등급이 있는 층 중 그 등급인 층의 비율. 합 = 1, r_A = (첫 B 층 − 1)/N |
| **품질 점수** | — | `quality_score` | 점 | Σ 가중치 × 층 등급 비율. 기본 A100 B75 C50 D25 E0 (`display.json` quality_weights, 회사 기준 확인 전) |
| **첫 등급 하락 층** | — | `first_drop` | 층 | 첫 층보다 나쁜 등급이 처음 나온 층 번호 |
| **C 이하 비율** | — | `p_le_c`, `le_c` | % | bar 중 최종 등급이 C·D·E 인 비율(미완 bar 제외). ② 설비 정렬 기본값 |
| **등급 줄무늬** | — | `grades` (② `/timeline`) | — | ② 롤 막대를 bar 구간마다 최종 등급 색으로. bar 가 2 px 보다 좁으면 롤 단위 색(C 이하 비율), 옅은 칸 = 미완 bar |
| **층 등급 띠** | — | ③ `?cell=band`, `grade_ratio` | — | ③ 셀 안에 아래부터 A·B·C·D·E 층 비율을 쌓은 띠(등급은 층이 올라가며 나빠지기만 함) |
| **등급 분포** | — | `grade_dist` | — | 롤·설비의 bar 최종 등급 개수·비율(② 설비 행 오른쪽, ③ 오른쪽 막대·롤 요약) |
| **등급 변화 층** | 등급 하락 층 | `drops`, `margin_drops` | 층 | MARGIN 이 A·B·C 하한 아래로 처음 내려간 층(D2 2.11) |
| **결정 점** | 결정 카메라 | `decisive` (카메라·L/W) | — | 그 층에서 가장 작은 마진율을 만든 카메라와 방향 |
| **요인 폭포** | — | `factors`, `groups` | µm · %p | 결정 점 변위를 세 갈래 — 형상·추세 (Trend) / 층별 흔들림 (Jitter) / 초기 (Datum offset) — 로 먼저 보이고, 갈래를 펼치면 세부 요인(아래 이름표 사전의 `f_*`)이 나오는 막대. 합 = 변위, 100 − Σ %p = 마진율. 반대 방향 = 되돌린 요인. 옛 이름 흩어짐·배율 기타·회전 기타·전단·분해 잔차는 쓰지 않는다(v0.6.0-rc3, PLAN A11) |
| **초기(Datum)** | — | 요인 이름 | µm | 분해의 상수항(처음 20층이 놓인 자리) |
| **Datum 치우침** | — | `datum_bias` | µm · %p | 21층 이후 추세를 Datum 중심으로 거꾸로 연장한 값과 Datum 의 차이(진단용, 판정은 회사 Datum) |
| **주 요인** | — | `margin_main_factor` | — | 마진을 가장 많이 쓴 요인 |
| **마진 환산** | — | `pct_p` | %p | 요인이 쓴 설계 마진 = 100 × 기여 µm ÷ L(또는 W). 지수 카드의 "마진 n %p 사용" |
| **원인 패널** | — | ④ 사이드바 | — | [MARGIN·GRADE] 카드를 누르면 열림: 한 줄 결론 · 요인 폭포 · 결정 카메라 · 등급 변화 층 |
| **취소 중** | — | 작업 상태 `cancelling` | 초 | 취소를 누른 뒤 DB 조회를 멈추는 동안. 3초 안에 "취소됨" |
| **DB 대기 원인** | — | `wait.cause` | — | 연결 지연 · DB 처리 중 · DB 서버 바쁨 · 네트워크 느림 · 전송 느림 · 연결 끊김 · 반영 지연. 표시등 3개(네트워크 핑 · DB 처리 · 전송)와 평소 값 비교, 문구는 "가능성이 큼" |
| **주의·경고 한계** | 기준값 | `caution`, `warning` | 지수 단위 | ③ 색 범위 "한계값 고정" 의 값. 설비 사양이 아니다 |
| **품질 사슬** | — | `GET /equipments/{eq}/quality-chain` | %p | ③ 분석 패널 탭. 한 롤의 bar 를 매트릭스와 같은 순서로 놓고 최종 등급 · 갈래별 마진 소모(원인 층 기준, bar 표 `margin_groups` = ④ 원인 패널) · 형상 지수를 세 줄로 맞춤. 점선 = B 로 떨어지는 소모(100 − A 하한)·C 로 떨어지는 소모(100 − B 하한). 한 줄 결론은 규칙 기반 (H9) |
| **마진·Grade 탭** | — | `GET /equipments/{eq}/margin-grade?rolls=&metric=` | %p · 지수 단위 | ③ 분석 패널 탭. ③ 에서 고른 롤(없으면 화면의 설비·모델 전체)에 대해: 등급 하락 요인 순위(B 이하 bar 의 주 갈래 → 그 안에서 가장 많이 쓴 요인, bar 수 · 평균 %p), 지수 ↔ 마진 소모 산점도와 **환산선**(OLS) · **관리 한계**("이 지수가 n 이면 B"), 최종 등급별 지수 상자 그림과 Kruskal–Wallis · 효과 크기 ε² (C3 · H11). 읽는 법(rc10): 하락 요인 순위는 갈래 · 요인마다 평균 마진 소모의 가로 막대(가장 긴 막대 = 가장 많이 쓴 요인), 롤 만약은 롤마다 아령(● 지금 → 갈래 색 점 = 그 갈래를 없앤 뒤의 비율 — 선이 길수록 그 갈래가 큼 · 표의 수는 그대로) |
| **등급 변화 층 선** | — | `roll_layers` bars `drops` | 층 | ③ 층 히트맵에서 bar 마다 B · C · D 로 떨어진 층을 이은 선 (C4) |
| **추세 구간** (Trend segment) | — | `bar_segments`, `GET /bars/u/{uid}/segments` | µm · µm/100층 | 지표별 신호를 층을 따라 구간별 직선으로 나눈 것. 분류 유지·증가·감소(·약한)·흔들림 증가, 변화량, 구간 몫, 마진 소모, 모양 (D2 2.13) |
| **사건 띠** · **분석 표시** | 사건 막대 | `bar_events`, URL `events` | 층 | ④ 3D 와 프로파일 사이의 좁은 띠. 등급 변화(▶)는 늘, [분석 표시] 를 켜면 사건 점(● 꺾임 (Kink) ■ 계단 (Step) · 튐 (Spike))과 프로파일 구간 적합선. 클릭 = 층, `[` `]` = 이전·다음 사건. ③ 에서 셀로 오면 켜짐 (B2·B3) |
| **원인 겹치기** | — | URL `overlay` | — | ③ 최종 등급 매트릭스에서 B 이하 셀 밑에 주 요인 갈래 색 밑줄(형상·추세 · 층별 흔들림 · 초기). 기본 켜짐 (H8) |
| **분석 패널** | 하단 패널 | URL `tab` | — | ③ 매트릭스 바로 아래의 탭 묶음: 층 히트맵 · 품질 사슬 · 풀링 추세(나머지 탭은 rc4). 마지막에 본 탭을 기억. 매트릭스와의 경계선을 끌어 높이 조절 (L1) |
| **조회 계획** (미리보기 재사용) | — | `plan_id`, 로드 `plan` | — | 미리보기 결과(행 수·기간·롤·PK 구간)를 서버 메모리에 30분 보관한 것. 같은 조건의 로드는 미리보기 조회를 다시 하지 않음(끝이 지금 −20분 이후면 끝 조각만 다시 셈). 추가 대상에 이미 있는 구간은 받지 않음. 화면: [이 결과로 로드] / [미리보기 후 로드], 칩 "이미 있음 · 캐시 · DB 에서 n 행" (E6) |
| **일시정지 / 재개** | — | `POST /load/{id}/pause·resume` | — | DB 로드를 조각 경계에서 멈춤. 받은 조각은 메모리에 유지, 연결은 풀에 반납, 핑은 계속. 30분 넘으면 "받은 n 조각 유지 중" (E5b) |
| **상황 점검** | — | `GET /sites/{id}/quick-check` | — | 별도 새 연결로 로그인·핑·1행 읽기·최근 1시간 COUNT 를 5초 안에 재고 평소 값과 나란히 보임 (E5b) |
| **범위 나누기** | — | — | — | 지금 로드 조건을 설비 절반씩 또는 1시간 단위로 나눈 안 — 누르면 ① 폼만 채움(실행은 사용자) (E5b) |

## 이름표 사전 (PLAN A12)

지수·요인·갈래·사건·품질 이름은 **한 사전** `backend/barshape/labels.json` 에서, 화면 전용 이름(차트 도구·값 종류·창 방식)은 `backend/app/labels_ui.json` 에서 가져온다(RC5 5.4 — 앞의 것은 엔진 키에 들어가므로 화면 이름 때문에 고치지 않는다)(`GET /settings` 의 `names`, 프론트 `lib/labels.ts`). 화면에는 "한글 (English)" 로 함께 쓰고, 좁은 곳(축·칩)은 English 짧은 이름에 툴팁으로 "한글 (English) — 설명" 을 단다. 한글 이름만 단독으로 쓰지 않는다(e2e `glossary.spec.ts`, 예외는 그 파일의 목록). 이 표는 사전에서 만든다(`backend/tests/test_labels.py` 가 같은지 검사).

| 키 | 화면 이름 (한글 (English)) | 좁은 곳 (English + 툴팁) | 설명 |
|---|---|---|---|
| `tilt` | **경사 (Tilt)** | Tilt | 층 중심이 층마다 한 방향으로 밀린 정도(µm/100층) |
| `tilt_md` | **경사 MD 성분 (Tilt MD)** | Tilt MD | 경사의 MD 성분, 부호 있음(+MD 쪽으로 밀림) |
| `tilt_cd` | **경사 CD 성분 (Tilt CD)** | Tilt CD | 경사의 CD 성분, 부호 있음(+CD 쪽으로 밀림) |
| `bow` | **휨 (Bow)** | Bow | 가운데 층이 양 끝을 잇는 선에서 벗어난 양(µm) |
| `zigzag` | **엇갈림 드리프트 (Zigzag)** | Zigzag | 짝수층−홀수층 차이가 층을 따라 변한 정도(µm/100층) |
| `waist` | **호리병 (Waist)** | Waist | 가운데 층의 카메라 간격이 양 끝보다 좁음 |
| `barrel` | **배럴 (Barrel)** | Barrel | 가운데 층의 카메라 간격이 양 끝보다 넓음 |
| `s_shape` | **S자형 (S-shape)** | S-shape | 중심선이 한쪽으로 휘었다가 반대로 휨 — 3차 항(유의, 굽는 점이 가운데 60 % 안) |
| `scale_profile` | **간격 프로파일 (Scale-profile)** | Scale-profile | 평균 간격 변화의 가운데 층 − 양 끝(µm, − 호리병 · + 배럴) |
| `scale_drift` | **간격 추세 (Scale-drift)** | Scale-drift | 평균 간격 변화의 층 방향 기울기(µm/100층) |
| `twist` | **비틀림 (Twist)** | Twist | 회전 변위의 층 방향 기울기(µm/100층) |
| `periodicity` | **주기 (Periodicity)** | Periodicity | 층 중심 이동의 주기 성분 진폭(µm) |
| `overlap_loss` | **겹침 손실 (Overlap loss)** | Overlap loss | 전 층 교집합이 설계보다 좁아진 폭(µm) |
| `bsi` | **종합 형상 지수 (BSI)** | BSI | 형상 지수를 하한 단위로 더한 값 |
| `envelope_index` | **포락 흔들림 (Envelope RMS)** | Envelope | 추세·엇갈림·주기를 뺀 층 중심의 흔들림 RMS(µm) |
| `translation` | **이동 (Translation)** | Translation | 층 중심의 이동 t(µm) |
| `scale` | **간격 변화 (Scale)** | Scale | 카메라 사이 거리의 Datum 대비 변화(µm) |
| `rotation` | **회전 변위 (Rotation)** | Rotation | 회전으로 생긴 맞은편 카메라 위치 차(µm) |
| `shear` | **전단 변위 (Shear)** | Shear | 직각이 틀어진 양(µm) |
| `final_grade` | **최종 등급 (Final grade)** | Final grade | bar 마지막 층의 등급 |
| `layer_grade_ratio` | **층 등급 비율 (Layer grade ratio)** | Layer grade | 등급별 층 수 ÷ 층 수 |
| `quality_score` | **품질 점수 (Quality score)** | Q score | Σ 가중치 × 층 등급 비율 |
| `margin_rate` | **마진율 (Margin %)** | Margin % | (설계 마진 − 변위) ÷ 설계 마진 |
| `final_margin` | **최종 MARGIN (Final MARGIN)** | Final MARGIN | bar 마지막 층의 MARGIN(DB, 없으면 우리 계산) |
| `grade_drop_layer` | **등급 변화 층 (Grade-drop layer)** | Grade drop | MARGIN 이 A·B·C 하한 아래로 처음 내려간 층 |
| `first_drop` | **첫 등급 하락 층 (First grade drop)** | First drop | 첫 층보다 나쁜 등급이 처음 나온 층 |
| `decisive_point` | **결정 점 (Decisive point)** | Decisive | 그 층에서 가장 작은 마진율의 카메라·방향 |
| `main_factor` | **주 요인 (Main factor)** | Main factor | 마진을 가장 많이 쓴 요인 |
| `what_if` | **만약 분석 (What-if)** | What-if | 요인을 0 으로 두고 마진·등급을 다시 계산 |
| `datum_bias` | **기준 치우침 (Datum bias)** | Datum bias | 21층 이후 추세를 Datum 중심으로 거꾸로 연장한 값과 Datum 의 차이 |
| `parity_offset_error` | **홀짝 오프셋 오차 (Parity offset error)** | Parity err | 짝−홀 변위 차에서 설계 엇갈림을 뺀 나머지 |
| `le_b` | **B 이하 bar 비율 (≤B bar share)** | ≤B | 최종 등급이 B·C·D·E 인 bar 의 비율 |
| `le_c` | **C 이하 bar 비율 (≤C bar share)** | ≤C | 최종 등급이 C·D·E 인 bar 의 비율 |
| `group_trend` | **형상·추세 (Trend)** | Trend | 층을 따라 꾸준히 커진 몫(경사·휨·엇갈림·간격·비틀림) |
| `group_jitter` | **층별 흔들림 (Jitter)** | Jitter | 추세로 설명되지 않는 층마다의 흔들림 |
| `group_datum` | **초기 (Datum offset)** | Datum | 처음 20층(Datum)이 놓인 자리의 몫 |
| `f_datum` | **초기 (Datum offset)** | Datum | 분해의 상수항 — 처음 20층이 놓인 자리 |
| `f_tilt` | **경사 (Tilt)** | Tilt | 이동의 1차 추세 |
| `f_bow` | **휨 (Bow)** | Bow | 이동의 2차 추세 |
| `f_zigzag` | **엇갈림 (Zigzag)** | Zigzag | 이동의 홀짝 차이 |
| `f_scale_drift` | **간격 추세 (Scale-drift)** | Scale-drift | 간격 변화의 1차 추세 |
| `f_scale_profile` | **간격 프로파일 (Scale-profile)** | Scale-profile | 간격 변화의 2차 추세 |
| `f_twist` | **비틀림 (Twist)** | Twist | 회전 변위의 1차 추세 |
| `f_envelope` | **이동 흔들림 (Envelope)** | Envelope | 이동의 추세 적합 나머지 |
| `f_scale_jitter` | **간격 흔들림 (Scale jitter)** | Scale jitter | 간격 변화의 추세 적합 나머지 |
| `f_rotation_jitter` | **회전 흔들림 (Rotation jitter)** | Rot. jitter | 회전 변위의 추세 적합 나머지 |
| `f_shear_jitter` | **전단 흔들림 (Shear jitter)** | Shear jitter | 전단 변위(상수 제외) |
| `f_residual` | **국부 변형·측정 (Residual)** | Residual | 층 분해로 설명되지 않는 한 점의 나머지(국부 변형 또는 측정) |
| `event` | **사건 (Event)** | Event | 층 축 위의 점: 계단·꺾임·튐 |
| `step` | **계단 (Step)** | Step | 수준이 바뀌어 유지 |
| `kink` | **꺾임 (Kink)** | Kink | 기울기가 바뀜 |
| `spike` | **튐 (Spike)** | Spike | 한두 층만 튀었다 돌아옴 |
| `trend` | **추세 (Trend)** | Trend | 층 범위 동안 꾸준히 변한 구간 |
| `jitter` | **층별 흔들림 (Jitter)** | Jitter | 이동 적합 나머지의 이동 표준편차 |
| `value_measured` | **측정값 (Measured)** | Measured | DB 에서 가져온 값 그대로 |
| `value_corrected` | **보정값 (Corrected)** | Corrected | 측정값에서 엇갈림 보정과 측정 의심 정리를 거친 값 |
| `value_rel` | **Datum 상대값 (Datum-relative)** | Datum-rel | 보정값에서 그 층의 홀짝 Datum 을 뺀 값 (변위) |
| `value_both` | **둘 다 (Both)** | Both | 보정값 + Datum 상대값 |
| `parity_all` | **전체 (All layers)** | All | 홀수층과 짝수층 모두 |
| `parity_odd` | **홀수층 (Odd layers)** | Odd | 홀수층만 — 프로그램 전체가 같은 선택 |
| `parity_even` | **짝수층 (Even layers)** | Even | 짝수층만 — 프로그램 전체가 같은 선택 |
| `tool_pan` | **이동 (Pan)** | Pan | 끌기 = 주축 이동(Shift+끌기는 방향을 잠금: 가로 = 주축, 세로 = 그 줄의 값 축) |
| `tool_zoom` | **확대·축소 (Zoom)** | Zoom | 끌기 = 끈 범위로 확대, 클릭 = 그 자리를 중심으로 한 단계 확대, 휠 = 확대·축소 |
| `tool_select` | **선택 (Select)** | Select | 클릭 = 그 점을 선택, 끌기 = 구간 선택 (상태 줄에 선택과 할 일) |
| `tool_bar` | **Bar 보기 (Open in Bar view)** | Bar | 고른 점·구간을 ④ Bar 보기에서 엶 (구간이면 범위 모드) |
| `full_range` | **전체 범위 (Full range)** | Full | 주축을 처음 범위로 |
| `value_fit` | **값 맞춤 (Fit values)** | Fit | 보이는 구간의 값에 맞게 값 축을 조정 |
| `auto_value_fit` | **구간이 바뀌면 자동으로 값 맞춤 (Auto fit values)** | Auto fit | 확대·이동·이어 보기로 보이는 구간이 바뀔 때마다 값 축을 맞춤 |
| `menu_open_bar` | **Bar 보기에서 열기 (Open in Bar view)** | Open | 그 bar 를 ④ 에서 열고 그 층을 선택 — 두 번 클릭과 같음 |
| `menu_open_tab` | **Bar 보기를 새 탭에서 열기 (연동 없음) (Open Bar view in a new tab (not linked))** | New tab | 다른 탭에 ④ 를 엶. 이 창과 함께 움직이지 않음 |
| `menu_open_chain` | **Bar 보기에서 차례로 보기 (Open the bars in turn in Bar view)** | In turn | 첫 bar 를 열고, ④ 의 이전·다음이 고른 bar 들 안에서 넘어감 |
| `menu_zoom_bar` | **이 bar 로 확대 (Zoom to this bar)** | Zoom bar | 주축을 그 bar 전체에 맞춤 |
| `menu_zoom_span` | **이 구간으로 확대 (Zoom to the span)** | Zoom span | 주축을 고른 구간에 맞춤 |
| `menu_fit_span` | **값 맞춤 (이 구간) (Fit values (this span))** | Fit span | 구간 안의 값으로 줄마다 값 맞춤 — 그 줄들은 수동 |
| `menu_stitch` | **이 구간 이어 보기 (Stitch this span)** | Stitch | 같은 층 범위를 모든 bar 에서 이어 보기 |
| `menu_anim_span` | **애니메이션 보기 (이 구간) (Animation (this span))** | Animate | 구간의 시작 층부터 끝 층까지 애니메이션 창에서 재생 |
| `menu_copy` | **값 복사 (Copy values)** | Copy | 층별 값을 탭으로 구분해 클립보드에 — 엑셀에 바로 붙음 |
| `menu_xlsx_span` | **xlsx 로 내보내기 (이 구간) (Export xlsx (this span))** | xlsx | 구간의 층별 값을 파일로 |
| `menu_clear` | **선택 해제 (Clear selection)** | Clear | 고른 점·구간을 풂 |
| `menu_range_input` | **범위 직접 입력… (Enter the range…)** | Range | 한 줄의 값 축 최소·최대를 숫자로 — 그 줄은 수동 |
| `menu_row_only` | **이 줄만 보기 (Show this row only)** | Only | 다른 줄을 숨김 |
| `menu_row_hide` | **이 줄 숨기기 (Hide this row)** | Hide | 이 줄을 숨김 |
| `menu_row_all` | **모든 줄 보기 (Show all rows)** | All | 숨긴 줄을 다시 보임 |
| `mark_values` | **층별 값 (Layer values)** | Values | 층마다의 FP 값을 그리는 법 — 이동평균선은 따로 켜고 끔 |
| `mark_dot` | **점 (Points)** | Points | 층마다 점(층 간격 3 px 이상), 좁으면 화면 한 칸의 최소~최대 띠 |
| `mark_line` | **선 (Line)** | Line | 같은 홀짝의 층끼리 이음(층 간격 1 px 이상), 좁으면 띠 |
| `mark_both` | **점 + 선 (Points and line)** | Both | 점과 선을 함께 |
| `mark_hide` | **숨김 (Hidden)** | Hide | 층별 값을 그리지 않음(이동평균선만 볼 때) |
| `join_all` | **전체 보기에서 모든 층을 차례로 잇기 (Join every layer in order (all layers view))** | Join all | 켜면 전체 보기에서 선 하나로 층 순서대로 — Datum 상대값처럼 홀짝의 차가 작을 때. 끄면 홀수층끼리·짝수층끼리 따로 |
| `equal_scale` | **모든 줄을 같은 눈금으로 (Same scale for all rows)** | Same scale | 줄들 가운데 가장 넓은 범위를 모든 줄에 — 가운데는 줄마다 자기 값의 가운데. 카메라끼리 움직인 크기를 견줄 때 |
| `value_manual` | **값 축을 직접 정함 (Value axis set by hand)** | Manual | 값 축을 직접 정함 — [값 맞춤] 을 누르면 자동으로 |
| `series_centre` | **계열마다 가운데를 0 으로 (Centre each series)** | Centre | 한 칸의 X · Y 가 멀리 떨어져 납작할 때: 계열마다 보이는 구간의 중앙값을 빼고 그림(그림만, 값은 그대로) |
| `show_menu` | **표시 (Display)** | Display | 그림에 겹쳐 그릴 것 |
| `place_dock` | **붙이기 (Docked)** | Dock | 화면 안에 붙여 보기 |
| `place_float` | **떠 있는 창 (Floating)** | Float | 화면 위에 떠 있는 창 (이동·크기 조절, 위치 기억) |
| `place_detach` | **별도 창 (Separate window)** | Window | 다른 브라우저 창 (두 번째 모니터용) — 선택·범위·홀짝·값 종류가 연동 |
| `help_keys` | **조작표 (Controls)** | ? | 키·마우스·도구 버튼의 조작을 한 화면에 |
| `moving_avg` | **이동평균선 (Moving average)** | MA | bar 마다·홀짝 따로, bar 경계를 넘지 않음 |
| `datum_line` | **Datum 선 (Datum line)** | Datum | 홀짝 Datum 의 점선 (± SD 띠) |
| `limit_lines` | **등급 한계선 (Grade limits)** | Limits | Datum ± 등급 허용 폭 (A 초록 띠 · B · C 선) |
| `grade_band` | **등급 띠 (Grade band)** | Grades | 층 등급 색 띠 — 좁힌 열은 가장 나쁜 등급 |
| `events_segs` | **사건·구간 (Events & segments)** | Events | 카메라마다 추세 구간(증가 빨강·감소 파랑)과 사건(▽) |
| `bar_summary_rows` | **bar 별 요약 줄 (Per-bar rows)** | Rows | 기울기 (µm/100층) · Datum (실행 중앙값 대비) · 흔들림 (직선 둘레 SD) |
| `case_A1` | **MD 이동이 자람 (MD shift grows)** | A1 | 롤 경향 유형 A1 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A2` | **CD 이동이 자람 (CD shift grows)** | A2 | 롤 경향 유형 A2 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A3` | **간격 Δx 가 자람 (MD 길이) (Δx grows (MD length))** | A3 | 롤 경향 유형 A3 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A4` | **간격 Δy 가 자람 (CD 폭) (Δy grows (CD width))** | A4 | 롤 경향 유형 A4 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A5` | **Δx 와 Δy 가 함께 자람 (고른 팽창·수축) (Δx and Δy grow together (even expansion))** | A5 | 롤 경향 유형 A5 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A6` | **Δx 는 늘고 Δy 는 줄어듦 (당겨짐) (Δx up, Δy down (pulled))** | A6 | 롤 경향 유형 A6 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A7` | **회전이 자람 (Rotation grows)** | A7 | 롤 경향 유형 A7 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A8` | **전단이 자람 (Shear grows)** | A8 | 롤 경향 유형 A8 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A9` | **사다리꼴이 자람 (Trapezoid grows)** | A9 | 롤 경향 유형 A9 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A10` | **한 카메라만 자람 (One camera grows)** | A10 | 롤 경향 유형 A10 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A11` | **사다리꼴이 자람 (CD 쪽) (Trapezoid grows (CD))** | A11 | 롤 경향 유형 A11 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A12` | **처음에 빠르고 뒤에 완만하게 자람 (Fast then slow growth)** | A12 | 롤 경향 유형 A12 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A13` | **모든 bar 가 같은 층에서 꺾임 (All bars bend at one layer)** | A13 | 롤 경향 유형 A13 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A14` | **모든 bar 가 같은 층에서 뜀 (All bars jump at one layer)** | A14 | 롤 경향 유형 A14 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A15` | **홀짝 엇갈림이 자람 (Odd/even offset grows)** | A15 | 롤 경향 유형 A15 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A16` | **흔들림이 자람 (Jitter grows)** | A16 | 롤 경향 유형 A16 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A17` | **한쪽 변만 움직임 (한쪽 고정) (One edge moves (other fixed))** | A17 | 롤 경향 유형 A17 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A18` | **bar 안에서 한 번 오르내림 (S자) (One rise and fall in the bar (S))** | A18 | 롤 경향 유형 A18 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_A19` | **bar 시작 직후 튀었다 가라앉음 (Jump right after the bar start)** | A19 | 롤 경향 유형 A19 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B1` | **시작값이 bar 마다 조금씩 옮겨 감 (Start value creeps bar by bar)** | B1 | 롤 경향 유형 B1 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B2` | **bar 경계를 넘어 이어지는 흐름 (Flow across bar boundaries)** | B2 | 롤 경향 유형 B2 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B3` | **사행 (Meander)** | B3 | 롤 경향 유형 B3 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B4` | **간격이 롤을 따라 변함 (Spacing changes along the roll)** | B4 | 롤 경향 유형 B4 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B5` | **계단 변화 (Step change)** | B5 | 롤 경향 유형 B5 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B6` | **뛴 뒤 서서히 돌아옴 (Jump, then slow return)** | B6 | 롤 경향 유형 B6 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B7` | **사행에 회전이 따라옴 (Meander with rotation)** | B7 | 롤 경향 유형 B7 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B8` | **흔들림이 롤을 따라 커짐 (Jitter grows along the roll)** | B8 | 롤 경향 유형 B8 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B9` | **MD 로 짧은 주기의 물결 (Short-period wave in MD)** | B9 | 롤 경향 유형 B9 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B10` | **홀짝 차가 롤을 따라 변함 (Odd/even difference changes along the roll)** | B10 | 롤 경향 유형 B10 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B11` | **한 카메라만 롤을 따라 흐름 (One camera drifts along the roll)** | B11 | 롤 경향 유형 B11 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_B12` | **롤 초반에만 변하고 자리 잡음 (Changes early in the roll, then settles)** | B12 | 롤 경향 유형 B12 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C1` | **톱니 + 흐름 (Sawtooth + flow)** | C1 | 롤 경향 유형 C1 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C2` | **자라는 기울기가 롤을 따라 변함 (Growth slope changes along the roll)** | C2 | 롤 경향 유형 C2 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C3` | **이상 bar (Outlier bar)** | C3 | 롤 경향 유형 C3 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C4` | **톱니(MD) + 사행(CD) (Sawtooth (MD) + meander (CD))** | C4 | 롤 경향 유형 C4 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C5` | **롤 중간에 유형이 바뀜 (Case changes mid-roll)** | C5 | 롤 경향 유형 C5 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C6` | **몇 bar 마다 되풀이되는 이상 (Outliers every few bars)** | C6 | 롤 경향 유형 C6 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C7` | **bar 마다 층수가 다름 (이상이 아님) (Layer count differs per bar (not an outlier))** | C7 | 롤 경향 유형 C7 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_C8` | **실제 사례 1 — 롤 초반의 자리 잡기 + bar 안의 S자·처음 튐 (Real case 1 — early settling + S / early jump)** | C8 | 롤 경향 유형 C8 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_D1` | **카메라 좌표계가 뒤집힘 (Camera axis flipped)** | D1 | 롤 경향 유형 D1 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_D2` | **카메라의 X·Y 가 바뀜 (Camera X/Y swapped)** | D2 | 롤 경향 유형 D2 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_D3` | **한 카메라의 배율이 다름 (One camera's scale differs)** | D3 | 롤 경향 유형 D3 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_D4` | **카메라 번호와 위치가 뒤바뀜 (Camera number and place swapped)** | D4 | 롤 경향 유형 D4 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_D5` | **한 카메라가 멈춘 값 (One camera stuck)** | D5 | 롤 경향 유형 D5 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `case_D6` | **한 카메라만 흔들림이 큼 (One camera jitters more)** | D6 | 롤 경향 유형 D6 (docs/RC6_DESIGN_ROLL_TREND.md 5장) |
| `rtmode_Tx` | **이동 MD (Shift MD)** | 이동 MD | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_Ty` | **이동 CD (Shift CD)** | 이동 CD | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_Sx` | **간격 Δx (Spacing Δx)** | 간격 Δx | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_Sy` | **간격 Δy (Spacing Δy)** | 간격 Δy | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_rot` | **회전 (Rotation)** | 회전 | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_shear` | **전단 (Shear)** | 전단 | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_Kx` | **사다리꼴 X (Trapezoid X)** | 사다리꼴 X | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_Ky` | **사다리꼴 Y (Trapezoid Y)** | 사다리꼴 Y | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_Ax` | **가로 밀림 (Shear A)** | 가로 밀림 | 롤 경향의 모드 (bar 형상의 성분) |
| `rtmode_By` | **세로 밀림 (Shear B)** | 세로 밀림 | 롤 경향의 모드 (bar 형상의 성분) |
| `tab_rolltrend` | **롤 경향 (Roll trend)** | Roll trend | bar 가 가로축 — bar 마다 성장 기울기·시작값, 추세선과 변화점 (RC6_MULTIWINDOW 3장) |
| `menu_rt_only` | **이 bar 들만 분석 (Analyse these bars only)** | Only | 롤 경향 분석을 고른 구간이 걸친 bar 들만으로(bar 전체 — 층 구간이 아님) — 모든 창에 함께 |
| `menu_rt_cause` | **이 bar 들의 원인 분석 (Cause analysis of these bars)** | Cause | 고른 구간이 걸친 bar 들만으로 ⑤ 원인 분석을 엽니다(본 창) |
| `menu_rt_bar_out` | **이 bar 를 분석에서 빼기 (Leave this bar out)** | Out | 이 bar 를 빼고 롤 경향을 다시 분석 — 모든 창에 함께 |
| `menu_rt_bar_in` | **이 bar 를 분석에 다시 넣기 (Take this bar back in)** | In | 뺀 bar 를 다시 넣어 분석 |
| `menu_rt_drop` | **이 bar 들 빼고 분석 (Analyse without these bars)** | Without | 고른 구간이 걸친 bar 들을 빼고 롤 경향을 다시 분석 — 모든 창에 함께 |
| `rt_out_mode` | **이상 bar (Outlier bars)** | Outliers | 포함 = 그대로 분석 · 제외 = 빼고 다시 분석 · 이상만 = 이상 bar 만 보기 (모든 창) |
| `hyp_R1` | **시트 두께가 한 방향으로 쐐기형 (Wedge-shaped sheet thickness)** | R1 | 가설 R1 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R2` | **시트의 고른 신축 (잔류 용제·흡습·온도) (Even sheet expansion (solvent, moisture, heat))** | R2 | 가설 R2 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R3` | **시트가 MD 로 당겨져 늘어남 (Sheet stretched along MD)** | R3 | 가설 R3 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R4` | **한쪽 가장자리가 늘어진 시트 (캠버) (Sheet with one slack edge (camber))** | R4 | 가설 R4 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R5` | **감김 불량 (단면 불균일, 옆으로 밀려 감김) (Winding defect (uneven, telescoped))** | R5 | 가설 R5 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R6` | **인쇄 패턴의 피치·위치가 길이 방향으로 변함 (Print pitch changing along the length)** | R6 | 가설 R6 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R7` | **인쇄 패턴이 비스듬하거나 직각이 아님 (Print pattern skewed or not square)** | R7 | 가설 R7 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R8` | **그 구간의 시트 결함 (주름·이물·두께) (Local sheet defect (wrinkle, particle, thickness))** | R8 | 가설 R8 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R9` | **필름 이음매 (Film splice)** | R9 | 가설 R9 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R10` | **한 모서리 마크의 인쇄 품질 (Print quality of one corner mark)** | R10 | 가설 R10 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R11` | **롤 안쪽으로 갈수록 시트 상태가 변함 (Sheet changing toward the roll core)** | R11 | 가설 R11 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R12` | **홀수층·짝수층 패턴의 상대 위치 차 (Odd/even pattern registration)** | R12 | 가설 R12 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_R13` | **롤 바깥쪽의 시트가 안쪽과 다름 (Outer wraps differ from the inner sheet)** | R13 | 가설 R13 (롤 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E1` | **적층 테이블의 상하 이동이 수직이 아니거나 돌아감 (Table's vertical travel not square or rotating)** | E1 | 가설 E1 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E2` | **층마다 위치 결정·정렬 목표의 치우침이 쌓임 (Per-layer alignment bias accumulating)** | E2 | 가설 E2 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E3` | **회전 정렬의 치우침·누적 (Rotation alignment bias)** | E3 | 가설 E3 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E4` | **가압 조건 (압력·온도·기울기) (Pressing conditions (pressure, heat, tilt))** | E4 | 가설 E4 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E5` | **장력 제어 (롤 지름 보상, 조절부) (Tension control (diameter compensation, dancer))** | E5 | 가설 E5 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E6` | **가장자리 제어·가이드 롤 (Edge control / guide roll)** | E6 | 가설 E6 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E7` | **이송 롤러의 편심·구동의 주기 오차 (Feed roller eccentricity / drive period)** | E7 | 가설 E7 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E8` | **가동 시간에 따른 열 변형 (Thermal drift with running time)** | E8 | 가설 E8 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E9` | **흡착·이송 때 시트가 미끄러지거나 돎 (Sheet slipping during suction / transfer)** | E9 | 가설 E9 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E10` | **동작 순서의 단계 (레시피·중간 가압·재정렬) (A recipe step (mid press, realignment))** | E10 | 가설 E10 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E11` | **소모품의 마모·오염 (Consumable wear or contamination)** | E11 | 가설 E11 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E12` | **정지·재시작의 영향 (Stop / restart effect)** | E12 | 가설 E12 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E13` | **bar 를 시작할 때의 위치 결정 (Positioning at the bar start)** | E13 | 가설 E13 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E14` | **롤 교체·재가동 뒤 장력·온도가 자리 잡는 구간 (Settling after a roll change / restart)** | E14 | 가설 E14 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E15` | **bar 의 첫 층들이 받침 위에 놓일 때의 자리 잡기 (First layers settling on the carrier)** | E15 | 가설 E15 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_E16` | **쌓이는 높이에 따라 되풀이되는 동작이 시트를 밀었다 놓음 (A height-linked motion pushing the sheet)** | E16 | 가설 E16 (설비 쪽, docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_M1` | **카메라 좌표계가 뒤집히거나 X·Y 가 바뀜 (Camera axes flipped or swapped)** | M1 | 가설 M1 (측정(카메라), docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_M2` | **카메라 배율 설정 오차 (Camera scale setting error)** | M2 | 가설 M2 (측정(카메라), docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_M3` | **카메라 번호와 위치 설정이 다름 (Camera number / place mismatch)** | M3 | 가설 M3 (측정(카메라), docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_M4` | **한 카메라의 지지대 변위·고정 풀림 (One camera's mount shifted or loose)** | M4 | 가설 M4 (측정(카메라), docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_M5` | **한 카메라의 광축 기울기·초점 (One camera's optical tilt / focus)** | M5 | 가설 M5 (측정(카메라), docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_M6` | **한 카메라의 인식 불량 (조명·오염·멈춘 값) (One camera's recognition (light, dirt, stuck))** | M6 | 가설 M6 (측정(카메라), docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `hyp_M7` | **유지보수 뒤 카메라 재조정 (Camera readjusted after maintenance)** | M7 | 가설 M7 (측정(카메라), docs/RC6_DESIGN_ROLL_TREND.md 7장) |
| `side_roll` | **롤 쪽 (Roll side)** | Roll | 시트 · 감김 · 인쇄 패턴 |
| `side_equip` | **설비 쪽 (Equipment side)** | Equipment | 적층부 · 이송·장력 · 가이드 · 열 · 동작 순서 · 소모품 |
| `side_camera` | **설비 쪽 — 카메라 (Equipment — camera)** | Camera | 측정: 실제 변형이 아닐 수 있음 |

## 카메라와 데이터 상태

| 표준 용어 | 금지·대체 | API 필드 | 정의 |
|---|---|---|---|
| **카메라 OFF** | 비활성(DB 에서), 꺼진 카메라 | `cams[].off`, `cam_off` | DB `FPn_ENABLE = 0`. bar 전체 OFF 면 남은 ≥ 3점으로 계산하고, 일부 층만 OFF 면 그 층을 뺀다 |
| **빈 채널 (파일)** | 비활성, OFF(파일에서) | `inactive_corner` | 파일에서 값이 전부 0 인 채널. 모서리 채널이 비면 그 세그먼트는 지수 계산 불가 |
| **진행 중 롤** | 적층 중 | `in_progress` | 마지막 층이 사이트 현재 − 20분보다 뒤인 롤(▷) |
| **반영 지연 구간** | 진행 중 구간 | `lag` | "지금 − 20분" 이후. DB 에 아직 다 안 들어왔을 수 있어 로드에서 잘린다 |
| **로드 중** | 진행 중(작업 뜻으로) | job `status` | 로드·미리보기 작업이 도는 중 |
| **미완 bar** | — | `status = ng`, 이름 `-미완` | 마지막 층 < TOTAL_LAYER 인 bar |
| **NG 세그먼트** | — | `status = ng`, `-NG1` | 재시작으로 버려진 앞부분 |
| **앞 잘림 롤** | 잘린 롤 | `head_cut` | 롤의 첫 bar 번호 > 1(기간 시작에서 잘림, ◁) |
| **1~20층 없는 bar** | 잘린 bar | — | 처음 20층이 기간 밖이라 Datum·마진율을 계산할 수 없는 bar |

## 축·단위

| 항목 | 표기 |
|---|---|
| 방향 | MD(가로, 3D x), CD(세로, 3D −z), 층(높이). 1층은 아래, bar 1 은 오른쪽 |
| 단위 | µm, %(마진율), %p(마진율 차이), µm/100층(경사·엇갈림·비틀림·간격 드리프트). ppm·µrad 는 규격 지정 설비의 참고값만(v0.6) |
| 숫자 | 소수점 아래는 지표마다 고정(µm 2자리, 겹침 손실 1자리, % 1자리) |
