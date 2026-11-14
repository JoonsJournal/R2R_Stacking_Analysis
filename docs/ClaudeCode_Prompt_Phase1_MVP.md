# Claude Code 프롬프트 — Phase 1 MVP (합성 데이터 → 지수 엔진 → UI 동작)

이 문서는 세 부분으로 되어 있다.
- **A. 시작 전 준비** (사용자가 직접 1~2분)
- **B. `CLAUDE.md`** — 프로젝트 루트에 둘 상시 컨텍스트 파일 (그대로 복사)
- **C. 세션 프롬프트** — C-1 첫 세션(전체 골격), C-2 ~ C-5 후속 세션(단계별 확장)

진행 원칙은 사용자가 말한 대로 "**우선 돌아가게 만들고, 쓰면서 Case와 분석 방법을 추가**" 한다. 따라서 첫 세션은 "합성 CSV 9개 필드 → 로드 → ②Bar 3D 뷰와 ③롤 뷰가 실제 데이터로 움직이는 것"까지만 목표로 한다.

---

## A. 시작 전 준비

```bash
cd ~/Developer/R2R_Stacking_Analysis
# 1) v0.2 설계서를 docs/ 에 넣고 v0.1 은 archive 로
mkdir -p docs/archive && mv docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.1.md docs/archive/
cp ~/Downloads/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.2.md docs/
# 2) 와이어프레임 html 폴더 이름을 ASCII 로 바꿔 두면 Claude Code 가 다루기 편하다
cd docs
mv "③ 롤 뷰 (롤 리본)-html" wire_03_roll
mv "④ 설비 비교-html" wire_04_compare
mv "⑤ 원인 탐색-html" wire_05_cause
mv "⑥ 실시간 모니터링 · 알람-html" wire_06_monitor
cd ..
# 3) ②Bar 3D 뷰 html 도 내려받아 docs/wire_02_bar 에 두면 가장 좋다 (없으면 설계서 8.2 절로 대신)
# 4) CLAUDE.md 생성 (아래 B 내용 붙여넣기)
git init && git add -A && git commit -m "docs: design v0.2 + wireframes"
claude
```

---

## B. `CLAUDE.md` (프로젝트 루트)

```markdown
# R2R_Stacking_Analysis — 프로젝트 컨텍스트

## 무엇을 만드는가
R2R MLCC 적층 설비의 피듀셜 마크 4점 좌표로 bar(N층 적층물)의 3D 형상을 재구성·정량화하고,
롤 내/롤 간/설비 간 경향을 비교하며, 추후 원인계 연결·실시간 모니터링·디지털 트윈으로
확장하는 Web 분석 시스템. 상위 설계서: `docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.2.md` (항상 먼저 읽을 것).
UI 와이어프레임: `docs/wire_0*/` (정적 HTML — 레이아웃·색·구성의 기준. 그대로 재사용하지 말고 React 로 재구현).

## 데이터 사실 (설계서 3장) — 절대 어기지 말 것
- 입력 CSV 컬럼: `Stacking_num, FP1_X, FP1_Y, FP2_X, FP2_Y, FP3_X, FP3_Y, FP4_X, FP4_Y` (9개). 파일 1개 = bar 1개.
- 파일명에 설비번호·bar번호: `EQ01_BAR0001.csv` (정규식 `^(EQ\d{2})_BAR(\d{4})\.csv$`).
- FP 값 = **각 카메라(모서리당 1대, 고정)의 이미지 중심 기준 상대좌표(µm)**. 네 점은 서로 다른 좌표계.
  카메라 중심이 설계 위치에 있다는 보장이 없고 설비·유지보수 시기(epoch)마다 다르다.
- 따라서 모든 형상 지수는 **변위 기반**: L_i(k) = FP_i(k) − R0_i, R0_i = bar 내부 모서리별 중앙값.
  회전·배율·전단 분리는 설계 레버 암 (a, b) 만 사용 (설계서 4.2 닫힌 해). 카메라 위치는 쓰지 않는다.
- 보조 파일: `data/meta/pattern_nominal.json`, `data/meta/roll_map.csv`, `data/meta/maintenance.csv`.

## 기술 스택 (고정)
- backend: Python 3.11, FastAPI, numpy/scipy/pandas, polars 또는 duckdb(파일 질의), pytest. 분석 엔진은 순수 패키지 `backend/barshape/` 로 분리(노트북에서 import 가능해야 함).
- frontend: React 18 + TypeScript + Vite, react-three-fiber(+drei) 3D, Recharts 2D, Zustand 상태. CSS 는 와이어프레임 색 토큰을 CSS 변수로.
- 데이터 전송: JSON 으로 시작, 층 좌표가 커지면 Arrow 로 교체(지금은 하지 않음).
- 모노레포: `backend/`, `frontend/`, `data/`, `docs/`, `scripts/`.

## 작업 방식
- 매 단계: 계획 → 구현 → `pytest` / `npm run build` 통과 → 짧은 커밋. 한 커밋에 한 주제.
- 수식·지수 정의를 바꾸면 반드시 `docs/D2_shape_index_spec.md` 에 반영하고 설계서 부록 D 에 한 줄 추가.
- 추측으로 설비 사양을 만들지 말 것. 모르는 값은 `pattern_nominal.json` 의 `[확인필요]` 주석과 설계서 10장 질문 목록으로.
- 합성 데이터는 `scripts/gen_synthetic.py` 로만 생성하고 `data/raw/` 는 git-ignore. 생성 파라미터(시드 포함)는 `data/meta/synthetic_manifest.json` 에 기록.
- 한국어 UI 문구, 코드 주석·식별자는 영어.
```

