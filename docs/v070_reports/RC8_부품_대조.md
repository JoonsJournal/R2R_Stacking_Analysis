# rc8 부품 대조 — 옛 틀의 보이는 · 누르는 부품이 2판의 어디에 있나 (2026-12-01 · 초안 — 구현자가 다시 봄)

**무엇**: 옛 틀(rc8 화면 — `frontend/src/views/**`)의 Bar · 롤 · 설비 · 원인 화면에서 사용자가 보거나 누르는 부품을 하나씩 들고, 2판(`baro/kinds.tsx` 의 창 종류 · `baro/*Body.tsx` · 그 `options` · `commands`)에서 그 부품이 **그대로 그려지는지 · 옵션/명령으로 옮겼는지 · 빠졌는지 · 일부러 뺐는지**를 적은 표. 현장 사용자가 Bar 화면에서 찾은 빠짐 여섯(CompPicker · ⟲ ⟳ · LayerControl · EventRail/RailOptions · TrendTable · IndexStory)과 같은 꼴의 빠짐을 다른 화면에서 먼저 찾는 것이 목적.

**어떻게 만들었나**: 화면 파일마다 `data-testid="…"` 와 JSX 부품 이름을 grep 으로 뽑고, 2판 쪽은 (1) 어느 Body 가 그 옛 부품을 import 하는지(`grep "from '../views"` — 안 하면 빠짐 후보), (2) 옛 부품 안에서 2판일 때 건너뛰는 조건(`V.hosted` · `hosted` · `given` · `inWindow` · `inFrame` · `chrome === 'frame'`(`own`) · `components/Shell.tsx:68` 의 창 안 `crumbs` 생략), (3) 그 종류의 `options` · `commands` 표, (4) 주석의 까닭(U-번호 · 검토 번호 · `baro/barStore.ts` 의 값 주인 표)을 읽어 정함. 줄 번호는 `/Users/dongjoonlee/r2r_v070/rc4wt/frontend/src` 기준(문서는 `docs/…`). 실행해 보지는 않음 — 코드 읽기만.

**판정 다섯**: **그대로** = 2판 창이 같은 부품을 그 부분을 끄지 않고 그림 · **옮김** = 옵션 · 도구 줄 명령 · 상세 창 · 틀(쪽 넘기기 · 상태 줄 · 툴팁 · 고름)로 감 · **빠짐** = 어느 2판 창도 그리지 않고 대신할 옵션/명령도 없음 · **일부러 뺌** = 코드 주석 · 값 주인 표가 까닭을 말함 · **모름** = 코드만으로 못 정함(무엇을 볼지 적음).

**뺀 것**: 시험용 숨은 표지(`bar-hover-layer` · `bar-sel-layer` 같은 `hidden` span) · 데이터 화면(`LoadView` · `DbLoad` · `RolltrendSummary` 등 — 이 표의 범위 밖) · 2판에만 있는 부품(원인의 증거의 표 · 어골도 · Sankey, 타임라인의 현상 표지 등).

## 0. 요약

| 화면 | 줄 | 그대로 | 옮김 | 빠짐 | 일부러 뺌 | 모름 |
|---|---|---|---|---|---|---|
| ④ Bar (`BarView.tsx` · `views/bar/*`) | 74 | 10 | 30 | 27 | 7 | 0 |
| ③ 롤 (`RollView.tsx` · `views/roll/*`) | 125 | 24 | 71 | 15 | 15 | 0 |
| ② 설비 (`timeline/*` — 타임라인 · 설비 비교) | 28 | 10 | 10 | 3 | 5 | 0 |
| ⑤ 원인 (`CauseView.tsx` · `views/cause/*`) | 17 | 13 | 0 | 0 | 4 | 0 |
| 합 | 244 | 57 | 111 | 45 | 31 | 0 |

