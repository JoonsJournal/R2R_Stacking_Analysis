# 회사 확인 테스트 v3 — DB(SQL Server) 연동 (v0.5.0-rc4 기준)

회사 공용 서버에 v0.5.0-rc4 를 설치하고, 부산 DB 에 연결해 확인하는 문서다. 확인 범위는 dbcheck → 1시간 미리보기 → 로드 → ②③④ → 다음 1시간 병합 → 같은 1시간 재추가 → −1d 미리보기다.

- rc2 판(v2)은 [archive/COMPANY_TEST_v2_rc2.md](archive/COMPANY_TEST_v2_rc2.md), rc4 파일 로드판은 [archive/COMPANY_TEST_rc4.md](archive/COMPANY_TEST_rc4.md) 에 있다.
- DB 규칙(롤·시간대·카메라·AB·회사 Datum·인덱스·속도)은 [D1 §15](D1_data_schema.md) 에, 지수·마진율 정의는 [D2](D2_shape_index_spec.md) 에 있다.
- **DB 계정 비밀번호는 `config\secrets.yaml` 에만 적는다.** 이 문서·sites.yaml·메일·사진·보고 양식에는 적지 않는다.
- 실데이터 값(측정값)은 보고에 적지 않는다. 형식·건수·소요 시간·화면 문구만 적는다.
- 회사 로그 파일은 밖으로 가져올 수 없다. 문제가 생기면 **화면 메시지(요청 ID 포함)** 와 **`python -m barshape.diag` 한 줄**을 옮겨 적는다(5절).

---

## 0. 한눈에 보기

| 항목 | 내용 |
|---|---|
| 작업 브랜치 | `feat/db-source` (main 병합 안 함 — 확인 후 사용자 결정) |
| 시험판 | **v0.5.0-rc4** (rc3 + ③ 아래 패널 복구, 상태 줄 404 수정, Chrome 권장 — 화면만 바뀜, rc3 데이터셋 그대로 사용) |
| 받을 파일 | 브랜치 **`bundle/v0.5.0-rc4`** 의 Code → Download ZIP(1-1). Releases 첨부 `…_v0.5.0-rc4_offline.zip` 도 내용이 같다. 태그·main 의 "Source code (zip)" 은 화면·wheel 이 없으므로 받지 않는다 |
| 필요한 것 | Windows x64, uv 와 Python 3.12(회사 PC 에 있음). Node·git·인터넷은 필요 없다 |
| 포트 | 화면 **8010**, API **8011**(내부) — `ports.json` |
| 대상 | **부산 DB**(SQL Server 2019). 필리핀은 2-5 의 컬럼 확인과 dbcheck 까지 |
| 권장 브라우저 | **Chrome 최신판.** rc3·rc4 에는 경량 3D 가 없으므로 회사에서는 Chrome 사용 권장(feat/datum-ui 이후에는 소프트웨어 렌더링이면 3D 가 자동 경량). Edge 는 그래픽 가속을 켠 경우만. 확인: `edge://gpu`·`chrome://gpu` 에서 "WebGL: Hardware accelerated" — "Software only"·SwiftShader·Microsoft Basic Render Driver 이면 설정 → 시스템 → '가능한 경우 그래픽 가속 사용' 을 켜고 재시작 |

### rc3·rc4 에서 꼭 알아 둘 것

