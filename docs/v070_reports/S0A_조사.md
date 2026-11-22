# S0A 조사 — 0-가 A-1 (흔적 없는 릴리스의 지금)

세부 `docs/v070/V070_S0A_흔적_없는_릴리스.md` 2장 A-1. **고치지 않고 읽은 것**이다(11/22, 점검 요청 1 을 기다리는 동안 — 시작 지시 ④).

- 대상 둘: (가) **지금의 도구로 `feat/v0.7` HEAD 를 묶으면 실릴 것**(`scripts/make_bundle.py` 의 `included()` 를 그대로 불러 `git ls-tree` 에 대고, 만들어진 프런트는 같은 코드의 `~/r2r_wt_full/frontend/dist`(`5ab9c8f`, HEAD 와 코드 같음) — 묶음을 실제로 만들지는 않음). (나) **rc8 의 묶음 가지 `d97a931`**(실제로 나간 것, 읽기만).
- 셈 스크립트: `~/r2r_v070/s0a/a1_scan.py`(저장소 밖), 결과 `~/r2r_v070/s0a/head.json` · `rc8branch.json`.
- 이 글은 금지 낱말을 직접 적지 않는다. 낱말의 갈래는 S0A 4장의 표의 줄로 부른다:

| 갈래 | S0A 4장의 줄 | 이 조사의 정규식(스크립트 안) |
|---|---|---|
| **A** | 첫 줄 — 작업 도구의 이름 · 그 도구를 만든 곳의 이름 · 지은이 줄 | 대소문자 없이 셋 |
| **B** | 둘째 줄 — 일하는 곳(한글) | 일하는 곳의 한글 낱말 둘과 그 꼴(뒤에 PC · 조사가 붙은 것, 데이터 세트 이름의 앞머리). **'집계' 같은 낱말은 걸리지 않게** 띄어쓰기 · 붙은 글자로 가름 |
| **C** | 셋째 줄 — 컨테이너 도구 | 도구 이름. `compose` 는 **단독으로 넣으면 안 됨**(아래 5-3) |
| **D** | 넷째 줄 — 코드 저장소 서비스 · 저장소 주소 | 서비스 이름 + 저장소 주인 이름 |
| **E**(새로) | 없음 — **B 와 같은 뜻의 영어 낱말 넷** | 참고로 셈. 넣을지는 8장의 물음 ① |

---

## 1. 묶음 도구가 무엇을 어떻게 싣는가

| 걸음 | 무엇 | 근거 |
|---|---|---|
| ① | `git archive <ref>` — **그 ref 에 올린 파일 전부**를 임시 폴더에 | `scripts/make_bundle.py:97-99` |
| ② | 일하는 곳의 파일로 덮어씀: `run.bat · run.sh · ports.json · .gitattributes · .vscode/tasks.json · extensions.json · settings.json` | `:38, :100-103` |
| ③ | `VERSION` = `--version` 값, **없으면 `git describe --tags --always <ref>`**(예: 지금 HEAD 는 `v0.6.0-rc8-90-g7eccc69`) | `:104, :218-219` |
| ④ | `--offline` 이면 `wheels/`(Windows CPython 3.12) | `:105-107, :76-90` |
| ⑤ | 이 저장소의 `node_modules` 를 이어 `npm run build` → `frontend/dist` | `:108-119` |
| ⑥ | zip 에 넣을 때 **빼는 목록으로 거름**(허락 목록이 아님): 폴더 `node_modules · .venv · __pycache__ …` / `data/raw · datasets · incoming · processed · logs` 는 `.gitkeep` 만 / `*.zip · StackerLayerData_* · .DS_Store · *.pyc` / `docker/ · scripts/seed_mssql.py · scripts/docker_env.py` / 비밀(`config/sites.yaml · secrets.yaml · site_stats.json · equipment_sizes.yaml · data/catalog · data/cache · *.env · *.pem · *.key · *.pfx`) / **작업 기록**(1판 U-47: `docs/rc*_reports · rc*_review · v070 · v070_reports · v070_review · RC*_PROGRESS · BUGS · DECISIONS · SCENARIOS · CHROME_CHECK · AUDIT · UI_REVIEW · IDEAS · PLAN · PRERELEASE_TEST · SPEED · ANIM_SPEED · RC8_* · V070_* · STATUS · screenshots`) | `:39-53, :58-68` |
| ⑦ | 검사(`check_bundle`): VERSION · ports.json(8010/8011) · `dist/index.html` · `assets/*.js` · `backend/app/web.py` 있음 · `.bat` 은 CRLF · 시험 전용 · 비밀 파일 없음 · wheel. **금지 낱말 · 싣는 목록의 검사는 없음** | `:144-201` |

내는 길: 태그 `v*` 를 올리면 CI(`.github/workflows/ci.yml:3-6, :119-147`)가 묶음 둘(보통 · 오프라인)을 만들어 검사하고 아티팩트로 둠 → 오프라인 zip 의 내용을 **묶음 가지**(`bundle/<판>`)에 한 커밋으로 올림 → 사용자는 저장소 서비스의 "Download ZIP" 으로 받음(`d97a931` 의 커밋 글 · `docs/rc7_review/RUN_1121_rc8.md:68`).

**빼는 목록이라서 생기는 일**: 새 파일 · 새 폴더는 저절로 실린다(예: 1판에서 생긴 `frontend/src/shell/` · `docs/CHECK_v0.7.0-rc1.md` · `docs/BACKLOG_v0.7.0.md` 이 그대로 실림 — 2장). `.gitattributes` 에 `export-ignore` 도 없다(`.gitattributes:1-3`).

## 2. 실리는 것 — (가) HEAD 를 지금 도구로 · (나) rc8 묶음 가지