(12/3 · rc5 #6 표 9: 모름 11 을 코드로 가림 — 아홉 줄은 위 표에(빠짐 6 · 옮김 3 · 그중 한 줄은 일부러 뺌 + 옮김 — 옮김으로 셈) · 설비 `reset-view` 는 12/1 되살림 → 옮김 · 원인 `cause-norolls-roll` 은 12/1 고침 → 그대로. 빠짐의 숫자는 표 1 ~ 7 로 되살린 것을 빼지 않은 값 — rc5 #6 표 `S9f_빠짐_나머지.md` 가 그 차례.)

(줄 수 = 표의 줄 — 자잘한 test id 는 한 줄에 묶었으므로 부품 수와 다름. 빠짐 목록(5장)은 같은 까닭의 줄을 한 항목으로 묶음.)

가장 큰 것: **Bar 의 3D 둘레**(층 고르기 · 단면 · 분석 띠 · 회전 · 맞춤 · 재생 속도 · 카메라별 선 · 층 툴팁 · 배지)와 **지수 칸**(카드 · 결론 · 추세 표)이 비었음. 롤은 대부분 옮겼으나 **FP 연속 차트의 구간 단추 다섯 · 겹쳐 보기 · 범례 · 요약 결론의 조각 링크 · 히트맵/Datum 의 전체 범위 단추** 등이 빠짐. 설비 타임라인은 **색 지수 고르기**가 창 안에서 사라짐.

## 1. ④ Bar 화면

옛 화면: `views/BarView.tsx`(본문 494–645) · `views/bar/*`. 2판 창: `bar3d` · `barprof` · `barindex` · `barlayer` · `barcause` · `barconcl` · `baroverlap` · `barfpall` · `fpchart`(kinds.tsx:110–264). 값의 주인 표: `baro/barStore.ts:15–53`.

| 옛 화면 · 부품(data-testid 또는 부품 이름) | 하는 일 | 2판의 어디 | 근거(file:line) |
|---|---|---|---|
| 머리줄 `bar-pos` · `bar-prev` · `bar-next` | 롤 안 이전 · 다음 bar, 몇 번째 | **옮김** — 틀의 쪽 넘기기 ‹ i / k ›(고른 bar 들 사이만; 롤 이웃으로는 안 감) | baro/bar3dBody.tsx:1–2 · baro/barStore.ts:51(barChain) |
| `bar-chain` | 고른 n 개 중 몇 번째 | **옮김** — 같은 쪽 넘기기 | baro/barStore.ts:51 |
| `bar-dummy` | 더미 층 알림 | **옮김** — 3D 창의 `dummy-note` 배지 | baro/bar3dBody.tsx:128–129 |
| PointerChip `bar-pointer-chip` · `bar-pointer-open` | 다른 창이 가리키는 bar · [열기] | **빠짐(작음 · 12/3 가림)** — 2판 Bar 창은 가리킴이 **제 bar** 일 때만 그림(`barShared` hoverNow: `ptr.uid === uid`) · 다른 bar 를 가리킬 때의 칩 · [열기] 없음 · 까닭 주석 없음 | views/BarView.tsx:468 · baro/barStore.ts:16 |
| `follow-windows` | 별도 창 따라가기 | **일부러 뺌** — 'the group does' | baro/barStore.ts:52 |
| `to-roll` | 롤 보기로 | **옮김** — 리본 넘기기 `go.roll` | baro/ribbon.ts:59 |
| ParitySelect(`bar-tools`) | 홀짝 | **옮김** — `bar3d` 옵션 `parity`(묶음) | baro/bar3dOptions.ts:24 |
| `ghost` | 다른 홀짝 흐리게 | **옮김** — `bar3d` 옵션 `ghost` | baro/bar3dOptions.ts:25 |
| RefSelect(좌표 표시) | 상대 · 보정값 · 둘 다 | **옮김** — `barprof` · `barlayer` 옵션 `coord`(3D 창에는 없음 — barStore.ts:27 은 bar3d 도 주인으로 적음) | baro/barprofOptions.ts:11 · baro/barlayerOptions.ts:11 |
| 색 select(색 = …) | 층 색의 값 | **옮김** — `bar3d` 옵션 `color` | baro/bar3dOptions.ts:16 |
| RangeSelect `bar-range` | 색 범위 | **옮김** — `bar3d` 옵션 `range`(상세) | baro/bar3dOptions.ts:21 |
| ViewHead `view-head` 제목 · 형상 이름 · 층 수 | bar 이름 · 형상 라벨 | **옮김(12/3 가림)** — 창 머리는 bar 이름 · 롤 · 설비 · 모델 · n/N, 형상 이름 · 층 수는 상세 창 '대상'(`barDetailParts.tsx` BarTargetPart 의 형상 · 층 줄) | views/BarView.tsx:514–515 |
| `face-chip` | 보는 면 · 방위 | **빠짐** — 3D 창은 `data-face` 만, 보이는 칩 없음 | baro/bar3dBody.tsx:117 · views/bar/ViewTools.tsx:31 |
| 미리 정한 보기(등각 · 앞 · 옆 · 위) | 카메라 방향 | **옮김** — `bar3d` 옵션 `preset`(도구 줄) | baro/bar3dOptions.ts:23 |
| `rot-ccw` · `rot-cw` ⟲ ⟳ | 90° 돌리기 | **빠짐** — Q · E 키만(창을 누른 때); 단추 · 명령 없음 | views/bar/ViewTools.tsx:41–42 · baro/bar3dBody.tsx:76–77 · baro/bar3dCommands.ts:8–13 |
| [맞춤] | 적층 상자에 다시 맞춤 | **되살림(패치 · 12/1)** — 명령 `bar3d.fit`(도구 줄 — rc8 의 `fitNonce`) | baro/bar3dCommands.ts · baro/bar3dBody.tsx |
| ▶ 적층 / ❚❚ | 층 재생 | **옮김** — 명령 `bar3d.play`(도구 줄 · 메뉴) | baro/bar3dCommands.ts:9 |
| ■ | 재생 멈추고 머리 지움 | **빠짐** — `bar3d.play` 다시 누름 = 멈춤만 | views/BarView.tsx:522 · baro/bar3dBody.tsx:48–49 |
| 재생 속도 select | 층/초 | **빠짐** — 값 주인 표는 bar3d 종류 옵션으로 정했으나 옵션 표에 없음 | baro/barStore.ts:20 · baro/bar3dOptions.ts:15–32 |
| '재생 N층' 배지 | 재생 머리의 층 | **빠짐** — 재생 머리는 묶음 가리킴으로만 감 | views/BarView.tsx:526 · baro/bar3dBody.tsx:62–69 |
| ConclusionStrip `concl-strip` · `concl-more/less` · ConclusionButton `concl-open` · `concl-pop` · `concl-frag` | 한 줄 결론 · 조각 | **옮김** — `barconcl` 창(조각 전부 · U-140 줄) | baro/barConclBody.tsx:77–98 |
| ContextBadges `ctx-position` · `ctx-pause` · `ctx-flag` | 롤 안 순서 · 정지 뒤 · 주의 표지 | **빠짐** — 2판 어디에도 없음 | views/BarView.tsx:515 · views/bar/ConclusionLine.tsx:12–22 |
| DisplayMenu `display-menu` — 원근 | 등각의 원근 | **옮김** — `perspective`(상세) | baro/bar3dOptions.ts:26 |
| DisplayMenu — 화질(고화질 · 경량) | 렌더 품질 | **옮김** — `gfx`(앱) | baro/bar3dOptions.ts:29 |
| DisplayMenu — OFF 표시(추정 · 0,0 · 측정) | 꺼진 카메라 선 | **빠짐**(3D 창) — 주인 표는 bar3d 창 옵션, 옵션 표에 없음(`barlayer` 에만 `offMode`) | baro/barStore.ts:31 · baro/barlayerOptions.ts:12 |
| DisplayMenu `axes-mode` · `hidden-dash` | 바닥 방향 · 가려진 선 점선 | **옮김** — `axesMode` · `hiddenDash` | baro/bar3dOptions.ts:28,30 |
| DisplayMenu `bar-fp-on` | ④ 의 FP 탭 켜기 | **일부러 뺌** — FP 는 창(fpchart · barfpall) | baro/barStore.ts:51(barFp) |
| DisplayMenu `fp-open-all` · `fp-close-all` · `fp-arrange` · `chip-mode` | 떠 있는 FP 창 열기 · 닫기 · 정렬 · 칩 동작 | **일부러 뺌** — 'the board' | baro/barStore.ts:47–49 |
| `analysis-toggle`(분석 표시) | 사건 점 · 결정 층 · 구간 적합선 켜기 | **빠짐** — 주인 표는 bar3d · layerprof 창 옵션, 두 옵션 표에 없음 | baro/barStore.ts:38 · baro/bar3dOptions.ts:15–32 · baro/barprofOptions.ts:10–13 |
| `decisive-legend` | ◆ 결정 층 범례 | **빠짐** — 위와 함께 | views/BarView.tsx:538 |
| RailOptions `rail-opts` · `rail-weak` · `rail-spike` | 띠의 줄 · 튐 · 약한 추세 | **빠짐** — 주인 표는 bar3d 종류(rail*), 옵션 없음 · 어느 Body 도 import 안 함 | views/BarView.tsx:540 · baro/barStore.ts:45 |
| `cause-toggle`(원인 ▾) | 원인 패널 열기 | **옮김** — `barcause` 창 | baro/barStore.ts:37 · baro/kinds.tsx:227–233 |
| `gfx-banner` | 그래픽 가속 꺼짐 경고 | **빠짐** — 2판에 없음 | views/BarView.tsx:547–550 |
| Bar3D `bar-3d` · `bar-canvas` · `ruler` | 3D 그림 | **그대로** — `bar3d` | baro/bar3dBody.tsx:121 |
| 3D 층 툴팁(층 · t · 회전 · Δx/Δy · 측정의심 · `tip-quality`) | 층 위 값 | **빠짐** — 3D 창이 `onHoverXY` 를 주지 않음 · 툴팁 없음 | views/BarView.tsx:586–594 · baro/bar3dBody.tsx:121 |
| `scale-badge` | 편차 확대 · Z | **그대로** | baro/bar3dBody.tsx:127 |
| 그 밖의 배지 `true-scale-note` · `size-badge`/`size-chip`(규격 미지정) · `abs-badge` · `off-zero-note` · `off-raw-note` · 측정의심 · 기본 설계값 · `cam-badge` · `gfx-auto` · AnalysisBadges · `badge-more` | 그림 읽는 법 · 규격 · 카메라 배치 | **빠짐** — 3D 창 배지는 scale · dummy · split 셋뿐 | views/BarView.tsx:561–581 · baro/bar3dBody.tsx:126–134 |
| `legend` | 색 범례 | **그대로** | baro/bar3dBody.tsx:136 |
| `hint-3d` | 3D 조작 안내 | **되살림 → 옮김(12/3 · 검토 S7-85 §2)** — bar3d 의 `map`(BAR3D_MAP): 끌기 = 회전 · 휠 = 확대 · 축소 · 오른쪽 끌기 = 이동 · Q · E = 90° — 창의 [?] | views/BarView.tsx:585 · baro/kinds.tsx:258–264 |
| CamPanel `cam-toggle` · FP 선(앞 · 모두 · 없음) | 카메라 선 방식 | **옮김** — `fpMode` | baro/bar3dOptions.ts:27 |
| CamPanel `cam-grid` · `cam-chip` | 카메라별 선 켜기 · 끄기 | **빠짐** — 주인 표는 bar3d `fpOff`, 옵션 없음 | views/bar/ViewTools.tsx:200–209 · baro/barStore.ts:46 |
| CamPanel `cam-fp` | 카메라 FP 창 열기 | **옮김** — `fpchart` 창(FP 모두의 열 제목이 엶) | baro/barFpAllBody.tsx:45 |
| CamPanel `cam-fp-place` · `cam-place-*` · `cam-detached-open` | FP 창 자리 | **일부러 뺌** — 'the board' | baro/barStore.ts:47–48 |
| EventRail `event-rail` · `rail-head` · `rail-head-lane` · `rail-lane` · `rail-sel-edge` · `rail-recurring` · `rail-hover` | 층 축 위 사건 · 추세 띠 | **빠짐** — 어느 Body 도 import 안 함 | views/BarView.tsx:597 · views/bar/EventRail.tsx:139–212 |
| LayerProfiles `layer-profiles` · `profile-tool-*` · `profile-full` · `profile-fit` · `abs-trace` · `lp-body` · `profile-*` | 층 성분 그림 · 도구 | **그대로** — `barprof` | baro/barProfBody.tsx:38 |
| 프로파일의 추세 구간 적합선(segs) | 분석 표시 때 구간선 | **빠짐** — `barprof` 가 `segs` 를 주지 않음 | views/BarView.tsx:598 · baro/barProfBody.tsx:38 |
| `prof-fold` | 프로파일 접기 | **일부러 뺌** — 'windows are apart' | baro/barStore.ts:52 |
| `prof-tabs` · `prof-tab-*` | 층 성분 ↔ FP 전체 | **일부러 뺌** — 두 창(barprof · barfpall) | baro/barStore.ts:51 |
| FpAll `fp-all` · `fp-all-*` · `fpall-sel` · `fpall-centre` | 카메라 모두 한 장 | **그대로** — `barfpall` | baro/barFpAllBody.tsx:45 |
| FpAll 배치 seg · 값 종류 | 겹침/나눔 · 값 | **옮김** — `layout` · `value` | views/bar/FpAll.tsx:100–102 · baro/fpallOptions.ts:15–16 |
| LayerControl `layer-control` · `slider-ticks` · `layer-count` — [전체 표시+강조 · 단면 · 범위], 층 k ◀ ▶ · 슬라이더 · 번호 · ×, 범위 입력 | 층 고르기 · 단면 | **빠짐** — 어느 창도 안 그림('not drawn in a 2판 window'); ↑ ↓(Shift 10) 키만 3D 창에; `sectionMode` 는 주인 표에 창 옵션이나 없음 | views/BarView.tsx:604 · baro/bar3dBody.tsx:73–81 · baro/barStore.ts:29 |
| MaInput | 이동 평균 층 수 | **옮김** — `bar3d` · `barprof` 옵션 `ma` | baro/bar3dOptions.ts:20 · baro/barprofOptions.ts:12 |
| ScaleControl | 편차 확대 · Z 배율 | **옮김** — `factor` · `z` | baro/bar3dOptions.ts:18–19 |
| `xy-auto` | 자동 맞춤 | **옮김** — `auto`(도구 줄) | baro/bar3dOptions.ts:17 |
| `xy-one` (×1) | 실제 비율 | **옮김** — `auto` 끔 + `factor` 1(단추 하나는 없음) | baro/bar3dOptions.ts:17–18 |
| SaveViewDefault | 이 보기를 기본으로 | **빠짐(12/3 가림)** — rc8 은 이동평균을 **데이터 세트의 기본값**으로 서버에 저장(`components/ViewSettings.tsx:97` · `api.saveViewSettings`) — 2판 어디도 부르지 않음(kind 옵션은 이 브라우저의 것) | views/BarView.tsx:625 |
| CompPicker `comp3d` · `comp3d-all` · `comp3d-part-*` · `comp3d-<성분>` | 3D 를 층 성분만으로 | **빠짐** — 3D 창의 그림 바꿈은 홀짝 갈라짐뿐 | views/BarView.tsx:626,691–712 · baro/bar3dBody.tsx:105 |
| FpDock `fp-dock` · `fp-dock-drag/fold/tab/side` | FP 창을 아래 띠에 | **일부러 뺌** — 'the board' | baro/barStore.ts:48 |
| MarginCard `card-margin` · `margin-no-datum` | MARGIN 카드(맨 위) | **빠짐** — 어느 Body 도 안 씀(요인 폭포 · 층 상세의 margin 표가 일부 대신) | views/BarView.tsx:633 |
| IndexCards `cards-ref` · `datum-info` · `datum-deviation` · `card-<지수>` · `card-usual` | 지수 카드 · 평소 배수 · 누르면 결론 | **빠짐** — `barindex` 창이 다른 꼴(평소 대비 MAD · 백분위 표)로 대신; 신호 세기(약한 신호) · 재생 중 누적값 · 카드 누르기는 없음 | views/BarView.tsx:634 · views/bar/Panels.tsx:146–165 · baro/barIndexBody.tsx:98–115 |
| IndexStory `index-story` · `index-story-sentence` · `story-seg` · `story-event` · `story-decisive` | 형상 핵심 지수의 이야기 | **빠짐** — 어느 Body 도 import 안 함 | views/BarView.tsx:635 |
| ChainPanel `chain` · `chain-step-*` · `chain-cam` · `chain-comp3d` … | 설명 사슬 | **옮김** — `barconcl` 창 아래(조각을 누른 때) | baro/barConclBody.tsx:116–123 |
| TrendTable `trend-table` · `trend-row` · `trend-overlap` · `trend-release` · `trend-none` | 추세 구간 표 | **빠짐** — 어느 Body 도 import 안 함 | views/BarView.tsx:637 |
| FpWindows → FpWindow `fp-window` · `fp-title` · `fp-close` | 떠 있는 FP 차트 | **옮김** — `fpchart` 창 | baro/kinds.tsx:110–126 |
| FpWindow 도구 줄(값 · 도구 · PNG · xlsx · `fp-ma-on` · `fp-datum-on` · `fp-lim-on` · `fp-autofit` · `fp-xscale` · `fp-ov-*`) | FP 차트 설정 | **옮김** — `fpchart` 옵션 value · tool · maOn · datumOn · lim · autoFit · xScale · overlays, 명령 full · valueFit · png · xlsx | views/bar/FpWindow.tsx:272 · baro/fpchartOptions.ts · baro/fpchartCommands.ts |
| FpWindow `fp-link` · `fp-sel` · `fp-sel-range` · `fp-sel-clear` | 3D 와 층 범위 묶기 · 고른 범위 | **그대로** | views/bar/FpWindow.tsx:290–296 |
| FpWindow `fp-pin` | 이 bar 로 고정 | **옮김(12/3 가림)** — 틀의 '이 창 고정'(`win.pin` · `core/app/FrameApp.tsx:191` — 창이 지금 대상을 지님) · 코드 주석 'a 2판 window: the frame's binding' | views/bar/FpWindow.tsx:291 |
| CausePanel `cause-panel` · `cause-drops` · `cause-cams` · `whatif*` · `cause-datum` · `datum-cloud` · `cause-waterfall` · `datum-flow` | 요인 폭포 · 만약 · Datum | **그대로** — `barcause` | baro/barCauseBody.tsx:37 |
| LayerDetail `layer-detail` · 배지 · `ld-drawing` · `cam-table` · `margin-table` | 층 상세 | **그대로** — `barlayer` | baro/barLayerBody.tsx:34 |
| `ld-box` · `ld-split` | 상자 ↔ 분해 | **옮김** — `barlayer` 옵션 `view` | views/bar/Panels.tsx:303 · baro/barlayerOptions.ts:10 |
| LayerSplit `layer-split` · `split-panel` | 층 분해 그림 | **그대로** — `barlayer`(view = 분해) | baro/barlayerOptions.ts:10 |
| Fold 상세 지수 — DetailIndices(`edge-bow` · `stagger-deviation` …) | 상세 지수 표 | **빠짐** — 2판 Body 없음(옛 틀 shell/DetailPane 만) | views/BarView.tsx:641 · shell/DetailPane.tsx:82 |
| OverlapView `overlap-view` · `overlap-edge` · `overlap-layer` | 상면 겹침 | **그대로** — `baroverlap`(펼친 꼴) | baro/barOverlapBody.tsx:26 |
| ParityDiff | 홀/짝 분리 진단 | **빠짐** — 3D 창의 갈라짐 배지 · [빼고 보기] 가 일부만 | views/BarView.tsx:642 · baro/bar3dBody.tsx:130–133 |

## 2. ③ 롤 화면

옛 화면: `views/RollView.tsx` · `views/roll/*`. 2판 창: `rollmatrix` · `rollsum` · `rollcmp` · `rollstats` · `fprun` · `rolltrend` · `rolldatum` · `rollheat` · `rollchain` · `rollmargin` · `rollpooled` · `rolldiag` · `rollanim`. 모든 롤 창의 다리: `baro/fprunLink.ts`(애니메이션 `anim: null` · 자리 `place: null` · 메뉴는 틀의 bar 메뉴 — 77–81).

### 2a. 화면 틀 · 매트릭스 · 카드

| 옛 화면 · 부품(data-testid 또는 부품 이름) | 하는 일 | 2판의 어디 | 근거(file:line) |
|---|---|---|---|
| `eq-prev` · 설비 select · `eq-next` | 설비 옮기기 | **일부러 뺌** — 대상은 탐색기 고름(takes) | views/RollView.tsx:392–400 · baro/kinds.tsx:151 |
| 제품 모델 select | 모델 바꾸기 | **일부러 뺌** — 같은 까닭 | views/RollView.tsx:402–404 · baro/kinds.tsx:151 |
| `pick-chip` · `only-rolls` | ② 에서 고른 롤만 | **일부러 뺌** — 고름은 탐색기 | views/RollView.tsx:405–406 |
| `no-equipment` | 설비 없음 알림 | **옮김** — 틀의 CellSay | baro/matrixBody.tsx:187 |
| `roll-size-chip` | 규격 미지정 — µm 만 | **빠짐** — 2판에 `nominal_default` 를 읽는 곳 없음 | views/RollView.tsx:409 |
| `reset-view` | 처음 상태로 | **빠짐(작음 · 12/3 가림)** — 창의 옵션을 처음 값으로 돌리는 명령 없음(틀의 [되돌리기]는 고름 · 자리만) | views/RollView.tsx:410 |
| RollBadge `roll-badge` | 롤 나누기 규칙 | **빠짐** — 2판에 `rollRuleText` 쓰는 곳 없음 | views/roll/RollControl.tsx:17–26 |
| `look-notices` · `sel-out-of-set` · `sel-add-roll` · `rolls-not-here` | 고른 bar 의 롤이 묶음 밖 · [그 롤 더하기] | **일부러 뺌**(sel-out-of-set · sel-add-roll — 롤 창은 고른 bar 의 롤을 스스로 읽어 그림: `baro/levels.ts:111` U-153 · 그 상황이 생기지 않음) · **옮김**(rolls-not-here — 카드의 '(기간 밖)' `baro.cards.outPeriod` · 섞인 고름은 설비 × 모델마다 창이 나뉨 `ec18535d`) — 12/3 가림 | views/RollView.tsx:418–423 |
| `follow-notice` · `follow-back` · `follow-toggle` | Bar 보기 따라가기 | **일부러 뺌** — 'following (the frame's sync)' | baro/matrixOptions.ts:5 |
| RollFoldBar | 1판 새 틀의 접기 줄 | **일부러 뺌** — 1판 틀 전용 | shell/RollFoldBar.tsx:1–4 |
| PeriodFilter `period-brush` · `brush-range` · `period-count` | 기간 고르기 | **그대로** — `rollmatrix`(띠 여럿이면 위에 하나) | baro/matrixBody.tsx:167,306 |
| 기간 막대 클릭 = 풀기 | 기간 풀기 | **옮김** — 명령 `matrix.periodClear` | baro/matrixBody.tsx:167 · baro/matrixCommands.ts:14 |
| 지수 select | 색 지수 | **옮김** — 옵션 `metric` | baro/matrixOptions.ts:17 |
| `cell-mode` | 최종 등급 · 층 등급 띠 | **옮김** — `cell` | baro/matrixOptions.ts:21 |
| `cause-overlay` | 원인 겹치기 | **옮김** — `overlay` | baro/matrixOptions.ts:18 |
| GradeNotice | 등급 기준 한 번 알림 | **빠짐** — 롤 창들에 없음(작음) | views/RollView.tsx:472 |
| RangeSelect `range` | 색 범위 | **옮김** — `range` | baro/matrixOptions.ts:22 |
| AnalysisBadges(matrix) | 분석 설정 배지 | **옮김** — 배지는 없고 값은 창 옵션에서 봄 | views/RollView.tsx:474 |
| 유의하지 않은 값 흐리게 | 흐림 | **옮김** — `dim` | baro/matrixOptions.ts:23 |
| 열 기준 | bar · 정규화 · 누적 | **옮김** — `col` | baro/matrixOptions.ts:17 |
| 행 정렬 | 시각 · 평균 | **옮김** — `sort` | baro/matrixOptions.ts:24 |
| GapInput `roll-rule` · 정지 시간 · 손 보정 모드 | 롤 나누기 규칙 · 손 보정 | **일부러 뺌** — 'the stop rule and the edit mode (the old frame until stage 8 — U-128)' | baro/matrixOptions.ts:6 |
| OverridePanel · ProgressOverlay · ConfirmDialog | 롤 보정 되돌리기 · 진행 · 확인 | **일부러 뺌** — U-128 | baro/matrixOptions.ts:6 |
| MatrixPanel `mx-head` · `mx-main` · `mx-axis` · `mx-prof-off` · 열 평균 줄 | 롤 매트릭스 | **그대로** — `rollmatrix` | baro/matrixBody.tsx:169 |
| 행 머리글 · 셀 클릭 | 롤 고름 · Bar 보기 | **옮김** — 틀의 고름(pick) · 두 번 = 상세 창 | baro/matrixBody.tsx:172–175 |
| − · + | 확대 | **옮김** — 키 · Ctrl+휠(창 안) | views/roll/MatrixPanel.tsx:713,854–858 |
| 맞춤 | 전체 | **옮김** — `matrix.full` | baro/matrixCommands.ts:12 |
| [선택 영역 확대] | 끈 영역으로 확대 | **빠짐** — `!inFrame` 일 때만, 명령 표에 없음 | views/roll/MatrixPanel.tsx:864 · baro/matrixCommands.ts:12–18 |
| [선택 해제] | 영역 풀기 | **옮김** — `matrix.regionClear` | views/roll/MatrixPanel.tsx:871 · baro/matrixCommands.ts:18 |
| 영역 통계 칩 | 셀 수 · 평균 · 형상 | **그대로** | views/roll/MatrixPanel.tsx:860–863 |
| `mx-hint` | 조작 안내 | **옮김** — 창 [?] 지도(GRID_MAP) | views/roll/MatrixPanel.tsx:873 · baro/kinds.tsx:153 |
| `summary-toggle` · `mx-summary` | 롤 요약 옆 칸 | **옮김** — `rollsum` 창 | baro/kinds.tsx:130–135 |
| `mx-divider` | 매트릭스 높이 | **일부러 뺌** — 'the matrix's height … (the window)' | baro/matrixOptions.ts:5 |
| PickSections `pick-sections` · `pick-section` · `pick-toggle` | 여러 설비 · 모델 구간 | **옮김** — `rollmatrix` 의 띠(여러 모델) | baro/matrixBody.tsx:205,357–368 |
| PickLower `pick-lower-cards` · `pick-lower-target` | 구간의 아래 칸 | **옮김** — `rollsum` · `rollcmp` · `rollheat` · `rollpooled` 창 | baro/kinds.tsx:130–165,280–288 |
| 아래 탭 `tab-fprun` … `tab-pooled` | 분석 탭 일곱 | **옮김** — 탭마다 창 종류 | baro/kinds.tsx:87,160–183,269–288 |
| 나란히 `side-menu` · `side-open` · `side-<k>` · `side-clear` · `side-stack` · `side-pane-*` · `side-close-*` · `win-chips-*` | 탭 두세 개 쌓기 | **일부러 뺌** — 창을 작업판에 나란히; 리본 `roll.side` 는 옛 틀로 | baro/ribbon.ts:62 |
| `chart-place` · `chart-place-*` · `chart-window-*` · `fprun-window` · `fprun-away` · `fprun-back-dock` · `chart-away` · `chart-back-here` | 붙이기 · 떠 있는 창 · 별도 창 | **일부러 뺌** — 'the window's place are the frame's' | baro/fprunLink.ts:11–12 |
| ChartDetached · FprunDetached(`fprun-detached-pin` · `*-back-*` · `fprun-ds-differs` · `fprun-ds-sync`) | 별도 창 쪽 | **일부러 뺌** — 같은 까닭 | baro/fprunLink.ts:11–12 |
| AxisControls `axis-controls` · `axis-mode-*` | bar 폭(층 비례 · 같게) | **옮김** — `fprun` 옵션 `axisMode`(묶음) | baro/fprunOptions.ts:58 |
| `from-evidence` · `from-evidence-back` | 진단 근거에서 온 탭 · 돌아가기 | **일부러 뺌** — 근거는 그 창을 엶 | baro/diagBody.tsx:82–85 |
| DiagDrawer | 진단 서랍 | **옮김** — `rolldiag` 창 | baro/kinds.tsx:181 |
| `mx-legend-fold` · Legend · CellLegend | 색 범례 · 셀 표시 설명 | **빠짐** — 주석은 '상세 창'이라 하나 2판에서 Legend/CellLegend 를 쓰는 곳 없음 | views/RollView.tsx:606–612 · baro/matrixOptions.ts:6 |
| RollSummary `roll-summary` · `sum-status` · `sum-ng` · `sum-grade` · `sum-trend` · `roll-conclusion` | 롤 요약 | **그대로** — `rollsum` | baro/cardsBody.tsx:78 |
| RollSummary 결론 조각 누르기 | 조각 → 아래 탭 | **되살림(패치 · 12/1)** — 조각 → 그 창(L1 · L2 마진·Grade · L3 층 히트맵 + 묶음의 고른 층 · L4 Datum 추세) · core `open(kind, at)` · L3 은 데이터에 없어 단위 시험만 | baro/rollLinks.ts · baro/cardsBody.tsx:78 |
| RollCompare | 프로파일 비교 | **그대로** — `rollcmp` | baro/cardsBody.tsx:79 |
| RollStats `roll-stats` · `roll-stats-pt` | 롤 비교 | **그대로** — `rollstats` | baro/cardsBody.tsx:80 |