0. **rc4 는 rc3 의 화면 수정판이다.** rc3 폴더의 `data\`(데이터셋)와 `config\` 를 그대로 옮겨 써도 된다. ③ 에서 ② 의 여러 설비 롤을 열어도 아래 패널(요약·층 히트맵·풀링 추세)이 나온다(펼친 첫 구간 대상). 상태 줄은 sites.yaml 에 없는 사이트를 더 이상 부르지 않는다.
1. **rc2 데이터셋은 rc3·rc4 에서 새로 로드한다.** 롤 규칙(롤 코드·연속성)과 bar 식별자·저장 형식이 바뀌어 rc2 데이터셋에는 추가(병합)할 수 없다. ① 의 데이터셋 목록에서 rc2 것은 지워도 된다.
2. **시각으로 자른 첫 bar 는 1~20층이 없어 회사 Datum·마진율 계산이 비어 있을 수 있다.** 앞 시간대를 추가 로드하면 bar 가 이어 붙어 채워진다. ④ 층 상세에 "우리 계산 없음 — 1~20층이 데이터셋에 없습니다" 라고 나오면 이 경우다.
3. **연결 1/2 비교**: 같은 1시간을 `download_connections: 1` 과 `2` 로 각각 로드해 다운로드 초를 4절 양식에 적는다(2-4). 기본값(2)을 정하는 근거가 된다.
4. (feat/cache 판) **서버 캐시**: 같은 기간을 두 번째로 로드하면 미리보기 칩이 "캐시 100% · DB 조회 필요 0행" 이 되고 DB 를 읽지 않는다. 컬럼 매핑을 고치면 그 사이트 캐시는 무시된다(로드 로그 1줄). **주기 자동 수집(`auto_collect`)은 기본 꺼짐 — 켜기 전 IT/DBA 와 부하를 협의한다.**
5. 경계 기본값은 **시각으로 자르기**다. 롤 완결은 "고급 (시험 중)" 아래에 있으며 이번 확인 범위가 아니다.

---

## 1. 준비 (공용 서버에서, 약 20분)

순서 요약(Docker·시드 DB 는 개발 PC 테스트 전용이라 회사에서는 쓰지 않는다):

1. 받기·압축 풀기 → `run.bat` 한 번(1-1, venv 생성) → 창을 그대로 둠
2. `Test-NetConnection <부산 DB 호스트> -Port 1433` → True 확인(1-2)
3. `config\sites.yaml`·`config\secrets.yaml` 작성(1-3)
4. `dbcheck busan` → `모든 단계 OK`(1-4)
5. run.bat 창 Ctrl+C → `run.bat` 다시 실행 → `http://127.0.0.1:8010` ① 에 **● 연결됨**
6. 2절 순서대로 → 4절 양식

### 1-1. 받기·압축 풀기·첫 실행

| 방법 | 받는 곳 | 압축을 풀면 최상위 폴더 |
|---|---|---|
| **A. 브랜치 Download ZIP** (회사 기본) | GitHub 저장소 → 브랜치 선택 ▾ → **`bundle/v0.5.0-rc4`** → 녹색 **Code** → **Download ZIP**. 직접 주소: https://github.com/JoonsJournal/R2R_Stacking_Analysis/archive/refs/heads/bundle/v0.5.0-rc4.zip | `R2R_Stacking_Analysis-bundle-v0.5.0-rc4\` |
| B. Releases 첨부 | https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.5.0-rc4 → `R2R_Stacking_Analysis_bundle_v0.5.0-rc4_offline.zip` | `R2R_Stacking_Analysis\` |

- 저장소가 **비공개**라서 브라우저가 GitHub 에 로그인한 상태여야 받아진다(아니면 404).
- 두 zip 은 파일 내용이 같다(`frontend\dist`·`wheels\`·`VERSION`·`run.bat`·`.vscode`). 다른 것은 `.gitignore` 두 개뿐이다. `docker\`·`config\sites.yaml`·`secrets.yaml`·실데이터는 들어 있지 않다.
- **이전 rc 폴더와 섞지 않는다.** 새 폴더(공백 없는 경로, 예: `D:\R2R\rc3\`)에 푼다. 이전 rc 의 `config\sites.yaml`·`secrets.yaml` 은 새 폴더 `config\` 로 복사해 써도 된다.

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 1 | 묶음을 새 폴더에 풉니다 | `run.bat`, `wheels\` 폴더가 있음 | |
| 2 | `run.bat` 더블클릭 | 처음 한 번 `Building backend\.venv from wheels\ …`(1~3분). 이후 배너에 버전 `v0.5.0-rc4`·프로젝트 폴더·데이터 폴더 | |
| 3 | 브라우저 `http://127.0.0.1:8010` | ① 로 안내. "DB 에서 로드" 에 "DB 사이트가 설정되지 않았습니다"(설정 전) | |