| | (가) HEAD → 지금 도구 | (나) rc8 묶음 가지 `d97a931` |
|---|---|---|
| 파일 수 | **715**(올린 파일 695 + `dist` 19 + `VERSION`) | **774**(wheels 포함) |
| 맨 위 | `.gitattributes .github .gitignore .vscode CHANGELOG.md (A 갈래 이름의 지시 파일) Makefile README.md VERSION backend config data docs frontend imgs ports.json run.bat run.sh scripts` | 같음 + `wheels` |
| `docs` | **66**(1판 U-47 로 작업 기록은 빠짐) | 168 |
| 시험(`backend/tests` · `frontend/e2e` · `*.test.*`) | **248**(`backend/tests` 104 · `frontend/e2e` 96 · 단위) | 228 |
| 프런트 소스 `frontend/src` | **244** | 198 |
| 만들어진 프런트 `dist` | 19(`index.html` · `assets/` 8 · `fonts/` 10) | 9 |
| 소스 지도 `.map` | **0**(`vite.config.ts` 에 `sourcemap` 없음 = 끔) | 0 |

(가) 의 무리(파일 수): `backend/app` 78 · `backend/barshape` 47 · `backend/tests` 104 · `backend/pyproject.toml · uv.lock · .python-version` · `config/*.example.yaml` 3 · `data/meta` 6 + `.gitkeep` 5 · `frontend/src` 244 · `frontend/e2e` 96 · `frontend/public` 10 · 만드는 설정 9(`package.json · package-lock.json · tsconfig*` 3 · `vite.config.ts · eslint.config.js · playwright.config.ts · index.html · .gitignore`) · `scripts/` 9(`bench_* · e2e_fixture · gen_* 3 · make_bundle · win_noise_check · hooks/pre-commit`) · `docs/` 66 · `imgs/camera.avif` · `.github/workflows/ci.yml` · `.vscode/` 3 · 맨 위 파일들.

(가) 의 `docs` 66 의 갈래(가르기는 ⑦ A-5 — 여기서는 무엇이 있나만): 설계서 `R2R_MLCC_Stacking_Bar_Analysis_Design_v0.3.md` · 지수 정의 `D1 · D2 · D3` · `GLOSSARY` · `CHANGELOG` · 확인표 `CHECK_v0.6.0-rc7 · rc8 · CHECK_v0.7.0-rc1` · **계획 · 지시**(`PLAN_v0.6.0*` 4 · `PLAN_v2_db` · `BACKLOG_v0.7.0` · `RC6_*` 7 · `RC7_MATRIX` · `FLOW_TRACE` · `OPERATIONS_CHECK` · `ANALYSIS_STATS_*` 2 · **A 갈래 이름의 지시 파일 하나**) · `archive/` 12(옛 설계서 2 · **B 갈래 영어 이름의 현장 시험 기록 5** · 옛 와이어프레임) · `indicators/` 3 · `wire_0*` 23.

## 3. 금지 낱말 — 갈래별 수

셈의 단위: **줄**(한 줄에 여러 번이어도 1) / **파일**. 갈래의 "종류"는 파일 경로와 줄의 꼴로 가름(스크립트 `kind()` — 주석 줄 · 끝 주석은 "코드의 주석", 프런트 소스의 나머지 줄은 "화면의 글", 서버 코드의 나머지 줄은 "서버가 보내는 글 · 코드"). 어림이다(한 줄에 글과 주석이 섞이면 한쪽으로).

### 3.1 (가) HEAD 를 지금 도구로 묶으면

| 종류 | A | B | C | D | E(참고) |
|---|---|---|---|---|---|
| 화면의 글(프런트 소스) | 0 | 0 | 0 | 0 | 2 줄 / 2 파일 |
| 서버가 보내는 글 · 코드 | 0 | **5 / 2** | 0 | 1 / 1 | 20 / 15 |
| 코드의 주석 | 0 | 1 / 1 | 5 / 5 | 0 | **59 / 35** |
| 만들어진 프런트(`dist`) | 0 | 0 | 3 / 1(거짓 — 5-3) | 3 / 3(라이선스 · 라이브러리 주소) | 1 / 1(자료 열쇠 — 4장) |
| 문서(`docs` · `*.md`) | **22 / 7** | **245 / 33** | 39 / 8 | 22 / 10 | 4 / 4 |
| 시험 | 0 | 2 / 2 | 16 / 6 | 1 / 1 | 85 / 33 |
| 설정 · 실행 파일 | 0 | 8 / 2 | 14 / 4 | 64 / 5 | 24 / 5 |
| 그 밖의 코드(`scripts`) | 0 | 0 | 11 / 5 | 0 | 12 / 3 |
| **파일 이름**에 듦 | 2(맨 위 지시 파일 · `docs` 의 지시 파일) | 0 | 0 | 1(`.github/`) | 2(`scripts/gen_…_like.py` · `backend/tests/test_…_like.py`) + `docs/archive` 5 |

문서 밖에서 걸리는 파일(갈래마다, 많은 차례):
- **B**: `config/sites.example.yaml`(6줄 — 주석) · `config/secrets.example.yaml`(2) · **`backend/barshape/dbcheck.py:325, :330, :430, :434`**(DB 점검 보고의 글 — 화면 · 보고서로 나감) · **`backend/barshape/dbsource/sites.py:102`**(오류 글) · **`backend/barshape/pipeline.py:28`**(주석) · `backend/tests/rolltrend_cases.py` · `backend/tests/test_dbcheck.py:58`.
- **C**: `.github/workflows/ci.yml` · `Makefile:61-64` · `.gitignore` · `frontend/playwright.config.ts` · `scripts/`(5) · `backend/app/site_stats.py:39`(주석) · `backend/tests`(5) · `frontend/e2e/db_merge.spec.ts`.
- **D**: `frontend/package-lock.json` · `.github/workflows/ci.yml` · `.gitattributes:1`(주석) · **`backend/app/serve.py:124`**(콘솔에 나가는 안내 글 — 릴리스 받는 곳) · `backend/tests/test_serve.py` · `frontend/public/fonts/*-OFL.txt` 2 · `dist` 의 같은 글꼴 라이선스 2 + 3D 라이브러리의 주소 1.
- **E**: 엔진 주석에 많음(`backend/barshape/reference.py:26, :32, :65` · `dataset.py:161, :229, :544, :920` · `formats/stacker_fpvalue_v1.yaml:6, :12, :20` …) · 서버의 문서 문자열(`backend/app/main.py:222` · `store.py:579` · `rolltrend/summary.py:1, :61`) · 프런트 `lib/grade.ts:56`(주석).

