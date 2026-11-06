# 회사 확인 테스트 v2 — DB(SQL Server) 연동 (v0.5.0-rc2 기준, 2026-11-09 월요일)

회사 공용 서버에서 v0.5.0-rc2 을 설치하고, 부산 DB 에 연결해 ①→②→③→④ 와 병합까지 확인하는 문서다.

- 이전 rc4(파일 로드) 확인 항목은 [archive/COMPANY_TEST_rc4.md](archive/COMPANY_TEST_rc4.md) 에 있다.
- DB 규칙(스키마 v2·카메라·AB·롤·병합)은 [D1 §15](D1_data_schema.md) 에 있다. 계획과 결정은 [PLAN_v2_db.md](PLAN_v2_db.md) 에 있다.
- **DB 계정 비밀번호는 `config\secrets.yaml` 에만 적는다.** 이 문서·sites.yaml·메일·사진·보고 양식에 적지 않는다.
- 실데이터 값(측정값)은 보고에 적지 않는다. 형식·건수·소요 시간·화면 문구만 적는다.

---

## 0. 한눈에 보기

| 항목 | 내용 |
|---|---|
| 작업 브랜치 | `feat/db-source` (main 병합 안 함 — 확인 후 사용자 결정) |
| 시험판 | **v0.5.0-rc2** — https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0-rc2 |
| 받을 파일 | 방법 A(Releases 첨부): **`R2R_Stacking_Analysis_bundle_v0.5.0-rc2_offline.zip`** (약 105 MB, 패키지 wheel 포함). 방법 B(**첨부 다운로드가 막혔을 때**): 브랜치 **`bundle/v0.5.0-rc2`** 의 Code → Download ZIP — 내용이 같다(1-1). 태그·main 의 "Source code (zip)" 은 화면·wheel 이 없으므로 받지 않는다 |
| 필요한 것 | Windows x64, **uv 와 Python 3.12**(회사 PC 에 있음, 3.12.12). Node·git·인터넷은 필요 없다 |
| 포트 | 화면 **8010**, API **8011**(내부) — `ports.json` |
| 월요일 대상 | **부산 DB**. 필리핀은 1-2 의 도달 확인과 dbcheck 1~2단계(연결)만 |
| 첫 화면 | ② 적층 설비 보기. 데이터가 없으면 ① 데이터 로드 |

---

## 1. 월요일 아침 준비 (공용 서버에서, 약 20분)

**Docker 없이 실제 DB 로 바로 가는 순서** (Docker·시드 DB 는 개발 PC 테스트 전용이라 회사에서는 쓰지 않는다):

1. 받기·압축 풀기 → `run.bat` 한 번(1-1, venv 생성) → 창을 그대로 둠
2. `Test-NetConnection <부산 DB 호스트> -Port 1433` → True 확인(1-2, False 면 IT 요청)
3. `config\sites.yaml`(부산 접속 정보)·`config\secrets.yaml`(비밀번호) 작성(1-3)
4. `backend\.venv\Scripts\python.exe -m barshape.dbcheck busan` → `모든 단계 OK`(1-4)
5. run.bat 창 Ctrl+C → `run.bat` 다시 실행 → 브라우저 `http://127.0.0.1:8010` ① 에 **● 연결됨**(2-1)
6. 1시간 미리보기 → 로드 → ② ③ ④ → 다음 1시간 병합(2-2, 2-3) → 4절 양식

### 1-1. 받기·압축 풀기·첫 실행

**받는 방법** (둘 중 하나, 내용은 같다)

