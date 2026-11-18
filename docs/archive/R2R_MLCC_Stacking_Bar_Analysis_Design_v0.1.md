# R2R MLCC 적층 설비 — 피듀셜 마크 기반 Bar 3D 형상 분석 · 원인계 추론 · 디지털 트윈 시스템
## 전체 설계 초안 (Master Design Draft) v0.1

| 항목 | 내용 |
|---|---|
| 문서 버전 | v0.1 (전체 초안 — 방향 합의용) |
| 작성일 | 2026-10-29 |
| 문서 성격 | 상위 설계서. 이후 각 단계(Phase)별 세부 설계서가 이 문서의 하위 문서로 파생됨 |
| 후속 문서(예정) | D1 데이터 스키마 설계서 / D2 형상 지수 정의서 / D3 분석 엔진 설계서 / D4 3D·UI 설계서 / D5 백엔드·DB 설계서 / D6 실시간 모니터링·알람 설계서 / D7 디지털 트윈 설계서 |
| 표기 규칙 | `[확인필요]` = 설비 Spec 확인 후 확정, `[가설]` = 물리적 추론, `[결정필요]` = 사용자와 합의 필요 |

---

## 0. 문서 구성 안내

이 문서는 다음 질문에 순서대로 답하도록 구성했다.

1. **무엇을 측정하고 있는가** — 피듀셜 마크 4점 × 층(layer) × bar × roll × 설비 (2장, 3장)
2. **"육면체가 아닌 모양"을 어떻게 숫자로 만들 것인가** — 형상 지수(shape index) 체계 (4장)
3. **롤 내 / 롤 간 / 설비 간 편차를 어떻게 비교할 것인가** — 통계·ML 분석 방법 (5장)
4. **왜 그런 모양이 나오는가** — R2R 물리에 기반한 원인 가설과 추가로 수집해야 할 설비 파라미터 (6장)
5. **어떻게 시스템으로 만들 것인가** — Frontend/Backend/DB/실시간 아키텍처 (7장)
6. **초보 사용자도 3D·2D·애니메이션으로 이해하게 하려면** — UI/UX 설계 (8장)
7. **단계별로 어떻게 진행할 것인가** — 로드맵과 세부 설계서 목록 (9장)
8. **지금 확인이 필요한 Spec은 무엇인가** — 질문 목록 (10장)

---

## 1. 배경과 목표

### 1.1 문제 정의

- 설비: Stepper(간헐 이송)형 Roll-to-Roll. PET 캐리어 필름 위에 세라믹 그린시트가 캐스팅·인쇄되어 있고, 한 열(1열)로 사각형 패턴이 배열됨.
- 각 사각형 패턴의 네 모서리 근처에 피듀셜 마크(fiducial mark) 4개. 패턴이 정지 위치에 오면 카메라가 4개 마크의 (x, y) 위치를 인식·저장.
- 상금형(고압 + 진공 + 약간의 열)이 패턴을 PET에서 박리하여 적층 테이블에 적층 → N층 적층물 = **bar**.
- 저장된 피듀셜 좌표를 층 순서대로 z방향으로 쌓아 3D 재구성하면 이상적으로는 직육면체여야 하지만, 실제로는 **경사(tilt)**, **호리병(bulge/waist)**, **지그재그(zigzag)**, 비틀림(twist) 등 다양한 형상이 나타남.

### 1.2 목표

| 구분 | 목표 |
|---|---|
| 분석 목표 1 | bar의 3D 형상을 **정량 지수**로 평가하는 체계 확립 (층 단위 → bar 단위 → 롤 단위 → 설비 단위) |
| 분석 목표 2 | 한 롤 내 bar 간 변화(롤 시작↔끝), 설비 내 롤 간 변화, 설비 간 편차의 통계적 분석 |
| 분석 목표 3 | 형상 이상의 **원인계(causal factors)** 를 R2R 물리와 설비 파라미터로 연결 |
| 시스템 목표 1 | Web 기반 2D/3D 직관적 분석 시스템 (파일 로드 → 추후 DB 연동) |
| 시스템 목표 2 | 실시간 모니터링·이상 감지·알람 (생산 현장 사용자 대상) |
| 시스템 목표 3 | 디지털 트윈 기반 시뮬레이션(what-if) 및 공정 이상 감지 |

### 1.3 범위 밖 (현 단계)

- 소성(sintering) 이후의 치수 변화, 전기 특성과의 상관 — 추후 확장 항목.
- 비전 알고리즘 자체(마크 검출) — 카메라가 출력한 좌표를 입력으로 받는 것을 전제.

---

## 2. 공정·물리 배경 (분석의 전제가 되는 지식)

### 2.1 MLCC 적층 공정 개요