### 3.2 (나) rc8 묶음 가지 — 실제로 나간 것

| 종류 | A | B | C | D | E(참고) |
|---|---|---|---|---|---|
| 화면의 글(프런트 소스) | 0 | 8 / 6 | 0 | 0 | 2 / 2 |
| 서버가 보내는 글 · 코드 | 0 | 9 / 6 | 0 | 1 / 1 | 23 / 17 |
| 코드의 주석 | 0 | 11 / 9 | 5 / 5 | 0 | 66 / 37 |
| 만들어진 프런트 | 0 | 6 / 3 | 3 / 1 | 1 / 1 | 1 / 1 |
| 문서 | 56 / 22 | 538 / 88 | 81 / 18 | 60 / 12 | 5 / 5 |
| 시험 | 0 | 22 / 11 | 16 / 6 | 1 / 1 | 92 / 36 |
| 설정 · 실행 파일 | 0 | 10 / 3 | 13 / 4 | 63 / 4 | 23 / 5 |
| 그 밖의 코드 | 0 | 1 / 1 | 11 / 5 | 0 | 12 / 3 |
| **파일 수 합(갈래마다)** | **22** | **127** | 39 | 19 | 106 |

S0A 1장의 셈("A 22 · B 124 · C 22 · D 15")과 A 는 같고 B · C · D 는 조금 다르다 — 이 조사는 B 에 "집-"(데이터 세트 이름) · C 에 `compose` · D 에 저장소 주인 이름을 넣어서다(정의의 차이). 1판의 H6 이 화면 · 서버의 B 를 많이 고쳐 (가) 에서는 화면의 글 B = 0.

## 4. 열쇠 · 경로 · 설정의 이름에 든 것 (바꾸면 동작이 바뀌는 곳)

| 무엇 | 어디 | 바꿀 때 |
|---|---|---|
| **자료 열쇠** E: 만약 분석 결과의 첫 열쇠 | `backend/barshape/whatif.py:226`(엔진이 내는 JSON) → `frontend/src/api.ts:322`(형) → `frontend/src/views/bar/CausePanel.tsx:165`(`rb.<열쇠>`) → `dist` 에 그대로 | **엔진의 계산 줄 옆**. U-93 "계산하는 줄은 건드리지 않는다" — 열쇠 이름은 계산은 아니나 엔진의 출력 꼴. 바꾸면 프런트 둘과 함께, 옛 이름도 읽게. **정해 주셔야 함**(6장 ②) |
| 파일 이름 E | `scripts/gen_…_like.py` · `backend/tests/test_…_like.py` · 그 시험 자료 폴더 이름(`gen_…_like.py:38, :197`) · `scripts/gen_stacker_like.py:80-83, :123` 의 머리글 이름 값 | 묶음에서 빼면 바꿀 일 없음(시험 · 만드는 도구) |
| 파일 이름 A | 맨 위의 지시 파일 · `docs/` 의 지시 파일 하나 | 묶음에서 뺌 |
| 파일 이름 E | `docs/archive/` 의 현장 시험 기록 5 | 묶음에서 뺌 |
| 폴더 이름 D | `.github/` | 묶음에서 뺌 |
| `Makefile` 의 목표 이름 · 변수 C | `Makefile:61-64`(시험 DB) | 묶음에서 빼면 바꿀 일 없음 |
| **엔진의 글을 시험이 그대로 봄** | `backend/tests/test_dbcheck.py:58` 이 `dbcheck.py:430` 의 B 낱말이 든 글을 기대함 | U-93 으로 엔진의 글을 고치면 **이 시험도 함께**(시험은 싣지 않으나 녹색이어야 함) |
| 데이터 세트 이름 B | 시드 `5888e29e79` 의 이름(로컬 자료 — 묶음에 안 실림: `data/datasets` 는 `.gitkeep` 만, `make_bundle.py:40, :62-63`) | 사진 · 확인표에 나오지 않게 새 이름의 시드(S0A 5장) |
| 설정 예시의 주석 B | `config/sites.example.yaml:10, :12, :13, :65, :67, :68` · `secrets.example.yaml:3-4` | 주석만 — 열쇠는 아님. 예시 파일은 실어야 함(5장) |

## 5. 실행에 꼭 필요한 파일 — 빼고 띄워 봄

`/tmp/s0a_exp/min/R2R` 에 아래만 두고, 저장소의 `backend/.venv` 의 Python 으로 `uvicorn app.web:app`(한 포트, :8041)을 띄움. `server-info` 의 `root` 가 그 임시 폴더임을 확인(다른 곳의 코드를 읽지 않음).

| 둔 것 | 파일 |
|---|---|
| `backend/app` · `backend/barshape` | git 의 78 · 47 |
| `backend/pyproject.toml` · `uv.lock` | `run.bat` 의 `uv sync --frozen`(`run.bat:44-46`) |
| `frontend/dist` | 19 |
| `data/meta` | 6(`pattern_nominal` · `roll_map.csv` · `maintenance.csv` · 합성 기록) |
| `data/raw · datasets · incoming · processed · logs` 의 `.gitkeep` | 5 |
| `ports.json` · `VERSION` · `run.bat` · `run.sh` | 4 |