### 2b. FP 연속 차트(`views/roll/RollFpRun.tsx` → `fprun`)

2판에서는 `chrome="frame"` 이라 `own = false` — 도구 줄 · 표시 ▾ · 줄 칩 · 상태 줄 · 정보 줄을 그리지 않음(RollFpRun.tsx:857–941, fprunBody.tsx:181).

| 옛 화면 · 부품(data-testid 또는 부품 이름) | 하는 일 | 2판의 어디 | 근거(file:line) |
|---|---|---|---|
| 차트 `fprun` · `fprun-chart` · `fprun-label` · `fprun-rowname` · `fprun-marks` · `fprun-values` · `fprun-grade-band` · `fprun-rt*` · `fprun-split-row` · `fprun-two-grid` · `fprun-edge` · `fprun-resize` | 롤 FP 연속 그림 | **그대로** | baro/fprunBody.tsx:181 |
| `fprun-empty` · `fprun-empty-ng` | bar 없음 · NG 보이기 | **그대로** | views/roll/RollFpRun.tsx:620–622 |
| DiagLine `fprun-diag` | 진단 한 줄 | **옮김** — 창 머리줄(frameBits.line) | views/roll/RollFpRun.tsx:844,861 |
| ChartTools 값 종류 · 도구 · 전체 범위 · 값 맞춤 · Bar 열기 · PNG · xlsx | 차트 도구 줄 | **옮김** — 옵션 `value` · `tool`, 명령 `fprun.full` · `valueFit` · `openBar` · `png` · `xlsx` | views/roll/RollFpRun.tsx:863 · baro/fprunCommands.ts:18–43 |
| ChartTools 홀짝 · 두 칸 | 홀짝 · 둘로 | **옮김** — `parity` · `paritySplit` | baro/fprunOptions.ts:57 |
| `fprun-ng` | NG 포함 | **옮김** — `ng` | baro/fprunOptions.ts:16–30 |
| `fprun-x-join` · `fprun-x-time` | 가로축 | **옮김** — `xmode` | baro/fprunOptions.ts:16–30 |
| StitchInput `fprun-stitch*` | 층 이어 보기 | **옮김** — `stitch` | baro/fprunOptions.ts:16–30 |
| `fprun-rows-*` | 카메라별 · 모드별 | **옮김** — `rows` | baro/fprunOptions.ts:16–30 |
| `fprun-part-*` | 전체 · 반복 · 흐름 | **옮김** — `part` | baro/fprunOptions.ts:16–30 |
| `fprun-far-apart` · `fprun-far-apart-two` | 홀짝 멀리 — 두 칸으로 | **옮김** — `paritySplit`(알림 칩 자체는 없음) | baro/fprunOptions.ts:57 |
| `fprun-anim` | ▶ 애니메이션 보기 | **옮김** — `rollanim` 창(리본); 차트의 단추 · 명령은 later | baro/fprunCommands.ts:36 · baro/fprunLink.ts:77–78 |
| `fprun-overlay` · OverlayView `overlay` · `overlay-row` · `overlay-canvas` | 겹쳐 보기 창 | **빠짐** — later '겹쳐 보기 창은 아직 새 틀에 없습니다' | baro/fprunCommands.ts:38 · baro/terms.ts:200 |
| 표시 ▾ — `mark-choice` · `fp-join-all` · `fprun-ma-on/ma` · `fprun-datum-on` · `fprun-grid(-step)` · `fprun-lim` · `fprun-band` · `fprun-camsegs` · `fprun-summary` · `fprun-autofit` · `fprun-equal` · `fprun-comps` · `fprun-rt-outmode-*` · `fprun-rtshow-*` · `fprun-two` · 높이 | 그림 설정 | **옮김** — `fpMark` · `fpJoinAll` · `maOn` · `ma` · `datumOn` · `grid` · `gridStep` · `lim` · `band` · `camsegs` · `summary` · `autoFit` · `common` · `comps` · `rtOut` · `rt.band/reset/out` · `two` · `lineRowH` | baro/fprunOptions.ts:16–67 |
| `fprun-range-row` | 값 축 범위 직접 입력 | **빠짐(12/3 가림)** — RangeEdit 를 여는 길은 줄 메뉴의 '범위 입력'(780)뿐인데 2판의 다리는 bar uid 가 없는 메뉴를 버림(`baro/fprunLink.ts:81`) · 대신할 옵션 · 명령 없음 | views/roll/RollFpRun.tsx:639–640,862 · baro/fprunLink.ts:81 |
| 줄 이름 · 값 축 오른쪽 메뉴(이 줄만 · 숨김 · 모두 / 이 줄 값 맞춤 · 같은 눈금 · 범위 입력 · 자동 맞춤) | 줄 · 축 메뉴 | **빠짐** — 메뉴에 uid 가 없어 틀이 버림; 주석의 'window's commands (step 9)' 는 명령 표에 없음(일부는 옵션 shown · common · autoFit) | views/roll/RollFpRun.tsx:761–777 · baro/fprunLink.ts:8–9,81 |
| `fprun-bundle-*` · `fprun-chip` | 줄 고르기 | **옮김** — `shown` | baro/fprunOptions.ts:23 |
| 상태 줄 `fprun-chip-zoom` · `fprun-chip-sel` · `fprun-sel-stats` · `fprun-point` · `fprun-chip-stitch` · `fprun-hidden-ng` · `fprun-rt-cond` · `fprun-copied` | 확대 · 선택 · 점 · 조건 | **옮김** — 창 상태 줄 notes | views/roll/RollFpRun.tsx:843–852 |
| 구간 단추 `fprun-open` · `fprun-sel-zoom` · `fprun-rt-only` · `fprun-rt-drop` · `fprun-sel-copy` · `fprun-sel-clear` | 열기 · 확대 · 이 bar 들만/빼고 · 복사 · 해제 | **옮김** — `fprun.openBar` · 도구 확대 · `fprun.onlySel` · `fprun.dropBar`(bar 하나씩) · Ctrl+C · Esc | baro/fprunCommands.ts:25,40–50 · views/roll/RollFpRun.tsx:834 |
| 구간 단추 `fprun-stitch-sel` · `fprun-sel-fit` · `fprun-sel-play` · `fprun-rt-cause` · `fprun-sel-xlsx` | 이 구간 이어 보기 · 구간 값 맞춤 · 재생 · 이 구간 원인 · 구간 xlsx | **빠짐** — 차트의 구간 메뉴는 틀의 bar 메뉴로 바뀜 · 명령 표에 없음 | views/roll/RollFpRun.tsx:918–925,741–755 · baro/fprunLink.ts:81 · baro/fprunCommands.ts:18–50 |
| 점 단추 `fprun-point-open` · `fprun-point-copy` · `fprun-point-rt` | Bar 열기 · 복사 · 분석에서 빼기 | **옮김** — `fprun.openBar` · Ctrl+C · `fprun.dropBar` | baro/fprunCommands.ts:40–50 |
| 점 단추 `fprun-point-tab` · `fprun-point-zoom` | 새 탭 · 이 bar 로 확대 | **빠짐** — 같은 까닭 | views/roll/RollFpRun.tsx:934–935 · baro/fprunLink.ts:81 |
| `fprun-to-datum` | Datum 추세에서 보기 | **옮김** — `rolldatum` 창(리본); 단추 없음(`onToDatum` 안 줌) | views/roll/RollFpRun.tsx:939 · baro/fprunBody.tsx:181 |
| FprunInfo `fprun-info` · `fprun-mark-tip` | 가리킨 곳의 값 · 표지 풀이 | **옮김** — 틀의 툴팁 | views/roll/RollFpRun.tsx:1660–1669 |