MLCC 제조는 성형(캐스팅) → 인쇄 → 절단 → 분리(박리) → 적층 → 가압의 순서로 진행된다. 성형 공정에서 세라믹 슬러리가 연속 PET 필름 위에 수 ~ 수십 µm 두께로 도포되고, 인쇄 공정에서 내부전극 패턴이 인쇄되며, 절단된 그린시트가 PET에서 분리되어 소정 층수로 적층된 뒤 가압된다 ([US7861759 Lamination unit of ceramic green sheets](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7861759)). 최근 MLCC는 소형·고용량화로 층수가 수백~1000층 가까이 증가했고, 적층 높이가 계속 변하기 때문에 정렬 카메라는 텔레센트릭 렌즈 + 동적 포커스(액체 렌즈)로 ΔX, ΔY, Δθ를 안정적으로 검출해야 한다 ([Basler — MLCC stacking alignment use case](https://www.baslerweb.com/ja-jp/use-cases/mlcc-stacking-alignment/)).

> **분석 시 함의**: 카메라가 보는 "피듀셜 위치"는 (a) 필름 위 패턴의 실제 위치 + (b) 필름의 변형 + (c) 카메라/조명/포커스 변동(측정 오차)의 합이다. 적층 높이에 따른 포커스 변화가 측정값에 체계적 편향(배율 변화)을 줄 수 있다 — **4장의 "scale 지수"는 실제 변형과 광학 배율 변동을 구별해야 한다.** `[확인필요]` 카메라가 적층 테이블 위(적층 후)를 보는지, PET 위(박리 전)를 보는지.

적층기 설계 관점에서는, 캐리어 필름 위의 시트를 진공 홀더로 이송하고, 공기 박리(air knife) 등으로 시트 변형 없이 캐리어를 제거하며, 핀/비전 정렬 후 스택 상면 높이를 일정하게 유지하는 것이 정렬 정밀도의 핵심이다 ([US5876549 Method and apparatus for stacking sheets supported by carriers](https://patents.google.com/patent/US5876549), [US5783026](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5783026)).

### 2.2 Stepper형 R2R 이송의 역학

연속 R2R과 달리 Stepper형은 **가속–정속–감속–정지–settle** 사이클을 반복한다. 각 사이클에서:

- **종방향(MD, 이송방향) 위치 오차** = 인덱스 모터 위치 오차 + 웹 장력 변화에 의한 탄성 신장 변화 + 롤러–웹 슬립.
  - 스팬 길이 L, 단면적 A, 탄성계수 E일 때 장력 T 변화 ΔT는 ΔL = L·ΔT/(E·A) 만큼의 길이 변화를 만든다. PET(두께 수십 µm, 폭 수백 mm)에서는 수 N의 장력 변동으로도 수십 µm 오차가 발생 가능 `[가설, 수치 확인필요]`.
- **횡방향(CD) 위치 오차** = 웹의 사행(lateral motion) + 롤러 정렬 오차.
- 정지 후 settle 시간이 부족하면 잔류 진동/장력 과도 상태에서 촬영·박리가 이루어져 층별 오차가 교대로 부호가 바뀌는 **지그재그**가 생길 수 있다 `[가설]`.

간헐 이송 설비에서 캐리지·롤러의 관성 때문에 인덱스 속도가 낮아도 레지스터 정밀도가 떨어지는 문제와, 각 이송 스텝의 웹 길이를 일정하게 유지해 장력 변동을 억제해야 한다는 점이 특허 문헌에서 반복적으로 지적된다 ([US2002/0148876](https://patents.justia.com/patent/20020148876), [EP0226166B1](https://patents.google.com/patent/EP0226166B1/en)). 연속 R2R에서도 레지스터 오차(RE)의 주원인은 웹 장력과 웹 속도의 변동이다 ([Wang & Jin, STILC for R2R overlay registration, arXiv 2503.08835](https://arxiv.org/html/2503.08835v1)).

### 2.3 PET 캐리어 필름의 치수 안정성

PET는 열팽창계수가 크고, 습도에 따른 흡습 팽창이 있으며, 중온에서 이방성 수축이 발생하여 고정밀 레지스터에 불리하다 ([US7650839 Method for registering patterns on a web](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7650839)). 폴리에스터 기판의 치수는 장력·온도·습도의 영향을 받으며 점탄성(creep), 열·흡습 팽창, 수축, 이방성이 복합적으로 작용한다 ([Jones, "Dimensional stability of substrates for printed electronics", IWEB 2015](https://shareok.org/handle/11244/322028)). 배향 PET 필름의 creep과 열수축을 동시에 기술하는 마이크로역학 모델도 보고되어 있다 ([Poluektov et al., J. Appl. Polym. Sci. 2016, doi:10.1002/app.43384](https://zendy.io/title/10.1002/app.43384)). R2R 공정에서 기판 치수 변화는 **첫 번째 공정 단계에서 집중적으로** 발생하며, 동일 온도·장력에서 사전 열처리를 하면 MD 신장이 1400 µm → 8 µm 수준으로 줄었다는 실험 결과가 있다 ([Accuracy control for roll and sheet processed printed electronics, Int J Adv Manuf Technol 2022](https://link.springer.com/10.1007/s00170-022-08717-z), [research.fi 요약](https://research.fi/en/results/publication/0389192022)). 드라이어 내 온도 분포 불균일은 PET의 탄성계수·열팽창 변화를 통해 주름(wrinkle)과 횡방향 변위를 유발한다 ([Polymers 2023, Web Wrinkle Defects due to Temperature Profile in R2R](https://doaj.org/article/13ec97d6c9dd40e99b33273d239c4d45)).

> **분석 시 함의**
> - 롤 시작(외경, 큰 반경)과 롤 끝(내경, 작은 반경)에서는 권취 시 잔류응력·장력 이력이 다르므로 **롤 위치(남은 반경)에 따른 scale 드리프트**가 예상된다 → "롤 시작 vs 끝" 비교의 1차 가설.
> - 상금형의 열(박리 보조)은 PET와 그린시트의 국부 열팽창·creep을 유발 → **층 단위 scale 변화**와 연결.
> - 온습도 로그가 없으면 롤 간·일 간 차이를 설비 요인과 분리할 수 없다 (6.2장 파라미터 목록 참조).

### 2.4 웹 횡방향 동역학(Shelton 모델)과 레지스터 오차

Shelton은 두 롤러 사이의 웹을 장력을 받는 빔(beam)으로 가정하여 롤러의 평행·정렬 오차가 있을 때의 웹 사행 동적 모델을 유도했다 ([Kang, Ahn, Lee, Shin — R2R e-printing CD register dynamic analysis, J. KSDT 2010](https://koreascience.or.kr/article/JAKO201031263125351.pdf)). 횡방향 레지스터 오차는 Shelton 사행 모델로, 종방향 레지스터 오차는 검사체적 내 소재 이송량(시정수 L/v)으로 모델링되며, 롤 위상·횡방향 위치의 계단 변화에 대한 응답이 시뮬레이션되어 있다 ([강현규·이재민·신기현, R2R 시스템의 2-D 레지스터 에러 모델링, 한국정밀공학회 2008](https://koreascience.kr/article/CFKO200804748559318.pdf)). 스팬 내부 임의 위치의 횡방향 위치·기울기까지 주는 공간 의존 전달함수도 제안되었다 ([Pagilla et al., Spatially Dependent Transfer Functions for Web Lateral Dynamics](https://par.nsf.gov/servlets/purl/10111001)). 슬립이 적을 때 웹 횡방향 편향은 닫힌 형태 해로 예측 가능하다 ([J. Mech. Mater. Struct. 2021, lateral deflections of webs in R2R process machines](https://msp.org/jomms/2021/16-5/p01.xhtml)). 가변 장력이 횡방향 운동에 미치는 되먹임 효과까지 포함한 다층 모델은 Brandenburg가 정리했다 ([J. Print Media Technol. Res. 13(3) 2024](https://jpmtr.org/jpmtr_13(2024)3_web_2410.pdf)).

> **분석 시 함의**: 롤러 정렬 오차·편심은 **웹 이송 길이에 대해 주기적**인 오차를 만든다. 층 번호(= 이송 스텝 수 × 피치)를 웹 길이로 환산해 **스펙트럼 분석**을 하면 특정 롤러 둘레와 일치하는 주기 성분으로 **어느 롤러가 원인인지** 지목할 수 있다 (6.3장).

### 2.5 박리(상금형 고압 + 진공 + 열) 역학

- 박리는 접착 계면의 에너지 해방률(G)이 임계값을 넘을 때 진행되며, 박리각·속도·온도에 의존한다. 상금형의 압력·진공 분포가 금형 면내에서 불균일하면 시트가 **면내 전단/신장**을 받아 4개 모서리가 서로 다르게 이동 → 층 단위 **shear(비직교)·scale 이상**으로 나타난다 `[가설]`.
- 박리 직후 그린시트는 PET 구속에서 풀려 탄성 복원(spring-back)을 하므로, PET 위에서 측정한 좌표와 적층 후 실제 위치가 다를 수 있다 → 측정 시점 `[확인필요]`.

### 2.6 적층 테이블·카메라 측정계

- 적층 테이블 XY(θ) 서보의 지령 vs 피드백 잔차, 백래시, 반복 정밀도는 **층별 랜덤 오차·지그재그**의 직접 원인 후보.
- 카메라 캘리브레이션(픽셀→mm 배율, 렌즈 왜곡), 조명 변화, 적층 높이에 따른 포커스/배율 변화는 **측정계 오차**로 실제 형상 오차와 분리해서 다뤄야 한다 (Gauge R&R 개념, 5.3장).

---

## 3. 데이터 모델

### 3.1 측정 데이터의 계층 구조

```
Equipment (설비 ID)
 └─ Roll (롤 ID, PET lot, 장착 일시, 초기 외경)
     └─ Bar (bar 순번 = 롤 내 위치, 시작/종료 시각)
         └─ Layer k = 1..N (층 순번)
             └─ Fiducial i = 1..4  : (x_ki, y_ki) [mm 또는 px], 타임스탬프, 카메라 ID
```

- 한 층의 관측값은 4점 × 2 = **8차원 벡터**. bar 하나는 N × 8 행렬. 롤 하나는 (bar 수) × N × 8 텐서.
- 좌표계: 카메라 좌표계(픽셀) → 설비 기계 좌표계(mm). **원점·축 정의를 문서로 고정** `[결정필요]` (예: 설계상 패턴 중심을 원점, MD = +x, CD = +y).

### 3.2 파일 기반 입력 스키마 (Phase 1)

CSV/Parquet 1행 = 1층 관측. 최소 필수 컬럼과 권장 컬럼:

| 컬럼 | 필수 | 설명 |
|---|---|---|
| equip_id | ● | 설비 식별자 |
| roll_id | ● | 롤 식별자 |
| bar_id | ● | 롤 내 bar 순번(정수) 또는 bar 식별자 |
| layer_idx | ● | 층 순번 (1부터, 적층 순서) |
| ts | ● | 촬영/적층 타임스탬프 (ms 해상도 권장) |
| fid1_x, fid1_y, …, fid4_x, fid4_y | ● | 피듀셜 4점 좌표 (mm). 마크 번호 ↔ 모서리(좌상/우상/우하/좌하) 매핑 고정 |
| unit | ○ | 'mm' 또는 'px' + 배율 |
| cam_id | ○ | 카메라 식별 (복수 카메라일 때 필수) |
| web_pos | ○ | 롤 시작부터 소비된 웹 길이(mm) 또는 남은 외경 |
| nominal_x1..y4 | ○ | 설계 기준 좌표 (없으면 시스템이 1층 또는 평균으로 대체) |
| 공정 파라미터들 | ○ | 6.2장 목록 — 있는 만큼 조인 |

> 데이터 양 추정: 층당 1행, bar당 N행(수백~1000), 롤당 bar 수십~수백 → 롤당 수십만 행, 설비×롤 누적 시 수천만 행. **Parquet + DuckDB(파일 단계) → TimescaleDB/PostgreSQL(DB 단계)** 로 가는 것이 현실적 (7장).

### 3.3 파생 데이터(시스템이 계산해 저장)

- `layer_features`: 층별 정렬 분해 파라미터(4.2) — 층당 ~10개 값.
- `bar_features`: bar별 형상 지수(4.3~4.4) — bar당 ~30개 값.
- `roll_summary`, `equip_summary`: 롤·설비 단위 통계.
- `alarms`: 이상 감지 이벤트(시각, 대상, 지표, 기여도, 상태).

---

## 4. Bar 형상 정량화 — 지수(Index) 체계

### 4.1 설계 원칙

1. **계층적**: 층(layer) → 기둥(corner column) → bar → 롤 → 설비 순으로 집계 가능해야 한다.
2. **분해 가능(decomposable)**: 하나의 "나쁨"이 아니라 **평행이동 / 회전 / 배율 / 전단(비직교) / 잔차**로 분해해야 원인계와 연결된다. 반도체 오버레이 제어에서 사용하는 선형 오버레이 모델은 X·Y 평행이동, X·Y 기판 팽창(배율), 기판 회전, 직교성, 필드 배율·비대칭 배율·필드 회전·비대칭 회전 등 10개 파라미터로 오차를 표현한다 ([US10261426 Optimization method for overlay error compensation](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10261426)); 그리드 항(배율·회전·스큐)과 필드 항(국부 회전·스큐·평행이동·배율)으로 나누는 체계도 동일 계열이다 ([US5877861 Method for overlay control system](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5877861)). 우리 문제에서는 층당 4점(8 관측)이므로 **6-파라미터 아핀 모델이 최대 적정 자유도**이며(잔차 자유도 2), 잔차가 비선형 변형(휨·국부 변형)과 측정 잡음을 담는다.
3. **물리적 해석 가능**: 각 지수는 "µm", "µrad", "ppm"처럼 현장에서 바로 읽히는 단위를 가진다.
4. **기준(reference) 선택이 명시적**: 비교 기준은 (a) 설계 nominal, (b) 1층, (c) bar 평균 층, (d) 설비 golden bar 중 하나. 기본값은 **(c) bar 평균**(형상 평가) + **(a) nominal**(절대 위치 평가) 두 가지를 동시에 계산 `[결정필요]`.

### 4.2 층(Layer) 단위 — 정렬 분해 파라미터

층 k의 4점 P_k = {(x_ki, y_ki)}, 기준 4점 P_ref. 최소자승으로 아핀 변환 P_k ≈ A·P_ref + t 를 풀면:

| 파라미터 | 기호 | 단위 | 의미 | 원인계 힌트 |
|---|---|---|---|---|
| 평행이동 | t_x, t_y | µm | 층 중심 위치 오차 | 인덱스 위치, 사행, 테이블 서보 |
| 회전 | θ | µrad | 층의 면내 회전 | 웹 사행 각, 테이블 θ축, 롤러 정렬 |
| 배율 | s_x, s_y | ppm | MD/CD 신장·수축 | 장력, 온도, 습도, 광학 배율 |
| 전단(비직교) | γ | µrad | 사각형이 마름모로 | 상금형 압력 비대칭, 비틀림 장력 |
| 잔차 | r_rms, r_max | µm | 아핀으로 설명 안 되는 변형 + 측정 잡음 | 비전 오차, 국부 변형 |

- 아핀 외에 **유사변환(similarity: t, θ, 등방 s)** 과 **강체변환(rigid: t, θ)** 도 함께 적합하여, 각 단계에서 잔차가 얼마나 줄어드는지(설명력)를 본다 — 이것이 "이 층은 주로 회전 때문인가, 신장 때문인가"에 대한 답이다.
- 2D 형상 비교의 표준인 Procrustes 분석(평행이동·회전·배율 제거 후 잔차 제곱합으로 형상 차이를 정의)이 바로 이 틀이며 ([Steps in Procrustes analysis (R)](https://rstudio-pubs-static.s3.amazonaws.com/222019_a2c617e90530422285420091c090d415.html), [metricgate — Procrustes rotation](https://metricgate.com/docs/procrustes-rotation-analysis/)), 측정 오차가 큰 landmark 데이터에서는 단순 Procrustes가 추론을 왜곡할 수 있어 오차 모델을 고려해야 한다 ([Size and Shape Analysis of Error-Prone Shape Data, JASA 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4456951)). 이상치(마크 오검출)에 강건한 L1/L∞ 정렬도 대안이다 ([Larsen & Eiriksson, Robust and Resistant 2D Shape Alignment, DTU 2001](https://core.ac.uk/download/13700937.pdf)).
- 추가 층 지수: 4점 다각형 **면적 A_k**, 대각선 길이 d13, d24, 대각선 비 d13/d24, 변 길이 4개 — 사용자가 제안한 "층 면적" 지표는 s_x·s_y의 거친 요약이므로 포함하되 분해 파라미터를 주 지표로 둔다.

### 4.3 Bar 단위 — 층 방향(z) 프로파일 지수

층 파라미터를 z(층 순번 또는 누적 두께)에 대한 함수로 보고, 각 프로파일을 **추세(1차) + 곡률(2차) + 주기 + 교대 + 랜덤** 으로 분해한다.

#### 4.3.1 중심 궤적(centroid trajectory) 기반

| 지수 | 정의 | 포착하는 형상 |
|---|---|---|
| **Tilt** (경사) | c(z) = (t_x(z), t_y(z))를 z에 선형회귀 → 기울기 벡터 (dx/dz, dy/dz), 크기·방향각 | 경사진 육면체(평행사변형 단면) |
| **Bow** (휨) | 2차 다항 적합의 2차 계수, 또는 선형 추세 제거 후 최대 편차 | 바나나/활 모양 |
| **Zigzag index** | 층간 차분 Δc_k = c_k − c_{k−1} 의 부호 교대율 (sign-change rate), lag-1 자기상관(음수일수록 지그재그), 나이퀴스트 주파수 파워 비율 | 홀수/짝수 층 교대 오프셋 |
| **Periodicity** | 추세 제거 후 FFT/Lomb-Scargle의 지배 주파수와 파워 — 웹 길이 단위로 환산 | 롤러 편심, 반복 기구 오차 |
| **Random walk / drift** | Allan 분산 또는 CUSUM 최대값 — 백색잡음(측정) vs 랜덤워크(누적 드리프트) 구분 | 누적 오차 vs 랜덤 |
| **Envelope** | 추세·주기 제거 후 잔차의 RMS, p99 | 랜덤 층 오차 크기 |

#### 4.3.2 배율·회전 프로파일 기반 ("호리병"은 여기서 잡힌다)

| 지수 | 정의 | 포착하는 형상 |
|---|---|---|
| **Scale profile shape** | s_x(z), s_y(z)의 2차 적합. 중간층에서 배율 최소(또는 최대)이면 **호리병(waist) / 배불뚝(barrel)** | 호리병, 배럴 |
| **Scale drift** | s(z)의 선형 기울기 (ppm/층) | 피라미드/사다리꼴 |
| **Twist** | θ(z)의 선형 기울기 (µrad/층) | 비틀린 기둥 |
| **Anisotropy** | s_x − s_y 의 평균·추세 | MD/CD 비대칭 신장(장력 방향성) |

#### 4.3.3 기둥(corner column) 기반 — 3D 직접 지수

각 모서리 i의 점열 {(x_ki, y_ki, z_k)} 는 3D 폴리라인(기둥)이다.

| 지수 | 정의 |
|---|---|
| Column straightness | 각 기둥에 3D 직선 적합 후 RMS/최대 거리 (ISO 12780 직진도 개념) |
| Column tilt | 각 기둥 적합 직선의 z축 대비 각도 — 4개 기둥 간 차이가 크면 전단/비틀림 |
| Face flatness | 인접 두 기둥으로 만드는 측면(4면)에 평면 적합 → 평면도 |
| Edge-length consistency | 층별 변 길이의 z방향 변동계수 |

#### 4.3.4 부피·중첩 기반 — 제품 기능과 직결되는 지수

| 지수 | 정의 | 의미 |
|---|---|---|
| **Overlap ratio** | 모든 층 사각형의 **교집합 면적 / nominal 면적** | 전층에 공통으로 겹치는 유효 전극 영역 비율 — 용량·마진과 직결 |
| **Union-to-nominal** | 합집합 면적 / nominal 면적 | 바깥으로 튀어나간 정도 (절단 마진 소모) |
| **Convex-hull ratio** | 3D 볼록껍질 부피 / 이상 직육면체 부피 | 전체 형상이 직육면체에서 벗어난 정도 |
| **Inertia-tensor anisotropy** | 모든 모서리점 구름의 관성텐서 주축과 z축 각도, 고유값 비 | 전체 기울기·비대칭 요약 |

#### 4.3.5 함수형 데이터(FDA) 관점

프로파일 c(z), s(z), θ(z)를 "곡선 하나"로 다루어 B-spline/FPCA로 저차원 점수(score)로 요약하면, 수백 bar를 한 평면에 흩뿌려 **형상 군집**(경사형/호리병형/지그재그형)을 자동 분류할 수 있다. 다변량 함수형 자료를 FPCA로 축약해 Hotelling T²와 SPE로 모니터링하고 기여도 그래프로 원인 변수를 찾는 절차는 이미 정립되어 있다 ([Colosimo & Pacella 2010 / Capezza et al. 2020 — R funcharts vignette](https://mirror.las.iastate.edu/CRAN/web/packages/funcharts/vignettes/colosimo2010.html), [Statistical Process Monitoring based on Functional Data Analysis — review, arXiv 2510.25742](https://arxiv.org/pdf/2510.25742)).

### 4.4 복합 지수 — Bar Shape Index (BSI)

- **BSI-M (Mahalanobis)**: 정상(golden) bar 집합의 feature 벡터 평균·공분산을 기준으로 마할라노비스 거리. 통계적으로 정합적이고 T² 관리도와 호환.
- **BSI-W (가중합)**: 현장 해석용. 예) BSI = w1·|Tilt| + w2·|Bow| + w3·Zigzag + w4·(1−Overlap) … 가중치는 수율/후공정 불량과의 회귀로 결정 `[결정필요: 수율 데이터 연계 여부]`.
- **형상 유형 라벨(Shape class)**: 규칙 기반(지수 임계) 또는 FPCA-score 군집으로 {정상, 경사, 휨, 호리병, 배럴, 지그재그, 비틀림, 랜덤, 복합} 자동 부여 → UI의 아이콘/색으로 표시.

### 4.5 측정계 오차 분리

- 동일 층을 반복 촬영한 데이터(가능하면)로 **반복성(repeatability)** 을 추정 → 잔차 r_rms 중 측정 잡음 하한을 알 수 있다.
- 적층 높이 vs s_x, s_y 의 단조 상관이 **모든 설비·모든 롤에서 동일**하게 나타나면 광학 배율 효과로 의심 → 캘리브레이션 보정 항 도입.

---

## 5. 비교 분석 방법 — 롤 내 / 롤 간 / 설비 간

### 5.1 분석 절차 (공통 파이프라인)

```
원시 좌표 → (0) 정합성 검사·이상치 제거 → (1) 층 분해 파라미터 → (2) bar 지수 벡터
 → (3) 롤 내 추세 분석 → (4) 롤 간 분산 분해 → (5) 설비 간 비교·지문(fingerprint)
 → (6) 원인 변수 연결(6장) → (7) 관리도·알람 규칙 생성(실시간용)
```

### 5.2 롤 내(Within-roll) — "롤의 시작과 끝에서 어떻게 달라지는가"

- X축을 bar 순번이 아니라 **웹 소비 길이 또는 남은 롤 반경**으로 두고 각 bar 지수를 플롯 (롤 반경에 따른 장력·잔류응력 효과를 직접 본다).
- **추세 검정**: Mann–Kendall(비모수), 선형회귀 기울기와 신뢰구간.
- **변화점 탐지**: PELT/Binary segmentation (Python `ruptures`) — 롤 중간에서 갑자기 바뀌는 지점(접합, 장력 재설정, 온도 변화)을 자동 표시.
- **CUSUM / EWMA**: 서서히 드리프트하는 지수 포착.
- **층-bar 히트맵**: 행 = bar, 열 = 층, 색 = t_x (또는 s_x) → 롤 전체에서 "어느 층 구간에서, 어느 bar부터" 문제인지 한눈에.

### 5.3 롤 간(Between-roll) 및 설비 간(Between-equipment) — 분산 분해

- **Nested ANOVA / 혼합효과모형**: 지수 = 설비 효과 + 설비 내 롤 효과 + 롤 내 bar 효과 + 잔차. 각 수준의 분산 성분(variance component)과 ICC를 산출하면 **"편차의 몇 %가 설비 차이이고 몇 %가 롤(PET lot) 차이인가"** 에 수치로 답할 수 있다.
- **Gauge R&R 유사 설계**: 같은 롤(또는 같은 PET lot)을 여러 설비에서 돌린 데이터가 있으면 설비 효과와 재료 효과를 분리 가능 `[결정필요: 교차 실험 가능 여부]`.
- **설비 지문(fingerprint)**: bar 지수 벡터(또는 FPCA score)에 PCA → 설비별 군집; 주기 성분(4.3.1 Periodicity)의 주파수 세트는 설비 고유 지문이 된다.
- **다변량 관리도**: 정상 데이터로 PCA 모델을 학습하고 Hotelling T²(모델 내 변동)와 SPE/Q(모델 밖 변동)를 관리도로 추적, 이탈 시 기여도 플롯으로 원인 변수를 식별하는 MSPC-PCA 절차 ([Ferrer 2007/2014 기반 pca-tools 구현 설명](https://pypi.org/project/pca-tools), [Multivariate Process Control by PCA using T² and Q — TDS](https://towardsdatascience.com/?p=21925), [PCA·Hotelling T²·Box-Pierce 복합기준 제조 이상감지, ICACT 2024](https://pure.skku.edu/en/publications/multivariate-pca-based-composite-criteria-evaluation-method-for-a/)). 비선형·비정규 분포가 의심되면 ICA 기반 I² 통계량이 보완책이다 ([Slišković et al., Multivariate statistical process monitoring](https://www.bib.irb.hr/559661?rad=559661)).
- **비모수 비교**: Kruskal–Wallis + 사후검정(Dunn), 효과크기(Cliff's delta) — 설비 간 지수 분포 차이의 실질적 크기 제시.

### 5.4 ML 활용 지점 (Backend)

| 용도 | 방법 | 비고 |
|---|---|---|
| 형상 유형 자동 분류 | FPCA score + k-means/HDBSCAN, 또는 규칙 기반 → 라벨 축적 후 GBDT 분류 | 초기엔 비지도, 라벨 쌓이면 지도학습 |
| 이상 감지(bar/층) | PCA-T²/SPE, Isolation Forest, (LSTM-)Autoencoder 재구성 오차 | 시계열 7개 데이터셋 비교에서 PCA·Isolation Forest·VAE가 표준 비교군 ([Including Sparse Production Knowledge into VAEs, arXiv 2103.12998](https://arxiv.org/pdf/2103.12998)) |
| 원인 변수 중요도 | GBDT(LightGBM) + SHAP, 부분의존도 | 설비 파라미터 → 지수 회귀 |
| 인과 구조 | 지연 교차상관, Granger, PCMCI | 시계열 인과 탐색 |
| 예측 | bar 진행 중 다음 층 오차 예측 → 선제 알람 | 실시간 단계 |

---

## 6. 원인계(Causal Factors) 연결

### 6.1 증상 → 원인 가설 매트릭스 `[가설 — 데이터로 검증 대상]`

| 관측 형상 | 지수 서명(signature) | 1순위 가설 | 2순위 가설 | 검증에 필요한 변수 |
|---|---|---|---|---|
| 경사(tilt) 일정 방향 | Tilt 큼, Bow≈0, Zigzag 낮음 | 인덱스 피치의 체계적 오차(모터 1스텝당 고정 편차), 테이블 서보 오프셋 드리프트 | 카메라 좌표계 오프셋 드리프트(열) | 인덱스 모터 지령/피드백, 테이블 서보 잔차, 카메라 온도 |
| 휨(bow)/바나나 | Bow 큼 | 장력 과도 상태가 bar 적층 중 서서히 변함(롤 반경 변화, 댄서 거동) | 상금형 열에 의한 누적 온도 상승 | 장력, 댄서 위치, 롤 외경, 금형 온도 |
| 호리병/배럴 | Scale profile 2차 계수 ≠ 0 | 적층 초반·후반 온습도/장력 차이로 PET 신장 변화 | 적층 높이에 따른 광학 배율(측정계) | 온습도, 장력, 카메라 포커스 로그 |
| 지그재그 | Zigzag index 높음, 나이퀴스트 파워 | 테이블 서보 백래시/방향 의존 오차, 2개 헤드·2개 카메라 교대 | settle 시간 부족에 의한 잔류 진동, 홀수/짝수 층 인쇄 방향 | 서보 이동 방향, 헤드/카메라 ID, settle 시간, 진동 |
| 주기적 사행 | Periodicity 주파수 = 특정 롤러 둘레 | 해당 롤러 편심/정렬 오차 | 권취·풀림 롤의 편심 | 롤러 직경 목록, 웹 길이 환산 |
| 비틀림(twist) | θ(z) 선형 기울기 | 웹 사행각 누적(Shelton), 가이드 미세 오정렬 | 테이블 θ축 드리프트 | EPC(edge position) 로그, 롤러 정렬 |
| MD/CD 비대칭 신장 | Anisotropy ≠ 0 | 장력에 의한 MD 신장(포아송 효과로 CD 수축), PET MD/TD 이방성 | — | 장력, PET lot·MD/TD 방향 |
| 랜덤 큰 잔차 | r_rms 큼, 상관 없음 | 비전 오검출/조명, 이물 | 진동 | 비전 신뢰도 점수, 조명 로그 |
| 롤 중간 급변 | 변화점 | 롤 접합부, 장력 재설정, 작업자 개입 | — | 이벤트 로그/알람 이력 |

### 6.2 추가 수집이 필요한 설비 파라미터 (요청 목록)

아래 항목은 **층 타임스탬프와 조인 가능**해야 의미가 있다. 우선순위 ◎ > ○ > △.

| 우선 | 범주 | 파라미터 | 이유 |
|---|---|---|---|
| ◎ | 이송 | 인덱스 모터 지령 위치·실제 위치(엔코더), 이동 프로파일(가속/정속/감속/settle 시간) | MD 위치 오차·지그재그의 직접 원인 |
| ◎ | 장력 | 각 장력 구간 로드셀 값(시계열), 댄서 위치, 장력 설정값 | PET 탄성 신장 → scale, tilt, bow |
| ◎ | 롤 | 풀림/감김 롤 현재 외경(또는 소비 웹 길이), PET lot, 두께, 롤 장착 시각 | 롤 내 위치 효과, 롤 간 재료 효과 |
| ◎ | 적층 테이블 | XY(θ) 서보 지령 vs 피드백, 이동 방향, 반복 정밀도 사양 | 지그재그·랜덤 오차 |
| ◎ | 카메라 | 카메라 ID, 픽셀→mm 배율, 캘리브레이션 일시, 포커스/조명 값, 매칭 신뢰도 점수 | 측정계 오차 분리 |
| ○ | 상금형 | 압력, 진공도, 온도, 가압 시간, 금형 ID | 전단·scale·휨 |
| ○ | 환경 | 챔버/클린룸 온도·습도(분 단위) | PET 열·흡습 팽창 |
| ○ | 웹 가이드 | EPC(edge position controller) 보정량, 가이드 롤러 각도 | 사행·비틀림 |
| ○ | 기구 | 각 롤러 직경·둘레 목록, 롤러 정렬 측정 기록 | 주기 성분 → 롤러 지목 |
| △ | 이벤트 | 알람 이력, 접합(splice) 위치, 정비 이력, 레시피 변경 | 변화점 해석 |
| △ | 품질 | bar별 후공정 결과(절단 불량, 전기 특성) | BSI 가중치 결정, 지도학습 라벨 |

### 6.3 원인 연결 분석 방법

1. **스펙트럼-기구 매칭**: 층 순번을 웹 길이로 환산(피치 × 스텝 수) → 지수 프로파일 FFT → 피크 파장과 각 롤러 둘레(π·D) 비교 → 일치하는 롤러 후보 표시. (롤러 직경 목록만 있으면 바로 가능한 가장 "싼" 원인 진단.)
2. **지연 상관**: 장력·온도 시계열과 지수 시계열의 교차상관(lag 포함) — 열적 지연 효과 포착.
3. **설명 가능 회귀**: 설비 파라미터 → bar 지수 GBDT 회귀 + SHAP → "이 bar의 tilt는 장력 설정 +15%, 롤 반경 작음 +10% …" 식의 기여도 제시 (UI에 그대로 노출).
4. **인과 탐색**: PCMCI/Granger로 변수 간 선후 관계 가설 생성 → 사용자가 실험(DOE)으로 확인.
5. **물리 모델 대조(디지털 트윈)**: 간단한 1차 물리 모델(장력-신장 ΔL = L·ΔT/EA, Shelton 사행, 인덱스 위치 오차)로 예상 오차를 계산하고 실측과의 잔차를 본다. 잔차가 크면 모델에 없는 요인이 있다는 신호 → 7.4장.

### 6.4 분석 설계(DOE) 제안 `[결정필요]`

- 같은 PET lot, 같은 레시피로 **설비 A/B/C 교차 생산** → 설비 효과 분리.
- 장력 설정값을 ±10% 바꾼 롤 → scale/tilt 민감도 계수 획득(디지털 트윈 보정용).
- settle 시간 2수준 → zigzag 민감도.

---

## 7. 시스템 아키텍처

### 7.1 전체 구성

```
[Phase 1: 파일]                           [Phase 2~: DB/실시간]
 CSV/Parquet ──┐                          설비 PLC/비전 ─▶ MQTT/Kafka ─▶ Ingest ─▶ TimescaleDB
               ▼                                                                 │
        ┌──────────────┐    REST/WebSocket     ┌───────────────────────┐        │
        │  Frontend    │ ◀───────────────────▶ │  Backend (FastAPI)    │ ◀──────┘
        │  React + TS  │   Arrow/MessagePack   │  - Ingest/Validate    │
        │  Three.js    │                       │  - Feature Engine     │  numpy/scipy/scikit-learn
        │  (R3F)       │                       │  - Stats/ML Engine    │  statsmodels/ruptures/
        │  Plotly/     │                       │  - Alarm Engine       │  lightgbm/shap/torch
        │  Recharts    │                       │  - DT Simulator       │
        └──────────────┘                       └───────────────────────┘
                                                        │
                                                 Parquet Lake + DuckDB (분석용 복제)
```

- **Frontend**: React + TypeScript, Three.js(react-three-fiber) 3D, Plotly/Recharts 2D, Zustand 상태관리, Web Worker로 전처리. 기존 디지털 트윈(Three.js) 자산과 호환.
- **Backend**: Python FastAPI. 분석 엔진은 순수 Python 패키지(`barshape`)로 분리하여 노트북에서도 동일 결과 재현 가능하게 한다.
- **데이터**: Phase 1은 업로드 파일 → Parquet 변환 → DuckDB 질의. Phase 2는 TimescaleDB(시계열 하이퍼테이블) + 파생 feature 테이블.
- **실시간**: 설비 → MQTT(또는 Kafka) → Ingest 서비스 → DB 적재 + 스트림 feature 계산 → WebSocket으로 UI 푸시.

### 7.2 성능·지연(latency) 설계 원칙

| 항목 | 설계 |
|---|---|
| 전송 포맷 | JSON 대신 Apache Arrow IPC / MessagePack 바이너리 — 수십만 층 좌표를 수 MB로 |
| 서버 측 집계 | 층 레벨 원시좌표는 필요한 bar만 요청, 롤/설비 뷰는 사전 집계(feature 테이블)만 전송 |
| 3D 렌더링 | 층 사각형은 `InstancedMesh` 1개로 수천 층 렌더 (draw call 1개); 롤 뷰는 bar당 1 인스턴스 + LOD |
| 점진 로딩 | 요약 → 상세 순으로 스트리밍, 스켈레톤 UI, 취소 가능한 요청(AbortController) |
| 캐싱 | feature 결과는 (equip, roll, bar, 알고리즘 버전) 키로 캐시; 알고리즘 변경 시 버전 올려 재계산 |
| 폴링/푸시 | 실시간은 WebSocket 푸시 + 하트비트; 폴링은 fallback. 지연 예산: 적재→feature→알람→UI 2초 이내 목표 `[결정필요]` |
| 백프레셔 | 스트림 feature 계산은 bar 단위 배치(층 N개 모이면) + 층 단위 경량 규칙 분리 |

### 7.3 백엔드 모듈

1. **Ingest/Validate**: 스키마 검증, 단위 변환, 마크 번호-모서리 매핑 검사, 이상치 플래그(마크 오검출).
2. **Feature Engine**: 4.2~4.4 지수 계산 (벡터화, bar당 ms 단위).
3. **Stats Engine**: 5장 — 추세/변화점/분산분해/관리도.
4. **ML Engine**: 모델 학습·저장·버전관리(MLflow 권장), 추론 API.
5. **Alarm Engine**: 규칙(임계) + 통계(T²/SPE) + ML 점수 결합, 억제(suppression)·확인(ack) 워크플로.
6. **DT Simulator**: 7.4.

### 7.4 디지털 트윈 계층

ISO 23247은 제조용 디지털 트윈 프레임워크로, 인력·설비·재료·공정·시설·환경·제품을 관측 가능 제조 요소(OME)로 정의하고 데이터 수집·분석·동기화 요구사항과 참조 아키텍처를 제공한다 ([ISO 23247-1:2021 개요](https://standards.iteh.ai/catalog/standards/iso/7df6fef2-6487-43da-9a48-eaba332a9ffc/iso-23247-1-2021), [ISO 23247-2 참조 아키텍처 설명](https://shop-checkout.bsigroup.com/products/automation-systems-and-integration-digital-twin-framework-for-manufacturing-reference-architecture)). 이 구조에 맞춰:

| ISO 23247 계층 | 본 시스템 대응 |
|---|---|
| Observable Manufacturing Elements | 설비(롤러/모터/테이블/카메라/금형), 재료(PET 롤), 공정(스텝 사이클), 환경(온습도), 제품(bar) |
| Data Collection & Device Control | 비전 좌표·PLC 태그 수집(MQTT), 추후 보정값 피드백 |
| Digital Twin Entity | (a) **데이터 트윈**: 실측 bar 3D 재구성 (b) **물리 트윈**: 장력-신장·사행·인덱스 모델로 예측 bar (c) **통계 트윈**: 정상 분포 모델(T²/SPE) |
| User Entity | 본 Web UI, 알람 |

- 실시간 상태를 계층적 유한상태기계(HFSM)로 표현하고 스트림 데이터로 점진 학습하는 이상 감지 프레임워크 ([Machines 2023, 11(2):151](https://ouci.dntb.gov.ua/works/4NQKv6O7))와, ISO 23247 준수 + 설명가능 AI(XAI)를 결합한 TWINE 프레임워크 ([Iqbal et al., TWINE](https://pure.qub.ac.uk/en/publications/twine-iso-23247-compliant-digital-twin-and-explainable-ai-framewo/))가 참고 구조.
- **What-if 시뮬레이션**: 장력 +ΔT, settle 시간, 롤 반경 등을 슬라이더로 바꾸면 물리 트윈이 예상 bar 형상을 즉시 3D로 재생성 → 현장 교육·튜닝 도구.

---

## 8. UI/UX 및 2D·3D·애니메이션 설계 (초보 사용자 기준)

### 8.1 설계 철학

- **"한 화면 = 한 질문"**: 각 화면은 "이 bar는 어떤 모양인가?", "롤의 어디서부터 나빠졌나?", "어느 설비가 다른가?", "왜 그런가?" 중 하나에만 답한다.
- **단계형 안내(Guided workflow)**: 좌측 스텝바 ① 데이터 → ② Bar 보기 → ③ 롤 보기 → ④ 설비 비교 → ⑤ 원인 탐색 → ⑥ 모니터링. 초보자는 순서대로, 숙련자는 바로 점프.
- **과장(exaggeration) 기본 ON**: 실제 오차는 µm, bar 폭은 mm이므로 그대로 그리면 직육면체로만 보인다. XY 오차에 과장 배율(×50~×500, 슬라이더)을 적용하고 화면에 항상 "×200 과장" 배지를 표시.
- **같은 색 = 같은 의미**: tilt=주황, bow=보라, zigzag=청록, scale=녹색, 측정의심=회색 — 3D, 2D, 표, 알람 전체에서 통일.

### 8.2 3D Bar 뷰 (핵심 화면)

| 요소 | 설명 |
|---|---|
| 층 적층 메시 | 층마다 4점 사각형을 얇은 판(두께 = 층 두께 또는 균등)으로 압출. `InstancedMesh`로 1000층도 60fps |
| 이상 직육면체 고스트 | 반투명 와이어프레임으로 nominal 직육면체 중첩 — "얼마나 벗어났는지"가 즉시 보임 |
| 4 기둥 선 | 각 모서리의 z방향 궤적을 선으로 표시 (기울기·지그재그가 직관적) |
| 색 매핑 | 층 색 = 선택 지수(|t|, s, θ, 잔차) 값 → 컬러바. 이상 층은 깜박임/하이라이트 |
| 조작 | 오비트/줌/팬(마우스·터치), 프리셋 뷰(정면/측면/상면/등각), 단면(clipping plane) 슬라이더로 특정 층 범위만 |
| 호버/클릭 | 층 위에 마우스 → 툴팁(층 번호, t_x, t_y, θ, s, 시각); 클릭 → 우측 패널에 해당 층 4점 2D 확대 |
| 적층 애니메이션 | ▶ 버튼: 1층부터 쌓이는 과정을 재생(속도 조절). 쌓이면서 중심 궤적이 그려지고 지수 카드가 실시간 갱신 → "어느 시점부터 틀어지는가"를 눈으로 |
| 지수 카드 | 3D 옆에 Tilt/Bow/Zigzag/Scale-profile/Overlap/BSI 카드 + 형상 유형 아이콘(경사/호리병/지그재그 픽토그램) |

### 8.3 2D 보조 뷰 (3D와 항상 연동 — 동기화 커서)

- **중심 궤적 플롯**: t_x(z), t_y(z) 선그래프 + 적합 추세선 + 변화점 마커. 3D에서 층을 호버하면 여기서도 커서 이동(동기화 크로스헤어).
- **배율/회전 프로파일**: s_x, s_y, θ vs z.
- **4점 산포도**: 전 층의 모서리 점을 모서리별 색으로 XY에 흩뿌림 — 지그재그/랜덤이 구름 모양으로 보임.
- **층 사각형 겹침 뷰(상면)**: 모든 층 사각형을 반투명으로 겹친 2D 상면도 + 교집합(진한 색)·합집합(연한 색) 영역 → Overlap ratio의 그림 설명.
- **스펙트럼 뷰**: 주기 성분 막대 + 롤러 둘레 후보 마커(6.3-1).

### 8.4 롤 뷰 ("롤 리본")

- 가로로 긴 리본 = 롤 전체(웹 길이). 리본 위에 bar가 순서대로 놓이고, 각 bar는 축소된 3D 썸네일 또는 색 타일(BSI).
- 리본 아래에 선택 지수의 추세선 + 변화점. 리본의 양 끝 라벨 "롤 시작(외경)" / "롤 끝(내경)".
- bar 클릭 → 8.2 Bar 뷰로 드릴다운. 여러 bar 선택 → **나란히 3D(small multiples)** 또는 **겹쳐 보기(고스트 오버레이)**.
- 롤 내 bar들의 3D를 **시간순으로 모핑 재생**하는 애니메이션: "롤이 소비되면서 bar 모양이 어떻게 변하는가"를 10초 영상으로.

### 8.5 설비 비교 뷰

- **분산 분해 도넛**: 설비/롤/bar/잔차 기여 비율(5.3).
- **설비 지문 레이더/PCA 산점도**: 설비별 점 군집, 이상 설비는 바깥으로.
- **박스플롯 격자**: 행 = 지수, 열 = 설비 — 설비 간 분포 차이를 한 페이지에.
- **대표 bar 3D 나란히**: 설비별 중앙값 bar(또는 평균 형상)를 3D small multiples로.

### 8.6 원인 탐색 뷰

- 좌: 선택 bar(들)의 지수. 우: 설비 파라미터 시계열을 같은 시간축에 정렬(장력, 온도, 서보 잔차…), 층 타임스탬프를 세로선으로.
- **SHAP 기여도 막대**: "이 bar의 tilt에 기여한 변수 Top 5".
- **가설 카드**: 6.1 매트릭스에 기반해 "관측 서명 → 유력 원인 → 확인 방법"을 자동 제안(규칙 기반, 추후 ML).
- **What-if 슬라이더(DT)**: 장력/settle/온도 조절 → 예측 bar 3D 즉시 갱신.

### 8.7 모니터링·알람 뷰 (현장 사용자)

- 설비 타일 그리드(신호등 색): 정상/주의/경고. 타일 안에 현재 bar의 미니 3D(또는 아이콘)와 BSI 게이지.
- 알람 발생 시: 어떤 지수가, 어느 층부터, 유력 원인 가설과 함께 팝업. 확인(ack)·메모·에스컬레이션.
- 알람 규칙 편집은 관리자 화면에서(임계값, T²/SPE 한계, 연속 n층 규칙).

### 8.8 초보자 학습 장치

- 각 지수 카드의 ⓘ → 2D 그림 + 10초 애니메이션 설명("Tilt란: 층 중심이 한 방향으로 흘러가는 것").
- "데모 롤" 내장: 합성 데이터로 경사/호리병/지그재그를 생성해 두고 UI 투어.
- 용어집(부록 C)을 UI 어디서든 호버로.

---

## 9. 단계별 로드맵과 세부 설계서

| Phase | 목표 | 산출물 | 세부 설계서 |
|---|---|---|---|
| **0. Spec 확정** (2주) | 좌표계·마크 매핑·샘플 데이터 확보, 10장 질문 답변 | 샘플 CSV, 데이터 사전 | D1 데이터 스키마 설계서 |
| **1. 지수 엔진 + 단일 Bar 3D** (4~6주) | 파일 업로드 → 층 분해 → bar 지수 → 3D 뷰·애니메이션 | `barshape` 패키지, 웹 MVP | D2 형상 지수 정의서, D4 3D·UI 설계서(1부) |
| **2. 롤·설비 비교** (4주) | 롤 리본, 변화점, 분산분해, 설비 지문 | 비교 분석 화면 | D3 분석 엔진 설계서 |
| **3. 원인계 연결** (6주) | 설비 파라미터 조인, 스펙트럼-롤러 매칭, SHAP, DOE 결과 반영 | 원인 탐색 화면, 가설 카드 | D3 보강, D5 백엔드·DB 설계서 |
| **4. DB·실시간** (6~8주) | TimescaleDB 연동, MQTT ingest, 스트림 feature, 알람 | 모니터링 화면 | D6 실시간 모니터링·알람 설계서 |
| **5. 디지털 트윈** (8주+) | 물리 트윈(장력-신장·사행·인덱스), what-if, 예측 알람 | DT 시뮬레이터 | D7 디지털 트윈 설계서 |

> 각 Phase 종료 시 이 전체 설계서(v0.x)를 갱신하고, 변경 이력을 부록 D에 누적한다.

---

## 10. 지금 확인이 필요한 사항 (사용자 요청 목록)

### 10.1 데이터·좌표
1. 피듀셜 4점의 번호 ↔ 모서리 위치 매핑, 좌표 단위(px/mm)와 배율, 원점·축 방향.
2. 카메라가 보는 시점: PET 위(박리 전) vs 적층 테이블 위(적층 후)? 카메라 수(1대 vs 복수)?
3. 설계 nominal 좌표(마크 간 거리, 패턴 크기)와 공차.
4. bar당 층수 N, 롤당 bar 수, 층 두께, 롤 길이·외경·PET 두께·폭.
5. 샘플 데이터: 설비 2대 이상 × 롤 2개 이상 × 전 bar (가능한 최소 단위).

### 10.2 설비·공정
6. 인덱스 피치(스텝당 이송 길이), 이송 프로파일, settle 시간, 적층 사이클 타임.
7. 장력 구간 구성(댄서/로드셀 위치), 설정 장력, PLC에서 접근 가능한 태그 목록.
8. 주요 롤러 직경 목록(풀림~적층부).
9. 상금형 압력/진공/온도 사양과 로깅 여부.
10. 적층 테이블 보정 로직: 카메라 측정값으로 테이블을 보정하는가(그렇다면 저장된 좌표는 보정 전? 후?), 보정량 로그 여부.
11. 온습도 로깅 여부와 위치.

### 10.3 운영·평가
12. "좋은 bar/나쁜 bar"의 현장 판단 기준(후공정 불량과의 연결 가능성).
13. 실시간 알람 수신자·채널(화면/메신저/PLC 인터록), 허용 지연.
14. DB 환경(사내 표준: PostgreSQL? MSSQL? 클라우드 가능 여부), 네트워크 격리 수준.

---

## 11. 참고문헌 및 링크

### MLCC 적층·캐리어 필름
- US7861759, Lamination unit of ceramic green sheets — https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7861759
- US5876549, Method and apparatus for stacking sheets supported by carriers — https://patents.google.com/patent/US5876549
- US5783026, Apparatus for stacking sheets by carriers — https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5783026
- Basler, MLCC stacking alignment use case — https://www.baslerweb.com/ja-jp/use-cases/mlcc-stacking-alignment/

### R2R 레지스터·웹 횡방향 동역학
- Kang, Ahn, Lee, Shin, "Dynamic analysis on the cross directional register in R2R e-printing systems", J. KSDT 9(2), 2010 — https://koreascience.or.kr/article/JAKO201031263125351.pdf
- 강현규·이재민·신기현, "R2R 시스템의 2-D 레지스터 에러 모델링", 한국정밀공학회 2008 — https://koreascience.kr/article/CFKO200804748559318.pdf
- Pagilla et al., "Spatially Dependent Transfer Functions for Web Lateral Dynamics in R2R Manufacturing" — https://par.nsf.gov/servlets/purl/10111001
- "Lateral deflections of webs in R2R process machines", J. Mech. Mater. Struct. 16(5), 2021 — https://msp.org/jomms/2021/16-5/p01.xhtml
- Brandenburg, "Retroactive effect of variable tensile forces on lateral web motion and lateral registration errors", JPMTR 13(3), 2024 — https://jpmtr.org/jpmtr_13(2024)3_web_2410.pdf
- Wang & Jin, "High-Precision Overlay Registration via Spatial-Terminal Iterative Learning in R2R Manufacturing", arXiv 2503.08835 — https://arxiv.org/html/2503.08835v1
- Shah et al., "Data-driven MPC for R2R process register error", ASME IAM 2022 — https://par.nsf.gov/servlets/purl/10425830
- Seshadri & Pagilla, "Comparison of control strategies for R2R printing presses", IWEB 2013 — https://shareok.org/bitstream/11244/322011/1/oksd_icwh_2013_seshadri.pdf
- US2002/0148876, Method and apparatus for handling web (intermittent motion) — https://patents.justia.com/patent/20020148876
- EP0226166B1, step-by-step web transport with constant step length — https://patents.google.com/patent/EP0226166B1/en

### PET 치수 안정성
- US7650839, Method for registering patterns on a web (PET dimensional instability) — https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7650839
- Jones, "Dimensional stability of substrates for printed electronics", IWEB 2015 — https://shareok.org/handle/11244/322028
- Poluektov et al., "Micromechanical modeling of R2R processing of oriented PET films", J. Appl. Polym. Sci. 2016, doi:10.1002/app.43384 — https://zendy.io/title/10.1002/app.43384
- "Accuracy control for roll and sheet processed printed electronics on flexible plastic substrates", Int J Adv Manuf Technol 2022 — https://link.springer.com/10.1007/s00170-022-08717-z
- "Comparative study on dimensional stability of PET and BOPP substrates for R2R printing", J. Ind. Eng. Chem. 18(5), 2012 — https://scholar.kyobobook.co.kr/article/detail/4040048521600
- "Web Wrinkle Defects due to Temperature Profile in R2R Manufacturing Systems", Polymers 2023 — https://doaj.org/article/13ec97d6c9dd40e99b33273d239c4d45

### 오버레이 모델·형상 분석
- US10261426, Overlay error compensation (10-parameter model) — https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/10261426
- US5877861, Method for overlay control system (grid/field terms) — https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/5877861
- "Size and Shape Analysis of Error-Prone Shape Data", JASA 110(509), 2015 — https://pmc.ncbi.nlm.nih.gov/articles/PMC4456951
- Larsen & Eiriksson, "Robust and Resistant 2D Shape Alignment", DTU 2001 — https://core.ac.uk/download/13700937.pdf
- Procrustes analysis 절차 예제 — https://rstudio-pubs-static.s3.amazonaws.com/222019_a2c617e90530422285420091c090d415.html
- Procrustes rotation (metricgate) — https://metricgate.com/docs/procrustes-rotation-analysis/

### 다변량·함수형 공정 모니터링, 이상 감지
- "Statistical Process Monitoring based on Functional Data Analysis" (review), arXiv 2510.25742 — https://arxiv.org/pdf/2510.25742
- funcharts (Colosimo & Pacella 2010, Capezza et al. 2020) vignette — https://mirror.las.iastate.edu/CRAN/web/packages/funcharts/vignettes/colosimo2010.html
- pca-tools (MSPC-PCA, Ferrer 2007/2014) — https://pypi.org/project/pca-tools
- "Multivariate Process Control by PCA Using T² and Q errors" — https://towardsdatascience.com/?p=21925
- "Multivariate PCA-Based Composite Criteria Evaluation Method for Anomaly Detection in Manufacturing Data", ICACT 2024 — https://pure.skku.edu/en/publications/multivariate-pca-based-composite-criteria-evaluation-method-for-a/
- Slišković et al., "Multivariate statistical process monitoring" (PCA/ICA, T²/SPE, contribution plots) — https://www.bib.irb.hr/559661?rad=559661
- "Including Sparse Production Knowledge into VAEs to Increase Anomaly Detection Reliability", arXiv 2103.12998 — https://arxiv.org/pdf/2103.12998

### 디지털 트윈
- ISO 23247-1:2021 Digital twin framework for manufacturing — Part 1 — https://standards.iteh.ai/catalog/standards/iso/7df6fef2-6487-43da-9a48-eaba332a9ffc/iso-23247-1-2021
- ISO 23247-2 Reference architecture (소개) — https://shop-checkout.bsigroup.com/products/automation-systems-and-integration-digital-twin-framework-for-manufacturing-reference-architecture
- "Digital Twin-Based Manufacturing Process State Modeling and Incremental Anomaly Detection", Machines 2023 — https://ouci.dntb.gov.ua/works/4NQKv6O7
- Iqbal et al., "TWINE: ISO 23247-compliant digital twin and explainable AI framework for anomaly detection" — https://pure.qub.ac.uk/en/publications/twine-iso-23247-compliant-digital-twin-and-explainable-ai-framewo/

### 구현 도구 (공식 사이트)
- Three.js — https://threejs.org / react-three-fiber — https://docs.pmnd.rs/react-three-fiber
- FastAPI — https://fastapi.tiangolo.com
- DuckDB — https://duckdb.org / TimescaleDB — https://www.timescale.com
- Apache Arrow — https://arrow.apache.org
- scikit-learn — https://scikit-learn.org / statsmodels — https://www.statsmodels.org / ruptures — https://centre-borelli.github.io/ruptures-docs/

---

## 부록 A. 지수 수식 요약

- 아핀 적합: 층 k 4점에 대해 min Σ_i ‖ A·p_i^ref + t − p_ki ‖², A = [[a11,a12],[a21,a22]]. 분해: s_x = √(a11²+a21²), s_y = √(a12²+a22²), θ = atan2(a21, a11), γ(전단) = atan2(a12·a11 + a22·a21, a11·a22 − a12·a21) 등 (QR/극분해 기반, D2에서 확정).
- Tilt: c(z) = c0 + g·z 최소자승, Tilt = ‖g‖ (µm/층), 방향 = atan2(g_y, g_x).
- Bow: c(z) = c0 + g·z + h·z² 적합의 ‖h‖·(N/2)² (중간층에서의 최대 휨량, µm).
- Zigzag index Z = (1/(N−2))·Σ 1[sign(Δc_k)≠sign(Δc_{k−1})], 또는 ρ₁ = lag-1 자기상관(Δc).
- Overlap ratio = Area(∩_k Q_k) / Area(Q_nominal), Q_k = 층 k 사각형(볼록 다각형 교집합은 Sutherland–Hodgman 또는 shapely).
- BSI-M = √((f − μ)ᵀ Σ⁻¹ (f − μ)), f = bar 지수 벡터, (μ, Σ) = golden 집합.

## 부록 B. 입력 파일 예시 (CSV 헤더)

```
equip_id,roll_id,bar_id,layer_idx,ts,cam_id,unit,fid1_x,fid1_y,fid2_x,fid2_y,fid3_x,fid3_y,fid4_x,fid4_y,web_pos,tension_z1,tension_z2,temp_c,rh_pct
EQ01,R240101A,1,1,2026-10-29T08:00:00.120,CAM1,mm,-5.0012,4.9987,5.0004,5.0011,4.9995,-4.9990,-5.0008,-5.0003,120.5,12.1,11.8,23.4,42
```

## 부록 C. 용어집

| 용어 | 뜻 |
|---|---|
| Fiducial mark | 위치 기준 마크. 층당 4개 |
| Bar | N층 적층 블록(절단 전) |
| MD / CD | 이송(기계) 방향 / 폭 방향 |
| Register(레지스터) 오차 | 층 간 패턴 위치 어긋남 |
| Tilt / Bow / Twist / Zigzag | 경사 / 휨 / 비틀림 / 교대 오프셋 |
| Scale / Shear | 배율(신장·수축) / 전단(사각형→마름모) |
| T² / SPE(Q) | PCA 기반 다변량 관리 통계량(모델 내 / 모델 밖 변동) |
| FPCA | 함수형 주성분분석 — 곡선 자체를 저차원 점수로 |
| Golden bar | 정상 기준으로 채택한 bar 집합 |
| Digital twin | 실측 데이터·물리 모델·통계 모델로 설비/공정을 미러링하는 가상 개체 |

## 부록 D. 변경 이력

| 버전 | 일자 | 내용 |
|---|---|---|
| v0.1 | 2026-10-29 | 전체 초안. 방향 합의용. |
