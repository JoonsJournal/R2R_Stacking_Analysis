# ADDITIONAL_DATUM — 걸음 0 (조사만 · 코드 0 줄) — 11/25 16:50

검토 S5-4c · `NOTE_1125d_ADDITIONAL_DATUM` · U-133. 파일을 고치지 않고 읽기만 함. 줄 번호는 오늘(`81037b6`)의 것.
분류: **값**(번호를 "처음 20층" · "1층이 있음"처럼 씀) · **글**(사람에게 보임) · **셈**(층 수) · **끝**(조각 · 다시 시작 · `TOTAL_LAYER`).
"안 1" = 받는 곳에서 처음 n 층을 가르고 제품 층을 안의 번호 = `LAYER_NO − n` 으로(노트 3장).

## 0. 한 줄

**안 1 은 계산하는 파일 0 줄로 됨** — 단 받는 곳이 둘을 함께 해야 함: ① `TOTAL_LAYER − n` 을 실음(안 하면 n ≥ 1 인 bar 가 **모두 "미완"(NG)**) ② 홀짝은 **원래 번호로**(지금도 그렇게 함 — 아래 4장). 노트가 어림한 "`dbsource` 만"보다 넓은 곳이 다섯(B1 ~ B5): 열이 없는 DB 에서 SELECT 가 깨짐 · `dbcheck.py` · `cause.py` 의 글은 엔진 지문 안 · 옛 데이터 세트는 다시 셈하지 않음 · 층 번호를 글로 만드는 곳이 화면에 약 120 곳.

## 1. 층 번호 · 층 수 · `TOTAL_LAYER` 를 읽는 곳

### 1-1. 받는 곳 (`backend/barshape/dbsource` · `dbcheck`)

| 곳 | 하는 일 | 분류 | 안 1 |
|---|---|---|---|
| `dbsource/schema.py:32-59` `TABLE` | 열 목록(LAYER_NO `:41` · TOTAL_LAYER `:44` · BAR_NO `:40` · Time `:37` · GRADE `:50` · MARGIN `:51`) → `sites.DEFAULT_COLUMNS` · 시험용 DB 의 DDL · `config/sites.example.yaml` | — | +1 열(필요 없음 표시) · 예시 yaml 다시 만듦(`test_db_schema.py:16-18` 가 견줌) |
| `dbsource/query.py:53-58` `select_columns` | 적힌 열을 **모두** SELECT — 고를 수 있는 열의 꼴이 없음 | — | **B1** |
| `dbsource/cache.py:56-59` | 열 목록의 지문 → 현장의 행 캐시가 한 번 비워짐 | — | 0(곁의 일) |
| `normalize.py:71-75` `frame` | bar_no · layer_no · total_layer 를 수로 · 정렬 | — | `additional_datum` 더함 |
| `normalize.py:188-194` | **홀짝**: LAYER_NAME 먼저, 못 읽으면 `layer_no % 2`(원래 번호) → `odd` | 값 | 0 — 번호를 고치기 **앞**이어야 함(지금 자리 그대로) |
| `normalize.py:178-182` | 카메라 꺼진 층 `cam_off_layers`(원래 번호) | 값 · 글 | 다시 매기거나 원래 번호로 두고 그렇게 적음 |
| `normalize.py:213-224` | 층 · 시각 · GRADE · MARGIN 들 → 층의 표 | 값 | 더미 행을 가림 · n 을 뺌 |
| `normalize.py:218, 227` | `total = median(TOTAL_LAYER)` → `src["total_layer"]` | 끝 | **`TOTAL_LAYER − n`**(B2) |
| `normalize.py:235` | `content_hash(layer, …)` | — | 저절로 바뀜(B4) |
| `dbcheck.py:13, 247-257, 414, 424, 433-434` | 본보기 bar 의 "층 a/b" · "1~20층 없어 계산 불가" | 값 · 글 | 고침 — **엔진 지문 안**(B3) |
| `stitch.py` · `fetch.py` · `quickcheck.py` · `waitcause.py` | 층 번호 안 씀 | — | 0 |

### 1-2. 계산하는 파일 (`backend/barshape/*`) — 모두 안의 번호를 받음 → **0 줄**

