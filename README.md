# R2R_Stacking_Analysis

R2R MLCC 적층 설비의 피듀셜 마크 4점 좌표(카메라별 상대좌표, 9컬럼 CSV)로 bar 의 3D 형상을 **변위 기반**으로 재구성·정량화하는 Web 분석 시스템 — Phase 1 MVP.
설계: [`docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.3.md`](docs/R2R_MLCC_Stacking_Bar_Analysis_Design_v0.3.md) · 지수 정의: [`docs/D2_shape_index_spec.md`](docs/D2_shape_index_spec.md)

> **⚠ 임계값 기준**: 현재 임계값은 **합성 잡음 σ = 1.5 µm, 레버 암 a = b = 5 mm** (600층) 기준이며 **실데이터 투입 시 재보정 필요**. 해당 값: 라벨 실무 하한(tilt 2.5 µm/100층, bow 1.5 µm, twist 0.25 µrad/층, zigzag 1 µm, periodic 1.5 µm), 마크 오검출 LOO 15 µm, epoch 계단 50 µm, 리본 주의/경고 한계 — `backend/barshape/thresholds.json`, `frontend/src/config/thresholds.json`. 통계적 판정 기준(|t|>3 / 2, Wald χ²(2), HAC)은 잡음 수준에 자동 적응하지만, 단일 bar 검출 한계(호리병 ~44 ppm)는 σ/a 에 비례해 달라진다. 근거: [D2](docs/D2_shape_index_spec.md) 4절.

## 실행

필요: [uv](https://docs.astral.sh/uv/) (Python 3.12 자동 설치), Node 18+.

```bash
make install   # backend uv sync + frontend npm install
make gen       # 합성 CSV 240개 → data/raw/, meta → data/meta/
make api       # FastAPI  http://localhost:8000  (최초 기동 시 지수 계산 ~5 s, 이후 parquet 캐시)
make web       # Vite     http://localhost:5173  (/api → :8000 프록시)
make test      # pytest (생성기·지수 엔진·API)
make build     # 프론트 프로덕션 빌드
```

브라우저에서 (bar 번호는 seed 20261029 의 현재값 — 기준은 `data/meta/synthetic_manifest.json` 의 `acceptance_bars`, `epoch_jumps`, `waist_episodes`):
- **② Bar 3D** `http://localhost:5173/bar/EQ03/44` — 합성 정답 tilt(15 µm/100층, 35°) + waist(−45 ppm).
- **③ 롤 뷰** `http://localhost:5173/roll/EQ03` — bar 31 의 epoch 경계(카메라 재조정) 표시.

`data/raw/` 에 실제 CSV(`EQnn_BARnnnn.csv`)를 넣고 `POST /datasets/scan?force=true` 하면 재계산된다.

## 스크린샷

**② Bar 3D 뷰 — EQ03 › Bar 44** (가상 복원 ×200, 색 = 배율 s̄ 31층 이동평균: 중간층 파란 띠 = 호리병. 지수 카드 = 값 ± 95% CI (HAC), 확정 |t|>3 은 색·유의하지 않으면 회색(Bow), 약한 신호 2<|t|≤3 은 빗금)
![Bar 3D](docs/screenshots/01_bar3d_EQ03_BAR0044.jpg)

**③ 롤 뷰 — EQ03 리본·풀링 추세** (지수 = Scale-profile: 타일 색은 확정만 반영, ○ = 약한 신호. ▼ EQ03-E1 = bar 31 epoch 경계. 풀링 추세 = 연속 10 bar 평균 프로파일의 waist 진폭과 95% CI — bar 46–55 의 20–30 ppm 호리병 에피소드는 단일 bar 로는 0/10 확정, 풀링하면 −16.5 ppm, t=−3.8 로 확정 ●)
![Roll ribbon and pooled trend](docs/screenshots/02_roll_ribbon_pooled_EQ03.jpg)

**③ 롤 뷰 — 층×bar 히트맵·small multiples** (bar #3·#31·#44 미니 3D)
![Heatmap and small multiples](docs/screenshots/03_roll_heatmap_small_multiples.jpg)

## 구성

```
backend/barshape/   순수 분석 엔진 (io, reference, decompose, indices, pooling, pipeline, thresholds.json)
backend/app/        FastAPI (GET /equipments, /equipments/{eq}/bars, /bars/{eq}/{bar}, /equipments/{eq}/ribbon, /equipments/{eq}/heatmap, /equipments/{eq}/pooled, POST /datasets/scan)
backend/tests/      정답 복원·reference 불변성·이상치·epoch·API 테스트
frontend/src/       React 18 + r3f + Recharts + Zustand (② BarView, ③ RollView, ①④⑤⑥ 자리표시)
scripts/gen_synthetic.py   FP = C + B + L + ε 합성 데이터 생성기 (seed → data/meta/synthetic_manifest.json)
data/meta/          pattern_nominal.json ([확인필요] 자리표시자), roll_map.csv, maintenance.csv, synthetic_manifest.json
```

## 알려진 한계 (MVP)
- 설계 상수(a=b=5000 µm, 마크↔모서리, 카메라 축, 층 피치 10 mm)는 전부 자리표시자 — 설계서 10장 질문.
- waist/barrel(±20~50 ppm)은 층 잡음(σ=1.5 µm → 층별 s ~106 ppm) 대비 작아 3D 형태로는 거의 안 보인다. 단일 bar 확정 한계는 ~44 ppm(|t|>3, HAC) — 그 아래는 ③ 풀링 추세로 본다(D2 4·5a절).
- BSI 는 가중합 (TODO: Mahalanobis BSI-M). 애니메이션 중 누적 지수는 프론트 근사식.
- 웹 길이 축(m)은 롤 길이·인덱스 피치 확보 후.
