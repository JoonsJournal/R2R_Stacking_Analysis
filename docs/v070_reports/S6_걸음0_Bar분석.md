# 6단계 — 걸음 0 (Bar 분석) · 초안 · 11/27 22:03 · 코드 0 줄

근거: `V070_PLAN2` 6단계 줄(3D 보기 · 층 성분 · 형상 지수 · 층 상세 · 요인 폭포 · FP 창 · 상면 겹침 · 결론 · 롤 분석과 오가는 길) · `REVIEW_S5_36` §3 ① · `G5_표.md` R5(창마다 걸음 4 에 어둡게 · 걸음 7 앞에 겹친 조작의 표) · **U-140**(`NOTE_1127_bar_조사` 5.5) · `NOTE_1126_홀짝_갈라짐` 4 · `NOTE_1127` §5.4 ③. 검토자의 사전 검토는 G5 뒤 이 초안 위에서.

## 1. 받는 꼴 — rc8 의 Bar 화면(`views/BarView.tsx` 777 줄)에서 창 여덟로

| 창 | rc8 파일(줄) | 상태(useState) | 옛 store(useUI)에서 읽는 것 | 서버의 물음 |
|---|---|---|---|---|
| 3D 보기 | `bar/Bar3D.tsx`(651) + `ViewTools`(234) · `ScaleControl`(45) · `LayerControl`(76) · `EventRail`(217) | 3 · 5 · 2 · 2 · 3 | axesMode · focusCam · fpMode · fpOff · gfx · hiddenDash · hoverLayer · layerRange · exaggeration · zScale · sectionMode · selectedLayer · preset · rail* | (BarView 의 `api.bar` 답) |
| 층 성분 | `bar/LayerProfiles.tsx`(429) | 6 | coord · focusCol · hoverLayer · layerRange · ma · sectionMode · selectedLayer | (같음) |
| 형상 지수 | `Panels.IndexCards` · `DetailIndices` · `IndexStory`(49) · `TrendTable`(53) | 0 | storyIndex · selSeg | `api.story` |
| 층 상세 | `Panels.LayerDetail`(+ CamTable · MarginTable) · `LayerSplit`(67) · `ParityDiff` | 0 | selectedLayer · playLayer · coord · offMode | (같음) |
| 요인 폭포 | `bar/CausePanel.tsx`(292) | 5 | focusCam · focusCol · whatIf | `api.marginCause` · `api.whatIf` |
| FP 창 | `bar/FpWindow.tsx`(338) · `FpAll`(109) · `FpChart`(280) · `FpDetached`(52) | 11 · 5 · 3 · 2 | fpDock* · fpOpen · fpPlace | `api.fpSeries` · `api.camSegments` — **4단계의 2판 'FP 차트'(fpchart)가 이미 있음**: 남은 것은 FP 모두(FpAll — 카메라 여섯을 한 장에)와 FP 창의 자리(dock) |
| 상면 겹침 | `bar/OverlapView.tsx`(64) | 2 | selectedLayer | `api.overlap` |
| 결론 | `bar/ConclusionLine.tsx`(89) · `ChainPanel`(155) | 3 · 0 | explain · selSeg · storyIndex | `api.conclusion` · `api.chain` |

**롤 분석과 다른 점 — 가장 큰 것**: 롤 화면의 부품은 거의 제 상태 · 세션 열쇠를 썼으나, Bar 화면은 **옛 store(`useUI`)의 값을 부품끼리 나눠 씀**(selectedLayer · layerRange · coord · focusCam · hoverLayer …). 2판에서는 이 값마다 **누구의 것**을 먼저 정해야 함(ARCH_05 6.2 R1):

| 값 | 기본안 |
|---|---|
| selectedLayer · hoverLayer · playLayer | 묶음의 고름 · 가리킴(지금 bar 의 층 — FP 연속 차트 · 애니메이션과 같은 열쇠) |
| layerRange | 묶음의 확대(층 축) |
| coord · focusCam · focusCol · sectionMode · ma | 창의 옵션(값 종류처럼) |
| exaggeration · zScale · gfx · preset · axesMode · hiddenDash | 3D 보기 종류의 옵션 |
| fpDock* · fpOpen · fpPlace | 2판에서는 쓰지 않음(창 · 작업판이 자리) |
| storyIndex · selSeg · explain | 창의 것(형상 지수 · 결론) |