---

## C. 세션 프롬프트

### C-1. 첫 세션 — 골격 + 합성 데이터 + 지수 엔진 + ②③ 화면 동작

> 아래를 통째로 Claude Code 에 붙여넣는다. 긴 작업이므로 Claude Code 가 단계마다 커밋하고 보고하도록 요구한다.

```
먼저 CLAUDE.md 와 docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.2.md 를 읽고, 특히 3장(데이터 모델)·4장(지수 체계)·8.2~8.4(UI) 를 요약해서 내가 맞게 이해했는지 10줄 이내로 확인받은 뒤 시작해.

목표: "합성 CSV(9개 필드) 를 로드하면 ② Bar 3D 뷰와 ③ 롤 뷰가 실제 계산값으로 동작하는 MVP". 아래 5단계를 순서대로, 단계마다 테스트 통과 후 커밋하고 한 문단으로 보고해. 질문이 생기면 그 단계 시작 전에 모아서 물어봐.

[1단계] 모노레포 골격
- backend/ (FastAPI, uv 또는 poetry, pytest), frontend/ (Vite+React+TS, r3f, drei, recharts, zustand), data/{raw,meta,processed}, scripts/, docs/.
- Makefile 또는 justfile: `make gen`, `make api`, `make web`, `make test`.
- .gitignore 에 data/raw, data/processed, node_modules, .venv.

[2단계] 합성 데이터 생성기 scripts/gen_synthetic.py
설계서 3.3 의 분해 모델 FP_i = C_i(설비,epoch) + B_i(bar) + L_i(층) + ε 을 그대로 시뮬레이션해라.
- 설계 상수 data/meta/pattern_nominal.json 을 먼저 만들어라: a=5000, b=5000 (µm, [확인필요] 표시), FP1=TL, FP2=TR, FP3=BR, FP4=BL, 모든 카메라 축 = +MD/+CD, 단위 µm. 이 값은 자리표시자임을 주석으로.
- 설비 4대 EQ01~EQ04, 설비당 bar 60개(bar 번호 1~60), bar 당 층 600. 파일: data/raw/EQ01_BAR0001.csv … 컬럼 9개, Stacking_num 1..600.
- C_i: 설비별·모서리별 고정 오프셋 (±300 µm 범위 난수). EQ03 은 bar 31 부터 카메라 재조정 epoch 로 C_i 가 점프(+120, −80 µm 등). data/meta/maintenance.csv 에 기록.
- B_i: bar 순번에 따라 서서히 드리프트(롤 진행 효과, 설비마다 기울기 다름). roll_map.csv: 설비당 롤 2개(bar 1~30, 31~60).
- L_i(k): 아래 "형상 케이스" 를 bar 마다 섞어 생성. 각 bar 의 진짜 케이스 라벨과 파라미터를 data/meta/synthetic_manifest.json 에 저장(나중에 지수 검증의 정답으로 쓴다).
  · normal: 잡음만 (σ=1.5 µm)
  · tilt: 중심이 z 에 선형 드리프트 (5~20 µm/100층, 임의 방향)
  · bow: 2차 곡선 (중간층 최대 3~8 µm)
  · waist(호리병): 배율 s(z) 가 중간층에서 −20~−50 ppm 최소
  · barrel: waist 의 부호 반대
  · zigzag: 홀수/짝수 층 교대 오프셋 2~5 µm
  · twist: 회전 θ(z) 선형 (0.5~2 µrad/층)
  · periodic: 웹 길이 환산 파장 = 특정 롤러 둘레(314 mm, 피치 10 mm → 31.4층 주기) 사인 성분 3 µm
  · mixed: tilt+waist 등 2개 결합
  설비별 분포: EQ01·EQ02 는 normal 70%, EQ03 은 tilt 비중 높음(설비 지문), EQ04 는 zigzag 비중 높음.
- L 은 설계 레버 암 위에서 (t, θ, s_x, s_y, γ) 로 만든 뒤 각 모서리로 투영하고 잡음을 더해라 (4.2 수식의 역방향). 그래야 지수 엔진 검증이 "정답 복원" 테스트가 된다.
- 마지막에 데이터 품질 교란 몇 개: 임의 층의 FP 하나를 200 µm 튀게(마크 오검출), 한 bar 에 결측 층 2개.

[3단계] 지수 엔진 backend/barshape/
- io.py: 파일명 파싱, 9컬럼 검증, 결측/이상치 플래그, roll_map/maintenance 조인 → 정규 DataFrame.
- reference.py: R0(bar 중앙값), R0'(초반 N층 중앙값), R1(설비·epoch 기준선), epoch 자동 분할(bar 순 B_i 의 변화점, ruptures 또는 단순 CUSUM).
- decompose.py: 설계서 4.2 소변위 닫힌 해 (t, ε_xx, ε_yy, ε_yx, ε_xy → θ, γ, s_x, s_y, 잔차) + leave-one-out 이상 판정.
- indices.py: 4.3 지수 — Tilt(크기·방향), Bow, Zigzag(부호교대율, lag-1 자기상관), Periodicity(FFT 피크 파장, 피치로 mm 환산), Scale-profile(2차 계수), Scale-drift, Twist, Anisotropy, Envelope, Overlap ratio(가상 복원 사각형 교집합, shapely), 형상 유형 라벨(규칙 기반 임계값 — 초기값은 합성 파라미터에서 역산).
- pipeline.py: 디렉터리 → bar_features.parquet, layer_disp.parquet 캐시(입력 해시 기준).
- tests/: (a) 합성 manifest 의 정답과 지수 추정치 비교(tilt 방향·크기 ±15%, waist 부호, zigzag 검출률), (b) 상수 오프셋을 더해도 모든 "reference 불변" 지수가 같은지 검증(설계서 4.5 표), (c) 이상치 층이 지수에 영향 주지 않는지.
- docs/D2_shape_index_spec.md 에 구현한 수식·임계값·단위를 표로 정리.

[4단계] API backend/app/
- GET /equipments, GET /equipments/{eq}/bars (bar 목록 + bar_features), GET /bars/{eq}/{bar} (층별 L_i, 분해 파라미터, 지수, epoch, 품질 플래그), GET /equipments/{eq}/ribbon?metric=Tilt (롤 리본용 집계), POST /datasets/scan (data/raw 재스캔).
- 응답은 pydantic 모델, CORS 허용, 1초 이상 걸리는 계산은 캐시 적중 시 100 ms 이내.

[5단계] 프론트 — 공통 틀 + ② Bar 3D 뷰 + ③ 롤 뷰
- 공통 틀: docs/wire_03_roll 의 상단 바·좌측 6단계 내비 구조와 색 토큰(#1F5FBF 강조, Tilt #C25E00, Bow #6B3FA0, Zigzag #0F766E, Scale #2E7D32, 측정의심 #6B7280, 상태 녹/주황/적)을 그대로. ①④⑤⑥ 은 라우트와 빈 화면만.
- ② Bar 3D 뷰 (설계서 8.2, docs/wire_02_bar 있으면 참고):
  · 층 사각형 = 설계 레버 암 + 변위 L 의 "가상 복원" (배지 표시). InstancedMesh 로 600층. XY 과장 배율 슬라이더(기본 ×200), 점선 이상 직육면체, 4 모서리 기둥선, 색 = 선택 지수.
  · 오비트/줌, 프리셋 뷰 4개, 단면(층 범위) 슬라이더, 층 호버 툴팁, 클릭 시 우측에 4점 2D 확대 + 분해 파라미터.
  · 적층 애니메이션 ▶ (재생 중 지수 카드가 누적값으로 갱신).
  · 우측 지수 카드 6개 + 형상 유형 아이콘 + BSI(지금은 Mahalanobis 대신 간단 가중합으로, TODO 표시).
  · 하단 2D 3종(중심 궤적, 배율·회전 프로파일, 상면 겹침) — 3D 와 호버 커서 동기화.
  · 기준 선택기: bar 중앙값 / 초반 N층 중앙값. 현재 기준을 상시 표시.
- ③ 롤 뷰: 리본(bar 타일, 색=선택 지수, epoch 경계·변화점 표시), 추세선 + 주의/경고 한계(임계값은 설정 파일), 롤 요약 카드, 층×bar 히트맵, 타일 클릭 → ② 로 이동, 다중 선택 → small multiples(미니 3D 3개).
- 성능: 첫 화면 2초 이내, 3D 60fps(맥북 기준), API 호출은 bar 단위 지연 로딩.

완료 기준: `make gen && make api && make web` 후 브라우저에서 EQ03 › Bar 44 를 열면 합성 manifest 에 적힌 케이스(예: tilt+waist)가 3D 와 지수 카드에서 눈으로 확인되고, ③ 에서 EQ03 bar 31 의 epoch 경계가 표시된다. README.md 에 실행 방법과 스크린샷 3장.
```