### 2c. 그 밖의 롤 창

| 옛 화면 · 부품(data-testid 또는 부품 이름) | 하는 일 | 2판의 어디 | 근거(file:line) |
|---|---|---|---|
| 조작 안내 줄 `rt-hint` · `chain-hint` · `datum-hint` · `lh-hint` | 휠 · 끌기 안내 | **옮김(12/3 바로잡음)** — 넷의 휠 · Ctrl+휠 · Shift+끌기 · 끌기 · Home 은 **틀의 공통 지도와 같음**(차트 묶음의 `wheelZooms` — 그냥 휠은 굴림) — 처음의 '빠짐'은 지나쳤음. 다른 것만 `map` 에: Datum 'Shift+클릭 = 두 bar 비교' · 층 히트맵 'Ctrl+휠(왼쪽 층 번호 위) = 층 확대'. 사슬의 '← bar 1 · 나중 bar →' 는 조작이 아니라 축의 말 | views/roll/RollTrend.tsx:175 · views/roll/QualityChain.tsx:191 · views/roll/RollDatum.tsx:145 · views/roll/LayerHeatmaps.tsx:366 · baro/kinds.tsx:99,153,294 |
| RollTrend 그림 `roll-trend` · `rt-rows` · `rt-row-*` · `rt-band` · `rt-cell` · `rt-out` · `rt-axis` · `rt-head` · `rt-hover` · `rt-found` · `rt-case-*` · `rt-not-judged` · `rt-position` | 롤 경향 | **그대로** — `rolltrend` | baro/trendBody.tsx:86 |
| RollTrend `rt-diag` | 진단 한 줄 | **일부러 뺌** — 'the diagnosis is its own window — Q2' | views/roll/RollTrend.tsx:140 |
| `rt-view-cams` · `rt-view-modes` | 줄 종류 | **옮김** — `view` | views/roll/RollTrend.tsx:155 · baro/order5Options.ts:20–28 |
| `rt-value-*` | 성장 · 시작값 · 둘 다 | **옮김** — `value` | baro/order5Options.ts:20–28 |
| `rt-out-*` | 이상 bar 포함 · 제외 · 이상만 | **옮김** — `rtOut`(묶음) | baro/order5Options.ts:20–28 |
| RollTrend ChartTools | 도구 · 전체 · 값 맞춤 | **옮김** — `tool` · `trend.full` · `trend.valueFit` | views/roll/RollTrend.tsx:167 · baro/order5Commands.ts:6–13 |
| `rt-show` · `rt-show-*` | 추세선 · 변화점 · 오차 막대 | **옮김** — `line` · `cp` · `err` | views/roll/RollTrend.tsx:168 · baro/order5Options.ts:20–28 |
| `rt-state` · `rt-span` · `rt-span-only` · `rt-span-drop` · `rt-span-bar` · `rt-cond` · `rt-cond-reset` | 구간 · 분석 조건 | **그대로**(Bar 열기는 옛 틀로) | views/roll/RollTrend.tsx:177–189 · baro/fprunLink.ts:82–86 |
| `rt-span-anim` | 이 구간 애니메이션 | **빠짐** — `Lk.anim` 이 2판에서 null | views/roll/RollTrend.tsx:181 · baro/fprunLink.ts:77 |
| `rt-span-cause` | 이 구간 원인 분석 | **그대로** — 원인은 옛 틀 원인 화면으로(다리) | baro/fprunLink.ts:88 |
| RollDatum 그림 `datum-trend` · `datum-conclusion` · `datum-conc-*` · `datum-rows` · `datum-map` · `datum-scatter` · `datum-rho` · `datum-footprint` · `datum-hover` | Datum 추세 | **그대로** — `rolldatum` | baro/datumBody.tsx:119 |
| `datum-span` · `datum-span-bar` · `datum-span-zoom` · `datum-span-clear` | 구간 | **그대로** | views/roll/RollDatum.tsx:134–137 |
| `datum-balloon` · `datum-to-fp` | bar 하나 — FP 1~20층 보기 | **옮김** — 명령 `datum.toFp` | views/roll/RollDatum.tsx:138–140 · baro/order6Commands.ts:16 |
| `datum-play` | 첫 층 발자국 재생 | **옮김** — `datum.play` | views/roll/RollDatum.tsx:162 · baro/order6Commands.ts:13 |
| 산점도 가로 · `datum-scatter-y` | Datum 성분 · 지수 | **옮김** — `sx` · `sy` | views/roll/RollDatum.tsx:177–180 · baro/order6Options.ts:11–12 |
| RollDatum ChartTools 도구 | 선택 · 이동 · 확대 | **옮김** — `tool` | baro/order6Options.ts:13 |
| RollDatum ChartTools 전체 범위 · 값 맞춤 | 확대 풀기 · 값 축 | **옮김**(12/1 눌러 봄 — 이 줄의 '빠짐'은 틀렸음: `two('rolldatum', 'datum')` 이 `datum.full` · `datum.valueFit` 을 도구 줄에 둠 · 켜져 있음) | baro/order6Commands.ts:10 · baro/order5Commands.ts:6–11 |
| QualityChain 그림 `quality-chain` · `chain-conclusion` · `chain-svg` · `chain-metric-label` · `chain-line-b/c` · `chain-bar` · `chain-sel` · `chain-span*` · `chain-hover` | 품질 사슬 | **그대로** — `rollchain` | baro/chainBody.tsx:114 |
| 결론의 롤 select | 사슬의 롤 | **옮김** — 탐색기 고름(given.cur) | views/roll/QualityChain.tsx:63 · baro/chainBody.tsx:115 |
| 지수 select | 셋째 줄 지수 | **옮김** — `metric` | baro/order5Options.ts:15–18 |
| QualityChain ChartTools | 도구 · 전체 · 값 맞춤 | **옮김** — `tool` · `chain.full` · `chain.valueFit` | views/roll/QualityChain.tsx:73 · baro/order5Commands.ts:12 |
| MarginGrade 그림 `margin-grade` · `mg-ranking` · `mg-rank-*` · `mg-scatter` · `mg-point` · `mg-line` · `mg-cuts` · `mg-leverage` · `mg-boxes` · `mg-box` · `mg-test` · `mg-whatif-row/factors` | 마진 · Grade | **그대로** — `rollmargin` | baro/marginBody.tsx:86 |
| `mg-scope` 지수 select | 지수 | **옮김** — `metric` | views/roll/MarginGrade.tsx:41 · baro/order4Options.ts:14 |
| `mg-whatif-run` | 만약 계산 | **옮김** — `margin.whatif`(자리에 `mg-whatif-by-cmd` 말) | views/roll/MarginGrade.tsx:76 · baro/marginCommands.ts |
| PooledPanel 그림 | 롤 내 풀링 추세 | **그대로** — `rollpooled` | baro/pooledBody.tsx:70 |
| PooledPanel 지수 · k | 지수 · 구간 수 | **옮김** — `metric` · `k` | views/roll/LayerPanels.tsx:49 · baro/order4Options.ts:9–10 |
| LayerHeatmaps 그림 `layer-heatmaps` · `lh-panel` · `lh-sub` · `lh-marks` · `lh-tip` · `lh-index` · `lh-legend-*` · `lh-range` · `lh-pattern` · `lh-recurring` · `hm-y-verdict` · `heatmap-ref` · `lh-position` | 층 히트맵 | **그대로** — `rollheat` | baro/heatBody.tsx:92 |
| 제목 · 설명 | 패널 이름 | **옮김** — 창 머리 · 기준의 툴팁 | views/roll/LayerHeatmaps.tsx:306 |
| `hm-y` · `hm-y-*` | 세로축 층 · 시간 | **옮김** — `yAxis` | views/roll/LayerHeatmaps.tsx:314 · baro/order7Options.ts:21 |
| `hm-tx` · `hm-tx-*` | 가공 | **옮김** — `tx` | baro/order7Options.ts:20 |
| 보기 방식(이어 · 롤마다 · 한 장씩 · 차이) | 배치 | **옮김** — `view` | baro/order7Options.ts:19 |
| AnalysisBadges 줄 | 분석 설정 배지 | **옮김** — 배지 없음 · 값은 옵션 | views/roll/LayerHeatmaps.tsx:336 |
| `lh-colour` · `lh-colour-*` · 값 select | 색 · 값 | **옮김** — `colour` · `param` | baro/order7Options.ts:18,22 |
| `lh-mode` · `lh-cam` | 모드 · 카메라 고르기 | **그대로**(+ 옵션 `sub`) | views/roll/LayerHeatmaps.tsx:345–348 · baro/order7Options.ts:24 |
| ParitySelect · RangeSelect `lhr` | 홀짝 · 색 범위 | **옮김** — `parity`(묶음) · `range` | baro/order7Options.ts:23,31 |
| ChartTools 도구 · 값 맞춤 · `lh-fit` | 도구 · 보이는 칸에 색 맞춤 | **옮김** — `tool` · `fitVis` | baro/order7Options.ts:26,29 |
| ChartTools 전체 범위 | bar 확대 풀기 | **빠짐** — `rollheat` 에 명령 없음 | views/roll/LayerHeatmaps.tsx:359 · baro/kinds.tsx:280–288 |
| 층 확대 해제 · `lh-span`(Bar 열기 · 이 구간 확대 · 해제) | 확대 · 구간 | **그대로**(Bar 열기 = 상세 창) | views/roll/LayerHeatmaps.tsx:361–365 |
| 첫 롤 안내(fallback) | 롤 안 고름 | **옮김** — 창 머리줄 '첫 롤' | views/roll/LayerHeatmaps.tsx:368 · baro/heatBody.tsx:70–72 |
| AnimWindow 제목 · 롤 | 머리 | **옮김** — 창 머리 | views/roll/AnimWindow.tsx:436 |
| AnimWindow LinkButtons | 연동 · 고정 | **일부러 뺌** — 2판은 묶음이 연동 | views/roll/AnimWindow.tsx:439 · baro/fprunLink.ts:2–6 |
| `anim-kind-*` · `anim-parity-*` | 값 종류 · 홀짝 | **옮김** — `value` · `parity` | views/roll/AnimWindow.tsx:442 · baro/animOptions.ts |
| `anim-span` · `anim-fit` · `anim-png` · `anim-video` | 구간 · 맞춤 · 그림 · 동영상 | **그대로** | views/roll/AnimWindow.tsx:437–461 |
| `anim-modes` · `anim-diag-on` · `anim-arrows-*` | 표시 | **옮김** — `modes` · `diag` · `arrows` | views/roll/AnimWindow.tsx:450 · baro/animOptions.ts |
| `anim-hint` | 키 안내 | **옮김** — 명령(키) · [?] 지도 ANIM_MAP | views/roll/AnimWindow.tsx:463 · baro/kinds.tsx:294 |
| `anim-info` · `anim-pos` · `anim-diag` · `anim-canvas` · `anim-tip` | 재생 그림 | **그대로** | baro/animBody.tsx:64 |
| `anim-factor(-range/-auto)` · `anim-after` · `anim-trail-sec(-range)` · `anim-trail-layers` · `anim-join` | 편차 배율 · 잔상 · 자취 · 잇는 선 | **옮김** — `factor` · `factorAuto` · `nStart` · `nSame` · `trailSec` · `join`('G5 조건 ①') | views/roll/AnimWindow.tsx:481 · baro/animOptions.ts |
| `anim-buttons` · `anim-loop` | 재생 단추 · 되풀이 | **그대로**(되풀이는 옵션 `loop` 도) | views/roll/AnimWindow.tsx:501–511 |
| `anim-unit-*` | 층마다 · bar 마다 | **옮김** — `unit` | views/roll/AnimWindow.tsx:512 |
| `anim-speed-row` · `anim-speed(-range)` · `anim-dur` · `anim-note` · `anim-scrub` · `anim-handle` | 속도 · 길이 · 막대 | **그대로** | views/roll/AnimWindow.tsx:515–526 |
| DiagPanel `diag-panel` · `diag-md` · `diag-head` · `diag-margin` · `diag-impact` · `diag-evidence` · `diag-ev` · `diag-cands` · `diag-side-*` · `diag-cand` · `diag-from-cause` · `diag-factors` · `diag-requests` · `diag-req*` · `diag-copy` · `diag-trust` | 진단 | **그대로** — `rolldiag` | baro/diagBody.tsx:111 |
| `diag-close` | 닫기 | **일부러 뺌** — 창 닫기 | views/roll/DiagPanel.tsx:39 |
| 진단 근거 → 탭(onTab) | 근거의 그림으로 | **옮김** — 그 창을 엶(옮기지 않은 탭은 옛 틀) | baro/diagBody.tsx:82–85 |