| 방법 | 받는 곳 | 압축을 풀면 최상위 폴더 |
|---|---|---|
| A. Releases 첨부 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0-rc2 → `R2R_Stacking_Analysis_bundle_v0.5.0-rc2_offline.zip` | `R2R_Stacking_Analysis\` |
| **B. 브랜치 Download ZIP** (첨부 다운로드가 막혔을 때) | GitHub 저장소에서 브랜치 선택 ▾ → **`bundle/v0.5.0-rc2`** → 녹색 **Code** → **Download ZIP**. 직접 주소: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0-rc2.zip | `R2R_Stacking_Analysis-bundle-v0.5.0-rc2\` |

- 저장소가 **비공개**라서 브라우저에서 GitHub 에 로그인한 상태여야 받아진다(로그인하지 않으면 404).
- 방법 B 의 zip(약 104 MB)은 방법 A 묶음과 파일 내용이 같다(`frontend\dist`·`wheels\` 37개·`VERSION`·`run.bat`(CRLF)·`.vscode`). 다른 것은 `.gitignore` 두 개뿐이고, `docker\`·`config\sites.yaml`·`secrets.yaml`·실데이터는 없다.
- 최상위 폴더 이름은 달라도 된다(run.bat 은 자기 위치 기준). 아래 표의 `R2R_Stacking_Analysis\` 를 그 폴더로 읽는다.
- 태그(v0.5.0-rc2)나 main 브랜치의 "Download ZIP" 은 **소스만** 있고 화면·wheel 이 없으므로 받지 않는다.

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 1 | 오프라인 묶음을 받아 **공백 없는 경로**에 풉니다(예: `D:\R2R\`). 이전 rc 폴더와 섞지 않습니다 | `D:\R2R\R2R_Stacking_Analysis\run.bat`, `wheels\` 폴더가 있음 | |
| 2 | `run.bat` 더블클릭(또는 VS Code 태스크 **R2R: 실행(이 PC만)**) | 처음 한 번: `Offline bundle: packages from wheels\` → `Building backend\.venv from wheels\ …`(1~3분). 이후 배너에 버전 `v0.5.0-rc2`·프로젝트 폴더·데이터 폴더 | |
| 3 | 브라우저 `http://127.0.0.1:8010` | ② 화면이 뜨고, 데이터가 없으므로 ① 로 안내. ① 위쪽 "DB 에서 로드" 에 "DB 사이트가 설정되지 않았습니다" | |
| 4 | 창을 닫지 말고 다음 단계로(설정 후 재시작) | | |

`[ERROR] Python 3.12 not found` 가 나오면 `uv python list` 로 3.12 가 있는지 확인합니다. 인터넷이 되는 PC 에서 `uv python install 3.12` 을 한 뒤 다시 실행합니다.

### 1-2. DB 서버 도달 확인 (방화벽)

PowerShell 에서(호스트는 DBA 가 알려 준 이름 또는 IP):

```powershell
Test-NetConnection <DB 호스트> -Port 1433
```

| 결과 | 뜻 | 할 일 |
|---|---|---|
| `TcpTestSucceeded : True` | 이 서버에서 DB 포트까지 열림 | 1-3 으로 |
| `False` (또는 `WARNING: TCP connect … failed`) | 방화벽 또는 경로가 막힘 | 아래 문구로 IT 에 요청 |

IT 요청 문구(복사해서 쓰기):

> R2R 적층 분석 서버(<이 서버 이름/IP>)에서 SQL Server <DB 호스트>:1433 으로 가는 TCP 아웃바운드(조회 전용) 허용을 요청합니다. 용도: log.BarsData 조회(SELECT, NOLOCK), 계정: <조회 전용 계정 이름>. 응답 방향(<DB 호스트>:1433 → 이 서버)도 함께 열어 주세요.

필리핀 DB 도 같은 명령으로 확인만 합니다(결과만 기록).

### 1-3. `config\sites.yaml` · `config\secrets.yaml` 작성

두 파일 모두 `R2R_Stacking_Analysis\config\` 에 둡니다. 둘 다 git·릴리스 묶음에 포함되지 않습니다.

1. 메모장으로 **`config\sites.yaml`** 을 새로 만들고 아래를 붙여 넣은 뒤 `<…>` 세 칸만 바꿉니다(부산만 — 필리핀은 연결 확인할 때 추가). 저장할 때 인코딩은 **UTF-8**(메모장 기본값). `columns:` 를 적지 않으면 첨부 스키마 기본값(`Model`, `EquipmentName`, `Roll`, `FP1_DX` …)을 씁니다.

   ```yaml
   default_site: busan
   sites:
     busan:
       name: 부산
       country: KR
       tz: Asia/Seoul
       host: <부산 DB 호스트 이름 또는 IP>     # 예: 10.x.x.x 또는 dbserver.company.local
       port: 1433
       database: <DB 이름>
       user: <조회 전용 계정 이름>
       driver: auto            # pymssql → python-tds 순서로 시도
       table: log.BarsData
   ```

   전체 항목(columns 매핑·필리핀 예시)이 필요하면 `config\sites.example.yaml` 을 참고합니다.

   **sites.yaml 에 비밀번호를 쓰면 서버가 거부합니다**("비밀번호는 sites.yaml 에 두지 않습니다").

2. `config\secrets.example.yaml` 을 복사해 **`config\secrets.yaml`** 로 저장하고 비밀번호만 적습니다.

   ```yaml
   busan: '<부산 DB 비밀번호>'
   ```

   - 키(`busan`)는 sites.yaml 의 사이트 이름과 같아야 합니다.
   - 비밀번호는 **항상 작은따옴표로 감쌉니다**. 감싸지 않으면 `#`·`:`·공백이 있을 때 잘리고, 숫자만인 비밀번호는 앞자리 0 이 사라집니다. 비밀번호 안의 `'` 는 `''` 로 씁니다.
   - 이 파일은 메일·메신저·사진·보고 양식에 넣지 않습니다.

   이 파일은 내 계정만 읽게 합니다(PowerShell, 프로젝트 폴더에서):

   ```powershell
   icacls config\secrets.yaml /inheritance:r /grant:r "${env:USERNAME}:F"
   ```

   파일 대신 환경변수 `R2R_DB_PW_BUSAN` 을 써도 됩니다.