### 1-2. DB 서버 도달 확인 (방화벽)

```powershell
Test-NetConnection <DB 호스트> -Port 1433
```

`TcpTestSucceeded : True` 이면 1-3 으로 갑니다. `False` 이면 IT 에 다음 문구로 요청합니다.

> R2R 적층 분석 서버(<이 서버 이름/IP>)에서 SQL Server <DB 호스트>:1433 으로 가는 TCP 아웃바운드(조회 전용) 허용을 요청합니다. 용도: log.BarsData 조회(SELECT, NOLOCK), 계정: <조회 전용 계정 이름>.

### 1-3. `config\sites.yaml` · `config\secrets.yaml`

1. **`config\sites.yaml`** (메모장, UTF-8). `<…>` 칸만 바꿉니다. `columns:` 를 적지 않으면 부산 실측 스키마 기본값을 씁니다.

   ```yaml
   default_site: busan
   sites:
     busan:
       name: 부산
       country: KR
       tz: Asia/Seoul
       host: <부산 DB 호스트 이름 또는 IP>
       port: 1433
       database: <DB 이름>
       user: <조회 전용 계정 이름>
       driver: auto              # pymssql → python-tds
       encrypt: prefer           # require | prefer | off — 기본 prefer (서버가 주면 TLS)
       download_connections: 2   # 1–3. 2-4 에서 1 과 비교
       table: log.BarsData
   ```

   sites.yaml 에 비밀번호를 쓰면 서버가 거부합니다. 전체 항목은 `config\sites.example.yaml` 에 있습니다.

2. **`config\secrets.yaml`** (`secrets.example.yaml` 을 복사):

   ```yaml
   busan: '<부산 DB 비밀번호>'
   ```

   - 키(`busan`)는 sites.yaml 의 사이트 이름과 같아야 합니다.
   - 비밀번호는 항상 작은따옴표로 감쌉니다. 안의 `'` 는 `''` 로 씁니다.
   - 권한을 내 계정으로 제한합니다: `icacls config\secrets.yaml /inheritance:r /grant:r "${env:USERNAME}:F"`. 파일 대신 환경변수 `R2R_DB_PW_BUSAN` 을 써도 됩니다.

### 1-4. DB 점검 (`dbcheck`)

```powershell
cd backend
.venv\Scripts\python.exe -m barshape.dbcheck busan
```

| 단계 | OK 일 때 출력 | 실패하면 (종료 코드) | 고칠 곳 |
|---|---|---|---|
| [1] TCP 도달 | `<호스트>:1433 (n ms)` | 1 | 1-2 |
| [2] 로그인 | 드라이버 · 암호화 / **확인 불가(권한 없음 — 참고)** (encrypt: prefer) · n ms · **SQL Server 2019** (15.x) · 1행 읽기 OK | 2 | 계정·secrets.yaml / database / TLS → `encrypt: prefer` |
| [3] 테이블·컬럼 | 매핑 n개 모두 있음, 자료형 일치(또는 "참고: 숫자끼리 다름") + **인덱스 목록**과 "필요 인덱스 … 있음" 3줄 | 3 | 3절 `columns:` / 인덱스 "없음" 은 경고만(동작함) |
| [4] 최근 행 수 | 최근 1시간·1일 행·롤 수, 마지막 행 시각, 설비·모델 | 4 | 0행 = 설비 정지 또는 `tz` |
| [5] 샘플 bar | 카메라 n대 · ENABLE 비율 · AB_STACK → X/Y 적층 · **마진율 재현 오차·GRADE 일치율** | 5 | 출력 전체를 양식에 붙임 |
| [6] 카메라 OFF 패턴 (feat/datum-ui 이후) | 최근 1시간 bar 수와 "OFF 가 bar 전체 층 n · 일부 층만 n · OFF 없음 n", 채널별 "FPn 전체 n / 일부 n" (개수만, 측정값 없음). 최근 1시간이 비면 마지막 행 기준 | — (정보) | "일부 층만" 이 많으면 층 단위 재적합 검토 — 4절 양식에 그대로 |