## 3. ② 설비 화면(타임라인 · 설비 비교)

옛 화면: `views/timeline/TimelineView.tsx`(TimelineScreen · CompareScreen) · `CompareView.tsx` · `CompareGrid.tsx` · `Minimap.tsx` · `RollBar.tsx`. 2판 창: `eqtimeline`(TimelineScreen 을 그대로) · `eqrank`(Funnel · 다시 그린 순위) · `eqsummary`(Diagnosis) · `eqcompare`(EqGrid 로 다시 그린 격자). 창 안에서는 `Shell` 이 `crumbs` 를 그리지 않음(components/Shell.tsx:68).

| 옛 화면 · 부품(data-testid 또는 부품 이름) | 하는 일 | 2판의 어디 | 근거(file:line) |
|---|---|---|---|
| crumbs 색 지수 select(metric) | 롤 막대 색의 지수 | **되살림(패치 · 12/1)** — 옵션 `metric`(도구 줄 한 단추 · rc8 의 값과 말 그대로) | baro/eqtimelineBody.tsx · views/timeline/TimelineView.tsx:107 |
| crumbs `reset-view` | 처음 상태로 | **되살림(패치 · 12/1)** — 명령 `eqtimeline.full`(도구 줄 — rc8 의 되돌리기 + 색을 처음 값으로) | baro/eqtimelineCommands.ts |
| crumbs 제품 모델 select | 모델 거르기 | **옮김** — 거르개(fence)의 모델 | baro/eqtimelineBody.tsx:72 |
| ViewSwitch `tl-view` · `tl-view-timeline` · `tl-view-compare` | 타임라인 ↔ 설비 비교 | **일부러 뺌** — 'in a window the compare view is its own window' | views/timeline/TimelineView.tsx:360 |
| ViewSwitch 안 `quality-report`(품질 보고서 xlsx) | 보고서 | **옮김** — 리본 `eq.report` | baro/ribbon.ts:58 |
| AnalysisBadges · GradeLegend | 배지 · 등급 범례 | **그대로** | views/timeline/TimelineView.tsx:362–363 |
| GradeNotice | 한 번 알림 | **일부러 뺌** — S7-33 §2 ② | views/timeline/TimelineView.tsx:364 |
| 보기 탭(롤 막대 · 히트맵(다음)) | 보기 | **일부러 뺌** — S7-35 §3 | views/timeline/TimelineView.tsx:379 |
| `tl-progress` | 받는 중 | **그대로** | views/timeline/TimelineView.tsx:373 |
| − · + · 맞춤 · `tl-hint` | 확대 · 안내 | **그대로** | views/timeline/TimelineView.tsx:383–388 |
| 도구 줄: 검색 · 정렬 · `cut-mode` · `cell-mode` · 모델별 묶기 · 행 높이 · `tl-count` | 거르기 · 정렬 · 보기 | **그대로** | views/timeline/TimelineView.tsx:390–419 |
| Minimap `tl-minimap` · `tl-minimap-view` | 작은 지도 | **그대로** | views/timeline/TimelineView.tsx:421 |
| 본체 `timeline` · `tl-group` · `tl-row` · `tl-tip` · RollBar(`tl-roll-g` · `tl-headcut` · `tl-inprogress` · `tl-roll-fill` · `tl-stripes` · `tl-roll` · `tl-gap` · `tl-tick` · `tl-restart`) | 설비 × 시간 롤 막대 | **그대로** | baro/eqtimelineBody.tsx:92 |
| 롤 막대 클릭 · 오른쪽 클릭 | 롤 고름 | **옮김** — 창의 고름 · 틀 메뉴(scope.onPick · onMenu) | views/timeline/TimelineView.tsx:478–479 |
| `tl-legend` | 범례 | **그대로**(창에서는 접은 한 줄 + `tl-legend-help`) | views/timeline/TimelineView.tsx:531–533 |
| 옆 칸 '선택한 롤' · ✕ · `tl-open` · 선택 비우기 | 고른 롤 · ③ 로 | **일부러 뺌** — S7-33 §2 ③ | views/timeline/TimelineView.tsx:536 |
| CompareScreen 등급 기준 B · C | 기준 | **옮김** — `eqrank` · `eqsummary` 옵션 `cut` | baro/eqrankBody.tsx:26 · baro/eqsummaryBody.tsx:20 |
| `cmp-summary` · `cmp-few` · `cmp-levels` · `cmp-none` | 요약 · 판정 수 | **그대로** — `eqrank` | baro/eqrankBody.tsx:74–83 |
| CompareGrid `cmp-gridbox` · `cmp-grid` · `cmp-grid-names` · `cmp-grid-tip` | 모델 × 설비 격자 | **옮김** — `eqcompare` 창(EqGrid 로 다시 그림 · 처음 색 q.mid) | baro/kinds.tsx:311–316 · baro/eqgridOptions.ts:25 |
| `cmp-zoom-out` · `cmp-zoom-in` | 확대 | **옮김** — + − 키 · Ctrl+휠 | baro/eqgrid/EqGrid.tsx:161,220–221 |
| `cmp-zoom-fit` | 맞춤 | **눌러 봄: 빠짐이었음**(Ctrl + 휠로 키운 뒤 되돌릴 길 없음) → **되살림(패치 · 12/1)** — 명령 `eqcompare.fit` · `eqmapb.fit`(도구 줄 — 배율 1) | baro/eqgridCommands.ts · baro/eqgrid/EqGrid.tsx |
| `cmp-grid-order` · `cmp-order-*` | 모델끼리 묶기 · 설비 효과 순 · 이름순 | **눌러 봄: 이름순만 옮김 · 묶기 · 설비 효과 순은 빠짐** — 2판 차례는 이름 · 나쁨 · 수(설비 효과의 순은 `eqrank` 창 — 격자에는 없음) | baro/eqgrid/order.ts:6 |
| `cmp-grid-size` | 격자 크기 말 | **되살림(패치 · 12/1)** — 머리 줄 '칸 w×h px'(설비 · 모델 수는 이미 머리 줄) | baro/eqgridBody.tsx |
| `cmp-rank` · `cmp-funnel` | 순위 ↔ 깔때기 | **옮김** — `eqrank` 옵션 `view` | baro/eqrankBody.tsx:24 |
| Ranking `cmp-ranking` · `cmp-row` · `cmp-trend` · `cmp-none-row` | 설비 효과 순위 | **옮김** — `eqrank` 의 Forest 로 다시 그림(추세 화살표 포함) | baro/eqrankBody.tsx:30–56 |
| Funnel `cmp-funnel-svg` · `cmp-funnel-pt` · 분류 색 범례 | 깔때기 | **그대로** — `eqrank` | baro/eqrankBody.tsx:84–88 |
| Diagnosis 머리(설비 진단 — EQ · `cmp-to-roll` · ✕) · `cmp-diag-empty` | 진단 머리 · ③ 로 | **일부러 뺌** — 'its head · ✕ · ③ are the window's' | views/timeline/CompareView.tsx:124 · baro/eqsummaryBody.tsx:1–4 |
| Diagnosis 본문 `cmp-diag` · `cmp-diag-conclusion` · `cmp-factor` · `cmp-tests` · `cmp-trend-spark` · `cmp-position` · `cmp-rose` · `cmp-camlead*` · `cmp-whatif*` | 설비 진단 | **그대로** — `eqsummary` | baro/eqsummaryBody.tsx:41 |