### 1-4. DB 점검 CLI (`dbcheck`) — 첫 단계

새 PowerShell 창에서, 프로젝트 폴더 기준:

```powershell
cd backend
.venv\Scripts\python.exe -m barshape.dbcheck busan
```

(인터넷이 되는 일반 묶음이면 `uv run python -m barshape.dbcheck busan`.) 5단계를 차례로 보고, 실패하면 그 단계에서 멈추고 **조치**를 출력합니다. 비밀번호와 측정값은 출력하지 않습니다.

| 단계 | OK 일 때 출력 | 실패하면 (종료 코드) | 고칠 곳 |
|---|---|---|---|
| [1] TCP 도달 | `<호스트>:1433 (n ms)` | 1 | 1-2 방화벽 요청 / sites.yaml `host`·`port` |
| [2] 로그인 | 드라이버(pymssql/pytds)·암호화 여부·지연 ms·SQL Server 버전 | 2 | `Login failed` → 계정·secrets.yaml / `Cannot open database` → `database` / TLS·인증서 → `cafile` |
| [3] 테이블·컬럼 | `log.BarsData · 컬럼 n개 · 매핑 37개 모두 있음, 자료형 일치` | 3 | `없는 컬럼: model → Model` 같은 줄 → sites.yaml `columns:` (3절) |
| [4] 최근 행 수 | 최근 1시간·1일 행 수와 롤 수, 마지막 행 시각, 설비·모델 목록 | 4 (테이블이 빔) | 0행이면 "주의" — 설비 정지 또는 시간대(`tz`) 확인 |
| [5] 샘플 bar | 카메라 n대 · 쓰는 채널 · OFF · ENABLE=1 비율 · AB_STACK_X/Y → X/Y 적층 · 층 n/TOTAL_LAYER | 5 | FP·LAYER_NO 매핑. 출력 전체를 보고에 붙임 |

마지막 줄이 `모든 단계 OK` 이면 run.bat 창에서 **Ctrl+C** 로 서버를 멈추고 `run.bat` 을 다시 실행합니다(설정을 확실히 읽게). 설정 파일 이름이 틀리면 `[설정] … 실패`(종료 코드 10)와 있는 사이트 목록이 나옵니다.

---

## 2. 확인 테스트 절차 (부산 DB)

> 기대와 다르면 **화면 사진 + (있으면) 요청 ID + `data\logs\api.log` 해당 줄**을 남기고 4절 양식에 적습니다.

### 2-1. ① 연결 상태와 1시간 미리보기

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 1 | ① 데이터 로드 | "DB 에서 로드" 에 사이트 `부산 (Asia/Seoul)`, 상태 칩 **● 연결됨 · n ms · SQL Server …** | |
| 2 | [연결 테스트] | 같은 칩이 다시 확인됨(마우스를 올리면 드라이버·암호화) | |
| 3 | 설비 목록 | 최근 30일 설비가 체크박스로 나옴. 모델 칸에 글자를 넣으면 "일치: …" | |
| 4 | 기간: 최근 1시간(시작·끝 직접 입력), 설비 1대, 경계 **롤 완결** → [조회 미리보기] | 칩 `n행 · 롤 n · 설비 1 · 약 n MB · 시각~시각` 과 `→ 새 데이터셋` | |
| 5 | 프리셋 −1d 를 눌러 미리보기만 | 행 수가 커짐(로드하지 않음). 다시 1시간으로 되돌림 | |

