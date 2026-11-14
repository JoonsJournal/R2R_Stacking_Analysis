# D1 데이터 스키마·로드 규칙 — v0.2 (v0.5 DB 입력: 15절)

구현: `backend/barshape/formats/`, `inspect.py`, `segments.py`, `dedup.py`, `rolls.py`, `reference.py`, `dataset.py`, `backend/app/jobs/` (engine 0.3.0, git tag `v0.3-loader`).
상위 문서: 설계서 v0.3 3장(데이터 모델). 지수 정의는 [D2](D2_shape_index_spec.md). 회사 PC 에서의 점검 절차는 README "회사에서 테스트하는 방법".

> 이 문서의 "확정" 항목은 사용자가 확인한 설비 사실이다. `[확인필요]` 는 설정 파일의 값으로만 두고 코드에 넣지 않았다(10절).

## 1. 두 입력 포맷

포맷은 `backend/barshape/formats/*.yaml` 에 선언한다. 파일은 **파일명 정규식이 맞고 필수 컬럼이 이름으로 모두 찾아지는** 포맷으로 판별하고, 어느 것도 맞지 않으면 추측하지 않고 격리한다. 컬럼은 순서가 아니라 이름(허용 이름 목록, 숨은 문자 제거·대소문자 무시)으로 찾는다.

| 항목 | `stacker_fpvalue_v1` (실설비) | `synthetic_v0` (합성, `gen_synthetic.py`) |
|---|---|---|
| 묶음 | 날짜 zip `StackerLayerData_{EQUIP}_{PRODUCT}_{YYYYMMDD}_FPValue.zip` 또는 기간 zip `…_{YYYYMMDD}_{YYYYMMDD}_FPValue.zip` (기간이 겹칠 수 있음 → 같은 bar 가 두 zip 에 있으면 중복 처리, 9절) | 없음 |
| 파일 1개 | bar 1개: `StackerLayerData_{EQUIP}_{PRODUCT}_{YYYY-MM-DD HH:mm:ss}_Bar{N}_FPValue.csv` — zip 안 이름은 콜론 시각(Windows 파일명으로 쓸 수 없음 → zip 은 항상 메모리에서 읽음). 풀어서 저장된 `_`·`-` 시각도 허용 | `EQnn_BARnnnn.csv` |
| 파일명 정규식 | `^StackerLayerData_ ?(?P<equip>.+)_ ?(?P<product>[^_]+)_ ?(?P<ts>\d{4}-\d{2}-\d{2}[ T]\d{2}[:_-]\d{2}[:_-]\d{2})_ ?Bar(?P<bar>\d+)_FPValue\.csv$` — PRODUCT = **날짜 바로 앞 토큰**(밑줄 없음), EQUIP = 그 앞 전부(greedy, 밑줄 가능), Bar 0패딩 없음, 밑줄 뒤 공백 1개 허용. 시각은 `file_ts_formats` 후보로 파싱 | `^(?P<equip>EQ\d{2})_BAR(?P<bar>\d{4})\.csv$` |
| 컬럼 | 15: `LayerNumber, LayerGrade, FP1_DX, FP1_DY, …, FP6_DX, FP6_DY, StackTime` (허용 이름: layer = LayerNumber\|LayerNum, grade = LayerGrade\|LayerGrad). 필수: layer, time, FP1~FP4 | 9: `Stacking_num, FP1_X, …, FP4_Y` |
| 행 순서 | 헤더 다음이 **마지막 층**, 맨 아래가 LayerNum 1 (내림차순). 끝에 빈 행 가능 | 오름차순 |
| LayerGrad | 층 상태 A/B/C/D — 문자열로 보존만, 분석에 쓰지 않음 | 없음 |
| StackTime | 모든 행에 있음 | 없음 (bar 번호가 순서) |
| 모델 | 파일명 | 상수 `SYN` |
| 설계값 대체 | `pattern_nominal/default.json` (UI "기본 설계값 사용 중") | `pattern_nominal/synthetic_v0.json` |

**인코딩·BOM**: `encodings` 순서대로 시도(`utf-8-sig → cp949 → euc-kr`)하고 성공한 것을 기록한다. 그 뒤 맨 앞의 U+FEFF 를 **개수와 무관하게** 모두 지운다(`decode_text`; 실파일은 BOM 2개). 헤더 이름은 U+FEFF·U+200B·U+00A0 제거 → strip → casefold 로 비교한다(`normalize_header`). content_hash 는 BOM 수와 무관하다.
**한 경로**: 디코드 → `csv.reader` → 이름 매핑 → 값. 헤더 검사와 값 추출이 같은 행 목록을 쓴다(pandas 로 다시 읽지 않음). 데이터 행 끝의 빈 필드(행 끝 쉼표)는 무시하고, 값이 있는 초과 필드는 "필드 수가 헤더보다 많음" 으로 센다.
**오류 메시지**: 헤더 불일치는 빠진 필수 컬럼의 허용 이름과 실제 헤더를 숨은 문자를 escape(`\ufeff`)해 나란히 보인다. 유효 행이 0 이면 사유별 개수와 첫 예시(행 번호·원문)를 보인다.
**StackTime 형식**: `time_formats` 후보를 순서대로 시도해, 모든 행이 파싱되는 첫 후보를 쓴다(후보 안의 형식은 섞여도 됨: `.fff` 유무).
- 기본 후보: `YYYY-MM-DD HH:mm:ss(.fff)`, `YYYY-MM-DD HH:mm`, `YYYY-MM-DD 오전/오후 h:mm:ss`, `YYYY/MM/DD HH:mm:ss`.
- 파일명 시각과 첫 층 시각이 `time_warn_minutes`(30분) 넘게 다르면 경고한다.

**행 정리**: 빈 행·전부 빈 칸인 행(끝의 `,,,,` 행 포함)을 제거한다. 층 번호가 없거나 숫자가 아닌 행과, 활성 채널 값이 빈 행은 경고와 함께 제외한다.

### 1-a. 회사 PC 에서 확인된 형식 (확인됨 2026-11-02, 값은 저장소에 없음)

| 항목 | 확인 내용 |
|---|---|
| 파일명 | 날짜 zip·기간 zip 2종, 기간이 하루 겹침. zip 안 csv 이름은 콜론 시각 |
| 헤더 이름 | `LayerNumber`, `LayerGrade` (이전 가정 `LayerNum`/`LayerGrad` 는 틀림 — 허용 이름으로 남김) |
| BOM | UTF-8 BOM **2개**. 첫 16바이트 `ef bb bf ef bb bf 4c 61 79 65 72 4e 75 6d 62 65` |
| 줄바꿈 | CRLF |
| 실행 환경 | Windows 기본 인코딩 cp949 → 모든 텍스트 I/O 에 `encoding` 명시, 실행기에 `PYTHONUTF8=1` |
| 회사 망 | npm 사용 가능 (`npm ci && npm run build` 로 화면 빌드 가능) |

`[확인필요]` (다음 회사 테스트에서 `inspect --header` / `--rows` 로 확인):
- 밑줄 뒤 공백(`_ Bar3` 같은 이름)이 실제로 있는가 — 지금은 허용만 함.
- StackTime 의 정확한 형식(소수 초 유무).
- 데이터 행 끝에 쉼표가 있는가(헤더보다 필드 1개 많음) — 아래 원인 ③ 의 가장 유력한 설명.

### 1-b. 회사 테스트 오류의 원인 (2026-11-02, `scripts/gen_company_like.py` 로 재현)

