# 운영 점검표 (v0.5.0)

회사 공용 서버에 새 버전을 설치하거나, 설정·DB 를 바꾼 뒤 확인하는 최소 점검이다. 시험판 때의 전체 확인 절차는 [archive/COMPANY_TEST_v5_rc6.md](archive/COMPANY_TEST_v5_rc6.md)(rc6, v5)에 있다.

- **DB 계정 비밀번호는 `config\secrets.yaml`(또는 환경변수 `R2R_DB_PW_<사이트 대문자>`)에만** 적는다. sites.yaml·문서·메일·사진에는 적지 않는다.
- 실데이터 값(측정값)은 보고에 적지 않는다. 회사 로그 파일은 밖으로 가져올 수 없으므로 문제는 **화면 메시지(요청 ID)** 와 `python -m barshape.diag` 한 줄로 전달한다.
- DB 규칙: [D1 §15](D1_data_schema.md). 지수·마진율: [D2](D2_shape_index_spec.md). 용어: [GLOSSARY](GLOSSARY.md).

| 항목 | 값 |
|---|---|
| 받는 곳 | 브랜치 **`bundle/v0.5.0`** → Code → Download ZIP: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0.zip (Releases `v0.5.0` 의 `…_v0.5.0_offline.zip` 도 내용이 같다. "Source code (zip)" 은 화면·wheel 이 없으므로 받지 않는다) |
| 필요한 것 | Windows x64, Python 3.12(PC 에 설치). Node·git·인터넷 불필요 |
| 포트 | 화면 **8010**, API **8011**(내부) — `ports.json` |
| 브라우저 | Chrome 최신판(또는 그래픽 가속을 켠 Edge), 1280×800 이상 |

## 1. 설치

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 1 | 새 폴더(공백·한글 없는 경로)에 압축을 푼다. 이전 버전 폴더에 덮어쓰지 않는다 | `run.bat`, `wheels\`, `VERSION` 이 있음 | |
| 2 | 이전 폴더에서 옮기기: `config\`(sites.yaml·secrets.yaml)는 항상. `data\`(datasets·cache)는 **v0.5.0-rc5 이후 폴더일 때만** | rc4 이전 폴더면 `config\` 만 옮기고 DB 데이터셋은 새로 로드 | |
| 3 | `run.bat` 더블클릭 | 처음 한 번 `Building backend\.venv from wheels\ …`(1~3분). 배너에 **v0.5.0**·프로젝트 폴더·데이터 폴더 | |
| 4 | 브라우저 `http://127.0.0.1:8010` | ① 데이터 로드가 열림 | |

## 2. DB 점검 (dbcheck)

```powershell
Test-NetConnection <DB 호스트> -Port 1433      # TcpTestSucceeded : True — False 면 IT 에 1433 아웃바운드 요청
cd backend
.venv\Scripts\python.exe -m barshape.dbcheck <사이트>
```

| 단계 | 기대 | 실패하면 |
|---|---|---|
| [1] TCP 도달 | `<호스트>:1433 (n ms)` | 방화벽 |
| [2] 로그인 | 드라이버 · 암호화 · SQL Server 버전 · 1행 읽기 OK | 계정·secrets.yaml·database, TLS 면 `encrypt: prefer` |
| [3] 테이블·컬럼 | 매핑 모두 있음, 필요 인덱스 3개 "있음" | sites.yaml 의 그 사이트 `columns:` (`dbcheck <사이트> --columns` 후보). 인덱스 없음은 경고만 |
| [4] 최근 행 수 | 최근 1시간·1일 행·롤·설비 | 0행 = 설비 정지 또는 `tz` |
| [5] 샘플 bar | 마진율 재현 오차 작음, GRADE 일치율 높음 | 출력 전체를 옮겨 적음 |
| [6] 카메라 OFF 패턴 | 개수만(정보) | — |

끝에 `모든 단계 OK` 이면 run.bat 을 다시 시작한다(Ctrl+C → run.bat).