| 곳 | 쓰는 것 | 분류 |
|---|---|---|
| `reference.py:21, 32, 43-79` | `DATUM_N = 20` · 홀짝마다 처음 20 층 | 값 |
| `margin.py:20, 28-30` | 1 층이 없으면 NaN · `layer_no <= 20` | 값 |
| `cause.py:40, 96, 111, 171` · `whatif.py:30, 159-261` · `datumtrend.py:4` | "처음 20 층" | 값 |
| `segments.py:67-100` | 다시 시작(번호가 줄면 자름) · 빠진 층 · 겹친 층 · 첫 층 ≠ 1 · 20 층 미만 · **끝 ≠ `src.total_layer` → "미완"** | 끝 · 셈 |
| `rolls.py:157-186` | `n_layers ≠ TOTAL_LAYER` → `layer_mismatch` · `ref_layers` | 셈 · 끝 |
| `pipeline.py:28, 51-102` · `nominal.py:87-90` · `indices.py:198, 663` · `pooling.py:39-53` | 실린 `odd` 로 Datum · 설계 홀짝 엇갈림 · 지수의 홀짝 | 값 |
| `decisive.py` · `segments_trend.py` · `chain.py` | 결과 안의 층 번호(사건 · 경계) | 값(보일 때 +n) |
| **`cause.py:233-234`** | 결론의 글 **"{layer}층 …"을 엔진이 씀** | **글 — B5** |

번호를 n 만큼 함께 옮겨도 다시 시작의 자름 · "처음 20 층" · "1 층이 있음"이 그대로 "제품의 처음 20 층"이 됨. `segments` · `rolls` 의 `TOTAL_LAYER` 견줌은 받는 곳이 `TOTAL − n` 을 실으면 그대로.

### 1-3. 서버 (`backend/app`)

| 곳 | 쓰는 것 | 분류 | 안 1 |
|---|---|---|---|
| `fprun.py:310` · `context.py:197, 202` · `results.py:96` · `fpseries.py:73`(`datum_layers: [1, n]`) · `store.py:527-690` | "처음 20 층" · 실린 `odd` | 값 | 0 |
| `matrix.py:127-160, 191, 392-395` | 가로축 "누적 층"(`n_layers` 의 누적 · NG 조각 셈 · 피치 → m) | 셈 | **고침** — 노트 4장: 더미 n 을 누적에 넣음 |
| `matrix.py:162, 186, 408, 514` · `aggregate.py:79-362` · `main.py:105, 122` · `jobs/__init__.py:885-978` | `layer_mismatch` · `ref_layers` 를 보임 | 셈 · 글 | 보일 때 +n(`ref_layers` 가 `TOTAL − n` 이 됨) |
| `analysis_stats.py:56, 115, 126` | 층 수의 구간 | 셈 · 글 | n 을 넣을지 정함 |
| `context.py:216-218` · `story.py:72-89` · `conclude.py:99-153` · `explain.py:198-209` · `datumtrend.py:215` · `main.py:218, 229, 859`(내보내기의 "층") · `jobs/__init__.py:589-677` | 서버의 문장 · 표의 "N층" | 글 | +n |
| `main.py:280` | `src` 의 일부만 화면으로(`cam_off_layers`) | 글 | 화면이 bar 의 n 을 알려면 여기로 |

### 1-4. 화면 (`frontend/src`)

- **층 번호를 글로 만드는 곳: 38 파일 · 약 120 곳**(많은 순 — `baro/terms.ts` 15 · `views/roll/RollFpRun.tsx` 13 · `LayerHeatmaps` 8 · `AnimWindow` 8 · `BarView` · `bar/Panels` · `LayerProfiles` · `ChainPanel` 6 · …). **층의 이름을 짓는 함수는 없음** — 모두 제자리에서 `${k}층`.
- "처음 20 층"을 값으로: `lib/viewSettings.ts:11` `DATUM_N = 20` · `RollFpRun` 의 "Datum 1~20층" 이어 보기 · `baro/terms.ts:128` — 서버가 안의 번호를 주면 그대로 맞음(보이는 글만 +n).
- 층 수: `n_layers` · `ref_layers` · `layer_mismatch` · `max_layer` · `ng_consumed` — `api.ts` 와 롤 화면 · 카드 · 매트릭스 · 탐색기(`baro/tree.ts`).
- 2판에 이미 옮긴 창 넷(FP 차트 · FP 연속 차트 · 카드 셋 · 롤 매트릭스) 모두 층 번호를 보임 → 받는 곳 뒤 "보이는 번호 +n"이 함께 듦(노트 7장의 0.5 ~ 1 일).