### 2-2. 로드 → ② ③ ④

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 6 | 이름 `부산-<날짜>-1h` → [로드] | 진행 모달: 1) DB 연결 → 2) 조회 미리보기 → 3) 조회·다운로드(**행·MB·MB/s·남은 시간**) → 4) 정규화 → … → 완료. 소요 시간 기록 | |
| 7 | 완료 요약 | `신규 n / 갱신 0 / 중복 건너뜀 0`, 설비×모델 표, 경고(설계값 기본 사용 등) | |
| 8 | [② 적층 설비 보기로 이동 →] | 설비 행 × 시간에 롤 막대. 막대에 마우스 → 롤·모델·시각·bar 수·층·Tilt·카메라 n대 | |
| 9 | 롤 막대 2개 클릭 → [③ 롤 보기로 비교] | ③ 에 그 롤만, 배지 **롤 구분 = DB(Roll 필드)** | |
| 10 | ③ 셀 하나 클릭 → ④ | 3D bar, 배지 **카메라 n대 · (OFF 있으면 FPk OFF) · X/Y 적층(DB 보정값)**, 층 상세에 카메라 위치 그림 | |
| 11 | ④ 에서 층 슬라이더·시점·계산 기준을 바꿔 봄 | 오류·멈춤 없음 | |

### 2-3. 다음 1시간 병합

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 12 | ① 로 돌아와 기간을 **바로 다음 1시간**으로 | "데이터셋" 선택이 방금 만든 `부산-<날짜>-1h` (기본 = 이 사이트에서 마지막에 쓴 데이터셋) | |
| 13 | [조회 미리보기] | 칩 옆 `→ 추가 대상: 부산-<날짜>-1h (기간 · bar n)` | |
| 14 | [로드] | 요약 `신규 n / 갱신 n / 중복 건너뜀 n`. 앞 시간에 걸친 롤은 롤 완결이라 중복으로 건너뜀, 그때 적층 중이던 bar 는 **갱신** | |
| 15 | ② | 막대가 늘어남(새로 고침 없이) | |
| 16 | 같은 1시간을 한 번 더 [로드] | `신규 0 / 갱신 0(또는 적층 중이던 bar 수) / 중복 건너뜀 n` | |
| 17 | (확인만) 사이트에 필리핀이 있으면 사이트를 바꾸고 같은 데이터셋을 골라 [조회 미리보기] | "다른 사이트(busan) 의 데이터셋입니다 — …" 로 **거부**, [로드] 비활성 | |

### 2-4. 필리핀 (연결만)

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 18 | 1-2 의 `Test-NetConnection` 결과 | True / False 기록 | |
| 19 | sites.yaml·secrets.yaml 에 `philippines` 를 채운 뒤 `dbcheck philippines` | [1]·[2] 결과 기록(로드는 하지 않음) | |

---

## 3. 실제 스키마가 다를 때 (컬럼 매핑)

dbcheck [3] 이 `없는 컬럼` 이나 `자료형 불일치` 를 보이면, **`config\sites.yaml` 의 그 사이트 `columns:`** 만 고칩니다(코드 수정 없음).

```yaml
sites:
  busan:
    ...
    columns:
      model:      ModelName                              # 이름만 다를 때
      equip_name: {name: EqpName, type: nvarchar(50)}    # 이름과 자료형 힌트
      time:       {name: EventTime, type: datetime}
    fp: {dx: "FP{i}_X", dy: "FP{i}_Y", enable: "FP{i}_USE", count: 6}   # FP 채널 이름 규칙·개수
```

- 왼쪽(논리 이름)은 바꾸지 않습니다: `index, equip_id, equip_name, model, time, time_utc, roll, bar_no, layer_no, layer_name, first_layer, total_layer, same_layer, ab_stack_x, ab_stack_y, grade, margin, w_margin, l_margin`.
- 적지 않은 항목은 기본값(첨부 스키마)을 씁니다.
- 테이블 이름이 다르면 `table: <스키마>.<테이블>` 을 고칩니다.
- 고친 뒤 순서: **① `dbcheck busan` 다시 실행 → `모든 단계 OK`**, **② run.bat 창에서 Ctrl+C → `run.bat` 다시 실행**(VS Code 면 태스크 종료 후 다시 실행), **③ ① 화면 [연결 테스트]**.
- 고친 내용(이름 대응만, 값은 빼고)을 4절 양식에 적어 주면 다음 rc 의 기본값(`config/sites.example.yaml`)에 반영합니다.

---