결과(모두 200): `/` · `/roll/EQ001`(화면) · `assets/index-*.js` · `/api/settings` · `/api/datasets` · `/api/changelog` · `/api/sites` · `/api/settings/display` · `/api/ops/diagnostic.zip`. 합성 데이터 세트(`1c2dfd18de`, 합성)를 넣고 `/api/equipments/EQ01/matrix` · `…/bars` · `…/fp-run` · `…/roll-trend` 도 200. 서버 기록에 오류 0. → **위의 것만으로 뜨고 분석이 돈다.**

빠져도 뜨지만 쓰임이 있는 것:

| 파일 | 쓰임 | 빼면 | 근거 |
|---|---|---|---|
| `docs/CHANGELOG.md` | 서버가 **실행 중에 읽어** 제목 줄 · 도움말 · "바뀐 것" 창에 그 판의 절을 보임 | 빈 글(오류 아님 — 위 시험에서 50 B) | `backend/app/main.py:1574-1588`, `frontend/src/shell/TitleBar.tsx:15`, `HelpPanel.tsx:24`, `components/Changelog.tsx:20` |
| `config/*.example.yaml` 3 | DB 사이트를 처음 넣을 때 베끼는 본 — DB 점검 보고가 이 파일을 가리킴 | DB 설정을 안내할 본이 없음 | `backend/barshape/dbcheck.py:270, :292`, `dbsource/sites.py:1` |
| `wheels/` | 오프라인 PC 의 의존성 | 오프라인 PC 에서 못 뜸 | `run.bat:31, :61-95` |
| `README.md` | 설치 안내(지금 것은 싣지 않기로 — S0A 3장) | — | — |

실행에 필요 없음이 확인된 것(위 최소 묶음에 없었고 떴음): `backend/tests` · `frontend/src` · `frontend/e2e` · `frontend/public` · 프런트 만드는 설정 9 · `scripts/` · `docs/`(CHANGELOG 빼고) · `imgs/` · `.github/` · `.vscode/` · `Makefile` · `CHANGELOG.md`(맨 위) · `.gitignore` · `.gitattributes` · 맨 위 지시 파일. 단 **Windows 의 `run.bat`(오프라인 · wheels)로는 띄워 보지 않았다** — A-8(CI 의 Windows 시험)에서.

## 6. 판 이름 (A-4 의 재료)

| 곳 | 지금 | 근거 |
|---|---|---|
| 서버의 판 | `VERSION` 파일, 없으면 `git describe --tags --always --dirty`, 없으면 `dev` | `backend/app/paths.py:81-91` |
| 묶음의 `VERSION` | `--version` 을 주지 않으면 `git describe` — **`v0.6.0-rc8-90-g7eccc69` 꼴**(커밋 해시) | `make_bundle.py:104, :218-219` |
| CI 의 묶음 | 태그면 태그 이름, 손으로 돌리면 `manual-<번호>` | `ci.yml:123-124` |
| 화면에 보이는 곳 | 제목 줄(`TitleBar.tsx:15`) · 도움말 › 정보(`HelpPanel.tsx:24`) · ① 데이터 화면의 서버 줄(`LoadView.tsx:225` — **판 · 프로젝트 폴더의 전체 경로 · 데이터 · 설정 · 로그 폴더**) · 진단 zip(`/ops/diagnostic.zip`) | |

① 의 서버 줄은 PC 의 폴더 경로(사용자 이름이 든 경로일 수 있음)를 보인다 — 금지 낱말은 아니나 "흔적"의 갈래인지 8장 물음 ④.

## 7. 그 밖에 본 것 · 함정

| # | 본 것 | 근거 |
|---|---|---|
| 7-1 | **`compose` 를 C 의 낱말로 넣으면 안 됨** — 3D 라이브러리의 함수 이름(`Matrix4.compose`)이 만들어진 프런트에 셋. 검사의 낱말은 "도구 이름 + compose 가 붙은 꼴"로 | `dist/assets/BarView-*.js`(grep) |
| 7-2 | D: 글꼴 라이선스(`*-OFL.txt`)와 라이브러리의 오류 안내 주소가 `dist` 에 남음 — 허락 목록감(까닭: 바깥 라이선스 · 라이브러리 글) | `frontend/public/fonts/*-OFL.txt`, `dist/assets/BarView-*.js` |
| 7-3 | 서버가 콘솔에 "릴리스 받는 곳"으로 D 를 적음 — 화면의 글과 같은 무게로 고칠 것(A-6) | `backend/app/serve.py:124` |
| 7-4 | 묶음 가지를 "Download ZIP" 으로 받으면 폴더 이름이 `<저장소>-<가지>` 꼴(저장소 서비스의 버릇) — 흔적인지 사용자가 정할 일 | 서비스의 동작(추정 — 이번에 받아 보지 않음) |
| 7-5 | 묶음 가지의 커밋 글 · 지은이(S0A 5장에 있음) | `d97a931` |
| 7-6 | 묶음 검사(`check_bundle`)는 있는 것과 빠진 것만 봄 — 금지 낱말 · 싣는 목록 검사는 0 | `make_bundle.py:144-201` |
| 7-7 | `.vscode/` 3개를 일부러 덮어 실음(②) — 실행에 필요 없음이 5장에서 확인됨 | `make_bundle.py:38` |
| 7-8 | 엔진의 글 B 셋(`dbcheck.py` · `dbsource/sites.py` · `pipeline.py`) 가운데 `dbcheck.py:430, :434` 은 DB 점검 보고(사용자가 보는 글) | 3.1 |

## 8. 정해 주셔야 할 것 (검토자 · 사용자 — ⑦ 전에)