`모든 단계 OK` 이면 run.bat 을 다시 시작합니다.

---

## 2. 확인 순서 (부산 DB)

> 기대와 다르면 **화면 사진 + 화면 메시지(요청 ID)** 를 남기고 4절에 적습니다. 오류 메시지는 `분류 · 단계 · 경과 · 요청 ID` 형식입니다(예: `연결 끊김 · DB 연결 · 경과 5.0 s — … (요청 ID …)`).

### 2-1. ① 연결과 1시간 미리보기

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 1 | ① 데이터 로드 | 사이트 `부산 (Asia/Seoul)`, 칩 **● 연결됨 · n ms · SQL Server 2019 …**. 사이드바 아래 상태 줄 `DB busan 연결됨 · 왕복 n ms · 마지막 SQL n ms` | |
| 2 | 설비 목록 | 최근 1시간 설비가 체크박스로 나옴. [최근 1일로 넓히기]는 오래 걸릴 수 있음(진행 표시) | |
| 3 | 기간: 최근 1시간(예 `2026-11-09 09:00:00` ~ `09:59:59`, 24시간 표기), 설비는 비워 둠(전체) → [조회 미리보기] | 단계 칩: DB 연결 → 행 수 집계 → 설비·롤 목록 → PK 범위 → 예상 시간 → 롤 수 확인. 결과 칩 `n행 · 롤 n · 설비 n · 약 n MB · … · 예상 약 n초` | |

### 2-2. 로드 → ② ③ ④

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 4 | 이름 `부산-rc4-1h` → [로드] | 진행 창: 1) DB 연결 … 3) 조회·다운로드(행/s · MB/s · 남은 시간) … 10) 완료. 머리에 **다운로드 n초 / 분석 n초** | |
| 5 | 완료 | `신규 n / 갱신 0 / 중복 0`, 마진율 재현 줄, 경고(설계값 기본 사용 모델 n종 — 1줄). **3초 뒤** 설비가 여러 대면 ② 로 이동(설비 1대면 ③) | |
| 6 | ② 적층 설비 보기 | 설비 행 × 시간 롤 막대. 검색·정렬(나쁜 순/이름/롤 수)·모델별 묶기·촘촘/보통·미니맵. 기간 시작에서 잘린 롤은 왼쪽 ◁ 점선. 확대(+)하면 bar 경계 눈금, 마우스를 올리면 그 bar 의 시작~끝 | |
| 7 | 롤 막대 2~3개(설비 두 대 이상) 클릭 → [③ 롤 보기로 비교 (n)] | ③ 에 설비·모델별 접이식 구간(머리글 = 설비·모델·롤 수·평균). 사이드바 "롤 보기" 도 같은 롤을 연다 | |
| 8 | 구간 [이 설비만 자세히 →] | 배지 **롤 구분 = DB(롤 코드·연속성)**, 롤 머리글 2줄(코드 / 시작), [◀ 이전 설비 \| 다음 설비 ▶] | |
| 9 | ③ 셀 클릭 → ④ | 3D bar, 배지 카메라 n대 · X/Y 적층, 기준 **회사 Datum**(다른 기준이 보이면 이 브라우저에 저장된 선택 — 칩에서 회사 Datum 으로) | |
| 10 | ④ 층 하나 선택 | 층 상세 **마진율 (%) — 우리 계산 \| DB 값** 표(점마다 L·W, MARGIN, GRADE). 차이가 0.01 %p 를 넘는 칸은 주황. 잘린 첫 bar 면 "우리 계산 없음" 안내(0절 2) | |
| 11 | [◀ 이전] [다음 ▶] / PageUp · PageDown | 같은 롤 안에서 bar 번호순(NG·미완 포함), 층·배율·기준 유지, 롤 경계를 넘으면 알림 | |

