# Sherlock BARo ANDA (바로 안다) — R2R_Stacking_Analysis

> 표시 이름 **Sherlock BARo ANDA** — **B**ar **A**lignment & **R**egistration **o**bserver · **An**alysis & **D**iagnosis **A**ssistant. 쌓는 즉시, 바로 안다. (저장소·묶음 파일·폴더 이름은 `R2R_Stacking_Analysis` 그대로)

R2R MLCC 적층 설비의 피듀셜 마크 4점 좌표(카메라별 상대좌표, 9컬럼 CSV)로 bar 의 3D 형상을 **변위 기반**으로 재구성·정량화하는 Web 분석 시스템 — Phase 1 MVP.
설계: [`docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.3.md`](docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.3.md) · 데이터·로드 규칙: [`docs/D1_data_schema.md`](docs/D1_data_schema.md) · 지수 정의: [`docs/D2_shape_index_spec.md`](docs/D2_shape_index_spec.md)

> **⚠ 임계값 기준**: 현재 임계값은 **합성 잡음 σ = 1.5 µm, 레버 암 a = b = 5 mm** (600층) 기준이며 **실데이터 투입 시 재보정 필요**. 해당 값: 라벨 실무 하한(tilt 2.5 µm/100층, bow 1.5 µm, twist 0.25 µrad/층, zigzag 1 µm, periodic 1.5 µm), 마크 오검출 LOO 15 µm, epoch 계단 50 µm, 리본 주의/경고 한계 — `backend/barshape/thresholds.json`, `frontend/src/config/thresholds.json`. 통계적 판정 기준(|t|>3 / 2, Wald χ²(2), HAC)은 잡음 수준에 자동 적응하지만, 단일 bar 검출 한계(호리병 ~44 ppm)는 σ/a 에 비례해 달라진다. 근거: [D2](docs/D2_shape_index_spec.md) 4절.

## 현재 버전 — v0.5.0 (정식)

| 항목 | 내용 |
|---|---|
| 받는 곳(회사) | 브랜치 **`bundle/v0.5.0`** → Code → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0.zip · Releases [v0.5.0](https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0) 의 `…_v0.5.0_offline.zip`(같은 내용) |
| 설치·점검 | [docs/OPERATIONS_CHECK.md](docs/OPERATIONS_CHECK.md) "운영 점검표"(설치 · dbcheck · 로드 · 화면 점검) |
| 바뀐 것 | [CHANGELOG.md](CHANGELOG.md) |
| 다음 작업 | v0.6.0 — [docs/PLAN_v0.6.0.md](docs/PLAN_v0.6.0.md)(Grade 품질 표시와 마진·Grade 원인 분석), 작업 브랜치 `feat/v0.6` |
| 작업 상태 | [docs/STATUS.md](docs/STATUS.md) |

## 실행

> **운영 방식: 서버 공유, 로그인 없음 — 접속 가능한 모든 사람이 데이터를 볼 수 있음.** 데이터셋은 서버에 보관되고 모두가 함께 본다. 어떤 데이터셋·계산 기준을 볼지는 브라우저마다 따로 고른다(주소에 남음). 삭제·롤 보정은 모든 사람에게 적용된다(D1 §14). 공용 서버 1대에서 실행하고 다른 PC 는 브라우저로 `http://<서버>:8010` 에 접속한다. 로드는 서버에서 한 번에 하나씩 돌고(나머지는 "대기 n번째"), DB 에 접속하는 것은 서버뿐이다.