## 3. 로드

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 1 | ① 데이터 로드 | 칩 **● 연결됨 · n ms · SQL Server …**, 사이드바 아래 상태 줄 "연결됨" | |
| 2 | 최근 1시간 → [조회 미리보기] | 단계 칩이 끝나고 `n행 · 롤 n · 설비 n · 예상 약 n초` | |
| 3 | [로드] | 진행 창 → `신규 n / 갱신 0 / 중복 0`, 마진율 재현 줄, 다운로드 / 분석 초. 3초 뒤 ② 또는 ③ 로 이동 | |
| 4 | ① 로 돌아와 [다음 1시간 →] → [로드] | 경계에서 잘린 bar 는 **갱신**(이어 붙음) | |
| 5 | 같은 1시간을 다시 로드 | **신규 0 / 갱신 0** / 중복 n | |
| 6 | 옮겨 온 데이터셋(rc5 이후) | ① 목록에서 "다시 로드 필요" 없이 열림 | |

## 4. 화면 점검

| # | 화면 | 기대 | 결과 |
|---|---|---|---|
| 1 | ② 적층 설비 보기 | 설비 행 × 롤 막대, 검색·정렬·모델 묶기. 롤 막대 여러 개 → [③ 롤 보기로 비교] | |
| 2 | ③ 롤 보기 | 배지 "롤 구분 = DB(롤 코드·연속성)" · **Datum N=20**, 셀 툴팁 값 = ④ 카드 값 | |
| 3 | ④ Bar 보기 — 층 선택 | 층 상세 **마진율 우리 계산 \| DB 값**(0.01 %p 넘게 다르면 주황), 허용 상자·등급색 | |
| 4 | ④ [홀수층] | 그 홀짝 층만 보임(빈 자리, 프로파일 점), ③ 히트맵도 그 층만 | |
| 5 | ④ 3D ⟳ 4번(또는 E) | 오른쪽면 → 뒷면 → 왼쪽면 → 앞면 으로 돌아옴. "카메라 선 ▾" 칩 배치 = 설비 배치 | |
| 6 | 카메라 OFF 가 있는 bar | 배지 "FPn OFF", 카메라 표 "OFF — 계산 제외", [3D 표시 ▾] 의 OFF 표시 세 모드에서 카드 숫자 같음 | |
| 7 | ◀ 이전 / 다음 ▶ (PageUp / PageDown) | 같은 롤 안에서 bar 번호순, 층·배율 유지 | |

## 5. 문제가 생기면

| 증상 | 먼저 볼 것 |
|---|---|
| `[ERROR] installing from wheels\ failed` | 압축을 다시 푼다. 그래도 실패하면 출력 전체를 옮겨 적는다 |
| `[ERROR] Python 3.12 not found` | `uv python list` / `py -0p` |
| ① "● 연결 안 됨 … (오류 번호 n)" | dbcheck. 20009 = 서버에 닿지 않음(방화벽), 18456 = 로그인 거부 |
| 상태 줄 "DB 응답 대기 중 (경과 n초)" | DB 가 느리거나 잠김. 기다리거나 [취소] |
| 오류 "… (요청 ID xxxx)" | 화면 메시지 그대로 + `backend\.venv\Scripts\python.exe -m barshape.diag` 의 해당 줄(마스킹됨) |
| ① "다시 로드 필요" / "추가할 수 없습니다" | rc4 이전 데이터셋이면 정상 — 새 데이터셋으로 로드 |
| ④ "우리 계산 없음 — 1~20층이 …" | 정상(1~20층 없는 bar). 앞 시간대를 추가 로드 |
| ④ 3D 가 느림 | `chrome://gpu` 에서 "WebGL: Hardware accelerated" 확인. 아니면 그래픽 가속을 켜거나 ④ [3D 표시 ▾] → 경량 |

## 6. 결과 보고 양식

```
[v0.5.0 운영 점검]  날짜:      서버: (Windows 버전)   받은 곳: bundle/v0.5.0 / Releases
1 설치: 배너 v0.5.0 ☐  옮긴 것: config\ ☐ data\ ☐ (이전 버전 ____)
2 dbcheck <사이트>: 종료 코드 __  [3] 필요 인덱스 있음 __/3  [5] 마진율 재현 오차 중앙값 __ %p · GRADE 일치율 __ %
3 로드 1시간: 전체 __초(다운로드 __ / 분석 __) · 신규 __   다음 1시간: 갱신 __   재추가: 신규 0 ☐   옮긴 데이터셋 열림 ☐
4 화면: ② ☐ ③ ☐ ④ 마진율 표 ☐ 홀짝 ☐ 회전·카메라 선 ☐ OFF ☐ 이전/다음 ☐
문제: (번호 · 화면 메시지 그대로(분류·단계·경과·요청 ID) · diag 한 줄 — 실데이터 값 제외)
```