세 오류는 한 원인이 아니라 단계별로 겹쳐 있었다. HEAD(rc1)에서는 **이름 차이(LayerNum vs LayerNumber)가 먼저 걸리고**, 회사에서 이름을 고친 뒤에는 **`str.strip()` 이 지우지 못한 두 번째 BOM 때문에 계속 불일치**, 비교만 고친 뒤에는 **pandas 별도 경로 때문에 유효 행 0** 이었다.

| 단계 | 증상 | 원인 | 수정 |
|---|---|---|---|
| 0 | 파일명 규칙 불일치 (csv 전부) | 시각 정규식이 `HH_mm_ss` 만 허용 — zip 안 이름은 `HH:mm:ss` | 시각 구분자 `[:_-]`, 기간 zip 정규식 |
| ① | 헤더 불일치 | yaml 이 `LayerNum`/`LayerGrad` 를 기대, 실파일은 `LayerNumber`/`LayerGrade` | 허용 이름 목록으로 이름 매핑 |
| ② | 이름을 고친 뒤에도 헤더 불일치 | utf-8-sig 는 BOM 1개만 지움. 남은 U+FEFF 는 `str.strip()` 이 지우지 않아 `'\ufeffLayerNumber'` 가 됨 (`return data.decode(enc), enc` 끝에 붙인 `.lstrip` 은 text 가 아니라 `enc` 에 적용됨) | `decode_text` 가 맨 앞 U+FEFF 를 모두 제거, `normalize_header` |
| ③ | 비교만 고친 뒤 "유효한 데이터 행 없음" | 헤더 검사(손으로 split)와 값 추출(`pd.read_csv`)이 다른 경로. 데이터 행이 헤더보다 필드 1개 많으면(행 끝 쉼표) pandas 가 첫 컬럼을 index 로 써서 한 칸씩 밀리고 LayerNumber 자리에 LayerGrade 값이 들어가 전 행이 숫자 변환 실패 | `csv.reader` 한 경로, 빈 꼬리 필드 무시, 사유별 메시지 |

## 2. FP 채널 활성 판별

파일 안에서 값이 전부 0 이거나 빈 채널은 **빈 채널**이다(DB 의 카메라 OFF 와 구분, GLOSSARY)(FP5/FP6 는 예시에서 전부 0). 판별 결과는 파일마다 기록하고, 설비×모델 단위로 집계한다. 파일마다 다르면 로드 요약에서 경고한다.
- 모서리 채널(TL/TR/BR/BL 로 매핑된 4개) 중 하나라도 빈 채널이면 그 세그먼트는 **지수 계산 불가**다(`inactive_corner`, 리본에 표시만 함).
- 모서리가 아닌 활성 채널(FP5/6)은 설계 좌표 `channel_xy_um` 이 있을 때만 최소자승 아핀 분해에 들어간다. 좌표가 없으면 무시하고 `active_without_design_xy` 플래그를 단다.

## 3. 카메라 배치와 좌표계 (확정)

위에서 본 평면, MD 기준: **FP1 = 좌상(TL), FP2 = 좌하(BL), FP3 = 우상(TR), FP4 = 우하(BR)**. 좌표축은 MD 방향 = +X, 위쪽 = +Y 이고, 모든 카메라의 DX/DY 가 이 축을 따른다고 가정한다.
설계 좌표는 TL = (−a, +b), BL = (−a, −b), TR = (+a, +b), BR = (+a, −b) 이다(a, b 는 모델별 `[확인필요]`). 분해는 채널→모서리 매핑에서 설계 좌표를 받아 계산한다(D2 2절). 그래서 합성(TL/TR/BR/BL)과 실설비(TL/BL/TR/BR)는 같은 물리 변형에서 같은 θ, s, γ 를 낸다.
엔진은 채널을 표준 모서리 순서(TL, TR, BR, BL)로 다시 정렬해 변위 열 `l1…l4` 에 저장한다. bar API 는 데이터셋 pattern_nominal 의 매핑을 `nominal.corners = [{corner, channel, xy_um}]`(l1…l4 순)로 함께 보내고, 화면의 FP 라벨·위치(③ 층 상세, 3D 모서리 선, 툴팁)는 이것만 쓴다. 실형식 기본값은 l1…l4 = FP1 TL, FP3 TR, FP4 BR, FP2 BL 이다.
`layer_thickness_um`(층 두께, `[확인필요]`, 표시 전용·캐시 키 제외)이 있으면 ③ 3D 의 Z ×1 이 실제 두께이고 [실제 비율] 버튼이 켜진다.

## 4. 재시작 분할과 NG (`segments.split`)

1. 행을 **StackTime 오름차순**으로 정렬한다. 시각이 같으면 파일 안 역순, 곧 원래 적층 순서다(시각이 없으면 `row_order` 에 따른다).
2. 이 순서에서 LayerNum 이 **직전 행 이하로 떨어지는 지점**마다 새 세그먼트를 시작한다.
3. `restart_policy`:
   - `last_valid`(기본): 마지막 세그먼트 = 유효 bar `Bar8`, 앞의 중단 세그먼트 = `Bar8-NG1`, `Bar8-NG2`… (시간순). 유효 bar 에는 `restarts = n` 플래그.
   - `all_ng`: 재시작이 있었던 파일의 모든 세그먼트가 NG.
4. 세그먼트는 LayerNum 오름차순으로 저장한다. 1..N 연속성 검사 결과로 `missing_layers`, `first_layer ≠ 1`, `duplicate_layers` 플래그를 단다. `min_segment_layers`(20) 미만이면 `too_short` 로 두고 지수를 내지 않는다.
5. **bar_uid** = `{설비}|{모델}|{파일명 시각 YYYYMMDDTHHMMSS}|Bar{N}|S{세그먼트 번호}`. 정렬은 세그먼트 시작 시각(없으면 bar 번호)으로 한다.

NG 세그먼트는 지수를 계산해 두지만(진단용), epoch 판정, R1, 롤 통계·추세선, 풀링, 설비 통계에서는 제외한다(`in_stats = in_pooling = false`).

## 5. 롤 (`rolls.assign_rolls`)

| 우선 | 규칙 |
|---|---|
| 1 | `data/meta/roll_map.csv` (equip_id, roll_id, bar_from, bar_to [, product]) |
| 2 | 시각이 있으면 같은 설비·모델에서 생산 순서대로 **bar 번호가 1 인 파일에서 새 롤**(`roll_rule = "bar1"`, 기본, 2026-11-03 회사 확인). 롤 이름은 `R1, R2, …`, `roll_estimated = true`("추정") |
| 2′ | 옵션(기본 off, `roll_gap_enabled`): 켜면 bar 1 에 더해 **직전 세그먼트 끝 → 다음 시작의 빈 시간 ≥ `roll_gap_minutes`(60)** 에서도 새 롤 |
| 3 | 둘 다 없으면 `ROLL_ALL` |

- bar 1 기준이라 **하루가 바뀌거나 롤 안에서 오래 멈춰도 bar 1 이 오기 전에는 같은 롤**이다. 회사 샘플은 하루 Bar1–12 이고 Bar6→7 사이에 100분 정지가 있다. 정지 기준(rc3 까지의 기본)으로는 하루 2롤, bar 1 기준으로는 하루 1롤이다.
- 오른쪽 끝이 bar 1 인 표시는 그대로다(롤 매트릭스 x 는 롤 시작 = bar 1 이 오른쪽).
- 재시작으로 생긴 bar 1 의 중단분과 완주분은 같은 파일(identity)이라 롤을 한 번만 시작한다.
- bar 번호가 직전 유효 bar 보다 작아지는데 1 이 아니면(예: 6 → 3) `bar_reset` 플래그만 단다. 롤은 나누지 않는다(`roll_split_on_bar_reset = true` 이면 나눈다). 1 로 돌아오는 것은 새 롤이라 플래그가 없다.
- `roll_gap_basis = start` 로 두면 정지 옵션의 간격을 시작→시작으로 잰다. bar 적층 시간이 간격 안에 들어가므로 권장하지 않는다.