## 4. 결과 보고 양식 (다음 세션 시작할 때 그대로 붙여 넣기)

```
[v0.5.0-rc2 회사 테스트]  날짜:      서버: (Windows 버전)   묶음: offline / 일반   실행: run.bat / 태스크
1-1 첫 실행: venv 생성 __분, 배너 버전 ☐
1-2 Test-NetConnection 부산 ☐True ☐False  필리핀 ☐True ☐False  (IT 요청: 했음/불필요)
1-4 dbcheck busan: 종료 코드 __ (출력 전체 붙여 넣기 — 비밀번호·측정값은 나오지 않음)
2-1 연결 칩: 드라이버 ____ 암호화 ☐ 지연 __ms   1시간 미리보기: __행 · 롤 __ · 설비 __
2-2 로드: __초 (조회 __MB/s) · 신규 __ · 경고: ____   ② ☐ ③ ☐ ④ 배지: "카메라 __대 · ____"
2-3 병합: 신규 __ / 갱신 __ / 중복 __   다시 추가: 신규 __ / 갱신 __ / 중복 __   ② 갱신 ☐   다른 사이트 거부 ☐
2-4 필리핀 dbcheck: [1] ☐ [2] ☐
3 컬럼 매핑 수정: (없음 / 논리이름 → 실제 컬럼 …)
문제: (번호, 현상, 요청 ID, api.log 해당 줄 — 실데이터 값 제외)
요청:
```

---

## 5. 문제가 생기면

| 증상 | 먼저 볼 것 |
|---|---|
| `Building backend\.venv …` 뒤 `[ERROR] installing from wheels\ failed` | 압축을 다시 풉니다(일부 파일 누락). 그래도 실패하면 출력 전체를 보냅니다 |
| `[ERROR] Python 3.12 not found` | `uv python list` / `py -0p` 로 3.12 확인. 없으면 인터넷 PC 에서 설치 |
| ① 에 "DB 사이트가 설정되지 않았습니다" | `config\sites.yaml` 이름·위치(프로젝트의 `config\`). 서버를 다시 시작 |
| 상태 칩 "● 연결 안 됨 — …" | 같은 사이트로 `dbcheck` 를 돌려 실패 단계와 조치를 봅니다 |
| "비밀번호가 없습니다 — config/secrets.yaml 의 'busan:' …" | secrets.yaml 의 키가 sites.yaml 의 사이트 id(`busan`)와 같은지 |
| 미리보기 행 수가 예상보다 매우 큼 | 기간·설비를 줄여 1시간부터. 하루치 행 수를 보고에 적어 주세요(메모리 상한 결정용) |
| "추가할 수 없습니다 — 분석 엔진 버전이 다릅니다" | ① 목록의 그 데이터셋 [재계산] 후 추가, 또는 새 데이터셋으로 |
| 로드 오류 "… (요청 ID xxxx)" | `data\logs\api.log` 에서 그 요청 ID 앞뒤 줄 |

파일 로드(rc4 방식)는 ① 아래 "파일로 로드 (보조)" 를 펼쳐 그대로 쓸 수 있습니다.

---

## 6. 이어서 진행하기 (다음 세션)

> "docs/COMPANY_TEST.md 와 docs/STATUS.md 를 읽고, 아래 v0.5.0-rc2 회사 테스트 결과를 반영해 줘." + 4절 양식

| 회사 결과 | 다음 작업 |
|---|---|
| 모두 통과 | 컬럼 매핑·하루 행 수를 기본값과 상한에 반영. 사용자 승인 후 main 병합과 v0.5.0 |
| dbcheck [1]·[2] 실패 | IT/DBA 회신 후 재시도(코드 변경 없음). TLS 문제면 드라이버 옵션 조정을 rc2 로 |
| [3] 매핑 차이 | `sites.example.yaml` 기본값 갱신, 필요하면 자료형 처리 보강 |
| 롤·카메라·AB 해석이 다름 | dbcheck [5] 출력과 화면 사진으로 normalize 규칙 조정(D1 §15) |
| 느림·메모리 | 미리보기 상한·청크 크기 조정, "빠진 구간만 조회" 증분을 앞당김 |

개발 PC 에서 다시 시작:

```bash
git fetch && git checkout feat/db-source
make install && make db-up && make db-seed   # 테스트 SQL Server (Docker, :11433)
make test && make e2e                        # pytest · vitest · Playwright (DB e2e 포함)
make bundle REF=<태그> VERSION=<태그> OFFLINE=1
```
