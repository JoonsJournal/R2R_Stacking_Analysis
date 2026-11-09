# D2 형상 지수 정의서 (변위 기반) — v0.3

구현: `backend/barshape/` (engine 0.3.0, git tag `v0.3-loader`). 상위 문서: 설계서 v0.3 3·4·5장(요약), 입력·세그먼트 규칙은 [D1](D1_data_schema.md), 이 문서는 수식·임계값의 기준.
임계값 파일: `backend/barshape/thresholds.json`. 설계 상수: `data/meta/pattern_nominal/{모델}.json` (없으면 `default.json`, 합성은 `synthetic_v0.json`; 전부 `[확인필요]` 자리표시자).

> **모든 임계값은 합성 잡음 σ = 1.5 µm, 레버 암 a = b = 5 mm, 600층 기준이다. 실데이터를 넣으면 재보정해야 한다**(실무 하한, LOO 15 µm, epoch 50 µm, 검출 한계 등).

> 합성 데이터의 특정 bar(인수 bar, epoch, 에피소드, 교란)는 `data/meta/synthetic_manifest.json` 의 `acceptance_bars`, `epoch_jumps`, `waist_episodes`, `bars[].disturbances` 가 기준이다. 이 문서의 bar 번호는 seed 20261029 기준 현재값이며 테스트는 manifest 에서 읽는다.

## 1. 좌표·기호

| 기호 | 정의 | 단위 |
|---|---|---|
| p_i | 설계 좌표. 정규 모서리 순서 TL,TR,BR,BL = p1..p4 = (−a,+b),(+a,+b),(+a,−b),(−a,−b). FP 채널 ↔ 모서리는 모델 설계값의 `channels` 로 정함(합성 FP1..4 = TL,TR,BR,BL, 실설비 FP1..4 = TL,BL,TR,BR). 모서리가 아닌 활성 채널(FP5/6)은 `channel_xy_um` 좌표가 있을 때만 사용 | µm |
| x / y | MD / 위쪽(CD) (모든 카메라 DX/DY 가 이 축을 따른다고 가정 `[확인필요]`) | — |
| z | 층 번호 = Stacking_num / LayerNum (결측 층은 그대로 비워 두고, 균일 격자가 필요한 계산만 선형 보간) | 층 |
| FP_i(k) | 카메라 i 이미지 중심 기준 측정값 | µm |
| O(k) | 설계 홀짝 오프셋: 짝수층 `parity_offset_um.even`, 홀수층 `.odd` (실설비 기본 짝수층 dx −1100). **FP′_i(k) = FP_i(k) − O(k)** 를 이후 모든 계산에 쓴다 | µm |
| R0_i | median_k FP′_i(k) (bar 내부 모서리·축별 중앙값, 기본 기준) | µm |
| R0'_i | 초반 N=20층 중앙값 (`early_ref_layers`) | µm |
| d_i(k) = L_i(k) | FP′_i(k) − R0_i, 마크 오검출로 판정된 점은 LOO 예측값으로 대체 | µm |
| s(k) | 홀짝 부호: 짝수층 +1, 홀수층 −1 | — |

## 2. 층 분해 (설계서 4.2 / 부록 A 닫힌 해) — `decompose.layer_params`

4 모서리가 정규 직사각형이면 아래 닫힌 해(`closed_form`), 그 외(채널 순서가 다르거나 FP5/6 포함 n ≥ 3점)는 설계 좌표 P 에 대한 최소자승 아핀 d_i = t + E p_i (`affine_lsq`, 잔차 자유도 2n−6)를 쓴다. 4점 정규 배치에서 두 방법은 수치적으로 같다(`test_closed_form_equals_least_squares`). 저장되는 변위 `l1..l4` 는 항상 정규 모서리 4점이다.

| 파라미터 | 수식 | 단위 |
|---|---|---|
| t_x, t_y | mean_i d_i | µm |
| s_x = ε_xx | (d2x+d3x−d1x−d4x)/(4a) | ppm |
| s_y = ε_yy | (d1y+d2y−d3y−d4y)/(4b) | ppm |
| ε_yx | (d2y+d3y−d1y−d4y)/(4a) | µrad |
| ε_xy | (d1x+d2x−d3x−d4x)/(4b) | µrad |
| θ | (ε_yx − ε_xy)/2 | µrad |
| γ | (ε_yx + ε_xy)/2 | µrad |
| residual | √(Σ_i ‖d_i − (t + E p_i)‖² / 2) (자유도 2) | µm |
| diag13, diag24 | ‖d1−d3‖, ‖d2−d4‖ | µm |
| area_ppm | ε_xx + ε_yy ≈ ΔA/A | ppm |

**마크 오검출 (leave-one-out)** — `decompose.flag_outliers`: 점 j 를 빼고 나머지 점(4점이면 3점)에 (t, 등방 s, θ) 4-파라미터 모델을 최소자승 적합한 뒤 j 를 예측한다. 예측오차 e_j 가 가장 큰 모서리 j* 를 이상으로 판정하려면 두 조건을 모두 만족해야 한다: e_j* > max(15 µm, 6 × bar 내 층별 max_j e_j 의 중앙값), 그리고 j* 를 뺀 3점 적합의 내부 RMS < 0.5·e_j*. 판정된 점은 예측값으로 대체하고 `outlier_corner` 에 기록한다(측정의심).

### 2.0 DB 입력의 점 집합·홀짝 보정 (v0.5, 포맷 `mssql_barsdata_v1`, D1 §15)

- **점 집합**: 설비 카메라 수에 따라 4·5·6점(배치 D1 §15-3, 중간 카메라 ML/MR 의 설계 좌표 (∓a, 0)). 5·6점은 위의 `affine_lsq` 로 분해한다(n = 5, 6 → 잔차 자유도 4, 6).
- **꺼진 카메라(bar 전체 ENABLE = 0)**: 그 채널을 빼고 남은 n ≥ 3점으로 같은 아핀을 적합한다. 꺼진 채널이 정규 모서리이면 그 모서리 변위 l_i(k) 는 적합된 아핀의 모서리 값 t + E p_i 이고, 그 모서리의 R0_i 는 없다(NaN, R1 은 nanmedian). 일부 층만 꺼지면 그 층을 계산에서 뺀다("계산 불가").
- **홀짝 열 `odd`** (v0.3.12): 정규화가 층 행마다 홀수층 여부를 저장한다. LAYER_NAME('true' = 홀)이 우선이고, 비어 있거나 읽을 수 없으면 층 번호다. 파일 입력은 층 번호다. 홀짝을 쓰는 모든 계산(설계 오프셋, Datum, 홀짝 지수, 홀/짝 보기, 풀링, 마진율)과 화면(`lib/parity.ts isOdd`)은 이 열만 쓴다.
- **홀짝 보정**: 이 포맷은 O(k) 를 pattern_nominal 에서 빼지 않는다. FP 는 **DB 값 그대로** 저장한다(`src.fp_raw`). AB 적층 보정은 엔진이 설계 홀짝 오프셋으로 한다(`Nominal.with_ab_stack`): AB_STACK_Y ≠ 0 이면 홀수층 오프셋 (0, −AB_STACK_Y), AB_STACK_X ∉ {0, 1} 이면 값이 이미 보정된 것으로 보고 0. 그래서 FP′ = FP − O(odd) 는 rc4 의 FP + AB_STACK_Y 와 같다. 이후 R0·분해·모든 지수는 이 FP′ 기준이다.
- rc4 형식(원값·`odd` 열 없음)의 DB 데이터셋은 "다시 로드 필요"(`info.needs_reload`)로 표시하고, 병합 로드를 거부한다.
- 4점 파일 입력의 결과는 바뀌지 않는다(rc4 대비 `bar_features` max_abs_diff 0, 5개 데이터셋).

### 2.1 계산 기준 — 회사 Datum 하나, 저장 지수는 공식 N=20 (v0.3.12) — `pipeline.analyze_fp`, `pipeline.datum_view`, `store.bar_layers`