**데이터셋별 재추정·수동 보정 (`data/datasets/{id}/rolls_override.json`)**

```json
{"gap_enabled": true, "gap_minutes": 45, "split_before": ["<segment uid>"], "merge_before": ["<segment uid>"],
 "version": "2026-11-03T10:20:31.123456", "by": "10.1.2.3"}
```

- 규칙 2(추정 롤)에만 적용된다. roll_map.csv 가 있으면 무시하고 "roll_map 사용 중" 으로 표시한다.
- `gap_enabled` / `gap_minutes` 는 그 데이터셋에서 정지 옵션을 대신한다(② "☐ 정지 ≥ N분에서도 나누기"). rc3 까지 만든 보정에 `gap_minutes` 만 있으면 정지 옵션을 켠 것으로 읽는다(그때의 뜻 유지).
- `version`(저장 시각)·`by`(저장한 접속 IP)는 동시 변경 알림용이다(14절).
- 경계 = (bar 1 ∪ 정지 옵션 ∪ 리셋 분할) ∪ `split_before` − `merge_before`. uid 는 세그먼트 uid 라 재로드·증분 로드·재계산 후에도 유지된다.
  - 분할은 클릭한 bar 파일의 **첫 시도 세그먼트** 앞에 둔다(중단분이 완주분과 같은 롤에 남도록).
  - 병합은 클릭한 롤의 첫 세그먼트에 있는 경계를 없앤다.
- 보정이 현재 경계 계산과 맞지 않으면(이미 경계인 곳에 분할, 경계가 아닌 곳에 병합, 데이터에 없는 uid) 보정 목록에 **"적용 안 됨"** 과 이유를 보인다. 적용된 곳만 `roll_manual` = split | merge.
- 재추정은 지수를 다시 계산하지 않는다. 롤 배정 → 층수 기준·불일치 → 풀링 대상 → 사전 집계만 다시 한다(`dataset.regroup`, `POST /datasets/{id}/rolls`).

## 6. 층수 일관성 (`rolls.layer_consistency`)

같은 (설비, 모델, epoch, 롤) 안에서 유효 bar 층수의 최빈값을 **기준 층수**로 둔다. 동률이면 큰 값이고, epoch 불확실 bar 는 기준을 정하는 데 쓰지 않는다.
- 기준과 다르면 `layer_mismatch` 이고, 표시는 "층수 불일치(N/기준)" 이다.
- 층수 불일치 bar 는 풀링에서 제외한다(z 길이가 달라 평균할 수 없음). 개별 지수와 다른 통계에는 포함하고 플래그만 유지한다.
- ③ 에서는 점선 테두리 + "N층" 배지로, 롤 요약에서는 건수로 보인다.

## 7. Epoch — 설비 단위 사건, (설비, 모델) 단위 판정

카메라 재조정은 설비에 일어나지만, 마크 위치·레버 암이 모델마다 달라 R0(B_i)는 모델마다 다르다. 판정 규칙(D2 5절):
1. **검출**은 (설비, 모델) 시계열마다 한다(지속 계단, NG·불가 세그먼트 제외).
2. 검출마다 **경계 구간** [그 모델의 이전 epoch 마지막 bar 끝, 새 epoch 첫 bar 시작]을 저장한다. 재조정은 이 구간 안에서 일어났다.
3. `maintenance.csv` 의 date(시각 데이터) 또는 bar_after(합성)를 우선한다. 같은 설비의 검출이 24 h 안이면 한 경계로 병합하고 구간은 교집합으로 둔다. `epoch_table.detected_in` 에 검출 모델을 남긴다.
4. 모델마다 근거(`evidence`)를 정한다.
   - **detected**: 그 모델에서 검출됨.
   - **self**: 그 모델에서는 검출되지 않았지만 구간 앞뒤에 bar 가 각 ≥3개 있고, 그 모델 자체의 계단(> 25 µm, ≥2채널)으로 위치를 정함.
   - **propagated**: 그 외. 구간에 걸치는 bar 는 **epoch 불확실** 이다.
   - **maintenance**: 유지보수 기록.
5. epoch 불확실 bar 는 지수·리본 표시를 유지하되 R1·기준 층수·풀링에서 뺀다. ③ 에서는 타일 위 "?" 로 표시한다.
6. R1, 롤 통계, 풀링, 기준 층수는 (설비, 모델, epoch) 안에서만 계산한다.

## 8. 설계 홀짝 오프셋 (확정 사실 + 모델별 값 `[확인필요]`)

홀수층(LayerNum 홀수)이 기준이고, 짝수층은 설계상 X 로 −1100 µm, Y 로 0 이동한다. 값은 모델마다 다르다 → `pattern_nominal/{모델}.json` 의 `parity_offset_um`.
변위 계산 전에 FP′ = FP − O(k) 를 빼므로, 설계값이 맞으면 1100 µm 짜리 가짜 지그재그가 생기지 않는다. 설계값이 틀리면(예: 실제 −1097) 엔진은 그대로 동작하고, 그 차이(+3 µm)가 **Parity offset error** 로 나타난다(D2 3절).

## 9. 중복·충돌 (`dedup.dedup`, 지수 계산 전)

| 키 | 정의 |
|---|---|
| content_hash | 정규화 데이터 행(LayerNum, LayerGrad, 채널값 소수 6자리, StackTime)을 문자열로 만들어 **정렬**한 뒤 SHA-256. 헤더·빈 행·줄바꿈·행 순서와 무관 |
| identity | 설비 + 모델 + 파일명 시각 + bar 번호 |

| 경우 | 처리 |
|---|---|
| 같은 hash (zip↔zip, zip↔csv, csv↔csv) | 중복 — 처음 것만 사용 |
| 활성 데이터셋에 같은 hash | "이미 로드됨" — 건너뜀 |
| 다른 데이터셋에 같은 hash | 로드하고 요약에 "다른 데이터셋(이름)에도 있음" |
| 같은 identity, 다른 hash | 충돌 — 기본은 행 수 많은 쪽. 완료 요약에서 바꾸면(`POST /load/{job}/resolve`) 해당 파일만 교체·재계산 |

**데이터셋**: 포맷이 속성이고 한 데이터셋에 포맷을 섞지 않는다.
- 업로드 포맷이 활성 데이터셋과 다르면 새 데이터셋을 자동으로 만든다(`{포맷}_{YYYY-MM-DD}`).
- 기본은 활성 데이터셋에 누적(증분)이다. 새 파일만 계산하고, 영향받은 설비만 다시 묶는다.
- 저장 위치는 `data/datasets/{id}/`: `segments.parquet`(세그먼트 메타), `layers.parquet`(정규화 층 데이터: 전 채널·LayerGrad·StackTime), `bar_features`, `layer_disp`, `epoch_table`, `dataset.json`(파일 목록·hash·identity). 임시 폴더에 쓴 뒤 이름을 바꿔 원자적으로 교체한다.
- 캐시 키는 엔진 버전·소스, 임계값, `loader.json`, 포맷 yaml, pattern_nominal 해시다. 바뀌면 정규화 데이터로 자동 재계산한다.

## 10. 미확인 항목 (설정값 위치)