## 4. ⑤ 원인 화면

옛 화면: `views/CauseView.tsx` · `views/cause/*`. 2판 창: `causean`(CauseView 를 그대로 — `inWindow` 일 때만 몇 부분을 끔 · 증거의 표 · 어골도 · Sankey 탭을 앞에 더함).

| 옛 화면 · 부품(data-testid 또는 부품 이름) | 하는 일 | 2판의 어디 | 근거(file:line) |
|---|---|---|---|
| TargetLine `cause-target` · `cause-level` · `cause-trend` · `cause-roll-list` | 대상 · 근거 수준 · 롤 | **그대로** | views/CauseView.tsx:193–204 |
| `cause-rolls-open` · `cause-rolls` | 롤 고르기 ▾ | **일부러 뺌** — 'in a window the explorer picks the rolls' | views/CauseView.tsx:196 |
| `cause-recent` | 같은 설비의 최근 10개 | **일부러 뺌** — 같은 까닭 | views/CauseView.tsx:197 |
| `cause-open-roll` · `cause-go-roll` | 롤 보기로 | **일부러 뺌** — 'its ③ buttons are not drawn'(리본 넘기기가 대신) | baro/causeBody.tsx:3–4 · views/CauseView.tsx:131,203 |
| `cause-empty` | 설비 없음 | **일부러 뺌** — 틀이 고를 것을 말함 | baro/causeBody.tsx:57 |
| `cause-missing` · `cause-busy` | 다른 설비 롤 뺌 · 다시 계산 중 | **그대로** | views/CauseView.tsx:137–138 |
| `cause-norolls` · `cause-norolls-recent` | 롤 없음 · 최근으로 | **그대로** | views/CauseView.tsx:140–142 · baro/causeBody.tsx:2–3 |
| `cause-norolls-roll` | 롤 보기에서 고르기 | **눌러 봄: 결함** — 창 안에서 누르면 원인 분석이 사라지고 '설비와 롤이 없습니다'만 남음 → **고침(패치 · 12/1)**: 창에서는 단추 없이 '탐색기에서 같은 설비의 롤을 고르세요' · [최근 n개로] 그대로 · 옛 틀 그대로 | views/CauseView.tsx:140 |
| `cause-found` · `cause-fam-*` · `cause-nothing` | 찾은 것 | **그대로** | views/CauseView.tsx:146–150 |
| Verdict `cause-verdict` · `cause-side-*` · `cause-verdict-word` · `cause-pct-line` · `cause-fam-note` · `cause-share` · `cause-cam-arrows` · `cause-cam-say` | 판정 | **그대로** | views/CauseView.tsx:218–268 |
| Candidates `cause-cands-*` · `cause-cand*` · `cause-tree-toggle` · `cause-tree` · `cause-tree-cand` | 후보 · 나무 | **그대로**(그림 탭에서는 접은 한 줄 `cause-cand-fold`) | views/CauseView.tsx:170–172,279–310 |
| Staircase `cause-stair` · `cause-stair-step` · `cause-case*` · `cause-case-list` · `cause-case-delete` | 근거 풀이 · 사례 | **그대로** | views/CauseView.tsx:343–365 |
| 탭 띠 `cause-tabs` · `cause-tab-*` | 근거 탭 | **그대로**(창은 증거의 표를 처음 탭으로) | views/CauseView.tsx:95,160–161 |
| 탭 본문 — 설비 대 롤(`cause-eqroll*` · `cause-judge`) · 롤 위치 · 사행(`cause-sway` · `cause-rel-cell`) · 카메라(`cause-camera` · `cause-cam-*`) · 설비 시간표 · 다시 시작 · 받침 · 비슷한 사례 · 먼저 확인할 것 · 자료(`cause-data` · `cause-settings-places` · `cause-cases`) | 근거 그림 · 표 | **그대로** | views/CauseView.tsx:383–486 |
| RollHistoryTable `cause-roll-history` · `rh-*` · `rh-save` · `rh-msg` | 롤 이력 입력 | **그대로** | views/CauseView.tsx:507–517 |
| EquipRecord `cause-equip-records` · `er-at` · `er-kind` · `er-memo` · `er-add` · `er-list` · `er-del` | 설비 기록 | **그대로** | views/CauseView.tsx:531–542 |
| CopyReport `cause-copy` | 보고서 복사 | **그대로**(리본 `cause.copy` · Markdown 도 창 처리기로) | views/CauseView.tsx:467,566 · baro/causeBody.tsx:42–45 · baro/ribbon.ts:80 |

