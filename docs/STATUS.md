# 작업 상태 (인수인계용)

다른 PC·다른 세션에서 이어서 작업할 때 먼저 읽는다. 실데이터 관련 내용(파일·설비·데이터셋 정보)은 여기에 적지 않는다.

**설치·점검: [OPERATIONS_CHECK.md](OPERATIONS_CHECK.md) · 바뀐 것: [../CHANGELOG.md](../CHANGELOG.md) · 다음 작업: [PLAN_v0.6.0.md](PLAN_v0.6.0.md)** (시험판 확인 절차 v5: [archive/COMPANY_TEST_v5_rc6.md](archive/COMPANY_TEST_v5_rc6.md))

기준 시점: 2026-11-17 (v0.6.0-rc5 릴리스, 작업 브랜치 `feat/v0.6` · main 은 v0.5.0 그대로)

**v0.6.0-rc5 릴리스 (11/17)** — rc4 회사 테스트 수정 종합. 받는 곳 `bundle/v0.6.0-rc5` → Download ZIP, 절차 OPERATIONS_CHECK 11절. 계산·엔진 키는 rc4 와 같아 rc4 의 `config\`·`data\` 가 재계산 없이 열린다.

## v0.6.0-rc6 진행 (2026-11-17 ~) — docs/RC6_PLAN.md 단계 0 ~ 8

진행은 `docs/RC6_PROGRESS.md`, 단계 보고는 `docs/rc6_reports/STAGE_n.md`. 2026-11-18 17:00 기준 **단계 0 ~ 8 완료**(태그 · 릴리스는 하지 않음 — 사용자의 "릴리스" 를 기다림). 빠르기 한 표 `docs/RC6_SPEED.md`, 화면 전체 점검 `docs/RC6_UI_REVIEW.md`, 회사 확인표 `docs/OPERATIONS_CHECK.md` 12절. **Mac 다시 시동 뒤 DB 를 넣은 전체 검사(검토 R8-1, 11/18 20:05 ~ 21:12) — 녹색.** 남은 것: 사용자의 "릴리스".

  | 검사 | 결과 |
  |---|---|
  | pytest 전체(DB 포함) | 742 통과 · 10 건너뜀(R2R_PERF 5 · 드라이버 하나면 됨 3 · 롤 둘인 설비 없음 1 · node_modules 1) · xfail 2 |
  | 같은 값 대조 `test_consistency` | 37 통과 · 1 건너뜀(설비에 롤 둘 없음) — **값이 다른 실패 0** |
  | `R2R_PERF=1` | 처음 1 실패 → 고친 뒤 5 통과(② 0.10 · ③ 두 롤 0.42 · 하루 로드 중 요청 1276번 중앙 0.016 s · 가장 느림 0.13 s · rc4 화면 fp-run 0.31 s) |
  | ruff · vitest 158 · lint · tsc · build | 녹색 |
  | e2e 전체(DB 포함) | 처음 448 통과 · 2 실패 → 고친 뒤 **450 통과** · 4 건너뜀 |
  | 엔진 키 · `backend/barshape` | rc5 와 차이 0줄 |

  고친 것 둘:
  - `test_perf_scale.py` 의 `ps` 호출에 encoding 이 없어 `PYTHONWARNDEFAULTENCODING=1` 에서 EncodingWarning → 실패(rc4 부터의 시험 코드, 값과 무관). `encoding="utf-8"`.
  - **1280 폭에서 머리줄이 두 줄로 접혀 ④ 의 3D 가 패널의 79.4 %**(기준 80 %, `bar_layout`). rc6 의 [창 따라가기] · [창 배치 ▾] 로 칸이 모자람. 1300 px 이하에서 데이터셋 고르기 칸을 160 px 로(P126) → 1280 · 1366 · 1920 모두 한 줄(56 px), 가로 넘침 0. DB 없는 줄인 검사에서는 드러나지 않았다(아래 세마포어 때문에 DB 를 넣은 e2e 를 4-7 뒤로 돌리지 못함).

  세마포어(남은 수): 다시 시동 직후 **9991** / 10000 → 검사 뒤 **8851**. 풀 테스트 · 같은 값 대조는 앞뒤 같음(새지 않음). **DB 를 쓰는 e2e 는 spec 하나에 약 45개 샘**(db_load 8851 → 8806) — e2e 서버를 SIGTERM 으로 꺼도 서버 안의 작업 프로세스 무리(`summary` · `barshape/dataset` · `dbsource/fetch`) 쪽에서 남는 것으로 보임. `barshape` 는 바이트 고정이라 이번엔 고치지 않음 → 이 Mac 에서 DB 전체 검사 약 8번마다 다시 시동. 회사 Windows 와는 무관.

- **애니메이션 최대 속도(5-5)**: 1920 층/초 — 구성 A(창 3) · B(창 5) × seed · 하루치 × 보통 · CPU 4배에서 모든 후보 통과. 표: `docs/RC6_ANIM_SPEED.md`.
- **이 Mac 의 POSIX 세마포어가 바닥난 까닭(검토 N2-2, 6-11)**: 이름 있는 세마포어(시스템 전체 10,000)를 하나씩 만들어 남은 수를 셈.

  | 해 본 것 | 전 → 후 |
  |---|---|
  | 합성 검증(Pool 8, `with` → `terminate()`) | 16 → 16 |
  | e2e spec 몇 개(정상으로 끝남) | 16 → 16, 10 → 10 |
  | **Pool 이 도는 프로세스 무리를 SIGKILL** | **16 → 10** (resource tracker 도 함께 죽어 아무도 지우지 않음) |

  → 새는 것은 **도는 중의 무리를 SIGKILL 로 끊을 때**다. Playwright 는 따로 정하지 않으면 webServer 를 무리째 SIGKILL 로 끈다. 멈춘 명령을 시간 제한으로 끊을 때도 같다.
  막음:
  - `playwright.config.ts` 의 두 서버에 `gracefulShutdown: SIGTERM`(15 초 · 5 초 기다림).
  - API 가 끝날 때(`lifespan`) 작업 프로세스 무리를 닫는다.
  - 합성 검증은 일꾼을 정상으로 닫는다(`close()` · `join()`).
  - 개발 서버와 멈춘 명령은 SIGTERM 으로 끈다(`kill -9` 를 쓰지 않음).

  회사 Windows 는 커널 개체라 생기지 않는다. 이미 샌 것은 Mac 을 다시 시동해야 풀린다(11/18 20:00 다시 시동으로 10 → 9991).

## v0.6.0-rc5 릴리스 (2026-11-17)

| 항목 | 값 |
|---|---|
| 태그 | `v0.6.0-rc5`(annotated) = `90e8083` (한 번) |
| 태그 전 수동 실행(릴리스 경로 전체) | 1회 43924184679 빨강: Windows pytest 1개 — 새 테스트 `test_windows_runs_on_the_selector_loop` 의 되돌린 뒤 확인이 Windows 러너에서 `"auto"` 를 기대(테스트 실수, `90e8083` 고침) · 2회 43925777164 전부 녹색(화면 조작 검사 실패 0) |
| CI | 릴리스 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43927350348 — 1회에 전부 녹색(화면 조작 검사: 400개 · 끊은 300개 · 실패 0 · health ok) |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.6.0-rc5 — 일반 6,334,672 B(544개) · offline 107,176,048 B(582개), `--check` OK, 한글 파일 이름 0, DB 비밀번호 값 0 |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.6.0-rc5`**(`91d40bb`, orphan, 582개 중 580개가 offline 묶음과 바이트 동일 — 다른 것은 `.gitignore` 2개; 비밀 경로 0, pre-commit 비밀 검사는 압축 JS·테스트의 일부러 틀린 비밀번호 오탐이라 이 커밋만 `--no-verify`) → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.6.0-rc5.zip (받아서 비교: 107,265,025 B, 582개, 580 바이트 동일 + `.gitignore` 2, VERSION v0.6.0-rc5, wheels 38, 한글 이름 0, 최상위 폴더 이름을 바꿔 다시 묶은 뒤 `--check` OK) |
| 처음 열 때 | 재계산 없음: rc4 코드로 만든 데이터셋을 rc5 로 열기 1.36 초, dataset.json 그대로 |
| 알아 둘 것 | `run.bat` 줄 끝이 rc4 부터 LF(`.gitattributes` 는 CRLF 요구). 회사 rc4·CI Windows 스모크 정상 — 다음 rc 에서 CRLF + 검사(BACKLOG 2.2) |


## v0.6.0-rc5 진행 (2026-11-16 ~) — docs/RC5_PLAN.md 묶음 0~9

| 묶음 | 커밋 | 내용 · 결과 |
|---|---|---|
| 문서 | `306b847` | RC5_PLAN (rc4 회사 테스트 수정 종합) |
| 0 조사·테스트 | `9ef9679` | docs/RC5_AUDIT.md 표 4개(화면×입력 · ③ 네 탭 픽셀(실제 Chrome) · 옛 용어 · 엔진 키). 일시정지 테스트 경쟁 조건(시험 하루가 조각마다 한 페이지 → 연결 1개·1000행 조각·3일·페이지마다 0.3 s, 내려받기 시작 뒤 일시정지) — 2019·2022 각 20회 연속 통과. 엔진 키 rc4 고정 테스트. 그 밖에 찾은 것: 시드 날짜(11/02~04)가 행 캐시 보존 14일을 넘어 test_cache 가 11/16 아침부터 실패 → 시험 사이트 캐시 보존을 길게(테스트만), test_serve 의 `import pytest` 누락. 전체 검사 녹색(pytest 591 · e2e 352), CI 43859276703 녹색 |
| 1 조작 규칙·도구 줄 | `51c6fc0` | 휠 = 페이지, 확대 키(⌘/Ctrl 자동, 트랙패드 벌리기도)+휠 = 확대, Shift = 범위·이동, Space = 이동, 클릭 = 바로 선택 · 두 번 = ④. 도구 줄 부품(ChartTools)을 ③ FP 연속 차트·④ FP 창·FP 전체가 함께, 풍선 → 상태 줄, 창 방식은 카메라 선 메뉴에도, 설정 interaction · 사용 건수 · 화면 이름 사전 분리(엔진 키 그대로). 전체 검사 녹색(pytest 594 · e2e 360 · DB 없이 452), CI 43876681885 녹색 |
| 2 용어 통일 | `2db34a3` | 측정값 · 보정값 · Datum 상대값(화면·내보내기·사전·문서, 옛 이름 0건 검사), [보정값] 에 "측정값과 같음"/"보정 n층". API 값·계산·엔진 키 그대로. 전체 검사 녹색(pytest 596 · e2e 361 + 간헐 1(묶음 3 에서 고침) · DB 없이 454), CI 43881267492 녹색 |
| 3 공통 bar 축 | `c68776f` | ③ 네 탭이 같은 이름 칸·bar 위치(실측 0 px)·bar 이름 줄, [층 수에 비례\|같은 폭], 확대·마우스 위치 공유, 등급 띠 64 px 어긋남 고침, Datum 추세 성분 줄 세로 쌓기. 전체 검사 녹색(pytest 596 · e2e 366 · DB 없이 454), CI 43885963224 녹색 |
| 4 개별 | `6293bd0` | 이어 보기 구간 입력, 마우스 위치의 값·표시선, 사건 ▽·구간 툴팁, ④ [분석 표시]·[원인] 을 결론 줄에. 전체 검사 녹색(pytest 596 · e2e 368 · DB 없이 454), CI 43890918900 녹색 |
| 5 FP 연속 차트 창 방식 | `c3eda2b` | [붙이기 \| 떠 있는 창 \| 별도 창], 창 틀 부품(ChartWindow) 공유, 별도 창 연동(BroadcastChannel). 전체 검사 녹색(pytest 596 · e2e 370 · DB 없이 454), CI 43895817170 녹색 |
| 6 ② 모델 × 설비 격자 | `67db425` | 요약 줄 / 격자(캔버스, [−][+][맞춤], 이름 줄 고정, 줄 정렬) 아래 순위 / 오른쪽 진단. 전체 검사 녹색(pytest 596 · e2e 370 · DB 없이 454), CI 43900982559 녹색 |
| 7a 화면 조작 검사 | `8655731` `d7cceff` | 릴리스 CI Windows 에 화면 조작 검사(끊는 요청 300 + 온전한 요청 100, "Exception in callback" 0건). 트리는 묶음 6 + 스크립트·ci.yml 이라 ruff 만. 처리기 넣기 전 수동 실행: 1회 = 스크립트가 cp1252 콘솔에서 멈춤(→ UTF-8 출력), 2회 = **빨강, 진짜 결함**: Proactor `[WinError 64]` 가 듣는 소켓을 닫아 8010 이 모든 연결 거부. 회사에서 본 10054 소음 줄 자체는 재현 안 됨(RC5_AUDIT) |
| 7b Windows 연결 | `121e7ee` | Windows 에서 세 서버 모두 selector 루프 + 소음 처리기(해당 예외만 숨기고 로그에 건수), 단일 모드도 로그 파일. 임시 브랜치 증명 A(루프만) 43907547156 · B(7b 전체) 43907553436 모두 녹색(실패 0 · health ok · 0건), 브랜치 지움. 전체 검사 녹색(pytest 600 · e2e 370 · DB 없이 458), CI 43919946589 녹색 |
| 8 나머지 화면 조작 | `acf0ae6` | 매트릭스(휠 = 페이지), 히트맵·품질 사슬·Datum 추세(공통 축), ④ 프로파일·추세 띠, ② 타임라인, 안내 문구, 3D 예외 안내. 전체 검사 녹색(pytest 600 · e2e 372 · DB 없이 458), CI 43920959434 녹색 |
| 9 화면 전체 점검 | `b752a9b` `ec76e92` | 실제 Chrome(1920·1366 × seed·하루치 × ⌘·Ctrl): RC5_UI_REVIEW 고친 것 17 · 제안 2 · 손으로 확인할 것 5, ANALYSIS_STATS_LAYOUT, RC5_AUDIT 고친 뒤 열. rc4 데이터셋 rc5 로 열기 1.36 s · 재계산 없음 · 전체 검사 녹색(pytest 600 · e2e 372 · DB 없이 458), CI 43922742729 녹색 |
| 릴리스 준비 | (문서) | R2R_PERF=1 성능 + 같은 값 대조(test_perf_scale · test_consistency · test_parity) `ec76e92` 에서 50 통과 · 1 건너뜀(시드에 해당 조건 없음), 8분 15초. rc4 데이터셋(rc4 코드로 만든 e1b975c969)을 rc5 로 열기 1.36 초 · dataset.json 그대로 · 재계산 0. CHANGELOG rc5 |

## 다음에 이어서 (2026-11-17 기준)

**지금 상태**
- v0.6.0-rc5 릴리스가 끝났다. 다시 릴리스하지 않는다. 태그 `v0.6.0-rc5` = `90e8083`, `bundle/v0.6.0-rc5` = `91d40bb`, 프리릴리스 첨부 2개 — 모두 건드리지 않는다.
- `feat/v0.6` = 원격과 같음. 마지막 평소 CI 43929173302 녹색. 작업 폴더 깨끗함.
- 추적되지 않은 `docs/*.docx`·`docs/indicators/*.docx`·`figures_png/`·`~$…` 는 사용자 파일이다. 건드리지도, 커밋하지도 않는다.
- main 은 v0.5.0 그대로다(병합 금지). 기존 bundle 브랜치(rc1~rc5)는 건드리지 않는다.
- 꺼 둔 것: 개발 서버(8010/8011), 측정 서버(18110/18111), caffeinate, 임시 worktree·검사용 사본. Docker 도 꺼져 있다.
- rc5 의 결정·기록: docs/RC5_PLAN.md(기준), docs/RC5_AUDIT.md(조사·고친 뒤·Windows 검사), docs/RC5_UI_REVIEW.md(고친 것 17 · 제안 2 · 손으로 확인할 것 5), docs/ANALYSIS_STATS_LAYOUT.md.

**다음 할 일**
1. 회사 rc5 확인 결과를 OPERATIONS_CHECK **11절** 양식으로 받는다. 특히 볼 것:
   - 9번: 서버 터미널에 `WinError 10054`·"Exception in callback" 이 더 뜨지 않는지, 화면을 빠르게 넘긴 뒤에도 화면이 계속 열리는지(selector 루프). 이 소음 줄 자체는 CI 에서 재현하지 못했다.
   - 손으로 확인할 것 H1~H5(Ctrl+휠이 브라우저 전체 확대를 막는지, 트랙패드, 관성 스크롤, Windows 키보드, 휠 버튼 끌기).
   - 10번: rc4 데이터셋이 재계산 없이 열리는지(집에서는 1.36 초).