분석 코어 하나(`pipeline.analyze_fp`)가 로드 때 다음을 계산해 저장한다. FP′ → R0(bar 중앙값, **엔진 내부 전용**) → LOO 이상치 정리 → OFF 모서리 아핀 추정 → **회사 Datum (공식 N = 20)** → 분해·모든 지수·형상명·BSI.

- 저장되는 값: 층값(t, s, θ …), 쓰는 카메라 전부의 정리된 Datum 변위 `d_{FPn}_x/y`, bar 지수, 마진율·MARGIN·GRADE(2.2).
- 이 저장값을 읽는 화면: ② 타임라인, ③ 매트릭스·요약·층 히트맵, 풀링 추세, ④ 카드·프로파일·3D·층 상세·카메라 표, ① 마진 재현 요약.
- **N 은 20 고정** (2026-11-08): 다른 N 으로 보는 기능(④·③ 의 N 입력)을 없앴다. 화면에는 N 입력이 없고, URL `?n=`·브라우저에 저장된 n·데이터셋 기본값의 n 은 무시한다(20). API 의 `n` 매개변수는 테스트·개발용으로만 남겼다(`datum_view` 를 저장 d 에 다시 적용).
- 공식 N=20 은 rc4 와 값이 다르다. rc4 의 ②③ 은 R0 기준이었고 ④ 만 Datum 이었다.

- **Datum (`ref = datum`, N 기본 20)**: 층의 홀짝마다 따로, 홀수층이면 c = mean(L[홀수층 ≤ N]), 짝수층이면 c = mean(L[짝수층 ≤ N]) — 처음 N층의 홀짝 각 N/2층. 화면 이름 "Datum: 처음 N층 홀짝 각각 평균".
- API `n`(테스트·개발용) = 4~100 의 짝수. 홀수는 하나 내리고, 범위 밖은 끝값으로 맞춘다(`reference.datum_n`).
- 파일 데이터셋(synthetic·stacker)도 같은 Datum 이 기본이다(홀짝 = 층 번호, `get_view_settings`).
- **rc3 까지의 기준**(`median` 기존·`mean` 1~N층 평균·`raw` 측정값 그대로·`early` 초반 N층 중앙값)은 없앴다. 저장된 URL(`?ref=`)·브라우저 설정(`r2r.view.<ds>`)·데이터셋 기본값(`view_settings.json`)·API 질의에 남은 옛 값은 datum 으로 읽고, 그 N 은 버린다(그 기준의 N 이었으므로 → 20, `normalize_ref`, `ViewSettings` validator, 화면 `parse`).
- c 는 모서리와 **홀짝**마다 상수다. 그래서:
  - **탐색 N 기능 제거** (2026-11-08): 홀짝별 상수가 홀수 층·짧은 bar 에서 배율·비틀림 추정에 섞인다. 필요하면 홀짝 항을 넣은 추정식으로 다시 도입한다.
    - 원인: N 을 바꾸면 층값 s·θ 에 홀짝마다 다른 상수(±c)가 더해진다. 층 수가 짝수면 이 교대열은 가운데에 대해 반대칭이라 2차 적합(Scale-profile)과 직교하고, 1차 기울기(Twist·Scale drift)에만 조금 섞인다. 층 수가 홀수면 반대가 된다.
    - 측정(N 4/40/100 대 20의 최대 차이):

      | 지수 | 합성 파일 (bar 80개, 층 수 모두 짝수) | DB 시드 3일 (bar 49개) | 회사 규모 30분 (bar 95개) |
      |---|---|---|---|
      | Tilt · Bow · Zigzag | 10⁻¹³ 이하 | 10⁻¹⁴ 이하 | 10⁻¹⁴ 이하 |
      | Scale-profile | 10⁻¹³ 이하 | 0.08 ppm (0.002 SE) | 21 ppm (0.24 SE), 21층 bar |
      | Twist · Scale drift | 0.006 /층 (≤ 0.1 SE) | 0.055 µrad/층 (0.21 SE) | 0.50 µrad/층 (0.32 SE) |
      | Overlap · Union | 5 × 10⁻⁴ | 4 × 10⁻⁴ | 3 × 10⁻⁴ |

    - Tilt·Bow·Zigzag 는 N 과 무관하다(`test_datum_n_does_not_change_the_shape_indices`, `test_consistency.py`). 저장값과 모든 화면은 N=20 한 벌이다.
  - **두 가지 홀짝 편차** (2026-11-08 결정):
    - **홀짝 오프셋 오차(공통 기준)** — ④ 상세 지수. 짝수층 − 홀수층 변위 차에서 설계 홀짝 오프셋을 뺀 나머지(전체 층, 3절). Datum 은 홀짝을 따로 빼서 이 차이를 흡수하므로, 코어가 **공통 기준(R0) 변위로 따로 계산해** `common__parity_offset_error*` 로 저장한다(같은 값을 `parity_offset_error*` 에도 둔다, N 과 무관). 화면 이름 "(공통 기준)".
    - **설계 엇갈림 대비 편차(처음 N층)** — 지수 카드 위 Datum 줄. 아래 정의, 처음 N층만 쓴다.
- 홀짝 사이 엇갈림은 두 Datum 이 흡수한다. 그래서 설계 엇갈림(pattern_nominal 오프셋 또는 DB 의 AB_STACK)을 먼저 뺐든 빼지 않았든 결과가 같다(`test_datum_removes_each_parity_own_reference_and_absorbs_the_stagger`). 홀수층만·짝수층만(`odd__`·`even__`) 지수는 그 안에서 c 가 상수이므로 N 과 무관하다.
- **설계 엇갈림 대비 편차** = (짝수 Datum − 홀수 Datum) − 설계값. 저장된 L 은 설계 엇갈림을 이미 뺀 값이므로 (짝수 Datum − 홀수 Datum) of L 로 계산한다. N=20 값을 로드 때 `datum_dev_l{1-4}_{x,y}` 로 저장한다.
  - 설계값이 없으면(DB 적층 방식 없음, 오프셋 없는 모델) 표시하지 않는다.
  - X 적층의 설계값 = 0 `[확인필요]` (DB 값이 이미 보정됨).
- 처음 N층 안에서 홀/짝 층이 N/2 개 미만이면(초반 카메라 OFF, 짧은 bar) 있는 층으로 계산하고 "기준 불안정(홀 n/짝 m)" 을 표시한다.

### 2.2 회사 마진율·MARGIN·GRADE 재현 (v0.3.10, DB 입력) — `barshape/margin.py`

DB 행의 값으로 회사 계산을 다시 해서 DB 값과 비교한다(지수 계산에는 쓰지 않는다). v0.3.12 부터 코어가 로드 때 **세그먼트마다**(재시작으로 나뉜 뒤, 남긴 세그먼트만) 원값 FP 와 `odd` 열로 계산한다(`dataset.segment_margin`). ① 로드 요약·dbcheck [5] 의 재현 통계도 같은 결과를 요약한다(`dataset.margin_summary`). rc4 의 정규화 단계 별도 계산(`normalize._margin_check`)은 없앴다.

| 항목 | 정의 |
|---|---|
| 점별 변위 | 카메라 FPi(ENABLE = 1)마다, 층의 홀짝 Datum(그 점의 LAYER_NO 1…20 중 홀수층·짝수층 평균)을 뺀 값 |
| 점별 마진율 | Y 적층: L%ᵢ = 100(L − \|dyᵢ\|)/L, W%ᵢ = 100(W − \|dxᵢ\|)/W. X 적층: L 에 \|dx\|, W 에 \|dy\|. L·W = 행의 L_MARGIN·W_MARGIN(설계 마진 µm) |
| 적층 정보 없음 | 두 방식을 다 계산해 DB 의 L/W_Margin 과 오차가 작은 쪽(“자동 판정”) |
| MARGIN | 층 순서(시각)대로 min(점별 L%, W%) 의 누적 최소. DB 는 int → 반올림해서 비교 `[확인필요: 반올림 방식]` |
| GRADE | MARGIN ≥ A → 1(A), ≥ B → 2, ≥ C → 3, 아니면 4(D) — MARGIN 이 음수여도 D(D3). A·B·C = 행의 등급 하한. 5(E, 경사 불량)는 규칙이 없어 비교에서 빼고, 우리 계산은 E 를 내지 않는다 |
| 허용 상자 밖 | 점별 마진율 < 0 인 점이 있는 층(`outside`). GRADE 와 따로 표시 |