## 5. 빠짐 목록

화면별 · 사용자가 먼저 볼 것부터. (Bar 의 현장 지적 여섯 = ★)

### ④ Bar
1. ★ LayerControl — 층 k 고르기(◀ ▶ · 슬라이더 · 번호) · [전체 표시+강조 · 단면 · 범위](views/BarView.tsx:604 · baro/bar3dBody.tsx:73) — ↑ ↓ 키만 남음.
2. ★ EventRail — 층 축 위 사건 · 추세 띠(views/BarView.tsx:597).
3. ★ RailOptions · 분석 표시 단추 · ◆ 결정 층 범례(views/BarView.tsx:534–540 · baro/barStore.ts:38,45).
4. ★ IndexStory — 형상 핵심 지수의 이야기(views/BarView.tsx:635).
5. IndexCards — 지수 카드(신호 세기 · 평소 배수 · 누르면 결론); barindex 표는 다른 꼴(views/BarView.tsx:634).
6. ★ TrendTable — 추세 구간 표(views/BarView.tsx:637).
7. 3D 층 툴팁 — 층 · t · 회전 · Δx/Δy · 측정의심 · GRADE(views/BarView.tsx:586–594).
8. ★ ⟲ ⟳ 90° 돌리기 단추(views/bar/ViewTools.tsx:41–42) — Q · E 키만.
9. ★ CompPicker — 3D 를 층 성분만으로(views/BarView.tsx:691–712).
10. [맞춤] — 3D 를 적층 상자에 다시(views/bar/ViewTools.tsx:43).
11. 프로파일의 추세 구간 적합선(views/BarView.tsx:598 · baro/barProfBody.tsx:38).
12. MarginCard — MARGIN 카드(views/BarView.tsx:633).
13. 카메라별 선 켜기 · 끄기 칩(views/bar/ViewTools.tsx:200–209 · baro/barStore.ts:46).
14. 3D 의 OFF 표시 모드(baro/barStore.ts:31).
15. 재생 속도 · ■ · '재생 N층' 배지(views/BarView.tsx:522–526 · baro/barStore.ts:20).
16. 3D 배지들 — 규격(한 변 mm / 규격 미지정) · 측정의심 · 기본 설계값 · 카메라 배치 · OFF 주의 · 실제 비율 · 분석 배지(views/BarView.tsx:561–581).
17. ContextBadges — 롤 안 순서 · 정지 뒤 · 주의 표지(views/bar/ConclusionLine.tsx:12–22).
18. ParityDiff — 홀/짝 분리 진단(views/BarView.tsx:642).
19. DetailIndices — 상세 지수 표(views/BarView.tsx:641).
20. face-chip — 보는 면 · 방위(views/bar/ViewTools.tsx:31).
21. gfx-banner — 그래픽 가속 꺼짐 경고(views/BarView.tsx:547).