| 항목 | 현재 가정 | 설정 위치 |
|---|---|---|
| FP5/FP6 사용 여부·설계 위치 | 자동 판별(예시는 전부 0), 좌표 없으면 무시 | `pattern_nominal/*.json` `channels`, `channel_xy_um` |
| DX/DY 단위 | µm | `pattern_nominal/*.json` `unit` (메모) |
| StackTime 문자열 형식 | 4가지 후보 | `formats/stacker_fpvalue_v1.yaml` `time_formats` |
| 인코딩 | utf-8-sig → cp949 → euc-kr, BOM 은 개수와 무관하게 제거 (실파일 UTF-8 BOM 2개, 1-a) | 같은 yaml `encodings` |
| 모델별 레버 암 a, b | 5000 µm 자리표시자 | `pattern_nominal/{모델}.json` `a_um`, `b_um` |
| 모델별 홀짝 오프셋 | 짝수층 (−1100, 0) µm | 같은 파일 `parity_offset_um` |
| 카메라 축 방향 | 모두 +X=MD, +Y=위 | 같은 파일 `axes` (메모) |
| bar 번호 리셋 규칙 | 리셋 가능 → 플래그만 | `loader.json` `roll_split_on_bar_reset` |
| 롤 식별 | bar 번호 1 → 새 롤(추정, 확인됨 2026-11-03). 정지 ≥ 60분은 옵션(기본 off) | `loader.json` `roll_rule`, `roll_gap_enabled`, `roll_gap_minutes`, `data/meta/roll_map.csv` |
| 재시작 파일 해석 | 중단분만 NG | yaml `restart_policy` |
| 유지보수 이력 | 없음 | `data/meta/maintenance.csv` (equip_id, date, bar_after, note) |
| 중단분 시트의 웹 소비 여부 | 소비함 — [누적 층수] 축에 NG 층 포함 | `backend/app/roll_matrix.json` `count_ng_layers_as_consumed` |
| 기록 없이 건너뛰는 패턴 존재 여부 | 없음 — 있으면 누적 층수 ≠ 실제 웹 사용량 | (설정 없음, 확인 후 반영) |
| 패턴 시트 피치(층당 웹 길이) | 모름 — [누적 층수] 축을 층으로 표시 | `pattern_nominal/{모델}.json` `pattern_pitch_mm` (표시 전용, 캐시 키 제외) |

## 11. ② 롤 매트릭스 (`app/matrix.py`, `GET /equipments/{eq}/matrix`)

행 = (설비, 모델) 의 롤(시각 순), 셀 = 세그먼트 1개.

| 열 기준 | 셀 x 범위 | NG 세그먼트 |
|---|---|---|
| bar 순번 (`bar`) | 유효 세그먼트의 롤 안 위치 p: [p, p+1] | 칸 없음 → 같은 파일의 유효 세그먼트(없으면 다음, 그것도 없으면 이전 유효 bar)에 붙여 좌상단 회색 삼각형 + 툴팁 중단분 목록(이름·층수·중단 시각) |
| 롤 길이 정규화 (`norm`) | [p/n, (p+1)/n], n = 롤의 유효 세그먼트 수 | bar 순번과 같음 |
| 누적 층수 (`cum`) | 롤 시작부터 시간순 누적 층수, 폭 = 세그먼트 층수 | `count_ng_layers_as_consumed=true`(기본): 자기 폭의 반투명 회색 셀 / false: 누적에서 빠지고 삼각형 표시 |

- 화면에서는 롤 시작(bar 1, MD +)을 오른쪽 끝에 두고 모든 행을 오른쪽에 맞춘다.
- 위치는 기간 필터 **전** 전체 롤 기준이다. 필터로 bar 가 빠져도 열 정렬은 그대로다.
- 기간 필터: bar start_time ∈ [from, to] (양 끝 포함). 남은 셀이 하나라도 있는 롤만 표시한다. 히스토그램은 필터 전 전체 기간(기본 1시간 bin, 300 bin 이하로 자동 확대).
- 집계(열 평균·롤 평균·자동 색 범위) 대상은 `in_stats`(유효·사용 가능) bar 다.
  - 층수 불일치·epoch 불확실 bar 도 포함한다. 위치별 형상값에는 영향이 없기 때문이다.
  - 예외: 지수 = 배치 B(R1 기준)일 때는 epoch 불확실 bar 를 제외한다(셀 표시는 유지).
- 열 평균 ± 95% CI 는 표시 중인 롤 사이의 평균이다. 롤마다 구간당 값 하나를 먼저 만들고, 구간마다 롤 단위 평균과 t_{n−1}·sd/√n 을 낸다(n = 기여한 롤 수). n < `min_profile_n`(3) 인 구간은 생략한다.
  - bar 순번: 열마다. 셀 중심이 그 열에 있는 셀의 값.
  - 정규화(`norm_bins` 20 구간): 롤의 집계 대상 셀 값을 구간 중심에 선형 보간한다(양 끝은 최근접 셀 값). 롤마다 bar 수가 달라도 모든 롤이 모든 구간에 한 번씩 기여한다.
  - 누적 층수(`cum_layer_bin` 2,000층): 구간과 겹치는 셀들의 겹침 길이 가중 평균. 한 롤은 한 구간에 한 번만 기여한다.
  - 롤 평균·색 범위는 셀 값 그대로 계산한다(보간 없음).
- x 축 범위는 그 (설비, 모델) 에 로드된 롤 중 가장 긴 롤(유효 bar 수 / 누적 층수, 기간 필터 전)이다. 화면 셀 폭은 min(가용 폭 / 열 수, 200 px), bar 1 왼쪽 끝(먼저 쌓은 것 → 최근, rc4 PLAN roll 1.2), 남는 폭은 오른쪽.
- 시각은 모두 시간대 없는 현지 시각(StackTime 그대로)이다. 기간 필터의 from/to 는 "YYYY-MM-DDTHH:mm:ss" 문자열이고 to 는 포함(브러시 구간 [lo, hi) → to = hi − 1 s).
- 선택 롤 층 히트맵(`GET /equipments/{eq}/roll_layers?roll=&param=&mode=`): 롤의 유효 세그먼트를 매트릭스와 같은 위치에 두고 층별 t_x·t_y·|t|·s̄·θ·잔차(설계 홀짝 오프셋 제거 후, R0 기준)를 준다. 여러 롤은 한 색 범위를 공유한다(자동 p2–p98 또는 `frontend/src/config/layer_heatmap.json` 고정값). 차이 보기 = 나중 롤 − 앞 롤(같은 위치·같은 층, 한쪽에만 있으면 빈칸).
- 색 범위: 자동(표시 중 셀 p2–p98) / 기준값 고정(frontend `config/thresholds.json` 주의·경고) / 설비·모델 전체(필터 전 p2–p98). 부호 있는 지수는 0 중심 대칭.
- 설정: `backend/app/roll_matrix.json`(엔진 캐시 키 밖). `pattern_pitch_mm` 은 매트릭스 집계 캐시 키에만 들어간다.

## 12. 정규 스키마 (요약)

`bar_features`: 세그먼트 1행.

| 묶음 | 컬럼 |
|---|---|
| 식별 | `uid`, `label`, `status`(valid/ng), `equip_id`, `product`, `bar_id`, `file_ts`, `seg_no`, `n_segments`, `start_time`, `end_time`, `source`, `content_hash`, `identity` |
| 층 | `n_layers`, `ref_layers`, `layer_mismatch` |
| 롤·epoch | `roll_id`, `roll_estimated`, `bar_reset`, `epoch_id`, `epoch_uncertain` |
| 포함 여부 | `in_stats`, `in_pooling`, `usable` |
| 기타 플래그 | `flags`, `quality`(json), `active_fp`, `encoding`, `time_format`, `nominal`, `nominal_default` |
| 지수 | 지수 전체(D2), `odd__*`, `even__*`, `diff__*` |
| 배치 | `r0_*`, `b_rel_*` |