### 2-3. 다음 1시간 병합 → 같은 1시간 재추가

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 12 | ① 로 돌아옴 | 기간·설비가 그대로(사이트별 기억, "지난번 조건"). 데이터셋 = `부산-rc4-1h` | |
| 13 | **[다음 1시간 →]** | 기간이 `10:00:00 ~ 10:59:59` 로 옮겨지고 미리보기가 바로 시작. 끝이 지금 −20분을 넘으면 거기서 잘리고 "진행 중 구간" 칩 | |
| 14 | [로드] | `신규 n / 갱신 n / 중복 n` — 경계에서 잘렸던 bar 는 **갱신**(이어 붙음). ② 막대가 길어짐(새로 고침 없이). 0절 2 의 "우리 계산 없음" 이던 bar 중 앞이 채워진 것은 계산됨 | |
| 15 | 같은 1시간(10시대)을 다시 [조회 미리보기] → [로드] | **신규 0 / 갱신 0** / 중복 n(진행 중이던 bar 가 있었다면 갱신 n) | |
| 16 | ① **최근 로드** 목록 | 위 로드들이 최신순으로, 신규/갱신/중복 · 소요(다운로드/분석) · 경고 건수. 행을 누르면 경고·마진율 재현 | |

### 2-4. 연결 1/2 비교와 −1d 미리보기

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 17 | sites.yaml `download_connections: 1` → run.bat 재시작 → 새 데이터셋으로 같은 1시간(9시대) 로드 | 진행 창의 다운로드 초 기록 | |
| 18 | `download_connections: 2` 로 되돌리고 재시작 → 같은 1시간을 새 데이터셋으로 | 다운로드 초 기록(부산 11/6 실측: 1개 1.53 s, 2개 1.04 s) | |
| 19 | 프리셋 **−1d** → 미리보기만(로드하지 않음) | 하루 행 수·롤 수·예상 시간. 오래 걸리면 상태 줄에 진행·대기가 보이고 [취소] 로 멈출 수 있음 | |

### 2-5. 필리핀 (컬럼 확인과 dbcheck)

| # | 할 일 | 기대 | 결과 |
|---|---|---|---|
| 20 | `Test-NetConnection <필리핀 DB> -Port 1433` | True / False | |
| 21 | sites.yaml 에 `philippines`(tz `Asia/Manila`)·secrets.yaml 에 비밀번호 → `.venv\Scripts\python.exe -m barshape.dbcheck philippines --columns` | 테이블의 컬럼·자료형 목록과 `columns:` 후보. `??` 줄은 부산과 이름이 다른 컬럼 | |
| 22 | 후보를 보고 sites.yaml 의 `philippines:` 아래 `columns:` 를 고침(다른 것만, 3절) → `dbcheck philippines` | `모든 단계 OK`. 로드는 하지 않음 | |

---

## 3. 실제 스키마가 다를 때 (컬럼 매핑)

dbcheck [3] 이 `없는 컬럼` 이나 `자료형 불일치` 를 보이면 **`config\sites.yaml` 의 그 사이트 `columns:`** 만 고칩니다(코드 수정 없음). `dbcheck <사이트> --columns` 의 후보 블록을 그대로 붙여 넣고 `??` 만 채워도 됩니다.

```yaml
sites:
  philippines:
    ...
    columns:
      model:      ModelName                              # 이름만 다를 때
      equip_name: {name: EqpName, type: nvarchar(50)}    # 이름과 자료형
    fp: {dx: "FP{i}_X", dy: "FP{i}_Y", enable: "FP{i}_USE", count: 6}
```

- 왼쪽(논리 이름)은 바꾸지 않습니다. 적지 않은 항목은 기본값입니다.
- 고친 뒤: dbcheck 다시 → run.bat 재시작 → ① [연결 테스트].
- 고친 내용(이름 대응만)을 4절에 적으면 다음 rc 의 기본값에 반영합니다.

---

## 4. 결과 보고 양식 (다음 세션에 그대로 붙여 넣기)