### ③ 롤
1. 롤 매트릭스 색 범례 · 셀 표시 설명(Legend · CellLegend — views/RollView.tsx:606–612).
2. FP 연속 차트의 겹쳐 보기 창(OverlayView — baro/fprunCommands.ts:38, later).
3. FP 연속 차트의 구간 단추 다섯 — 이 구간 이어 보기 · 구간 값 맞춤 · 재생 · 이 구간 원인 · 구간 xlsx(views/roll/RollFpRun.tsx:918–925).
4. FP 연속 차트의 줄 이름 · 값 축 오른쪽 메뉴(views/roll/RollFpRun.tsx:761–777 · baro/fprunLink.ts:81).
5. FP 연속 차트의 점 단추 — 새 탭 · 이 bar 로 확대(views/roll/RollFpRun.tsx:934–935).
6. 롤 요약의 결론 조각 누르기(baro/cardsBody.tsx:78 · components/FragmentLine.tsx:10).
7. 층 히트맵의 [전체 범위](views/roll/LayerHeatmaps.tsx:359).
8. ~~Datum 추세의 [전체 범위] · [값 맞춤]~~ — 12/1 눌러 봄: 이미 도구 줄에 있음(틀린 줄).
9. 매트릭스의 [선택 영역 확대](views/roll/MatrixPanel.tsx:864).
10. 롤 경향의 [애니메이션 보기 (이 구간)](views/roll/RollTrend.tsx:181).
11. 규격 미지정 칩(views/RollView.tsx:409) · 롤 나누기 규칙 배지(views/roll/RollControl.tsx:17).
12. 등급 기준 한 번 알림 GradeNotice(views/RollView.tsx:472).

### ② 설비
1. 타임라인 창의 색 지수 고르기(views/timeline/TimelineView.tsx:327 · components/Shell.tsx:68).
2. 타임라인 창의 [처음 상태로](views/timeline/TimelineView.tsx:339) · 설비 비교 격자의 크기 말(views/timeline/CompareGrid.tsx:137).

### ⑤ 원인
- 없음(모름 하나: `cause-norolls-roll` 이 창 안에서 어디로 가는지).