2. rc6 후보(결과를 받은 뒤 사용자가 정한다):
   - `run.bat` 줄 끝 LF → CRLF, `make_bundle --check`·테스트에 ".bat 은 CRLF" 검사(BACKLOG 2.2). rc4 부터 LF 지만 회사 rc4·CI Windows 스모크는 정상.
   - RC5_UI_REVIEW 제안 P1(④ 프로파일 머리 줄 1366 폭 잘림 — 3D 맞춤과 함께), P2(② 격자 [맞춤] 이 1366 에서 작음 — 배치 결정은 사용자).
   - 아래 "v0.6.0-rc4 진행" 표 밑의 "남은 것" 두 줄(하루치 재계산 시간, 로드 중 최대 응답).
3. 계산·엔진 키를 바꾸지 않는 한 `backend/barshape/` 는 rc4·rc5 와 바이트 동일하게 둔다(`test_engine_key_is_rc4`). 화면 이름은 `backend/app/labels_ui.json` 에 넣는다.

**Windows 에서 알아 둘 것 (rc5 묶음 7)**
- Windows 의 asyncio Proactor 루프는 받기(accept) 전에 끊긴 연결에 `[WinError 64]` 를 낸 뒤 듣는 소켓을 닫는다 → 서버가 살아 있는데 모든 연결 거부. rc5 는 Windows 에서 세 서버 모두 `uvicorn.run(loop=quiet.LOOP)` = `app.quiet:selector_loop`.
- 릴리스 CI Windows 스모크의 "화면 조작 검사"(`scripts/win_noise_check.py`, 요청 400 · 끊은 300)가 이것을 지킨다. 서버 쪽 루프·소켓 코드를 바꾸면 태그 전에 `gh workflow run ci.yml --ref feat/v0.6`(릴리스 경로 전체)로 먼저 돌린다.
- 같은 브랜치의 새 실행이 이전 실행을 취소한다(concurrency). 수동 실행 직후의 push CI 는 "cancelled" 로 보인다.

**릴리스 절차** (rc4·rc5 에서 한 그대로)
1. 전체 검사: pytest(DB 포함) · ruff · vitest · tsc · lint · build · e2e.
2. CHANGELOG 의 그 버전 절을 쓰고 커밋한다. 평소 CI 가 녹색인지 확인한다.
   - R2R_PERF=1 성능과 같은 값 대조: `R2R_PERF=1 uv run pytest tests/test_perf_scale.py tests/test_consistency.py tests/test_parity.py`(DB 필요, 약 8분).
   - 태그 전에 `gh workflow run ci.yml --ref feat/v0.6` 으로 릴리스 경로 전체를 한 번 녹색으로 — 릴리스 CI 에서 처음 도는 단계가 없게.
3. `git tag -a v0.6.0-rcN -m …` 로 태그를 **한 번** 만들고 `git push origin --tags`.
   - 릴리스 CI 를 확인한다(Windows pytest·스모크·묶음·게이트).
   - 실패해도 태그는 다시 만들지 않는다. 원인을 보고, 시간·타이밍 문제면 `gh run rerun <id> --failed`.
4. 묶음 2종을 만든다: `scripts/make_bundle.py --ref <tag>` 와 `--offline`.
   - 둘 다 `--check` 를 돌리고, 한글 파일 이름이 0개인지 본다.
   - 결과는 `release/` 에 남는다(git-ignore).
5. `gh release create <tag> --verify-tag --prerelease` 로 두 zip 을 첨부한다.
   - 노트 첫 줄에 받는 곳, 확인 절차 절, 처음 열 때 걸리는 시간을 적는다.
   - 그다음에 CHANGELOG 의 그 절을 붙인다.
6. bundle 브랜치를 만든다.
   - offline zip 을 풀어 orphan 브랜치 `bundle/<tag>` 를 만든다(git worktree, scratchpad 에서).
   - `.gitignore` 2개는 이전 bundle 브랜치의 것을 가져와 첫 줄의 버전만 바꾼다(`git show bundle/<이전>:.gitignore`, `frontend/.gitignore`) — `frontend/dist`·`wheels` 가 남는다.
   - zip 과 바이트 비교한다. 다른 것은 `.gitignore` 2개뿐이어야 한다.
   - 비밀 검사: docker/.env 의 비밀번호 값을 담은 파일이 0개, 비밀 경로가 0개(값은 출력하지 않는다).
   - pre-commit 은 압축 JS 와 테스트 표기를 오탐하므로 **이 커밋만** `--no-verify` 로 넣고 push 한다.
7. Download ZIP 을 확인한다.
   - 저장소가 비공개라 브라우저 주소를 curl 로 받으면 "Not Found" 다. `gh api repos/…/zipball/bundle/<tag>` 로 받아 offline 묶음과 비교한다.
   - `--check` 는 최상위 폴더를 `R2R_Stacking_Analysis` 로 바꿔 다시 묶은 뒤에 돌린다.
8. STATUS 에 릴리스 표를 만들고, 메모리를 갱신하고, 서버와 Docker 를 정리한다.

**환경**
- SQL Server 컨테이너는 멈춰 있다(볼륨 유지).
  - 다시 켜기: `docker start r2r-mssql r2r-mssql19`. 2022 는 11433, 2019 는 11434 포트다.
  - 2019 로 테스트할 때는 `R2R_TEST_MSSQL_PORT=11434` 를 준다.
- 비밀번호는 docker/.env 에서 실행할 때만 읽는다. 어떤 파일에도 쓰지 않는다.
- 검사 보조 스크립트(전체 검사 대기열 check_queue.sh, push 대기열 push_queue.sh, 실제 Chrome 화면 순회 ui/tour.mjs, 설치 점검 walk.mjs)는 세션 scratchpad 에만 있었다. 필요하면 다시 만든다.
  - 전체 검사는 원본 폴더가 아니라 별도 worktree 에서(docker/.env·docker/tls 는 복사하지 말고 심볼릭 링크), e2e 와 R2R_PERF 측정은 동시에 돌리지 않는다.
  - 순서는 이 문서의 rc4 릴리스 표 "처음 열 때"와 OPERATIONS_CHECK 10절에 있다.

## v0.6.0-rc4 릴리스 (2026-11-15)