`layer_disp`: 층 1행. `uid`, `layer_idx`, `l1_x..l4_y`(정규 모서리 변위, 설계 오프셋 제거 후), 분해 파라미터, `outlier_corner`, `grade`.
`epoch_table`: 경계 1행. `equip_id`, `epoch_id`, `bar_after`, `boundary_time`, `interval_lo`, `interval_hi`, `source`, `confirmed_by_detection`, `detected_in`, `evidence`(모델→근거), `jump_um`.

## 13. 실행 구조와 포트 (회사 배정 포트 확인됨 2026-11-03)

**회사 배정 포트: web 8010, api 8011.** 값은 저장소 루트 `ports.json` 한 곳에 있다. 백엔드 `app/ports.py`, vite, Playwright, Makefile, `make_bundle` 검사가 모두 이 파일을 읽는다. bundle 은 이 파일이 없거나 값이 8010/8011 이 아니면 만들어지지 않는다.

| 모드 | 프로세스 | 포트 | 쓰임 |
|---|---|---|---|
| split (기본) | 감독 `app.serve` → API `app.main` + 화면 `app.proxy` | 화면 8010(`--host`), API 8011(`--api-host`, 기본 127.0.0.1) | run.bat / run.sh / VS Code 태스크 / `make serve` |
| single | `app.web` (API 를 `/api` 에 mount) | 8010 (`--port`) | `--mode single`, 구버전과 같은 한 포트 |
| 개발 | uvicorn `app.main` + vite | API 8011, vite 8010 (`/api` → 8011 프록시) | `make api` + `make web` |
| e2e | uvicorn `app.main` + vite | API 18011, vite 18010 | `make e2e` (회사 포트와 겹치지 않음) |

- 브라우저는 항상 같은 출처의 `/api` 만 부른다(`frontend/src/api.ts` `BASE = '/api'`). 그래서 CORS 는 기본으로 꺼져 있다. `--api-host 0.0.0.0` 일 때만 감독이 화면 출처(`http://127.0.0.1|localhost|<IP>:8010`)를 `R2R_CORS_ORIGINS` 로 API 에 넘긴다.
- 프록시는 요청·응답 본문을 스트리밍으로 전달한다. 큰 업로드를 메모리에 쌓지 않고, 로드 진행 SSE(`/api/load/{job}/events`)도 이벤트 단위로 전달한다(`tests/test_split.py`).
- 한쪽 프로세스가 끝나면 다른 쪽을 종료한다. 자식은 감독 pid 를 감시하다 감독이 사라지면 스스로 끝나므로(Windows 에서 stdin 파이프 감시는 API 기동을 막아 rc3 에서 바꿈), 감독이 강제 종료돼도 포트를 잡은 고아가 남지 않는다.

**경로·로그 (rc4)**
- 모든 폴더는 프로젝트 루트 기준 절대 경로다(`backend/app/paths.py`; 환경변수 `R2R_DATASETS_DIR` 등의 상대값도 루트 기준). 실행 위치(cwd)와 무관하게 같은 폴더면 같은 데이터를 본다. 시작 배너와 ① 하단, `GET /server-info` 에 버전·프로젝트 폴더·데이터 폴더·설정·로그 위치가 나온다. **두 실행 경로(run.bat·태스크)가 다른 결과를 보이면 먼저 이 폴더가 같은지 본다**(rc3 회사 테스트의 화면 차이는 서로 다른 압축 해제 폴더를 실행했을 가능성이 크다).
- run.bat 과 VS Code 태스크는 같은 명령이다(태스크 = `.\run.bat 8010 8011 <host>`, 환경변수는 run.bat 이 설정). Windows CI 가 run.bat 을 루트 밖 폴더에서 부른 경우와 tasks.json 명령을 그대로 실행한 경우의 `/api/equipments`·롤 요약이 같은지 확인한다.
- API 로그: `data/logs/api.log`(2 MB × 5 회전). 모든 응답에 `X-Request-ID`. 처리되지 않은 예외는 traceback 과 요청 ID 를 로그에 남기고 `500 {detail, request_id, path}` 로 답한다. 화면의 오류 표시(상태 코드·요청 경로·요청 ID·[다시 시도])로 로그를 찾는다. 화면 요청은 10초 안에 응답이 없으면 오류로 끝난다(업로드·진행 표시 제외).

## 14. 다중 사용자 동작 (정상 동작 명세, rc4)

| 항목 | 동작 |
|---|---|
| 데이터 보관 | 데이터셋과 계산 결과는 **서버**(`data/datasets/`)에 보관되고 접속한 모든 사람이 공유한다. 사용자 PC 에는 캐시를 두지 않는다(브라우저의 응답 캐시·보기 설정 제외) |
| 활성 데이터셋 | 서버 전역 상태가 아니라 **사용자(브라우저)별 선택**이다. 결정 순서: 주소 `?dataset=` → 이 브라우저의 마지막 선택 → 서버 기본값(처음 접속 시 = 마지막으로 로드한 데이터셋, 그것이 지워지면 그 전 기본값). 서버의 전역 activate 는 없다 |
| 조회 API | 데이터 내용을 주는 모든 조회(`/equipments…`, `/bar`, `/bars…`)는 `dataset` 을 **명시적으로** 받는다(없으면 422, 없는 id 면 404). 서버는 데이터셋을 최대 4개 메모리에 두고(LRU) 요청마다 그 데이터셋으로 답한다. 동시에 다른 데이터셋을 보는 두 사용자는 섞이지 않는다 |
| 보기 설정 | 계산 기준(ref·n)·이동평균(ma)도 사용자별: 주소 → 브라우저 → 데이터셋 기본값(`view_settings.json`, [이 설정을 데이터셋 기본값으로 저장] + 확인 "다른 사용자의 기본값도 바뀝니다" 일 때만 저장) → 내장값. 다른 사용자가 바꿔도 열려 있는 화면은 바뀌지 않는다 |
| 업로드 | 각 사용자가 자기 PC 의 파일을 브라우저로 올려 서버 데이터셋으로 만든다. 대상 = 그 사용자가 보고 있는 데이터셋(누적) 또는 새 데이터셋. 로드 요약·데이터셋 정보에 **올린 시각**(서버 시각)이 남는다 |
| 동시 로드 | 작업 큐에서 순서대로 하나씩 처리한다. 대기 중이면 진행 창에 "대기 n번째" 를 보인다 |
| 삭제·롤 보정 | 확인 창에 **"다른 사용자에게도 적용됩니다"** 를 보인다. 롤 보정이 동시에 바뀌면 나중 것이 적용되고, 덮어쓴 쪽·덮어쓰인 쪽 화면에 알림을 띄운다(`rolls_override.json` 의 version·by) |
| 접근 | 로그인 없음 — 서버에 접속할 수 있는 사람은 모두 모든 데이터를 볼 수 있다 |

테스트: `tests/test_datasets_per_viewer.py`(필수 파라미터, 섞이지 않음·동시 요청, LRU 재적재, 큐 순번, 보정 덮어쓰기, 삭제 후 기본값), `frontend/e2e/viewers.spec.ts`·`reference.spec.ts`(브라우저 컨텍스트 2개).

## 15. DB 입력 — SQL Server `log.BarsData` (v0.5, `barshape/dbsource/`)