- **1~20층이 없는 bar** (시각으로 자른 기간의 첫 bar: 앞부분이 기간 밖)는 Datum 을 만들 수 없어 우리 계산이 비어 있다. 비교에서도 빠진다. 기준은 "세그먼트에 1층이 있는가" 다(`margin.datum`, rc5 — 2단계 직후 이 bar 들을 일부 층의 Datum 으로 계산해 회사 규모 시드에서 p95 286 %p · GRADE 72 % 로 나빴던 것을 고침, `test_consistency.py::test_the_load_reproduces_the_company_margin`). 앞 시간대를 추가 로드하면 bar 가 이어 붙어 계산된다. 회사 규모 3시간 시드에서는 730 bar 중 117 bar 가 이 경우였다.
- 보존: 로드 때 우리 값(점별 `l_calc1~6`·`w_calc1~6`, `margin_calc`, `grade_calc`, `outside`)을 DB 값 옆에 층 데이터로, bar 마다 재현 통계(`margin_variant`·`margin_err_median`·`margin_grade_match` …)를 bar 지수 옆에 저장한다(D1 §15-5). 항상 공식 N=20 이다. content_hash 에는 들어가지 않는다.
- 표시: ④ 층 상세 "마진율 (%) — 우리 계산 | DB 값" 표(점마다 L·W, MARGIN, GRADE — 우리 A–D, DB A–E).
  - 차이가 0.01 %p 를 넘으면 표시한다.
  - MARGIN 은 DB 가 정수이면 반올림해서 비교한다.
- 보고: 로드 요약과 dbcheck [5] 에 "마진율 재현 오차 중앙값·p95(%p), GRADE 일치율".
- 시드는 같은 공식을 따로 구현해(`scripts/seed_mssql.py company_margins`) 값을 넣는다.
  - 재현 결과: 오차 중앙값 0, p95 ≤ 0.0005 %p(decimal(7,3) 반올림), GRADE 일치 100% — `tests/test_margin.py`.

### 2.3 좌표 표시 모드 (v0.3.11, ④) — `store.bar_cams`, `BarDetail.cams`, 화면 `lib/coords.ts`

④ 의 선택기 `[Datum 상대좌표 (기본) | 실제 좌표 | 둘 다]` 는 **좌표를 어떻게 보여 줄지만** 바꾼다. 회전·배율·전단과 모든 형상 지수는 모드와 무관하게 항상 Datum 기준(2.1)이다. 실제 좌표에는 카메라 정렬 오차가 섞여 그 자체로는 의미가 없기 때문이다. 모드는 URL `?coord=` 과 이 브라우저(`r2r.ui.coord`)에 저장한다.

카메라마다(4·5·6대, 쓰는 카메라 전부), 층 k 마다:

| 값 | 정의 |
|---|---|
| 실제 (x, y) | DB(또는 파일)의 FP 값 그대로 — 카메라 이미지 중심 기준 상대좌표(µm), 카메라 설치 오프셋 포함. v0.3.12 부터 저장값이 원값이라(`fp_raw`) 되돌리는 계산이 없다 |
| 변위 d = (dx, dy) | **엔진의 Datum 변위**(저장된 `d_{FPn}`) — LOO 로 바꾼 측정의심 층·OFF 로 추정한 모서리도 엔진 값 그대로 |
| Datum (x̄, ȳ) | 실제 − d 의 평균(그 층의 홀짝, `odd` 열, 측정의심이 아닌 층). 그 홀짝 층이 없으면(기간 시작에서 잘린 bar) 없음 |
| 우리 L / W (%) | 로드 때 저장한 값(`l_calc`, N=20, 2.2) |

- **층 상세 카메라 표**: [실제 (x, y) | Datum (x̄, ȳ) | d (dx, dy)] + DB bar 는 [L DB | L 우리 | W DB | W 우리 | 차이]. 강조 열: 상대 = d, 실제 = 실제, 둘 다 = 세 열 모두. DB 값이 없으면 "—", 우리 값이 없으면(잘린 bar) "1~N층 없음". 차이 > 0.01 %p 는 주황. 파일 데이터셋에는 마진 열이 없다.
- **층 상세 머리글**: 층 번호 · 홀/짝 · GRADE 배지(값의 출처와 뜻, 2.4) · MARGIN(누적 최소 %, DB 값, 없으면 우리 계산).
- **층 상세 그림**: 모든 모드에서 같다. 실제 모드에서는 점 옆 라벨만 실제 좌표로 바뀐다.
- **t(z) 프로파일** (위 좌표 모드 버튼과 함께 바뀜, `lib/profileSeries.ts`):
  - Datum 상대좌표: 엔진 t — 점(● 홀 ○ 짝) + 이동평균 + 직선 적합. 실제 궤적 선 없음.
  - 실제 좌표: t_x·t_y 열 = 쓰는 카메라(OFF 제외) 실제 값의 평균. 점으로만 그리고 홀짝을 한 선으로 잇지 않는다. 이동평균을 켜면 홀수 실선·짝수 점선 두 개. 적합선은 상대좌표 적합을 홀짝별 Datum(그 홀짝 층들의 실제 − 상대 중앙값)만큼 평행이동한 두 점선(모양 동일). 열 제목 "· 실제 좌표", 차트 위 "t = 실제 좌표(카메라 기준, 설치 오프셋 포함)".
  - 둘 다: 상대좌표를 먼저 표시. 차트 위 체크박스 [실제 좌표 겹치기](기본 꺼짐, 이 브라우저 `r2r.ui.absTrace`, 이 모드에서만 보임)를 켜면 실제 값을 옅은 홀수 실선·짝수 점선(자기 축, 머리글 "실제 lo…hi")으로 겹치고 범례 "실제 = 카메라 기준 값 · 두 선 간격 = 홀짝 엇갈림".
  - 배율(s̄)·회전(θ) 열은 세 모드 모두 Datum 기준. 열 제목 "· Datum 기준"(툴팁·차트 위 "배율·회전 = Datum 기준(모드 무관)").
  - 이동평균은 실제 좌표 선에도 같은 창으로(홀짝 따로) 적용한다.
  - 스크린샷 `screenshots/13_profiles_both_overlay.jpg`(둘 다 + 겹치기 + 이동평균), `14_profiles_actual.jpg`(실제 좌표).
- **3D**: 실제 모드에서 모서리 = 설계 레버 암 + 그 모서리 카메라의 Datum(실척: 홀짝 엇갈림 + 카메라 오프셋) + X·d. 예전 "실제 엇갈림 표시"(설계 오프셋만 실척) 토글은 이 모드로 흡수했다. 상대·둘 다 모드는 설계 레버 암 + X·d. 둘 다 모드에서는 3D 에 "3D 는 상대좌표" 배지를 단다.

### 2.4 마진 상자와 등급색 (v0.3.11, ④ 층 상세) — 화면 `lib/marginBox.ts`, `lib/grade.ts`

DB bar(행에 L_MARGIN·W_MARGIN 이 있는 bar)의 층 상세 그림은 카메라마다 **허용 상자**를 그린다.