| 항목 | 값 |
|---|---|
| 동결 뒤 수정 | `8262a85` D2 2.13 사건 줄·"§5.13" 인용 · `ce5eadb` BACKLOG 사전 조사 메모 · `ad7003c` 분석 통계 시트(단위·이유 분모·xlsx numpy 숫자) · `23640a3` FP 띠 높이·접기 · `5446cf2` 끊긴 저장·변환 정리 · `70025f5` CHANGELOG |
| 태그 | `v0.6.0-rc4`(annotated) = `70025f5` (한 번) |
| 검사 | 전체 검사 녹색: pytest 590 · ruff · vitest 114 · tsc · lint · build · e2e 352(flaky 0), 1481 s |
| CI | 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43611561505 · 릴리스 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43613790266 — 1회차 DB 2019 에서 `test_pause_holds_between_pages_and_resume_reads_the_same_rows` 간헐 실패(일시정지가 내려받기 끝난 뒤 닿는 타이밍, 값 비교 전), 실패 작업만 다시 돌려 2회차 전부 녹색. 원인·대책 BACKLOG 2.2 (`b41795f`) |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.6.0-rc4 — 일반 5,658,574 B(504개) · offline 106,499,950 B(542개), `--check` OK, 한글 파일 이름 0 |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.6.0-rc4`**(`3ccc65f`, orphan, 542개 중 540개가 offline 묶음과 바이트 동일 — 다른 것은 `.gitignore` 2개; 비밀 경로 0(`config/secrets.example.yaml` 은 자리표시만), docker/.env 비밀번호 값 0, pre-commit 비밀 검사는 압축 JS·테스트 표기 오탐이라 이 커밋만 `--no-verify`) → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.6.0-rc4.zip (받아서 비교: 106,583,609 B, 542개, offline 묶음과 `.gitignore` 2개 외 동일, VERSION v0.6.0-rc4, 최상위 폴더 이름만 바꿔 `--check` OK) |
| 처음 열 때 | 엔진 키가 바뀜 → 이전 데이터셋은 처음 열 때 재계산 + 저장 형식 3 변환(DB 재로드 없음, "계산 중 (n초)"). 집 맥: rc3 하루치 79 초, rc2 데이터셋 22 초, 서버 첫 시작 17 초(그 뒤 2 초). 디스크 여유 1.5배 미만이면 옛 형식으로 열고 매번 다시 계산 |

## v0.6.0-rc4 진행 (2026-11-13 ~)

| 묶음 | 커밋 | 내용 · 결과 |
|---|---|---|
| 문서 | `f5c0151` | PLAN 16차(P 대용량 처리) |
| P 단계 A | `8823bd5` | 설비 전체 미리 계산 제거, 첫 요청 때 읽기, single-flight, 데이터셋별 잠금, 10초 실패 제거("계산 중 (n초)"), gzip, 이전 요청 취소 — 서버 시작 80 → 1.4 초, 메모리에 없는 데이터셋 80.8 → 3.6 초 |
| P 단계 B | `4d438ae` | 요약 표(bar·roll·equip_summary) + "화면 준비" 단계(작업자 프로세스), ② 줄 먼저·보이는 설비부터 — 로드 직후 ② 5.4 → 0.04 초 |
| P7 · 0-1 | `85b91b8` | 재계산 rc2 이하(DB 1시간 14.3 → 10.8 초), 엇갈림·흔들림 구간 보정(최소 30층, 창 평균 분산), 작업자 기본 = 코어 절반·최대 4 |
| P 단계 C | `0481291` | 저장 형식 3(층 표를 설비별로), 부분 읽기·메모리 상한, 기존 데이터셋 변환(디스크 1.5배 확인·되읽기 대조·실패 시 이전 형식), 작업자 프로세스는 부모와 함께 종료 — 서버 메모리 2.5 GB → 0.3~0.4 GB |
| P 마무리 | `c58d1ce` | 준비된 데이터셋은 작업자 없이 바로 열기, ② 막대 표시 묶어 그리기, 성능 테스트 rAF 측정 |
| P9 | `12f3942` | DB 행 → 표 변환을 2만 행씩 나눠 다른 요청에 양보 — 로드 중 다른 데이터셋 ②③④ 최대 4.6 → 0.53 초(중앙값 ≤ 0.06 초) |
| 0-1 | `c930dfc` | B5 결정 층 ◆(교집합 변·MARGIN 갱신·경사·휨 영향, 사건 띠·슬라이더), B9 지수 카드 결론(카드를 누르면 한 줄 결론과 층 이동), F5 21층 이후 추세의 1~20층 역연장 점선 — D2 2.14 |
| 1 화면 상태 유지 | `da6468e` | S1·S2: 화면마다 마지막 상태(주소·탭 안 옵션·확대·스크롤, 브라우저 탭 단위)로 메뉴·링크가 들어감, 주소에 값이 있으면 주소 우선, [처음 상태로] · S3: ③·④ 가 마지막 본 bar 를 따라감(③ 매트릭스에 테두리), 다른 설비면 안내 줄과 [돌아가기], 설정 "Bar 보기 따라가기" · roll 1.2: ③ 매트릭스·층 히트맵 왼쪽 = bar 1(먼저 쌓음), 오른쪽 = 최근 (이전에는 반대) |
| 2 공통 바탕 | `74f96d3` | K1 bar 결과 묶음 `GET /bars/u/{uid}/results`(층·Datum·사건·구간·등급·원인·결정 층·지수·신뢰도·맥락 키, 그 설비 파일만 읽음 — ④ 의 구간·사건·결정 층이 이 하나로) · K6 공통 표시 층(lib/marks + MarkLayer: 등급 변화 ▶·꺾임 ●·계단 ■·튐 ··결정 층 ◆, 사건 띠·슬라이더가 같은 목록) · N1 표시 이름 **BARo Anda**(display.json `app_name`: 머리줄·브라우저 탭·서버 배너·README) |
| 3 FP 차트 창 | `2710ce7` | W1 열기(3D 카메라 선 클릭·칩의 📈·층 상세 카메라 이름·[3D 표시 ▾] 모두 열기/닫기/정렬) · W2 창(이동·크기 ≥280×220·앞으로·Esc/✕·화면 안·카메라별 위치 기억·모서리대로 자동 배치·📌 고정) · W3 X·MD / Y·CD 그래프(층 세로, 홀 빨강·짝 파랑, 툴팁, 클릭 = 층 선택) · W4 Datum 상대·실제·둘 다(두 축)·DB 원값(빈 점) · W5 홀짝 보기 공유 · W6 Datum 선·1~20층 음영·A/B/C 한계선·선택 층·이동평균 · W7 휠·끌기 확대·두 번 클릭 해제, 🔗 3D 범위와 연동 · W8 FP 전체 탭(겹치기·나누기, 칸 제목 → 창) · W9 PNG·xlsx(`/bars/u/{uid}/fp-series.xlsx`, 의존성 없이). API `GET /bars/u/{uid}/fp-series?value=rel|actual|raw|both`(그 bar 것만). 다음으로: 가로 눈금 [X·Y 공통|열린 창 공통], Shift+끌기 가로 확대, 칩 cycle 방식, W6 의 "다음" 항목 |
| 4 롤 FP 연속 차트 | `46f6935` | ③ 분석 패널 첫 탭(기본) **FP 연속 차트**: 고른 롤의 bar 를 시작 시각 순으로 층마다 한 칸씩 이어 붙여 카메라 × 축마다 차트(캔버스, 가로축 공유, bar 이름·재시작 ↻·⏸ 30분 이상 정지·NG 옅은 배경) · R2 NG 포함 켜고 끄기("NG n개 숨김") · R3 칩·묶음 [모두|X만|Y만|모서리만|없음]·높이 3단·눈금 폭 공통 · R4 실제 좌표(기본)·DB 원값·Datum 상대, 홀짝 보기 공유 · R5 이동평균(bar·홀짝 따로, 5~101, 따로 기억) · R6 bar 별 Datum 점선 ± SD 띠 · R7 끌기 = 풍선 [Bar 보기에서 열기|확대|이 구간 이어 보기], Shift+끌기·휠 = 확대, ← → bar 이동, 상태 칩 ✕, Esc · R8 이어 보기(1~20층·21~100층·40~60 %·전체, 이동평균은 bar 전체로) · R9 클릭 = 카드, 두 번 클릭 = ④ 그 층, 범위 → ④ 범위 모드(`?range=`) · R10 bar 별 기울기 줄 · R11 클릭한 bar = 매트릭스 테두리, 매트릭스에서 고른 bar 로 확대 창 이동 · R12 `GET /equipments/{eq}/fp-run`(그 롤의 bar 만, 넓으면 열마다 최소·최대, 확대하면 그 범위만 다시) · R13 PNG·xlsx(`fp-run.xlsx`). rc5 로: 2열 배치·끌어서 높이·가운데 버튼 이동·세로 휠·[선택|확대|이동] 도구·요약 줄의 Datum·흔들림 줄·"끝 50층"·층 히트맵 열 테두리 |
| P9 보완 | `19fe956` | 로드 중 전체(2세대) 쓰레기 수거를 멈춤(젊은 세대는 그대로, 로드가 끝나고 60초 뒤 되돌림) — 로드 중 수백만 개 객체를 훑는 수거가 0.3~2.2초씩 모든 화면 요청을 멈추게 했음(풀린 것 0개). 로드 중 다른 데이터셋 ②③④ 최대 2.0 → 0.87초(중앙값 0.028초). 증분 갱신에서 옛 구간·사건이 모두 지워지면 빈 표로(CI 43500287760 의 concat 오류) |
| 5 추세 띠 | `9936bee` | T2 ④ 사건 띠 → **추세 띠**: 6줄(T md · T cd · S · W · Z · J)마다 추세 구간(유지 회색 가늘게, 증가 빨강·감소 파랑은 기울기만큼 굵게 + 양 끝 마감선, 흔들림 증가 회색 점선) + 사건 점은 그 신호의 줄 위, 결정 층 ◆ 왼쪽, 오른쪽 층 등급 색 띠·변화 ▶ · T3 선 위 마우스 = 그 선만 진하게·숫자, 클릭 = 구간 선택(3D 범위 모드, 시작·끝 점선과 층 번호, 해당 프로파일 칸 음영), 빈 곳·Esc = 이전 층 표시로, Shift+[ ] 이전·다음 구간, 머리글 클릭 = 넓게 보기, 지수 카드 = 그 줄 강조 + 분석 표시 켬 · T4 색 = 추세 구간(고른 줄의 구간마다 색, 유지 회색, 범례) · T5 구간 표(원인 쪽 접이식 "추세 (Trend)": 지표·층 범위·기울기·변화량·마진 소모·지수 몫·모양, 행 = 구간 선택, 같은 층 범위의 다른 추세). rc5 로: 사건 점 클릭 → 원인 패널 사건 설명, 3D 위까지 이어지는 점선, 약한 신호·줄별 켜고 끄기 메뉴 |
| 6 설명 사슬 | `30dfbec` | X1 ④ **설명 사슬**: 추세 구간·사건 점·등급 변화 ▶·지수 카드 중 무엇을 고르든 같은 다섯 단계 — ① FP 점(카메라 변화 화살표 지도, 모양 판정 한 줄, 카메라 → FP 창) ② 층(이동 MD·CD·간격·회전·전단·국부 변화량 막대, 누르면 3D 를 그 성분으로) ③ bar 형상(구간·지수 값·사건·원인 상위 요인) ④ 마진(소모 %p) ⑤ 등급(창 안의 등급 하락, 누르면 그 층) + 한 줄 결론. `GET /bars/u/{uid}/chain?of=grade|event|segment|index` · X2 3D 성분 보기 [전체|이동|간격|회전|전단|국부](여러 개 = 합) · X3 층 분해 그림(실제 = 이동 + 간격 + 회전 + 전단 + 국부, 화살표 축척 공통, 층 선택·재생 연동) · X4 사건 앞뒤 10층 비교와 모양 판정(한 카메라 → 무늬 60 % → 섞임). 카메라 변화 = 성분 합(1e-9), DB bar 의 등급 변화 사슬 = 원인 패널(층·결정 점·상위 요인). D2 2.15 · 부록 D v0.3.26. rc5 로: 성분 보기 [추세|흔들림], 층 상세 안의 [허용 상자|층 분해] 탭, 단계 안 링크의 프로파일 칸 강조 |
| 7 Datum 추세 | `c414293` (+ 묶음 6 수정 `4017c4f`) | ③ 분석 패널 둘째 탭 **Datum 추세**: 고른 롤의 bar(FP 연속 차트와 같은 순서·이름)마다 카메라 Datum 의 롤 중앙값 대비 성분 (이동 MD·CD, 간격 Δx·Δy, 회전, 홀짝 차) 작은 그래프 + 변화점(점선)과 구간 평균, 품질 줄(흔들림 σ·초기 기울기·치우침 β), 첫 층 발자국(bar 마다 Datum 사각형 겹침·재생), Datum ↔ 형상·마진 산점도(성분·지수 선택, 순위 상관·다음 bar 상관), 종합 결론 세 부분(이동·안정성·영향, 근거 bar 링크) · D-2 bar 클릭 = 풍선 [FP 차트에서 1~20층 보기] (FP 연속 차트가 이어 보기 1~20층·그 bar 주변 확대로), FP 차트 이어 보기 1~20층이면 [Datum 추세에서 보기], Shift+클릭 = 두 bar 사이 카메라 Datum 이동 지도·모양 · C2 변화점 bar 의 재시작·정지·카메라 OFF 표시(결론에도), 매트릭스 셀 모서리 사건 점(재시작 보라·OFF 주황, 툴팁). `GET /equipments/{eq}/datum-trend`, `/datum-map`. D2 2.16 · 부록 D v0.3.27. Datum 값 = FP 연속 차트 Datum 점선(테스트) |
| 8 상호 참고 | `ed7a4d1` | K3 맥락 `GET /bars/u/{uid}/context`(열 때 계산, 저장 안 함): 평소 값(설비×모델 bar 30개 이상, 중앙값·사분위·배수·백분위) · 반복 층(같은 신호·종류 사건 ±5층, 롤 bar 3개·30 % 이상) · 정지·재시작·롤 안 순서 · 롤 변화점 · Datum 흐름 · 설비 특성(전체 설비의 1.5배) · K4 신뢰도 표시(기준 불확실·한 카메라 의심·측정 정리 많음·카메라 OFF·재시작/미완, 값은 지우지 않음) · K5 결론 생성기 `GET /bars/u/{uid}/conclusion` — 규칙표 하나(docs/D3_conclusion_rules.md, R0~R9)로 조각 + 근거 링크(층·구간·원인 패널·롤·설비), 약한 신호는 "가능성", 신뢰도 표시는 항상. 화면: ④ 머리줄 맥락 배지("7개 중 3번째 · 정지 95분 뒤 · 기준 불확실") + [결론 ▾], 지수 카드 "평소 n배", 추세 띠 반복 사건 ◎. rc5 로: ③ 롤 요약·품질 사슬·② 설비 진단에 결론 생성기, Datum 진단 작은 추세선, 히트맵 반복 층 가로선, K7 롤·설비 만약 분석 |
| 9 설비 비교 | `e44e81c` | ② [타임라인 | **설비 비교**] (`?view=compare`, 타임라인 데이터는 읽지 않음) · D2 상단 요약 줄(MARGIN 변동의 모델·설비·롤·bar 비율, 마진 소모 상위 요인, 문제 설비) · G1 설비 효과 순위(모델 구성 보정 → 롤 평균 → 수축 ± CI, BH-FDR 5 % 문제·보통·우수, bar 50개·롤 5개 미만 자료 부족) · [순위 | 깔때기] G2(B/C 이하 비율 ÷ 모델 구성 기대, 95 %·99.8 % 한계) · G4 모델 × 설비 격자(보정 MARGIN) · G7 설비 진단(요인 프로파일 ± CI, 설비 안 변동, 결정 카메라, 한 줄 결론) → [③ 에서 이 설비 보기 (마진·Grade)]. `GET /compare`, `/compare/equip/{eq}`(요약 표·bar 표만). 합성 검증: 심은 설비 검출 ≥ 90 %, 효과 없을 때 문제 오분류 ≤ 5 %. D1(GRADE·주 요인 색)은 이미 타임라인에 있음. D2 2.17 · 부록 D v0.3.28. rc5 로: G3 추세, G5 변동의 유의성, G6 롤 위치, G8 방향 장미 |
| 10 운영 1차 | `658ad1d` | O1 공용 폴더: `R2R_HOME` 또는 프로그램 폴더 옆 `r2r_home.txt`(경로 한 줄, # 주석 가능)이면 data\ · config\ 가 그곳 — 새 버전은 풀고 실행만. 폴더별 환경 변수가 여전히 우선, data\meta 는 공용 폴더에 없으면 프로그램 것, 지정이 없으면 이전과 같음. run.bat·서버 시작 화면·① 서버 정보에 공용 폴더 표시(비어 있으면 이전 data\ config\ 를 옮기라는 안내), r2r_home.txt 는 git·묶음에서 제외 · O2 [모두 다시 계산]: 이 버전에 맞지 않는 데이터셋만 뒤에서 하나씩(작업자 프로세스, 그 데이터셋의 열기 잠금), 진행 n/전체·지금 것, [취소](다음 것 전에 멈춤), 결과(이미 최신 n개·실패 이유) · O3 데이터셋 목록에 층 행·용량·"계산 필요", 디스크 여유(10 % 또는 5 GB 미만 경고)·데이터셋·DB 캐시 크기, [캐시 정리](확인 창, DB 행 캐시만). `POST/GET/DELETE /datasets/recompute-all`, `GET /datasets/disk`, `POST /datasets/cache/clear`. run.bat 변경은 Windows 에서 확인 필요 |
| 11 FP 연속 차트 보완 (rc5 → rc4) | `c3c2f6c` | 묶음 4 에서 미룬 것: 이어 보기 "끝 50층"(`layers=e50`, bar 마다 마지막 N층) · [선택 | 확대 | 이동] 끌기 도구, 가운데 버튼·Space+끌기 = 이동(확대 상태) · 차트 이름 위 휠 = 값(세로) 확대, 두 번 클릭 = 원래대로 · 아래 손잡이로 높이 끌기(60~400 px, 기억) · 2열(창 1600 px 이상, X 왼쪽·Y 오른쪽) · bar 별 요약 줄 3개(기울기 · Datum 실행 중앙값 대비 · 흔들림 SD) · 층 히트맵에 고른 bar 열 테두리(R11) |
| 12 설비 비교 보완 (rc5 → rc4) | `8254d71` | 묶음 9 에서 미룬 것: G3 일 단위 MARGIN 추세(EWMA λ 0.2, Mann–Kendall → 악화·개선·안정, 순위 옆 ↘ ↗, 진단의 추세선) · G5 설비 안 변동(모델·롤·롤 위치 F 검정과 몫, p < 0.05 강조) · G6 롤 위치 곡선(상대 위치 5구간 ± CI)과 정지 직후 bar 효과(Welch t) · G8 경사 방향 장미(평균 방향·R·Rayleigh p, 체계적 치우침 표시) · 설비 결론에 유의한 것만 추가. 합성 검증(악화 심음 → 악화, 평평 → 안정, 위치·정지 효과 복원, 몰린 방향 유의). D2 2.17 · 부록 D v0.3.29 |
| 13 FP 차트 창 보완 (rc5 → rc4) | `99a49ce` | 묶음 3 에서 미룬 것: 창의 [표시 ▾] — 가로 눈금 [자동 | X·Y 공통 | 열린 창 공통](W7, 이 브라우저 기억), 겹쳐 그리기 W6: 다른 카메라(옅게) · 층 성분으로 설명되는 부분(이동+간격+회전+전단, 모서리 카메라, 실제와의 차 = 국부) · 이 카메라의 추세 구간 적합선(`/segments?cams=true` 에 fit_start·fit_end 추가) · Shift+끌기 = 값 확대, 두 번 클릭 = 처음으로 · W1 카메라 칩 방식 [선 · 📈 창 따로 | 누를 때마다 순환(꺼짐 → 선 → 선 + 창)] ([3D 표시 ▾]) |
| 14 추세 띠·설명 보완 (rc5 → rc4) | `66e90c6` | 묶음 5·6·8 에서 미룬 것: [분석 표시] 옆 ▾ 옵션(약한 신호 옅게 · 튐 켜고 끄기 · 줄별 켜고 끄기, 사건 점·[ ] 정지점도 따름) · 고른 추세 구간의 시작·끝 층을 3D 에 점선 고리로 · 설명 사슬 ② 성분을 누르면 3D 성분 보기와 함께 그 프로파일 칸 강조(이동 → t, 간격 → 간격, 회전·전단 → 회전) · 원인 패널 Datum 진단에 롤 안 Datum 흐름 작은 추세선(이 bar 표시, 순위) |
| 15 ③ 반복 층 (rc5 → rc4) | `04f3eea` | 묶음 8 의 K3 를 ③ 에: `GET /equipments/{eq}/recurring?rolls=` — 롤마다 bar 들의 계단·꺾임이 같은 신호로 ±5층 안에 bar 3개·롤 30 % 이상 모인 층(무리의 중앙 층, ④ 맥락과 같은 규칙) → 층 히트맵에 보라 점선과 "◎ 187층 계단 3/6 bar". K7 은 묶음 17 |
| 16 점검 | `91a16e6` | rc4 새 화면의 회사 규모 성능을 R2R_PERF 에 고정(`test_rc4_screens_stay_within_half_of_the_limits`): 하루치 154대에서 서버를 새로 켠 직후 ③ FP 연속 차트 롤 2개(31 bar · 8,029 열) 0.52 초 · Datum 추세 0.08 · 반복 층 0.08 · ② 설비 비교 0.40 · 설비 진단 0.06 · ④ 결과 묶음+맥락+결론+사슬 0.12 초 — 모두 화면 기준의 절반 이하 · 카메라가 모두 꺼진 층의 MARGIN 계산에서 나던 "All-NaN slice" 경고 정리(값 그대로) · OPERATIONS_CHECK 10절 rc4 확인 13항목과 보고 양식 |
| 17 롤 만약 분석 K7 (rc5 → rc4) | `46d885c` | 묶음 15 에서 미뤘던 것을 다시 재 보니 bar 하나·갈래 하나 만약 분석이 회사 규모에서 약 7 ms(롤 20 bar × 3 갈래 = 0.42 초) — 요청할 때 계산으로 충분: `GET /equipments/{eq}/whatif-rolls?rolls=&cut=` 롤마다 C 이하 비율 지금 · 각 갈래(형상·추세 · 층별 흔들림 · 초기 Datum)를 없앴을 때와 차(%p), 데이터셋 캐시. ③ 마진·Grade 탭 아래 "롤 만약 분석"(③ 에서 고른 롤 4개까지, 10 %p 이상 개선은 강조). bar 의 만약 분석과 같은 값(DB 일관성 테스트). 상위 요인 5개·설비 단위는 rc5 |
| 18 회사 규모 점검 수정 | `ac4cca8` | 하루치(154대) 데이터셋으로 rc4 새 화면을 브라우저에서 차례로 확인(② 타임라인·설비 비교·진단, ③ FP 연속 차트·Datum 1~20층·Datum 추세·층 히트맵·마진·Grade 롤 만약 분석, ④ 맥락 배지·추세 띠·설명 사슬·결론·FP 창 겹쳐 그리기 — API 오류·콘솔 오류 0) 중 찾은 것: 설명 사슬 ① 카메라 지도가 앞 4대를 모서리로 가정해 5·6대 배치에서 자리가 틀림 → 카메라의 설계 위치(ξ, η)로 모든 카메라를 그림 · 하루치처럼 모든 설비가 "자료 부족" 이면 설비 효과 순위에 "bar 50개·롤 5개 이상(대개 1~2주치)에서 판정" 안내 |
| 19 A 로드를 작업자 프로세스로 | `b6baf6f` | DB 로드(내려받기·정규화·지수·저장·화면 준비)를 따로 띄운 프로세스(spawn)에서 돌리고 서버는 저장된 데이터셋을 지연 열기로만 연다 — 큰 표를 서버가 들지도 비우지도 않음. 진행·로그·대기 원인·취소 토큰 상태는 0.25 초마다 큐로, 취소·강제·일시정지는 이벤트로 전달(서버가 사라지면 자식도 끝남). 로드 중 다른 데이터셋 요청 최대 0.45~0.98 → **0.18 초**(1144건, 중앙값 0.023) · 취소·일시정지·대기 원인 DB 테스트를 작업자 경로로 통과(`R2R_TEST_SLOW_SQL`) · `R2R_LOAD_INPROC=1` 로 예전 경로 · ③ FP 연속 차트 점 → ④ 에서 그 카메라 FP 창이 열린 채(`&fp=FP1`) |
| 20 A-2 첫 그림 먼저 | `9ca3362` | 모든 화면의 첫 요청 `/datasets` 가 dataset.json 을 매번 두 번 읽고 폴더 크기를 다시 셈 → dataset.json 이 바뀔 때만(0.19 → 0.012 초). ④ 는 bar 하나를 받아 3D·프로파일을 먼저 그리고 배지·결론·레일·원인은 뒤에 채움, ③ 은 매트릭스 다음 탭. ③ 마진 탭의 롤 만약 분석은 [계산] 을 눌렀을 때만. 집 맥 하루치: ④ 첫 그림 0.11~0.16 · 다 채움 0.18~0.26 초, ③ 매트릭스 0.07~0.19 · 다 채움 0.37 초, 탭 0.07~0.34 초(앞 화면 요청이 서버에서 끝난 뒤). perf.spec 에 첫 그림 기준(③ 0.4 · ④ 0.3 초)과 다 채움 기준을 따로, 탭 5개 · 로드 중 서버 메모리 300 MB 그대로(자식 최대 4.4 GB, 끝나면 사라짐) |
| 21 A-3 설비 비교 표본 두 단계 · B Windows | `aac68b4` | ② 설비 비교: 판정(문제·보통·우수, τ²·FDR 집합)은 bar 50·롤 5 이상, bar 15·롤 2 이상은 **표본 적음** — 수축 없는 값 ± 1.96 SE 를 흐린 점·점선으로, 판정·FDR 제외, 그 아래는 자료 부족(값 없음). 기준 네 개는 설정(`app/display.json` `compare_levels`), 진단 문장도 같은 기준. 회사 규모 하루(155대): 판정 0 · 표본 적음 115 · 자료 부족 40. D2 2.17 · 부록 D v0.3.30. B: 릴리스 CI Windows 스모크에 공유 폴더(r2r_home.txt → run.bat 안내 · 서버 data 위치)와 예전 방식(파일 없음) 실행 추가 — 수동 실행 43559456411 녹색 (`ad6c9bf`) |
| 22 C-1 ④ 화면 확인 수정 (1~7) | `c9f989a` | FP 창: 처음 자리 = 3D 위(오른쪽 패널을 가리지 않음), [표시 ▾] [점 | 선] — 기본 점 + 이동평균 2 px(창에서 ④ 이동평균이 꺼져 있으면 21층), 원값 선은 1 px 옅게, 한계 점선 위 A·B·C, 세로축 "층"·최상층 번호, 상대 좌표면 0 선 · 추세 띠 머리글 크게·두 줄(Tmd → T / md), 숨긴 약한 구간 = 가는 회색 선(빈칸 없음), 결정 층 ◆ 범례와 "MARGIN 갱신 층 155" 설명, "분석 표시 (사건 n · 결정 층 m)", 다른 bar 는 카메라 메뉴 닫힌 채 · 프로파일 제목 줄임말 + 툴팁 |
| 23 C-2 ③·④ 확인 수정 (8~27) | `a2cfca5` | **8** FP 연속 차트가 두 롤 중 하나만 — bar 번호가 롤마다 다시 시작하는데 bar 번호로만 묶었음(Datum 추세도 같은 버그) → 롤·bar 로, 롤 시작 순, 롤 경계 굵은 선 + R1 코드 · 9 카메라 FP1~FP6 순 · 10 칩 켜짐 = 채움 · 11 요약 줄 이름은 왼쪽 칸 · 12 "규격 미지정 — µm 만 표시" · 13 최종 등급일 때 정상/주의/경고 = A/B/C 이하 · 14 발자국 자동 맞춤(이동의 90 % 가 사각형 폭 15 %) · 15 산점도 축을 5~95 % 에 맞추고 벗어난 점은 가장자리 · 16 작은 그래프 최소·최대·단위 · **17** Datum 변화점·관계·결론에서 NG·재시작·이웃과 동떨어진 bar(5 bar 이동 중앙값, 5 MAD, 1 µm) 제외·회색 — EQ080 R08004477: "Bar24 이후 이동 MD +4.67 µm" → "계단 변화 없음"(Bar6·15·23 −14 µm 와 Bar9 제외), R08004476: Bar27 간격 Δx −0.49 → −0.53 µm(재시작 Bar13 제외) · **18** 품질 사슬·롤 프로파일 비교·풀링 추세의 bar 순서를 매트릭스와 같게(왼쪽 = bar 1) + e2e · **19** 마진·Grade 환산선 Theil–Sen, 절편이 이미 한계를 넘으면 "이 지수와 무관하게 이미 B 이하 (다른 요인 n %p)", 지렛대 점이 좌우하면 "점 n개가 좌우함"·가능성 · 20 사슬 결론을 규칙표로(갈래 → 요인, 같은 bar 한 번) · 21 1~20층 없는 bar 도 DB MARGIN·GRADE 카드 + "원인 분해 불가 — 앞 시간대를 추가 로드" · 22 이름은 사전(ko (en)), 화면의 계획 번호 "(G3)" 등 제거 + glossary 검사에 ③ 탭 3개·② 비교 · 23 결정 층 수 · 24 평소 값 두 단계(30+ / 15~29 "참고"), 결론에 "이 설비 공통 / 이 bar 만의 것"·결정 카메라 · 25 반복 층 상태("반복 층 없음" 도 표시), 띠 ◎ 항상 · 26 진단 맨 위 [③ 에서 이 설비 보기], 격자는 값 있는 칸·여러 설비 모델 먼저·1대 모델 접기 · 27 ④ 제목 아래 결론 한 줄 항상, MARGIN·GRADE 카드 고정, ③ 범례 접기(기본 접힘). D2 2.13a·2.16 · D3 · 부록 D v0.3.31~32 |
| 24 D-1 X2·G9·K7 · C 28 추적표 | `676d45c` | X2 3D 성분 보기 [추세 | 흔들림 | 둘 다] — 추세 = 성분을 그 신호의 추세 구간마다 맞춘 직선, 흔들림 = 나머지(합 = 성분, 1e-9; D2 2.15 · 부록 D v0.3.33) · G9 결론 생성기를 ③ 롤 요약(L 규칙, `GET /equipments/{eq}/roll-conclusion`, 롤 5개까지)·Datum 종합(D)·② 설비 진단(E)으로 — 같은 조각·근거 링크(`FragmentLine`), ③ 품질 사슬도 조각으로 (D3 4~5장) · K7 롤 만약 분석에 요인 상위 5개(갈래 3 + 마진을 가장 쓴 요인 7개 후보를 하나씩 없애 본 것), ② 진단에 설비 만약 분석([계산], 최근 bar 150개, `GET /equipments/{eq}/whatif-equip`) · C 28 `docs/FLOW_TRACE.md` — 연결 8가지의 함수 → 저장 → API → 부품 → 테스트, 빈 칸: 카메라별 구간의 롤·설비 활용 **미구현**, ④ Datum 작은 추세선·설비 특성 조각의 e2e 없음 |
| 25 C-2·D-1 보완 | `596c155` | 결론 조각의 지표 이름을 "한글 (English)" 로(평소 값 R4·설비 공통 R8 — glossary 검사), 회사 규모 e2e 의 가짜 API 에 롤 결론·상면 겹침 응답 |
| 26 D-2 카메라 정렬 · D-3 운영 · D-4 ③ 히트맵 · B7 | `f7a960f` | **D-2** `barshape/alignment.py` 상대 회전·배율(다른 카메라 평균 대비 회귀, bar 묶음 로버스트 SE) — 합성 검증 1 통과(0.3°·1°·2° 복원, 헛검출 0), **검증 2 미통과**(bar 마다의 비틀림이 우연히 자리와 상관해 최대 1.25°, 이동에 따른 비틀림은 구별 불가 — 모서리 4대·자유 아핀이면 회전 한 조합만 식별) → PLAN 3.4 대로 **화면에 넣지 않음**(xfail 2건으로 고정, D2 2.19) · **D-3** O6 자동 누적(`config/accumulate.json`, 매일 정한 시각에 지난 성공 이후 ~ 지금 −20분을 [추가] 와 같은 작업으로, 기본 꺼짐, ① 칸·상태 줄·`GET/PUT /accumulate`·[지금 실행]) · O5 품질 보고서 xlsx(설비·롤·bar 시트, 이름 텍스트·날짜 형식·비율 %, ② [품질 보고서 xlsx]) · O4 진단 묶음 zip(버전·설정 가림·로그 가림·최근 작업·데이터셋 모양, 측정값·설비 이름·호스트·계정·비밀번호 없음, ① [진단 묶음 내보내기]) · O10 e2e 가 자기 표(`log.BarsData_e2e_base`)를 읽어 pytest 재시드와 겹치지 않음, e2e 가 돌면 docker pause 테스트 건너뜀, 마진 탭 시간 측정 전 예열, `make push-ci` (push 후 그 커밋의 CI 가 녹색인지까지) · **D-4** ③ 층 히트맵 [원값 | 이웃 bar 차이 | 모양 × 크기 | 나머지](C8 · C7, 설명 몫 %), 세로축 [층 | 경과 시간] 과 R² 판정(C5), 롤 평균 ± CI 와 롤·bar 변동 몫(C9) · **B7** ④ 상면 겹침 그림(교집합 다각형, 변마다 그 변을 만든 층 — 누르면 그 층, 상세 지수 칸 안). D2 2.14 · 2.19 · 2.20, 부록 D v0.3.34~36 |
| 27 D-5 형상 유형·변 휨·초기 20층 | `a4fa101` | B8 형상 유형 **S자형**(3차 항 HAC, 굽는 점 가운데 60 %)·**계단형**·**꺾임형**(추세 분할의 확정 사건, 크기 하한 2.0 µm · 2.5 µm/100층 잠정) — 휨·S자·주기 bar 에는 계단·꺾임을 붙이지 않음(곡선·파형이 조각나 보이는 것), 합성 240 bar 의 유형 정답 그대로 · B11 **변 휨**(5·6대: 가운데 카메라가 같은 변 모서리 직선에서 바깥으로 벗어난 µm 와 층 추세, ④ 상세 지수) · F7 **초기 20층 예측력**(엇갈림 편차 8개 → 최종 MARGIN, 한 bar 씩 뺀 R² 와 C 이하 AUC, ② 진단·③ 마진·Grade). D2 2.21~2.23, 부록 D v0.3.37~39 |
| 28 D-6 규격 입력·대용량 가드·표시 한계·바뀐 것·최근 | `65d40aa` (+ `ff405f7` · `d693630` 보완) | I7 ① 설비 규격 입력(붙여넣기·파일, 이름 또는 * 규칙 + mm, 잘못된 줄 번호, config/equipment_sizes.yaml, 이전 파일 .bak) · O7 대용량 가드(미리보기에 메모리 예상 = 행 × 3.3 KB(하루치 실측) vs 이 PC 여유(없으면 전체의 60 %)의 40 %, 넘으면 경고와 [n개로 나눠 받기 (첫 부분)]) · O8 ① 표시 한계·하한(지수별 주의·경고, 품질 점수 가중치, 설비 비교 표본 기준을 화면에서 — config/display_overrides.json, 변경 이력·되돌리기·기본값으로, 저장하면 화면 캐시 비움) + **D3 재보정 도구**(엔진 하한은 읽기 전용, 지금 데이터의 p50·p90·p95 와 하한 이상 몫 — 값은 바꾸지 않음) · O9 바뀐 것(docs/CHANGELOG.md 의 이 버전 절, 첫 실행 때 한 번·머리줄 [바뀐 것]) · S4 최근 본 위치(③ 설비·롤, ④ bar, ② 진단 — 5곳, 층 이동은 기록 안 함) |
| 29 R2R_PERF 뒤 fp-run 속도 | `0e94a16` | 두 롤을 제대로 이어 붙이자(C 8) ③ fp-run 이 51 bar · 13,164 열로 늘어 0.751 초(기준 0.75) → 값을 파이썬 목록 대신 numpy 조각으로 모으고 직선 적합 한 번·Datum 배열 한 번 → **0.678 초**. R2R_PERF 나머지: ② 7일 0.82 초, 로드 중 다른 요청 최대 **0.16 초**(1,156건, 중앙값 0.029), ② 비교 0.42 · 진단 0.07 · ④ 결과 묶음 0.11 · Datum 추세 0.15 초 |
| 30 E-1 로드 메모리 | `ae0a0a9` | 새 DB 데이터셋을 설비 묶음(약 20만 층)마다 계산·바로 parts 에 저장(`dataset.ingest_stream`, 통째 계산과 같은 결과), 페이지마다 표로 받기, db_rows 미리 파일로, 정규화 파일은 묶음이 끝나면 놓음, 로드 프로세스는 GC 평소대로, 화면 준비는 설비 parts 하나씩·작업자는 매번 새로 띄우고 끝나면 내림 — 하루치(집 맥): 로드 프로세스 최대 **1.81 GB**(이전 2.6~3.5), 합계 2.52 GB(이전 약 4.4), 로드 196 s(+3~4 %). 미리보기 "예상 메모리"(200 MB + 행 × 1.5 KB), 경고 = 여유의 절반 |
| 31 E-2~4·6·7 확인 수정 | `4a3f0d6` · `55a5f91` · `3645ce5` · `80a6053` · `c0b1dcd` | ④ fp= 링크가 layer= 없이도 FP 창 · 결론 R4 는 2배 이상만, 결론 줄 3조각 + 더 보기 · ③ 품질 사슬 셋째 줄 사전 이름(+ 용어 검사) · ④ Datum 작은 추세선·R8 조각 e2e · BACKLOG 2.2 |
| 32 E-5 fp-run 서버 | `6f5a9a8` | 이어 붙인 열을 선택마다 한 번만(데이터셋 캐시), 폭·확대는 자르기만, bar_geometry 기억, 이동평균 벡터화 — 서버 계산 0.82 → 0.45 s, 확대 0.13 s (첫 요청은 데이터셋 열기 포함 0.59~0.70 s — 목표 0.4 s 는 다시 켠 직후 첫 요청은 못 맞춤) |
| 33 E-11·12 R14 · 카메라별 구간 | `48500ff` | ③ FP 연속 차트: 등급 색 띠 · 허용 띠 · [이어 붙이기 | 실제 시각] · 층 성분 줄 · 카메라별 구간·사건, ② 진단 "먼저 움직이는 카메라"(5층 이상 먼저, 표본 적음) |
| 34 E-13·14 분석 통계 · 참고 등급 사전 조사 | `8c17c82` | 진단 묶음 analysis_stats.xlsx(집계만), 참고 등급 v0 재료·두 절단 규칙·전이표·이유 R1~R7(화면 없음), 로드 기록에 최대 메모리 |
| 35 E-16 지표 설명서 대조 | `9fd18e1` | docs/indicators 1~3 을 코드와 대조, 초안 표시 지움, rc3·rc4 추가분 — D2 와 코드가 다른 곳 5건은 보고만(D2 1·3절 단위, 4.2 하한 표, 관측 불가 키, 2.13 사건 창, "§5.13" 인용) |

- 성능 기준(집 맥, 회사 규모 시드 하루, 서버 새로 켠 직후, 기준의 절반 목표): ② 첫 그림 0.40·다 채움 0.53 초, ③ 롤 2개 0.46~0.65 초, 탭 0.11~0.13 초, ④ 0.36~0.37 초, 7일 규모 ② 0.80 초(API) — 전부 통과. `R2R_PERF=1 pytest tests/test_perf_scale.py`, `PERF_WEB=… npx playwright test e2e/perf.spec.ts`.
- 남은 것: 하루치 재계산(작업자 4개) 85 → 51.7 초(목표 "절반 이하" 미달, 층 교집합 계산이 남음).
- 남은 것(rc5): 로드 중 다른 데이터셋 요청의 최대 응답이 집에서 0.45~0.93 초(기준 1 초, 회사 PC 는 2~3배). 남은 멈춤은 정규화(DB 행 → 표, Decimal 변환)와 로드가 끝날 때 큰 표를 한꺼번에 놓는 순간(서버 프로세스 안, 각 0.6~1.4 초를 탐침에서 관찰). 표를 열 단위로 놓는 시도는 효과가 확인되지 않아 넣지 않음 — 정규화를 작업자 프로세스로 옮기는 것이 다음 후보.
- 기존 데이터셋은 처음 열 때 한 번 재계산·변환(집 7개 0.7~10.2 초, 하루치 72 초), 변환 전후 화면 값 동일.

## v0.6.0-rc3 (2026-11-12)

| 항목 | 값 |
|---|---|
| 범위 | 묶음 1 확인 반영 H13·H14·H15·A11·A12 · 묶음 2 로드 편의 E5b·E6 · 묶음 3 ④ 완성 A8·A7·F2·F4·F5·E1 · 묶음 4 ③ 품질 사슬·배치 L1·H9·H8·C1·E3 · 묶음 5 ③ 마진·Grade 탭 C3·C4·H11 · 묶음 6 사건 띠와 구간 계산 B1·B2·B3·T1·X4(저장)·X5. **rc4 로 넘김: B5 결정 층 · B9 지수 카드 원인 결론 화면 · F5 프로파일 역연장 점선**(계획의 "시간이 모자라면" 순서) |
| 승인 보완 4건 | ① 구간·사건을 로드 때 `bar_segments`·`bar_events` 표로 저장(카메라별 구간만 API) ② 경계를 ±5층 1층 단위로 재조정, 오차 분포 보고 ③ 마진·Grade 탭은 ③ 에서 고른 롤(없으면 화면 전체), API `rolls=` ④ 일시정지 동안 연결은 풀에 반납, 핑 계속, 30분 넘으면 "받은 n 조각 유지 중" — 모두 반영 |
| 커밋 | `e3de830` 문서 · `f76cad7` 묶음 1 · `4e55c89` 묶음 2 · `3c58401` 묶음 3 · `f9b4631` 묶음 4 · `26f9bec` 묶음 5 · `a4757c9` 묶음 6 · `96d7469` OPERATIONS_CHECK 9절 |
| 태그 | `v0.6.0-rc3`(annotated) = `96d7469` |
| 검사 | pytest 468 통과·2 건너뜀(DB 포함; DB 없이 340 통과·130 건너뜀), ruff·vitest 98·tsc·lint·build, e2e 254 통과 |
| CI | 평소(묶음마다 녹색 확인) 마지막 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43238214613 · 릴리스 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43240156261 |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.6.0-rc3 — 일반 5,206,132 B(405개) · offline 106,047,508 B(443개, wheels 37), 첨부 크기 = 로컬, `--check` OK, 한글 파일 이름 0 |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.6.0-rc3`**(`ede76f3`, orphan, 443개 중 441개가 offline 묶음과 바이트 동일 — 다른 것은 `.gitignore` 2개; 비밀 경로 0, docker/.env 비밀번호 값 0) → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.6.0-rc3.zip (받아서 비교: 443개, VERSION v0.6.0-rc3, run.bat CRLF, dist, wheels 37) |
| 미리보기 재사용 | 시드 DB: (a) 같은 조건 → 미리보기 0초·행 집합 동일 (b) 최근 구간: 계획 뒤 행까지 받음 (c) 겹치는 기간 추가 → 없는 행만 (d) 30분 초과·조건 변경·없는 계획 → 다시 미리보기(이유 로그). 회사 규모 하루(134만 행) 미리보기 1.0~2.1 초 → 재사용 0 초(최근 구간 끝 조각만 다시 세기 0.006 초). 회사 실측(13~35 초)만큼 줄어듦 |
| 사건 탐지 검증 | 합성 3 시드 × 120 bar(잡음 0.3 µm): 계단 100 % · 꺾임 93~100 % · 튐 100 %, 경계 오차 중앙값 0~1층 · 최대 4층, 꺾인 뒤 기울기 CI 안 29~30/30, 추세 없는 bar 확정 오검출 0/bar |
| 데이터 | 엔진 키가 바뀜 → 이전 데이터셋은 열 때 자동 재계산(DB 재로드 없음). 집 7개, 작업자 1개 재계산: DB 1시간 분량 14.3 → 16.6~16.7초(+16~17 %), 파일 bar(600층) 12.3~13.0 → 17.4~19.1초(+41~47 %), 작은 것 1.7~1.9 → 2.1~2.2초. **계획 상한 15 % 를 넘음 — rc4 에서 줄임** |
| 바뀐 동작 | 같은 기간을 같은 데이터셋에 다시 로드하면 DB 에서 0행(이미 있는 구간은 받지 않음) — 테스트 3개를 새 동작에 맞춤 |
| 남은 확인 | 갈래·요인 이름과 결론 문구, 만약 분석·Datum 진단이 현장 판단과 맞는지, 사건 위치, 관리 한계 문구(9절) |