계획·결정: [PLAN_v2_db.md](PLAN_v2_db.md). 설치·점검: [OPERATIONS_CHECK.md](OPERATIONS_CHECK.md)(시험판 절차: [archive/COMPANY_TEST_v5_rc6.md](archive/COMPANY_TEST_v5_rc6.md)).
부산 실측(2026-11-06, SQL Server 2019)으로 rc3 에서 규칙을 다시 정했다. 측정값은 저장소에 두지 않는다.

### 15-1. 사이트 설정·보안·점검

| 항목 | 규칙 |
|---|---|
| 설정 | `config/sites.yaml`(git·묶음 제외). 사이트마다 host·port·database·user·tz·table, `columns:`(논리 이름 → {name, type}, `barshape/dbsource/schema.py` 의 부산 실측 자료형이 기본), `fp:`(채널 이름 규칙·개수). 예시: `config/sites.example.yaml` |
| 선택 설정 | `encrypt: require \| prefer \| off`(기본 prefer), `download_connections` 1–3(기본 2), `chunk_rows`(기본 50,000), `query_timeout`(120 s), `login_timeout`(5 s), `preview_warn_rows`(500,000), `rows_per_s`(있으면 예상 시간에 이 값, 없으면 `config/site_stats.json` 자동 실측) |
| 비밀번호 | `config/secrets.yaml` 의 `<사이트>: …` 또는 환경변수 `R2R_DB_PW_<사이트 대문자>` 만 쓴다. sites.yaml 에 있으면 거부한다. API·로그·오류·dbcheck 출력에 나오지 않는다. pre-commit 훅과 묶음 검사가 비밀 파일을 막는다 |
| 드라이버 | `auto` = pymssql(FreeTDS) → python-tds(pyOpenSSL). 암호화: require = TLS 없으면 연결하지 않음(python-tds 는 `cafile` 필요), prefer = 서버가 제공하면 TLS, off = 쓰지 않음 |
| 계정 | 조회 전용이면 충분하다(log.BarsData SELECT). `sys.dm_exec_connections` 를 못 보면(오류 297) 암호화는 "확인 불가(참고)"로 표시하고 연결은 정상이다 |
| 질의 | SELECT 만. 모든 테이블 참조에 `WITH (NOLOCK)`(`query.assert_nolock` 이 검사). 컬럼 이름 명시. 키셋 페이지 |
| 연결 | 사이트별 연결 풀(로그인 재사용, 15초 ping). 실패한 연결은 풀에 돌려보내지 않는다 |
| 점검 | `python -m barshape.dbcheck <사이트>`: [1] TCP [2] 로그인(드라이버·암호화·서버 이름 2019/2022) [3] 컬럼 매핑(같음 / 숫자끼리 다름 = 참고 / 문자↔숫자 = 실패) + 인덱스 목록과 필요 인덱스 [4] 최근 행 [5] 샘플 bar(카메라·AB·마진율 재현). 종료 코드 = 실패 단계(설정 오류 10). `--columns` = 새 사이트용 컬럼 목록과 columns 후보 |
| 오류 | 분류(시간 초과 504 · 권한 403 · 입력 422 · 연결 끊김 503 · 내부 500)·단계·경과·요청 ID. `data/logs/errors.jsonl`. `python -m barshape.diag` 가 최근 오류를 한 줄씩(마스킹) 보여준다 |

### 15-2. 조회 범위·미리보기·로드

| 항목 | 규칙 |
|---|---|
| 기간 | 사이트 현지 시각, 24시간 `YYYY-MM-DD HH:MM:SS`, 끝 < 시작 = 422 |
| 프리셋 | 오늘(00:00:00 ~ 지금) / −1d(어제 하루) / −3d / −1w(… ~ 어제 23:59:59) — `lib/period.ts` |
| [다음 1시간 →] | 시작 = 이전 끝 + 1 s, 끝 = 시작 + 1 h − 1 s(겹침·빈틈 없음). 끝이 지금 − 20분(DB 반영 지연)을 넘으면 거기서 자르고 "진행 중 구간"으로 표시 |
| 폼 기억 | 사이트별 마지막 기간·설비·모델·경계·추가 대상(브라우저) |
| 경계 (기본) | **시각으로 자르기**: 기간 안의 행만. 경계에서 잘린 bar 는 다음 기간을 추가하면 이어 붙는다(15-4) |
| 경계 (고급) | 롤 완결(시험 중): 기간에 걸친 롤 조각을 앞뒤 최대 3일까지 롤마다 seek 로 읽는다. 1시간 기준 자르기의 약 12배 행 |
| 미리보기 | 작업 단계: DB 연결 → 행 수 집계 → 설비·롤 목록(≈) → PK 범위 → 예상 시간 → 롤 수 확인. 결과는 예상 시간부터 쓸 수 있고, [취소]가 있다 |
| 예상 시간 | 로그인 + 집계 + 행 ÷ 행/s + 행 × 처리 ms/행(기본 0.07) |
| 다운로드 | PK 범위 읽기(연결 1–3개, 50k 행 페이지). 고른 설비가 전체의 10 % 미만이면 설비별 seek. 롤 완결은 롤 조각별 seek. 실패한 페이지는 3회 다시 시도 |
| 설비 목록 | MAX(Time) 앞 1시간, 사이트별 캐시 `data/catalog/<사이트>.json`(git·묶음 제외). 1일로 넓히기는 백그라운드 작업 |
| 표시 | 사이드바 상태 줄(연결·왕복·마지막 SQL·작업 단계·행/s·MB/s, 10초간 진행이 없으면 "DB 응답 대기 중"). 로드 창에 "다운로드 n초 / 분석 n초" |

### 15-3. 행 → bar → 롤 (`normalize.py`, `rolls.db_roll_ids`, 포맷 `mssql_barsdata_v1`)

| 항목 | 규칙 |
|---|---|
| 키 | 설비 = **EquipmentName**(EquipmentId 가 아님), 롤 코드 = Roll. 롤 코드는 설비 사이에서도, 시간이 지나서도 다시 쓰일 수 있다 |
| bar | (EquipmentName, 롤 코드, BAR_NO) 의 시각순 행. 인접 행 사이가 `loader.json roll_gap_minutes_db`(180분)를 넘으면 다른 bar |
| 롤 | 같은 (EquipmentName, 롤 코드) 의 bar 를 시작 시각순으로 놓고, bar 사이 빈 시간이 180분을 넘으면 새 롤. **롤 id = `<코드>@<첫 bar 시작 YYYYMMDDTHHMM>`**. 데이터셋 전체에서 매번 다시 계산한다(병합하면 한 롤로 합쳐짐). 화면은 코드만 쓰고, 같은 코드가 둘이면 시작 시각을 붙인다 |
| FIRST_LAYER·SAME_LAYER | 의미가 없음(부산 실측). FIRST_LAYER 는 층 데이터에 보존만 하고 판정에 쓰지 않는다 |
| 앞 잘림 | 롤의 첫 bar 번호 > 1 → ◁ |
| 진행 중 롤 | 롤의 마지막 층 시각 ≥ 사이트 현재 시각 − `roll_in_progress_minutes`(20분). 볼 때마다 판정한다(캐시 안 함) → ▷ |
| NG | 재시작(LAYER_NO 가 되돌아감) = "BarN-NG1" + 이어지는 bar(▲ 표시). 마지막 LAYER_NO ≠ TOTAL_LAYER = 미완(NG·미완). 진행 중 롤의 마지막 bar 는 이름이 "BarN-미완" 이고 롤에 ▷ 가 붙는다 |
| 층수 기준 | bar 의 TOTAL_LAYER |
| 홀짝 | LAYER_NAME `'true'` = 홀수 / `'false'` = 짝수. 빈 값('', 부산 약 10 %)·못 읽는 값 → LAYER_NO 홀짝. **정규화가 층 행마다 `odd` 열로 저장**(rc5)하고, 홀짝을 쓰는 모든 계산·화면이 이 열만 쓴다 |
| 시간 | Time = 사이트 현지 벽시계(표시 기준). `time_utc` = Time 을 사이트 tz(zoneinfo)로 환산. **OccurredAtUtc 는 DB 기록 시각이라 읽지 않는다** |
| 카메라 | 채널 있음 = bar 안에서 ENABLE = 1 이 있거나 값이 모두 0 은 아님. 채널 수로 배치 4/5/6(아래). bar 전체에서 ENABLE = 0 = OFF(남은 ≥ 3점으로 적합). 일부 층만 OFF → 그 층 계산 제외. 5·6대의 ML/MR 은 y = 0 |
| AB 적층 | AB_STACK_Y ≠ 0 → Y 적층: FP 는 **DB 값 그대로 저장**(rc5, `src.fp_raw`)하고, 엔진이 홀수층 설계 오프셋 (0, −AB_STACK_Y) 로 보정한다(rc4 의 '홀수층 y += AB_STACK_Y' 와 같은 결과). AB_STACK_X ∉ {0, 1} → X 적층, DB 값이 이미 보정됨(그대로). 둘 다 아님 → 적층 방식 없음(부산 약 13 %, 설계 엇갈림 편차 표시 안 함, 마진 방향 자동 판정). 이 포맷은 pattern_nominal 의 홀짝 오프셋을 빼지 않는다 |