- 상자 중심 = 그 카메라의 Datum 점(그림의 설계 위치), 화살표 끝 = 실제 점(중심 + d). 반폭 = 그 층 행의 L_MARGIN·W_MARGIN(µm).
- 축 배정은 2.2 와 같다. Y 적층: L ↔ y, W ↔ x. X 적층: L ↔ x, W ↔ y. 적층 정보 없음: 2.2 의 자동 판정(DB 값에 더 가까운 쪽). 그래서 화살표가 상자 가장자리에 닿으면 그 축의 마진율이 0 % 이다(L% = 100(L − |d_L|)/L).
- 채움색 = min(L%, W%)(우리 계산, 공식 N=20)를 그 bar 의 A·B·C 하한으로 판정한 등급색. 점 옆 라벨 "L 93% · W 88%". 화살표가 상자 밖(마진율 < 0)이면 상자 테두리를 굵게 하고 층 상세 머리글에 "허용 상자 밖" 배지.
- 과장 배율은 상자와 화살표에 같이 적용한다. 가장 큰 반폭(또는 |d|)이 그림의 일정 크기(설계 사각형 반폭의 40 %)가 되도록 자동으로 정하고, 범례에 설계 사각형 대비 "×n"(유효숫자 2자리)으로 적는다.
- 호버: 카메라 번호 · 실제 · Datum · d · 우리 L%/W% · DB L%/W% · 상자 반폭.
- L·W 가 없으면(파일 데이터셋, 옛 DB 데이터셋) 상자 없이 화살표만(최대 |d| 기준 확대).

**등급과 색**(층 상세 배지, 상자, 3D 색, ③ 히트맵 공통):

| 등급 | 우리 계산 (마진율 m, bar 의 하한 A·B·C) | DB GRADE | 색 |
|---|---|---|---|
| A | m ≥ A | 1 | 초록 `--grade-a` |
| B | B ≤ m < A | 2 | 연두 `--grade-b` |
| C | C ≤ m < B | 3 | 노랑 `--grade-c` |
| D | m < C (음수 포함) | 4 | 주황 `--grade-d` |
| E | — (우리 계산은 E 를 내지 않음) | 5 = **경사 불량**(규칙 미공개) | 빨강 `--grade-e` |
| 값 없음 | — | — | 회색 `--grade-none` |

- E 는 DB 값에만 있다(D3, v0.3.12). 범례 "E · DB: 경사 불량". 마진율 < 0 은 GRADE 가 아니라 "허용 상자 밖"으로 따로 표시한다. 층 상세 배지와 3D 툴팁에는 값의 출처(DB/계산)와 뜻을 함께 적는다.
- 층의 등급 = DB GRADE, 없으면 로드 때 저장한 우리 `grade_calc`(A~D). ④ 층 상세·3D 색·③ 층 히트맵이 같은 값을 쓴다.
- **3D 색 [GRADE(A~E)]·[min 마진율(%)]** 과 **③ 층 히트맵의 같은 두 값**(`roll_layers?param=grade|margin_min`): 층 색 = 그 층의 DB GRADE / DB L·W_Margin_i 의 최소. DB 값이 없으면 우리 계산(로드 때 저장한 공식 N=20 값 — ④ ③ 같음, 툴팁 "로드 시 N=20 기준"), 그것도 없으면 회색("값 없음"). 마진율 색은 연속이며 bar 의 A·B·C(행 값의 중앙값) 띠를 따른다: 0 % 미만 = 빨강(허용 상자 밖 — GRADE E 아님), 0~C = D→C, C~B = C→B, B~A = B→A, A 이상 = A. 범례: GRADE 는 범주 5개 + 값 없음, 마진율은 C·B·A 하한 눈금이 있는 색막대. 과장·단면과 함께 동작하고, 3D 툴팁은 값의 출처(DB/계산)와 뜻을 적는다. 파일 데이터셋은 값이 없다(③ 은 "DB 데이터셋만" 안내).

### 2.5 카메라 OFF 표시 (v0.3.11, ④) — 화면 `lib/camoff.ts`, `BarDetail.cams[].off`

bar 전체에서 ENABLE = 0 인 카메라(DB, D1 §15)를 ④ 에서 그리는 방법 `[추정 (기본) | 0,0 | 실제값]`. URL `?off=`·이 브라우저 `r2r.ui.off`. **계산(지수·Datum·마진율)은 세 모드 모두 OFF 채널을 뺀다**(지금과 같음 — 모서리 카메라가 OFF 면 남은 ≥ 3점 아핀으로 추정, 2.0).

| 모드 | 3D (모서리 카메라 OFF) | 층 상세 그림 | 카메라 표 |
|---|---|---|---|
| 추정 | 나머지 카메라로 추정한 위치(엔진 값) | 흐린 ✕ "FPn OFF·추정" (Datum 위치) | 실제 = DB 값, 나머지 "OFF — 계산 제외" |
| 0,0 | 변위 (0, 0) = 설계 위치에 고정 + 안내 "OFF 모서리가 설계 위치로 고정되어 실제 형상과 다를 수 있음" | 흐린 점 "FPn OFF (0,0)" | 같음 |
| 실제값 | DB 값(OFF 중 쓰레기값) 그대로 — 설계 레버 암 + 값(실척, 과장하지 않음) | 회색 점선 + ✕ "FPn OFF 실제 (x, y)", 그림 밖이면 잘라서 "축척 밖" | 같음 |

- 중간 카메라(5·6대 배치)는 3D 에 그리지 않으므로 층 상세만 바뀐다.
- 일부 층만 OFF 인 경우 그 층의 행은 로드 때 버려지므로(D1 §15) 세 모드 모두 그 층이 없다.

### 2.6 재생 누적 지수 (v0.3.12, ④ 재생) — `GET /bar/prefix`, `store.bar_prefix`

④ 재생 카드가 보이는 "처음 k층까지의 지수"는 화면에서 따로 계산하지 않는다. 서버가 정지 카드와 같은 추정식(SE·CI·라벨 없이, `indices.card_indices`·`overlap_prefixes`)을 N=20 Datum 값의 처음 k층 접두에 적용한다.

- k = 간격 ⌈n/150⌉ 마다, 최소 10층부터, 마지막 층(= n)은 항상 포함한다.
- 결과는 (bar, N) 마다 캐시한다.
- 화면은 재생 위치 이하의 가장 가까운 k 값을 쓴다(`stats.cumulativeFromPrefix`).
- 끝까지 재생한 카드 = 정지 카드(차이 10⁻⁹ 이하, `test_consistency.py`).

### 2.7 분석 설정·표시 범위·색 (v0.3.14–15, 화면 전체) — `GET /settings`, `app/display.json`, 화면 `lib/analysisSettings.ts`

계산 규칙은 바뀌지 않는다. 같은 설정이 화면마다 같은 뜻·같은 값이 되도록 정리했다.