## v0.6.0-rc2 (2026-11-12)

| 항목 | 값 |
|---|---|
| 범위 | ① E4 취소 즉시 중단 · ② E5a DB 대기 원인 표시 · ③ A3·A4·A5·A9 + F1·F3 등급 변화 원인 분해 · ④ A6·A10·E2 원인 패널 · 여유: "평균 최종 MARGIN". **rc3 로 넘김: A8 만약 분석** |
| 커밋 | `23a0f31` 취소 · `98d7423` 대기 원인 · `0af6e34` 원인 분해(엔진) · `c788b9b` 원인 패널 · `ef8d93b` 최종 MARGIN · `4b479dd` 문서 · `476c9ca` DB 테스트 표시 수정 |
| 태그 | `v0.6.0-rc2`(annotated) = `476c9ca`. 처음 `4b479dd` 에 단 태그는 DB 없는 CI 러너에서 테스트 표시 누락(test_waitcause_db 에 needs_db 없음)으로 실패할 것이라, 사용자 승인 후 원격 태그·bundle 브랜치를 지우고 고친 커밋에 다시 만듦(프리릴리스 전) |
| 검사 | pytest 428 통과·3 건너뜀(DB 포함, test_consistency 14 — 최종 등급·원인 패널 = 저장값 = DB), ruff·vitest 96·tsc·lint·build, e2e 222 통과·2 건너뜀 |
| CI | 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43056942890 · 릴리스(release-gate 7개 + 묶음) https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43070723513. **E5a~문서 커밋(98d7423~4b479dd)의 평소 CI 는 같은 원인으로 실패했었음** |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.6.0-rc2 — 일반 5,061,509 B(374개) · offline 105,902,885 B(412개, wheels 37), 첨부 크기 = 로컬, `--check` OK, 한글 파일 이름 0 |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.6.0-rc2`**(`c76a77a`, orphan, 411개 중 409개가 offline 묶음과 바이트 동일 — 다른 것은 `.gitignore` 2개, 빠진 것은 `.github/`; 비밀 경로 0, docker/.env 비밀번호 값 0) → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.6.0-rc2.zip (받아서 비교: VERSION v0.6.0-rc2, run.bat CRLF, dist, wheels 37) |
| 취소 실측 | WAITFOR 30초 조회 중 취소(pymssql·python-tds): 다운로드 2연결·미리보기 표시 2~13 ms, 취소됨 0.00~0.04 s, 서버에 남은 조회 0, 데이터셋 바이트 동일, 직후 로드 정상. 취소에 응답하지 않는 조회: python-tds 2.0 s(소켓 닫음), pymssql 2.8 s(연결을 버림 — 서버 쪽 조회가 잠시 남을 수 있어 화면에 안내) |
| 대기 원인 | WAITFOR 로 붙잡은 조각 → 10초 뒤 "DB 처리 중"(핑 정상) + 남은 시간 계산 중지, 컨테이너 일시 중지 → "연결 끊김". 네트워크 지연은 맥에 tc 가 없어 판정 표 단위 테스트로만 |
| 데이터 | 엔진 키가 다시 바뀜 → v0.5.0·rc5·rc6·rc1 데이터셋은 열 때 자동 재계산(집 7개: 1시간 분량 약 37초, 작은 것 1~6초, DB 재로드 없음). 원인 계산으로 재계산 시간 +2.5~4 % |
| 남은 확인 | 원인 결론 문구·요인 이름이 현장 판단과 맞는지(10.1 #6, #9) · 임시 하한·품질 점수 가중치(rc1) |

## v0.6.0-rc1 (2026-11-11)

| 항목 | 값 |
|---|---|
| 범위 | ① 설계 규격 문제 I1~I6·I8(µm 단위·임시 하한·3D 설계 사각형+편차·편차 확대·눈금자·바닥 화살표·규격 선택 지정) → ② Grade 품질 H1~H7·H10·H12 → 여유 A1·A2(④ 마진율 칸·등급 변화 층). **rc2 로 넘긴 것 없음** |
| 커밋 | `ad3d5b5` PLAN 10차 · `c0ab986` µm 단위 · `277bc58` 3D · `b90f127` 규격 선택 · `6f42d4d` 품질 지표 · `e5b6715` 눈금자 위치 · `5fae4e9` ②③ 품질 화면 · `16297e7` 마진율 칸 · `03c56c0` rc1 확인 절 |
| 태그 | `v0.6.0-rc1`(annotated) = `03c56c0` |
| 검사 | pytest 396 통과·1 건너뜀(DB 포함, test_consistency 12 녹색 — 최종 등급·C 이하 비율 ②=③=④ 추가), ruff·vitest 96·tsc·lint·build, e2e 208 통과·2 건너뜀 |
| CI | 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43030944220 · 릴리스(release-gate 6개 + 묶음, 한 번에 통과) https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/43032683292 |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.6.0-rc1 — 일반 5,013,942 B(361개) · offline 105,855,318 B(399개, wheels 37), 첨부 크기 = 로컬, `--check` OK, 한글 파일 이름 0 |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.6.0-rc1`**(`08e0a4e`, orphan, 398개 중 396개가 offline 묶음과 바이트 동일 — 다른 것은 `.gitignore` 2개, 빠진 것은 `.github/`; 비밀 경로 0, docker/.env 비밀번호 값 0, equipment_sizes.yaml·site_stats.json 없음) → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.6.0-rc1.zip (받아서 비교: VERSION v0.6.0-rc1, run.bat CRLF, dist, wheels 37) |
| 데이터 | 엔진 키가 바뀜 → v0.5.0·rc6·rc5 데이터셋은 **처음 열 때 자동 재계산**(DB 재로드 없음). 집 7개 모두 확인: 1시간 분량 약 36초, 작은 것 1~6초 |
| 성능 | ② 회사 규모 가짜 응답(155대·하루): 첫 그리기 형상 색 668 ms → 등급 줄무늬 674 ms, 스크롤 36 → 45 ms(+20 % 기준 안, e2e `scale.spec`) |
| 남은 확인 | 임시 하한(Scale-profile 2.0 µm·Twist 0.5 µm/100층)은 실데이터로 조정 · 품질 점수 가중치 [결정필요] · e2e `scale.spec` "② → ③ sections" 가 전체 실행 중 가끔 시간 초과(단독 3/3 통과, rc1 이전에도 1회) |

