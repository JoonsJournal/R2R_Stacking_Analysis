# R2R_Stacking_Analysis — 프로젝트 컨텍스트

## 무엇을 만드는가
R2R MLCC 적층 설비의 피듀셜 마크 4점 좌표로 bar(N층 적층물)의 3D 형상을 재구성·정량화하고,
롤 내/롤 간/설비 간 경향을 비교하며, 추후 원인계 연결·실시간 모니터링·디지털 트윈으로
확장하는 Web 분석 시스템. 상위 설계서: `docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.3.md` (항상 먼저 읽을 것).
UI 와이어프레임: `docs/wire_0*/` (정적 HTML — 레이아웃·색·구성의 기준. 그대로 재사용하지 말고 React 로 재구현).
② 롤 보기 = `docs/wire_02_roll/Roll.dc.html`(롤 매트릭스), ③ Bar 보기 = `docs/wire_03_bar/Bar.dc.html`, ④~⑥ = `docs/wire_04~06_*`.
예전 롤 리본 화면은 `docs/archive/wire_03_roll_ribbon_v1/` (참고용, 기준 아님). 와이어프레임과 사양이 다르면 사양 우선.

## 데이터 사실 (설계서 3장) — 절대 어기지 말 것
- 입력 CSV 컬럼: `Stacking_num, FP1_X, FP1_Y, FP2_X, FP2_Y, FP3_X, FP3_Y, FP4_X, FP4_Y` (9개). 파일 1개 = bar 1개.
- 파일명에 설비번호·bar번호: `EQ01_BAR0001.csv` (정규식 `^(EQ\d{2})_BAR(\d{4})\.csv$`).
- FP 값 = **각 카메라(모서리당 1대, 고정)의 이미지 중심 기준 상대좌표(µm)**. 네 점은 서로 다른 좌표계.
  카메라 중심이 설계 위치에 있다는 보장이 없고 설비·유지보수 시기(epoch)마다 다르다.
- 따라서 모든 형상 지수는 **변위 기반**: L_i(k) = FP_i(k) − R0_i, R0_i = bar 내부 모서리별 중앙값.
  회전·배율·전단 분리는 설계 레버 암 (a, b) 만 사용 (설계서 4.2 닫힌 해). 카메라 위치는 쓰지 않는다.
- 보조 파일: `data/meta/pattern_nominal/{PRODUCT}.json` (없으면 `default.json`; 합성은 `synthetic_v0.json`), `data/meta/roll_map.csv`, `data/meta/maintenance.csv`.

## 기술 스택 (고정)
- backend: Python 3.12 (uv), FastAPI, numpy/scipy/pandas, polars 또는 duckdb(파일 질의), pytest. 분석 엔진은 순수 패키지 `backend/barshape/` 로 분리(노트북에서 import 가능해야 함).
- frontend: React 18 + TypeScript + Vite, react-three-fiber(+drei) 3D, Recharts 2D, Zustand 상태. CSS 는 와이어프레임 색 토큰을 CSS 변수로.
- 데이터 전송: JSON 으로 시작, 층 좌표가 커지면 Arrow 로 교체(지금은 하지 않음).
- 모노레포: `backend/`, `frontend/`, `data/`, `docs/`, `scripts/`.

## 작업 방식
- 매 단계: 계획 → 구현 → `pytest` / `npm run build` 통과 → 짧은 커밋. 한 커밋에 한 주제.
- 단계 커밋이 끝나면 git push 한다. 태그를 만들면 git push origin --tags 도 한다.
- 태그는 항상 annotated 로 만든다: `git tag -a <이름> -m "<요약>"`.
- 수식·지수 정의를 바꾸면 반드시 `docs/D2_shape_index_spec.md` 에 반영하고 설계서 부록 D 에 한 줄 추가.
- 추측으로 설비 사양을 만들지 말 것. 모르는 값은 `pattern_nominal/*.json` 의 `[확인필요]` 주석과 설계서 10장 질문 목록으로.
- 합성 데이터는 `scripts/gen_synthetic.py` 로만 생성하고 `data/raw/` 는 git-ignore. 생성 파라미터(시드 포함)는 `data/meta/synthetic_manifest.json` 에 기록.
- 한국어 UI 문구, 코드 주석·식별자는 영어.