- **설정값의 출처 하나씩** (#17): 서버가 `GET /settings` 로 화면에 준다. 화면에는 대체값을 두지 않는다.
  - 롤 분리 180분·반영 지연 20분: `barshape/loader.json`
  - t 값 3 / 2 와 실무 하한: `barshape/thresholds.json`
  - Datum N = 20
  - 표시 범위 표: `app/display.json`
- **표시 범위 표 하나** (#11): bar 지수마다 주의·경고 한계와 [색 범위: 고정] 범위가 있고, 층값마다 범위가 있다.
  - ② 타임라인·③ 매트릭스·③ 카드는 bar 지수의 범위를 쓴다(예: Scale ±56.25 ppm). ② 도 ③ 의 범위 모드와 반전(낮을수록 나쁨)을 따른다.
  - ③ 층 히트맵·④ 3D 색은 층값의 범위를 쓴다(예: 배율 s̄ ±200 ppm).
  - 자동은 표시 중인 값의 p2–p98 이다(발산형은 0 중심). ④ 에도 [자동 | 고정] 이 있다.
- **홀짝 보기 하나** (#10): URL `parity`. 지수(④ 카드)는 그 홀짝 층만으로 계산한다(`odd__`·`even__`). 그림과 탐색 규칙은 2.8(2026-11-09 변경: 흐리게 → 그 홀짝 층만 보임). API 는 모든 층을 보내고(`roll_layers` 의 `bars[].odd`), 옛 키 `mode`(④)·`hm_m`(③)도 읽는다.
- **이름** (#12): 이동평균은 "배율 s̄ (n층 이동평균)"(④ 3D 색)이다. 층값은 "배율 s̄ (층값)"(③ 층 히트맵, ④ 프로파일)이다. 회전 θ 도 같다.
- **저장 방식 하나** (#16): 홀짝 보기·좌표·OFF 표시·단면·색 범위는 URL → 이 브라우저 → 기본값 순으로 정한다. 단면을 빼고 모두 화면 사이 링크로 따라간다.
  - DB 로드의 경계 옵션은 사이트별 폼 기억(`db.form.<site>`)에만 둔다.
  - 이동평균은 데이터셋 기본값이 있는 보기 설정(`lib/viewSettings`)에 그대로 둔다.
- **색 하나** (#13, 화면 `lib/palette.ts` = `styles/tokens.css`):
  - 축: MD 주황·CD 파랑을 3D 축, t_x·t_y 프로파일, 층 상세 그림의 축 이름("MD →", "↑ CD")에 똑같이 쓴다. 모서리 4색과 θ 색은 축 색이 아니다.
  - 램프: 순차·발산 램프 한 벌을 ③ 매트릭스·층 히트맵과 ④ 3D 색이 같이 쓴다.
  - 값 없음은 회색 하나(`#C8CDD3`, GRADE 값 없음 포함)이고, 측정의심 층은 더 짙은 회색이다.
  - 롤 비교선에는 경고 빨강이 없다. 형상 범주는 9가지 모두 다른 색이다.
  - 풀링 추세는 bar 1 이 오른쪽(매트릭스와 같은 방향)이다.
- **쓰지 않는 코드 삭제** (#15): `/equipments/{eq}/heatmap` 과 그 사전 계산, 리본 타일색 `tileColor`.
- **배지** (D5): 설정에서 만든다. "Datum N=20" 은 늘 붙고, 홀수층만·짝수층만, 실제 좌표·둘 다, OFF 0,0·실제값, 색 범위 고정은 기본값이 아니고 그 화면에 해당할 때만 붙는다.

### 2.8 홀짝 보기 (v0.3.17, ③ ④) — 화면 `lib/parityView.ts`, `lib/analysisSettings.ts`

[전체 | 홀수층 | 짝수층] 은 분석 설정 `parity` 다(③④ 공통, URL → 브라우저 → 기본값). **계산 규칙은 바뀌지 않는다**: 지수는 선택한 홀짝 층만으로 계산한다(`odd__*`·`even__*`, 2.1). 홀짝은 `odd` 열로 정한다(LAYER_NAME 우선, D1 §15). 홀수층·짝수층을 고르면 **그 홀짝 층만 보이는 것**이 기본이고, 숨기는 방법은 화면마다 다르다.

| 화면 | 선택한 홀짝 층 | 다른 홀짝 층 | [나머지 층 흐리게 겹치기] |
|---|---|---|---|
| ④ 3D | 지금처럼 그림 | **그리지 않고 자리를 비워 둠**(층 높이·간격·bar 외곽·높이·기울기가 전체 모드와 같음, 카메라 맞춤은 전 층) | 켜면 흐리게 함께 그림 |
| ④ 프로파일 (t_x·t_y·s·θ) | 점, 적합선, n층 이동평균(그 홀짝 층만), 실제 궤적 선(그 홀짝 것만) | 점을 그리지 않음 | 켜면 점을 흐리게 |
| ③ 층 히트맵 | **보이는 층만으로 다시 그림** — 행 = 그 홀짝 층 번호(1,3,5… / 2,4,6…), 각 행이 2배 높이, 흰 칸·줄무늬 없음 | 행 자체가 없음 | 적용 안 함(항상 선택 홀짝만) |
| ④ 층 상세·카메라 표·마진 상자 | 선택 층 하나 — 변화 없음 | 선택될 수 없음 | — |

- **[나머지 층 흐리게 겹치기]**(`ghost`, 기본 꺼짐, URL `ghost=1`·이 브라우저, 링크 따라감): ④ 3D·프로파일에만 적용한다. 전체 모드에서는 비활성이다.
- **④ 탐색**: 층 슬라이더·◀ ▶·↑/↓(Shift ±10)·층 번호 입력·단면 k·범위 [a,b]·재생이 보이는 층만 밟는다.
  - 표기는 "/ 120층 · 홀수층 30 / 60"(보이는 층 안의 순번 / 보이는 층 수)이다.
  - 재생은 보이는 층만 차례로 쌓고, 속도 "층/초" 도 보이는 층 기준이다.
  - PageUp/PageDown 은 지금처럼 이전/다음 bar 이고, 층 번호와 홀짝 보기를 유지한다.
- **숨겨진 층이 선택되면**(홀짝 전환, bar 이동, URL `layer`, ③ 클릭) 층 번호가 가장 가까운 보이는 층으로 옮긴다. 거리가 같으면 아래층이다.
- **색 범위 자동**(p2–p98): ④ 와 ③ 모두 보이는 층 값으로 계산한다. 고정은 표시 범위 표(2.7)를 쓴다.
- **③ 행 목록**: 선택한 롤 전체에서 그 홀짝인 층 번호의 합집합이다. 나란히·한 장씩·차이가 같은 행을 쓰므로, 차이는 같은 층끼리다. 호버 툴팁과 클릭 → ④ 는 그 칸의 실제 층 번호를 쓴다. 행 높이는 보이는 행 수로 균등하게 나눈다(마지막 행 예외 없음). 한 bar 에서만 LAYER_NAME 과 층 번호가 어긋난 드문 층은 그 칸이 "값 없음" 으로 남는다.
- 이전(2026-11-08, 3단계): 모든 층을 그리고 다른 홀짝 층을 흐리게 했다. 그 모습은 이제 ④ 의 겹치기 체크박스로 볼 수 있다.

## 3. bar 지수 — `indices.bar_indices_subsets`

**설계 홀짝 오프셋**: 분해 전에 FP′_i(k) = FP_i(k) − O(k) 를 뺀다. O(k) = `pattern_nominal/{모델}.json` 의 `parity_offset_um` (짝수층 even, 홀수층 odd). 이후 R0·분해·모든 지수는 FP′ 기준이다(**이 차감은 반드시 유지**: 빼지 않으면 ±550 µm 교대가 층별 t, Overlap·Union, BSI, 3D·히트맵을 모두 깨뜨린다 — `test_offset_removed_no_fake_zigzag`). 설계값이 틀리면 그 차이는 Parity offset error(= "설계 엇갈림 대비 편차")로만 나타난다.
**홀짝 엇갈림은 설계된 정상 동작이다(v0.3.6)**: 형상 유형(`SHAPE_KINDS`)·확정/약한 신호·BSI·롤 요약·형상 분포·② 지수 목록에 넣지 않는다. 값(`parity_offset_error_*`)은 계산해서 ③ 접이식 "상세 지수" 에 숫자로만 보인다(라벨·판정 없음).
**교대 성분 분리**: Parity·Zigzag 적합에서 얻은 교대 부분(δ·s + δ₁·s·u)을 c(z) 에서 먼저 뺀 뒤 Tilt·Bow·Periodicity·Envelope 를 계산한다(엇갈림 오차가 다른 지수로 새지 않음).
**부분집합**: 같은 지수를 홀수층만(`odd__*`)·짝수층만(`even__*`)으로 다시 계산한다(부분집합에서는 Parity·Zigzag = NaN). 진단 `diff__*` = 짝 − 홀: Tilt·Bow 는 벡터 차와 공분산 합의 Wald, Scale-profile·Twist 는 차 / √(SE²+SE²). `diff__kinds` = 확정(등가 |t|>3 + 실무 하한)된 차이 목록(예: 짝수층만 기울어짐 → tilt).

| 지수 | 컬럼 | 정의 | 단위 |
|---|---|---|---|
| Tilt 크기 | `tilt_um_per_layer` | c(z)=(t_x,t_y) 의 1차 최소자승 기울기 ‖g‖. **UI 는 ×100 해서 µm/100층으로 표기** | µm/층 |
| Tilt 방향 | `tilt_dir_deg` (+ `_ci95` ±deg, `_uncertain`) | atan2(g_y, g_x), 0°=+MD, 반시계. ± = 1.96·SE(φ) (델타법). ‖g‖ < 3·SE_radial 이면 "방향 불확실" | deg |
| Tilt MD·CD 성분 (v0.3.4) | `tilt_x_um_per_layer`, `tilt_y_um_per_layer` (+ `_se`, `_t`, `_ci95_lo/hi`) | 부호 있는 g_x(MD), g_y(CD). SE = √Σ_ii (Tilt 결합 HAC 공분산의 대각), t = g/SE, CI = g ± 1.96·SE. ② 롤 매트릭스 발산형 색에 사용 | µm/층 |
| Bow | `bow_um` | u=(z−z_mid)/half 로 2차 적합, h = c₂/half², Bow = ‖h‖·(N/2)², N = z 범위 층수 (중간층 처짐) | µm |
| Bow 방향 | `bow_dir_deg` (+ `_ci95`, `_uncertain`) | 중간층이 볼록하게 나간 방향 = atan2(−h_y, −h_x). ± 와 "불확실" 은 Tilt 와 같음 | deg |
| **Parity offset error** | `parity_offset_error_um` (+`_x_um`, `_y_um`, `_dir_deg`) | 설계 홀짝 오프셋을 뺀 FP′ 에서 c 를 [1, u, u², s, s·u] 에 결합 적합(s = 짝수층 +1 / 홀수층 −1). 축별 값 = median(짝수층 t′) − median(홀수층 t′) (2차 추세 제거 후; 설계값을 다시 빼지 않음). 크기·CI·판정은 회귀 **2δ**(짝−홀) 의 HAC 공분산 → Wald χ²(2). 축별 CI = 값 ± 1.96·2·SE(δ). `_reg_um` = 2δ | µm |
| **Zigzag (엇갈림 드리프트)** | `zigzag_um_per_100` (+`_dir_deg`) | 같은 적합의 s·u 계수 δ₁ → 짝−홀 차의 층 방향 변화 2δ₁/half·100. Wald χ²(2) (HAC) | µm/100층 |
| 교대 잔차 RMS (보조) | `zigzag_alt_rms_um` | 위 적합 잔차 e 에 s 를 곱해 w=51층(`labels.zigzag_alt_window`) 이동평균한 값의 RMS 에서 잡음 하한 σ²/w 를 뺀 √ × 2. **표시만, 라벨 미사용** | µm |
| Periodicity | `period_layers`, `period_wavelength_mm`, `period_amp_um`, `period_power_ratio` | **중심 궤적 c(z)** 에서 2차 추세와 지그재그 성분을 뺀 뒤 x,y FFT 파워를 합한다(16배 zero-pad). 탐색 대역은 주기 4층 ~ N/3층. 피크 주파수 f 에서 사인을 최소자승 적합해 진폭을 구하고, 파장 = layer_pitch_mm / f, power_ratio = 피크 ±1.5/N 의 파워 / 대역 전체 파워 | 층, mm, µm, — |
| Envelope | `envelope_rms_um`, `envelope_p99_um` | 추세·지그재그·주 주기 성분을 뺀 c 잔차 크기의 RMS / p99 | µm |
| Scale-profile | `scale_profile_ppm` (+ `_x_ppm`, `_y_ppm`) | s̄=(s_x+s_y)/2 를 u 에 대해 2차 적합(c₀+c₁u+c₂u²), 값 = −c₂ = 중간층 − 양끝 층. **waist < 0, barrel > 0**. 합성 manifest 의 `amp_ppm` 과 같은 정의(s_x = s_y = ∓amp·(1−u²) → 값 = ∓amp; `test_scale_profile_matches_manifest_definition`) | ppm |
| Scale-drift | `scale_drift_ppm_per_layer` | s̄ 의 1차 기울기 | ppm/층 |
| Twist | `twist_urad_per_layer` | θ 의 1차 기울기 (부호 있음) | µrad/층 |
| Anisotropy 기울기 | `anisotropy_drift_ppm_per_layer` | (s_x−s_y)(z) 의 1차 기울기 | ppm/층 |
| Anisotropy 프로파일 | `anisotropy_profile_ppm` | (s_x−s_y)(z) 를 u 에 2차 적합, −c₂ (중간층 − 양끝) | ppm |
| Shear 기울기 | `shear_drift_urad_per_layer` | γ(z) 의 1차 기울기 | µrad/층 |
| (평균 수준) | `anisotropy_mean_ppm`, `shear_mean_urad`, `theta_mean_urad`, `scale_mean_ppm` | **계산하지 않음 → null**, note "캘리브레이션 전 관측 불가" (7절) | — |
| Overlap ratio | `overlap_ratio` | 가상 복원 사각형 Q_k = {p_i + d_i(k)} (과장 없음) 전 층 교집합 면적 / 4ab (shapely) | — |
| Union-to-nominal | `union_to_nominal` | 전 층 모서리점의 볼록껍질 면적 / 4ab (볼록 근사) | — |
| Residual | `residual_rms_um` | 층 residual 의 RMS | µm |
| BSI | `bsi` | Σ w_j·(|f_j| / 라벨 임계_j) / Σ w_j, 대상 f = {tilt, bow, zigzag, |scale|, |twist|, (1−overlap)/0.01} (parity 는 v0.3.6 에서 제외). **TODO: Mahalanobis BSI-M** | 임계 단위 |

## 4. 불확도(SE·CI)와 형상 유형 라벨 (`indices._with_ci`, `indices.classify`)

### 4.1 SE·t·95% CI
Tilt, Bow, Zigzag, Parity offset error, Twist, Scale-profile 은 값과 함께 `{key}_se`, `{key}_t`, `{key}_ci95_lo`, `{key}_ci95_hi` 를 반환한다. 스칼라 지수(Twist, Scale-profile)는 t = 값/SE, CI = 값 ± 1.96·SE 이다. 크기형 지수(Tilt, Bow, Zigzag, Parity offset error)의 t·CI 는 아래 Wald·프로파일 우도로 구한다.
SE 는 **Newey–West HAC** 로 구한다(`thresholds.json` 의 `se.method = "hac"`). 층 순서대로의 잔차 자기상관을 반영한다.
cov = (VᵀV)⁻¹ · S · (VᵀV)⁻¹ · n/(n−p),  S = Σ_t g_t g_tᵀ + Σ_{l=1..L} (1 − l/(L+1)) Σ_t (g_t g_{t−l}ᵀ + g_{t−l} g_tᵀ),  g_t = e_t·v_t
lag L = floor(4·(N/100)^(2/9)) 이고, 600층이면 L = 5 이다. 결측 층이 있으면 실제 층 순서를 그대로 쓴다. `se.method = "iid"` 로 두면 기존 OLS SE 를 쓴다.

| 지수 | 적합 | SE |
|---|---|---|
| Tilt | t_x(z), t_y(z) 를 같은 설계행렬로 1차 적합 | 벡터 v = (g_x, g_y) 의 **결합 HAC 공분산 Σ** (두 계열의 score 를 쌓아 계산하므로 교차공분산 포함). 아래 Wald 판정 사용 |
| Bow | t_x, t_y 를 u 에 2차 | v = (c₂ₓ, c₂ᵧ)·(N/2)²/half² 와 그 결합 Σ. 아래 Wald 판정 사용 |
| Twist | θ(z) 1차 | 기울기 SE |
| Scale-profile | s̄(z) = (s_x+s_y)/2 를 u 에 2차 | c₂ 의 SE (값 = −c₂) |
| Parity offset error, Zigzag | t_x, t_y 를 [1, u, u², s, s·u] 에 결합 적합 | (δ_x, δ_y)×2 와 (δ₁ₓ, δ₁ᵧ)×2·100/half 의 결합 Σ. Wald 판정 |

**크기형 지수(Tilt, Bow, Zigzag, Parity)의 판정은 Wald χ²(2) 로 한다**. 귀무가설에서 ‖v‖/SE 는 t 분포가 아니라 χ(2)(Rayleigh) 분포를 따른다. 그래서 스칼라와 같은 임계값을 쓰면 오검출이 커진다(이론값: >3 이면 1.1%, 2~3 이면 12.4%).
- W = vᵀΣ⁻¹v ~ χ²(2), p = exp(−W/2).
- `{key}_t` 는 **같은 꼬리확률을 갖는 스칼라 |t|** = Φ⁻¹(1 − p/2) 로 둔다. 그러면 확정(|t|>3 ↔ p<0.27% ↔ W>11.83)과 약한 신호(|t|>2 ↔ p<4.55% ↔ W>6.18)에 같은 임계값 `t_min`, `t_weak` 를 그대로 쓸 수 있다. `{key}_wald`, `{key}_p` 도 반환한다.
- 크기 CI 는 **프로파일 우도** {r ≥ 0 : min_φ (v − r·u_φ)ᵀΣ⁻¹(v − r·u_φ) ≤ χ²₁(0.95) = 3.84} 로 구한다. 비대칭이고 하한이 0 일 수 있다. `{key}_se` 는 반경 방향 SE √(ûᵀΣû) 이다.

정상 bar 몬테카를로 (`test_wald_calibration_normal_bars`, n=1000, HAC lag 5):

| 지수 | Wald 확정 (명목 0.27%) | Wald 약한 신호 (명목 4.28%) | 기존 ‖v‖/SE >3 | 기존 2<‖v‖/SE≤3 | 라벨 확정 (실무 하한 포함) | 라벨 약한 신호 |
|---|---|---|---|---|---|---|
| Tilt | 0.30% | 5.10% | 1.90% | 13.20% | 0.00% | 0.00% |
| Bow | 0.50% | 4.50% | 1.40% | 13.10% | 0.00% | 0.00% |
| Zigzag | 0.30% | 5.60% | 1.10% | 14.20% | 0.00% | 0.00% |
| Parity | 0.30% | 4.50% | 1.40% | 14.70% | 0.00% | 0.00% |

Wald 는 명목값 근처이고 HAC 의 소표본 효과로 약간 자유롭다(binomial SD: 0.16%p, 0.64%p). 기존 규칙은 Rayleigh 이론값대로 약 5배, 3배 오검출했다. 실무 하한(2.5 µm/100층, 1.5 µm)까지 적용하면 정상 bar 에서는 라벨이 하나도 붙지 않는다.

**HAC 를 쓰는 이유 (`test_hac_off_label_table`, 몬테카를로 케이스당 100개, 크기형은 Wald, 생성기 0.3.0)**: 장주기 잔차가 있으면 iid SE 가 유의성을 부풀린다.

| 진짜 케이스 | 유의성만 오검출 iid | 유의성만 오검출 HAC | 확정 라벨 오검출 HAC |
|---|---|---|---|
| normal | 1% (scale 1) | 3% | 1% |
| zigzag (짝−홀 차 선형 변화) | 1% | 3% | 1% |
| parity (상수 짝−홀 차) | 1% | 3% | 1% |
| periodic 31.4층 | 0% | 2% | 1% |
| periodic 80층 | **9% (bow)** | 2% (bow 0) | 1% |
| periodic 150층 | **48% (tilt)** | 2% (tilt 0) | 1% |
| tilt / bow / waist / barrel / twist | 0–2% | 1–3% | 0–1% |

(Wald 도입 전에는 크기형 t 를 χ(2) 가 아니라 t 로 보정했기 때문에 iid 80층이 36% 로 보였다. 그 중 보정 오류 몫을 빼면 9% 다.)

이 합성 조건(주기 31.4층, 홀짝 교대)에서는 iid 도 유의성을 부풀리지 않았다. 교대 성분은 잔차가 음의 자기상관이고, 짧은 주기 사인은 RSS 를 키우기 때문이다. 다만 롤러 둘레가 크거나 웹 드리프트처럼 주기가 80층 이상인 성분이 있으면 iid 는 tilt/bow 를 거짓 유의로 만든다. 확정 라벨은 실무 하한이 이중 안전장치 역할을 한다.

### 4.2 라벨 규칙
tilt/bow/twist/waist/barrel 은 **통계적 유의성(|t| > t_min = 3)** 과 **실무 하한**(합성 최소 진폭의 절반)을 **둘 다** 만족할 때 붙인다. waist/barrel 은 하한 없이 유의성과 부호만으로 판정한다.

| 라벨 | 조건 | 실무 하한 | 근거 (합성 범위) |
|---|---|---|---|
| tilt | Wald 등가 t > 3 (W > 11.83) 이고 tilt × 100 ≥ 하한 | 2.5 µm/100층 | 5–20 |
| bow | Wald 등가 t > 3 (W > 11.83) 이고 bow_um ≥ 하한 | 1.5 µm | 3–8 |
| waist / barrel | scale_profile 의 t < −3 → waist, t > +3 → barrel | 0 (없음) | 20–50. 층별 s 잡음 ~106 ppm(σ=1.5 µm, a=5000) → 600층 SE ≈ 14.5 ppm → 유의 진폭 ≈ 44 ppm |
| twist | \|t\| > 3 이고 \|twist\| ≥ 하한 | 0.25 µrad/층 | 0.5–2 |
| zigzag | Wald 등가 t > 3 이고 zigzag ≥ 하한 | 0.15 µm/100층 | 짝−홀 차가 −span/2 → +span/2 로 선형 변화, span 2–5 µm (0.33–0.83 µm/100층) |
| periodic | period_amp ≥ 1.5 µm 이고 power_ratio ≥ 0.2 | — | 3 µm, 31.4층 |

**2단계 판정**: 위 조건(|t| > 3 + 실무 하한)을 만족하면 **확정**(`shape_kinds`)이다. 실무 하한은 만족하지만 2 < |t| ≤ 3 이면 **약한 신호**(`weak_kinds`)다. 약한 신호는 표시만 하고 라벨·BSI·리본 타일 색에는 넣지 않는다. bar 하나에서 판정하는 항목이 5개 이상이라, |t| > 2 하나로 확정하면 정상 bar 전체의 오검출률이 판정 수만큼 커진다(하한이 없을 때 최대 약 20%).
UI 표시: ② 카드에서 확정은 색, 약한 신호는 빗금 + "약한 신호" 툴팁, 그 외는 회색이다. ③ 리본은 t 통계가 있는 지수(Tilt·Bow·Scale·Twist)일 때 확정만 타일 색에 반영하고, 약한 신호는 타일 모서리에 점으로 표시한다.

확정 라벨이 없으면 `normal`, 하나면 그 이름, 둘 이상이면 `mixed`(`shape_kinds` 에 목록)로 둔다. BSI 의 scale 항은 `bsi.scale_ref_ppm` = 30 ppm 으로 정규화한다.

### 4.3 합성 데이터 성능 (seed 20261029, 생성기 0.3.0, HAC SE, `test_scale_significance`)
scale 을 뺀 라벨은 240/240 이 정답과 일치한다(zigzag 포함; 생성기 성분 parity 는 v0.3.6 부터 형상 유형이 아니므로 정답에서도 뺀다). waist/barrel 은 아래와 같다(t_min=3 이 채택값, 나머지 열은 참고). waist 20–30 ppm 에는 manifest `waist_episodes` 의 에피소드 bar 10개(현재 EQ03 bar 46–55)가 포함되어 있다.

| 구간 | n | \|t\|>2.0 | \|t\|>2.5 | \|t\|>3.0 |
|---|---|---|---|---|
| waist 20–30 ppm | 11 | 27% | 9% | 9% |
| waist 30–40 ppm | 3 | 100% | 67% | 67% |
| waist 40–50 ppm | 7 | 100% | 71% | 71% |
| barrel 20–30 ppm | 1 | 0% | 0% | 0% |
| barrel 30–40 ppm | 2 | 100% | 0% | 0% |
| barrel 40–50 ppm | 7 | 100% | 86% | 43% |
| 정상(waist/barrel 없음) 오검출 | 209 | 4% | 1% | 0% |

정상 bar 107개 중 확정 라벨이 하나라도 붙는 비율은 0%, 약한 신호는 3.7% 이다.

구간별 n 이 작아서 비율의 불확도가 크다(±20%p 수준). 이 데이터 조건(σ=1.5 µm, a=5000 µm, 600층)에서 50 ppm 미만의 호리병은 bar 1개만으로는 안정적으로 판정하기 어렵다. 같은 롤·epoch 의 bar 들을 모아서 보는 것이 필요하다(6절: 에피소드 bar 46–55 단일 확정 1/10 → 풀링 −17.5 ppm, t = −4.0).

**실형식 합성(`gen_stacker_like.py`, `test_stacker_like`)**: 설계 −1100 µm 대비 실제 −1097 / (−1100, +1.5) / (−1103, −1) µm 인 bar 의 Parity offset error 가 축별 ±0.35 µm 안에서 복원되고, 짝수층만 12 µm/100층 기울어진 bar 는 `even__tilt` 확정·`odd__tilt` 비확정·`diff__kinds = tilt` 로 드러난다.

## 5. Epoch 분할 (`reference.detect_epochs`, `equipment_epochs`, `label_product`)

| 항목 | 정의 |
|---|---|
| 신호 | 적층 순 B_i(n) = R0_i(n) (정규 모서리 4점 × 2축 = 8채널) |
| 계단 통계 | ΔB_i(n) = median(B_i[n..n+4]) − median(B_i[n−5..n−1]). 양 끝에서는 창을 가능한 만큼 줄이되 양쪽이 각각 ≥3 bar 일 때만 계산 |
| 후보 | \|ΔB_i(n)\| > 50 µm 인 채널이 ≥ 2 |
| 국소 최대 | 중앙값 창 때문에 깨끗한 계단 주변 ±2 bar 에서 ΔB 가 평평하므로, 연속 후보 구간마다 **두 구간 L1 비용(각 구간 중앙값 기준 절대편차 합)이 최소인 분할점** 하나를 고른다 |
| 검출 단위 | (설비, 모델) 시계열마다 위 판정. 시각이 있으면 세그먼트 시작 시각 순, 없으면 bar 번호 순. NG·지수 계산 불가 세그먼트 제외 |
| 경계 구간 | 검출마다 [그 모델의 이전 epoch 마지막 bar 끝 시각, 새 epoch 첫 bar 시작 시각] — 재조정은 이 구간 안에서 일어났다 |
| 병합 | `maintenance.csv`(date 또는 bar_after)를 우선 사용, 허용 범위 안의 검출은 확인(confirmed). 같은 설비의 여러 모델 검출이 24 h(`loader.json` epoch_merge_hours, 시각 없으면 ±2 bar) 안이면 하나의 경계로 병합하고 구간은 교집합(겹치지 않으면 합집합) |
| 모델별 적용 (`reference.label_product`) | 근거 `evidence`: **detected** = 그 모델에서 검출(자기 첫 새 bar 부터 새 epoch) · **maintenance** = 기록 시각 · **self** = 그 모델에서는 검출되지 않았지만 구간 앞뒤에 사용 가능한 bar 가 각 ≥3개이고, 앞 3개 + 구간 안 + 뒤 3개의 두 구간 L1 분할에서 계단이 `self_jump_um`(25 µm) 을 넘는 채널이 ≥2 → 그 분할점이 경계 · **propagated** = 그 외: 구간 중점 기준으로 나누고 구간에 걸치는 bar 에 `epoch_uncertain` |
| epoch 불확실 bar | 지수·리본 표시는 유지, R1 기준선·기준 층수(최빈값)·풀링에서 제외 (층수 불일치 검사는 받음) |
| R1 | (설비, 모델, epoch) 별 B 의 중앙값 (NG·불확실 제외). b_rel = B − R1 |

검증한 경우: 롤 경계 ≤10 µm 리셋은 검출하지 않음, 중심화하지 않은 tilt 20 µm/100층 bar(중앙값이 ~60 µm 이동)를 롤 중간과 롤 경계 직전에 넣어도 검출하지 않음, manifest `epoch_jumps` 의 bar(현재 EQ03 bar 31)는 검출됨.

## 6. 이동창 풀링 프로파일 (`barshape/pooling.py`, 설계서 5.2)

| 항목 | 정의 |
|---|---|
| 창 | 같은 (모델, epoch, roll) 구간 안에서 연속 k bar(기본 10), step 1. 구간이 k 보다 짧으면 그 구간 전체를 창 하나로 둔다(n_bars < k) |
| 제외 | NG 세그먼트, 층수 불일치 bar(z 길이가 달라 평균 불가), epoch 불확실 bar, 지수 계산 불가 세그먼트 (`in_pooling`) |
| 평균 프로파일 | 각 bar 의 t_x, t_y, s_x, s_y, θ, γ 를 공통 정수 층 격자에 선형 보간한 뒤 층별 평균 |
| 지수 | 평균 프로파일에 단일 bar 와 같은 식(3절)을 적용한다: `scale_profile`(ppm), `tilt`(µm/100층), `bow`(µm), `twist`(µrad/층). SE 는 HAC, 95% CI, tier(확정 \|t\|>3 / 약한 2<\|t\|≤3) |
| 성질 | 2차·1차 적합이 선형이므로 풀링 계수 = 개별 bar 계수의 평균이다. SE 는 약 1/√k 로 줄어 k=10 이면 scale SE 는 약 4.5 ppm 이다. c(z) 기반 지수는 벡터 평균이라 방향이 다른 tilt 는 서로 상쇄된다(평균 형상을 나타냄) |

합성 검증(`test_pooled_*`, 생성기 0.3.0): manifest `waist_episodes` 의 에피소드(현재 EQ03 bar 46–55, 20–30 ppm, 정답 평균 −25.0)는 단일 bar 로 확정 1/10 이었다. 풀링(k=10)하면 **−17.5 ppm, 95% CI −26.1…−8.9, t = −4.0 → 확정**이다. 추정값이 정답보다 낮은 것은 이 10개 bar 의 잡음 실현값이다(풀링 값 = 개별 bar 추정의 평균). waist/barrel 이 없는 창 71개의 확정률은 0% 였다.

## 7. Reference 불변성 (설계서 4.5) — 테스트 `test_invariant_under_camera_offsets`

`indices.REFERENCE_INVARIANT` 에 속한 지수는 두 경우 모두 값이 같아야 한다. (1) FP 에 모서리별 임의 상수(±500 µm)를 더했을 때: 상대 1e-9 이내. (2) 기준을 R0 → R0' 로 바꾸고 임의 상수를 더 얹었을 때: 상대 1e-6 이내, overlap/union 은 2e-3 이내(상수의 비강체 성분이 사각형 모양을 미세하게 바꾸기 때문). `residual_rms_um` 은 기준에 따라 달라지므로 같은 설비·epoch 안에서만 비교한다.

**관측 불가능한 양**: 회전 θ·배율 s·anisotropy (s_x−s_y)·전단 γ 의 **평균 수준**은 d_i = FP_i − R0_i 에서 R0 가 모서리별 임의 상수이므로, R0 에 남은 카메라 오프셋 C 의 비강체 성분이 그대로 평균값이 된다. 즉 R0 선택에 따라 정해지는 임의 상수이고 캘리브레이션(C_i 의 설계 좌표) 없이는 관측 불가능하다. (R0 = 중앙값일 때 tilt bar 에서 수십 ppm 이 나오던 현상이 이것이다.) 따라서 평균은 지수로 내지 않고 null 로 반환하며, z 에 대한 기울기·곡률(R0·C 에 불변)만 지수로 쓴다. 테스트 `test_mean_levels_unobservable_and_shape_terms_invariant` (manifest `acceptance_bars` 의 tilt+waist bar — 현재 EQ03 Bar 44, 상수 오프셋·R0/R0′).