### 1-5. 시험 · 시험 자료

| 곳 | 못 박은 것 | 안 1 |
|---|---|---|
| `tests/test_engine_fingerprint.py:13` | 엔진 지문(`barshape/*.py` · `*.json` · `formats/*` — **`dbsource/` 는 밖**) | `dbcheck.py` · `cause.py` 를 고치면 바뀜(B3 · B5) |
| `tests/test_db_normalize.py:103-105, 153-175` | `short_of_total` 둘 · 손으로 만든 틀(열 없음) | n = 0 이면 0 · 새 경우 더함 |
| `tests/test_dataset.py:74-80` · `test_db_seed.py:56, 64` · `test_margin` · `test_parity` · `test_fprun_parity` | `ref_layers == 100` · `% 2` · 1 … n 층 | 0 |
| `tests/test_db_schema.py:16-18` | 예시 yaml = schema | 다시 만듦 |
| `scripts/seed_mssql.py` | 열 = `schema.insert_columns()`(`:71`) · 행은 `r.get(c)` → **새 열은 NULL = n 0 — 깨지지 않음** · TOTAL 120 · 다시 시작 · 짧은 bar · 현장의 마진(`:131-147` `LAYER_NO <= 20`) | 더미 bar 를 넣을 때 현장 마진 셈도 고침 |
| `scripts/gen_synthetic.py` | 파일 bar(DB 길 아님) | 0 |

## 2. 안 1 로 갈 때

**고칠 곳과 어림**

| 조각 | 줄 |
|---|---|
| `schema.py` +1 열 · 예시 yaml +1 | 2 |
| 고를 수 있는 열(B1) — `sites.py` · `query.py` 에 "없으면 NULL" | 15 ~ 30(또는 현장이 `sites.yaml` 의 `columns:` 로 켬 = 0) |
| `normalize.py` — bar 의 n(값이 있는 행의 가장 큰 값, 없으면 0) · **모든 다시 시작 조각에서** `layer_no ≤ n` 가림 · 홀짝은 그 앞 · `layer −= n` · `cam_off_layers` · `total_layer −= n` · `src["dummy"]` · 보고의 수 | 25 ~ 40 |
| `dbcheck.py` 의 글 · "ADDITIONAL_DATUM 열: 있음 / 없음" | 약 5(B3) |
| 시험 | 40 ~ 80 |
| **받는 곳 합** | **45 ~ 75 + 시험** |

- **계산하는 파일이 0 줄로 남는가**: 예 — `reference` · `margin` · `pipeline` · `segments` · `rolls` · `indices` · `nominal` · `pooling`. 남는 둘: `dbcheck.py`(B3 — 받는 곳이지만 `barshape/` 바로 아래라 지문 안) · `cause.py:233`(B5 — 글).
- **더미 층을 실을 곳**

  | 안 | 엔진 줄 | 메모 |
  |---|---|---|
  | **가. bar 의 `src["dummy"] = { n, total_layer_orig, 처음 · 끝 시각, 원래 번호, (켜면) n 행의 FP }`** | **0** | **권함.** `src` 는 `segments.parquet` 의 JSON 열로 그대로 감(`dataset.py:83` · `segments.py:113`) → 서버 · 화면까지 |
  | 나. 원래 행만 | 0 | `db_rows.parquet` 에 이미 모든 행(더미 포함 · 원래 번호)이 있음 — "더미 층 보임"의 그림에 씀(느림 · 게으르게) |
  | 다. 층의 표에 열 · 행 | 고침 | `EXTRA_LAYER_COLUMNS` · `rebuild_segments` 가 모든 행을 제품 층으로 읽음 — 안 됨 |
  | 라. 따로 표 | 고침 | `dataset.TABLES` · 저장 · 읽기 |

- **데이터 세트의 판**: `dataset.json` 의 `schema_version = 3`(`dataset.py:991`) · 열 때 `engine_key` 가 바뀌면 **저장된 층에서만** 다시 셈(`refresh` — `normalize` 를 다시 돌지 않음).
- **옛 데이터 세트를 그대로 여는가**: 예 — 원래 번호 그대로(n 이 0 인 것과 같음). 단 **11/25 뒤의 행을 rc8 · rc1 로 받은 데이터 세트도 가르지 않은 채** 남음 → DB 에서 다시 받아야 갈림. 그것을 알리는 꼴은 이미 있음(`needs_reload` — `dataset.py:212-217`) · 쓰려면 `dataset.py` 를 고침(지문).