### C-2. 후속 세션 — 케이스 추가·검증 루프 (반복 사용)

```
docs/D2_shape_index_spec.md 와 scripts/gen_synthetic.py 를 읽어. 새 형상 케이스 "<케이스명: 예 drift_then_jump — 200층까지 정상, 이후 t_x 가 +15 µm 점프 후 유지>" 를
(1) 생성기에 추가하고 manifest 에 라벨링, (2) 이를 포착하는 지수가 없으면 indices.py 에 추가(변위 기반·상수 오프셋 불변 원칙 유지, 4.5 불변성 표 갱신), (3) 정답 복원 테스트 추가, (4) ② 지수 카드와 ③ 리본에 노출, (5) D2 스펙과 설계서 부록 D 갱신. 각 단계 커밋.
```

### C-3. 실제 데이터 투입 세션

```
data/raw/ 에 실제 설비 CSV 를 넣었다. (1) io.py 검증 리포트를 돌려 컬럼·결측·이상치·층 수 분포를 표로 보여줘. (2) pattern_nominal.json 의 a, b 와 FP↔모서리 매핑은 아직 미확정이므로, a=b 가정 하에서 reference 불변 지수만으로 bar 별 형상 유형 분포를 설비별로 집계해 줘. (3) bar 순 B_i 를 그려 epoch 후보(계단 점프)를 제안해 줘. (4) 합성 데이터로 잡은 임계값이 실제 분포와 맞는지 비교하고 수정안을 D2 에 제안해. 실제 값으로 결론을 단정하지 말고, 카메라 가정(4.6)에 어긋나는 징후가 있으면 먼저 보고해.
```