## v0.5.0 (2026-11-11)

| 항목 | 값 |
|---|---|
| main | 병합 커밋 `1dc56ad` "Release v0.5.0"(`--no-ff`, 부모 `3818a6c` + feat/datum-ui `05af238`, 충돌 없음). rc6 대비 바뀐 파일 = 문서 7개(코드 0) |
| 태그 | `v0.5.0`(annotated) = `1dc56ad` |
| 검사(main) | pytest 383 통과·1 건너뜀(DB 포함, `test_consistency` 10 녹색), ruff·vitest 88·tsc·lint·build, e2e 190 통과·2 건너뜀 |
| CI | 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42843457535 · 릴리스(release-gate 5개 + 묶음, 한 번에 통과) https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42844136058 |
| 릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0 — **Latest**(prerelease 아님). 일반 4,941,980 B(342개, sha256 f54718ea…) · offline 105,783,356 B(380개, wheels 37, sha256 ff7db777…), 첨부 크기 = 로컬, 파일 이름에 한글 0 |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.5.0`**(`8610d31`, orphan, 379개 중 377개가 offline 묶음과 바이트 동일 — 다른 것은 `.gitignore` 2개, 빠진 것은 `.github/`; 비밀 파일·값 0) → Code → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0.zip (받아서 다시 비교: VERSION v0.5.0, run.bat CRLF, dist, wheels 37) |
| 데이터 | rc5·rc6 데이터셋·`config\` 는 다시 로드 없이 열림(backend·data/meta 가 rc5 와 바이트 동일 → 엔진 키 같음) |

회사 rc6 테스트 통과(마진율 재현 OK, 카메라 OFF 가 일부 층에만 있는 bar 거의 없음, 속도 문제없음) → **v0.5.0 = rc6 과 같은 코드 + 문서 정리**. `feat/datum-ui`(feat/db-source·feat/cache·feat/roll-matrix 포함)를 main 에 `--no-ff` 병합("Release v0.5.0"). 회사에서 받는 곳은 브랜치 **`bundle/v0.5.0`**(Download ZIP), 점검은 [OPERATIONS_CHECK.md](OPERATIONS_CHECK.md). rc5·rc6 의 `config\`·`data\` 는 그대로 옮겨 쓴다(백엔드·data/meta 가 rc5 와 같음 → 엔진 키 같음). 다음 작업은 v0.6.0([PLAN_v0.6.0.md](PLAN_v0.6.0.md)), 브랜치 `feat/v0.6`.

## rc6·rc5 기록 (2026-11-08 ~ 11-09)

**rc6 (2026-11-09)**: v0.5.0-rc6 = rc5 + 홀짝 보기 변경(그 홀짝 층만 표시, D2 2.8) + ④ 3D 90° 회전·카메라 선·도구 정리(D2 2.9) + 링크 시점·카메라 튐 버그 수정. **백엔드 변경 없음**(backend/·data/meta 가 rc5 와 바이트 동일, 엔진 키 같음) → rc5 의 `config\`·`data\` 를 그대로 옮겨 쓴다. 회사 테스트 = COMPANY_TEST **v5**(rc6 주, rc5·rc4 예비). 릴리스:

| 항목 | 값 |
|---|---|
| 태그 | `v0.5.0-rc6`(annotated) = `fdd6c78` · 이전 `v0.5.0-rc5` = `a050fac` |
| CI | 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42632944272 · 릴리스(태그, release-gate 5개 + 묶음 녹색, 한 번에 통과) https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42633521600 |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0-rc6 — 일반 4.9 MB(339개, sha256 f38344db…), offline 105.8 MB(377개, sha256 b98f37f8…), 첨부 크기 = 로컬 |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.5.0-rc6`**(`a45a7ef`, orphan, 376개 파일 중 374개가 offline 묶음과 바이트 동일, 다른 것은 `.gitignore` 2개, 빠진 것은 `.github/`; 비밀 파일·값 0) → Code → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0-rc6.zip (받아서 다시 비교: VERSION v0.5.0-rc6, run.bat CRLF, dist·wheels 37개) |