## 3. 층의 이름을 짓는 곳 — 하나로 모을 수 있나

- 지금: 화면 약 120 곳(38 파일) + 서버의 문장 약 15 곳(위 1-3) + 엔진 1 곳(`cause.py:233`) + `dbcheck` 2 곳. 함수는 없음.
- 모으는 꼴(권함): 화면 `lib/layerName.ts` 하나 — `layerName(k, bar)` = `(k + bar.dummy) + '층'`(n = 0 이면 지금과 글자 하나 다르지 않음) · 축 · 툴팁 · 표 · 내보내기가 그것만 씀 · 서버 `app/layer_name.py` 하나(문장 · 내보내기). bar 의 n 은 서버가 답마다 실어 줌(지금 `src` 는 일부만 — `main.py:280`).
- 한 번에 다 옮기지 않음: 받는 곳 + 이름 함수 + **이미 옮긴 창 넷과 서버의 문장**을 먼저 · 나머지는 그 창을 옮기는 걸음 안에서(노트 7장). 옛 틀(rc8 의 화면)은 고치지 않음 → **옛 틀에서는 n ≥ 1 인 bar 의 층 번호가 안의 번호로 보임** — 정해 주십시오(물음 Q7).

## 4. 막히는 곳 · 다른 안

| # | 무엇 | 안 1 안에서의 길 |
|---|---|---|
| **B1** | 열이 없는 DB(rc8 때 · 다른 현장 · 시험용 DB)에서 SELECT 가 깨짐 | "없으면 NULL"의 고를 수 있는 열(15 ~ 30 줄) — 또는 `dbcheck` 가 열을 보고 현장 설정에 켬 |
| **B2** | `TOTAL_LAYER` 를 받은 뒤 두 곳이 견줌(`segments.py:93-97` 미완 · `rolls.py:181-186` 층수 불일치 — 풀링에서 뺌). 그대로 두면 **n ≥ 1 인 bar 가 모두 NG "미완"** | 받는 곳이 `TOTAL − n` 을 실음(원래 값은 `src.dummy`). **데이터의 물음 Q6**: `TOTAL_LAYER` 에 더미가 들었나 |
| **B3** | `dbcheck.py` 는 `barshape/` 바로 아래 → 고치면 엔진 지문이 바뀌어 **현장의 모든 데이터 세트가 다음에 열 때 다시 셈** | 글을 줄여 한 번 받아들이거나 · 더미의 말은 `dbsource` 쪽의 함수가 만들고 `dbcheck` 는 부르기만(그래도 한 줄은 고침) |
| **B4** | 옛 데이터 세트는 갈리지 않음 · 옛 데이터 세트에 새 행을 붙이면 held 행(n 열 없음)과 섞임 → bar 의 n 은 "값이 있는 행의 가장 큰 값"으로 · `content_hash` 가 바뀌어 같은 bar 를 "고쳐짐"으로 갈아 끼움 | 데이터 세트의 판을 올려 "다시 받기"를 권하는 한 줄(`needs_reload` 꼴 — `dataset.py`, 지문) — 또는 11/25 뒤를 다시 받으라는 안내만 |
| **B5** | `cause.py:233-234` 가 결론의 글에 "{layer}층"을 씀(저장됨) | 서버가 보일 때 그 글을 고쳐 씀(약 10 줄) — 또는 엔진 한 줄(지문) |
| 다시 시작 | 더미만 든 다시 시작 조각이 사라져 그 NG 조각을 잃음 | 가림을 **모든 조각에** · 더미만 든 조각은 `src.dummy` 에 적음 |
| 홀짝 | (앞서 걱정한 것) n 이 홀수면 안의 번호의 홀짝이 뒤집힘 | **막히지 않음** — 홀짝은 받는 곳에서 원래 번호(또는 LAYER_NAME)로 정해 `odd` 로 실리고, 엔진 · 서버는 모두 그것을 씀. `%2` 로 되돌아가는 것은 `odd` 가 없거나 NaN 일 때뿐(`dataset.py:224` · `reference.py:60` · `nominal.py:90` · `indices.py:198, 663` · `pooling.py:39` · `matrix.py:438` · `store.py:506` · `refgrade.py:101`) → **`odd` 가 NaN 이 되지 않음을 시험으로**. 늘 `%2` 인 것: `pooling.py:43`(아무 bar 도 덮지 않은 격자 점) · `inspect.py`(파일 CLI) |
| 시각 · 높이 | bar 의 시작 시각이 제품 첫 층의 것이 됨(롤의 간격 · 매트릭스 시간축이 조금 옮겨짐) · 피치 × 층 = 제품 첫 층부터의 높이 | 그대로 둠(제품 층의 시작) — 누적 층 · m 에는 n 을 더함(매트릭스) |
| 현장의 MARGIN · GRADE | 현장이 n+1 층부터 다시 세는지 모름 → 맞춤의 몫이 떨어질 수 있음 | 12 월 데이터로 봄(`docs/v070_review/tools/field_additional_datum.py`) |

