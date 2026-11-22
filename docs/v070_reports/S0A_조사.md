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