카메라 배치(설계 위치 = 레버 암 a, b 의 부호, 가운데는 (∓a, 0)):

| 카메라 수 | TL | TR | ML | MR | BL | BR |
|---|---|---|---|---|---|---|
| 4 | FP1 | FP3 | — | — | FP2 | FP4 |
| 5 | FP1 | FP4 | FP2 | — | FP3 | FP5 |
| 6 | FP1 | FP4 | FP2 | FP5 | FP3 | FP6 |

### 15-4. 로드 사이 이어 붙이기·병합

| 항목 | 규칙 |
|---|---|
| 이어 붙이기 | 데이터셋은 원래 행(`db_rows`)을 보관한다. 로드하면 새 행 ∪ 같은 키(설비·코드·BAR_NO)의 보관 행을 함께 정규화한다 → 로드 순서와 무관(1→2→3 / 2→1→3 / 3→2→1 이 3시간 한 번과 같음, `test_db_stitch.py`) |
| 결과 | 신규 / 갱신(행이 늘어난 bar 교체) / 중복 건너뜀. 같은 1시간 재추가 = 신규 0 · 갱신 0 |
| 대상 | 기본 = 이 브라우저가 그 사이트에서 마지막으로 로드한 데이터셋(없으면 새로). 칩에 "→ 추가 대상" |
| 거부 | 파일 데이터셋 / 다른 사이트 / schema < 3(rc4 이전 — ① 에 "다시 로드 필요", 서버 캐시가 있으면 다시 로드해도 DB 를 다시 읽지 않음) / 엔진 버전 다름 |
| 경고 | 없던 모델은 경고 1줄(막지 않음). 추가 대상 ≠ 화면 데이터셋이면 확인 |
| 기록 | 로드마다 요약을 `<데이터셋>/loads.json` 에 저장(① 최근 로드). rc2 데이터셋은 식별자·저장 형식이 달라 병합을 거부한다 → rc3 에서 새로 로드 |

### 15-5. 기준·마진율과 층 데이터

| 항목 | 규칙 |
|---|---|
| 기준 | 회사 Datum N=20 하나(D2 2.1): 홀짝별 1~20층 평균. 저장 지수(②③·풀링·타임라인)와 ④ 가 모두 이 값이다(rc5). 다른 N 은 쓰지 않는다 |
| 마진율 | D2 2.2: 점별 L/W 마진율, MARGIN(누적 최소), GRADE A–D(A·B·C 하한, 음수도 D, E 는 DB 만), 마진율 < 0 = `outside`(허용 상자 밖). L·W = 행의 L_MARGIN·W_MARGIN. 로드 때 **세그먼트마다**(재시작 분리 뒤) 엔진이 계산해 저장하고, ① 마진율 재현은 그 결과의 요약이다 |
| 1~20층 없는 bar | 시각으로 자른 첫 bar(1층이 기간 밖)는 우리 마진율·MARGIN·GRADE 가 비고 재현 비교에서 빠진다. 앞 시간대를 추가 로드하면 채워진다 |
| 층 컬럼 (DB 값) | db_index, time_utc, first_layer, margin, w_margin, l_margin, grade_a/b/c, l_margin1~6, w_margin1~6, grade(층 데이터 기본 컬럼) |
| 층 컬럼 (우리 계산) | odd, d_FPn_x/y(쓰는 카메라 전부의 Datum 변위), margin_calc, grade_calc(1~4), outside, l_calc1~6, w_calc1~6 |
| 세그먼트 | `roll_db`, `src`(source·site·layout·ab_stack·stacking·total_layer·cam_off·cam_off_layers·db_index 범위·rows·margin_variant) |
| 데이터셋 정보 | `schema_version = 3`(rc5: 원값 FP·`odd` 열), `source = db`, `site`, `tz`, `uploads[]`, `needs_reload`(3 미만) |

### 15-6. 인덱스 (회사 테이블, `schema.INDEXES`)

| 인덱스 | 키 | 쓰는 곳 |
|---|---|---|
| PK_BarsData (clustered) | BarsDataIndex | 다운로드(PK 범위 읽기, 키셋 페이지), 중복 검사 |
| IX_BarsData_Stats_Covering | Time, EquipmentName, Model | 미리보기 행 수·기간, 설비 목록(1시간) |
| IX_BarsData_Optimization_WindowFunc | Time, EquipmentName, LAYER_NO, Model | 롤 수 확인(LAG) |
| IX_BarsData_Equip_Roll_Detail | EquipmentName, Roll, Time | 설비별 seek, 롤 완결 조각 |
| IX_barsData_Equip_Model_detail | EquipmentName, Model, Time | 설비 + 모델 조건 |

dbcheck [3] 은 이름이 아니라 키 순서로 세 가지를 판정한다(clustered PK, Time 선두, EquipmentName + Roll). 없으면 경고만 내고 동작은 한다.

### 15-7. 속도 (2026-11-06 부산 실측 · 2026-11-07 Docker 회사 규모 시드)

| 항목 | 부산 (SQL Server 2019) | Docker (2022, Rosetta) | 비율 |
|---|---|---|---|
| 로그인 | 155 ms (필리핀 963 ms) | 73 ms | — |
| 1시간 행 수 집계 | 0.01–0.05 s | 0.04 s | ≈ 1 |
| 1시간 다운로드, 연결 1 | 1.53 s (약 5.6만 행) | 1.16 s | 0.76× |
| 1시간 다운로드, 연결 2 | 1.04 s | 2.26 s | 2.2× |
| 1시간 다운로드, 연결 4 | 3.84 s | — | — |
| 하루 인덱스 스캔 | 13–35 s | 미리보기 1.46 s | — |
| 1시간 로드 전체 | (11/9 측정) | 9.6 s (다운로드 1.3 + 분석) | — |
| 1일 로드 전체 | (11/9 측정) | 127 s (다운로드 30 + 분석 94) | — |

- 결정(2026-11-07, 사용자): 진행 표시가 있으므로 1시간 약 10초·1일 약 2분은 허용한다.
- 엔진 최적화·캐시는 5단계에서 월요일 결과를 본 뒤 정한다.
- 연결 수 기본 = 2(부산에서 빠름). Docker 에서는 루프백·에뮬레이션 때문에 1이 빠르다. 회사에서 1/2 를 비교한다(COMPANY_TEST v3).