**한 줄(rc5 때)**: **v0.5.0-rc5 릴리스 완료**(rc4 + 서버 캐시 + 화면 간 일관성 #1~#17) → 회사 테스트는 **rc5 가 주 테스트**(COMPANY_TEST **v4**). rc4 는 rc5 에서 설치·로드가 막힐 때만 쓰는 예비다.

| 항목 | 값 |
|---|---|
| 작업 브랜치 | `feat/datum-ui` (worktree `../R2R_Stacking_Analysis_datum`, 모두 push, main 병합 안 함). `feat/db-source`·`bundle/v0.5.0-rc4` 는 rc4 그대로 |
| 태그 | `v0.5.0-rc5`(annotated) = `a050fac` · 이전 `v0.5.0-rc4` = `04a22f7` |
| CI | 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42471256170 · 릴리스(태그) https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42471637841 — release-gate 5개 녹색. 묶음 작업은 처음에 GitHub 의 uv 다운로드 504 로 실패해 그 작업만 다시 돌려 녹색 |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0-rc5 — 일반 4.3 MB(sha256 abf94b2f…), offline 105.2 MB(sha256 f961adc1…) |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.5.0-rc5`**(`c45d9db`, orphan, offline 묶음과 같은 내용 — 361개 파일 바이트 동일, 다른 것은 `.gitignore` 2개, 빠진 것은 `.github/`; Download ZIP 도 같은 비교 통과, 비밀번호 값 0건) → Code → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0-rc5.zip |
| 회사 테스트 절차 | [archive/COMPANY_TEST_v4_rc5.md](archive/COMPANY_TEST_v4_rc5.md) **v4 (rc5 기준)**. **DB 데이터셋은 새로 로드**(rc4 것은 "다시 로드 필요"). `config\` 는 그대로 옮겨 써도 된다 |


## feat/datum-ui → v0.5.0-rc5 (2026-11-08): 화면 간 일관성 #1~#17

rc4(`feat/db-source`) + `feat/cache` 를 병합한 위에서 일관성 조사 17건을 고쳤다(계획: 0 병합 → 1 용어집 → 2 계산 통합 → 3 설정 통합 → 4 표시 통일 → 5 검증). main 병합 안 함.

| # | 불일치 (조사) | 처리 | 확인 |
|---|---|---|---|
| 1 | ②③ 과 ④ 의 같은 bar·롤 값이 다름(②③ = bar 중앙값, ④ = Datum) | 저장 지수를 회사 Datum N=20 한 벌로(분석 코어 `pipeline.analyze_fp`), R0 는 엔진 내부 | `test_consistency` (b), e2e `consistency.spec` (③ 툴팁 = ④ 카드) |
| 2 | ③ 매트릭스와 층 히트맵의 기준이 다름 | #1 로 한 벌. 배지 "Datum N=20" 이 모든 화면에 | `test_consistency` (a), e2e |
| 3 | DB 에서 Scale-profile·BSI·라벨이 ③↔④ 다름, D2 "정확 불변" 오기 | #1 로 해소. D2 2.1 은 DB 실측으로 고친 뒤 탐색 N 자체를 제거 | D2 2.1, `test_consistency` |
| 4 | N 을 바꾸면 ④ 일부만 바뀜 | Datum N 20 고정(탐색 N 제거), 마진·GRADE 도 N=20 저장값 | e2e `reference.spec` |
| 5 | GRADE 규칙 둘(표 D, 화면 E) | 계산 GRADE A~D(음수도 D), E 는 DB 만, 마진율 < 0 = "허용 상자 밖" | vitest `grade`, pytest `test_margin`, e2e `db_bar` |
| 6 | 홀짝 판정 둘(LAYER_NAME / 층 번호) | 정규화가 `odd` 열 저장, 모든 계산·화면이 그 열 | pytest `test_db_normalize`, `test_consistency` |
| 7 | ① 마진 재현과 ④ 의 대상 행이 다름 | 재현을 세그먼트 단위 코어 결과로. 1층 없는 세그먼트는 계산 안 함(5단계에서 찾은 회귀 수정) | `test_consistency::test_the_load_reproduces_the_company_margin` (회사 규모 p95 0.0005 %p, GRADE 99.9 %) |
| 8 | ④ 카메라 표·3D 가 LOO 전 값과 섞음, 이동 중앙값 vs Datum 평균 | `bar_cams` 의 d = 엔진 d, Datum = 평균 | pytest `test_db_load_api` |
| 9 | 재생 누적 지수가 화면 계산(다른 추정식) | `GET /bar/prefix` — 같은 추정식, 끝 = 정지 카드 | `test_consistency` (d), 성능 0.15 s |
| 10 | 홀짝 보기 ③(비우기)·④(재계산) 다른 키·뜻 | 설정 `parity` 하나: 지수는 그 홀짝, 그림은 다른 홀짝 흐리게, ③④ 유지 | e2e `settings`·`consistency` |
| 11 | s̄ 고정 범위 셋, ④ 조절 불가, ② 가 ③ 범위 무시 | 표시 범위 표 하나(`app/display.json`), ④ [자동 \| 고정], ② 가 ③ 모드·반전 | vitest `analysisSettings` |
| 12 | 이동평균 s̄ 와 층값 s̄ 같은 이름 | "배율 s̄ (n층 이동평균)" / "(층값)" | e2e `db_bar`·`coords` |
| 13 | 색 램프·CD 색·값 없음 색·풀링 방향·비교색·형상색 | `lib/palette.ts` = `tokens.css`, 층 상세 축 이름 | vitest `palette`, e2e `glossary` |
| 14 | 용어 제각각 | `docs/GLOSSARY.md`, 화면 문구 적용 | e2e `glossary.spec` (①②③④ 금지어 0) |
| 15 | 쓰지 않는 `/heatmap`·`tileColor` | 삭제 | pytest·e2e |
| 16 | 설정 저장 방식 제각각, 단면 URL 없음, 경계 두 곳 | `lib/analysisSettings` 한 방식(URL → 브라우저 → 기본값), 단면 URL, 경계는 `db.form.<site>` | e2e `bar_layout`·`settings` |
| 17 | 180분·20분·t 값이 여러 곳 | `GET /settings` 하나, 화면 대체값 없음 | pytest `test_settings_come_from_one_place_each` |

- 같은 값 대조(`backend/tests/test_consistency.py`, 1e-9 · 히트맵은 표시 반올림): DB 시드 3일(4·5·6 카메라, OFF bar 전체·10층, Y·X 적층) · 회사 규모 30분(Y·X·없음) · 파일 데이터셋 — 모두 녹색.
- 성능(Docker 회사 규모, 캐시 끔, `scripts/bench_consistency.py`): 1시간 로드 11.0 s(rc4 10.6 s, +3.7 %) · ④ bar 열기 0.07 s · ③ 히트맵 31 bar 0.25 s · 재생 누적 0.15 s.
- rc4 대비 저장 지수(같은 입력): Tilt·Bow·Zigzag 같음(1e-14), Twist p95 0.02 µrad/층, Overlap p95 1e-4, BSI p95 0.013, 라벨 DB 49 bar 중 1건(경계값).
- 스크린샷: `screenshots/15_rc5_roll_badges.jpg`(③ 매트릭스·층 히트맵 배지), `16_rc5_bar_badges_margin.jpg`(④ 같은 배지·마진 상자).
- **2026-11-09 ④ 3D 시점·카메라 선·도구 정리**(계산 무변경, D2 2.9): ⟲ ⟳ / Q E 90° 회전(URL az), 카메라 선 [앞쪽만|모두|없음]·칩·가려진 선 점선, 위 막대 1줄(1440)·3D 머리줄·[3D 표시 ▾]. 찾아 고친 것: URL `view=` 가 열 때 적용되지 않던 것(drei 카메라 교체 후 다시 맞춤이 기본 위치를 '사용자 방향' 으로 읽음), 장면을 다시 그릴 때 카메라가 처음 위치로 돌아가던 것. 스크린샷 `19_bar_tools_right_front.jpg`·`20_bar_cam_lines_6_all.jpg`.
- **2026-11-09 홀짝 보기 변경**(계산 무변경, D2 2.8): 홀수층/짝수층이면 그 층만 보임 — ④ 3D 자리 비움·프로파일 점만·③ 히트맵 다시 그리기(행 2배), 탐색·재생·색 범위 자동은 보이는 층 기준, ④ [나머지 층 흐리게 겹치기](`ghost`, 기본 꺼짐). 스크린샷 `17_parity_bar_odd.jpg`·`18_parity_heatmap_odd.jpg`.
- 확인 환경: :8020(API :8022) = 이 worktree. 집 시드 새 데이터셋 `rc5-집-1h`(2019 회사 규모 09시대), `rc5-집-작은시드`(2022 시드 3일).

## rc4 상태 (2026-11-08, `feat/db-source`)

## feat/cache (2026-11-07, 5단계 — 2026-11-08 feat/datum-ui 에 병합됨)

- `v0.5.0-rc3` 태그에서 갈라진 브랜치. `feat/db-source` 는 rc3 상태로 두고(월요일 버그 수정용), 캐시는 월요일 결과를 본 뒤 병합한다. 태그 없음.
- 5-1 서버 캐시(10분 조각, 매니페스트 무효화), 5-2 주기 자동 수집(기본 꺼짐). 규칙 D1 §15-8·15-9.
- 측정(Docker 회사 규모): 1시간 2회차 다운로드 3.3 → 0.3 s · DB 행 56,608 → 0, 1일 2회차 다운로드 94.4 → 3.8 s, 디스크 1일 68.5 MB.

**한 줄**: **v0.5.0-rc4 릴리스 완료**(rc3 회귀 2건 수정 + Chrome 권장) → 회사에서 부산 DB 로 테스트(COMPANY_TEST v3, rc4 기준). 다음 작업은 그 결과를 받아서 정한다.

| 항목 | 값 |
|---|---|
| 작업 브랜치 | `feat/db-source` (모두 push, main 병합 안 함). 다른 갈래: `feat/cache`(서버 캐시·자동 수집), `feat/datum-ui`(④ Datum·좌표·마진·경량 3D) — 둘 다 rc3 에서 분기, 회사 결과 후 병합 결정 |
| 태그 | `v0.5.0-rc4`(annotated) = `04a22f7` · 이전 `v0.5.0-rc3` = `2e38ee8` |
| rc3 대비 | ③ 아래 패널 복구(② 여러 설비 롤 pick= 에서 사라지던 회귀, 원인 `44295a7`) · 상태 줄 404 수정(sites.yaml 에 없는 저장된 사이트) · COMPANY_TEST Chrome 권장(경량 3D 없음) |
| CI | 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42450049072 · 릴리스(태그, release-gate 5개 녹색) https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42450334227 |
| 프리릴리스 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0-rc4 — 일반 3.1 MB(sha256 0950dd48…), offline 103.9 MB(sha256 5cb07510…) |
| **회사에서 받는 곳** | 브랜치 **`bundle/v0.5.0-rc4`**(`26ab36a`, orphan, offline 묶음과 같은 내용 — 319개 파일 바이트 동일, 다른 것은 `.gitignore` 2개, 빠진 것은 `.github/`) → Code → Download ZIP (비공개 저장소라 GitHub 로그인 필요): https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0-rc4.zip |
| 회사 테스트 절차 | [archive/COMPANY_TEST_v3_rc4.md](archive/COMPANY_TEST_v3_rc4.md) **v3 (rc4 기준)**. rc3 의 `data\`·`config\` 는 그대로 옮겨 써도 된다. **rc2 데이터셋은 새로 로드** |
| 개발 PC 테스트 DB | Docker `r2r-mssql`(2022, :11433)와 `r2r-mssql19`(2019, :11434) — 둘 다 `log.BarsData_scale` = 1일치. 2019 시작 명령은 `docker/compose.yml` 머리말 |
| 개발 PC 디스크 | 2026-11-08 밤 남은 공간 약 28 GB(rc5 묶음 작업 후). 오프라인 묶음 만들기에 약 250 MB 필요 |

**다음 rc 를 만드는 순서**(rc3~rc5 같음; 묶음 작업이 GitHub 다운로드 5xx 로 실패하면 `gh run rerun <id> --failed`): 수정 → pytest·e2e → push(평소 CI 녹색) → `git tag -a v0.5.0-rcN -m …` + `git push origin --tags` → 릴리스 CI 의 release-gate 5개 녹색(묶음 2종도 CI 에서 만들고 검사, 아티팩트) → 로컬 `make bundle REF=<태그> VERSION=<태그>` 와 `OFFLINE=1`, `--check` → `gh release create <태그> --prerelease …`(HTTP 500 이면 `gh api` 초안 → curl 첨부 → PATCH draft=false) → orphan 브랜치 `bundle/<태그>`(offline 묶음을 풀어 `.github/` 제거, `.gitignore` 는 dist·wheels 허용판, `frontend/.gitignore` 에 `!dist`, 커밋 blob 과 묶음 바이트 비교, 비밀 파일 검사 후 push) → Download ZIP 을 받아 다시 비교.

**rc3 리허설 (2026-11-07, 깨끗한 폴더 + Docker SQL Server 2019, 읽기 전용 계정)**: dbcheck 5단계 OK(SQL Server 2019, 암호화 확인 불가 = 참고, 필요 인덱스 3개 있음, 마진율 재현 100 %) → 1시간 로드 1.0 s(설비 1대 → ③ 자동 이동) → ④ 회사 Datum·마진율 표·다음 bar → ① 폼 기억·[다음 1시간 →] 병합 신규 5 → 같은 1시간 재추가 신규 0 / 갱신 0 / 중복 5 → ① 최근 로드 3건 → 닫힌 포트·끝 < 시작 오류 메시지. 리허설에서 찾은 문제 1건(④ 기준이 회사 Datum 대신 기존으로 열림) 고침(`fix(view)`).

**rc4 회사 테스트 뒤 결과별 다음 작업**: COMPANY_TEST v3 6절.

**미구현(다음)**: 층 단위 카메라 OFF 재적합, "빠진 구간만" 증분·캐시와 주기 자동 수집(5단계), ② 히트맵 모드와 설비 요약 패널, 시간 표시 토글.

---

**회사 배정 포트: web 8010, api 8011** (확인됨 2026-11-03). 값은 루트 `ports.json` 한 곳에 있다(e2e 18010 / 18011).

## 브랜치·태그·릴리스

- **v0.5 작업 브랜치는 `feat/db-source`** 이다(`feat/roll-matrix` 에서 갈라짐). 모두 push 되어 있고 main 에는 병합하지 않았다. `git log --oneline feat/roll-matrix..feat/db-source` 로 확인한다.
  - 태그 `v0.5.0-rc2`(prerelease, 회사 테스트 대상): rc1 + 롤 완결 2단계 조회를 롤 인스턴스 구간으로 한정(미리보기 행·MB = 실제 사용량). 묶음 2종은 rc1 과 같은 구성. 같은 내용의 orphan 브랜치 `bundle/v0.5.0-rc2`(Releases 첨부를 받을 수 없는 회사용).
  - 태그 `v0.5.0-rc1`(prerelease): 묶음 2종 — `…_v0.5.0-rc1.zip`(일반, 첫 실행에 인터넷으로 uv sync) / `…_v0.5.0-rc1_offline.zip`(wheels 포함, 인터넷 불필요, Python 3.12 는 PC 에 있어야 함).
  - 테스트 SQL Server: `make db-up && make db-seed`(Docker, :11433, 비밀번호는 `docker/.env` — git 제외). 시드 테이블 `log.BarsData`(6,071행·롤 10·설비 3), `log.BarsData_midnight`, `log.BarsData_e2e`(병합 e2e 가 초기화·추가).
- rc4 까지의 작업 브랜치는 `feat/roll-matrix` 이다.
  - 모두 push 되어 있다. `git log --oneline main..feat/roll-matrix` 로 확인한다.
  - **main 에는 아직 병합하지 않았다.** 회사 실데이터 테스트를 마친 뒤 사용자가 병합한다.
- 태그(모두 annotated)

  | 태그 | 가리키는 곳 | 내용 |
  |---|---|---|
  | `v0.4.0-rc4` | `feat/roll-matrix` (`git rev-list -n1 v0.4.0-rc4`) | 시험판(prerelease) — rc3 회사 테스트 수정: 사용자별 데이터셋, 롤 = bar 1 기준, 계산 기준 4종, 홀짝 엇갈림 판정 제거 |
  | `v0.4.0-rc3` | `2472f41` | 시험판(prerelease) — 회사 배정 포트 8010/8011, 분리 모드 |
  | `v0.4.0-rc2` | `feat/roll-matrix` 의 `8716418` | 시험판(prerelease) — 회사 파일 형식 대응 |
  | `v0.4.0-rc1` | `feat/roll-matrix` 의 `99181d2` | 시험판(prerelease) — 회사 PC 에서 형식 오류, rc2 로 대체 |
  | `v0.3.1` | main `3818a6c` | 회사 실데이터 테스트 기준(백업) |
  | `v0.3-loader` | — | 실설비 형식 로더 완성 시점 |
  | `v0.2-engine` | — | 사용자가 의도적으로 옮긴 것. 그대로 둔다 |

- GitHub Releases
  - `v0.4.0-rc4`·`v0.4.0-rc3`·`v0.4.0-rc2`·`v0.4.0-rc1`(prerelease)와 `v0.3.1` 에 `R2R_Stacking_Analysis_bundle_<버전>.zip` 이 올라가 있다.
  - 묶음 안에는 소스, 빌드된 화면, run.bat/run.sh, .vscode 가 들어 있다. 실데이터는 없다.
  - `v0.3.1` 은 시험판이 아닌 유일한 릴리스라서 GitHub 에 "Latest" 로 표시된다.
  - 묶음 만들기: `make bundle REF=<태그> VERSION=<태그>`. 결과는 `release/` 에 생기고 git 에서 제외된다.

## feat/roll-matrix 에서 끝난 것

**rc3 회사 테스트 반영·전체 점검 (rc4, 2026-11-04)**

- 용어: 화면·README 의 "모델" → "모델"(식별자 `product` 유지).
- 다중 사용자(D1 §14): 데이터셋은 서버 공유, 보는 데이터셋과 보기 설정(ref·n·ma)은 브라우저별(주소 → 브라우저 → 서버 기본값). 모든 조회 API 가 `dataset` 을 받는다. 서버 전역 activate 제거, 업로드 큐·대기 순번·올린 시각, 삭제·롤 보정 확인 창과 동시 변경 알림.
- 화면: 모든 내부 이동은 화면 내 전환이며 dataset·설정을 유지한다. 상태는 주소에서 복원된다. 요청은 10초 timeout 이고, 오류 표시(상태·경로·요청 ID)와 [다시 시도]가 있다.
- 서버: 경로는 프로젝트 루트 기준 절대 경로다(배너·① 하단·`/server-info`). `data/logs/api.log` 에 요청 ID 를 남긴다. 두 실행 경로(run.bat 루트 밖 실행, 태스크 명령)는 Windows CI 에서 같은 결과를 확인한다.
- 롤 구분 기본 = bar 번호 1(정지 기준은 옵션, 기본 off). v2 샘플 구조(하루 12 bar)는 하루 1롤이다.
- 홀짝 엇갈림은 형상 유형·BSI·카드에서 제외했다. 설계 오프셋 차감은 유지하고, 편차는 상세 지수의 숫자로만 보인다.
- 계산 기준: 기존(bar 중앙값) | 1~N층 평균, 고급에 측정값 그대로·초반 N층. ③ 과 ② 히트맵이 공유하고, 지수·형상을 다시 계산한다. 이동평균 N 은 5–201 홀수다.
- 3D MD·CD 화살표와 방향 표시가 카메라와 함께 회전한다.
- 전체 점검에서 고친 것: 외부 폰트(오프라인 지연), bar 전환 시 선택 층 유실, 삭제 직후 404, 삭제 후 기본값, 3D key 중복, 라우터 경고, 라벨 줄바꿈, 마지막 업로드 표시.


**회사 배정 포트·분리 모드 (rc3, 2026-11-03)**

- `python -m app.serve` 기본 = 분리 모드: 화면 8010(`app/proxy.py`, dist + `/api/*` 를 API 로 스트리밍 프록시) · API 8011(127.0.0.1 내부).
  - 감독 프로세스가 두 자식을 띄운다. 한쪽이 죽으면 다른 쪽도 끄고, Ctrl+C 한 번에 둘 다 끈다. 자식은 감독 pid 를 감시해 고아로 남지 않는다.
  - 포트 사용 중이면 "화면 포트 8010 …" / "API 포트 8011 …" 로 어느 쪽인지 밝히고 종료 코드 2.
  - CORS 는 기본 없음. `--api-host 0.0.0.0`(`R2R_API_HOST`)일 때만 화면 주소를 허용한다.
  - 한 포트 모드는 `--mode single --port N` 으로 유지.
- `run.bat` / `run.sh [화면포트] [API포트] [host]`, 인자 없으면 8010/8011 · 127.0.0.1. 개발 `make api` 8011 · `make web` 8010, e2e 18011 / 18010.
- 테스트 `tests/test_split.py`(SSE 순서·분할 도착, 64 MB 업로드, 포트 사용 중, 한쪽 종료, 감독 kill, Ctrl+C, CORS). CI Windows 스모크는 인자 없는 run.bat.
- 문서: D1 13절, README(접속 주소 `http://<서버IP>:8010`, 방화벽 8010 인바운드).

**회사 파일 형식 대응 (rc2, 2026-11-02)**

- 회사 형식의 바이트를 그대로 재현하는 합성 생성기 `scripts/gen_company_like.py`(`make fixtures`)와 `tests/test_company_like.py`. 값은 합성이다.
- 파일명: 기간 zip, 콜론·밑줄·대시 시각, 밑줄 뒤 공백을 허용한다.
- 단일 파싱 경로: `decode_text`(BOM 개수 무관) → `csv.reader` → 이름 매핑(yaml `columns` 허용 이름 목록) → 값. 실패 사유별 메시지를 낸다.
- 모든 파일 I/O 에 인코딩을 명시한다(ruff PLW1514, pytest EncodingWarning=error). 실행기에 `PYTHONUTF8=1`. CLI 는 비 UTF-8 콘솔에서도 죽지 않는다.
- `inspect --header` / `--rows` 진단.
- bundle 의 dist 검사, 화면 빌드가 없을 때 serve 가 안내한다. run.bat 이 종료 코드를 전달한다.
- GitHub Actions CI 두 종류(2026-11-07): **평소**(브랜치 push·PR) = ubuntu pytest + DB pytest 2019·2022. **릴리스**(`v*` 태그 또는 Actions 수동 실행) = 평소 + Windows pytest + Windows 오프라인 묶음 스모크 + 묶음 2종 생성·`--check`(아티팩트). 회사용 버전이 필요하면 태그를 만들거나 Actions 에서 수동 실행한다.
- **release-gate**(릴리스 실행에서만) 필수 = ubuntu pytest, DB 2019, DB 2022, Windows pytest, Windows 오프라인 스모크. 같은 ref 의 새 push 는 이전 실행을 취소(concurrency). macOS 작업은 없앰(과금 ×10, rc4 때부터 러너 미배정이 잦았음). Windows 일반 묶음 run.bat 스모크도 없앰(오프라인 스모크가 run.bat 을 확인).
- 원인 기록은 D1 1-b, 확인된 형식은 D1 1-a, 회사 테스트 절차·문제 해결 표는 README.

**② 롤 매트릭스**

- 화면 구성
  - canvas 매트릭스: 행 = 롤, 열 = 롤 안 위치, bar 1 이 오른쪽이다.
  - 열 기준 [bar 순번 | 누적 층수 | 정규화]. x축은 필터 전 가장 긴 롤을 기준으로 하고, 셀 폭은 200 px 이하다.
  - 위쪽 열 평균 ± CI, 오른쪽 롤 평균·미니맵, 아래쪽 색 범례·셀 표시·롤 비교·선택 롤 요약 카드.
- 기간 필터
  - datetime 입력 + 히스토그램 브러시.
  - 순수 로직은 `lib/brush.ts` 에 있고 vitest 로 시험한다. 시간대 없는 현지 시각만 쓴다.
  - Playwright e2e 는 서울·UTC 두 시간대에서 돈다.
- 롤 구분
  - "정지 ≥ N분" 재추정과 [롤 분할/병합] 보정.
  - 보정은 데이터셋별 `rolls_override.json` 에 저장한다. 맞지 않게 된 보정은 "적용 안 됨" 으로 표시한다.
- 선택 롤 층 히트맵
  - [나란히 | 한 장씩 | 차이] 세 가지 보기.
  - 색 범위는 선택한 롤 전체가 공유한다. 계산은 `lib/layerScale.ts` 이고 vitest 로 시험한다.
- API: `GET /equipments/{eq}/matrix`, `GET /equipments/{eq}/roll_layers`, `POST /datasets/{id}/rolls`.

**③ Bar 보기 재구성**

- FP 라벨·위치는 데이터셋 pattern_nominal 매핑에서 온다(bar API `nominal.corners`). 하드코딩하던 버그를 고쳤다.
- 층 k 하나로 단면·선택·상세를 통합했다. URL `?layer=k` 와 연동된다.
- 층 프로파일은 4칸 t_x · t_y · 배율 · θ 이다. y = 층이고, 직교 3D 의 층 높이와 같은 높이에 그린다.
- 배율 조작
  - XY 편차 ×1–500, 층 간격 Z ×0.1–20 을 따로 조절한다.
  - Z ×1 은 `layer_thickness_um` 이 있으면 실제 두께, 없으면 표시 기본값(높이 = 설계 폭의 3배)이다.
  - [XY 맞춤] 은 실제 투영으로 한 번 계산한다. bar 를 넘겨도 배율은 유지된다.
  - [원근] 은 등각 보기에서만 켤 수 있다.
- 배치
  - 뷰포트를 채우고, 페이지 스크롤 없이 영역마다 자체 스크롤한다.
  - 1500 px 미만에서는 왼쪽 내비가 번호만 남고, 1200 px 미만에서는 프로파일이 3D 아래로 내려간다.
  - Playwright 로 1920 / 1440 / 1280 세 크기를 검증한다.

**실행**

- `uv run python -m app.serve` = 분리 모드(화면 8010 · API 8011). 환경변수 `R2R_MODE`, `R2R_WEB_PORT`, `R2R_API_PORT`, `R2R_HOST`, `R2R_API_HOST`.
- `run.bat` / `run.sh [화면포트] [API포트] [호스트]` 로도 실행한다.
- `.vscode/tasks.json` 에 태스크 세 개가 있다: 실행(이 PC만), 실행(다른 PC 접속 허용), 파일 점검.

**설정·문서**

- 표시 전용 설정
  - `backend/app/roll_matrix.json`
  - pattern_nominal 의 `pattern_pitch_mm`, `layer_thickness_um`
  - 둘 다 엔진 캐시 키에 들어가지 않는다.
- 문서 갱신: D1, D2, 설계서 8장과 부록 D(v0.3.4·v0.3.5), README.

## feat/db-source 에서 끝난 것 (v0.5, 2026-11-05 ~ 11-07)

rc3 (2026-11-07, 부산 실측 반영 1~4단계):
- 1단계 데이터 규칙: 롤 = EquipmentName·롤 코드·180분 연속성(FIRST_LAYER 미사용), bar 이어 붙이기(로드 순서 무관), 시간대(OccurredAtUtc 무시), 회사 Datum 기준, 회사 마진율·MARGIN·GRADE 재현, 최소 권한 계정, 회사 규모 시드.
- 2단계 DB 조회: 분류된 오류(504·403·422·503·500 + 단계·경과·요청 ID), 연결 풀, PK 범위 다운로드(연결 1–3), 단계형 미리보기와 예상 시간, 설비 목록 캐시, 상태 줄, diag CLI, 다운로드/분석 시간 분리 표시.
- 3단계 화면: ② 155대 규모(검색·정렬·묶기·가상 스크롤·미니맵, 막대 규칙 ◁▷·빗금·눈금·▲), 전역 롤 선택, ③ 설비 단위 ◀ ▶·여러 설비 구간·2줄 머리글, ④ 이전/다음 bar·마진율 표, 로드 후 자동 이동·최근 로드, 로드 폼 기억·[다음 1시간 →].
- 4단계: dbcheck(encrypt·서버 이름·인덱스·--columns), CI 에 SQL Server 2019 추가, D1 §15·D2·README·COMPANY_TEST v3.

rc1·rc2:

- D0: 현 시스템 분석과 결정(PLAN_v2_db.md "D0 결정", 11/7 수정: 병합을 월요일 범위에 포함, 다른 사이트는 거부).
- D1 백엔드: `barshape/dbsource/`(conn·sites·query·fetch·normalize), 포맷 `mssql_barsdata_v1`, 카메라 4·5·6점·OFF, AB_STACK 보정, DB Roll 롤, 스키마 v2, DB 로드 job(연결 → 미리보기 → 조회·다운로드 → 정규화 → 공용 단계, 행·MB·속도). 4점 회귀 불변(rc4 대비 max_abs_diff 0).
- D2 화면: 6단계 내비(① 데이터 로드 ② 적층 설비 보기 ③ 롤 보기 ④ Bar 보기 ⑤ ⑥), ① DB 폼·프리셋·미리보기, ② 타임라인, ③ 롤 집합(같은 설비·모델), ④ 카메라 배치·OFF, 기존 데이터셋 병합(검사·확인·신규/갱신/중복).
- D3 배포: `python -m barshape.dbcheck <사이트>` 점검 CLI, 오프라인 묶음(wheels)과 run.bat 오프라인 분기, CI(ubuntu DB pytest·Windows 오프라인 스모크를 release-gate 필수로), 문서(D1 §15, D2 2.0, README, COMPANY_TEST v2).
- 미구현(다음): 층 상세 GRADE/MARGIN 표시, ③ 여러 설비·모델 롤 집합, 층 단위 카메라 OFF 재적합, "빠진 구간만" 증분, 주기 자동 조회, ② 아래 설비 요약 패널, 시간 표시 토글.

## feat/datum-ui 에서 끝난 것 (2026-11-08, v0.5.0-rc3 태그에서 분기 — 태그·main 병합 없음)

④ Bar 보기의 기준·좌표·마진 표시를 회사 분석 방식으로 다시 정리했다(D2 2.1·2.3·2.4, 부록 D v0.3.11).
- 기준 = 회사 Datum 하나("Datum: 처음 N층 홀짝 각각 평균", N 4~100 짝수·기본 20, 파일 데이터셋 포함). 옛 기준(기존·1~N층 평균·측정값 그대로·초반 N층)은 없앴고, 저장된 옛 값은 Datum 으로 읽는다. 로드 때 저장하는 지수(②③)는 그대로다.
- 좌표 표시 [Datum 상대좌표 | 실제 좌표 | 둘 다]: 카메라별 표(실제·Datum·d·L/W DB·우리·차이), t(z) 실제 궤적, 3D 실제 좌표(예전 "실제 엇갈림" 흡수). 지수는 모드와 무관.
- 층 상세 머리글 GRADE(출처·뜻)·MARGIN, 카메라마다 마진 허용 상자(등급색, 상자 밖이면 굵은 테두리, ×n).
- 3D 색과 ③ 층 히트맵에 GRADE(A~E)·min 마진율(%). E 는 DB = 경사 불량, 계산 = 마진율 < 0.
- 단면 버튼 [전체 표시+강조 | 단면 | 범위], 기본 전체 표시+강조(저장된 선택이 없을 때만).
- 스크린샷: `screenshots/11_layer_detail_margin_box.jpg`, `12_bar3d_grade_color.jpg` (Docker 회사 규모 시드, 합성값).
- 병합: 월요일 rc3 결과 후 사용자 결정. feat/cache 와는 따로(둘 다 rc3 에서 분기).
- 2026-11-08 추가:
  - 경량 3D: 소프트웨어 렌더러 감지·배너·[고화질 | 경량]·frameloop demand·회전 중 hover 정지. SwiftShader 회전 평균 207.8 → 33.9(고화질) / 29.3 ms(경량), D1 §16.
  - 카메라 OFF 표시 [추정 | 0,0 | 실제값], D2 2.5.
  - dbcheck [6] 카메라 OFF 패턴.
  - 남은 것(T4): 시간 표시 [사이트 현지 | UTC | 내 PC 시간]. ①②③④ 의 시각 표시 14개 파일에 걸쳐 있어 다음으로 미룸(로드 기록에 접속자 시간대 저장 포함).
  - feat/db-source 의 COMPANY_TEST "rc3 는 Chrome 권장" 커밋 `ac4420a` 은 로컬에만 있음(push 권한 확인 필요).

## 오늘(2026-11-09) 한 일

| 커밋 | 내용 |
|---|---|
| `3d2d954`·`dab34d7` | 홀짝 보기 = 그 홀짝 층만 표시(④ 3D 자리 비움·프로파일 점만·③ 히트맵 다시 그리기, [나머지 층 흐리게 겹치기]; D2 2.8) |
| `a3d4d13`·`1587056` | ④ 3D 90° 회전(⟲ ⟳·Q/E·면 칩)·카메라 선([앞쪽만\|모두\|없음]·칩·가려진 선 점선)·도구 정리(위 막대 1줄·3D 머리줄·[3D 표시 ▾]); 버그 2건(링크 view= 미적용, 다시 그릴 때 카메라 튐); D2 2.9 |
| `fdd6c78`·`510f4c1` | v0.5.0-rc6 릴리스(태그 `fdd6c78`, `bundle/v0.5.0-rc6` = `a45a7ef`), COMPANY_TEST v5 |

- 검사: pytest 383 통과·1 건너뜀(DB 포함, `test_consistency` 녹색), vitest 88, e2e 190 통과·2 건너뜀. CI 평소 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42632944272 · 릴리스 https://github.com/JoonsJournal/R2R_Stacking_Analysis/actions/runs/42633521600
- 스크린샷: `screenshots/17_parity_bar_odd.jpg`·`18_parity_heatmap_odd.jpg`·`19_bar_tools_right_front.jpg`·`20_bar_cam_lines_6_all.jpg`

## 오늘(2026-11-11) 한 일 — M0 (v0.5.0 정식 릴리스·브랜치 정리)

| 커밋·대상 | 내용 |
|---|---|
| `a692e1b`·`a3fe316`·`05af238` | v0.5.0 문서: CHANGELOG.md, OPERATIONS_CHECK.md(COMPANY_TEST v5 → archive), README 현재 버전 표, PLAN_v0.6.0.md, STATUS |
| `1dc56ad` | main 병합 "Release v0.5.0"(--no-ff, 충돌 없음) = 태그 `v0.5.0`. 릴리스 Latest, `bundle/v0.5.0` = `8610d31` |
| `cac6038`·`003c706` | feat/v0.6: `docs/indicators/01~03`(지표 설명서 초안, 코드 대조 전) |
| `0991d70`·`db8305e` | STATUS: 릴리스 기록, 브랜치 정리 |
| 정리 | 집 데이터셋·캐시를 원래 폴더 `data/` 로 옮김(목록 7개 확인). worktree `_datum`, feat/db-source·cache·roll-matrix·datum-ui, bundle rc2~rc5 삭제 |

- 검사(main): pytest 383(DB 포함, test_consistency 녹색)·vitest 88·tsc·lint·build·e2e 190. CI 평소·릴리스·feat/v0.6 모두 녹색.
- 서버·Docker 는 꺼 둠.

## 남은 일 / 다음에 할 것

**지금 순서 (2026-11-11, v0.5.0 이후)**
1. **v0.6.0** — [PLAN_v0.6.0.md](PLAN_v0.6.0.md)(Grade 품질 표시와 마진·Grade 원인 분석), 브랜치 `feat/v0.6`(rc1~rc3 도 이 브랜치에서 태그).
2. 남은 `[확인필요]` 2건: X 적층 설계 엇갈림 0, 재시작 bar 의 Datum 이 bar 전체인지 세그먼트인지.
3. 1280 이하 화면: ④ 3D 캔버스 폭 약 270 px — 좁다는 의견이 나오면 프로파일 접기(3D 전체 폭).
4. 탐색 N 은 홀짝 항을 넣은 추정식으로만 다시 들인다(D2 2.1). WIP 커밋 `ce5ce38` 은 그대로 둔다.

회사 rc6 결과로 정리된 것:
- **해소**: MARGIN 반올림·GRADE 판정(누적) `[확인필요]` — 마진율 재현 OK.
- **제외**: 층 단위 OFF 재계산 — 카메라 OFF 가 일부 층에만 있는 bar 가 거의 없어 불필요.
- **보류**: 필리핀 — DB 인덱스 생성 대기.
- 회사 rc6 테스트, rc5·rc4 예비, main 병합 결정 → 끝(v0.5.0).

**이전 순서 (2026-11-09 밤, rc6 기준 — 기록)**
1. **회사 rc6 테스트** — [archive/COMPANY_TEST_v5_rc6.md](archive/COMPANY_TEST_v5_rc6.md) v5(확인 10d~10i 포함), 4절 양식으로 결과를 받는다.
   - 데이터 재사용: **회사에 rc5 폴더가 있을 때만** 그 `config\`·`data\` 를 rc6 폴더로 옮긴다(엔진 키 같음 → 다시 로드 없이 열림).
   - **rc4 이하 폴더뿐이면 `config\` 만 옮기고 DB 데이터셋은 새로 로드**한다(rc4 형식은 "다시 로드 필요").
2. rc6 이 설치·로드에서 막히면 rc5(`bundle/v0.5.0-rc5`, [archive/COMPANY_TEST_v4_rc5.md](archive/COMPANY_TEST_v4_rc5.md)) → rc4(`bundle/v0.5.0-rc4`, [archive/COMPANY_TEST_v3_rc4.md](archive/COMPANY_TEST_v3_rc4.md)) 순서로. 막힌 원인은 rc6 에서 고친다.
3. 결과로 **`feat/datum-ui` 의 main 병합 여부를 결정**(사용자).
4. `[확인필요]` 4건: MARGIN 반올림, X 적층 설계 엇갈림 0, GRADE 누적, 재시작 bar 의 Datum 이 bar 전체인지 세그먼트인지.
5. 회사 화면이 1280 이하면 ④ 배치를 다시 본다(위 막대 2줄, 방위 표시 빠짐). 1280 에서 3D 캔버스 폭이 약 270 px 라 좁으면 **프로파일 접기(3D 전체 폭)** 를 검토한다.
6. 탐색 N 은 홀짝 항을 넣은 추정식으로만 다시 들인다(D2 2.1). WIP 커밋 `ce5ce38` 은 그대로 둔다(force push 안 함).

**이전 순서 (2026-11-08 밤, rc5 기준 — 기록)**
1. **회사 rc5 테스트** — [archive/COMPANY_TEST_v4_rc5.md](archive/COMPANY_TEST_v4_rc5.md) v4, 4절 양식으로 결과를 받는다. 2-2b(rc4 와 같은 1시간 비교)는 rc4 결과가 있을 때만(선택).
2. 결과로 **`feat/datum-ui` 의 main 병합 여부를 결정**(사용자).
3. **rc5 가 설치·로드에서 막히면 rc4 로 같은 순서**(COMPANY_TEST v3 = [archive/COMPANY_TEST_v3_rc4.md](archive/COMPANY_TEST_v3_rc4.md), `bundle/v0.5.0-rc4`). 막힌 원인은 rc5 에서 고친다.
4. 함께 정할 `[확인필요]` 4건: MARGIN 반올림, X 적층 설계 엇갈림 0, GRADE 누적, 재시작 bar 의 Datum 이 bar 전체인지 세그먼트인지.
5. 탐색 N 은 홀짝 항을 넣은 추정식으로만 다시 들인다(D2 2.1). WIP 커밋 `ce5ce38` 은 그대로 둔다(force push 안 함).

아래 0번 이하는 rc3·rc4 때의 기록이다.


0. **v0.5.0-rc3 회사 테스트(부산 DB)**: CI 결제 문제가 풀리고 rc3 를 낸 뒤 [archive/COMPANY_TEST_v3_rc4.md](archive/COMPANY_TEST_v3_rc4.md) v3. 결과(4절 양식)로 연결 수 기본값·하루 행 수 상한·`[확인필요]` 3건을 정한다. main 병합은 사용자 승인 후.

0-a. **테스트 DB 경합 (2026-11-08, feat/datum-ui)**: pytest 와 e2e 를 동시에 돌리면 e2e `db_load.spec.ts` 의 "로드 후 자동 이동" 검사가 공용 테스트 DB(Docker r2r-mssql :11433) 경합으로 간헐 실패한다(따로 돌리면 통과). e2e 전용 DB(또는 테이블)를 분리하거나, make 타깃에서 pytest → e2e 를 직렬로 실행한다.

**캐시 다음 할 일 (2026-11-07 사용자 결정, `feat/cache` 병합은 월요일 rc3 결과 확인 후)**
- C1. 분석 결과 재사용: content_hash 가 같은 완결 bar 는 지수·정규화 결과를 재사용(데이터셋 간 공유 캐시). 자동 수집과 결합해 **1일 로드 10초 이내**가 목표(지금 캐시 2회차 1일 84 s 중 분석 80 s).
- C2. 엔진 프로파일링 후 정규화·묶기 벡터화.
- C3. 캐시 디스크: 1일 약 70 MB → 14일 약 1 GB. 회사 서버 디스크를 확인한 뒤 `cache.days` 결정.

1. 회사 PC 에서 rc4 를 새 폴더에 풀어 다시 테스트하고 결과를 반영한다. 실행 전 배너의 **프로젝트 폴더·데이터 폴더**를 확인한다(run.bat·태스크가 같은 폴더인지). 문제가 생기면 화면의 요청 ID 와 `data/logs/api.log` 를 받는다.
   - `inspect --header` / `--rows` 출력으로 D1 1-a `[확인필요]`(밑줄 뒤 공백, StackTime 형식, 행 끝 쉼표)를 확정한다.
   - 로드 소요 시간을 기록한다(목표 30 s, GitHub Windows 러너에서는 합성 61파일에 48 s).
   - 롤마다 bar 번호가 1 부터 시작하는지 확인한다(롤 구분 = bar 1 기준).
   - D1 10절의 미확인 설정값을 채운다: FP5/6, 단위, StackTime 형식, 모델별 a·b, 홀짝 오프셋, `layer_thickness_um`, `pattern_pitch_mm`, `count_ng_layers_as_consumed`.
2. `run.bat` 과 릴리스 묶음은 GitHub Windows 러너에서 CI 로 실행을 확인한다. 회사 PC(cp949 콘솔)에서의 확인은 rc4 테스트로 한다. 방화벽은 8010 인바운드만 연다.
3. 1280×800 에서 기울기가 큰 bar 는 XY ×200 일 때 3D 높이를 약 57% 만 채운다. [XY 맞춤] 을 누르면 80% 가 된다.
4. 테스트가 끝나면 `feat/roll-matrix` 를 main 에 병합하고 annotated 태그를 단 뒤 `git push origin --tags` 한다. 사용자 승인을 받은 뒤에만 한다.
5. **5단계(P3)에 넣은 성능 항목 — 월요일(11/9) 부산 결과를 본 뒤 결정** (2026-11-07 사용자 결정: 진행 표시가 있으니 1시간 10 s · 1일 2분은 허용).
   - 근거(Docker 회사 규모 시드): 1시간 로드 9.6 s = 다운로드 1.3 + 정규화 1.5 + 엔진 2.0 + 묶기 2.1 + 풀 시작 1 + 기타. 1일 127 s = 다운로드 30 + 분석 94 (행당 0.07 ms). 로드 모달에 "다운로드 n초 / 분석 n초" 표시.
   - 엔진 최적화: 정규화 벡터화(행 → bar 분할·채널 배치), 설비·모델 묶기 벡터화, 증분 묶기(새로 들어온 설비만 다시 묶기).
   - 서버 측 캐시(5-1): (사이트·설비·10분 조각) 정규화 결과 저장, 없는 조각만 DB 조회.
   - 주기 자동 수집(5-2).

## 11/11 저녁 ~ 11/12 새벽 한 일 — v0.6.0-rc1 · rc2

| 릴리스 | 내용 | 태그 · 받는 곳 | 회사 확인 |
|---|---|---|---|
| **rc1** | ① 설계 규격 문제: 지수 µm 단위(규격 무관)·임시 하한(Scale-profile 2.0 µm, Twist 0.5 µm/100층)·3D 설계 사각형+편차(편차 확대 자동·눈금자·바닥 화살표)·규격 선택 지정(`config/equipment_sizes.yaml`) ② Grade 품질 기본 표시(② 줄무늬·등급 분포·C 이하 정렬, ③ 최종 등급·층 등급 띠·롤 분포) + ④ 마진율 칸·등급 변화 층 | `03c56c0` · `bundle/v0.6.0-rc1` | **11/12 오전** (OPERATIONS_CHECK 7절) |
| **rc2** | 취소 즉시 중단(3초 안), DB 대기 원인 표시(단계·표시등 3개·원인 문구), 등급 변화 원인 분해(엔진·API·bar 표 저장), ④ 원인 패널([MARGIN·GRADE] 카드·결론·요인 폭포·결정 카메라·변화 층), 평균 최종 MARGIN | `476c9ca` · `bundle/v0.6.0-rc2` | **11/13 오전** (8절, 7절 함께) |

- rc3 로 넘긴 것: **A8 만약 분석**(rc2 의 여유 항목). 그 밖의 7.1·7.2 항목은 모두 들어감.
- 회사 확인에서 볼 숫자: 임시 하한(형상 라벨이 너무 많거나 적은지), 품질 점수 가중치 [결정필요], 원인 결론 문구·요인 이름이 현장 판단과 맞는지(10.1 #6, #9).
- 교훈: push 할 때마다 평소 CI 결과를 확인한다(rc2 때 DB 테스트에 `needs_db` 가 빠져 CI 가 실패했는데 늦게 알아 태그를 다시 만듦). DB 를 쓰는 테스트 파일은 다른 파일의 fixture 를 가져와도 `pytestmark = needs_db` 를 직접 둔다.
- 데이터: 엔진 키가 rc1·rc2 에서 바뀌어 옛 데이터셋은 열 때 자동 재계산(DB 재로드 없음, 1시간 분량 약 37초).

## 다시 시작할 때

**v0.6 작업(원래 폴더 `~/Developer/R2R_Stacking_Analysis`, 브랜치 `feat/v0.6`, worktree 는 이것 하나)**

```bash
docker start r2r-mssql r2r-mssql19          # 테스트 DB :11433 (2022) / :11434 (2019) — 중지만 했으므로 시드 그대로
cd ~/Developer/R2R_Stacking_Analysis && git pull   # feat/v0.6
make install && make test && make e2e
```

- **다음 = 11/13(금) 오전 rc3 확인 결과 반영 → v0.6.0-rc4** (PLAN_v0.6.0.md 7.3, 금 저녁 ~ 일 18시 기능 마감, 11/16(월) 오전 확인). 맨 앞: rc3 확인에서 나온 문제 → rc3 에서 넘긴 **B5 결정 층 · B9 지수 카드 원인 결론 · F5 프로파일 역연장 점선** → **추세 구간 계산의 재계산 시간 줄이기**(지금 DB 1시간 +16~17 %, 파일 bar +24~47 %, 상한 15 %) → 7.3 의 나머지.
- 서버·Docker 는 꺼져 있다(2026-11-12 24:00). 서버는 `make serve`(:8010/:8011), 비밀번호는 `docker/.env` 에서 환경변수로만.
- 첫 요청 예: "docs/STATUS.md 와 docs/PLAN_v0.6.0.md 를 읽고, 오전 rc3 확인 결과(아래 붙임)를 먼저 반영한 뒤 v0.6.0-rc4 작업을 시작해 줘 (계획 먼저)" + 회사에서 적어 온 rc3 확인 양식(OPERATIONS_CHECK 9절).
- 집 데이터셋 7개는 이 폴더의 `data/` 에 있다(2026-11-11 worktree 에서 옮김: `rc5-집-1h` d900e6aed3, `rc5-집-작은시드` 4e9277c14a, 옛 `집-비교-1h` 35b0686351·9aa166fb84("다시 로드 필요"), 파일 3개). 서버 캐시 `data/cache/` 도 함께.
- 브랜치 정리(2026-11-11): feat/db-source·feat/cache·feat/roll-matrix·feat/datum-ui(로컬·원격)와 worktree `../R2R_Stacking_Analysis_datum`, bundle/v0.5.0-rc2~rc5 삭제. 남은 것: main, feat/v0.6, bundle/v0.5.0, bundle/v0.5.0-rc6, 태그 rc1~rc6·v0.5.0.

**rc6 작업(feat/datum-ui worktree, 기록) — 2026-11-09 밤에 서버(:8020/:8022)와 Docker 를 모두 끔**

```bash
docker start r2r-mssql r2r-mssql19          # 테스트 DB :11433 (2022) / :11434 (2019) — 중지만 했으므로 시드 그대로
cd ~/Developer/R2R_Stacking_Analysis_datum && git pull   # feat/datum-ui
# 화면 :8020 / API :8022 (:8021 은 launchd 가 사용). 비밀번호는 docker/.env 에서 환경변수로만 넘긴다
unset VIRTUAL_ENV; export R2R_WEB_PORT=8020 R2R_API_PORT=8022 R2R_CONFIG_DIR=$HOME/Developer/R2R_Stacking_Analysis/config \
  R2R_DB_PW_HOME="$(sed -n 's/^R2R_READER_PASSWORD=//p' docker/.env)" R2R_DB_PW_HOME_SMALL="$(sed -n 's/^R2R_READER_PASSWORD=//p' docker/.env)"
make serve
```

- 집 데이터셋(이 worktree 의 `data/`, rc6 에서도 그대로): `rc5-집-1h`(d900e6aed3, 2019 회사 규모 09시), `rc5-집-작은시드`(4e9277c14a, 2022 시드 3일), 옛 `집-비교-1h`("다시 로드 필요" 표시 확인용).
- 확인 URL(서버를 켠 뒤):
  - ④ 4대 SEQ4: http://127.0.0.1:8020/bar/u/SEQ4%7CMODEL-Y%7C20261102T081000%7CBar2%7CS1?dataset=4e9277c14a&layer=30&view=front&az=0
  - ④ 5대 SEQ5(FP2 OFF): http://127.0.0.1:8020/bar/u/SEQ5%7CMODEL-X%7C20261102T091000%7CBar2%7CS1?dataset=4e9277c14a&layer=30&view=front&az=90
  - ④ 6대 SEQ6(모두): http://127.0.0.1:8020/bar/u/SEQ6%7CMODEL-Y%7C20261102T101000%7CBar2%7CS1?dataset=4e9277c14a&layer=73&view=iso&fpmode=all
  - ③ 홀수층 히트맵: http://127.0.0.1:8020/roll/SEQ6?dataset=4e9277c14a&metric=Tilt&parity=odd
- rc4 폴더(`~/Developer/R2R_Stacking_Analysis`, feat/db-source)는 :8010 — 예비.

**rc4 이전 (feat/db-source)**

```bash
git fetch && git checkout feat/db-source && git log --oneline main..feat/db-source
make db-up && make db-seed   # 테스트 SQL Server (DB 테스트·e2e 에 필요, 없으면 건너뜀)
make install          # uv sync + npm install + git 훅
make test             # pytest + vitest
make e2e              # Playwright (로컬 Chrome, 고정 fixture 데이터셋)
make api   # :8011 (ports.json api)
make web   # :8010 (ports.json web, /api → 8011)
make serve # 분리 모드 8010 / 8011
```

작업 규칙은 `CLAUDE.md` 를 따른다. 단계마다 테스트·build·lint 를 통과시킨 뒤 커밋하고 push 한다. 태그는 annotated 로 만든다. DB 계정·비밀번호는 어떤 파일에도 쓰지 않는다(config/secrets.yaml 은 회사 PC 에서만).