**다른 안**: 안 2(번호 그대로 · "처음 20 층"마다 n 을 더함)는 계산하는 파일 열 곳 남짓 — 노트대로 권하지 않음. 막는 것이 없어 대신할 안이 필요하지 않음.

## 5. 문의 안

1. **n 이 없을 때 글자 하나 다르지 않음**: 엔진 지문 그대로(B3 · B5 를 엔진 밖에서 하면) · 시험용 DB(열 NULL) · 합성 데이터에서 데이터 세트를 새로 받아 **층의 표 · bar 의 지수 · 판정의 지문이 앞과 같음**(새 스크립트 — 표를 줄마다 견줌) · `same_check` 넷(FP 연속 · FP 차트 · 카드 · 매트릭스)이 rc8 과 그대로.
2. **n ≥ 1 = "더미를 손으로 뺀 자료의 값"**: 시험용 DB 에 더미 bar(n = 0 · 2 · 5 — 한 롤 안에 섞임 · 홀수 n 하나 · 다시 시작이 든 것 하나) → v0.7 이 받은 값 ↔ 같은 행에서 처음 n 행을 지우고 번호를 n 만큼 당긴 자료를 **n 없이** 받은 값(지수 · 마진 · 등급 · Datum · 사건)이 같음. rc8 과의 견줌은 n = 0 인 자료로만(A-8).
3. **되돌려 봄**: 받는 곳의 가름을 빼면 2 가 짐 · 홀짝을 번호를 고친 뒤로 옮기면 홀수 n 의 bar 가 짐 · `TOTAL − n` 을 빼면 "미완"이 생겨 짐.
4. 열이 없는 DB(B1) · 옛 데이터 세트를 그대로 엶 · `odd` NaN 0.

## 6. 사용자께 물음 (노트 6장 Q1 ~ Q5 에 더함)

| # | 물음 | 답이 없으면 |
|---|---|---|
| **Q6** | `TOTAL_LAYER` 에 더미 n 층이 **들어 있는가**(노트 A-3 은 "들어 있음") — 노트의 SQL ② 의 `total_layer` 와 `last_layer` 로 보임 | 들었다고 보고 `TOTAL − n` |
| **Q7** | 옛 틀(rc8 의 화면)에서 n ≥ 1 인 bar 의 층 번호를 고칠지 — 고치지 않으면 옛 틀은 **안의 번호**(제품 첫 층 = 1층)로 보임 | 옛 틀은 고치지 않고 bar 의 머리에 "더미 n 층"만 — 정해 주시면 따름 |
| **Q8** | 11/25 뒤의 행을 이미 받은 데이터 세트(rc8 · rc1)를 어떻게 — 다시 받기를 권하는 한 줄을 둘지(`dataset.py` — 엔진 지문 한 번) | 안내만(글) |

## 7. 차례 (검토 S5-4c §3 그대로)

이 한 장 → 검토 → Q1 ~ Q8 의 답 → **3-가 를 받은 바로 뒤 · 3-나 앞**: 받는 곳 + 층의 이름 + 시험 자료(어림 1 일 — 위의 45 ~ 75 줄 + 시험 + 이름 함수) → 이미 옮긴 창 넷의 표시 · 옵션(0.5 ~ 1 일). rc1(11/26)은 이 열을 읽지 않음 — `CHECK_rc1` 에 노트의 한 줄.

(조사의 바탕: 엔진 · 서버는 줄마다 읽어 표로 — 홀짝 · `TOTAL_LAYER` 의 견줌 · 지문의 범위 · SELECT · `cause.py` 의 글은 다시 열어 확인함.)