### 15-8. 서버 캐시 (5-1, `barshape/dbsource/cache.py`, `app/rowcache.py`)

| 항목 | 규칙 |
|---|---|
| 무엇 | 사이트별 DB 행을 10분 조각으로 저장한다(`data/cache/<사이트>/<YYYYMMDD>/<HHMM>.parquet`, 논리 컬럼). 정규화 결과가 아니라 행을 저장한다 — bar·롤은 조각 경계를 넘고, 정규화는 어차피 행의 합집합(15-4)에서 다시 하므로 같은 bar 가 나온다(`test_cache.py`: 캐시 경유 = DB 직접, max_abs_diff ≤ 1e-9) |
| 남기는 조각 | 통째로 읽었고, 모델 조건이 없고, 끝이 받은 시각의 "지금 − 20분" 보다 앞인 조각만 남긴다(늦게 들어오는 행). 설비 조건으로 읽은 조각은 그 설비만 받은 것으로 기록한다. 빈 조각도 "받았음" |
| 매니페스트 | `manifest.json`: 테이블·컬럼 매핑 해시(select 목록 + FP 규칙)·캐시 스키마 버전, 조각마다 받은 설비·행 수·받은 시각. 하나라도 다르면 그 사이트 캐시를 쓰지 않고 로드 로그에 1줄 안내, 다음에 조각을 쓸 때 통째로 새로 만든다 |
| 미리보기 | 기간의 조각 중 캐시에 있는 것은 캐시에서 세고, 없는 구간만 DB 에 집계를 묻는다. 칩 "캐시 n% · DB 조회 필요 n행". 정확한 롤 수는 캐시 블록·DB 구간 조각을 시각순으로 이어 같은 규칙(빈 시간 > 180분)으로 센다 |
| 로드 | 없는 구간만 DB 에서 읽고(남길 구간은 조각 통째로) 조각에 저장, 나머지는 캐시에서 읽는다. 로그·요약 "캐시 n행 + DB n행". 롤 완결(고급)은 캐시를 쓰지 않는다 |
| 보관·정리 | `cache: {enabled, days}`(기본 켬, 14일). 하루 한 번 오래된 조각을 지운다. ① [캐시 비우기](`DELETE /sites/{id}/cache`) — DB 의 과거 행이 정정되었을 때 |
| 측정 (2026-11-07, Docker 회사 규모 시드) | 1시간: 다운로드 3.3 s → 0.3 s, DB 행 56,608 → 0, 로드 10.9 → 7.9 s(분석이 대부분). 1일: 다운로드 94.4 → 3.8 s, 로드 170.9 → 84.3 s. 디스크 1시간 2.6 MB · 1일 68.5 MB |

### 15-9. 주기 자동 수집 (5-2, `app/collector.py`)

| 항목 | 규칙 |
|---|---|
| 설정 | `auto_collect: {enabled, every_minutes, connections, chunk_rows, quiet_hours}` — **기본 꺼짐**, 10분·연결 1·50,000행·야간 제외("22-06"). 켜기 전 IT/DBA 와 부하 협의 |
| 동작 | API 프로세스의 스레드가 N분마다 "지금 − 20분 − N분 ~ 지금 − 20분"(사이트 현지, 10분 조각)과 그 앞 1시간의 빠진 조각을 캐시에 받는다. 데이터셋은 만들지 않는다. 중복은 조각 안에서 BarsDataIndex 로 제거 |
| 실패 | 분류해 기록하고(diag), 빠진 조각은 다음 회차가 메운다. 사용자 로드가 돌거나 대기 중이면 그 회차는 건너뜀 |
| 표시 | `GET /sites/{id}/collect`, ping 의 collect, 상태 줄 "자동 수집 n분 전 완료" / "자동 수집 실패 — 분류 · 다음 회차에 재시도" |

**자동 누적 (PLAN O6, rc4)** — 자동 수집 위에서, 정한 설비를 매일 정한 시각에 데이터셋 하나에 [추가] 한다.

| 항목 | 내용 |
|---|---|
| 설정 | `config/accumulate.json` `{enabled, site, at ("07:30"), dataset, equips, boundary, max_days}` — **기본 꺼짐**. ① 데이터의 "자동 누적" 칸 또는 `PUT /accumulate` |
| 동작 | 사이트 현지 `at` 이후 하루 한 번: 기간 = 지난 성공의 끝(없으면 `at` − 24 h) ~ 지금 − 20분(최대 `max_days`일) → ① [추가] 와 같은 DB 로드 작업(대기열·취소·작업자 프로세스). 사용자 로드가 돌거나 대기 중이면 30초 뒤 다시 |
| 상태 | `<data>/accumulate_state.json` (마지막 회차·성공·받은 데까지·오류·작업). `GET /accumulate`, ping 의 accumulate, 상태 줄 "자동 누적 11-14 07:31 완료" / "자동 누적 실패 — ① 데이터에서 확인" |
| 실패 | 작업 실패·취소는 받은 데까지를 옮기지 않음 → 다음 날 같은 기간부터 다시 |

테스트: `tests/test_db_*.py`, `test_dbcheck.py`, `test_encrypt.py`, `test_margin.py`, `test_timeline_marks.py`, `test_cache.py`, `test_collector.py`(테스트 SQL Server — `make db-up && make db-seed`. CI 작업 "pytest DB" 를 SQL Server 2019·2022 둘 다에서 실행), `frontend/e2e/db_*.spec.ts`·`timeline.spec.ts`·`scale.spec.ts`·`status.spec.ts`.

## 16. 3D 렌더링과 그래픽 가속 (feat/datum-ui, 2026-11-08)

- 화면은 WebGL 렌더러 이름(`WEBGL_debug_renderer_info`)을 읽는다(`frontend/src/lib/gpu.ts`). SwiftShader / Software / Microsoft Basic Render Driver / llvmpipe 이면 소프트웨어 렌더링(그래픽 가속 꺼짐)으로 본다.
  - ④ 3D 위 경고: "그래픽 가속이 꺼져 있어 3D 가 느릴 수 있습니다 — 브라우저 설정에서 '가능한 경우 그래픽 가속 사용'을 켜거나 Chrome 을 사용하세요".
  - ① 아래 서버 정보 옆: "3D 렌더러 …".
- 3D 화질 [고화질 | 경량] (이 브라우저 `r2r.ui.gfx`, 처음은 자동: 소프트웨어 렌더링이면 경량). 경량 = 안티에일리어싱 끔, devicePixelRatio 1, 회전 중 0.5 → 멈추면 1.
- 그리는 방식(모든 모드): `frameloop="demand"`(바뀔 때만 그림). 회전 중에는 hover 를 멈추고(층 강조·툴팁 없음), 3D 의 고정 선(설계 틀·축·모서리 선·방향 표시)은 다시 만들지 않는다. 프로파일 열의 층 높이 맞춤은 카메라가 멈추고 0.15 s 뒤 1회.
- 측정(Chrome + SwiftShader, 파일 bar 120층, 드래그 회전 중 rAF 간격 평균 / p95): 개선 전 207.8 / 316.7 ms → 고화질 33.9 / 66.6 ms, 경량 29.3 / 50.1 ms. 원인은 회전 중 마우스가 움직일 때마다 hover 로 ④ 전체가 다시 그려지고 3D 선이 새로 만들어져 셰이더를 다시 컴파일한 것(회전 1회에 프로그램 212개 → 0개). 측정 스펙 `e2e/perf_3d.spec.ts`(`PERF=1`).