```
[v0.5.0-rc4 회사 테스트]  날짜:      서버: (Windows 버전)   받은 곳: bundle 브랜치 / Releases
1-1 첫 실행: venv 생성 __분, 배너 v0.5.0-rc4 ☐
1-4 dbcheck busan: 종료 코드 __  [2] 서버 이름 ____ 암호화 ____  [3] 인덱스 필요 3개: 있음 __ / 없음 __
    [5] 마진율 재현 오차 중앙값 __ %p · p95 __ %p · GRADE 일치율 __ %   (출력 전체 붙여 넣기 — 비밀번호·측정값 없음)
2-1 미리보기 1시간: __행 · 롤 __ · 설비 __ · 예상 __초 · 실제 미리보기 __초
2-2 로드: 전체 __초 = 다운로드 __초 / 분석 __초 · 행/s __ · 신규 __ · 경고 __건
    ② ☐ 검색·정렬 ☐ ③ 구간 ☐ 배지 ☐ ④ Datum ☐ 마진율 표 ☐ 이전/다음 ☐   "우리 계산 없음" bar: 있음/없음
2-3 다음 1시간: 신규 __ / 갱신 __ / 중복 __   같은 1시간 재추가: 신규 __ / 갱신 __ / 중복 __   최근 로드 ☐
2-4 연결 1: 다운로드 __초   연결 2: 다운로드 __초   −1d 미리보기: __행 · 롤 __ · __초
2-5 필리핀: Test-NetConnection ☐True ☐False   --columns ?? 줄: (논리이름 → 실제 컬럼 …)   dbcheck 종료 코드 __
문제: (번호 · 화면 메시지 그대로(분류·단계·경과·요청 ID) · diag 한 줄 — 실데이터 값 제외)
요청:
```

---

## 5. 문제가 생기면

| 증상 | 먼저 볼 것 |
|---|---|
| `[ERROR] installing from wheels\ failed` | 압축을 다시 풉니다. 그래도 실패하면 출력 전체를 옮겨 적습니다 |
| `[ERROR] Python 3.12 not found` | `uv python list` / `py -0p` |
| ① 칩 "● 연결 안 됨 — 연결 끊김 · 연결 테스트 · … (오류 번호 n)" | 같은 사이트로 dbcheck. 오류 번호 20009 = 서버에 닿지 않음(방화벽), 18456 = 로그인 거부(계정·비밀번호) |
| 상태 줄 "DB 응답 대기 중 (경과 n초)" | DB 가 느리거나 잠김. 기다리거나 [취소]. 오래 지속되면 시각·단계를 적음 |
| 로드/미리보기 오류 "… (요청 ID xxxx)" | 화면 메시지를 그대로 옮겨 적고, 프로젝트 폴더에서 `backend\.venv\Scripts\python.exe -m barshape.diag` 의 해당 줄(마스킹됨)을 함께 적습니다 |
| "추가할 수 없습니다 — …" | rc2 데이터셋이면 정상(0절 1). 새 데이터셋으로 |
| ④ "우리 계산 없음 — 1~20층이 …" | 정상(0절 2). 앞 시간대를 추가 로드 |
| 미리보기 행 수가 매우 큼 | 기간·설비를 줄여 1시간부터. 하루 행 수를 양식에 적음 |

---

## 6. 이어서 진행하기 (다음 세션)

> "docs/COMPANY_TEST.md 와 docs/STATUS.md 를 읽고, 아래 v0.5.0-rc4 회사 테스트 결과를 반영해 줘." + 4절 양식

| 회사 결과 | 다음 작업 |
|---|---|
| 모두 통과 | 연결 수 기본값·하루 행 수 상한 반영. 사용자 승인 후 main 병합과 v0.5.0 |
| dbcheck [1]·[2] 실패 | IT/DBA 회신 후 재시도(코드 변경 없음). TLS 면 `encrypt` 조정 |
| [3] 매핑·인덱스 | `sites.example.yaml` 기본값 갱신, 인덱스 없음이면 DBA 요청 |
| 마진율 재현 오차 큼 | `[확인필요]` 3건(MARGIN 반올림, X 적층 설계 엇갈림 0, GRADE 누적) 판정 |
| 느림 | 5단계(엔진 벡터화·증분 묶기·캐시) 범위 결정 |

개발 PC 에서 다시 시작:

```bash
git fetch && git checkout feat/db-source
make install && make db-up && make db-seed   # 테스트 SQL Server (Docker, :11433)
make test && make e2e
```
