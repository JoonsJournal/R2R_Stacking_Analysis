# NOTE — 이 Mac 의 POSIX 세마포어가 바닥남 (수 11/18 13:36)

## 무엇
- 수 13:05 전체 검사(5-6, 9137071)의 e2e `db_merge` 가 "DB 연결 오류 (오류 번호 28)" 로 실패. 다시 돌려도 같음.
- 백엔드의 DB 테스트(`test_db_stitch` 등 13개)도 같은 오류. DB 를 쓰지 않는 `test_ops::test_recompute_all_takes_only_what_is_stale` 도 실패.
- **진짜 원인(확인함)**: 오류 번호 28 은 SQL Server 가 아니라 `OSError(28, 'No space left on device')` — `multiprocessing.Queue()` 가 `Lock()` → `sem_open` 에서 실패. macOS 의 이름 있는 POSIX 세마포어(시스템 전체 `kern.posix.sem.max` = 10,000)가 **16개만 남음**(잠금을 만들 수 있을 때까지 만들어 셈). 개발 서버를 끄고 다시 세어도 16 → 살아 있는 프로세스가 쥔 것이 아니라 **비정상으로 끝난 프로세스가 남긴 것**. 평소의 `Pool` 은 끝나면 돌려줌(시험함).
- 디스크(23 GiB 남음) · Docker 디스크(17 GiB) · DB 컨테이너(정상, 연결 시험 6개 통과)는 문제없음.
- macOS 에서는 이 세마포어를 이름 없이 찾아 지울 길이 없다 → **Mac 을 다시 시동해야** 풀린다.

## 미치는 것
- 이 Mac 에서 데이터 로드(DB · 파일의 작업 프로세스)와 "모두 다시 계산"이 실패한다(앱 자체의 문제가 아님 — 회사 Windows 는 커널 개체로 프로세스가 끝나면 풀림).
- 전체 검사(②)가 녹색이 될 수 없다. **CI(Linux)는 영향 없음.**

## 그 동안 하는 것 (권고로 정함 — RC6_DECISIONS P102)
- 전체 검사 대신 **DB 를 뺀 검사**(`check_nodb.sh`): pytest(DB 없이, 위의 한 테스트만 뺌) · ruff · vitest · tsc · lint · build · e2e(`db_*` 를 뺀 모든 spec). 이것과 CI 녹색이면 push 한다.
- **다시 시동한 뒤** DB 를 넣은 전체 검사를 한 번 돌려 그 사이의 커밋을 모두 덮는다(단계 8 의 8-1 에서도).

## 사용자가 할 일
- 편할 때 **Mac 을 다시 시동**(Docker · Chrome 을 다시 켜기). 다시 시동한 것을 수신함에 적어 주면 DB 를 넣은 전체 검사를 다시 돌린다.