### C-4. ④ 설비 비교 화면 세션 (Phase 2)

```
설계서 5.3 과 docs/wire_04_compare 를 기준으로 ④ 화면을 구현해. backend 에 stats/variance.py(설비>epoch>롤>bar 분산 분해, statsmodels MixedLM 또는 단순 nested ANOVA), stats/fingerprint.py(bar 지수 PCA + Hotelling T²/SPE 한계), stats/spectrum.py(주기 파장 vs 롤러 둘레 매칭, 롤러 직경 목록은 data/meta/rollers.csv — 자리표시자). 설비 간 비교는 4.5 표의 "전부 비교 가능" 지수만 기본 표시, 나머지는 토글로 "카메라 가정 하" 라벨. API 3개 추가, 테스트, 커밋.
```

### C-5. 모니터링 흉내 세션 (Phase 4 준비)

```
실시간 연동 전에 ⑥ 화면을 "재생 모드" 로 먼저 만들어. scripts/replay.py 가 data/raw 의 bar 들을 층 단위로 WebSocket 으로 흘려보내고(속도 조절), backend 의 스트림 feature 계산기가 층이 들어올 때마다 누적 지수와 다음 50층 선형 예측을 갱신하며, 규칙 알람(연속 n층 한계 초과, zigzag 자기상관 < −0.3 등)을 발생시킨다. ⑥ 화면은 docs/wire_06_monitor 구성대로. 알람은 SQLite 에 저장(ack 워크플로 포함).
```

---

## D. 운영 팁

- 첫 세션은 2~4시간짜리다. Claude Code 가 한 번에 다 하려 들면 "[2단계]까지만 하고 멈춰" 로 끊어라. 특히 [3단계] 테스트가 통과한 뒤에 프론트로 넘어가는 것이 중요하다 — 지수 엔진이 틀리면 화면은 의미가 없다.
- 합성 데이터의 "정답 복원 테스트"가 이 프로젝트의 안전장치다. 실제 데이터에서 이상한 결과가 나올 때 "엔진 버그인가, 카메라 가정 위반인가"를 가르는 유일한 근거가 된다.
- `pattern_nominal.json` 의 a, b, FP↔모서리 매핑은 자리표시자다. 설계서 10.1 의 1~4번 답을 받는 즉시 이 파일만 바꾸면 전체가 재계산되도록 만들어 두었는지 확인해라.
- 와이어프레임 html(`docs/wire_0*`)은 레이아웃 참고용이지 코드 재사용 대상이 아니다. Claude Code 가 `.dc.html` 을 그대로 가져다 쓰려 하면 막아라.