| # | 물음 | 권고 | 답이 없으면 |
|---|---|---|---|
| ① | **E(영어로 된 일하는 곳)도 금지 낱말인가** — U-83 의 뜻("일하는 곳의 구분이 보이지 않게")으로는 같은 구분. 셈: (가) 에서 주석 59줄 · 서버 글 20 · 시험 85 · 설정 24 · `dist` 1 · 파일 이름 7 | 넣는다 — 다만 엔진 주석(U-93)의 손볼 줄이 크게 늘어 A-6 의 양이 B 만일 때의 몇 배 | B 만으로 A-2 ~ A-7 을 하고, E 는 목록으로 남겨 검토를 받음 |
| ② | 엔진 출력의 **자료 열쇠** E(4장 첫 줄)를 바꾸는가 | 바꾸지 않는다(계산 옆 · 출력의 꼴). E 를 금지로 하면 허락 목록에 까닭과 함께 | 그대로 둠 |
| ③ | `docs/CHANGELOG.md` 를 실행 중에 읽음 — 싣는 것으로 두는가, 사용자가 보는 바뀐 것을 새로 써서 그 자리에 두는가 | S0A 3장대로 "사용자가 보는 바뀐 것"을 새로 써서 같은 자리(또는 서버가 읽는 길을 바꿈) | 새로 써서 같은 자리 |
| ④ | ① 데이터 화면의 서버 줄(폴더 전체 경로)은 흔적인가 | 흔적 검사의 대상이 아님(PC 마다 다름) — 다만 사진 · 확인표에 찍히지 않게 | 그대로 |
| ⑤ | 묶음 가지 + "Download ZIP" 의 폴더 이름 | 사용자가 정함 | 지금처럼 |

---

## 9. ⑦ 에서 한 것 (REVIEW_S1_1 3장 · REVIEW_S1_1b A-9) — 점검 요청

| # | 무엇 | 어디 | 받는 법 |
|---|---|---|---|
| A-2 | **허락 목록**: 싣는 것만 적음(`include` · `map` · `made` · `exclude`). 새 파일은 저절로 실리지 않음. 비밀 · 시험 DB 도구는 목록이 무엇이라 해도 빠짐 | `config/bundle_manifest.json`, `scripts/make_bundle.py` 의 `manifest()` · `included()` | `test_bundle_trace.py::test_only_the_manifest_ships` |
| A-3 | **흔적 검사**: 만든 ZIP 을 **그대로** 읽음 — 낱말 다섯 갈래(A · B · E · C · D) · 파일 이름 · 소스 지도 · ZIP 의 설명 · 덧붙인 정보(extra) · 만든 PC 의 집 폴더 경로. 걸리면 ZIP 을 지우고 곳마다 말함. 허락 목록은 줄마다 까닭(없으면 그 자체가 걸림) + 자료 열쇠는 **둘레 글**까지 맞아야 함(같은 낱말의 주석은 통과 못 함) | `config/trace_words.json`, `scripts/trace_check.py`, `make_bundle.py` 의 `build()` 끝 | `test_bundle_trace.py` 48 |
| A-4 | **판 이름**: `--version` 은 꼭 줌 · `0.7.0-d1124` · `0.7.0-rc1` 의 꼴만(앞의 v 는 뺌), 커밋 번호(`-g<해시>`) · `dirty` · `manual-…` 거절. CI 는 태그 이름 또는 `0.0.0-ci<번호>` | `make_bundle.py` 의 `clean_version()`, `.github/workflows/ci.yml:124, :165` | `test_clean_version` · `test_version_with_a_repository_trace_is_refused` |
| A-5 | `docs` 를 가름 — 아래 10장. 싣는 것은 사용자용 `README.txt` · `docs/CHANGELOG.md`(서버가 실행 중에 읽는 그 자리)뿐, 둘 다 `packaging/` 에서 새로 씀(REVIEW_S1_1 3장 ③) | `packaging/README.txt` · `packaging/CHANGELOG.md` | 묶음을 풀어 `/api/changelog` = "v0.7.0 시험판"(띄워 봄) |
| A-6 | 남은 낱말 고침: `backend/app` 18 파일 · `barshape/dbsource` 6 파일(엔진 키에 들지 않음) · 설정 예시 둘 — **주석과 글만**(바뀐 .py 33개 모두 주석 · 문자열을 뺀 코드 토큰이 HEAD 와 같음 — 토큰 비교 스크립트). `serve.py` 의 콘솔 안내 "릴리스 ZIP(Sherlock_BARo_ANDA_<판>.zip)". **엔진 키에 드는 엔진 파일 10개 · 27줄은 멈춤** → `PROPOSAL_1122_엔진의_글과_엔진_키.md` | 커밋 `1f38d09` | 흔적 검사가 그 27줄만 걸어 HEAD 로는 묶음이 안 만들어짐(일부러) |
| A-7 | 검사 자체의 시험: 심은 낱말마다 걸림(대소문자 · B 갈래의 띄어 쓴 꼴과 붙여 쓴 꼴 · 붙은 꼴) · 보통 낱말은 통과(`집계` 같은 낱말 · 'B 갈래 낱말을 품은 다른 낱말'(수집 + 조사) · `decompose` · `this.compose(` · `accompanying` · `homepage`) · 까닭 없는 허락 줄 · 둘레 글 · 맨 위 폴더 둘 · ZIP 설명 | `test_bundle_trace.py` | 녹색 |
| A-8 | 인터넷 없는 Windows — **엔진 쪽을 정한 뒤**(지금은 CI 의 묶음 단계에서 검사가 걸림). 정하면 CI 릴리스 실행 한 번(U-58) | — | — |
| A-9 | **깨끗한 이름의 ZIP**: `release/Sherlock_BARo_ANDA_<판>.zip`(오프라인 = 내는 것), 인터넷이 필요한 것은 `…_net.zip`. 안의 맨 위 폴더 `Sherlock_BARo_ANDA_<판>/` 하나 | `make_bundle.py` 의 `zip_name()` · `build()` | 아래 |