필요: [uv](https://docs.astral.sh/uv/) (Python 3.12 자동 설치), Node 18 이상(개발 PC 는 Node 24 / npm 11 로 확인).

```bash
make install   # backend uv sync + frontend npm install
make gen       # 합성 CSV 240개 → data/raw/, meta → data/meta/
make api       # FastAPI  http://127.0.0.1:8011  (최초 기동 시 지수 계산 ~5 s, 이후 parquet 캐시)
make web       # Vite     http://localhost:8010  (/api → :8011 프록시)
make test      # pytest (생성기·지수 엔진·API) + vitest (브러시 로직, TZ=Asia/Seoul)
make e2e       # Playwright (로컬 Chrome, 화면 :18010 · API :18011): 고정 fixture 데이터셋 — 서울·UTC 브라우저 시간대
make build     # 프론트 프로덕션 빌드
make serve     # 분리 모드: 화면 :8010 (빌드된 프론트 + /api 프록시) · API :8011 — 실행 시 Node 불필요 (= ./run.sh)
make bundle    # 릴리스 묶음 zip → release/ (소스 + frontend/dist + run.bat/run.sh + .vscode)
make gen-stacker   # 실설비 형식 합성 파일 → data/stacker_like/upload (함정 포함, 정답 manifest)
make inspect FILES="a.zip b.csv"   # 파일 점검 (읽기 전용)
```

**DB 연동 개발용 SQL Server (Docker, 테스트 전용 — 릴리스 묶음에 넣지 않음)**: `make db-up`(처음이면 `docker/.env` 에 SA·읽기 계정 비밀번호를 무작위로 만듦, git 제외) → `localhost:11433` 에 SQL Server 2022(TLS 강제) → `make db-seed` 로 합성 `log.BarsData` 를 채움(회사 규모: `python scripts/seed_mssql.py --scale 3h|1d`). SQL Server 2019 를 옆에 띄우려면 `docker/compose.yml` 머리말의 `MSSQL_IMAGE=…2019-latest MSSQL_CONTAINER=r2r-mssql19 MSSQL_PORT=11434` 명령. Mac(arm64)은 Docker Desktop 설정 "Use Rosetta for x86_64/amd64 emulation" 을 켠다(amd64 이미지 에뮬레이션). 끄기 `make db-down`.

**CI 는 두 종류다.** **평소**(브랜치 push·PR): ubuntu pytest + DB pytest(SQL Server 2019·2022)만 돈다 — Windows·묶음 작업 없음. **릴리스**(`v*` 태그 push 또는 GitHub Actions 화면의 ci → "Run workflow" 수동 실행): 위에 더해 Windows pytest + Windows 오프라인 묶음 run.bat 스모크 + 묶음 2종(일반·오프라인) 생성과 `--check`(아티팩트 `release-bundles`). `release-gate` 는 릴리스 실행에서만 평가하며 필수 = ubuntu pytest, DB 2019, DB 2022, Windows pytest, Windows 오프라인 스모크. **회사용 버전이 필요할 때 할 일 = 태그 만들기 또는 Actions 에서 수동 실행.** DB pytest 는 매 실행마다 SA 비밀번호를 무작위로 만들어 Docker SQL Server 를 띄운다(저장된 비밀 없음). 같은 브랜치에 새로 push 하면 이전 실행은 자동 취소된다. macOS 작업은 없다.

포트는 저장소 루트의 `ports.json` 한 곳에서 정한다: **web 8010 · api 8011 (회사 배정 포트)**, e2e 18010 · 18011. 백엔드(`app/ports.py`)·vite·Playwright·Makefile·묶음 검사가 모두 이 파일을 읽고, 환경변수 `R2R_WEB_PORT` / `R2R_API_PORT` 가 우선한다.

브라우저에서 (bar 번호는 seed 20261029 의 현재값 — 기준은 `data/meta/synthetic_manifest.json` 의 `acceptance_bars`, `epoch_jumps`, `waist_episodes`):
- **③ Bar 3D** `http://localhost:8010/bar/EQ03/44` — 합성 정답 tilt(15 µm/100층, 35°) + waist(−45 ppm).
- **② 롤 보기** `http://localhost:8010/roll/EQ03` — 롤 매트릭스(행 = 롤, 열 = 롤 안 위치, bar 1 오른쪽). 합성 데이터셋의 롤은 `data/meta/roll_map.csv` 를 따른다(배지 "roll_map.csv", 정지 시간 재추정·수동 보정은 쓰지 않음).
- **③ Bar 3D** 는 매트릭스 셀을 누르면 열린다.

`data/raw/` 에 합성 CSV(`EQnn_BARnnnn.csv`)를 넣고 `POST /datasets/scan?force=true` 하면 재계산된다. 실설비 파일은 아래 순서로 ① 화면에서 올린다.

## DB(SQL Server) 연동 — v0.5 기본 입력

① 데이터 로드의 위쪽 "DB 에서 로드" 가 기본이고, 파일 로드는 아래 "파일로 로드 (보조)" 에 있다. 규칙: [D1 §15](docs/D1_data_schema.md). 설치·점검: [docs/OPERATIONS_CHECK.md](docs/OPERATIONS_CHECK.md).

1. **사이트 설정**: `config/sites.example.yaml` → `config/sites.yaml` 로 복사하고 host·database·user·tz 를 적는다. 컬럼 이름·자료형이 다르면 그 사이트의 `columns:` 만 고친다(코드 수정 없음). 새 사이트는 `dbcheck <사이트> --columns` 가 실제 컬럼과 columns 후보를 보여 준다. 선택 설정: `encrypt: require | prefer | off`(기본 prefer), `download_connections: 1–3`(기본 2), `query_timeout`, `rows_per_s` — D1 §15-1.
2. **비밀번호**: `config/secrets.yaml`(`<사이트>: <비밀번호>`, 예시 `secrets.example.yaml`) 또는 환경변수 `R2R_DB_PW_<사이트 대문자>`. **sites.yaml·코드·문서에는 쓰지 않는다**(서버가 거부, pre-commit 훅과 묶음 검사가 막음). 두 파일과 `config/site_stats.json`(속도 실측)·`data/catalog/`(설비 목록 캐시)는 git·릴리스 묶음에서 빠진다. 조회 전용 계정이면 충분하다.
3. **점검**: `cd backend && uv run python -m barshape.dbcheck <사이트>` — [1] TCP 도달 [2] 로그인(드라이버·암호화·지연·서버 이름 2019/2022) [3] 테이블·컬럼 ↔ 매핑, 인덱스 목록과 필요 인덱스 [4] 최근 1시간/1일 행·설비·모델 [5] 샘플 bar 의 카메라·ENABLE·AB_STACK·마진율 재현. 실패한 단계와 조치를 출력하고 종료 코드 = 실패 단계. 비밀번호·측정값은 출력하지 않는다. 오류가 나면 화면의 요청 ID 와 `uv run python -m barshape.diag` 한 줄(마스킹됨)을 전달한다.
4. **로드**: 사이트·설비·모델(부분 일치)·기간(24시간, 프리셋 오늘/−1d/−3d/−1w, **[다음 1시간 →]**)·경계(기본 "시각으로 자르기", 롤 완결은 고급) → [조회 미리보기](단계·예상 시간·[취소]) → [로드]. 폼은 사이트별로 이 브라우저에 기억된다. 대상은 [새 데이터셋으로 | 기존 데이터셋에 추가 ▾](기본 = 그 사이트에서 마지막으로 로드한 데이터셋). 같은 내용은 건너뛰고 행이 늘어난 bar 는 갱신하며 경계에서 잘린 bar 는 이어 붙는다("신규 / 갱신 / 중복 건너뜀"). 끝나면 설비 1대 → ③, 여러 대 → ② 로 3초 뒤 이동하고, 요약은 ① "최근 로드" 에 남는다. 사이드바 아래 상태 줄에 연결·마지막 SQL·진행 상황이 늘 보인다.
5. **보기**: ② 적층 설비 보기(155대 규모: 검색·정렬·모델 묶기·미니맵, 롤 막대 ◁ 앞 잘림 · ▷ 진행 중 · 빗금 빈 시간 · ▲ 재시작, 다중 선택 → ③) → ③ 롤 보기(설비 1대씩 ◀ ▶, 여러 설비는 접이식 구간, 배지 "롤 구분 = DB(롤 코드·연속성)") → ④ Bar 보기(◀ 이전 / 다음 ▶ · PageUp/PageDown, 카메라 4·5·6대 배치, OFF, X/Y 적층, 층 상세의 마진율 우리 계산 | DB 값; 3D 는 ⟲ ⟳ 또는 Q/E 로 90° 씩 돌리고, 오른쪽 위 "카메라 선" 에서 카메라별 선을 켜고 끈다 — D2 2.9). DB 데이터셋의 기본 계산 기준은 회사 Datum.

**서버 캐시·자동 수집 (feat/cache, 5단계)**: 같은 기간을 다시 로드하면 서버가 받아 둔 10분 조각(`data/cache/`, git·묶음 제외)에서 읽고, 없는 구간만 DB 에 묻는다(① 칩 "캐시 n% · DB 조회 필요 n행", [캐시 비우기]). 컬럼 매핑·테이블이 바뀌면 그 사이트 캐시는 자동으로 무시된다. 주기 자동 수집(`auto_collect`)은 기본 꺼짐 — 켜기 전 IT/DBA 와 부하를 협의한다. 규칙: D1 §15-8·15-9.

**용어**: 화면·문서의 용어는 [docs/GLOSSARY.md](docs/GLOSSARY.md) 를 따른다("기준" 은 Datum 에만, 모델(품번 아님), 홀/짝, 카메라 OFF 등).

**권장 브라우저**: Chrome 최신판, 또는 그래픽 가속을 켠 Edge 최신판(1280×800 이상). 다른 브라우저는 확인하지 않았다. **그래픽 가속 확인**: Edge 는 `edge://gpu`, Chrome 은 `chrome://gpu` 를 열어 "WebGL: Hardware accelerated" 인지 본다. "Software only" 이거나 렌더러에 SwiftShader / Microsoft Basic Render Driver 가 보이면 설정 → 시스템 → **'가능한 경우 그래픽 가속 사용'** 을 켜고 브라우저를 다시 시작한다(회사 정책으로 막혀 있으면 Chrome 사용). 그래픽 가속이 꺼진 브라우저(소프트웨어 렌더링)에서는 ④ 3D 위에 경고가 뜨고 3D 가 자동으로 **경량**(안티에일리어싱 끔, 해상도 1배, 회전 중 절반)으로 그려진다. [고화질 | 경량] 으로 바꿀 수 있고 이 브라우저에 기억된다. 렌더러 이름은 ① 아래 서버 정보 옆에 나온다(D1 §16).

**인터넷이 없는 PC — 오프라인 묶음**: `make bundle REF=<태그> VERSION=<태그> OFFLINE=1` → `release/R2R_Stacking_Analysis_bundle_<버전>_offline.zip`(약 105 MB). `wheels/` 에 uv.lock 의 런타임 의존성 전부가 Windows x86-64 · CPython 3.12 wheel 로 들어 있다(pymssql·python-tds·pyOpenSSL·cryptography 포함, 묶음 검사가 빠진 wheel 을 막음). `run.bat` 은 `wheels\` 가 있으면 인터넷 없이 `backend\.venv` 를 만들고(uv 가 있으면 uv, 없으면 `py -3.12 -m venv` + pip `--no-index`), wheel 목록이 바뀐 새 묶음이면 venv 를 다시 만든다. **Python 3.12 는 묶음에 없다** — PC 에 미리 있어야 한다.

## 회사에서 테스트하는 방법 (파일 로드, rc4)

> v0.5 DB 설치·점검: [docs/OPERATIONS_CHECK.md](docs/OPERATIONS_CHECK.md)(시험판 확인 절차 v5: [docs/archive/COMPANY_TEST_v5_rc6.md](docs/archive/COMPANY_TEST_v5_rc6.md)). rc4 파일 로드 체크리스트: [docs/archive/COMPANY_TEST_rc4.md](docs/archive/COMPANY_TEST_rc4.md)

실설비 파일(`StackerLayerData_{설비}_{모델}_{YYYYMMDD}_FPValue.zip`, 안에 bar 별 csv)을 처음 넣어 보는 절차다. 형식에서 아직 확정되지 않은 값(FP5/6, 단위, 시각 문자열, 인코딩, 모델별 a·b 와 홀짝 오프셋, bar 번호 리셋, 롤 구분)은 전부 설정 파일에 있고, 코드를 고치지 않고 바꿀 수 있다.

### 0단계 — 받기 · 압축 풀기 · VS Code 로 실행 (Node·git 불필요)

1. **받기**: GitHub 저장소의 **Releases** 에서 최신 **`R2R_Stacking_Analysis_bundle_<버전>.zip`** 을 받는다.
   - 시험판은 `v0.4.0-rc3`(회사 배정 포트 8010/8011, 분리 모드), 백업은 `v0.3.1`(그 전 기준).
   - ⚠ 자동으로 붙는 **"Source code (zip)" 은 받지 않는다** — 빌드된 화면(`frontend/dist`)이 없어 API 만 뜬다. **bundle zip** 에 화면과 실행 스크립트가 들어 있다.
2. **압축 풀기**: **새 폴더**에 푼다. 예전 버전(특히 손으로 고친 rc1) 폴더는 덮어쓰지 말고 지운다. 공백·한글이 없는 경로가 무난하다(예: `C:\work\R2R_rc3`). 클라우드 동기화 폴더(OneDrive 등)는 피한다.
3. **uv 설치(처음 한 번)**: PowerShell 에서 `powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"` 를 실행하고 터미널을 다시 연다. macOS 는 `brew install uv` 를 쓴다. Python 3.12 는 uv 가 알아서 받는다.
4. **VS Code** 로 압축을 푼 `R2R_Stacking_Analysis` 폴더를 연다(파일 → 폴더 열기). 추천 확장(Python)이 뜨면 설치한다.
5. **실행**: `Ctrl+Shift+P` → **Tasks: Run Task** 에서 다음 중 하나를 고른다.
   - **R2R: 실행(이 PC만)**: 화면 http://127.0.0.1:8010, API 127.0.0.1:8011(내부). 이 PC 에서만 접속한다. 기본은 이것.
   - **R2R: 실행(다른 PC 접속 허용)**: 화면을 0.0.0.0:8010 으로 띄우고 이 PC 의 IP 주소들을 출력한다. **다른 PC 의 사용자는 `http://<서버IP>:8010` 으로 접속**한다. API(8011)는 127.0.0.1 에 그대로 있어 화면 서버를 거쳐서만 쓰인다. 실데이터 반출 규정을 확인하고, 방화벽은 8010 인바운드만 연다(아래).
   - **R2R: 파일 점검(inspect)**: 경로를 물으면 zip·csv·폴더 경로를 붙여 넣는다. 요약만 출력한다(1단계).
6. 첫 실행은 `uv sync` 가 패키지를 받느라 1~2분 걸린다. 터미널에 아래가 나오면 **화면 주소**를 브라우저로 연다. 종료는 터미널에서 `Ctrl+C` 한 번(화면·API 함께 종료).
   ```
   Sherlock BARo ANDA — 쌓는 즉시, 바로 안다.
     화면: http://127.0.0.1:8010 (사용자는 이 주소로 접속)
     API: http://127.0.0.1:8011 (내부)
     (프로세스: 감독 … · API … · 화면 …)
     종료: Ctrl+C (화면·API 함께 종료)
   ```
7. 터미널에 **"[주의] 화면 빌드(frontend/dist)가 없습니다"** 가 나오면 둘 중 하나: ① Releases Assets 의 bundle zip 을 받아 새 폴더에 풀기 ② Node.js 설치 후 `frontend` 폴더에서 `npm ci && npm run build`.

**인코딩 (Windows 한글 환경 cp949)**: `run.bat`·VS Code 태스크·VS Code 터미널(`.vscode/settings.json`)은 `PYTHONUTF8=1` 을 자동으로 켠다. 다른 터미널에서 `uv run …` 을 직접 칠 때는 먼저 `set PYTHONUTF8=1`(cmd) 또는 `$env:PYTHONUTF8=1`(PowerShell). 코드는 모든 파일 I/O 에 인코딩을 명시하므로 꺼져 있어도 동작해야 하고, 콘솔에 못 찍는 글자는 `\uXXXX` 로 나온다.

터미널로 직접 실행할 수도 있다(프로젝트 폴더에서):

```bat
run.bat                      :: 분리 모드: 화면 http://127.0.0.1:8010 · API 127.0.0.1:8011 (기본)
run.bat 8010 8011 0.0.0.0    :: 다른 PC 가 화면(8010)에 접속 가능, API 는 127.0.0.1 유지
run.bat 8090 8091            :: 배정 포트를 다른 프로그램이 쓰고 있을 때 (임시)
```

- 형식은 `run.bat [화면포트] [API포트] [host]` 이고, macOS·Linux 는 `./run.sh` 로 같다. 내부적으로는 `cd backend && uv run python -m app.serve --web-port … --api-port … --host …` 이다.
- **분리 모드 구조**: 감독 프로세스가 API(`app.main`, 8011)와 화면 서버(`app.proxy`, 8010)를 띄운다. 화면 서버는 `frontend/dist` 를 주고 `/api/*` 를 API 로 넘긴다(업로드·진행 표시 SSE 는 버퍼링 없이 전달). 화면은 API 를 상대 경로 `/api` 로만 부르므로 브라우저는 8010 하고만 통신한다(CORS 불필요).
  - 한쪽이 죽으면 다른 쪽도 정리되고, 감독 프로세스가 강제 종료돼도 자식이 스스로 끝나 포트가 남지 않는다.
- 환경변수: `R2R_MODE`(split / single), `R2R_WEB_PORT`, `R2R_API_PORT`, `R2R_HOST`(화면), `R2R_API_HOST`(API).
  - `R2R_API_HOST=0.0.0.0` 이면 API 를 다른 PC 에서 직접 부를 수 있고, 그때만 화면 주소를 CORS 로 허용한다. 보통은 필요 없다.
- 한 포트 모드도 남아 있다: `uv run python -m app.serve --mode single --port 8010` (API 를 `/api` 아래에 같이 올림).
- 이미 쓰는 포트면 "화면 포트 8010 …" / "API 포트 8011 를 이미 다른 프로그램이 쓰고 있습니다" 처럼 **어느 포트인지** 알려 주고 종료한다(종료 코드 2).

**방화벽 (다른 PC 가 접속할 때만)**: 서버 PC 에서 관리자 PowerShell 로 **8010 인바운드만** 연다. API 를 외부에 열 때(`R2R_API_HOST=0.0.0.0`)만 8011 도 같은 방식으로 연다.
```powershell
New-NetFirewallRule -DisplayName "R2R web 8010" -Direction Inbound -Protocol TCP -LocalPort 8010 -Action Allow -Profile Domain,Private
```

**사내망에서 uv 가 패키지를 못 받을 때** (위에서부터 쉬운 순서):
1. 데이터 반출이 허용되면 **맥북(개발 PC)에서 그대로 실행**하는 것이 가장 간단하다. 파일은 로컬 디스크에서만 다루고 업로드·클라우드 동기화 폴더에 두지 않는다.
2. 인터넷 되는 PC 에서 같은 bundle 을 풀고 `run.bat` 을 한 번 실행해 `backend\.venv` 를 만든 뒤, 폴더째 옮긴다. 같은 Windows·같은 경로일 때만 확실하다.
3. Python 패키지도 못 받으면, 인터넷 되는 PC 에서 회사 PC 플랫폼용 wheel 을 받아 옮긴다:
   ```bash
   cd backend && uv export --no-dev --no-hashes --no-emit-project -o requirements.txt
   pip download -r requirements.txt -d wheels --only-binary=:all: --python-version 3.12 --platform win_amd64   # 회사 PC 가 Windows 일 때
   pip download hatchling -d wheels --only-binary=:all: --python-version 3.12 --platform win_amd64   # 패키지 빌드 백엔드
   # 회사 PC:  uv venv --python 3.12 && uv pip install --no-index --find-links wheels -r requirements.txt hatchling
   #           uv pip install --no-index --find-links wheels --no-build-isolation --no-deps -e .
   ```
   Python 3.12 자체도 막혀 있으면 python.org 설치본을 함께 옮기고 `uv venv --python <경로>` 로 지정한다.


**개발용(소스에서)**: `git clone` → `make install`(uv sync · npm install · git 훅) → `make test` → `make api` + `make web`. 묶음 만들기는 `make bundle`(현재 커밋)과 `make bundle REF=v0.3.1 VERSION=v0.3.1` 이고, 결과는 `release/` 에 생긴다.

### 1단계 — 파일 점검 (`inspect`, 읽기 전용)

웹에 올리기 전에 파일이 예상한 형식인지 본다. 화면에 표만 출력하고 아무것도 저장·전송하지 않는다.

**먼저 원본 형식 진단** (zip 하나면 충분, Windows 는 `cd backend` 후):
```bat
uv run python -m barshape.inspect "C:\경로\StackerLayerData_….zip" --header   :: 첫 16바이트·BOM 수·구분자·컬럼별 실제 이름(숨은 문자 escape)→매핑·OK/다름
uv run python -m barshape.inspect "C:\경로\StackerLayerData_….zip" --rows     :: 데이터 행 수·헤더/행 필드 수 분포(행 끝 쉼표)·처음 3행 원문·컬럼별 숫자 변환·StackTime 형식
```
- `--header` 에서 필수 컬럼(layer, time, FP1~FP4)이 모두 OK 여야 한다. "다름" 이면 그 줄의 실제 이름(`'\ufeff\ufeffLayerNumber'` 처럼 보임)을 그대로 적어 보낸다.
- `--rows` 의 "필드 수 분포" 가 헤더보다 1 많으면 행 끝 쉼표다(정상 처리됨, D1 1-a `[확인필요]` 기록용).

VS Code 에서는 태스크 **R2R: 파일 점검(inspect)** 을 실행하고, 경로를 물으면 붙여 넣는다(`--summary-only`). 탐색기에서 파일·폴더를 Shift+우클릭 → "경로로 복사" 하면 된다. 터미널에서는 아래와 같고, Windows 는 `cd backend` 다음 `uv run python -m barshape.inspect "C:\경로\폴더" --summary-only` 로 친다.

```bash
make inspect FILES="$HOME/Desktop/StackerLayerData_XXXX_CL05A405MA5EU9B_20261023_FPValue.zip"
cd backend && uv run python -m barshape.inspect "$HOME/Desktop/오늘 받은 폴더" --summary-only   # 폴더 전체 요약만
# 이름에 공백이 있는 csv·폴더는 make 대신 직접 (따옴표로 감싸기):
cd backend && uv run python -m barshape.inspect "$HOME/Desktop/StackerLayerData_XXXX_CL05A405MA5EU9B_2026-10-23 03_31_30_Bar8_FPValue.csv" "$HOME/Desktop/export 폴더"
```

옵션: `--summary-only` (파일별 표 없이 끝의 요약만), `--long` (파일마다 "열 : 값" 세로 출력 — 열이 많아 표가 넓을 때). 폴더를 주면 안의 zip/csv 를 모두 본다.

예 (합성 실형식 파일, `--long` 한 파일):
```
file            : StackerLayerData_R2R01_CL10B106KP8NNNC_2026-10-23 14_51_25_Bar6_FPValue.csv
equip           : R2R01
product         : CL10B106KP8NNNC
file_ts         : 2026-10-23 14:51:25
bar_no          : 6
format          : stacker_fpvalue_v1
encoding        : utf-8-sig
time_format     : YYYY-MM-DD HH:mm:ss(.fff)
row_order       : desc
active_fp       : FP1+FP2+FP3+FP4
segments        : 1
layers          : 590
even_odd_dx     : -1100.0
even_odd_dy     : 0.0
design_dx       : -1100.0
sigma_resid     : 1.53
sigma_diff      : 0.77
scale_limit_ppm : 45
cycle_s         : 1.50
nominal         : default (기본값)
```

| 열 | 읽는 법 | 기대값 / 다르면 |
|---|---|---|
| `equip` `product` `file_ts` `bar_no` | 파일명 파싱 결과. 모델 = **날짜 바로 앞 토큰**, 설비 = 그 앞 전부(밑줄 포함 가능) | 설비·모델이 뒤바뀌거나 잘리면 → 2단계 yaml `file_regex` |
| `format` | 파일명·헤더로 판별한 포맷 | `stacker_fpvalue_v1`. 비어 있고 note 가 "격리: 파일명 규칙 불일치/헤더 불일치" 면 → `--header` 로 실제 이름 확인 → yaml `file_regex` · `columns` |
| `encoding` | 성공한 디코딩 | `utf-8-sig` 또는 `cp949`. "인코딩 판별 실패" 면 → yaml `encodings` 에 추가 |
| `time_format` | StackTime 이 맞은 형식 후보 | 하나로 나와야 함. "StackTime 형식 판별 실패 (예: '…')" 면 그 예시를 보고 yaml `time_formats` 에 후보 추가 |
| `row_order` | 파일 안 층 번호 순서 | `desc`(헤더 다음이 마지막 층). 재시작 파일은 `mixed` 가 정상일 수 있음 |
| `active_fp` | 값이 0/빈칸이 아닌 채널 | `FP1+FP2+FP3+FP4`. **FP5/FP6 이 나오면** 실제로 쓰이는 채널 → 설계 좌표를 `channel_xy_um` 에 넣어야 분해에 쓰인다 |
| `segments` / `layers` | 재시작으로 나뉜 세그먼트 수와 각 층수 | 보통 `1` / `600`. `3` / `40+85+600` 이면 앞 두 개가 NG(중단분), 마지막이 유효 bar |
| `dx_range` / `dy_range` | 유효 세그먼트의 DX/DY 범위(µm 가정) | 수백 µm 범위면 µm 로 보인다. 수만이면 단위(nm/px) 의심 |
| `even_odd_dx` / `even_odd_dy` | 짝수층 − 홀수층 중앙값 차 (모서리 채널 평균) | **≈ −1100 / 0** 이면 사양과 일치. 다르면(예: −1250) 모델 설계값이 다름 → `parity_offset_um` |
| `design_dx` / `design_dy` | 지금 적용될 설계 홀짝 오프셋 | even_odd 와 비슷해야 함. 차이는 웹에서 Parity offset error 로 나온다 |
| `sigma_resid` | 4점 아핀 분해 잔차 RMS ≈ **좌표 하나의 측정 잡음 σ** (µm) | 합성은 1.5. 크면 카메라 잡음 또는 축 불일치(설계서 4.6) |
| `sigma_diff` | 중심 t 의 1차 차분 MAD×1.4826/√2 ≈ **층 중심의 잡음** (µm, 4점 평균이라 이상적으로 σ/2) | sigma_resid 의 약 절반이면 잡음이 층마다 독립. 훨씬 크면 층 간 실제 흔들림(랜덤 오차)이 있다 |
| `scale_limit_ppm` | 그 σ·a·b·층수에서 단일 bar 로 호리병/배럴을 확정(\|t\|>3)할 수 있는 최소 진폭(백색 잡음 가정) | 합성 σ=1.5 µm, a=b=5 mm, 600층 ≈ 44 ppm. 실데이터 값이 기준이 된다 — 더 작은 변화는 ② 풀링으로 |
| `cycle_s` | 층당 적층 시간 = (마지막 − 첫 StackTime)/(층수 − 1) | 설비 사이클과 비교. 초 단위 기록이어도 정확 |
| `nominal` | 사용될 설계값 파일 | `default (기본값)` 이면 그 모델 파일이 없다 → 2단계에서 `{모델}.json` 생성 |
| `note` | 경고 | "파일명 시각과 첫 층 시각 차이 N분" → 시계 차이 또는 시각 형식 해석 오류 |

**끝의 요약 블록** (설비 × 모델마다, 중복 판정 전 파일 기준):
```
[R2R01 · CL05A405MA5EU9B] 파일 61 · 유효 bar 61 · 재시작 파일 1
  인코딩      : utf-8-sig ×61
  시각 형식   : YYYY-MM-DD HH:mm:ss(.fff) ×61
  활성 FP     : FP1+FP2+FP3+FP4 ×61
  층수 분포   : 600 ×61
  짝−홀 중앙값: DX -1100.0 · DY 0.0 µm
  잡음 σ      : σ_resid 1.50 µm · σ_diff 0.75 µm → 단일 bar Scale-profile 검출 한계 ≈ 43 ppm (|t|>3)
  사이클 타임 : 층당 1.50 s
  bar 사이 빈 시간: 중앙값 2.5분 · 최대 1092.5분 · ≥60분 2회 (롤 경계 후보) · 분포 0–10분 ×57, …, 120–inf분 ×2
```
- **층수 분포** 의 최빈값이 기준 층수가 된다. 소수의 다른 값은 층수 불일치 bar 다.
- **bar 사이 빈 시간** 은 같은 설비·모델에서 한 bar 의 마지막 층과 다음 bar 의 첫 층 사이 시간이다. 롤은 기본으로 **bar 번호 1 에서 나뉘므로**(D1 §5) 이 분포는 참고용이다. 정지 시간 기준을 옵션으로 켤 때(② "☐ 정지 ≥ N분에서도 나누기" 또는 `loader.json` `roll_gap_enabled`)만 `roll_gap_minutes`(기본 60)를 이 분포에서 뚜렷이 떨어진 큰 값 사이에 둔다.

체크리스트: ☐ 설비·모델 파싱이 맞음 ☐ 모든 csv 가 `stacker_fpvalue_v1` ☐ 시각 형식 하나로 판별 ☐ 인코딩 판별 ☐ FP5/6 사용 여부 ☐ 짝−홀 차 ≈ −1100 µm(모델별) ☐ 층수(대부분 같은 값) ☐ 재시작 파일의 세그먼트 분할이 기대와 같음 ☐ σ 와 검출 한계 기록(임계값 재보정의 출발점) ☐ 롤마다 bar 번호가 1 부터 시작하는지 확인(롤 구분 = bar 1 기준).

### 2단계 — 설정 수정 (필요할 때만)

| 파일 | 키 | 언제 |
|---|---|---|
| `data/meta/pattern_nominal/{모델}.json` (`default.json` 을 복사해 모델 이름으로 저장) | `a_um`, `b_um` | 모델 도면의 마크 반간격(레버 암). 기본 5000 µm 는 자리표시자 |
| 〃 | `parity_offset_um.even.dx/dy`, `.odd` | 짝수층 설계 오프셋. inspect 의 짝−홀 차가 −1100 이 아니면 |
| 〃 | `channels` (FP1:TL, FP2:BL, FP3:TR, FP4:BR, FP5/6:null) | 카메라 배치가 다르면 |
| 〃 | `channel_xy_um.FP5/FP6` | FP5/6 이 활성이고 설계 좌표를 알 때 (모르면 null 로 두면 무시) |
| `backend/barshape/formats/stacker_fpvalue_v1.yaml` | `file_regex`, `container_regex` | 파일명 규칙이 다를 때 |
| 〃 | `columns` (내부 이름 → 허용 이름 목록, 예 `layer: [LayerNumber, LayerNum]`) | 컬럼 이름이 다를 때 — 목록에 이름을 **추가**한다(순서는 상관없음) |
| 〃 | `encodings`, `time_formats` | 인코딩·시각 문자열이 판별되지 않을 때 |
| 〃 | `restart_policy` (`last_valid` / `all_ng`), `min_segment_layers` | 재시작 파일을 통째로 NG 로 볼 때 |
| `backend/barshape/loader.json` | `roll_rule`(bar1), `roll_gap_enabled`(정지 옵션, 기본 false), `roll_gap_minutes`, `roll_gap_basis`, `roll_split_on_bar_reset`, `epoch_merge_hours`, `keep_raw` | 롤 구분·epoch 병합·원본 보관 |
| `data/meta/roll_map.csv`, `maintenance.csv` | 롤 범위 / 유지보수 시각(date) | 알고 있으면 추정 대신 사용 |

설정을 바꾸면 캐시 키가 바뀌어 다음 기동(또는 데이터셋 활성화) 때 저장된 정규화 데이터로 **자동 재계산**된다(원본을 다시 올릴 필요 없음).

### 3단계 — 웹 로드 → 요약 확인 → ② → ③

1. VS Code 태스크 **R2R: 실행(이 PC만)**(또는 `run.bat`) → 터미널의 `화면:` 주소(http://127.0.0.1:8010, 다른 PC 는 `http://<서버IP>:8010`)를 연다. 개발 PC 에서는 `make api` + `make web` → http://localhost:8010 도 된다.
2. **① 데이터 로드**: zip/csv 파일이나 폴더를 끌어다 놓고 [로드 시작]. 진행 모달에서 9단계와 로그(노랑 경고, 빨강 오류, 회색 중복, 보라 NG 분할)를 본다. 최소화해도 계속 진행되고, [취소] 해도 이전 데이터셋은 그대로다.
3. **완료 요약**에서 확인: 유효 bar 수 · NG 세그먼트 · 층수 불일치 · 중복/충돌/격리 건수, 설비×모델 표(기간, 활성 FP, 기준 층수, **사용 설계값** — "기본 설계값 사용 중" 이면 2단계). 격리·중복은 펼쳐서 이유를 보고, 충돌은 버전을 골라 [선택 적용]. 리포트 JSON/CSV 를 받아 둔다(파일명·사유만, 좌표값 없음).
4. **② 롤 보기 (롤 매트릭스)**: 모델을 고르고 확인한다.
   - 행 = 롤, 열 = 롤 안 위치(bar 1 = 롤 시작이 오른쪽). 좌상단 회색 삼각형 = 재시작(툴팁에 중단분), 점선 = 층수 불일치, ? = epoch 불확실, 보라 점선 = epoch 변경.
   - 롤은 **bar 번호 1 에서 새로 시작**한다(상단 배지 "롤 구분 = bar 1 기준"). 하루가 바뀌거나 오래 멈춰도 bar 1 이 오기 전에는 같은 롤이다. 필요하면 "☐ 정지 ≥ N분에서도 나누기" 를 켜거나 [롤 분할/병합…] 으로 고친다. 보정은 데이터셋별 `rolls_override.json` 에 남고 재로드해도 유지되며, **다른 사용자에게도 적용된다**(확인 창).
   - 열 기준 [누적 층수] 는 웹 사용량 축이다. 중단분 시트를 웹 소비로 셀지(`backend/app/roll_matrix.json` `count_ng_layers_as_consumed`)와 층당 웹 길이(`pattern_pitch_mm`)는 현장 확인 후 설정한다.
5. **③ Bar 뷰**: 셀을 눌러 bar 를 열고 지수 카드를 본다. 값의 의미와 임계값은 [D2](docs/D2_shape_index_spec.md), 임계값은 합성 기준이라 재보정 필요(위 ⚠).
   - 홀짝 엇갈림(짝수층 −1100 µm)은 설계된 정상 동작이라 형상 유형·카드에 나오지 않는다(설계 오프셋은 모든 계산 전에 뺀다). 설계값 대비 편차는 접이식 "상세 지수" 의 숫자로만 본다.
   - **계산 기준**: [기존 (bar 중앙값 기준)] = 지금까지의 계산 방식, [1~N층 평균] = 모서리별 1~N층 평균 기준(N 기본 = 전체 층). [고급] 안에 [측정값 그대로 (1층 기준)] · [초반 N층 중앙값]. ③ 과 ② 아래 층 히트맵이 같은 선택을 쓴다. 기울기·곡률 같은 기준 불변 지수는 어느 기준이든 같다(D2 2.1).
   - **이동평균 N**(기본 31, 5–201 홀수): 프로파일 차트 이동평균과 3D 색(배율 s̄·θ)에 쓴다.
   - 3D 의 MD·CD 화살표와 오른쪽 아래 방향 표시는 bar 와 함께 회전한다.

### 문제 해결

| 증상 (로드 요약·inspect note) | 원인 | 할 일 |
|---|---|---|
| 화면이 안 뜨고 API 만 응답 / "[주의] 화면 빌드가 없습니다" | Source code zip 을 받음 | bundle zip 을 새 폴더에 풀기, 또는 `frontend` 에서 `npm ci && npm run build` |
| `UnicodeDecodeError: 'cp949' …` | 인코딩 미지정 실행(구버전) | rc2 이상 사용, `PYTHONUTF8=1` |
| 격리: 파일명 규칙 불일치 | 파일명이 정규식과 다름 | inspect 표의 파일명을 보내 주기 → yaml `file_regex` |
| 격리: 헤더 불일치 (필수 컬럼 없음 […] · 실제 헤더 […]) | 컬럼 이름이 허용 목록에 없음 | `--header` 결과의 실제 이름을 yaml `columns` 목록에 추가 |
| 유효한 데이터 행 없음 — 사유 k개 (예: …행 '…') | 사유에 적힌 대로(층 번호 숫자 변환 실패, 필드 수 초과 등) | `--rows` 출력과 함께 보내 주기 |
| 화면 포트 8010 를 이미 다른 프로그램이 쓰고 있습니다 | R2R 이 이미 실행 중이거나 다른 프로그램 | 열려 있는 R2R 터미널을 `Ctrl+C` 로 끄기. 다른 프로그램이면 `netstat -ano \| findstr :8010` 으로 PID 확인, 임시로 `run.bat 8090 8091` |
| API 포트 8011 를 이미 다른 프로그램이 쓰고 있습니다 | 위와 같음 (API 쪽) | `netstat -ano \| findstr :8011` |
| 화면에서 "API(127.0.0.1:8011)에 연결할 수 없습니다" (502) | API 서버가 죽음 / 시작 중 | 터미널의 오류 확인 후 다시 실행 (한쪽이 죽으면 다른 쪽도 곧 종료됨) |
| 다른 PC 에서 `http://<서버IP>:8010` 이 안 열림 | 이 PC만 모드로 실행 / 방화벽 | "다른 PC 접속 허용" 태스크(또는 `run.bat 8010 8011 0.0.0.0`) + 8010 인바운드 규칙 |
| 롤이 너무 잘게/크게 나뉨 | bar 번호가 롤마다 1 부터 시작하지 않음 | ② 의 "☐ 정지 ≥ N분에서도 나누기" 또는 [롤 분할/병합…] |
| run.bat 과 태스크의 화면이 다름 | 서로 다른 압축 해제 폴더를 실행 | 시작 배너·① 하단의 **프로젝트 폴더·데이터 폴더**가 같은지 확인, 한 폴더만 남기기 |
| 화면에 "불러오기 실패 — 500 … (요청 ID …)" | 서버 오류 | [다시 시도]. 계속되면 요청 ID 와 `data/logs/api.log` 를 보내 주기 |
| "10초 안에 응답 없음" | 서버가 바쁨·멈춤 | [다시 시도], 터미널·`api.log` 확인 |
| "주소의 데이터셋(…)이 서버에 없습니다" | 다른 사용자가 삭제 | 다른 데이터셋을 연다(자동) — ① 에서 고르기 |

회사 형식을 집에서 재현하려면 `make fixtures`(= `scripts/gen_company_like.py`, 합성값·실형식 바이트)를 쓴다. 지난 오류의 원인은 [D1 1-b](docs/D1_data_schema.md).

### 실데이터 취급 주의

- 실설비 파일은 **git 에 절대 올리지 않는다.** `.gitignore` 가 `data/incoming/`, `data/raw/`, `data/datasets/`, `*.zip`, `StackerLayerData_*` 를 제외하고, pre-commit 훅이 `StackerLayerData_*`·`.zip` 이 스테이징되면 커밋을 막는다(`make install` 또는 `make hooks` 로 연결 — 새로 clone 한 PC 에서 반드시 실행).
- 업로드 원본은 로드가 끝나면 지워지고(`loader.json` `keep_raw: false`), 정규화 parquet 만 `data/datasets/` 에 남는다. 테스트가 끝나면 ① 화면에서 데이터셋을 삭제하거나 `data/datasets/` 를 지운다.
- 기본은 이 PC 에서만 접속(127.0.0.1)이다. 다른 PC 에 여는 "다른 PC 접속 허용"(0.0.0.0)은 로그인이 없으므로 접속 가능한 모든 사람이 데이터를 본다 — 사내 반출 규정을 따른다. inspect 출력·리포트를 공유할 때도 같다.

## 스크린샷

**③ Bar 보기 — 실형식 샘플 SK07 › Bar4, 층 k = 200** (1440×900. 왼쪽 = 3D(자동 맞춤, 단면 1…k, k 링) + 층 프로파일 4칸(y = 층, 3D 와 같은 높이, k 가로선), 아래 = 층 k·XY/Z 배율·애니메이션, 오른쪽 = 핵심 지수 6장·층 k 상세(FP1 TL · FP3 TR · FP4 BR · FP2 BL)·접이식 상세. 1920×1080 · 1280×800 은 `docs/screenshots/bar_*.jpg`)
![Bar view 1440](docs/screenshots/bar_1440x900.jpg)

**③ Bar 3D 뷰 (v0.3.3 화면) — EQ03 › Bar 44** (가상 복원 ×200, 색 = 배율 s̄ 31층 이동평균: 중간층 파란 띠 = 호리병. 지수 카드 = 값 ± 95% CI (HAC), 확정 |t|>3 은 색·유의하지 않으면 회색(Bow·Parity·Zigzag), 약한 신호 2<|t|≤3 은 빗금. 보기 모드 [전체|홀수층|짝수층], 아래 홀/짝 분리 진단)
![Bar 3D](docs/screenshots/01_bar3d_EQ03_BAR0044.jpg)

**② 롤 매트릭스 — 샘플 실형식 SK07 › CL05A405MA5EU9B** (행 = 추정 롤 R1–R5, 열 = 롤 안 bar 위치 6열(가장 긴 롤 기준, 셀 ≤ 200 px, bar 1 오른쪽), 색 = Tilt 크기(순차, 유의하지 않은 값 흐리게), 위 = 열 평균 ± 95% CI, 오른쪽 = 롤 평균·미니맵, 좌상단 삼각형 = 재시작, 점선 = 층수 불일치, 아래 = 표시 중 롤 요약 카드)
![Roll matrix](docs/screenshots/02_roll_matrix_stacker.jpg)

**② 기간 브러시 — 10/23 하루** (히스토그램을 드래그하면 bin 경계에 스냅, 입력칸이 같이 바뀌고 매트릭스·요약이 150 ms 뒤 갱신: 롤 2/5 · bar 12)
![Period brush](docs/screenshots/07_period_brush_1023.jpg)

**② 선택 롤 층 히트맵 — 나란히** (R1·R3·R4, x = bar 위치(매트릭스와 같은 열), y = 층(1층 아래), t_x 공통 색 범위, 십자선이 모든 패널에 동기화)
![Layer heatmap side by side](docs/screenshots/08_layer_heatmap_side.jpg)

**한 장씩** (◀ ▶ · ←/→ · 썸네일 · 재생 0.5/1/2 s) / **차이** (정확히 2개 선택: R3 − R1, 0 중심 발산형)
![Layer heatmap one at a time](docs/screenshots/09_layer_heatmap_single.jpg)
![Layer heatmap difference](docs/screenshots/10_layer_heatmap_diff.jpg)

예전 리본 화면(v0.3-loader 까지)의 스크린샷은 `docs/screenshots/archive/` 에 있다.

**① 데이터 로드 — 실설비 형식 합성 파일 15개 완료 요약** (`gen_stacker_like.py`: 9단계 진행, 로그 색 구분, 유효 bar 221 · NG 3 · 층수 불일치 1 · 중복 1 · 충돌 1(기본 600행 채택, 선택 변경 가능) · 격리 1, 설비×모델 표의 "기본 설계값 사용 중")
![Load summary](docs/screenshots/04_load_summary_stacker.jpg)

**② 롤 매트릭스 — 누적 층수 = 웹 사용량** (R2R01 › CL05A405MA5EU9B, 셀 폭 ∝ 세그먼트 층수, R1 의 좁은 회색 셀 = 재시작 전 중단분 Bar5-NG1(137층, 툴팁), 열 평균은 2,000층 구간)
![Roll matrix cumulative layers](docs/screenshots/05_roll_matrix_cum_ng.jpg)

**③ 실제 엇갈림 표시 — 짝수층만 기울어진 bar** (설계 홀짝 오프셋 −1100 µm 실척 + 편차 ×200, Parity offset error·Zigzag 카드, 홀/짝 분리 진단에서 Tilt 차 확정)
![Stagger and odd/even diagnostics](docs/screenshots/06_bar_stagger_parity_diff.jpg)

## 구성

```
backend/barshape/   순수 분석 엔진 (formats/*.yaml 포맷 어댑터, segments, dedup, rolls, dataset, nominal, reference, decompose, indices, pooling, inspect, thresholds.json, loader.json)
backend/barshape/dbsource/   SQL Server 입력 (conn 드라이버·TLS, sites 설정·비밀번호, query NOLOCK·롤 완결, fetch 키셋, normalize 행 → bar) · barshape/dbcheck.py 점검 CLI
config/             sites.example.yaml · secrets.example.yaml (실제 sites.yaml · secrets.yaml 은 git·묶음 제외)
docker/ · scripts/seed_mssql.py   테스트 전용 SQL Server 와 합성 시드 (묶음 제외)
backend/app/        FastAPI (POST /load + SSE 진행, /datasets, /equipments[/{eq}/products|bars|ribbon|heatmap|pooled]?product=, /bar?uid=&mode=) · app.web = 한 포트 서빙
backend/tests/      정답 복원·reference 불변성·이상치·epoch·API 테스트
frontend/src/       React 18 + r3f + Recharts + Zustand (① LoadView + 진행 모달, ② RollView 롤 매트릭스, ③ BarView, ④⑤⑥ 자리표시)
scripts/gen_synthetic.py      FP = C + B + L + ε 합성 9컬럼 생성기 (seed → data/meta/synthetic_manifest.json)
scripts/gen_stacker_like.py   실설비 형식 합성 zip/csv + 함정 (→ data/stacker_like/, 정답 manifest)
scripts/hooks/pre-commit      실설비 파일(StackerLayerData_*, .zip) 커밋 차단
data/meta/          pattern_nominal/{default,synthetic_v0,모델}.json ([확인필요] 자리표시자), roll_map.csv, maintenance.csv, synthetic_manifest.json
data/datasets/      로드된 데이터셋 (정규화 parquet, git 제외)
```

## 알려진 한계 (MVP)
- 설계 상수(a=b=5000 µm, 마크↔모서리, 카메라 축, 층 피치 10 mm)는 전부 자리표시자 — 설계서 10장 질문.
- waist/barrel(±20~50 ppm)은 층 잡음(σ=1.5 µm → 층별 s ~106 ppm) 대비 작아 3D 형태로는 거의 안 보인다. 단일 bar 확정 한계는 ~44 ppm(|t|>3, HAC) — 그 아래는 ② 의 롤 내 풀링 추세 탭으로 본다(D2 4·5a절).
- BSI 는 가중합 (TODO: Mahalanobis BSI-M). 애니메이션 중 누적 지수는 프론트 근사식.
- 웹 길이 축(m)은 롤 길이·인덱스 피치 확보 후.