→ `WinView` 에 묶음의 층(selectedLayer · layerRange)을 더함 · 나머지는 `useWinOpt` 로(롤 분석에서 쓴 꼴 그대로). 옛 store 를 바로 읽는 곳은 `useWinView` 처럼 **문맥을 바로 읽어 옛 틀이 아무것도 더 듣지 않게**(rc6_anim #24 의 교훈).

## 2. 겹친 조작의 표(R5 — 걸음 7 앞에 · 초안)

| 창 | rc8 의 조작(그 창 안의 단추 · 고름) | 2판에서 |
|---|---|---|
| 3D 보기 | ViewTools(보기 미리 정함 · FP 표시 · 칩) · ScaleControl(배율 · Z) · LayerControl(층 범위 · 단면) · 레일 옵션 · 홀짝 고름 · 값 종류 · 기준 고름 · 범위 고름 · 기본 저장 | 도구 줄(값 종류 · 홀짝 · 미리 정함 · 배율) · 상세(나머지) · 층 범위는 묶음의 확대 · 기본 저장은 틀의 것 |
| 층 성분 | 좌표(coord) · 이동 평균(MaInput) · 단면 | 도구 줄(좌표) · 상세(이동 평균) |
| 형상 지수 | 이야기(story)의 지수 고름 · 구간 표 접기 | 창의 옵션 · 접기는 그대로 |
| 층 상세 | 좌표 · 끔 표시(offMode) | 창의 옵션 |
| 요인 폭포 | 카메라 · 열 고름 · 만약(what-if) | 창의 옵션 · 만약은 명령 |
| FP 창 | 자리(dock 접기 · 높이 · 옆 · 탭) · 열기 | 쓰지 않음(창의 자리 = 작업판) |
| 결론 | 설명 펼침 | 그대로(접기) |

(걸음 7 에서 창마다 다시 — 사진으로 확인)

## 3. U-140 · 현장의 수 — 화면 쪽에서(엔진 0 줄)

| 것 | 꼴 | 어디서 |
|---|---|---|
| 형상 기준 | **같은 설비 x 모델의 보통 값 대비**(그 묶음의 가운데 + k x 흩어짐)를 기본 · **깨끗한 bar 의 백분위**를 함께 | `backend/app` 의 새 물음(설비 x 모델마다 지수의 분포 — 데이터 세트마다 한 번 셈해 둠 · `bar_features` 에서) · 엔진(`barshape`) 0 줄 |
| 라벨 | 'mixed' 대신 **가장 큰 종류 하나나 둘**(그 묶음 대비의 크기 순) | 화면 · app |
| 홀짝 | 판정은 **'엇갈림 변동'**(그 설비 x 모델의 보통 엇갈림 대비) · 레시피(AB_STACK) 대비는 판정에 쓰지 않음(7단계 설비 분석에 값으로) | 화면 · app |
| 더미 섞임 | 휨 · S 자 · 지그재그 · envelope · bsi 를 보일 때, 더미를 가르지 않은(기록 없음 · 추정 못 함) bar 에는 **"더미 섞임 가능"** 한 줄 | 기본: 붙임(NOTE_1127 §5.4 ③) |
| 홀짝 갈라짐 | bar 머리에 "홀짝 층이 G µm 갈라져 있음 — x N 위에서는 두 덩어리" (갈라짐 > 진짜 편차일 때) · 3D 보기의 옵션 **"홀짝의 갈라짐 빼고 보기"**(그림만) · 자동 맞춤은 갈라짐을 뺀 편차로 | NOTE_1126 §4 — 3D 보기 창 |

### 현장의 수로 정할 것(11/30 의 Bar 조사 · `field_bar_survey_result.txt` 로 채움)

| 칸 | 정할 것 | 조사의 절 | 값 |
|---|---|---|---|
| 기준의 k · 백분위 | 보통 값 대비의 k(예: 2) · '약함 / 뚜렷함'의 백분위(예: 75 / 90) | B1 | (11/30) |
| 라벨의 몫 | 하나만 / 둘까지 보일 때의 몫 | B2 | (11/30) |
| 이벤트의 표시 | bar 하나에 수백 개 — 다 찍을지 묶을지 · 목록의 기본 정렬 · '이벤트 수'로 부를 것(이벤트 표 / `n_events`) | E1 · E3 | (11/30) |
| 3D 자동 맞춤 | 최대 / 99 % · 배율 슬라이더의 눈금 | L1 | (11/30) |
| 이동 평균의 폭 · 세로 범위 | 신호마다 잡음 σ | L2 | (11/30) |
| 마진 차트 | 기본 범위 · '계단형 / 꾸준히' | M1 | (11/30) |
| 요인 폭포 | 막대 수(위 몇 + 그 밖) · 음수 요인 | M3 | (11/30) |
| 견줄 상대 | 같은 롤의 앞 bar / 롤 평균 / 설비 평균 | V1 | (11/30) |
| 함께 보일 지수 | 순위 상관이 큰 것끼리 · 마진과 이어진 것을 앞에 | V2 | (11/30) |

## 4. 걸음(어림)

| 걸음 | 무엇 | 어림 |
|---|---|---|
| 0 | 이 초안 → 사전 검토(G5 뒤) | — |
| 1 | 값의 몫(§1 의 표) · `WinView` 에 묶음의 층 · 옵션 표(창 여덟) · 시험 | 0.5 일 |
| 2 | U-140 의 물음(설비 x 모델의 분포 — app) · 시험(따로 셈한 값과 같음) | 0.5 일 |
| 3 ~ | 창마다 롤 분석의 걸음 그대로: 몸 → **걸음 4 에 어둡게 사진 · dark_canvas_check** → 툴팁 · 퀵 메뉴 · 두 번 클릭 → **걸음 7 겹친 조작의 표** → 글 열쇠 → 같은 숫자의 문 → 켬 | 창마다 0.5 ~ 1.5 일 — 3D 보기가 가장 큼(1.5) |
| 끝 | 롤 분석 ↔ Bar 분석을 오가는 길 · G6 의 표 · R6(3D 창 여럿을 여기서 할지 9단계에서 할지) | 0.5 일 |

어림 합 6 ~ 8 일. 차례의 기본안: **형상 지수 → 층 상세 → 결론 → 요인 폭포 → 층 성분 → 상면 겹침 → FP 창(모두) → 3D 보기**(작은 것부터 · 3D 는 값의 몫이 굳은 뒤).

## 5. 여쭐 것(답이 없으면 기본)

1. 차례 — 기본: §4 의 차례(작은 것부터 · 3D 끝). 다른 안: 3D 먼저(사용자가 가장 많이 봄).
2. 옛 store 값의 몫(§1 의 표) — 기본: 표 그대로.
3. U-140 의 k · 백분위 — 기본: 11/30 의 조사 뒤 사용자께서 정하심(그 전에는 '보통 값 대비 · 백분위' 를 수로만 보이고 판정 말은 붙이지 않음).
4. FP 창 — 기본: 2판 'FP 차트'를 그대로 쓰고 'FP 모두'(카메라 여섯)만 새 창.

## 층: 번호인가 자리인가 (검토 S6-3 §4 — 2026-11-28 훑음)

묶음의 고름(`Selection.layer` · `Pointer.layer`)은 **층 번호**. 창마다:

| 창 | 받는 것 · 주는 것 | 어디서 바꾸나 |
|---|---|---|
| FP 창(`baro/fpchartBody.tsx`) | rc8 의 selectedLayer = 자리 | 경계에서 바꿈: 74 `li.indexOf(sel.layer)` · 104 `li[i]` |
| FP 연속 차트(`baro/fprunLink.ts`) | 번호 그대로 | — (bar3d_check 이 번호 → 서버의 층 목록 자리로 맞음을 봄) |
| 층 히트맵(`views/roll/LayerHeatmaps.tsx`) | 번호 — 격자 줄 `g.rows` 가 번호 · 값 · `t_min` 은 엔진이 번호 − 1 로 놓은 배열(`api.ts` 240) | — (507 `choose({ layer: g.rows[...] })`) |
| 애니메이션(`views/roll/AnimWindow.tsx`) | 번호 — `d.bars[b].layer[k]` 를 보냄 · 받으면 `layer.indexOf` | — |
| 롤 매트릭스(`baro/matrixBody.tsx`) | 층 없음(`layer: null`) | — |
| 3D · 층 상세(`baro/barShared.ts`) | rc8 의 selectedLayer = 자리 | host: `layer_idx.indexOf` (`f1395cc` · `791bcf9`) |

| 설명 사슬(`views/bar/ChainPanel.tsx` · 결론 창) | `explain.layer` = 번호(EventRail 이 `yOf(layer)` 의 번호로 놓음) · `selSeg.k0 · k1` = 번호(`chooseSeg` 가 엔진 구간의 층 번호를 그대로 — 자리로 바꾸는 것은 `layerRange` 뿐) | — (번호 그대로 · 2026-11-28 확인) |

**섞인 곳: 0** — 코드 고침 0 · rc3 에 실리는 옛 틀 파일 바뀜 없음.

## 걸음 12 에 할 것 — 2판 창에서 드러난 rc8 의 꼴 (모아 둠 · 2026-11-28)

rc8 의 부품을 그대로 쓰는 창에서 사진으로 본 것. 옛 틀도 같은 꼴(부품이 같음) — 걸음 12(글을 고정 px 로 · 겹침을 풂)에서 2판 창의 것만 고침.

| 창 | 본 것 | 근거 |
|---|---|---|
| 층 상세 | 층 그림의 글이 서로 겹침 · 왼쪽 'FP1 TL' 잘림 · 아래 범례 줄이 'BL' 글 위 | `BL_barlayer_layer_d1920.png` · S6-3 §5 |
| 요인 폭포 | 막대 위 '−3.4 %p' 글이 막대와 겹침 | `BW_barcause_d1920.png` · S6-4 §4 |
| 요인 폭포 | 만약 분석의 '초기 (Datum offset)' 둘 — 갈래(group_datum)와 그 유일한 요인(f_datum)이 같은 이름(서버의 답이 그러함 · rc8 도 같음) → 갈래에 요인이 하나뿐이면 하나만 | S6-4 §4 |
| 결론 · 층 상세 | 더미가 있는 bar 의 층 이름: 결론의 글은 U-133 의 설비 번호 · 창 제목은 제품 층 번호 → 창 제목도 U-133 의 이름으로 | S6-4 §3 ③ |

| 층 성분 | 회색 띠(Datum 의 층 1 ~ 20)가 무엇인지 화면에 없음 → 띠 옆에 'Datum 1 ~ 20' 한 줄 | S6-5 §2 |
| 상면 겹침 | 그림 220 px 고정 → 창의 짧은 변에 맞춤(viewBox 그대로 · 글은 고정 px) | S6-5 §4 ① |
| 상면 겹침 | '편차 × 0.4'(1 아래 — 줄여 그림 · 겹침의 뜻과 거꾸로) → 2판 창은 1 아래면 1(rc8 의 셈 그대로) | S6-5 §4 ② |
| 상면 겹침 | 글 줄의 층 번호(18, 49, …)도 누르면 묶음의 층 | S6-5 §4 |
| FP 모두 | rc8 FpChart 의 가리킴 글(마우스 움직임)과 누름(차트 nav 의 단위)이 0 ~ 3 층 다르게 반올림 — **겉모양이 아니라 맞음의 문제**(말한 층 ≠ 고른 층) → 둘이 같은 함수로 반올림(옛 틀에도 같은 줄이면 rc4 에 함께 · rc3 에는 넣지 않음) | barfpall_check 주석 · S6-6 §4 |
| FP 모두 | 열 제목에 자리 이름: 'FP1 ↗' → 'FP1 · TL ↗'(차례가 1 · 3 · 4 · 2 — 번호 순이 아님) | S6-6 §4 ① |
| FP 모두 | 칸마다 x 눈금이 다름 — '전체 범위'가 같은 눈금인지 확인 · 아니면 '같은 눈금' 토글을 물음으로(기본: rc8 그대로 칸마다 · 토글은 v0.7.1 도 됨) | S6-6 §4 ② |
| FP 모두 | '층' 글이 '600' 눈금과 겹침(칸마다 왼쪽 위) | S6-6 §4 ③ |
| FP 모두 · 층 성분 | 아래 회색 띠(Datum 층 1 ~ 20)의 '띠 이름' 한 줄 — 두 창이 하나의 말로 | S6-6 §4 ④ · S6-5 §2 |
| 3D | 아래 'CD' 글이 판 모서리에 겹침 | S6-7 §3 |
| 3D | 눈금 막대 '20 µm' 가 편차(× 배율 뒤)인지 크기인지 — 툴팁 한 줄 | S6-7 §3 |
| 3D | ④ 600 층의 흐림 — 층 판은 반투명이 아니라 불투명(meshStandard · flatShading). 빛 없는 재질(meshBasic)은 깊이가 사라져 더 흐림(`B4_3d_unlit_d1920.png`) → 재질은 그대로(`B4_3d_lit_d1920.png`) · 흐림은 옅은 발산 색(대부분의 층이 ±1 µm 의 가운데 근처) 탓 → 어둡게에서 색의 채도를 한 단 올릴지 물음(기본: 걸음 12 에 어둡게 팔레트 한 단) | S6-2 §3 ④ |

**S6-4 §5 (층 성분의 회색 띠)**: 그 띠는 고른 층이 아니라 **Datum 의 층(1 ~ 20)** — rc8 F5 의 꼴(`LayerProfiles.tsx` 108 `datumBand` — Datum 을 t_x · t_y 로 셈하므로 그 두 칸에만). 고른 층의 줄은 다섯 칸 모두(barprof_check 가 칸마다 머리의 'N층'을 봄). 고칠 것 없음.