**A-9 · A-9가 — 실제로 만들어 풀어 봄**: 엔진 패치를 넣은 **버리는 일하는 곳**(`git worktree`, 올리지 않음, 끝나고 지움)에서 `make_bundle --version 0.7.0-dtest` → `Sherlock_BARo_ANDA_0.7.0-dtest_net.zip` 167 파일 · 4.5 MB · 흔적 검사 깨끗함. `zipinfo -v`: 167 파일 모두 "operating system of origin: Unix" · **extra field 0 바이트**(소유자 uid · gid 없음) · 파일 설명 없음 · ZIP 설명 없음 · 시각은 만든 때(분까지). 압축을 푼 글 전체에서 집 폴더 경로 0. 맨 위: `backend config data docs frontend ports.json README.txt run.bat run.sh VERSION`. 푼 폴더에서 서버를 띄워 `/` · `/api/server-info`(판 `0.7.0-dtest`) · `/api/changelog` · `/api/settings` · `/api/datasets` 모두 200. 오프라인 묶음(wheels)은 만들지 않음 — rc7 의 오프라인 ZIP 이 108 MB.

## 10. A-5 — `docs` 를 가름 (지금 저장소에 올린 `docs` 83 파일 가운데 작업 기록 밖의 66)

| 갈래 | 파일 | 묶음에 |
|---|---|---|
| **싣는다**(사용자용으로 새로 씀) | `packaging/CHANGELOG.md` → `docs/CHANGELOG.md` · `packaging/README.txt` → `README.txt` · (날마다) 오늘의 확인표 — 아직 넣는 길 없음(첫 시험판 전에 `map` 에 한 줄) | 실림 |
| **도움말로 갈 것**(8단계에서 html — 그때까지 싣지 않음) | 설계서 `R2R_MLCC_Stacking_Bar_Analysis_Design_v0.3.md` · 지수 정의 `D1_data_schema.md` · `D2_shape_index_spec.md` · `D3_conclusion_rules.md` · `GLOSSARY.md` · `indicators/` 3 · 분석 해설 `RC6_DESIGN_ROLL_TREND.md` · `RC6_CAUSE_ANALYSIS.md` · `RC6_ANIMATION.md` · `RC6_INTERACTION.md`(조작 — 이르게, U-84) · `RC6_MULTIWINDOW.md` · `RC7_MATRIX.md` · `OPERATIONS_CHECK.md` · `ANALYSIS_STATS_LAYOUT.md` | 안 실림 |
| **싣지 않는다** | 계획 · 지시(`PLAN_v0.6.0*` 4 · `PLAN_v2_db.md` · `BACKLOG_v0.7.0.md` · A 갈래 이름의 지시 파일 · `FLOW_TRACE.md` · `ANALYSIS_STATS_MEMO.md`) · 검증 기록(`RC6_CAUSE_VALIDATION.md` · `RC6_ROLLTREND_VALIDATION.md`) · 지난 확인표(`CHECK_v0.6.0-rc7` · `rc8` · `CHECK_v0.7.0-rc1`) · 지금의 `CHANGELOG.md`(과정이 적힘) · `archive/` 12 · 와이어프레임 `wire_0*` 23 | 안 실림 |

(가름은 지금 허락 목록이 이미 지킨다 — `docs/` 는 `map` 의 하나만. 위 표는 8단계 도움말과 확인표의 자리를 위해 남김.)

## 11. A-9 — 사용자가 현장에서 ZIP 을 받는 길 (견줌)

크기: 오프라인 ZIP ≈ 108 ~ 115 MB(rc6 · rc7 의 것, `release/`). 날마다면 한 주 ≈ 0.6 GB.

| | (가) 태그에 붙인 릴리스 파일 | (나) 묶음 가지에 ZIP 을 넣음 | (다) CI 의 아티팩트 | (라) 저장소 밖(사내 공유 · USB 등) |
|---|---|---|---|---|
| 인터넷 없는 PC 로 옮기기 | 받는 PC 에서 내려받아 USB 등으로 — 지금과 같음 | 같음 | 같음 | 사용자의 길 그대로 |
| 받는 화면에 보이는 것 | 저장소의 릴리스 쪽(저장소 · 태그 이름이 쪽에 보임). **파일 이름은 깨끗함** | 저장소 · 가지 이름이 쪽에 보이고, Download ZIP 을 쓰면 다시 `<저장소>-<가지>` 폴더 — 쓰지 않고 파일만 받아도 쪽은 같음 | 실행 기록 쪽. 받으면 `release-bundles.zip` 안에 우리 ZIP 이 **한 겹 더** | 없음 |
| 날마다 쌓임 | 판마다 파일 하나. 저장소의 역사에는 안 들어감(추정 — 서비스가 릴리스 파일을 저장소 크기와 따로 셈). 오래된 것은 지울 수 있음 | **역사에 남아 저장소가 날마다 ~110 MB 불어남** · 서비스의 파일 하나 한도(100 MB 로 알려짐 — 추정, 확인 안 함)에 걸려 **올라가지 않을 수 있음** | 14일 뒤 저절로 지워짐(`ci.yml:147`) · 로그인 필요 | 사용자가 관리 |
| 지금의 CI 와 | 태그를 올리면 이미 묶음을 만듦 → **"릴리스에 올림" 한 걸음만 더**. 계획 6.8 의 `v0.7.0-d<월일>`(태그는 판마다 한 번)과 맞음 | 묶음을 만든 뒤 가지에 커밋하는 손일 | 그대로 됨(지금도 만듦) | 내려받아 옮기는 손일 |
| 남는 흔적 | 릴리스 쪽의 글(우리가 씀) | 가지의 커밋 글 · 지은이 | 실행 기록 | 없음 |

**권고: (가)** — 태그마다 "미리 보기" 릴리스 하나에 `Sherlock_BARo_ANDA_<판>.zip` 하나만 붙이고, 쪽의 글은 오늘의 확인표 요약(흔적 검사에 걸리지 않게). (나)는 크기 한도와 역사가 불어나는 것 때문에 날마다에 맞지 않음. (다)는 한 겹 더 싸여 "깨끗한 이름"(U-95)이 어긋남. (라)는 사용자가 원하시면 (가)와 함께.
정해 주실 것: (가)로 가도 되는가 — 답이 없으면 첫 시험판(화 11/24)은 (가). 묶음 가지(`bundle/…`)는 만들지 않음(A-9나 — `bundle/v0.6.0-rc8` 은 그대로).

---

## 12. 검토 2(REVIEW_S1_2)를 반영 — 점검 요청 (커밋 `b97e80e`)

### 12.1 S1-13 — 엔진의 고친 줄 (10 파일 · 27줄 + 시험의 기대 글 하나)

갈래: **문서 문자열 15 · 주석 5 + yaml 주석 3 · 나가는 글 4**(= 27, 시험의 기대 글 하나는 따로 — 검토 4 의 바로잡음). 옛 글은 낱말을 가려 적음(`c…y` · `(B)`).

| 파일 | 줄 | 갈래 | 앞 → 뒤(바뀐 곳 둘레) |
|---|---|---|---|
| `barshape/cause.py` | 6 | 문서 문자열 | ` point (the c…y margin's ca` → ` point (the standard margin's ca` |
| `barshape/cause.py` | 7 | 문서 문자열 | `nt from the c…y Datum of it` → `nt from the standard Datum of it` |
| `barshape/dataset.py` | 161 | 문서 문자열 | `t (FP − the c…y Datum)."""` → `t (FP − the standard Datum)."""` |
| `barshape/dataset.py` | 229 | 문서 문자열 | `DB segment (c…y formula, of` → `DB segment (standard formula, of` |
| `barshape/dataset.py` | 544 | 주석 | `# c…y-scale recom` → `# site-scale recom` |
| `barshape/dataset.py` | 920 | 문서 문자열 | `a c…y-scale day's` → `a site-scale day's` |
| `barshape/dbcheck.py` | 325 | 나가는 글 | `S 설정 확인, 또는 (B) 규정이 허용하면 si` → `S 설정 확인, 또는 현장 규정이 허용하면 si` |
| `barshape/dbcheck.py` | 330 | 나가는 글 | `화되지 않았습니다 — (B) 보안 규정 확인(부산` → `화되지 않았습니다 — 현장 보안 규정 확인(부산` |
| `barshape/dbcheck.py` | 430 | 나가는 글 | `"    마진율 재현((B) 공식, {varian` → `"    마진율 재현(표준 공식, {varian` |
| `barshape/dbcheck.py` | 434 | 나가는 글 | `}층부터라 1~20층((B) Datum)이 없어 ` → `}층부터라 1~20층(표준 Datum)이 없어 ` |
| `barshape/diag.py` | 1 | 문서 문자열 | ` out of the c…y PC (2-10):` → ` out of the production PC (2-10):` |
| `barshape/formats/__init__.py` | 175 | 문서 문자열 | `FF removed (c…y files start` → `FF removed (site files start` |
| `barshape/formats/stacker_fpvalue_v1.yaml` | 6 | 주석(yaml) | `# (c…y export 2026` → `# (site export 2026` |
| `barshape/formats/stacker_fpvalue_v1.yaml` | 12 | 주석(yaml) | `rators ':' (c…y zip members` → `rators ':' (site zip members` |
| `barshape/formats/stacker_fpvalue_v1.yaml` | 20 | 주석(yaml) | `# C…y export (202` → `# Site export (202` |
| `barshape/margin.py` | 1 | 문서 문자열 | `"""C…y margin rate` → `"""Standard margin rate` |
| `barshape/margin.py` | 3 | 문서 문자열 | `nt from the c…y Datum of th` → `nt from the standard Datum of th` |
| `barshape/pipeline.py` | 28 | 주석 | `official N ((B) 정의) of ever` → `official N (표준 정의) of ever` |
| `barshape/pipeline.py` | 42 | 문서 문자열 | `4. the c…y Datum (odd ` → `4. the standard Datum (odd ` |
| `barshape/reference.py` | 26 | 주석 | ` §2.1): the c…y Datum only ` → ` §2.1): the standard Datum only ` |
| `barshape/reference.py` | 32 | 주석 | `M_N = 20  # c…y Datum: laye` → `M_N = 20  # standard Datum: laye` |
| `barshape/reference.py` | 65 | 문서 문자열 | `"""C…y Datum: per ` → `"""Standard Datum: per ` |
| `barshape/reference.py` | 97 | 문서 문자열 | `nt from the c…y Datum, for` → `nt from the standard Datum, for` |
| `barshape/whatif.py` | 13 | 문서 문자열 | `tead of the c…y Datum — the` → `tead of the standard Datum — the` |
| `barshape/whatif.py` | 15 | 문서 문자열 | ` always the c…y Datum. < 40` → ` always the standard Datum. < 40` |
| `barshape/whatif.py` | 218 | 문서 문자열 | `N) with the c…y Datum, the ` → `N) with the standard Datum, the ` |
| `barshape/whatif.py` | 236 | 주석 | `kept as the c…y judges them` → `kept as the standard judges them` |
| `tests/test_dbcheck.py` | 58 | 시험의 기대 글 | `ert "마진율 재현((B) 공식, Y 방향)" ` → `ert "마진율 재현(표준 공식, Y 방향)" ` |

**나가는 글 넷(`dbcheck.py:325 · :330 · :430 · :434`)**: ① 가는 곳 = `python -m barshape.dbcheck <사이트>` 의 **콘솔**(DB 점검 보고 — 사람이 읽음, 파일 · 데이터 세트에 쓰지 않음, 서버가 부르지 않음: `grep -rn dbcheck backend/app frontend/src` 0) ② 옛 글을 글자로 견주는 곳 = **`backend/tests/test_dbcheck.py:58` 하나**(함께 고침). 프런트 · 다른 시험 · e2e 0. **데이터 세트에 저장되는 글 0** — 그래서 넷 모두 넣음.

### 12.2 S1-14 — 대조 시험

| | |
|---|---|
| 데이터 세트 | 파일 `6a7d96c068`(stacker_fpvalue_v1, bar 221 — 만든 것) · DB `4e9277c14a`(mssql_barsdata_v1, bar 49). 원본은 건드리지 않고 복사본을 `dataset.ingest(…, recompute_all=True)` 로 고치기 전 · 뒤 두 번 |
| 표 | 8 갈래 × 2 = **16 표**: `segments · layers · bar_features · layer_disp · epoch_table · db_rows · bar_segments · bar_events` |
| 결과 | **16 표 모두, 숫자 열 · 글 열 모두 다름 0**(행 수 같음 — 층 표 132,860 · 6,061 행, bar 지수 표 숫자 열 407 · 424). 비교 스크립트의 결과 `~/r2r_v070/s0a/parity_cmp.txt` |
| 엔진 키 | 고치기 전 `b16213a5aedde745`(파일) · `29ccf96688729e3f`(DB) → 뒤 **`511ea7ada3a7b25d` · `79944dc423721b3c`** (`engine_key_before.txt` · `_after.txt`) |
| 엔진의 단위 시험 · 대조 | `test_consistency` · `test_parity` · `test_dbcheck` · `test_engine_fingerprint` · `test_bundle_trace` · `test_serve` 123 녹색. 전체 pytest 는 아래 12.5 |
| 코드 토큰 | 바뀐 10 .py 의 주석 · 문자열을 뺀 토큰열이 HEAD 와 같음(0 파일 다름) |

### 12.3 S1-15 · S1-16

- `backend/tests/test_engine_fingerprint.py`: 엔진 키가 읽는 파일 32개(맨 위 .py · .json · `formats/` 의 .py · .yaml, 줄 끝 LF)의 SHA-256 = `e423fe63…93a5`. 다르면 "엔진 파일이 바뀌었다 — 현장의 데이터 세트가 다시 계산된다 …" 로 떨어짐. 두 번째 시험이 `engine_key()` 의 glob 넷이 그대로인지 봄(새 엔진 파일이 둘 다에 듦).
- `trace_words.json` 의 `pending` 지움(시험의 건너뜀도). `whatif.py` 의 자료 열쇠 허락 줄은 그대로.

### 12.4 S1-20 ~ S1-24 · S1-18

| # | 한 것 | 시험 |
|---|---|---|
| S1-20 | 낱말 갈래 **F 만든 PC 의 경로**: `/Users/<이름>/` · `<드라이브>:\Users\<이름>`(역빗금 하나 · 둘 다) · `/home/<이름>/` | 넷 |
| S1-21 | 갈래 **G 전자우편** | 하나 |
| S1-22 | ZIP 안 모든 파일의 시각 = **그 커밋의 날 00:00**(`git show -s --format=%cs <ref>`). 검사도 "시각이 다른 파일"을 걸음. **같은 원본에서 두 번 만든 ZIP 이 바이트까지 같음**(`2b31afd0fb48` 두 번) | 하나 |
| S1-23 | `backend/app/display.json:10` → "개발 환경(120 Hz 화면)에서 재면". 이 글은 `/settings/display` 의 JSON 에는 실리나 화면에 그리는 곳 없음(`DisplayPanel.tsx` 에 밑줄 열쇠를 쓰는 곳 0 — 코드로 봄) | — |
| S1-24 | js · css · mjs 의 `sourceMappingURL=` 줄을 걸음 | 하나 |
| S1-25 | `ci.yml` 의 걸음 이름과 주석 둘을 고침(픽스처 이름 `…_like` 은 식별자라 둠) | — |
| S1-18 | `ci.yml` 묶음 작업: `v0.7.0-d*` · `v0.7.0-rc*` 태그에서만 `gh release create <태그> Sherlock_BARo_ANDA_<판>.zip --prerelease`, 쪽의 글 "Sherlock BARo ANDA <판> — 확인표를 함께 드립니다." · 그 작업만 `contents: write`. **돌리지 않음**(S1-19) | — |

실제 HEAD 로 만든 묶음: `Sherlock_BARo_ANDA_0.7.0-dtest_net.zip` 167 파일 · 흔적 검사 깨끗함 · 모든 파일 `26-Nov-22 00:00`.

### 12.5 A-8 · 전체 시험

| 무엇 | 결과 |
|---|---|
| 로컬 전체 pytest(`b97e80e`) | 838 녹색 · **1 빨강**: `test_engine_key.py::test_engine_key_is_rc4` — rc4 부터 엔진 키 값을 붙들어 온 시험이 이번 고침을 잡음(내가 미리 돌린 시험 묶음에 없었음). 받은 (가)의 바뀜이라 값을 새 키로 고치고 시험 이름을 `…_is_the_accepted_one` 으로, 그 시험의 규칙대로 설계서 부록 D v0.3.45 · D2 에 한 줄(커밋 `1cdd58e`). 그 시험의 주석이 다시 계산을 **현장 규모 하루치 3 ~ 4분**으로 적고 있어 제안의 "≈ 1분"을 바로잡음 |
| CI 릴리스 실행 ①(`44985968011`, `b97e80e`, 태그 없이 `workflow_dispatch`) | 묶음 둘 · Windows 오프라인 스모크 · DB 2019 · 2022 녹색 / ubuntu pytest 빨강(위의 시험) → 문 빨강. Windows pytest 는 ② 가 취소 |
| **CI 릴리스 실행 ②(`44986694503`, `1cdd58e`)** | **모두 녹색 — 릴리스 문(ubuntu pytest · DB 2019 + 2022 · Windows pytest · Windows 오프라인 스모크) 녹색**. 묶음 둘(`Sherlock_BARo_ANDA_0.0.0-ci<번호>`)이 흔적 검사를 지남 · 인터넷 없는 Windows 에서 run.bat 으로 뜸(A-8) |

U-58: CI 를 두 번 돌림 — ① 이 받은 바뀜을 지키는 시험에 걸려서. 미리보기 릴리스 걸음은 태그가 없어 돌지 않음(S1-19 대로).
