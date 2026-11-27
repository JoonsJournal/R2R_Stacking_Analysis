점검 요청: 있음 — **검토 S6-3 §3 · §5 고침 + §4 훑기** `8053df7`. **먼저 볼 파일**: `frontend/src/baro/barIndexBody.tsx`(zText · cleanBars · names · 열 머리 tip) · 사진 `docs/v070_reports/img/BL_camtbl_dark.png`
  - §3: ① 열 머리에 그 열의 MAD ② |z| ≥ 100 → '≫ +100'(툴팁에 참값) ③ 깨끗하지 않은 줄 ⚠ · 끝 줄은 깨끗한 bar 만('깨끗한 42 bar … — 3 bar 뺌') ④ 줄 이름 = 탐색기('Bar 13-NG1') · §5: 점 표의 강조 열 어둡게 → fill-hover · 본문 색.
  - §4 훑기: **찾음 0 곳** — 창마다 번호 / 자리를 `S6_걸음0_Bar분석.md` 끝 표에(히트맵의 `t_min[번호 − 1]` 은 엔진이 번호로 놓은 배열 — 섞임 아님).
  - 시험(빼면 짐 — 다섯 다 해 봄): barindex_check 14 · 단위 544. U-번호와 부딪치는 줄: 없음. 기다리는 동안 하는 것: 결론(차례).

점검 요청: 있음 — **검토 S6-2 §2a 의 고칠 것 둘 + 작은 것** `e1df27c`. **먼저 볼 파일**: `backend/app/barnorm.py`(why_not_clean · z_mad · _stamp)
  - ① z = MAD 몇 개(1.4826 뺌 · `z_mad`) — MAD 5 묶음에서 15 → 3 ② 답에 clean · why → 창의 머리에 '더미 섞임 가능 — 묶음 대비는 참고'(NG · 쓸 수 없음 · 더미 모름마다) · 작은 것: 설비 · 모델이 빈 bar 는 데이터 세트로만 · 도장에 엔진 지문.
  - 시험(빼면 짐): test_barnorm 6 · barindex_check 10(+ NG bar 의 줄). **43,000 bar 에서의 첫 셈**은 이 맥에 그 크기가 없음(가장 큰 것 30,362 — 1.14 초) → 현장에서 rc3 확인표에 한 줄로 넣을지 — 기본: 넣음(rc4 의 표 · 6단계 창은 rc3 에 없음). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **6단계 층 상세 첫 불** `791bcf9`. **먼저 볼 파일**: `frontend/src/baro/barShared.ts`(bar 를 묻기 · 번호 → 자리) · **사진 `docs/v070_reports/img/BL_barlayer_layer_d1920.png`(층 504 를 고른 때)**
  - FP 연속 차트에서 고른 층 → '층 543 상세'(번호 그대로 주면 544 — 해 봄으로 짐). 옮긴 값: Panels 의 selectedLayer 도(파일마다 MOVED_IN).
  - **사진에서 본 것(아직)**: rc8 의 층 그림의 글이 서로 겹치고 왼쪽 'FP1 TL' 이 잘림 — 240 px 에서 6.5 px 로 작아 보이지 않던 것을 창에서 560 px 로 키우니 드러남(크기와 무관한 rc8 의 꼴) → 이 창의 걸음 12 에 글을 고정 px 로 따로 그림. 잼은 0 · 0 · 0 이었음(SVG 글의 잼이 viewBox 의 줄임을 셈하지 않음 — 이 맞음도 알림).
  - 시험(빼면 짐): barlayer_check 4 · bar3d 8 · old_spec_map --run Panels 12 / 12 · 136 · 단위 544. U-번호와 부딪치는 줄: 없음. 다음: 결론(차례).

점검 요청: 있음 — **3D 첫 불의 잘못을 고침** `f1395cc`(받으신 `9aae508` 의 것 — 층 상세를 보며 스스로 찾음). 묶음은 층의 **번호**를, rc8 의 store 의 selectedLayer 는 그 bar 의 층 배열의 **자리**를 씀 → 3D 가 한 층 어긋나 그렸음(504 층 → 504 번째 자리 · 더미 · 홀짝이면 더 어긋남). host 가 번호 → 자리. 첫 불의 시험은 '묶음 → 몸'만 보아 못 잡았음 → 몸에 data-k · 서버의 층 목록과 견줌(번호를 그대로 주면 짐). bar3d_check 8 · 단위 544. 앞으로 옮기는 값마다 '번호인가 자리인가'를 barStore 의 줄에 적음.

점검 요청: 있음 — **6단계 걸음 2 나(여러 bar 의 물음)** `6ac4b33` · **형상 지수 — 여럿을 한 표로** `8704bf0`. **먼저 볼 파일**: `frontend/src/baro/barIndexBody.tsx` · **사진 `docs/v070_reports/img/BI_barindex_d1920.png`(롤 하나 45 bar 의 표)**
  - 줄 = bar · 열 = 지수(MAD · 색) · 지금 bar 표시 · 끝 줄 = 가운데(범위). 물음은 한 번(200 bar 0.44 초). 띄운 서버가 잡은 것: main 에 BaseModel 가져오기가 없어 서버가 안 뜸(ruff · 단위 시험은 못 잡음) → API 시험을 더함.
  - 본 것: 이 롤의 **비틀림이 묶음의 보통보다 +40 ~ +115 MAD**(거의 모든 bar) — 합성 데이터의 꼴(묶음의 MAD 가 아주 작음). 현장 수(11/30)로 다시.
  - 시험(빼면 짐): barindex_check 9 · test_barnorm 5 · 사진 넷 0 · 0 · 0 · 단위 544. U-번호와 부딪치는 줄: 없음. 다음: 층 상세(차례).

점검 요청: 있음 — **6단계 형상 지수 첫 불** `e992949`(U-140 — 앞의 `3da44b2` 의 물음을 씀). **먼저 볼 파일**: `frontend/src/baro/barIndexBody.tsx` · **사진 `docs/v070_reports/img/BI_barindex_d1920.png`(직접 보아 주실 것)**
  - 지수마다 값 · 보통 값 대비(MAD · 부호 · 색) · 전체 백분위 · 견준 묶음 · 판정의 말 없음. 본보기: Bar1 의 비틀림 +39.9 MAD · 전체 84 %(그 묶음이 좁음 — 둘을 함께 보여야 하는 까닭).
  - 시험(빼면 짐): barindex_check 다섯(표의 줄을 열로 줄이면 짐 — 해 봄) · 사진 둘 0 · 0 · 0 · 단위 544. 물음: 4 MAD 에서 색이 가득 — 기본: 그대로(11/30 의 수로 다시). U-번호와 부딪치는 줄: 없음.
  - 다음: 형상 지수의 '여럿을 한 표로'(줄 = bar · 합한 줄) → 층 상세 → 결론. 3D 의 S6-2 §3 넷은 3D 의 나머지에서.

점검 요청: 있음 — **6단계 걸음 2 가 · U-140 의 물음(app)** `bdb4ebc`. **먼저 볼 파일**: `backend/app/barnorm.py`(머리말 — 깨끗한 bar · 가운데 + MAD · 부호 · 20 개에서 넓힘 · 도장)
  - `GET /bars/u/{uid}/norm` — 지수마다 값 · 묶음(level · n) · 가운데 · MAD · z(MAD 몇 개 · 부호) · 전체 백분위. 롤 874: 처음 1.14 초 · 뒤 0.17 초 · 있는 지수 17 / 22.
  - 아직 모르는 것: 시작 층이 어긋난 bar(조사의 '섞임')는 받는 곳이 표시하지 않아 거르지 못함(머리말에 적음). MAD 0 이면 z 없음(백분위만).
  - 시험(빼면 짐): test_barnorm 셋. 엔진 0 줄. U-번호와 부딪치는 줄: 없음. 다음: 형상 지수 창(값 · 묶음 대비 · 전체 백분위 셋을 함께 · 판정 말 없음) — 3D 첫 불의 검토 뒤.

점검 요청: 있음 — **6단계 걸음 3 · 4 — 3D 보기의 첫 불** `9aae508`. **먼저 볼 파일**: `frontend/src/baro/bar3dBody.tsx` · **사진 `docs/v070_reports/img/B3_bar3d_d1920.png`(직접 보아 주실 것 — PRECHECK_6 §6)**
  - PRECHECK_6 §3 의 재기: ① WebGL 문맥 — 3D 창 여섯 × 열기 · 닫기 열 번: 살아 있는 문맥 잃음 0 · 브라우저의 '너무 많음' 0 · 닫을 때 three 가 돌려줌 59 ③ 테마 — 바탕이 따라감(130 ↔ 765) ④ 첫 캔버스 75 ms · 다음 bar 25 ms ⑤ 문은 값으로(data-uid · data-layers · 문맥 살아 있음). **② ④ 도 잼(뒤 commit)**: 경계를 끄는 동안 캔버스 크기 바뀜 2 번 · 놓은 뒤 창과 같음 · 돌리는 동안 초당 60(헤드리스). **아직**: ⑥ 그림 내보내기 · ⑦ 홀짝 갈라짐 · ⑧ 자동 맞춤 · ⑨ 더미(3D 에 보이지 않음 — 지금 bar 의 층만).
  - 정직하게: 'FP 연속 차트에서 고른 층 → 3D' 의 브라우저 시험은 몸의 data-layer(묶음 → 몸)까지 — Bar3D 안(WebGL)이 그 층을 쓰는 것은 소스 시험(barStore MOVED)이 지킴.
  - 시험(빼면 짐): bar3d_check 6 · ui_measure 넷 0 · 0 · 0 · 단위 544. 어림(PRECHECK §7): 첫 불이 빨리 섬 — 12/3 그대로. U-번호와 부딪치는 줄: 없음. 다음: 걸음 3 의 나머지(②④⑥ 재기) · 형상 지수.

점검 요청: 있음 — **6단계 걸음 1 나** `40a8869`(값 하나씩의 길 · 첫 값 selectedLayer). **먼저 볼 파일**: `frontend/src/lib/barHost.ts` · `frontend/src/views/bar/Bar3D.tsx`(Stack 의 한 줄)
  - useBarUI: host 없으면 옛 store 그대로(같은 구독) · 있으면 host 의 값(옛 store 를 듣지 않음). host 는 3D 첫 불(걸음 3)에서 — 그때 묶음의 고름을 줌.
  - 시험(빼면 짐): barStore.test +1 · old_spec_map --run Bar3D 4 / 4 · 48 · 단위 544. U-번호와 부딪치는 줄: 없음. 다음: **3D 첫 불(걸음 3 · 4)** — bar3d 종류 · 몸 · host(selectedLayer = 묶음) · PRECHECK_6 §3 의 재기 · 어둡게 사진.

점검 요청: 있음 — **검토 S6-1 의 셋** `2901d61` → scenario_walk 의 뜻한 4xx 목록(403 catalog · 409 bars — 밖의 것은 짐) · U-140 표에 탐색기 거르개 · 내보내기 · 7단계 줄 · **애니메이션 2.1 초를 나눠 잼**(G5_표 §5): 시간은 서버의 `fp-layers`(차가울 때 3.7 초) · 번들 48 ms · 그동안 rc8 의 기다림 줄이 300 ms 부터 보임(F4 의 진행 줄은 아님 · 글의 '1 ~ 2초'는 차가울 때와 다름) — 물음: 2판에서 틀의 진행 줄로 — 기본: rc3 뒤. U-번호와 부딪치는 줄: 없음. 다음: 6단계 걸음 1 나(selectedLayer).

점검 요청: 있음 — **U-140 쓰는 곳의 표 첫판** `18446b2` → `docs/v070_reports/S6_U140_쓰는곳.md`(파일 단위 — (가) 2판의 라벨 · 색 일곱 곳 · (나) 서버의 문장 · (다) 같은 숫자의 문 셋 · 엔진 0 줄). **기다림 00:07 ~**: 검토 전 넷(G5 ① ④ · ③ · 6단계 걸음 1 가 · 이 표) → fg.

점검 요청: 있음 — **G5 조건 ③ 시나리오 30 분** → `G5_표.md` §6(+ `scripts/scenario_walk_check.cjs`) · **6단계 걸음 1 가(값의 몫의 표)** `3dfaab9`.
  - ③: 1,559 걸음 · 쪽 오류 0 · 5xx 0 · 막힘 0 · 서버 경고 0 · 콘솔 16 = 모두 뜻한 4xx(시험 DB 읽기 계정의 권한 403 · 17 층 bar 의 409). 물음: 문을 '코드가 낸 오류 0'으로 — 기본: 그렇게.
  - 걸음 1 가: Bar 화면이 쓰는 옛 store 값 54 의 주인 표(`baro/barStore.ts`) · 시험 둘(하나를 빼면 짐). 아직 코드가 쓰지 않음 — 다음: 값을 하나씩(selectedLayer 먼저) 그때마다 옛 틀의 문.
  - U-번호와 부딪치는 줄: 없음.

읽음(00:15): **`PRECHECK_6`(6단계 사전 검토 = START_S6)** — 차례: 걸음 1(값의 몫) → **3D 보기의 첫 불(걸음 3 · 4 — 어둡게 사진 · §3 의 재기)** → 형상 지수 → 층 상세 → 결론 → 요인 폭포 → 층 성분 → 상면 겹침 → FP 모두 → 3D 의 나머지. 값의 몫에 넷 더함(층은 제품 층 번호로 맞춤 · bar 여럿 = 지금 bar + ‹ i / k › · 형상 지수는 한 표 · hoverLayer 는 가리킴 · rAF · 옛 store 의 값은 하나씩 · 그때마다 옛 틀의 문). 3D 의 함정 아홉(WebGL 문맥 · 크기 · 테마 · 빠르기 · 헤드리스는 값으로 · 내보내기 · 홀짝 갈라짐 · 자동 맞춤 · 더미는 3D 에 보이지 않음). **U-140: 걸음 2 에 라벨 · 기준을 쓰는 곳의 표를 먼저**(이미 받은 창에도 보임 — 한 함수로) · 보통 값 = 깨끗한 bar · 가운데 + MAD · 부호 있게 · 20 개 아래면 넓힘 · 값 · 묶음 대비 · 전체 백분위 셋을 함께. 목표 12/3(3D 첫 불 뒤 다시 셈) · rc3 에는 6단계의 것을 싣지 않음. → **G5 의 ③(도는 중) 뒤 6단계 걸음 1.**

점검 요청: 있음 — **G5 조건 ① · ④** `af6fb0c`(애니메이션 몸) · `64d470b`(**core 두 줄** — 넘겨 보는 창이 pageMax 를 넘을 때) · `7a4ea7e`(롤 경향의 데이터 세트) · `d9e95c6`(여는 때 표). **먼저 볼 파일**: `frontend/src/core/app/winState.ts` · `docs/v070_reports/G5_표.md` §5
  - ① 애니메이션 몸에는 재생 줄 · 속도 · 진행 띠만(그리는 법은 창의 옵션). ④ 롤 874 에서 열넷 — 둘째는 모두 150 ms 안 · 첫째에서 넘는 다섯은 서버의 셈(애니메이션 2.1 초) · 오류 0.
  - **④ 를 하며 찾은 것 둘(고침)**: FP 차트에 롤 둘(bar 114 > pageMax 100) → 머리만 '1 / 114' · **빈 몸**(core: 넘침 말로) · 애니메이션의 진단 줄이 데이터 세트 없이 물어 **422 · 콘솔 오류**(창의 데이터 세트를 실음 — 애니메이션 걸음 2 에서 '걸음 3 에서'라 하고 빠뜨린 것).
  - 문의 서버: 다시 켠 뒤 DB 비밀번호 없이 띄워 상태 줄의 ping 이 422 → 현장처럼 `R2R_DB_PW_HOME` 을 docker/.env 에서 읽어 줌(찍지 않음 — ③ 의 2 분 시험이 잡음).
  - 시험(빼면 짐): winState.test +1 · anim_check 19 · open_time_check(오류 2 → 0) · fpchart 31 · trend 8 · old_spec_map 7 / 7 · 102 · 단위 541. **③ 시나리오 30 분 — 도는 중**(씨앗 1127). U-번호와 부딪치는 줄: 없음.

**옛 틀 e2e 전부(11/27 밤 · worktree `/tmp/e2ewt` @ `7e4d182` · R2R_REQUIRE_DB=1)**: **871 지남 · 짐 0 · 건너뜀 8 · 흔들림 1**(`datum.spec` [seoul] — 다시 해 지남 · 다시 돌려 봄) · 32 분. `eaa6e6a` 뒤 바뀐 LayerHeatmaps · AnimWindow · theme 를 모두 지남.
**G5 받음 · 조건 넷**(`REVIEW_G5` · `RETRO_5` 읽음 22:50): ① 켬은 rc3 뒤 12/2 까지 — 그 앞에 애니메이션 몸의 '어떻게 그릴지' 줄(편차 배율 · 잔상 · 자취 · 잇는 선)을 창의 옵션 자리로 ② 월 밤 rc3 의 문 ③ **시나리오(엉뚱한 길) 무작위 30 분**(2판 · 롤 874 · 콘솔 오류 0 · 서버 경고 0 · 막힘 0 — 주말) ④ **큰 데이터 세트에서 창 열넷의 여는 때 표**(첫 그림까지 ms · 어둡게 — rc3 앞). 6단계: RETRO §5 대로 **3D 부터**(걸음 0 초안의 기본 차례를 바꿈) · 걸음 0 뒤 버리는 실험 하나.

**걸음 15(켬) 준비 끝**: 가지 `prep/v07-done-after-rc3` 의 `a8dd00b`(Datum · 층 히트맵 · 애니메이션 done · order6Options.test · 단위 540 · 내준 판에서 셋 모두 창으로 열림을 봄) — **rc3 자른 뒤(12/1 04:00 뒤) feat/v0.7 로 cherry-pick**. feat/v0.7 에는 아직 넣지 않음(CHECK_rc3 18).

점검 요청: 있음 — **6단계 걸음 0 초안** `82978c4` → `docs/v070_reports/S6_걸음0_Bar분석.md`(코드 0 줄 · G5 뒤 사전 검토용).
  - 창 여덟 · **옛 store 를 부품끼리 나눠 씀 — 값마다 누구의 것(§1 표)** · 겹친 조작의 표 · U-140 · 더미 섞임 · 홀짝 갈라짐 · 현장의 수 칸 아홉(11/30) · 어림 6 ~ 8 일 · 여쭐 것 넷(기본: 작은 것부터 · 3D 끝 · 표 그대로 · k 는 조사 뒤 · FP 모두만 새 창).
  - U-번호와 부딪치는 줄: 없음. 다음(토 11/28): 걸음 15(켬)의 준비 — Datum · 히트맵 · 애니메이션(rc3 뒤에 켬) · 월 밤 rc3 준비.

점검 요청: 있음 — **Datum 추세 걸음 14(같은 숫자의 문)** `9fe5d93` · G5 표의 Datum 줄을 고침. **먼저 볼 파일**: `scripts/datum_same_check.cjs`
  - rc8 의 롤 화면 datum 탭과: 줄 · bar 105 · 점 1,242(툴팁의 수) · 변화점 12 · ρ · 결론 — 같음. 시험(빼면 짐): 2판 창에 롤 하나만 주면 짐(해 봄). 걸음 15(켬)는 rc3 뒤(기본).
  - U-번호와 부딪치는 줄: 없음. **기다림 21:10 ~**: 읽지 않은 단위 넷(차례 8 걸음 5 · 애니메이션 걸음 7 · G5 표 · Datum 걸음 14) → 새 코드 멈춤 · fg 로.

점검 요청: 있음 — **애니메이션 걸음 7(묶음의 구간)** `95eb309` · **G5 준비 끝** `032e245` → `docs/v070_reports/G5_표.md`(창 열넷 · 창 밖 · 아직 · R5 초안).
  - 걸음 7: FP 연속 차트에서 끈 구간 → 애니메이션의 재생 구간(25,200 → 5,054) · Esc 로 풀면 전체. 시험(빼면 짐): anim_check 18 · old_spec_map 7 / 7 · 102 · 단위 540.
  - G5 표를 만들며 찾은 것: **Datum 추세의 걸음 14(같은 숫자의 문) · 15(켬)를 하지 않았음** → 토 11/28 에 함(rc3 에 넣을지 여쭘 — 기본: rc3 에는 옛 틀의 탭 그대로 · 켬은 히트맵 · 애니메이션과 함께 rc3 뒤).
  - U-번호와 부딪치는 줄: 없음. 차례 8 끝 → **G5 준비 끝**(검토자께서 사용자께 Fable 로 바꿔 주시라고 여쭈심 — S5-35 §4 ④).

점검 요청: 있음 — **차례 8 걸음 5 옵션의 규칙** `c539be6`(글 + 시험 · core 0 줄). **먼저 볼 파일**: `docs/v070/arch/ARCH_05_창과_명령.md` 6.2 끝의 표 · `frontend/src/baro/optionRules.test.ts`
  - R1 ~ R7 + 글을 ARCH_05 6.2 에(규칙마다 지키는 시험). 시험 넷 — 찾은 것: **FP 차트의 도구 줄도 11**('옵션' 이 ⋯ 로 — FP 연속 차트와 같은 꼴 · 지금까지 적힌 적 없음) → 시험에 이름으로 둠. 물음: 그대로 둘지 — 기본: 그대로(S5-21a 와 같음).
  - 시험(빼면 짐): optionRules 넷(리본에만 둔 옵션 → 짐 · 해 봄) · 단위 540. U-번호와 부딪치는 줄: 없음. 다음: 차례 8 끝 → 애니메이션 걸음 7(done 은 rc3 뒤) · 월 밤 준비.

**다시 켠 뒤 11/27 20:51 ~**: 스왑 **0 / 0 GB**(전 6.50) · 빈 메모리 0.1 GB · 압축 6.2 GB · 세마포어 0 · 문 둘 다시 띄움(/tmp 가 비어 다시 빌드) — **처음 띄운 것이 틀렸음 둘**: ① 미리 보기에 `R2R_API_PORT` 를 빠뜨려 /api 가 8011 로 감 ② backend 를 `app.web:app`(번들의 한 포트 서버 — /api 아래)로 띄워 /datasets 가 HTML → 탐색기가 빔(v07_check 24 / 25 — 이 줄에 처음 적은 '25 / 25'는 고치기 전의 틀린 말) → `app.main:app` · `R2R_API_PORT` 로 다시 → **v07_check 8050 · 8048 모두 25 / 25**. S5-34 읽음 — 넓이 · 자리 · 걸음 4 · theme (가) · 애니 6 다 모두 받음. 읽지 않은 것: 그리드 Enter 하나. 다음: 차례 8 걸음 5(옵션의 규칙 — 글 + core 시험 하나).

**다시 켜기 준비 끝 11/27 20:43** (S5-34a · M-8 · 사용자 결정 20:31) — 하던 것(그리드 Enter)은 commit `f9c630a` · 점검 요청 `f8c2be9` 로 끝남(stash 없음). 내린 것: 문 둘(8048 + 8061 · 8050 + 8062) · 옛 rc2 미리 보기(8049 — rc2wt) · 헤드리스 브라우저 · 도는 시험 — 듣는 포트 0. `git status`: 바뀐 파일 0 · 올리지 않은 commit 0 · 사용자의 untracked 28 그대로.
**다시 켠 뒤 할 것(차례)**: ① 스왑 · 빈 메모리 · 세마포어를 다시 재어 여기에 ② 문 둘을 다시 띄움(backend 8061 · 8062 + `/tmp/dist_after` → 8048 · `VITE_R2R_WORK=1` 빌드 `/tmp/dist_b` → 8050 — /tmp 가 비었으면 다시 빌드) ③ 검토 기다림(읽지 않은 단위 넷: 애니메이션 걸음 6 다 · theme (가) · 작업판 넓이 · 자리 · 걸음 4 · 그리드 Enter) — fg 로 10 분마다 ④ 받은 뒤: 애니메이션 걸음 7 · 월 11/30 밤 옛 틀 e2e 전부(worktree) · rc3 준비(server_quiet · menu_sweep · CHECK_rc3 · ZIP).

점검 요청: 있음 — **S5-33 §3 그리드 Enter** `f9c630a`(**core** 넷 줄 — 읽어 주실 것). **먼저 볼 파일**: `frontend/src/core/app/keys.ts`(Enter 에 지금 것) · `frontend/src/core/app/commands.ts`(open.default 의 key · when)
  - 칸을 고르고 Enter → 그 칸의 첫 창(매트릭스 칸 → FP 차트). when 이 모음 대신 여는 대상(subject)으로 따짐 — 퀵 메뉴의 여는 줄에도 같은 규칙(밖의 것을 누르면 그것으로 따짐).
  - 시험(빼면 짐): app.test +1 · grid_enter_check 4(hit · when 을 각각 빼 봄) · matrix 24 · detail_menu 40 · **menu_sweep 674 · 실패 0** · 2판 아홉 · 단위 536. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **차례 8 걸음 4** `deee541`(**core** · 걸음 2 · 3 의 물음 둘을 기본 답으로: 끌기는 창의 min 에서 멈춤 · 퀵 메뉴 '다음 칸과 바꾸기' · '다음 작업판으로'). **먼저 볼 파일**: `frontend/src/core/frame/parts.tsx`(Board 의 lim) · `frontend/src/core/app/FrameApp.tsx`(winPlaceLine)
  - 시험(빼면 짐): board_width 7 · board_place 7(둘을 빼 봄) · 2판 열 · 단위 536. U-번호와 부딪치는 줄: 없음.
  - **기다림 20:00 ~**: 읽지 않은 단위 넷(애니메이션 걸음 6 다 `db2f24b` · theme (가) `75b8679` · 작업판 넓이 · 자리 · 걸음 4 `336f4f1` `4f5782b` `deee541` — 한 곳) → 새 코드 멈춤 · fg 로 10 분마다.

점검 요청: 있음 — **차례 8 걸음 3 창의 자리** `fec0203`(**core** — 읽어 주실 것 · 걸음 2 와 같은 곳). **먼저 볼 파일**: `frontend/src/core/ws/board.ts`(placeWindow) · `frontend/src/core/frame/parts.tsx`(WindowBox 머리 끌기)
  - 머리를 끌어 같은 판의 창 · 빈 칸에 → 자리 바꿈 · 다른 판의 탭에 → 그 판으로(꽉 차면 말함). 시험(빼면 짐): board.test +1 · board_place_check 6(셋이 짐) · 2판 열 · 단위 536.
  - 물음: ① 퀵 메뉴 '칸 바꾸기 ▸'(마우스 없이) — 기본: 걸음 4 에서 · ② 걸음 2 의 물음(min 에서 멈춤)도 걸음 4 에서. U-번호와 부딪치는 줄: 없음.
  - 기다리는 동안 하는 것: 읽지 않은 것 넷(애니메이션 걸음 6 다 · theme (가) · 작업판 넓이 + 자리) → 새 코드 멈추고 10 분마다 읽음(fg) · 월요일 밤의 옛 틀 e2e 준비.

점검 요청: 있음 — **차례 8 걸음 2 작업판 넓이** `f789169`(**core** — 읽어 주실 것). **먼저 볼 파일**: `frontend/src/core/ws/board.ts`(setRatio) · `frontend/src/core/frame/parts.tsx`(Board — 경계 띠 · 끌기)
  - 끌기 → 놓을 때 act 하나 · 0.2 ~ 0.8 · 두 번 누르면 반 · 반 · 판에 둠. 시험(빼면 짐): board.test +1 · board_width_check 6(ratio 를 넘기지 않으면 셋이 짐) · 보드 시험 넷 · 단위 535.
  - 물음: 창의 min(애니메이션 420 × 320 …)보다 좁게 끌 수 있음 — 지금은 창의 몸이 스크롤. (가) 끌기를 두 창의 min 에서 멈춤 · (나) 그대로 — 기본: (가)를 걸음 3(자리) 때 함께. U-번호와 부딪치는 줄: 없음. 다음: 걸음 3(자리 — 창 머리를 끌어 칸 바꾸기 · core +50).

점검 요청: 있음 — **S5-33 §4 (가)** `75b8679`(rc8 의 theme() 가 2판의 어둡게를 앎 · 한 줄) · 사진 열넷 `docs/v070_reports/img/DK_*_d1920.png`(받은 창 · 어둡게 1920 — 모두 0 · 0 · 0). **먼저 볼 파일**: `frontend/src/lib/theme.ts` · `scripts/dark_canvas_check.cjs`
  - 시험(빼면 짐): lib/theme.test 둘(고침을 빼 봄). dark_canvas_check 는 **고치기 전에도 모두 지남**(받은 창이 이미 2판의 이름으로 칠해 밝은 띠가 없었음 — 이 고침은 이름 없이 rc8 의 ink · 띠를 쓰는 곳의 안전망) → 문으로만 둠. old_spec_map 2 / 2 · 26 · 2판 열 · 단위 534.
  - **§3 Enter 확인**: 매트릭스 칸을 누른 뒤 Enter → 아무것도 열리지 않음 — **고치기 전에도 같음**(초점이 body · Enter 에 걸린 명령이 없음 · 나무의 Enter 만 엶) → 이 막음과 무관. 물음: 격자 창에서 Enter = 그 칸의 첫 창(open.default)을 새로 넣을지 — 기본: 넣음(차례 8 뒤 · core +10 쯤 · 점검 요청). 틀의 [?](map.ts)에는 Enter 가 이미 적혀 있음.
  - U-번호와 부딪치는 줄: 없음. 다음: 차례 8 걸음 2(넓이) · 애니메이션 걸음 7(done 은 rc3 뒤).

**저녁 점검(U-134) 11/27 19:20**: **스왑 6.50 / 7.17 GB(5.0 을 넘음 — 사용자께 여쭘: 다시 켜기)** · 빈 메모리 0.4 GB · 압축 6.8 GB · 세마포어 154 쓰임(10,000 중) · 서버는 문 둘(8048 + 8061 · 8050 + 8062)만 · 헤드리스 브라우저 1(이때 돌던 시험) · 남은 시험 프로세스 없음.
**주말의 차례(rc3 = 12/1 화 04:00)**: 다시 켜기 — 기본안 **토 11/28 아침**(사용자께서 정해 주실 것 · 켠 뒤 문 둘을 다시 띄우고 스왑을 다시 잼) · 토 ~ 일: 차례 8 걸음 2(넓이) · S5-33 §4 의 사진(받은 창 어둡게 1920 — 이미 찍는 중) · 애니메이션 걸음 7 · **월 11/30 밤**: 옛 틀 e2e 전부(worktree · R2R_REQUIRE_DB=1) · server_quiet_check · menu_sweep · CHECK_rc3 를 다시 · make_bundle 로 ZIP 을 지어 봄 → **화 12/1 04:00 rc3 자름**.

점검 요청: 있음 — **애니메이션 걸음 6**(`04d00ff` 겹친 것 · 롤 이름 · `e6e9e22` 글 열쇠 45 · `91dd80a` 어둡게 · 12 px · 사진 넷). **먼저 볼 파일**: `frontend/src/lib/animDraw.ts`(ink · small) · 사진 `docs/v070_reports/img/AN_anim_d1920.png`
  - 2판 창: rc8 의 머리 · 값 종류 · 홀짝 · NG · 표시 · 키 안내 · 재생 단위를 그리지 않음 · 롤 이름만 · 글 45 = term · 캔버스는 창의 색 · 12 px · 재생 막대 어둡게. 옛 틀 그대로.
  - 시험(빼면 짐): anim_check 16 · animWords 둘(term 하나를 빼 봄 — heatWords 도 이번에 빼 보아 확인: 걸음 13 의 commit 에 적은 것을 그때는 해 보지 않았음) · ui_measure 넷(어둡게 0 · 0 · 0) · old_spec_map 7 / 7 · 102 · 단위 532.
  - 물음: 밝게에서 FP2 이름(2판의 카메라 색 baro-cam-bl 의 밝은 초록)이 12 px 3.09 : 1 — (가) 카메라 이름만 더 어두운 같은 색조로 · (나) 그대로(카메라의 색이 뜻) — 기본: (나). U-번호와 부딪치는 줄: 없음. 다음: 걸음 7(done 은 rc3 뒤) · 차례 8 걸음 2(넓이) · 20:00 저녁 점검.

점검 요청: 있음 — **애니메이션 걸음 5(재생 머리)** `6b73fb8`(core 0 줄). **먼저 볼 파일**: `frontend/src/baro/fprunLink.ts`(setPlay) · `frontend/src/baro/fprunBody.tsx`(playing)
  - 2판 애니메이션의 재생 머리 · 상태 → 묶음의 보기(살아 있는 값) → 같은 묶음 FP 연속 차트의 재생 선. 옛 틀 그대로.
  - 시험(빼면 짐): anim_check 15(setPlay 를 빼 봄) · old_spec_map --run 7 / 7 · 102(winLink.ts 에 걸린 spec 은 표에 없음 — 고친 것은 선택적 필드 하나) · 2판 다섯 · 단위 530. U-번호와 부딪치는 줄: 없음. 다음: 걸음 6(글 열쇠 · 사진) · 20:00 저녁 점검 · 차례 8 걸음 2.

점검 요청: 있음 — **S5-31 §3** `e8b2132`(Space 단추 · **core 1 줄**) · `d7ded91`(사진 셋 · **core 1 줄**). **먼저 볼 파일**: `frontend/src/core/app/keys.ts` · `frontend/src/core/app/world.ts`(테마를 그리기 앞에) · 사진 `docs/v070_reports/img/HM_heat_d1920.png`
  - Space: 초점 둔 단추에서 맞춤 + 재생이 함께 일어났음(시험이 잡음) → 단추의 것만. 사진 ①: 밝은 띠는 빈 칸이 아니라 **값 0 근처의 나뉨 색 가운데(#ECEEF1)** — 2판 창에서 rc8 의 옛 theme() 가 늘 '밝게'(shell=new 만 어둡게로 앎) + **core: 테마를 렌더 뒤 effect 에서만 두어 테마를 바꾸면 캔버스가 옛 테마로 남음** → 둘 다 고침. ② 설명 줄은 걸음 7 에서 빠뜨린 것(뜻한 것 아님) — 지움 · 색 범위는 창의 옵션. ③ 롤 이름만.
  - 시험(빼면 짐): anim_check 14 · heat_check 12(어둡게 띠 · core 줄을 빼 봄) · 2판 열 · old_spec_map 18 / 18 · 300 · 사진 넷 0 · 0 · 0 · 단위 530.
  - 물음: 같은 까닭(rc8 의 theme() 가 2판을 모름)으로 FP 연속 차트 · Datum · 매트릭스의 rc8 캔버스도 어둡게에서 밝은 중립색일 수 있음 — (가) theme() 가 shell=v07 의 어둡게도 앎(한 줄 · 받은 창의 사진을 모두 다시) · (나) 창마다 사진 때 — 기본: (나). U-번호와 부딪치는 줄: 없음. 다음: 걸음 15(켬)는 rc3 뒤 · 차례 8 걸음 2(넓이) · 20:00 저녁 점검.

점검 요청: 있음 — **애니메이션 걸음 4** `ff6f591`(묶음의 bar · 틀의 툴팁 · 퀵 메뉴). **먼저 볼 파일**: `frontend/src/views/roll/AnimWindow.tsx`(LS — 옛 모듈 / 창의 연결)
  - 2판 창: 고름 · 재생 머리 · ④ 는 창의 연결로 — 옛 틀의 다른 창으로 보내지 않음. 탐색기의 bar → 애니메이션 · 멈춘 bar → 묶음의 지금 bar · 툴팁 · 퀵 메뉴는 틀의 것. 시험용 data-pts(2판 · 멈춤에서만).
  - 시험(빼면 짐): anim_check 열셋(둘을 빼 봄) · old_spec_map --run 7 / 7 · 102 · 2판 셋 · 단위 530. 물음: 묶음의 재생 머리(FP 연속 차트의 재생 선)를 2판에서 이을지 — 기본: 걸음 5 에서(묶음의 보기 'playing' · ptr). U-번호와 부딪치는 줄: 없음. 다음: 걸음 5(재생 머리 · 구간) · 6(글 열쇠 · 사진).

점검 요청: 있음 — **애니메이션 걸음 3(키)** `11a4164` · **core 1 줄**(읽어 주실 것). **먼저 볼 파일**: `frontend/src/core/commands/registry.ts`(keyName — 빈칸 키 = 'Space') · `frontend/src/baro/animCommands.ts`
  - rc8 의 키 아홉 → 창의 명령(애니메이션 창이 쓰는 창일 때만 · 다른 창에서는 꺼짐 — 키가 아무것도 하지 않음). core: 빈칸 키는 trim 으로 이름이 없었음 → 'Space'.
  - 시험(빼면 짐): commands.test +1 · anim_check 아홉(core 고침을 빼면 Space 가 짐) · old_spec_map --run 7 / 7 · 102 · 2판 다섯(91) · 단위 530.
  - 물음: ← → 가 전역 키 — 다른 창이 나중에 같은 키를 쓰면 defineCommands 가 막음(한 키 한 명령) → 그때 '쓰는 창의 종류마다 키' 로 core 를 넓힐지 — 기본: 그때 여쭘. U-번호와 부딪치는 줄: 없음. 다음: 걸음 4(묶음의 bar · 구간 · 툴팁 · 퀵 메뉴 · 글).

점검 요청: 있음 — **애니메이션 걸음 2(몸)** `7bd8c18`. **먼저 볼 파일**: `frontend/src/baro/animBody.tsx` · `frontend/src/views/roll/AnimWindow.tsx`(H · V.hosted 의 곳)
  - rc8 의 창을 2판 창에(메모리 라우터의 주소 · 옵션 17 · 홀짝 · 데이터 세트). 처음에 useWinView 를 써서 옛 틀이 재생 중 다시 그려짐 → rc6_anim #24 가 잡음 → 문맥을 바로 읽음(옛 틀은 아무것도 듣지 않음).
  - 시험(빼면 짐): anim_check 일곱 · old_spec_map --run 7 / 7 · 102 · v070_g4 6 · 단위 530. 다음: 걸음 3(키 = 틀의 명령 · 묶음의 bar · 구간) · 4(툴팁 · 퀵 메뉴 · 글). 물음: rollTrend(진단 줄)는 아직 API 의 데이터 세트 — 기본: 걸음 3 에서 데이터 세트를 실음. U-번호와 부딪치는 줄: 없음.

읽음(16:46): `NOTE_1127_bar_조사` 5.5 — **U-140**(사용자 11/27 16:28) 받아 둠: 형상 기준 = 같은 설비 x 모델 안의 보통 값 대비(기본) + 깨끗한 bar 의 백분위 함께 · 라벨 = 가장 큰 종류 하나나 둘 · 홀짝 엇갈림 = 판정은 '엇갈림 변동'(그 설비 x 모델의 보통 대비) · AB_STACK 대비는 7단계에 값으로만 · 엔진 0 줄(화면 · app 에서) · 값은 12/1. → 6단계 걸음 0 의 첫 절. 지금 할 코드 없음.

점검 요청: 있음 — **U-135 불러오기 줄** `6bce647`(S5-30 §4) · **층 히트맵 걸음 14** `c23b28e`. **먼저 볼 파일**: `backend/app/jobs/__init__.py`(dummy_estimated_line) · `scripts/heat_same_check.cjs` · 사진 `docs/v070_reports/img/HM_heat_{d,l}{1920,1366}.png`
  - U-135: 셈은 있었으나 불러오기 기록에 말하지 않았음 → "더미(추정): 기록이 없는 bar k개에서 더미 층 r개를 FP 로 찾아 가름" · CHECK_rc3 19. '기록과의 맞음 %'는 rc3 에서 셀 수 없음(기록이 있는 bar 는 추정하지 않음) → 물음: 맞음은 NOTE_1127 의 조사 도구 수(1.5 % · 4.8 %)로 둠 — 기본: 그렇게. 
  - 걸음 14: rc8 의 쪽과 같은 숫자(판 · bar 104 의 차례 · 색 범위의 끝 · 기준 · 반복 · 무늬 · 툴팁 아홉). 걸음 15(켬)는 rc3 자른 뒤. 사진에서 본 것: 판 왼쪽의 롤 이름이 'R00101000@2' 로 잘림 — rc8 도 같음(고치지 않음 · rc4 의 사진 때 다시).
  - 시험(빼면 짐): test_db_load_api +1(줄을 빼 봄 → 짐) · heat_same_check 여섯(처음 값 ty → 둘이 짐) · 관련 backend 30. U-번호와 부딪치는 줄: 없음. 기다리는 동안 하는 것: 애니메이션 걸음 2 ~ · 20:00 저녁 점검.

읽음(16:25): `NOTE_1127_bar_조사` — 코드로 할 것 없음(§5.4 넷은 6단계의 사용자 결정 · 수는 12/1). 받아 둠: ① 6단계 화면은 기준에 기대지 않는 꼴(값 · 묶음 안의 백분위 · 이웃 bar 견줌)을 먼저 — 6단계 걸음 0 에 적음 ② rc3 에서 라벨 · 기준을 새로 앞세우는 화면은 만들지 않음 ③ 휨 · S 자 · 지그재그 · envelope · bsi 를 보일 때 더미를 가르지 않은 bar 에는 '더미 섞임 가능' 한 줄이 필요한지 — 6단계 걸음 0 의 물음으로(기본: 붙임). U-번호와 부딪치는 줄: 없음(U-93 · U-138 그대로).

점검 요청: 있음 — **애니메이션 걸음 1(옵션의 몫)** `9dc03e2`(baro · 몸에 아직 잇지 않음). **먼저 볼 파일**: `frontend/src/baro/animOptions.ts`
  - 창: 값 종류 · 재생 단위 · NG 포함 / 종류: 14(속도 · 잔상 · 자취 · 화살표 · 편차 배율 …) / 묶음: 홀짝 / 구간 = 묶음의 고름. rc8 세션 열쇠 17 → 옵션 하나씩.
  - 시험(빼면 짐): animOptions 셋(열쇠 하나를 빼 봄 → 짐) · 단위 530. 물음: 속도는 종류(창마다 아님) — 기본: 종류. U-번호와 부딪치는 줄: 없음.
  - 기다리는 동안 하는 것: 읽지 않은 단위가 넷(히트맵 9 ~ 11 · 12 ~ 13 · 작업판 이름 · 이것) → 새 코드는 멈추고 10 분마다 읽음 · rc3 전날 밤 옛 틀 e2e 전부의 준비(worktree).

점검 요청: 있음 — **차례 8 걸음 1 작업판 이름** `aa20670`(**core** — 읽어 주실 것). **먼저 볼 파일 셋**: `frontend/src/core/ws/board.ts`(renameBoard) · `frontend/src/core/frame/parts.tsx`(BoardTabs — useOnTop) · `scripts/board_name_check.cjs`
  - 두 번 눌러 이름 · Enter · 떠나면 둠 · Esc 는 틀의 한 곳(useOnTop) · 비우면 '작업판 n' · 40 자. 처음 짠 것이 층의 시험 셋에 걸림(Esc 를 글 칸이 직접 받음 · 시험 글에 '설비' · 'name' 문자열) → 고침.
  - 시험(빼면 짐): board.test +1 · board_name_check 다섯 · board_close 4 · side_by_side 10 · 단위 527. 다음: 층 히트맵 걸음 14 · 15 는 걸음 8 의 답 뒤 · 애니메이션 걸음 0 ~(rc4). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **층 히트맵 걸음 12 · 13** `3581d33`(어둡게 · 12 px — oldParts.css) · `4c0f10e`(글 열쇠 14). **먼저 볼 파일**: `frontend/src/baro/oldParts.css`(끝 넷) · `frontend/src/baro/heatWords.test.ts`
  - 12: 잼에서 12 px 아래 42(bar 눈금 10 px) · 어둡게 'Datum N=20' 배지 1.11 : 1 → 2판 창 안에서만 고침 → 두 테마 0 · 0(옛 틀 0 바뀜). 13: 글 14 를 term 으로(노드 여럿 넷은 노드 그대로).
  - 시험(빼면 짐): ui_measure 두 테마(42 · 1 → 0 · 0) · heatWords 둘 · heat_check 여덟 · fprun_frame 29 · v07 25 · datum 10 · matrix 24 · old_spec_map --run 18 / 18 · 300 · 단위 526.
  - 다음: 차례 8 걸음 1(작업판 이름 — core +25). 층 히트맵 걸음 14 · 15(사진 · done)는 걸음 8 의 답 뒤. U-번호와 부딪치는 줄: 없음.

기다림(11/27): 14:32 ~ 15:04(검토 전 셋에서 멈춤 — U-137 ② 어김 · 마커를 15:4x 까지 '기다림'으로 둠) · 16:09 ~ 16:25 · 16:30 ~ 16:30(읽지 않은 단위 넷 — S5-30 이 옴) — 합 0:48 이제부터: 넷 전에는 기다리지 않음 · 기다리면 10 분마다 살핌 · 일을 다시 하면 곧 마커를 바꿈(S5-29 §0).

점검 요청: 있음 — **층 히트맵 걸음 9 ~ 11** `c93c8d1`(옛 틀 파일 LayerHeatmaps · core 0). **먼저 볼 파일**: `frontend/src/views/roll/LayerHeatmaps.tsx`(Lk · host.tip)
  - 틀의 툴팁 · 퀵 메뉴 · 두 번 클릭 → 상세 창(옛 틀 그대로). 시험(빼면 짐): heat_check 여덟 · old_spec_map --run 18 / 18 · 300.
  - **여쭘(걸음 8 — 답을 틀의 물음으로)**: roll_layers 가 롤 하나에 물음 하나라 틀의 물음 하나(URL 하나)로 담기지 않음 — (가) 서버에 롤 여럿의 물음 하나를 더함(app · 몇 십 줄) · (나) 롤마다 틀의 물음(창 안의 물음 수가 롤 수만큼). **기본: rc4 에는 rc8 의 물음 그대로(창의 데이터 세트를 실어 — 지금)** · 옮기면 (가).
  - 다음: 걸음 12 · 13(어둡게 · 12 px · 글 열쇠) → 14 · 15. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **S5-28 §3 · §5** `f4f2b44` · **층 히트맵 걸음 7** `51132f9`(옛 틀 파일 LayerHeatmaps · core 0). **먼저 볼 파일**: `frontend/src/views/roll/LayerHeatmaps.tsx`(의존 목록 셋 · !V.hosted) · `scripts/heat_check.cjs`
  - §3: 물음 셋의 의존 목록에 V.dataset. **바로 말씀드림**: 쌍둥이 데이터 세트로 바꾸는 시험은 고침을 빼도 지남 — 이 화면은 데이터 세트를 바꾸면 나무를 다시 읽는 동안 롤이 비어 창이 다시 그려지기 때문(고침은 다시 그리지 않는 경우를 위한 것 · 빼면 지는 시험은 만들지 못함). §5: CHECK_rc3 18 — rc3 의 리본 층 히트맵은 옛 틀의 탭(종류가 아직 done 이 아님).
  - 걸음 7: 창 안의 rc8 도구 줄을 걷음(옛 틀 그대로) · 홀짝이 묶음에서 옴을 브라우저로. 시험(빼면 짐): heat_check 일곱 · old_spec_map --run 18 / 18 · 300.
  - 다음: 걸음 8 ~(답을 틀의 물음으로 — FP 연속 차트의 hostData 꼴 · 툴팁 · 퀵 메뉴 · 두 번 클릭). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **차례 7 층 히트맵 걸음 4 ~ 6(첫 불 — rc4)** `523d50f`(옛 틀 파일 LayerHeatmaps · api 셋에 dataset · core 0). **먼저 볼 파일 셋**: `frontend/src/baro/heatBody.tsx` · `frontend/src/views/roll/LayerHeatmaps.tsx`(useWinOptOr · viewReady · dataset) · `scripts/heat_check.cjs`
  - 옛 틀은 주소 열쇠 그대로 · 2판은 창의 옵션. 처음 돌렸을 때 그림이 없었던 까닭 둘(옛 롤 화면만 켜는 viewReady · 2판에는 API 의 데이터 세트가 없어 422)을 고침. 리본의 옛 줄 roll.layers 걷음.
  - 시험(빼면 짐): heat_check 넷 · ribbon 16 · v07 25 · datum 10 · old_spec_map --run 18 / 18 · 300 · g4 6. **아직**: 몸 안의 rc8 도구 줄(도구 줄과 겹침) · 답이 틀의 물음이 아님 · 홀짝이 묶음에서 오는 것의 브라우저 시험 — 걸음 7 ~ 13. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **차례 7 층 히트맵 걸음 1 ~ 3(옵션의 표)** `2278bcf`(rc4 의 몫 · 창에 아직 잇지 않음 · core 0). **먼저 볼 파일**: `frontend/src/baro/order7Options.ts`
  - hm_* 여섯 → 창 · 색 맞춤 · 재생 속도 · 멈춤 표시 · 도구 → 종류 · 홀짝 → 묶음(FP 연속 차트의 것 그대로) · 색 범위 · 계산 기준은 앱 설정(옵션 아님 — 여쭘: 옵션으로 둘지 · 기본: 그대로).
  - 시험(빼면 짐): order7Options 둘 · 단위 524. 다음: 걸음 4 ~ 6(몸 — rc8 의 LayerHeatmaps 에 given · 주소 열쇠 대신 창의 옵션 · 옛 틀은 그대로). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **S5-27 §3 의 둘** `1adf699` · **차례 8 걸음 0** `ed8cf5c`(코드 0) · 옛 틀 e2e 전부 872 `4bce082`. **먼저 볼 파일**: `backend/app/matrix.py`(no_time) · `docs/v070_reports/S5_차례8_걸음0.md`
  - §3: 시각 없는 bar → 칸 없음 + 롤 툴팁 · 눈금이 보이는 폭을 따름(480 → 5 분 — 긴 쉼이 든 합성 롤로). 시험(빼면 짐): test_db_load_api · matrix_time_check 여섯 · old_spec_map --run 12 / 12 · 110.
  - 차례 8 걸음 0: 이름 · 넓이 · 자리 · 옵션의 규칙 R1 ~ R7(다섯 창에서 생긴 것) · core 줄 어림 3 일 · 여쭐 것 넷(기본: 처음 배열 그대로 · 이름은 곧 · 넓이 · 자리는 rc4 · R6 core 는 미룸 · 탭 묶음은 v0.7.1).
  - 다음: 차례 7 걸음 4 ~(층 히트맵을 2판 창으로 — rc4 의 몫 · rc3 에는 받은 것만). U-번호와 부딪치는 줄: 없음.

알림(점검 요청 없음): **옛 틀 e2e 전부** — 작업 트리 `/tmp/e2ewt` @ `eaa6e6a`(차례 7 걸음 2 · 3 까지) · `R2R_REQUIRE_DB=1` · **872 지남 · 8 건너뜀 · 짐 0 · 흔들림 0** · 31 분. rc3 의 문 가운데 '옛 틀 e2e 전부' 충족. 다음: 검토를 기다리며 rc3(12/1 04:00) 준비 — 자를 commit 은 그때의 HEAD.

점검 요청: 있음 — **차례 7 걸음 2 · 3** `6165121`(멈춤 표식) · `7e1733a`(경과 시간 서버) · `6c3b522`(경과 시간 화면) · Q3 `ac60c1b` · **바로잡음** `8fbca94`. (core 0 · barshape 0). **먼저 볼 파일 셋**: `frontend/src/lib/axisMarks.ts` · `backend/app/matrix.py`(TIME_MODE) · `frontend/src/views/roll/matrixUtil.ts`(minutes · timeLine)
  - 걸음 2: FP 연속 차트의 줄마다 멈춘 층 ▼ · 늦은 층 툴팁 · 옵션 '멈춤 표시'(종류 · 처음 켬 · 옛 틀은 물음도 없음). 걸음 3: 경과 시간(롤 시작 = 0 · 쉼 = 틈 · NG 는 그때 · 더미 띠는 d0 부터 · 열 평균 끔 + 까닭 · 다른 기준은 글자 하나 다르지 않음). Q3: stacktime.parquet + 데이터 세트 도장 — 바뀌면 지우고 다시 셈.
  - **바로잡음**: 걸음 0 의 'src.dummy.t_from 은 지금 없음'은 틀림 — 받는 곳이 U-133 부터 적고 있었음(찾을 때 출력을 잘라 놓침) → Q2 (가)는 할 일 없음. 경과 시간 물음의 col_mode 무늬 한 줄이 `6165121`(걸음 2)에 섞여 들어감.
  - 시험(빼면 짐): test_stacktime 넷(+ 늦은 층 목록 · 저장 파일의 도장) · test_db_load_api +2(경과 시간 · 더미 d0) · pause_marks_check 셋(처음엔 꺼도 ▼ 가 남았음 → 그리기 다시) · matrix_time_check 다섯 · dummy_matrix_check +1(띠 17 = d0 17) · FP 연속 차트 시험 다섯 · matrix 24 · cards 11 · old_spec_map --run RollFpRun 33 / 33 · 360 · 매트릭스 파일 24 / 24 · 362 · 단위 522. U-번호와 부딪치는 줄: 없음.
  - 다음: 오늘 밤 옛 틀 e2e 전부(작업 트리) · rc3(12/1) 준비. 두 창(층 히트맵 · 애니메이션)은 rc4.

점검 요청: 있음 — **차례 7 걸음 1 적층 시간의 표** `9ec0f61`(app 새 모듈 + 물음 둘 · barshape 0 · core 0). **먼저 볼 파일 셋**: `backend/app/stacktime.py` · `backend/tests/test_stacktime.py`(따로 셈) · `backend/app/main.py`(stacktime 두 물음)
  - U-130 의 규칙 그대로(늦음 × 3 · 멈춤 × 5 · 30 초 · 주기 = 늦은 층을 뺀 평균) · 제품 층만 · 세 열만 읽음 · 물음마다 메모리(디스크 둠은 걸음 0 Q3 의 답 뒤).
  - 시험(빼면 짐): field_time_check.py 의 줄과 bar 마다 같음(늦음 3 → 2 · 멈춤 30 → 300 초로 바꾸면 짐 — 처음엔 늦음 2 배가 지나갔음 → 2.5 배 간격을 넣어 가름) · 시험 DB 의 하루로 물음 둘. 파일 데이터 세트는 층 시각이 없어 빈 답.
  - 다음: 걸음 2(층의 축의 표식 부품 + FP 차트 · FP 연속 차트) — 걸음 0 Q4(옵션 범위)의 기본으로. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **차례 7 걸음 0** `3acbad7`(코드 0). **먼저 볼 파일**: `docs/v070_reports/S5_차례7_걸음0.md`
  - 창 둘(층 히트맵 739 줄 · 애니메이션 477 줄)의 상태 · store · 물음 / 적층 시간(U-130 그대로 · 제품 층만 · 문 = field_time_check 의 셈과 같음) / 경과 시간(S5-21b 기본안 — **더미 띠의 `src.dummy.t_from` 은 지금 없음**: 받는 곳이 적는 길이 기본) / rc3 에는 걸음 1 ~ 3 만.
  - 여쭐 것 넷(답이 없으면 기본): Q1 rc3 = 걸음 1 ~ 3 · Q2 더미 띠 = 받는 곳이 적음 · Q3 stacktime.parquet 를 데이터 세트 폴더에 · Q4 '멈춤 표시' = 종류 · 처음 켬. 현장의 수로 정할 것: 멈춤의 몫(T6) · 늦은 층의 몫 · 롤 길이의 분포([T1]).
  - 기다리는 동안(답이 되돌리지 못하는 것): 걸음 1(표 · 물음 · 따로 셈한 값과의 시험)을 짬 — core 0 · barshape 0. 오늘 밤 옛 틀 e2e 전부. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **S5-25 §3 상태 줄** `ad1151d`(StatusBar · 화면만). **먼저 볼 파일**: `frontend/src/components/StatusBar.tsx`
  - 멎음의 말 = stallWord(단계) · 거절이면 '저장 중 — 취소할 수 없음' · LOG_SHOWN 을 import 아래로. 시험(빼면 짐): e2e cancel +1(저장 단계 멎음 → '저장 중' · DB 없음) · old_spec_map --run 8 / 8 · 62 · 단위 522.
  - 다음: 차례 7 걸음 0(적층 시간 U-130 · S5-21b 경과 시간 · '현장의 수로 정할 것' — field_bar_survey [T1] 로 답할 수 있는 것부터) · 오늘 밤 옛 틀 e2e 전부(작업 트리). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **F12 (가) · (나)** `4489a85`(app/serve.py 만 · dataset.py 0 — S5-24 대로 뒤로 미뤘던 것, 짧아서 기다리는 동안 함). **먼저 볼 파일**: `backend/app/serve.py`(own_group) · `backend/tests/test_serve.py`(끝 둘)
  - 감독이 API · 화면 자식을 제 프로세스 묶음으로(Windows CREATE_NEW_PROCESS_GROUP — Ctrl+C 꺼짐이 일꾼에게 물림 · 그 밖은 새 세션) → 콘솔의 Ctrl+C 는 감독만 · 감독이 _stop 으로 끔. 기본 답의 SetConsoleCtrlHandler 대신 이 길(uvicorn 이 SIGINT 처리기를 다시 걸어 일꾼에게 무시가 물리지 않음 — 묶음이면 두 OS 모두).
  - 시험(빼면 짐): test_serve +2(콘솔 Ctrl+C 흉내: 묶음이면 Traceback 0 · 일꾼 5 초 안에 0 / 묶음 없이(rc2) Traceback 남음) · 세 번 되풀이 지남 · **백엔드 전부 944 지남**. (다) Windows 창 X 닫기는 시험 PC 가 없어 하지 않음.
  - 기다리는 것: F9 ~ F11 · F12 의 검토 → 차례 7 걸음 0. 오늘 밤 옛 틀 e2e 전부. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **S5-24 §2 한 줄** `767c1b8`(내부 오류의 할 일 글 → app.diag · 시험: 화면 글의 명령 = 설치와_실행) · **F9 ④ 여쭘** `eaad2c8`(코드 0). **먼저 볼 파일**: `docs/v070_reports/F9_4_group부터_다시_여쭘.md`
  - F9 ④: group 이 읽는 bar_features 가 메모리에만 있어 다시 하려면 dataset.py 를 고쳐야 함(엔진 지문 → 모든 데이터 세트 '계산 필요'). (A) 2 ~ 3 일 · (B) 4 ~ 5 일 · **기본 답 (C) rc3 에 넣지 않음**.
  - 상태: F9 ~ F11 의 고침이 모두 위(검토 전: F9 (가) · ① `25ad4e1` · `216061e`, F10 · F11 `5ffa8b1` · `5f04c7a`). F12 는 S5-24 대로 뒤로. 기다리는 동안: 오늘 밤 옛 틀 e2e 전부(작업 트리) · 차례 7 걸음 0 은 F9 ~ F11 을 받으신 뒤. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **F10** `5ffa8b1` · **F11** `5f04c7a`(app · 화면 — 계산 파일 0). **먼저 볼 파일 셋**: `backend/app/jobs/__init__.py`(cancel 의 거절 · waiting_for · _SegmentsOnly · dup 한 줄) · `frontend/src/views/LoadModal.tsx`(거절 · stallWord · 500 줄) · `frontend/src/views/DbLoad.tsx`(따라온 받을 곳)
  - F10: 저장 중 취소는 거절하고 말함(답 · 스냅숏 not_cancellable · 기록 한 번 · 화면 '저장 중이라 취소할 수 없음' · 단추 잠김) · 멎음 · 취소의 말이 단계마다('DB …'는 DB 단계만). (다) 걸음: group · save 는 dataset.py 안 · prepare 는 summary.build 가 다른 프로세스 — **하지 않음**. (라) 다운로드 취소 3 초는 test_cancel_db 그대로 · 원격 길의 group 중 취소는 ABANDON_S(2.8 s) 뒤 자식을 끝냄(설계 그대로 — 자식 안의 group 을 늦추는 시험은 spawn 이라 만들지 못함 · 적음). 화면 글은 기본 답과 조금 다름: '(기존 데이터 세트는 그대로)' 대신 '(취소를 눌러도 이미 쓰는 중)' — 추가 로드면 그 데이터 세트를 쓰는 중이라.
  - F11: (나) 중복 검사는 segments 만 · 데이터 세트 전부는 더할 것이 있을 때만(없으면 bar 표만) · (가) bar 마다의 줄 → 종류마다 한 줄 · 화면 기록 500 줄 · (라) 따라온 받을 곳이 넘치면 새 데이터셋으로 바꾸고 말함(고른 것은 그대로 · 경고만). 시험(빼면 짐): test_cancel_words 셋 · e2e cancel 열둘(+ 거절 화면 · 500 줄) · test_db_load_api +1(고치기 전 [False, True]) · load_guard_check 여섯 · old_spec_map --run 8 / 8 · 58 · 단위 522.
  - 다음: F12(끌 때의 Traceback). F9 ④ 여쭘은 그 뒤. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **F9 ② · ③ · (나)** `c69fb4b` · **F9 (가) · (다)** `25ad4e1` · **F9 ①** 시험 `e45c125` · 차례 6 걸음 12 · 13 은 위 `33e8041`. (dbsource · app · 화면 — 계산 파일 0 · 엔진 지문 그대로). **먼저 볼 파일 셋**: `backend/barshape/dbsource/errors.py`(_driver · memory · 사슬) · `backend/app/ops.py`(dataset_rows · load_guard) · `backend/app/diag.py`(새)
  - ② 오류 번호는 드라이버 예외에서만 · 내부 오류이면 화면에 '예외 종류 · 파일:줄' · errors.jsonl 에 사슬(파일:줄 함수 · 12). (나) MemoryError → '메모리 부족'(507 · 새 데이터 세트로 · 기간을 나누어). ③ **`barshape/diag.py` 는 바꾸지 않음** — barshape/*.py 가 엔진 지문에 들어 바꾸면 모든 데이터 세트가 '계산 필요' → 같은 일을 `python -m app.diag -n 5`(app.paths.logs_dir · 사슬 ↳)로; 설치와_실행 · CHECK_rc3 도 그 명령. (가) 미리보기가 더할 데이터 세트의 층 행(parquet 메타데이터)을 넣어 셈 · '더할 데이터셋 n행 + 새 n행 · [새 데이터셋으로 받기]' · 그래도 로드하면 한 번 더 물음 · 나눠 받기의 말이 '같은 데이터셋에 추가'를 권하던 것을 '새 데이터셋으로 따로'로.
  - 시험(빼면 짐): test_db_errors +8(드라이버 거르개를 빼면 다섯 짐) · test_load_guard_add 둘 · load_guard_check 다섯(미리보기 답을 그 상태로 — 이 PC 의 데이터 세트가 재계산 전이라 머지 검사는 통과로 줌 · 실제 로드는 하지 않음 — 그 데이터 세트의 updated 그대로) · old_spec_map --run DbLoad 4 / 4 · 20 · group 의 이상한 꼴 여섯 지금 모두 지남(F9 ① — 짐 없음).
  - 다음: **F10 · F11 · F12**(취소 · 중복 검사의 멎음 · 끌 때의 Traceback). ④ 여쭘(group 부터 다시)은 F10 뒤에 크기 · 위험 · 날만. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **차례 6 걸음 12 · 13** `33e8041`(옛 틀 파일 `RollDatum` · core 0). **먼저 볼 파일 셋**: `frontend/src/views/roll/RollDatum.tsx`(wd · wn) · `frontend/src/baro/datumWords.test.ts` · `frontend/src/baro/terms.ts`(baro.dt.*)
  - 글 36 을 term 으로 · 노드가 여럿이던 여섯은 노드 그대로(처음엔 문자열로 바꿔 옛 틀 사진이 22 ~ 124 px 움직임 → 고쳐 0 px · 고치지 않은 HEAD 도 같은 서버에서 0 px). 걸음 12 는 잼만(낮은 대비 0 · 12 px 아래 0 · SVG 글 53 모두 12 px 이상).
  - 시험(빼면 짐): datumWords 둘 · datum_check 열 · 옛 틀 사진 넷 0 px · old_spec_map --run 4 / 4 · 158 · 단위 521.
  - 다음: 차례 7 앞 '현장의 수로 정할 것'(적층 시간 U-130 · S5-21b 매트릭스의 경과 시간). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **S5-22 §1 · §2 의 답** · menu_sweep 고침 `470085f`(시험만). **먼저 볼 파일**: `scripts/menu_sweep_check.cjs`(시간 끝 · 시간 나눔)
  - §1 나무를 읽는 동안의 다시 그림: 874 롤 데이터 세트를 창 넷으로 새로 고침 → 나무 읽기 6 번(310 ms 안 — 874 롤은 /explorer 한 답) = 판 다시 그림 ≤ 6 · 50 ms 넘는 긴 일 0.
  - §2 느림은 **시험의 기다림**: 시작 판 닫기 · 탐색기 발의 '고름 풂'이 기본 30 초를 기다림 → 3 초. 누름 자체는 가장 느린 것 142 ms(rolldiag · rollmargin · rollchain 열기). 5 분에 18 번 → 200 초에 50 번 · 끝까지 **654 번 · 짐 0 · 34 분**(나머지 시간은 시험의 정해진 기다림 note 1.2 초 · 다시 열기 280 번). 사용자가 본 "멈춤"은 이것이 아님.
  - 기다리는 동안: 차례 6 걸음 12 · 13 → 차례 7 앞 '현장의 수로 정할 것'(적층 시간 · S5-21b 경과 시간). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **S5-21a 실제 시각** `5f73d22`(baro · core 0) · 옵션 자리 표 + CHECK_rc3 `d9e0753`. **먼저 볼 파일 셋**: `frontend/src/baro/fprunOptions.ts`(xmode 의 place · 리본만이던 여섯) · `scripts/xmode_check.cjs` · `docs/v070_reports/S5_21a_옵션_자리.md`
  - 가로축을 도구 줄(단추 하나 '가로축 ▾') · 퀵 메뉴에. 나란히 연 창이 실제 시각이면 확대를 맞추지 않음 + 알림. 리본만이던 옵션 6 → 0(표는 코드에서 뽑음 · 12 종류 · 82). rc8 의 실제 시각에는 **시각 눈금 글이 없음**(bar 이름 + ⏸ n분) — 2판도 같은 코드라 그대로; ②는 rc8 의 식으로 견줌(옛 틀을 열어 견주지는 않음 — 같은 함수).
  - 시험(빼면 짐): xmode_check 여섯 · side_by_side 열 · fprun_frame 29 · fprun_window 15 · fpchart 31 · detail_menu 40 · v07 25 · 단위 519.
  - **여쭘**: 도구 줄은 틀이 10 개까지 → FP 연속 차트의 **'옵션' 단추가 ⋯ 로** 감(머리의 ⋯ · 퀵 메뉴 '창 옵션'에도 있음). 기본 답: 이대로(가로축을 줄에) · 아니면 도구 고름(선택 · 이동 · 확대 셋)을 하나의 ▾ 로 묶어 자리를 만듦. 기다리는 동안: S5-22 §1 · §2(나무 읽기의 다시 그림 수 · menu_sweep 의 느림이 시험인지 앱인지). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **S5-20 §2 의 둘** `f3bc1bd`(롤 0개 → 모자람) · `cd0a3fe`(견줌의 세로) · 사진 `e22c327`. **먼저 볼 파일 셋**: `backend/app/causeanalysis/prob.py`(short_of) · `frontend/src/views/roll/RollFpRun.tsx`(sideFit · 가장자리 표식) · `docs/v070_reports/img/U136_dummy_dark_1920.png`
  - ① 판정할 롤이 없으면 "견줄 롤이 모자람 — 쓸 수 있는 bar 가 5개 — 8개 이상이어야 판정"(그 롤의 까닭 · 결론 · 믿을 만한 정도 · 패널 · 내보내기). ② 묶인 창의 값 맞춤은 1 ~ 99 %(앱 설정과 무관) · 넘는 값은 가장자리 ▲ ▼ · 따르는 창 · 옛 틀은 그대로.
  - 시험(빼면 짐): test_rolltrend_diagnose · 2판 머리(R00401000) · side_by_side 아홉(표식 9 · 60 → 빼면 0 · 0) · FP 연속 차트 시험 여섯 · 단위 519 · old_spec_map --run: DiagPanel 4 / 4 · 42 지남(rolltrend spec 이 옛 말을 박아 둬 새 말도 받게) · RollFpRun 33 / 33 · 358 지남 · 흔들림 2(돈 표가 이름을 남기지 않음 — 다음부터 남김).
  - **여쭘**: 나란히 연 창들의 세로 범위를 **함께** 맞출지(걸음 0 §2 — 아직 안 함; 지금은 창마다 튐을 뺀 제 범위). 기본 답: 지금은 창마다 · 현장에서 견주기 어렵다면 그때. 기다리는 동안: 차례 6 걸음 12 · 13 → 차례 7 앞 '현장의 수로 정할 것'(적층 시간). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **새로 고침의 흠** `7669e1e`(core +4) · `old_spec_map --run` `f6a7036` · CHECK_rc3 두 줄 `1b9458c`. **먼저 볼 파일 셋**: `frontend/src/core/app/windows.tsx`(BoardArea 의 나무 구독) · `frontend/e2e/v070_follow_reload.spec.ts` · `scripts/old_spec_map.py`(--run)
  - 까닭: 고름이 bar 가 되면 새로 고침 뒤 나무가 그 롤을 읽어도(hunt) 판을 다시 그리는 것이 없었음 → BoardArea 가 나무의 알림에 한 프레임 한 번 다시 그림. rc2 에도 있음(같은 코드 — CHECK_rc3 '고친 것'). spec 은 점의 퀵 메뉴로 FP 차트를 엶(F3 의 한도 안 · 모델은 고른 채).
  - 시험(빼면 짐): v070_follow_reload 고치기 전 2/2 짐 · 뒤 6/6 지남 · 단위 519 · 2판 창 시험 다섯. **menu_sweep 은 이 PC 에서 느림**(5 분에 18 번 — 고치기 전 HEAD 도 18 번으로 같음) → 끝까지 뒤에서 도는 중. old_spec_map --run: 돈 파일 4 / 표 4.
  - 기다리는 동안: S5-20 §2 의 둘(머리의 '롤 0개' · 견줌의 세로) → U-136 사진(어둡게 1920). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **U-136 걸음 1 FP 연속 차트의 더미 층** `336dd3b`(서버 `app/fprun.py` · 옛 틀 파일 `RollFpRun` · core 0 · 계산 파일 0). **먼저 볼 파일 셋**: `docs/v070_reports/S5_U136_걸음0.md` §7 · `backend/app/fprun.py`(_assemble 의 dummy) · `frontend/src/views/roll/RollFpRun.tsx`(uOfCol · 고리)
  - 묻지 않으면 답이 글자 하나 다르지 않음 · 제품의 값 · 이동 평균 같음. **걸음 0 과 다른 것 둘**(§7): 꺼짐 + 까닭 대신 창의 알림(core 줄을 피함 — 기본: 다른 창으로 옮길 때 core 에) · 더미는 공통 bar 칸 안의 몫(확대하면 보임).
  - 시험(빼면 짐): test_db_load_api(dv) · dummy_fprun_check 일곱(그리기) · 2판 창 시험 여덟 · 단위 519 · 백엔드 919 · 걸린 옛 틀 spec 33(358 지남 · 진 하나 아래).
  - **바로잡음**: `29eeda8` 의 "걸린 옛 틀 spec 넷 + g4 + ribbon 30 지남"은 g4 · ribbon 만 돈 것(zsh 가 목록을 한 인자로 넘김). 그 넷은 `2a8db6f` 의 158 에서 지남. **새로 찾은 흠**(이 일과 무관 · HEAD 에서도): 모델을 고른 채 FP 연속 차트의 점 → 퀵 메뉴 'FP 차트' → 새로 고침 → FP 연속 차트 · 롤 요약이 '0개 · 불러오는 중'(8088133 의 꼴 · 탐색기의 고름이 그 bar 로 바뀜). F3 뒤 v070_follow_reload 가 그 길을 못 가 숨었음. 검토 전 넷이라 고침은 짜 두고 받으면 commit. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **차례 6 걸음 7 ~ 9** `2a8db6f`(옛 틀 파일 `RollDatum` 두 줄). **먼저 볼 파일 셋**: `frontend/src/views/roll/RollDatum.tsx`(onOpen · 점의 메뉴) · `scripts/datum_check.cjs`(끝) · `frontend/src/core/frame/tipAt.ts`(title 을 받는 곳 — 바꾸지 않음)
  - 두 번 클릭 · 'Bar 보기에서 열기' = 2판에서 상세 창(옛 틀은 ④ 그대로) · 툴팁 · 퀵 메뉴는 틀의 것. 시험(빼면 짐): datum_check 열 · 옛 틀 사진 0 px · 걸린 spec 158 지남. 검토 전: `02288a7` · `29eeda8` · `2a8db6f`. 다음: 걸음 12 · 13(어둡게 · 12 px · 글 열쇠) → U-136 의 그림. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **차례 6 걸음 4 ~ 6 Datum 추세의 몸** `29eeda8`(옛 틀 파일 `RollDatum` · core 0). **먼저 볼 파일 셋**: `frontend/src/baro/datumBody.tsx` · `frontend/src/views/roll/RollDatum.tsx`(given · 어댑터) · `scripts/datum_check.cjs`
  - 11/26 에 짜서 stash 로 둔 것을 되살림(F2 ④ 와 fprunBody 에서 한 곳 겹침 — 맞춤). Q1 ~ Q4 를 S5-12 §5 의 답대로 · 리본의 옛 줄 걷음.
  - 시험(빼면 짐): datum_check 아홉 · 옛 틀 사진 넷 **0 px**(바탕을 HEAD 로 다시 잡음 — 11/26 의 바탕은 이 PC 의 그림 흔들림으로 Datum 을 빼도 'look'(400 px · 흩어짐)이었음) · 걸린 옛 틀 spec(old_spec_map: datum · glossary · rc7_matrix · rc8_span_tabs) + g4 + ribbon **30 지남** · 2판 창 시험 여덟 · 단위 519.
  - 다음: 걸음 7 ~ 9(틀의 툴팁 · 퀵 메뉴 · 두 번 클릭) · U-136 의 그림. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **F2 ④** `02288a7`(core +12 · baro) · CHECK_rc3 초안 + 사진 `8ad688f`. **먼저 볼 파일 셋**: `frontend/src/baro/fprunBody.tsx`(keep · zoomShare) · `frontend/src/core/app/windows.tsx`(sideOf · bound) · `docs/v070_reports/img/F2_side_by_side_dark_1920.png`
  - 한 것: 나란히 연 창은 제 zoom(ownWhenBound) · 멎으면 묶음에 bar 수의 몫 → 다른 창이 제 bar 로(다시 알리지 않음) · 묶인 창에서만(core `BodyProps.bound` — 따르는 묶음은 S4-36 의 '멎을 때 한 번' 그대로) · 머리 "견줌 i / k". **몫은 bar 수의 몫**(층 수의 몫 대신 — bar 의 층 수가 비슷하면 같음 · 다르면 여쭘).
  - 시험(빼면 짐): side_by_side 여덟(머리 · 몫으로 따라옴 — zoomShare 를 빼면 짐) · fprun_window 15(처음 S4-36 이 짐 → bound 로 고침) · fprun_frame 29 · channels 8 · zoom_kept 2 · trend 8 · v07 25 · 단위 519. 사진: 어둡게 1920 창 넷 — 머리의 설비 · 모델이 저마다 다름.
  - 기다리는 동안 하는 것: 차례 6 걸음 4 ~ 6(Datum 몸 — 11/26 에 짜서 stash 로 둔 것을 되살림 · 그 뒤 바뀐 파일과 맞춤) → U-136 의 그림. U-번호와 부딪치는 줄: 없음.

**v0.7.0-rc2 릴리스됨(05:17)** — https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.7.0-rc2 · 태그 `v0.7.0-rc2`(annotated · `2d94771`) · 가지 `bundle/v0.7.0-rc2` 밂 · ZIP 105,437,667 바이트(prerelease). 검토 전 넷(F2 ② · ③ · ⑤ · closed)은 07:00 의 점검에서. 그 사이: F2 ④ 몫의 확대 · 옛 틀의 spec 을 고친 파일 → spec 표(U-137).

**rc2 의 점검 요청**(04:30 · RULE_rc_릴리스) — `release/Sherlock_BARo_ANDA_0.7.0-rc2.zip`(105437667 바이트 · 215 파일 · sha256 92c07b675f6a8cc0…). **먼저 볼 파일 셋**: ZIP 안의 `설치와_실행.txt` · `docs/CHECK_rc2.md` · `scripts/server_quiet_check.cjs`
  - **ref**: `bundle/v0.7.0-rc2` 의 끝 `2d94771`(이 PC 에만 — "내도 됨" 뒤에 밂) = `8304e1e` + cherry-pick 여덟: 흰 페이지(d8e4ee0) · 매트릭스 더미 띠(7192098) · CHECK(13da8bc) · 서버 창의 경고(24e47a4) · F7 브라우저 이름(b240b0d) · F8 발표 보기 꺼 둠(29120ca) · CHECK(91168fc) · CHECK 늘 볼 것 한 줄(e2b… → 2d94771). `make_bundle --offline --version 0.7.0-rc2` 04:00.
  - 문: 묶음 검사 OK · **흔적 검사 깨끗함**(ZIP 그대로) · ZIP 맨 위에 `설치와_실행.txt` · `docs/CHECK_rc2.md` 있음 · bundle 끝에서 pytest 885(DB 강제) · 단위 498 · 창 시험들(S5-14b 때).
  - **풀어 띄움**(`~/r2r_v070/rc2_run` · 8071/8072 · 빈 데이터 폴더): 판 이름 `0.7.0-rc2` · DB 에서 작은 기간 둘(test 6 시간 · dummy 사흘)을 새 데이터 세트로 · rc8 틀의 문 → 2판 → FP 연속 차트가 그려짐 · 페이지 오류 0.
  - **server_quiet_check(처음 잼)**: 기본 데이터 세트 · DB 둘 · 롤 창 다섯 · bar · 원인 화면 동안 **서버 stderr 의 Warning · Traceback 0 줄**(띄운 뒤 stderr 전체 45 줄 가운데 0). 허락 목록 비어 있음.
  - 알게 된 것: Python 으로 푼 ZIP 의 run.sh 는 실행 비트가 없음(맥 · 리눅스에서 `sh run.sh` — 현장은 run.bat). 1판(처음 틀)에는 "새 틀로" 문이 없고 rc8 틀에만 있음 — rc1 과 같음(바꾸지 않음).
  - "내도 됨"이면: 태그 `v0.7.0-rc2`(annotated) · `bundle/v0.7.0-rc2` 밂 · 태그 밂 · 릴리스에 ZIP — 05:55 까지.

점검 요청: 있음 — **F2 ③** `215271b`(core +10) · **F2 ⑤ 묶음마다 나란히 열기** `c64f594`(core +80). **먼저 볼 파일 셋**: `frontend/src/core/ws/board.ts`(openBoard) · `frontend/src/core/app/commands.ts`(side.<kind> · menuWhenOn) · `scripts/side_by_side_check.cjs`
  - ③: 묶음 범위의 옵션도 link 를 따름(같은 own 자리) · `WindowKind.ownWhenBound` · FP 연속 차트 sel · ptr · rtPick. ⑤: 섞여 거절될 때만 퀵 메뉴에 "… — 묶음마다 나란히 열기 (k)" → 새 판 · 창마다 제 집합 · 한 묶음 · link.
  - **시험(빼면 짐)**: side_by_side_check 여섯 — **①(setOfWindow) · ②(pickInOwnSet)의 연결을 저마다 빼면 짐**(①·②에서 미뤄 둔 것을 채움) · options · board · resolve · detail_menu 40 · 단위 519.
  - 남은 것: ④ 몫의 확대 맞춤 · 머리의 "견줌 i / k"(지금 머리는 설비 · 모델 이름으로 가름). **검토 전 넷**(`df123cb` · `4eb9a80` · `215271b` · `c64f594`) — 새 코드 멈춤 · 04:00 rc2. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **F2 ②** `4eb9a80`(core +40) · `closed` 의 끝 `df123cb` · 옛 틀 menu_sweep `e2b4ce6`(280 · 0) · CHECK_rc2 한 줄(`2d94771` — bundle 에 얹음). **먼저 볼 파일 셋**: `frontend/src/core/windows/options.ts`(viewKey · viewOf · setView) · `frontend/src/core/ws/view.ts`(Win.own) · `frontend/src/core/app/selection.ts`(pickInOwnSet)
  - 한 것: `link[key] === false` 인 키는 `win.<id>.own.<key>`(창의 것) · 풀이 · 지움(창 · 판) · 옮김(cloneFrame) · 묶인 창의 클릭은 제 집합의 cur 만. 보이는 차이 0(v07 25 · fprun_frame 29 · matrix 24 · channels 8 · board_close 4 · 단위 516).
  - 시험(빼면 짐): board 둘 — link · 클릭의 변경. **창의 클릭이 도우미를 거치는 연결은 ⑤ 에서 브라우저로**(①과 같음).
  - 다음: ⑤ 가 묶인 창을 만들 때 head.link 를 정함 — 종류가 "묶이면 제 것으로 둘 키"를 이름(FP 연속 차트: sel · ptr · rtPick — ③) → ④ 몫의 확대 → ⑤. 04:00 rc2. U-번호와 부딪치는 줄: 없음.

알림(23:45): **옛 틀의 menu_sweep 도 진 줄 0**(`menu_sweep_old_check` · 누름 280 · 흐린 줄 17 은 꺼진 줄로 셈 — 까닭이 툴팁에). 2판 637 · 옛 틀 280 모두 0 → 사용자가 본 '죽음'은 이 PC 의 합성 자료로는 재현되지 않음 — 현장 크기의 자료에서 `server_quiet_check` 와 함께 볼 것(rc2 의 CHECK '늘 볼 것' 에 한 줄 — 어느 메뉴에서 죽는지 적어 주시면). `closed` 의 끝 200 `df123cb`. 04:00 rc2 자름.

점검 요청: 있음 — **F6 menu_sweep 처음 돌림**(시험만 `01c5978`) · **F2 ①** `1a01b4b`(core +12). **먼저 볼 파일 셋**: `scripts/menu_sweep_check.cjs` · `frontend/src/core/app/selection.ts`(setOfWindow) · `docs/v070_reports/S5_F2_걸음0.md`(§5 걸음의 차례)
  - **menu_sweep(새 게이트 서버 · 대상 여덟 · 리본 + 나무 줄의 퀵 메뉴): 누름 637 · 진 줄 0**. 사용자가 본 "터미널의 오류와 함께 죽음"은 2판의 줄에서는 재현되지 않음 — 남은 곳: ① 옛 틀(rc1 의 처음 틀 — 이 시험은 2판만) ② 현장 크기의 자료(합성 874 로 돎). **안**: 옛 틀의 리본 · 메뉴에도 같은 쓸기(내일 낮) · 현장에서 `server_quiet_check` 와 함께.
  - F2 ①: 묶인 창이 제 집합으로 resolve — 지금 묶인 창을 만드는 길이 없어 보이는 차이 0 · **연결을 빼도 지는 시험이 아직 없음**(⑤ 에서 브라우저로 잼). ② 부터는 낮에(창마다의 보기 키 — model · view · 지움까지 닿음).
  - 검토 전: `816866c` · `ea65e26` · `1a01b4b`(셋). 04:00 rc2 자름(기준 그대로 — bundle 가지). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **pagehide 의 유예** `816866c` · **F1 작업판 닫기** `ea65e26`(core +85 · 시험 포함). **먼저 볼 파일 셋**: `frontend/src/core/ws/board.ts`(closeBoard · boardsOf 의 closed) · `backend/app/compjobs.py`(leave 의 grace) · `frontend/src/core/results/store.ts`(pageGone)
  - 유예: 서버 leave(grace) 30 초 — 그 안에 다시 물으면 이어 감 · core `Server.beacon?` · `pageGone()` · FrameApp 의 pagehide. 시험(빼면 짐): compjobs · store. 브라우저의 새로 고침 · 닫기는 재지 않음(언로드의 beacon 을 헤드리스에서 보기 어려움).
  - F1: 판의 창 · 그 창만의 집합 · 묶음 키를 지움(g1 은 keep) · 마지막 판은 거절 + 까닭 · `host.<h>.closed` 로 다른 탭의 옛 목록이 되살리지 못함(Fable 이 찾은 위험). 시험: board 둘(거름을 빼면 짐) · board_close_check 넷 · ribbon 16 · v07 25 · detail_menu 40 · 단위 512.
  - 기다리는 동안 하는 것: F2 ①(창의 집합 — core) · menu_sweep(도는 중) · 04:00 rc2. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음(**이 답을 기다림** — core 의 꼴) — **F2 · F1 의 Fable 하위 실행**(코드 0). F2 는 걸음 0 의 어림(core 30 ~ 40 줄)보다 큼.
  - **F2 — 막히는 것 다섯 · 모두 받음**: ① **창마다 묶인 집합이 지금 쓰이지 않음** — 모든 창이 탐색기의 집합 `g1` 로 resolve(`core/app/windows.tsx:55` · `FrameApp.tsx:115` — `binding.set` 을 아무도 읽지 않음) → "창의 집합" 도우미 하나가 먼저 ② 지금 bar 가 두 길(집합의 `cur` · 묶음의 `sel`/`ptr`) — 창마다 집합이면 `cur` 는 저절로 창마다 · `sel`/`ptr` 는 쓰이지 않던 `WinHead.link`(키마다 묶음에서 빼기)로, 종류가 키를 이름 — core 에 "bar" 없음 ③ 함께 움직인다던 옵션 가운데 value · stitch 는 창 범위 · ma 는 종류 범위 — 범위를 바꾸지 않고 새 창들에 같은 값을 심음 · rtPick(bar 목록)은 link 로 뺌 ④ zoom 은 롤마다 keep — 그대로 두고 baro 가 몫(0 ~ 1)의 키를 따로 ⑤ 새 판을 한 번의 act 로(`openBoard` — 집합 → 묶음의 값 → 창 → 판의 목록). 앱의 말은 core 에서 빼고(takes.same 의 갈래 · SHOWN.four · 'link' 키 · 머리의 글은 core 의 term 에 slot). **어림: core 80 ~ 120 줄 · 1.5 일**.
  - **F1 — 넷**: `closeBoard` 가 없음 → 한 함수(판의 창 · 그 창만 쓰는 집합 · 묶음의 키를 지우고 목록에서 빼기 · 마지막 하나는 거절) · 다른 탭이 판 목록을 통째로 다시 쓰는 길(`moveWindow`)은 지금도 있는 위험 · reports · focused 의 찌꺼기 · 판의 이름이 차례로 매겨져 닫으면 번호가 바뀜. **어림: core 40 ~ 60 줄 · 반나절**.
  - **여쭘**: F2 를 ①(창의 집합)부터 걸음으로 나눌지 — 기본안: F1 먼저(작음 · 독립) → F2 ① → ② ~ ⑤. rc3(12/1) 에 F1 · F2 ① ~ ② 가 현실적.
  - 기다리는 동안 하는 것: menu_sweep(도는 중 — 진 줄의 표) · 04:00 rc2. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **F4 남은 시간** `823106f`(core 4 줄) · **F3 한도** `0a99489`(core +12). **먼저 볼 파일 셋**: `frontend/src/core/targets/resolve.ts`(accepts · pageMax) · `frontend/src/core/targets/types.ts`(downFrom · pageMax) · `frontend/src/core/frame/CellSay.tsx`(leftOf)
  - F3: 설비 · 모델을 고르면 FP 차트가 곧 꺼짐 + 까닭(아무것도 읽지 않음) · 롤은 그대로 · 넘겨 보기 100 넘으면 거절. F4: 서버의 etaS 가 없으면 몫 × 지난 시간으로 '남은'(몫 0.1 뒤). 시험(빼면 짐): resolve 둘 · CellSay 하나 · fpchart_limit 셋 · fpchart 31 · frame 26 · same 4 · 단위 509.
  - **여쭘(이 답을 기다림)**: pagehide 의 leave 는 하지 않음 — 새로 고침도 pagehide 이고 서버는 마지막 기다리는 이가 떠나면 곧 멈춤 → 새로 고칠 때마다 긴 작업이 처음부터. **안**: 서버의 leave 에 유예 30 초(그 사이 같은 waiter 가 다시 물으면 이어 감) + core 가 pagehide 에 beacon. 서버 · core 몇 줄.
  - **밤의 옛 틀 e2e 전부**(작업 폴더 · `535b372` — rc2 뒤의 F7 · F8 · 등급 규칙 · 그 앞의 것 모두): **866 지남 · 짐 0 · skip 8**(31.8 분). 스왑 4810.44M / 5120M(22:00 · 5.0 GB 아래 — 여쭙지 않음). 알게 된 것: 오후에 띄운 게이트 서버가 새 fpseries · 옛 store 를 섞어 FP 차트가 500 — 새로 띄움(코드의 흠 아님 · 그래서 menu_sweep 을 다시 돌림).
  - 기다리는 동안 하는 것: menu_sweep(새 서버 · 도는 중) → U-136 그림(RollFpRun — 낮에 걸린 spec 만) · 04:00 rc2. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **F4 걸음 1(진행의 틀 · core)** `22b3426`. **먼저 볼 파일 셋**: `frontend/src/core/frame/CellSay.tsx` · `frontend/src/core/results/store.ts`(`set` 의 asked · alone · `Flight.since`) · `frontend/src/core/app/FrameApp.tsx`(onJobs 비교 한 줄)
  - **core 줄**(시험 빼고): CellSay +60 · store +9 · types +9 · frame.css +10 · FrameApp 1 · terms 1. 1 초 넘으면 지난 시간 · 작업은 미터 + 단계 · 그 밖은 흐르는 미터 · 60 초 '오래 걸립니다' · 하나뿐인 기다리는 이면 단추 글이 '멈춤'(같은 단추). Fable 일곱 모두 따름 · 'bar' 대신 meter(L-1).
  - 시험(빼면 짐): CellSay 셋 · store 하나(elapsedS) · compjobs.public · progress_check 둘(fp-run 을 늦춤). 단위 506 · fprun_frame 29 · trend 8 · diag 7 · v07 25. 남은 것: core 의 pagehide leave(닫은 창 10 분) — 다음.
  - **검토 전 코드 넷**(`6df9062` U-135 · `6e012ce` 등급 · `22a98ea` U-136 서버 · `22b3426` F4) — 서로 다른 곳. 새 코드 멈춤.
  - 기다리는 동안 하는 것: 밤의 옛 틀 e2e 전부(작업 폴더 · 도는 중) · menu_sweep(나머지 일곱 대상 · 도는 중 — 진 줄의 표) · 22:00 스왑 · 04:00 rc2 자름. U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **U-136 걸음 1(서버)** `22a98ea` · **F4 의 Fable 하위 실행**(코드 0). **먼저 볼 파일 셋**: `backend/app/dummy_rows.py` · `backend/app/main.py`(`fp-run-dummies`) · `backend/tests/test_db_load_api.py`(끝)
  - 한 것: 더미 층의 값을 db_rows 에서 bar 의 범위로만 읽음 · **걸음 0 과 다른 것 하나**: `fp-run` 에 `dummy=` 를 더하지 않고 따로 `fp-run-dummies`(FP 연속 차트의 답이 글자 하나 다르지 않음 · 켰을 때만 물음). 시험: bar 마다 점 n · 층 1 … n · rel 은 제 홀짝마다 한 값 — 범위를 빼면 짐. 그림(RollFpRun — 옛 틀 파일 · 이어 붙이기가 공통 bar 축을 바꿈)은 rc2 뒤.
  - **F4 — Fable 이 찾은 것 일곱 · 모두 받음(걸음 1 에 넣음)**: ① stages 는 `fromOld` 만이 아니라 서버 `CJob.public()` · `fromNew` 에(첫 1 초 뒤 사라짐) ② 지난 시간은 `Flight.since`(물은 때) + `CellSay` 안의 제 시계(store 의 3 초 `changing → waiting` 에서 다시 0 이 되던 것) · 작업은 서버 elapsedS ③ `onJobs` 의 JSON 비교에서 elapsedS · fraction 을 뺌(2 초마다 틀 전체가 다시 그려짐) ④ [멈춤] 은 [기다리지 않기]와 겹침 — **단추 하나**: 마지막으로 기다리는 이면 글이 "멈춤" · `steady` 작업은 꺼짐 ⑤ "마지막"을 아는 길: 이 창의 watchers 1 · 서버 waiters ≤ 1 · core 가 `pagehide` 에 leave 를 보냄(닫은 창이 10 분 세어지던 것) · 옛 틀의 기다림은 셈하지 못함(알려진 것) ⑥ 버스에는 아무것도 더하지 않음 ⑦ 흐르는 줄무늬는 `prefers-reduced-motion: no-preference` 안에서만. **core 줄 어림 40 ~ 60 — 걸음 1 을 짜면 그 core 줄을 따로 알림.**
  - 저녁 점검 21:01: 스왑 4.32 / 5.12 GB(5.0 아래 — 여쭙지 않음 · 밤의 e2e 가 돌던 때) · 세마포어 27 쓰임. 22:00 에 다시.
  - 기다리는 동안 하는 것: 밤의 옛 틀 e2e 전부(작업 폴더 · 도는 중) · menu_sweep(도는 중) → F4 걸음 1(core — 위의 일곱대로; 검토 전 넷이 차면 멈춤). U-번호와 부딪치는 줄: 없음.

점검 요청: 있음 — **U-135 걸음 1** `6df9062` · **등급 · 마진의 규칙** `6e012ce`. **먼저 볼 파일 셋**: `backend/barshape/dbsource/dummy_guess.py` · `backend/app/site_values.py` · `backend/tests/test_db_load_api.py`(끝의 시험)
  - 한 것: 추정 + 가름(U-133 의 길 · estimated) · 더미 bar 는 우리 등급 · 마진(층 조각 · 요약 · 메모리 길 — mask 하나). **Fable 하위 실행 둘**: U-135 — 찾은 것 다섯 · 받음 셋(홀로 튄 층 → 꼴의 검사 · 첫 층 조금 → 0.4 × S · 작은 엇갈림의 잡음 → 8 배) · 받지 않음 둘(번갈지 않는 처음이 Datum 만 트는 것은 더미와 가를 수 없음 = 뜻대로, 시험으로 적음 · 모든 조각에 같은 m = 사용자 조건 1). 등급 — 찾은 것 일곱 · 받음 다섯(설계 l/w_margin 을 비우던 것 · bar_margin 이 None 이 되던 것 · str 꼴에서 깨짐 · 'nan' · FP 차트 툴팁) · 뒤로 둘(현장 값을 곁에 보이기 = 화면 걸음 · 엔진 안의 것 = 고치지 않음).
  - 시험(빼면 짐): 추정 · 확인 · 꼴 · 잡음 · mask 저마다. 합성 874: 가르는 bar 0. 전체 pytest **918**(DB 강제). **시드를 바꾼 것으로 숫자가 바뀐 시험 0**(918 안).
  - **현장의 수로 정할 것(U-138)**: 잡음의 배수 8 · 꼴의 0.4 × S · 확인의 0.2 · 50 µm — bar 마다 (엇갈림 S · 뒤 층의 같은 홀짝 잡음 · 처음 40 층의 자리) 를 기록된 n 의 bar 와 NULL bar 로 나눠 — 이 셋이 기록된 더미를 놓치는지(그림자 맞음이 걸음 2). 그때까지 이 값으로.
  - **F3 표**: fprun 롤 20 거절 · **fpchart bar 1 장씩 넘김(모두 — 한도 없음: 설비 = bar 수천)** · rollstats · matrix 모델 1 · 나머지 모델 1 넘김. 안: core `takes` 에 `pageMax`(넘김의 총 수 — 넘으면 거절 + "bar n 개 — m 개까지", 탐색기의 줄에서도) · fpchart 50. **core 여섯 줄 안팎 — 이 답을 기다림.** U-번호와 부딪치는 줄: 없음.
  - 기다리는 동안 하는 것: menu_sweep_check(도는 중 · 진 줄의 표) → 22:00 스왑 · 밤의 옛 틀 e2e 전부(작업 폴더) → U-136 · F4 걸음 1 은 S5-15 의 기본값으로(F4 는 core — 그 core 줄은 따로 알림).

점검 요청: 있음 — **걸음 0 세 장(코드 0)** · `4c21683` U-136 · `0e1398d` F4 · `a9ddea8` F2.
  **먼저 볼 파일 셋**: `docs/v070_reports/S5_U136_걸음0.md` · `docs/v070_reports/S5_진행_걸음0.md` · `docs/v070_reports/S5_F2_걸음0.md`
  - **U-136 — 알게 된 것이 큼**: 더미 행의 값은 **이미 데이터 세트의 `db_rows.parquet` 에 있음**(불러오기가 DB 의 행을 모두 둠 — 따로 둔 더미 자료 D2 Bar1 의 1 ~ 5 층이 FP · 켜짐 · 시각 · GRADE · MARGIN 과 함께) · bar 의 `src.db_index` 로 찾음 → S5-14b §3 ① 의 "따로 실음"은 할 것이 없음 · `dataset.py` 0 줄. 그래서 U-135 걸음 1 은 받는 곳만(Q3).
  - **F4 — 빠진 까닭**: 자산 줄 214(RC8 묶음 C)를 지키는 것이 옛 틀의 e2e 뿐 · 2판의 틀은 단계의 글만 옮기고 막대 · 지난 시간이 없음 · 2판의 창은 부품에 답을 건네 그 `LoadState` 도 보이지 않음. 단계를 아는 물음은 `rolltrend` · `diagnosis` · 다시 만들기 뿐(나머지 열다섯은 주소 한 번 — 지난 시간만). core 의 `Job` 에 stages · fraction · elapsedS · [멈춤] = 서버 작업의 멈춤(§5).
  - **F2 — 안 A 의 꼴만**: 4 개까지 · 새 판 · 가로 = 이어 붙인 층 수의 몫 · 세로 = 값 범위를 함께 · 한 동기 묶음(지금 bar 는 창마다) · **core 30 ~ 40 줄 — 걸음 1 앞에 여쭘**.
  - 여쭐 것: U-136 셋 · F4 셋 · F2 셋(답이 없으면 각 표의 기본). **U-번호와 부딪치는 줄**: 없음.

점검 요청: 있음 — **rc2 의 bundle 가지(22:00 전 · S5-14b §1 · S5-14c §4 · S5-14d §1)** · 코드 `24e47a4`(서버 창의 경고) · `b240b0d`(F7) · `29120ca`(F8 — core 두 줄) · 글 `13da8bc` · `91168fc`(CHECK_rc2) · 시험 `0a7108e`(server_quiet_check).
  **먼저 볼 파일 셋**: `backend/app/quiet.py`(ENGINE_WARNINGS · engine_warnings) · `frontend/src/core/app/commands.ts`(cmd.present 의 when 한 줄) · `frontend/src/lib/browserName.ts`
  - **`bundle/v0.7.0-rc2`**(이 PC 에만 · 아직 밀지 않음 — "내도 됨" 뒤에): `8304e1e` + cherry-pick 일곱 = `0ff0b05`(흰 페이지 d8e4ee0) · `a86de35`(매트릭스 더미 띠 7192098) · `e3f3178`(CHECK) · `d48da9e`(경고 24e47a4) · `0bceec6`(F7) · `168842b`(F8) · `4de6f4a`(CHECK) — 충돌 0.
  - **bundle 끝에서 돈 문**: pytest 전부 **885 지남 · 10 skip**(DB 포함 — 처음에 worktree 에 docker/.env · tls 가 없어 DB 시험 154 이 조용히 skip 됨 → R2R_REQUIRE_DB=1 로 다시) · 단위 498 · zoom_kept 2 · chain 9 · trend 8 · matrix 24 · dummy_matrix 4 + plain 4 · about_browser 2 · ribbon 16 · 묶음 · 흔적 검사는 04:00 의 ZIP 에서.
  - **옛 틀 e2e 전부**: F7 · F8(옛 틀 파일 `shell/HelpPanel` · `commands` · `present`)의 HEAD `29120ca` 에서 **866 지남 · 짐 0 · skip 8**(30.7 분 — 앞의 868 에서 발표 보기의 접기 둘 × 두 시간대 = 4 가 skip · 새 F8 시험 둘 × … = +2).
  - 경고(S5-14c §2): `indices.py` 는 바이트 그대로 · `app/quiet` 의 목록(글 · 갈래 · 모듈 `barshape.indices` · 까닭)을 모듈을 읽을 때 한 번 — 프로세스의 거르개 + `PYTHONWARNINGS`(spawn 일꾼). 시험 셋(앱 · spawn 일꾼 · 다른 모듈은 그대로) — 거르개를 빼면 앞의 둘이 짐. `server_quiet_check` 는 04:00 에 푼 묶음에서 처음 잼(게이트 0 · 가짜 한 줄로 짐을 봄).
  - F7: `lib/browserName`(Edge → Chrome(Headless 도) → Firefox · Safari 는 말하지 않음) — 옛 틀 · 2판의 정보 둘 다(2판은 이름표 전부를 보이던 것). F8: 옛 틀 `later` · 2판 `when` 으로 꺼짐 + 까닭 · 시작할 때 `data-present` 지움 · v070_present 의 접기 둘은 skip(까닭) + 새 시험.
  - **저녁 점검(U-134)**: 세마포어 45 쓰임(9,955 남음) · **스왑 4.29 / 5.12 GB(높음)** · 서버 · 시험 프로세스 21(e2e 도는 중) · 헤드리스 브라우저 5(e2e).
  - **U-135 걸음 1 — 짜 둠(아직 commit 하지 않음 · 검토 전 코드 셋)**: `dbsource/dummy_guess.py`(순수 · numpy) + `normalize._bar` 몇 줄 · 시험 단위 21 + normalize 둘 + DB 둘(`log.BarsData_dummy_null` — n 2 · 3 · 5 · 다시 시작 → 추정 · `log.BarsData_null` — 가르는 bar 0 · 층 그대로) · 변이 둘(확인을 빼면 · 적용을 빼면 짐) · **합성 874 의 저장된 자료에 그대로 돌림: 가르는 bar 0 · unconfirmed 93 · alternates 15,109 · no_stagger 12,547**. **알게 된 것**: 마지막 더미가 제 홀짝의 자리에 놓이면 제품의 첫 층으로 읽힘(재는 법의 한계 — 한 층 적게 · Datum 은 틀어지지 않음) → 시드의 더미(짝의 자리)는 짝수 n 에서 n − 1. 현장의 "1 ~ 2 적음"의 한 까닭일 수 있음 — 그림자 맞음의 줄이 가름. 시드에서 더미 층은 이제 엇갈리지 않게 쌓음(기록된 n 의 자료는 더미 행이 빠지므로 숫자 같음 — test_db_dummy 그대로).
  - 차례(S5-14d §3): 04:00 rc2 → U-135 걸음 1 commit → S5-14b §3 ② → F6 · F3 → F4 · F2 걸음 0 → F1 → 차례 6(Datum 몸은 stash 와 patch 로 둠). **U-번호와 부딪치는 줄**: 없음.

점검 요청: 있음 — **U-135 걸음 0(한 장 · 코드 0)** `fb30443` · `docs/v070_reports/S5_U135_걸음0.md`.
  **먼저 볼 파일 셋**: `docs/v070_reports/S5_U135_걸음0.md` · `docs/v070_review/tools/field_parity_gap.py`(`bar_stats` ② · ④ — 그대로 씀이 아니라 바탕) · `backend/barshape/dbsource/normalize.py`(`_bar` 의 U-133 덩이 — 더할 자리)
  - **확인의 문턱을 이 PC 의 자료로 정함**: 도구를 scratch 에 복사해(결과 파일을 검토자 폴더에 쓰지 않게) 합성 874(27,749 bar)에 돌림 — 처음이 번갈지 않는 bar 93 · 건너뛴 뒤 비(G_뒤/G_앞) 가장 작은 0.243 · 10 % 0.66 · 가운데 0.87 · G_뒤 가장 작은 57.7 µm. 그래서 **G_앞 ≥ 20 · G_뒤 ≤ 0.2 × G_앞 · G_뒤 < 50 µm**(비 0.3 만이면 합성 1 bar 를 가름).
  - 알게 된 것: 시험 DB 의 `log.BarsData` · `_e2e` · `_midnight` · `_scale` 넷 모두 **ADDITIONAL_DATUM 열이 없음** → 지금 그 자료에는 추정이 돌지 않음(읽지 않은 열) — 문 1("rc8 과 같은 숫자")을 참으로 지키려면 열이 있고 모두 NULL 인 표가 따로 필요(Q3).
  - 여쭐 것 셋(§10): 문턱을 현장의 나눔으로 굳힐지 · m = 0 인 NULL bar 의 말 · 시험 DB 의 표를 더할지.
  - 검토 전 코드 둘(`7192098` · `d8e4ee0`) — 걸음 1 은 답 뒤. 그 사이 Datum 몸(차례 6 걸음 4 ~ 6)은 짜 둠(아직 commit 하지 않음 · 옛 틀 e2e 전부 도는 중). **U-번호와 부딪치는 줄**: 없음.

점검 요청: 있음(**rc2 앞 — 04:00 전에 답이 필요**) — **rc2 의 기준 `8304e1e` 에 있는 흠 하나: FP 연속 차트를 확대하면 같은 묶음의 품질 사슬 · 롤 경향이 페이지를 하얗게 만듦** · 고침 `d8e4ee0`.
  **먼저 볼 파일 셋**: `frontend/src/baro/groupZoom.ts` · `frontend/src/baro/trendBody.tsx`(zoom 을 읽는 곳 셋) · `scripts/zoom_kept_check.cjs`
  - 까닭: FP 연속 차트 종류는 묶음의 `zoom` 을 무엇의 것인지와 함께 둠(`keep` · `keepKeys: ['zoom']` → `{v, for}`) · 사슬 · 경향(차례 5)은 그것을 `[a, b]` 로 읽어 `zoom.join` 이 던짐 → React 가 페이지를 내림. **재현**: 모델 → 둘 배치 → 롤 경향 + FP 연속 차트 → FP 차트에서 ⌘+휠 → 흰 페이지("q.join is not a function"). 차례 6 의 FP 연속 차트에서 보기(Q4)를 짜다가 찾음.
  - 고침: `baro/groupZoom` — 그대로의 `[a, b]` · 같은 롤(차례 무관)의 것이면 그 쌍 · 다른 롤 · 데이터 세트 · 모델의 것이면 전체 · 그 밖은 없음. 사슬 · 경향의 읽는 곳 셋씩. core 0 · 옛 틀 파일 0.
  - 시험: `groupZoom.test` 넷 · `zoom_kept_check` 둘(창이 남음 · 오류 0 · 그 bar 축이 따라 다시 그림 — **고침을 빼면 창 0 · 'q.join' 으로 짐**) · 단위 501 · chain 9 · trend 8 · diag 7.
  - **rc2 를 어디서 자를지 — 여쭘**: (가) **`8304e1e` + 이 고침 하나**(cherry-pick — 이 PC 에 가지 `v070-rc2-candidate` = `0ff0b05` 를 만들어 둠 · 아직 밀지 않음): 지어 띄워(8049) `zoom_kept_check` 둘 · chain 9 · trend 8 · diag 7 지남. 고르시면 그 가지를 밀고 04:00 에 `--ref 0ff0b05`. (나) `8304e1e` 그대로 + CHECK_rc2 의 알려진 것 "FP 연속 차트를 확대하면 같은 묶음의 품질 사슬 · 롤 경향이 페이지를 하얗게 만듦(새로 고침으로 돌아옴)". 기본안 **(가)**(흰 페이지는 사용자가 피할 길이 없음). 03:00 까지 답이 없으면 (나)로 자름.
  - 그 사이: 차례 6 걸음 4 ~ 6(Datum 추세의 몸)은 짜는 중 — 아직 commit 하지 않음(검토 전 코드: `7192098` · `d8e4ee0` 둘). **U-번호와 부딪치는 줄**: 없음.

점검 요청: 있음 — **S5-14 §3 (나) 롤 매트릭스의 더미 층** · 코드 `7192098` · rc2 의 기준은 `8304e1e` 그대로(이것은 rc3).
  **먼저 볼 파일 셋**: `backend/app/matrix.py`(`_dummies` · `cum += nd`) · `frontend/src/views/roll/MatrixPanel.tsx`(빗금 띠 · □) · `scripts/dummy_matrix_check.cjs`
  - `[누적 층수]`: bar 의 칸이 n 만큼 뒤에서 시작 · 가로축 끝 = Σ(제품 + n) · **칸 앞에 옅은 빗금 띠**(NG 와 같은 옅은 색 + 빗금 — 색만이 아님). `[bar 순번]` · `[정규화]`: 칸 **왼쪽 아래 □**(왼쪽 위 = 재시작 삼각형 · 오른쪽 위 = 사건 점 · 오른쪽 아래 = 측정의심 점이라 빈 귀퉁이). 툴팁 "더미 n층 — 먼저 쌓음 (칸 앞의 빗금 띠 | 왼쪽 아래 □) · 누적 층수에만 넣음 · 등급 · 집계에는 넣지 않음".
  - 넣지 않은 것: 칸의 값 · 색 · 열 평균 · 등급 몫 · 층수 불일치(그대로). 더미가 없는 표는 `dummy` 를 보내지 않음 → 지금과 글자 하나 다르지 않음.
  - 시험: `test_matrix` 하나(칸의 자리 = 그때까지의 n 의 합 · 폭 · 값 · use 그대로 · 끝 +8 · bar 순번 그대로 — 더함을 빼면 짐) · `matrixDummy.test` 둘(툴팁 · 더미 없는 bar 는 그대로) · `dummy_matrix_check`(따로 둔 더미 자료: □ 16/16 · 띠 17/17 · 끝 720 · 720 · 760 — 그리기를 빼면 0/17 로 짐 · `plain` 으로 더미 없는 기본 자료: 0 · `dummy` 없음 · 끝 그대로). 단위 497 · pytest matrix 14.
  - **옛 틀 문(MatrixPanel · matrixUtil 이 옛 틀 파일)**: 사진 matrix 넷 · cards 넷 **0 px** · **옛 틀 e2e 전부 `7192098` 에서 868 지남 · 짐 0**(30.9 분).
  - **§4 의 답(S5-13 요청 `d8dd82a` 의 한 줄을 다시)**: `dataset.py` 를 고치면 **엔진 지문이 바뀜** — `engine_key`(`dataset.py:53`)가 `barshape/*.py` 를 모두 해시 → 다음에 열 때 **모든 데이터 세트가 '계산 필요'**(저장된 층에서 다시 셈 · DB 를 다시 읽지 않음).
  - CHECK_rc2 의 "롤 매트릭스는 아직 더미 층을 따로 보이지 않음"은 그대로(rc2 는 `8304e1e`). 다음: 차례 6 걸음 4(Datum 추세의 몸) · 20:00 저녁 점검. **U-번호와 부딪치는 줄**: 없음(U-133 의 '롤의 층 세기에는 넣음 · 다른 셈에는 넣지 않음' 그대로).

점검 요청: 있음 — **차례 6 걸음 1 ~ 3(Datum 추세의 종류 · 옵션 · 명령)** · 코드 `6713c30` · 매트릭스의 층 수(더미)는 물음 하나. rc2 의 기준은 `8304e1e` 그대로(이 commit 은 rc2 에 들지 않음).
  **먼저 볼 파일 셋**: `frontend/src/baro/order6Options.ts` · `frontend/src/baro/order6Commands.ts` · `frontend/src/baro/order6Options.test.ts`
  - 종류 `rolldatum`: rc8 의 줄 자리(롤 분석 › 층 흐름 · 크게) · **몸이 오기 전(걸음 4)까지 꺼짐 + 까닭**(U-46) · 모델 하나씩 · 고른 롤 · bar 는 표식(품질 사슬 · 롤 경향과 같은 takes).
  - 옵션: 산점도의 가로(Datum 성분 여덟) · 세로(지수 셋 · 처음 = 최종 MARGIN) = **창**(Q1 — rc8 의 select 의 값 그대로) · 도구 = 종류 · 분석 조건 = 묶음(FP 연속 차트의 RT_COND 그 둘).
  - 명령: 전체 범위 · 값 맞춤(차례 5 의 `two` 를 같이 씀 — export 만 더함) · 발자국 재생(Q3) · FP 연속 차트에서 보기(Q4) — 부품이 `can` 으로 답하지 못하면 꺼짐 + 까닭.
  - 시험: `order6Options.test` 넷 · 단위 495 · ribbon 17 · v07 25 · detail_menu 40 · chain 9 · trend 8 그대로. core 0 · 옛 틀 파일 0.
  - **매트릭스의 층 수(더미) — 물음**: `[누적 층수]` 의 칸 폭 = 조각의 `n_layers` = **제품 층만**(더미는 받는 곳에서 이미 빠짐) → 지금 매트릭스는 더미 층을 칸으로도 수로도 보이지 않음 · 층수 불일치 0(따로 둔 자료 · 서버로 봄). 더미 층을 누적에 넣어 보일지(웹을 쓴 길이 — 현장 눈)는 `app/matrix.py` 한 곳의 일이지만 **뜻을 정하는 일**이라 여쭘: (가) 지금대로(제품 층만 · 알려진 것에 한 줄) (나) 누적에 더미 n 을 더함(칸 앞에 옅은 띠). 기본안 (가).
  - 검토 전 코드 둘(`a6ce631` · `6713c30`) — 답이 올 때까지 새 코드 없음. 다음: 04:00 rc2 자르기. **U-번호와 부딪치는 줄**: 없음.

rc2 와 무관한 가지의 일(rc2 의 기준은 `8304e1e` 그대로) — **더미 bar 의 층 번호를 창마다 확인**(따로 둔 더미 자료 · 게이트의 기본 데이터 세트를 잠시 그것으로 · 끝나고 되돌림):
  - **FP 연속 차트** `bcbce52` `dummy_fprun_check`: 틀의 툴팁 "k층 (홀|짝)" — D2(n 5) 는 6 아래가 없음(6 … 98) · 두 롤 모두 홀짝이 번호와 맞음(40/40 · 32/32 — 홀수 n 에서도 현장의 홀짝). 번호를 옮기지 않으면 1 … 93 · 홀짝 0/40 으로 짐.
  - **카드**: 층 번호를 보이지 않음(층수 불일치 · NG 수만) → 더미 bar 가 '층수 불일치'로 세어지지 않는지 서버로 봄: DEQ7 bar 19(18 + 다시 시작의 중단 조각) · **불일치 0** · NG 1(D3 bar 4 의 중단 — 뜻한 대로) · bar 의 층수 = 기준 층수(예: Bar3 115 = 120 − 5).
  - 남은 것: 매트릭스의 층 수(누적 층에 더미를 어떻게 보일지 — 걸음 0 의 한 장을 먼저) · 그 뒤 차례 6 걸음 1 ~ 3(Q1 ~ Q4 의 답 받음).

점검 요청: 있음 — **S5-13 §3(NULL 을 '더미 없음'이라 말하지 않음) · rc2 의 기준 commit** · 코드 `a6ce631` · 글 `8304e1e`(CHECK_rc2 의 한 줄).
  **먼저 볼 파일 셋**: `backend/barshape/dbsource/normalize.py`(`unknown` 의 줄) · `backend/tests/test_db_normalize.py`(끝의 `test_null_is_unknown_not_no_dummy`) · `docs/v070_reports/CHECK_rc2.md`(알려진 것)
  - 받는 곳: 열을 읽었는데 bar 의 값이 모두 NULL 이면 보고의 `dummy_unknown` 을 셈 · bar 의 `src.dummy_unknown = true`(셈은 그대로 n 0 · 열이 없는 표는 표시하지 않음) · 불러오기의 한 줄 "더미 기록이 없는 bar k 개(기록 앞의 자료) — 더미 층이 섞였을 수 있음". dbsource 안 · 계산 파일 0 줄.
  - 시험: NULL · NaN · 0 · n · 열 없음(가름을 빼면 짐) · 줄의 말 · 실제 DB(따로 둔 자료의 D1 bar 6 = NULL). **전체 pytest 882 지남**(DB 포함 · 11 분 · `8304e1e`). 옛 틀 파일 0 — 옛 틀 e2e 는 `41cf2b1` 868 그대로.
  - CHECK_rc2: 그 줄을 "**더미 층 수가 비어 있는 bar**(현장이 그 값을 적기 전의 자료) … 불러오기의 한 줄이 그 수를 알림"으로(날짜가 아니라 값) · 흔적 검사 0.
  - **§4 의 물음에 붙일 한 줄**: `dataset.py` 를 고치면 **엔진 지문이 바뀜** — `engine_key` 가 `barshape/*.py` 를 모두 해시함(`dataset.py:53`) → 다음에 열 때 **모든 데이터 세트가 '계산 필요'**(저장된 층에서 다시 셈 — DB 를 다시 읽지는 않음).
  - **rc2 의 기준 commit: `8304e1e`**(S5-11 · S5-12 · S5-13 에서 받은 것 모두 + 이 §3). 04:00 에 `make_bundle.py --ref 8304e1e --version 0.7.0-rc2 --offline` → 풀어 다른 포트로 띄움 → 05:10 CHECK_rc2 · rc2 의 점검 요청.
  - 그 사이(rc2 와 무관한 가지의 일): 매트릭스의 층 수(더미) → FP 연속 차트 · 카드의 층 번호 확인 → 차례 6 걸음 1. **U-번호와 부딪치는 줄**: 없음.

점검 요청(더함): **core 한 줄 — 몸이 종류를 엶(S5-11 (다))** · 코드 `843a29f`(core +6 −3 · 세 파일) · `7b8a762`(진단의 근거 줄) · 글: CHECK_rc2 의 알려진 것 한 줄을 고침.
  **먼저 볼 파일 셋**: `frontend/src/core/windows/kind.ts`(`BodyProps.open`) · `frontend/src/core/app/windows.tsx`(`onOpen` 을 넘김) · `frontend/src/core/app/FrameApp.tsx`(`run(\`open.${k}\`)`)
  - 몸이 `open(kind)` 를 부르면 그 종류의 리본 명령 `open.<kind>` 를 그대로 돌림(고른 것에 대해 — 리본을 누른 것과 같음). 진단: 탭만 가리키는 근거 줄 → 그 탭이 2판 창이면(롤 경향 · 품질 사슬 · FP 연속 차트 · 마진·Grade · 풀링 추세) 여기서 엶 · Datum 추세 · 층 히트맵 · bar 화면은 다리 그대로. 시험: `diag_check` 일곱(E2 → 롤 경향 창 0 → 1 · 주소 그대로 — **core 줄을 빼면 옛 틀로 가서 짐**) · 단위 491 · v07 · ribbon · detail_menu · matrix · trend · chain · fprun_frame 그대로.
  - **진단 후보가 서는 롤**: 아직 — 후보는 찾은 유형(A7 · B2 · B6 — 모두 가설의 관련 유형에 있음)이 가설의 점수(지지 · 반대 사실)를 넘어야 서는데 합성 데이터는 모두 배제로 떨어짐; 가설의 기대 모양을 만드는 자료는 시간이 듦 → S5-12 §6 대로 이번 판은 `diag_check` 의 '후보 하나 더함'으로 둠.
  - rc2 의 기준(안): 이 둘까지 든 HEAD. 옛 틀 파일 0(이 묶음) — 옛 틀 e2e 는 앞의 `41cf2b1` 868 그대로.

점검 요청: 있음 — **S5-12 의 차례 1 · 2(rc2 앞)** · 코드 `41cf2b1`(§2 옛 틀 DB 연결 줄) · `166b979`(마진율 재현 줄의 말 — 아래 ③) · 글 `6a4b8ff`(§3 CHECK_rc2 고침 · `dummy_layers_check`).
  **먼저 볼 파일 셋**: `frontend/src/views/DbLoad.tsx`(StatusChip · 연결 줄) · `scripts/db_line_check.cjs` · `docs/v070_reports/CHECK_rc2.md`
  ① **§2 연결 줄**(옛 틀 파일 `DbLoad`): 사이트 이름과 상태만 — "● 연결됨 · 1.6 ms · SQL Server 16.0…"(서버 자신의 이름도 뺌) · 옛 틀의 `host:port · DB · 표` 줄을 걷음(새 틀은 이미 그랬음) · 실패는 "연결 실패 — <사이트> · <까닭의 종류>"(서버의 안전한 분류 · 툴팁에 오류 번호) — 서버의 문장은 보이지 않음(그 문장의 '할 일' 글에 기본 표 이름 `log.BarsData` 가 들어 있어 — `dbsource/errors.py` 는 고치지 않음). 시험 `db_line_check` 셋(연결됨 · 실패 — 날 글에 주소 · DB 를 넣은 route: 화면 · 툴팁에 0 · 옛 줄을 되살리면 주소 · 포트 · DB · 표가 다 새어 짐) · e2e `status.spec` 의 칩 말을 새 꼴로. **옛 틀 e2e 전부 `41cf2b1` 에서 868 지남 · 짐 0 · 흔들림 0**(30.6 분).
  ② **§3 CHECK_rc2**: #6 은 **확인한 창만** — 따로 둔 더미 자료를 게이트에 불러(사이트 `dummy` = `log.BarsData_dummy`, 이 PC 의 설정에만) `dummy_layers_check`: **FP 차트의 층 축이 현장 번호**(n 5 bar: 25 · 45 … 120 / n 0: 20 … 120; 번호를 옮기지 않으면 20 … 115 로 짐). FP 연속 차트 · 카드 · 매트릭스는 확인 전이라 알려진 것으로(매트릭스는 더미 층을 따로 보이지 않음) · 주소 줄의 알려진 것을 지움 · 흔적 검사 0 · **rc2 로 지어 봄**(HEAD · `--version 0.7.0-rc2`): 177 파일 · `설치와_실행.txt` · `docs/CHECK_rc2.md`(사진 고리 0) · 묶음 검사 · 흔적 검사 지남.
  ③ **시험이 찾은 것 — 마진율 재현의 더미 bar**: 더미 자료를 실제로 불러 보니 **새 DB 데이터 세트는 크기와 상관없이 설비 조각으로 셈**(`ingest_stream` — 그 요약은 dataset.py 안에서) → 더미 bar 를 맞춤에서 빼는 길(`margin_uids`)은 **이미 있는 데이터 세트에 더할 때만** 탐. 가장 흔한 길에서는 섞임 — 줄의 "큰 불러오기"를 걷고 "더미 bar n 개가 맞춤에 섞임(현장 값이 더미를 넣고 셈)"으로(`166b979`) · CHECK 의 알려진 것도 그렇게. **여쭘: 흔한 길에서도 빼려면 `dataset.py` 의 `ingest_stream` 요약에 한 줄(그 bar 의 `src.dummy` 를 `m_uids` 에서 뺌) — 넣을지.**
  ④ 알게 된 것: 이 PC 의 '회사닮음 874' 데이터 세트도 "더미 층 섞임"이 붙음 — 11/25 뒤에 닿는 DB 불러오기를 받는 곳 앞에 했으므로 규칙대로(그 표에는 더미가 없지만 화면은 알 수 없음). 게이트의 기본 데이터 세트는 확인 뒤 되돌림.
  - **rc2 의 기준 commit(안)**: 받아 주시면 이 요청까지 든 HEAD. 04:00 에 `--offline` 으로 짓고 풀어 띄워 봄 → 05:10 `CHECK_rc2` · rc2 의 점검 요청.
  - core 0 · 옛 틀 파일 하나(`DbLoad`). **U-번호와 부딪치는 줄**: 없음.
  - 그 뒤(S5-12 §6 의 4): 진단 후보가 서는 롤 → core 한 줄 → 매트릭스의 층 수 → 차례 6 걸음 1(Q1 ~ Q4 의 답 받음).

S5-11 §6 의 5 — ① **더미 bar 의 시험 자료를 따로 둠** `c16b426`: `seed_mssql --dummy` → `log.BarsData_dummy`(시드 · 874 는 그대로) — DEQ7 롤 셋 · n 0 · 2 · 5 · 홀수 3 · NULL · 더미 안에서의 다시 시작(3 층) · 더미 뒤의 다시 시작(40 층) · 시험 `test_db_dummy`(실제 SQL Server — 선택 열을 찾아 읽음 · 모든 run 에서 뺌 · TOTAL − n · 홀짝 = 현장 번호 · **segments 로 가르면 더미 bar 가 '미완'이 아님** · 다시 시작 = ng + valid; TOTAL − n 을 빼면 짐). 알게 된 것: 한 bar 안의 다시 시작은 받는 곳이 아니라 segments 가 가름 — 더미 안에서 멈춘 run 은 받는 곳에서 사라질 뿐(조건 1 의 '조각'은 segments 의 조각). **아직 못 한 것: 진단 후보가 서는 롤** — 합성 데이터의 진단은 13 모델 모두 후보 0 · 후보는 가설(R1 …)의 기대 모양과 맞아야 서서 자료를 찾는 중; 그 전까지 `diag_check` 의 '후보 하나 더함'은 그대로. 검토 전 코드가 둘(S5-11 의 1 ~ 4 · 이 시험 자료)이라 새 코드는 검토를 기다림.

점검 요청: 있음 — **S5-11 의 차례 1 ~ 4** · 코드 `2dc5442` · `6795ba6`(1 — 조건 2 · spill 한 줄) · `bffcd7c`(2 — 옛 틀 bar 머리) · `372e641`(3 — 낮은 대비) · 글 `ba3aad7`(4 — CHECK_rc2 초안).
  **먼저 볼 파일 셋**: `backend/app/jobs/__init__.py`(`dummy_reload` · `margin_line` · `DUMMY_SPLIT`) · `frontend/src/baro/oldParts.css`(끝의 다섯 줄) · `docs/v070_reports/CHECK_rc2.md`
  ① **조건 2**: DB 불러오기의 upload 줄에 `dummy_split = 1` · `additional_datum`(열을 읽었는지 — n 0 과 '열 없음'을 가름) · 데이터 세트의 `dummy_reload` = DB 불러오기 하나가 **2026-11-25 이후에 닿는데 그 표가 없음** → 2판: 탐색기의 데이터 세트 이름 끝 " · 더미 층 섞임"(긴 이름은 두 끝이 남음 · 툴팁에 다) · 옛 틀: "다시 로드 필요" 곁의 칩 "더미 층 — 다시 불러오기"(title 에 온 문장). **spill**: 마진율 재현 줄에 "큰 불러오기 — 더미 bar n 개가 맞춤에 섞임"(dataset.py 0 줄 · 줄을 `margin_line` 하나로). 시험: dummy_reload 다섯 경우 · 줄 셋 · 실제 DB 불러오기가 표를 씀(test_db_load_api) · 화면은 `dummy_reload_check`(route — 2판 쪽을 빼면 짐).
  ② **옛 틀 bar 머리**(BarView — 옛 틀 파일): "더미 n 층 · 층 번호는 제품 층부터"(title: 현장의 번호 = 여기 + n) · n 0 이면 아무것도 없음 — `bar_dummy_check`(route — n 3 · n 0).
  ③ **낮은 대비**: FP 연속 차트의 줄 이름 · 글(#5B6470) · Recharts 의 눈금(#666 — **이 판의 Recharts 는 `.recharts-cartesian-axis-tick-value`** 라 앞의 '…-tick text' 규칙(글 크기 12 px 도)이 맞지 않았음) · NG 보라(어둡게에서 밝게) · 탐색기의 등급 글자(밝게에서 B · C · D 는 2.0 · 1.6 · 2.6 : 1 → 흐린 글 — 글자가 등급을 말함; A · E · 어둡게는 그대로). **잼: 어둡게 · 밝게 1920 넷 — FP 연속 · 풀링 · 롤 요약 · 롤 비교 · 롤 통계 · 매트릭스 · 품질 사슬 · 롤 경향 · 진단 · 마진 모두 낮은 대비 0 · 12 px 아래 0**(사진 `docs/v070_review/img/S5_11_풀링_어둡게_1920` · `_FP연속_어둡게_1920` · `_롤요약_밝게_1920`). 모두 2판 안 — 옛 틀 0.
  ④ **CHECK_rc2 초안**: 받는 법은 ZIP 의 `설치와_실행.txt` 로 · 새로 볼 것 일곱 · 옛 틀로 가는 것 16(ribbon 의 줄에서 셈) · 알려진 것 다섯 · 흔적 검사 0(ZIP 의 꼴로 — 사진 고리 뺀 뒤).
  - **옛 틀 e2e 전부 `372e641` 에서 867 지남 · 4 건너뜀 · 짐 0 · 흔들림 1**(datum.spec utc — 다시 해 지남; 옛 Datum 탭은 이번 묶음이 건드리지 않음 · 앞 판 868 에서 지남) · 30.9 분 · `~/r2r_v070/logs/e2e_full_1126d.log`.
  - core 0 · 옛 틀 파일 둘(`DatasetSwitch` · `BarView`). **U-번호와 부딪치는 줄**: 없음(U-133 · S5-5 Q7 기본값 그대로).
  - 다음(S5-11 §6 의 5): 따로 둔 더미 시험 자료(진단 후보가 있는 롤 포함) → core 한 줄(몸이 종류를 엶) → 매트릭스의 층 수 → 차례 6 걸음 1. 04:00 에 rc2 를 자름(ZIP 은 그때 실제로 다시 지음).

점검 요청: 있음 — **U-133 받는 곳(NOTE_1125d §9.1 · §9.4 의 답으로 — S5-10 §3 대로 차례 6 앞)** · 코드 `9f9c285`(받는 곳) · `54ad15c`(마진율 재현에서 더미 bar 를 뺌).
  **먼저 볼 파일 셋**: `backend/barshape/dbsource/normalize.py`(`_bar` 의 U-133 줄) · `backend/tests/test_db_normalize.py`(끝의 셋) · `backend/app/jobs/__init__.py`(`margin_uids`)
  ① **받는 곳**(dbsource — 엔진 지문 밖 · 계산 파일 0 줄): n = bar 행들의 `ADDITIONAL_DATUM` 가장 큰 값(NULL · 열 없음 = 0 · 행마다 다르면 가장 큰 값 + 알림) · `LAYER_NO ≤ n` 행을 **모든 조각에서** 뺌 · 제품 층 = `LAYER_NO − n` · **`TOTAL_LAYER − n`** 을 실음(§9 [2] — 현장의 TOTAL 은 더미를 셈) · **홀짝은 바꾸기 앞의 원래 번호(또는 LAYER_NAME)로** · 카메라 꺼진 층도 − n · `src["dummy"] = { n · 원래 TOTAL · 행 수 · 때 }`(app/layer_name 이 읽음 — 2판의 창이 보이는 번호 = 안 + n) · 더미만 든 조각은 bar 가 아님(보고의 수 `dummy_only`). `ADDITIONAL_DATUM` 은 SELECT 의 열로만(§8 — WHERE 에 쓰지 않음; B1 의 선택 열 그대로).
  ② **마진율 재현**(§9.4): 더미 bar 는 맞춤에서 빼고 불러오기의 한 줄에 "더미 bar n 개는 현장 값이 더미를 넣고 세어 맞춤에서 뺌" · `dataset.margin_summary` 의 `uids` 로(dataset.py 0 줄).
  ③ **문**: 받는 곳 시험 셋(가름 · 번호 · TOTAL − n · 홀짝이 원래 번호 · NULL/0/열 없음 = 더미 없음 · 더미만 든 조각 · 꺼진 층 − n) — **가름 · TOTAL − n · 홀짝의 자리를 하나씩 빼면 짐** · `margin_uids` 하나(빼지 않으면 짐) · **전체 pytest 876 지남**(DB 포함 · 11 분) · 엔진 지문 시험 그대로.
  ④ **여쭘**: (가) **큰 불러오기(spill)** 의 마진율 재현은 `dataset.py` 안에서 셈 — 더미 bar 를 빼려면 dataset.py 한 줄(S5-5 가 손대지 말라 한 파일) · 지금은 빼지 못함(한 줄에 그 사실을 적지도 않음). 고칠지 · 둘지. (나) 다음 차례: **시험 DB 의 합성 데이터에 더미 bar 를 넣기**(seed — DB 시험의 바탕이 바뀜 · 따로 표?) · 매트릭스의 층 수 · 옛 틀 bar 머리의 "더미 n 층"(S5-5 Q7) — 어느 것을 먼저.
  - core 0 · 화면 0 · `barshape/` 는 `dbsource/` 만. **U-번호와 부딪치는 줄**: 없음(U-133 그대로 · U-130 은 §9.2 대로 뒤의 적층 시간에서).
  - 검토를 기다리는 코드: 차례 5(+ S5-10b) · 이 U-133 — **둘**이라 새 코드는 멈추고 기다림.

**차례 6 걸음 0 씀** `bdf16cc` — `docs/v070_reports/S5_차례6_걸음0_Datum추세.md`(코드 0 · 정할 것 Q1 ~ Q4 — 산점도 지수 · 이동 지도 · 발자국 재생 · FP 연속 차트로 · U-133 은 이 창이 직접 닿음). 걸음 1 은 차례 5 를 받고 이 답이 온 뒤.

점검 요청: 있음 — **5단계 차례 5(품질 사슬 · 롤 경향 · 진단을 창으로) 걸음 0 ~ 15 · 켬** · 코드 `c480ba1`(0) · `0127bc5`(1 ~ 3) · `2c05ab8` · `30e9f67`(4 품질 사슬) · `cb63b49`(rtHost — FP 연속 차트에서 옮김) · `b317009` · `7f04e7a`(4 롤 경향) · `4ad39e1` · `805efa0`(4 진단) · `b46be17` · `bf80ade`(7 도구 · 전체 범위 · 값 맞춤) · `7427522` · `84dc75f`(12) · `9b97159` · `455c973` · `d64166a`(13 · 옛 그림의 <select>) · `9ffc3f1` · `60e931c`(14 · 15 · 켬).
  **먼저 볼 파일 셋**: `frontend/src/baro/trendBody.tsx` · `frontend/src/baro/rtHost.tsx` · `scripts/order5_same_check.cjs`
  ① **꼴(S5-10 의 답대로)**: 세 창 모두 모델 하나(여럿 = 넘겨 보기) · 롤 = 고른 롤(매트릭스의 차례) · 모델만이면 기간의 첫 롤 + 머리 "첫 롤 — 롤을 고르면 그 롤들"(Q4) · 품질 사슬의 결론 = 묶음의 지금 bar 의 롤 — 머리 "결론: R… (지금 bar 의 롤)" / "(고른 롤의 첫)"(Q1) · 진단 = 창 하나(서랍의 몸 · [닫기] 없음 — Q2) · 후보를 누르면 묶음의 강조(보기 `focus`) — 머리 "강조: R1 …" + ×(Q3) · 리본의 옛 줄 넷(품질 사슬 · 롤 경향 둘 · 진단)을 걷음.
  ② **물음은 하나로**: 분석 조건(rtOut · rtPick) · 롤 경향 · 조건 아래 · 진단을 FP 연속 차트의 몸에서 `baro/rtHost`(useRtHost)로 옮겨 셋이 같이 씀 — FP 연속 차트와 함께 열어도 서버에 롤 경향 1 번 · 진단 1 번(시험이 셈) · 옮김은 줄 그대로(fprun 시험 여섯 그대로).
  ③ **틀의 몫**: 도구(선택 · 이동 · 확대·축소) = 종류의 옵션 · 전체 범위 · 값 맞춤 = 창의 명령(부품이 답함 — rc8 의 도구 줄 · 안내 줄은 2판에서 그리지 않음) · 막대 · 점 클릭 = 묶음의 지금 bar · 두 번 클릭 = 상세 창 · 진단의 근거 줄: bar 가 있으면 그 bar(여기 머묾), 탭만이면 옛 롤 화면의 그 탭(다리).
  ④ **문**: `order5_same_check` 여섯 — rc8 의 아래 탭 · 서랍과 **품질 사슬 bar 104 · 롤 경향의 점 1,104 · 띠 102 칸 · 진단의 네 칸의 수가 같음** · `chain_check` 아홉(⌘+휠 42 → 18 bar · 전체 범위 → 42) · `trend_check` 여덟 · `diag_check` 여섯(뺀 것마다 짐) · `order5_words_check` 열쇠 밖 142 → 0(서버의 문장 25 조각은 따로 — 7단계) · e2e `v070_order5_window`(seoul · utc) · 어둡게 1920 넷: 셋 · 마진 모두 12 px 아래 0 · 낮은 대비 0(사진 `docs/v070_review/img/S5_차례5_품질사슬 · _롤경향 · _진단_어둡게_1920` · 마진 넷 `S5_10_마진_어둡게_1920`) · 옛 그림 아홉(c480ba1 바탕) 0 · 옛 틀 e2e 골라 셋(70 · 56 · 44 지남) · 단위 491 · v07 · ribbon · detail_menu · matrix · cards · pooled · margin · fprun_frame 그대로.
  ⑤ **시험이 찾은 것 · 여쭘**:
   (가) **ui_measure 의 눈먼 곳 둘**(`7427522`) — SVG 글을 `color` 로 읽었고(`fill` 이 보이는 색) 주제 밖 색은 대비를 따지지 않았음. 고치니 차례 5 셋 외에 **이미 받은 창에서도**: 어둡게 FP 연속 차트 90 · 풀링 추세 40 · 롤 요약 12 · 밝게는 창마다 같은 'B' 9(탐색기의 등급 글자로 보임). 마진 · 매트릭스 · 차례 5 는 이번에 고침(`84dc75f`). **나머지(FP 연속 차트 · 풀링 · 롤 요약 · 탐색기 'B')를 지금 짧은 한 묶음으로 고칠지 여쭘**.
   (나) **옛 그림의 <select> 가 한 번 켠 사이에도 4 px 달라짐**(같은 c480ba1 을 지어도) → 두 그림 시험이 <select> 를 시스템 모양 없이 찍고 바탕을 c480ba1 에서 다시 찍음(`9b97159`). 다른 옛 바탕(T1 · FP4 · MX · CARDS)은 이번에 CARDS 만 써 봄 — 0.
   (다) 진단 근거의 '탭만' 줄은 옛 틀로 감 — 몸이 틀의 다른 창을 열 길이 없음(BodyProps 에 open 없음). core 에 "몸이 종류를 연다" 한 줄을 더할지 여쭘(넣으면 근거 → 2판의 롤 경향 · 품질 사슬 창).
   (라) 합성 데이터의 진단에는 **후보가 없음**(13 모델 모두) — `diag_check` 는 서버의 답에 후보 하나를 더해 누름.
  - core: 0. backend: 0. 옛 틀 파일 일곱(`QualityChain` · `RollTrend` · `DiagPanel` · `EffectLegend` · `lib/winLink` · `lib/useRollAxis` · `lib/winRt`) — **옛 틀 e2e 전부 `49a8170` 에서 868 지남 · 4 건너뜀 · 흔들림 0 · 짐 0**(30.8 분 · 일꾼 하나 · `~/r2r_v070/logs/e2e_full_1126c.log`) — 빚 없음.
  - **U-번호와 부딪치는 줄**: 없음(U-43 두 번 클릭 · U-46 · U-128 · U-129 따름 · U-133 은 Q5 대로 — 서버 문장 안 층 번호는 받는 곳의 걸음에서).
  - S5-10b 함 `56ed52c` — ZIP 맨 위 `설치와_실행.txt`(저장소 `packaging/INSTALL_AND_RUN.txt` 를 map 으로) · README 둘째 줄이 가리킴 · rc<n> 이면 `docs/CHECK_rc<n>.md`(사진 고리 뺌 · 없으면 묶기 멈춤) · 묶음 검사가 둘을 봄 · 시험 70 지남 · 실제로 지어 봄: `--version 0.7.0-rc2` 는 'CHECK_rc2.md 가 HEAD 에 없음'으로 멈춤 · `0.7.0-d1126` 은 176 파일 · 맨 위에 `설치와_실행.txt`(UTF-8 이름 표시 0x800 — Windows 탐색기에서 이름이 깨지지 않음) · 흔적 검사 지남.

차례 5 — 걸음 0 `c480ba1`(옛 그림 바탕 여섯 · `~/r2r_v070/baseline_CT` · 두 번 찍어 0 화소) · 걸음 1 ~ 3 `0127bc5`(종류 셋 · 옵션 · 분석 조건 = FP 연속 차트의 rtOut · rtPick · ribbon_check S4-22 를 그 뜻대로 넓힘) · 걸음 4 품질 사슬 `2c05ab8`(옛 틀 파일 셋의 받침 · useAxisNav 가 창의 가게를 읽음) · `30e9f67`(몸 · Q1 · Q4 · `chain_check` 일곱 — 뺀 것마다 짐). 옛 그림 여섯 · 옛 틀 e2e 열하나(70) 지남. 다음: 롤 경향 · 진단.
  - **알림 — 옛 풀링 · 마진 그림의 바탕을 다시 찍음**(`~/r2r_v070/baseline_PM`, 앞의 것은 `baseline_PM_before_1126_reboot`): 다시 켠 뒤 세 장 모두 **`<select>` 의 그림만**(4 px 넓어짐 · 화살표) 달라짐 — 고치지 않은 HEAD 로(git stash) 찍어도 같이 다름 · Chrome 157.0.8103.80 그대로 · macOS 갱신 없음 → 이 PC 의 다시 켬이 바꾼 것. 다른 옛 바탕(T1 · FP4 · MX · CARDS)도 쓸 때 같은 일이면 같은 길로(고치지 않은 HEAD 로 확인 뒤 다시 찍음).
  - 게이트 서버를 다시 켠 뒤 화면이 `/api` 를 다른 곳으로 보냄(R2R_API_URL 을 빠뜨림) — 고침 · 띄우는 줄을 기록에 적음.

**빚 갚음 — 옛 틀 e2e 전부(차례 4) 11/26 07:28 ~ 08:01** — `5d99e85` 에서 **863 지남 · 4 건너뜀 · 흔들림 2 · 짐 1**(32.3 분 · 일꾼 하나 · `~/r2r_v070/logs/e2e_full_1126b.log`). 옛 틀의 시험은 모두 지남.
  - **짐 1 = 내 2판 e2e** `v070_order4_window`(utc): S5-9 §2 ① 의 `20623ec` 가 마진 머리에 "· bar n · B 이하 k" 를 더한 뒤 이 e2e 를 다시 돌리지 않았음(seoul 은 답이 오기 전에 읽어 지났던 것 — 경주). `a243354` 에서 머리 전체(정규식)를 기다리게 고침 → seoul · utc 지남. **배운 것: 머리 줄을 바꾸면 그 창의 e2e 도 다시 돌림.**
  - 흔들림 2(다시 해 지남): `fp.spec` rc4 10(띠의 높이 끌기) · `rc6_prerelease` RB8 — 둘 다 옛 틀 파일과 무관한 곳(RB8 은 11/25 에도 흔들림).
  - S5-10 받음(S5-9 §2 의 셋 · 차례 5 걸음 0 — Q1 ~ Q5 의 답) → **차례 5 걸음 1 ~ 3 시작**. Q5: 진단 · 품질 사슬의 문장 안 층 번호는 U-133 의 받는 곳을 넣는 걸음에서 `app/layer_name.rewrite` 로.

**M-9 11/26 07:28(둘째 다시 켬)** — `git status` 잃은 것 없음(`5d99e85`) · DB 그릇 둘 healthy · **세마포어 9991** · 스왑 0 · **Chrome: 사용자의 Chrome 뜸 · 시험 브라우저(headless chrome 157) 1.1 s 에 뜸** · 게이트 서버 둘 다시 띄움 · `.stopped` 치움 · **옛 틀 e2e 전부 처음부터 도는 중**(07:28 ~ · 일꾼 하나 · `~/r2r_v070/logs/e2e_full_1126b.log`) — 도는 동안 소스를 고치지 않음. (세마포어 셈 도구는 `~/r2r_v070/sem_count.py` 로 옮김 — 임시 폴더는 다시 켜면 지워짐.)

**다시 켜기 07:19(S5-9c — 사용자 07:17: Chrome 이 뜨지 않음)** — 07:05 의 옛 틀 e2e 전부는 끊음(결과 쓰지 않음 · 로그 `e2e_full_1126.log` 는 끊긴 판) · 서버 · 시험 브라우저 내림 · 올리지 않은 줄 0. 다시 켠 뒤: M-9(세마포어 · 스왑 · DB 그릇 · 서버 · **Chrome(시험 브라우저 포함)이 뜨는지**) → **옛 틀 e2e 전부를 처음부터** → S5-9 §2 검토 · 차례 5 걸음 0 의 답.

**M-9 11/26 07:05** — 다시 켬(06:50 쯤 · 07:02 에 이어 감) · `git status` 잃은 것 없음(마지막 `64248d9`) · DB 그릇 둘(r2r-mssql · r2r-mssql19) healthy · **세마포어 남은 수 9991**(다시 켠 뒤 — 11/25 저녁 9721) · 스왑 0 · 게이트 서버 둘 다시 띄움(:8061 · :8048) · `.stopped` 치움 · **빚: 옛 틀 e2e 전부 도는 중**(07:05 ~ · 일꾼 하나 · `~/r2r_v070/logs/e2e_full_1126.log`) — 도는 동안 소스를 고치지 않음.

**다시 켜기 06:44(S5-9b — 사용자 06:43)** — 커밋 · 올림 끝(올리지 않은 줄 0 · 마지막 `5cdd297` 위의 이 줄) · 서버 둘(preview :8048 · backend :8061) 내림 · 헤드리스 브라우저 0 · 도는 시험 없음. 스왑 5.5 GB(06:28).
이어 갈 것: ① M-9(다시 켠 뒤의 점검) ② **옛 틀 e2e 전부**(차례 4 의 빚 — 옛 틀 파일 넷 `LayerPanels` · `MarginGrade` · `AnalysisLines` · `lib/winStore`) ③ S5-9 §2 의 셋 — `20623ec` 로 고쳐 점검 요청 냄(검토 기다림) ④ 차례 5 걸음 0 — `026778d` 로 냄(Q1 ~ Q5 의 답 기다림). 다시 켠 뒤 게이트 서버: `R2R_DB_PW_TEST` · `R2R_CACHE_DIR` · `R2R_CONFIG_DIR` · `R2R_WEB_DIST` 를 다시 줌(Dev environment notes).

점검 요청: 있음 — **S5-9 §2 고칠 것 셋(마진·Grade 창)** · 코드 `20623ec` 하나(baro 쪽만 — 옛 틀 파일 0).
  **먼저 볼 파일 셋**: `frontend/src/baro/oldParts.css`(끝의 다섯 줄) · `frontend/src/baro/marginBody.tsx`(머리의 줄 · cutTip) · `scripts/margin_fit_check.cjs`
  ① 몸 위의 rc8 한 줄을 그리지 않음 → 머리 "고른 롤 1개 · bar 42 · B 이하 12"(서버의 때 걷음). S5-9 가 본 사진은 `9fbdd8a` 앞(04:4x)에 찍힌 것이었음 — 그 뒤 글은 "고른 롤"이었으나 줄 자체가 머리와 겹쳐 이제 걷음.
  ② 순위의 수 · 단위 한 덩이(nowrap) · 요인 이름 칸이 줄임표 · 잘린 이름은 틀의 툴팁 — **다만 합성 데이터에서는 1366 넷에서도 이름이 잘리지 않아(패널이 먼저 한 열로 접힘) 툴팁 길은 시험이 지나지 않음**(그 줄은 "잘린 이름 없음"으로 통과).
  ③ 패널이 창의 폭에서 접힘(`auto-fill · 372 px`) — 차트를 글 폭으로 재는 대신(rc8 의 SVG 는 고정 폭 — 옛 틀 파일을 고치지 않는 길).
  - 문: `margin_fit_check` — 1920 넷 · 1366 둘 · 1366 넷에서 rc8 의 줄 0 · ms 0 · 줄바꿈 0 · 잘림 0(고치기 전: 줄 4 · 줄바꿈 12 · 잘림 16) · margin_check 일곱 · 같은 숫자 아홉 · 글 열쇠 0 · 어둡게 12 px 아래 0 · 낮은 대비 0 · 옛 그림 셋 0 · 단위 484. 사진 `docs/v070_review/img/S5_9_마진_어둡게_1920` · `_1366`.
  - core 0 · backend 0 · 옛 틀 파일 0. **U-번호와 부딪치는 줄**: 없음(U-100 1366 따름).
  - **차례 5 걸음 0 씀** `026778d` — `docs/v070_reports/S5_차례5_걸음0_사슬_진단_경향.md`(코드 0 · 정할 것 Q1 ~ Q5 — 결론의 롤 · 진단 = 창 · 강조 = 묶음의 보기 · 모델만이면 첫 롤 · 서버 문장의 층 번호). 걸음 1 은 S5-9 의 이 고칠 것 셋이 받아지고 차례 5 걸음 0 의 답이 온 뒤. 옛 틀 e2e 의 빚은 다시 켠 뒤 맨 먼저.

점검 요청: 있음 — **5단계 차례 4(풀링 추세 · 마진·Grade 를 창으로) 걸음 1 ~ 15 · 켬** · 코드 `124f1a6`(1 ~ 3) · `9ab700a` · `16dab46`(4 풀링) · `a754e4b` · `700d5b6`(4 마진 · 만약 분석 = 창의 명령) · `89db2f7`(8) · `ed5bb4f` · `16cc112`(9) · `31bc090` · `9fbdd8a`(12 · 13) · `be548a2` · `2deb9b0`(14 · 15) · `e36d4a5`(켬) · 글 `81634d8`.
  **먼저 볼 파일 셋**: `frontend/src/baro/marginBody.tsx` · `frontend/src/baro/pooledBody.tsx` · `scripts/order4_same_check.cjs`
  ① **꼴(S5-8 Q1 ~ Q4 대로)**: 두 창 모두 모델 하나(여럿 = 넘겨 보기) · 기간 = 묶음의 보기(머리에 기간과 ×) · 지수(풀링은 + k)는 창의 옵션 — 도구 줄 · 마진의 지수는 묶음과 묶지 않음. 풀링 머리 "롤 n개 — 고른 롤과 무관" · 마진 머리 "고른 롤 n개" / "모델의 롤 모두 (표시 중 n개)"(롤을 고르지 않으면 매트릭스와 같은 물음으로 그 기간의 롤). 리본의 옛 틀 줄 둘(롤 분석 · 설비 분석의 마진)을 걷고 종류가 그 자리.
  ② **만약 분석 = 창의 명령 "만약 분석 계산"**(도구 줄 · 리본): 누를 때만 물음 · 롤 1 ~ 4개를 고르지 않으면 꺼짐 + 까닭 "롤을 1 ~ 4개 고르면 계산합니다" · rc8 의 "계산" 단추 자리에는 "계산 — 창의 도구 줄의 …" 한 줄.
  ③ **틀의 몫**: 풀링의 가리킨 창 = 틀의 툴팁(bar · n · t · 값 · 95 % CI — Recharts 의 상자 없음) · 마진의 점 두 번 클릭 = 상세 창이 그 bar(rc8 의 nav 는 창 안의 MemoryRouter 로 가서 죽어 있었음) · 퀵 메뉴 = 창의 빈 곳 → 모델(차트에 자리 없음 — 걸음 0 대로) · 풀링의 점은 bar 여럿의 창이라 두 번 클릭 없음.
  ④ **시험이 잡은 결함 하나**: 2판 창 안의 `MarginGradeTab` 이 **초기 20층 예측력**을 제 손으로 물음(`api.compareEquip` — 창 안에서는 데이터셋이 없어 픽스처에서 422) → 틀의 물음 `compareequip`(이 bar 들에 MARGIN 이 있을 때만) · e2e 가 잡음(되살리면 422 로 짐).
  ⑤ **문**: `order4_same_check` 아홉 — rc8 의 롤 화면 아래 탭(`?tab=pooled` · `margin` — 같은 모델 · 롤 둘 · 기간 없음)과 **풀링의 칩 · 선 다섯의 점 수 · 마진의 순위 셋 · 점 104 · 환산선 · 검정 · 초기 20층 · 만약 분석 줄 둘이 같음** · `pooled_check` 일곱 · `margin_check` 일곱(뺀 것마다 짐 — 받침 · 처리기 · lookAt) · `order4_words_check`(?terms=probe — 열쇠 밖 37 → 0) · e2e `v070_order4_window`(seoul · utc) · 어둡게 1920 넷 · 1366 둘: 12 px 아래 0 · 낮은 대비 0(사진 `docs/v070_review/img/S5_차례4_마진_어둡게_1920` · `_풀링_어둡게_1366`) · 단위 484 · v07 · ribbon · matrix · cards 그대로.
  ⑥ **남은 것**: 옛 틀 파일 넷(`LayerPanels` · `MarginGrade` · `AnalysisLines` · `lib/winStore`)을 고쳤음 — 옛 풀링 · 마진 그림 셋 0 이고 받침을 주지 않으면 rc8 의 길 그대로이나, **옛 틀의 e2e 전부(30 분 넘음)는 S5-8 §3 대로 다시 켠 뒤**. 스왑 5.6 GB(05:12) — 5.5 GB 선 위.
  - core: 0. backend: 0.
  - **U-번호와 부딪치는 줄**: 없음(U-43 두 번 클릭 · U-46 꺼진 명령의 까닭 · U-128 · U-129 · U-133 따름 — 풀링의 가로축은 bar 순번, 마진의 층 단위는 글 열쇠로).

**rc1 냄(04:26)** — 태그 `v0.7.0-rc1`(annotated · `19e1e8d`) · 가지 `bundle/v0.7.0-rc1` 올림 · 릴리스 https://github.com/JoonsJournal/R2R_Stacking_Analysis/releases/tag/v0.7.0-rc1 (미리 보기 판 · `Sherlock_BARo_ANDA_0.7.0-rc1.zip` 105,404,061 바이트 · 글 = `CHECK_rc1` 에서 사진의 고리만 뺌). 스왑 5.7 GB — `.stopped` 는 사용자의 답을 기다리며 이어 감(REVIEW_rc1).

S5-8 받음 — 3-나 끝(받으며 고친 것 `dc0c2f1` · `3fe7cad`) · 차례 4 걸음 0 받음(Q4: 모델 여럿 = 넘겨 보기 `page`). 다음: rc1 검토(05:15) → 내도 됨이면 태그 · 가지 · 릴리스(05:55) → **스왑 5.7 GB 로 다시 켤 조건 — 릴리스 뒤 깨끗한 자리에서 멈추고 `.stopped`**. 그 사이 차례 4 의 걸음 1 ~ 3(짧은 일만 — 30 분 넘는 옛 틀 e2e 는 다시 켠 뒤).

**rc1 점검 요청**(RULE_rc_릴리스 · 04:00 자름) — 기준 **`19e1e8d`**(가지 `bundle/v0.7.0-rc1` — 이 PC 에만 · 내도 됨 뒤 올림) = `7bf900c`(3-가 끝 — S5-5 받음) + `b947798`(문 글 — `bb8b75a` 의 cherry-pick) + `19e1e8d`(칸 누름 — `BaroTree.place` 만 · S5-7 받음). 묶음 `release/Sherlock_BARo_ANDA_0.7.0-rc1.zip`(04:00 · 210 파일 · 105.4 MB · `--offline` · 흔적 검사 지남 — 어젯밤 같은 커밋의 시험 묶음과 같은 크기). **풀어 `run.sh 8090 8091` 로 띄우고 그 가지의 시험을 그 묶음에**: `matrix_place_check` 셋 · `door_check` 열넷 · `matrix_check` 스물넷 · `matrix_same_check` 열 · `cards_check` 열하나 · `fpchart_check` 서른하나 · `v07_check` 스물다섯 **모두 지남** · 화면 맨 아래 "서버 0.7.0-rc1"(커밋의 자취 없음) · VERSION 0.7.0-rc1. rc8 의 데이터 세트(엔진 열쇠가 다른 것)를 넣은 때: 다시 셈은 열 때 저절로 약 25 초 · 목록의 "계산 필요" → "모두 다시 계산" 약 8 분(롤 874 — 어젯밤 같은 커밋으로 잼). **`docs/v070_reports/CHECK_rc1.md`**(사용자의 말 — 까는 법 · rc8 과 함께 · 데이터 두 길(DB 사진 다섯) · 포트 · 새로 볼 것 여섯 · 늘 볼 것(Edge · 날짜 칸 포함) · 옛 틀로 가는 21 · 알려진 것 넷(더미 층 · 좁은 창 · 연결 줄의 주소 · 밝은 DB 화면) · 고친 것 둘). 04:00 의 잼: 스왑 5.7 GB(저녁 점검 3.5 GB) · 세마포어 9721 · 디스크 여유 20 GB.

S5-7 받음(3-나 1 ~ 7 · rc1 의 가지) → 받으며 고칠 것: ① **접힌 띠 한 줄** `3fe7cad`(머리의 요약 오른쪽에 칸 · 넘치면 "+n" · 띠 하나 65 → 29 px · 324 띠 전체 약 2만 → 9,440 px · 사진 `S5_3나_띠_많음` 다시) · ② **잼**: 띠의 줄 memo(누름마다 띠 줄을 650 번 다시 그리던 것 → 4 번) · 차례의 비교를 collator 하나로 — 그래도 p95 41 ms 그대로여서 CPU 를 재 보니 남은 몫은 **core 의 풀이(`keyOf` · `esc`)** → `dc0c2f1` core +3(root · kind 의 escape 를 기억 — 열쇠는 같음) → **누름 → 표식 p95 28 ms**(모델 하나 6 ms). ④ 현장의 DB 롤 이름에는 늘 시각이 붙음(`normalize.roll_key` = `롤@YYYYMMDDTHHMM`) → `CHECK_rc1` 에 적지 않음(다만 '시각이 없는 이름에서만 남'은 본 것이지 까닭을 밝힌 것은 아님). **옛 틀 e2e 전부(`dc0c2f1`): 863 지남 · 흔들림 1(`rc6_prerelease:135` RB8 — 혼자 여섯 번 모두 지남 · 옛 틀의 따로 된 창이라 오늘 고친 곳과 닿지 않음) · 4 건너뜀 · 세마포어 9721 → 9721** → 03:30 점검 → 04:00 rc1.
**rc1 준비(S5-7a)**: 묶음의 가지 `bundle/v0.7.0-rc1`(이 PC 에만 — 내도 됨 뒤 올림) = `7bf900c` + `b947798`(문 글 — `bb8b75a` 의 cherry-pick) + **`19e1e8d`(칸 누름의 고침만 — `BaroTree.place`)**: 그 가지에서 `matrix_place_check` 셋(놓기를 빼면 둘이 짐 — **rc1 의 결함은 '표식이 사라짐'보다 큼: 모델 하나의 매트릭스가 빈 창이 됨**) · `matrix_check` 스물넷 · `door_check` 열넷 · same 열 · cards · fpchart · v07 · 옛 매트릭스 그림 넷 0 · 단위 471. 04:00 에 이 가지의 끝으로 묶음. `CHECK_rc1` 의 초안에 S5-6c 다섯 · S5-7a(사진 다섯 · 주소 · 밝은 DB 화면) 들어감 — [재계산]의 때 · 판 이름은 04:00 묶음을 풀어 잼. **묶음의 시험(23:31 · /tmp — 진짜는 04:00)**: `make_bundle --ref bundle/v0.7.0-rc1 --version 0.7.0-rc1 --offline` 22 초 · 210 파일 · 105 MB → 풀어 `run.sh 8090 8091` 로 띄움: 화면 맨 아래 **"서버 0.7.0-rc1"**(커밋의 자취 없음 — S5-7a ④) · 문 글 "새 틀"(고침 들어감) · rc8 에서 만든 것처럼 엔진 열쇠가 다른 롤 874 의 데이터 세트를 넣으니 — **엔진의 다시 셈은 열 때 저절로(약 25 초)** · 그 뒤 목록에 "계산 필요" → "모두 다시 계산" **약 8 분**(롤마다의 요약). S5-6c 가 어림한 말("분석 엔진 버전이 다릅니다 — [재계산]")은 화면에 없음 — `CHECK_rc1` 에는 실제 말("계산 필요" · "모두 다시 계산")로.
기다리는 동안(코드 아님): 차례 4 의 걸음 0 한 장 올림 — `S5_차례4_걸음0_풀링_마진.md`(풀링 추세 · 마진·Grade — 있는 서버 물음만 · 만약 분석은 누를 때의 창 명령 · 물음 넷). · 그 걸음 0 의 바탕 그림 도구 `bf45ba1`(`old_pooled_margin_pix` — 풀링 · 마진·Grade 둘 · 바탕 `~/r2r_v070/baseline_PM` · 세 번 같음; 바탕은 rc8 + H6 의 말 고침 `f06eb34` — 두 부품이 rc8 뒤 그것 하나 바뀜 · 마진의 머리의 서버 때 '55 ms' 는 판마다 달라 '0 ms' 로 적고 찍음).
지금: S5-6 받음(U-133 둘 · 3-나 걸음 0) · 3-나 걸음 1 `c72610e`(띠의 차례 · 1,000 롤) · 2 `1d8fdcc`(`/explorer` 의 gshare) · 3 `1b350ec` · `68d0c23`(띠 — 안 A: 모델 여럿 = 설비 · 모델마다 띠 · 같은 열의 폭 · 색의 눈금 하나(다 읽으면 굳힘) · 200 롤 위는 접힌 띠(묻지 않음) · 펼친 띠는 보일 때 물음 · 모델 하나는 3-가 그대로) · S5-6 ② `201f8b9`. **걸음 3 에서 하지 않은 것(뒤 걸음 · 물음)**: ① 섞인 고름에는 기간 막대가 없음(막대의 막대그래프가 모델마다라 — 띠를 합친 막대를 4 ~ 5 에서 · 기간은 묶음의 보기라 다른 창에서 고른 것은 그대로 걸림) ② 30 ~ 200 롤의 "줄을 줄임"과 bar 순번의 95 % 폭은 아직 ③ 묶는 기준 "묶지 않음(시각순)"은 띠마다 묻는 안 A 로는 안 됨(한 장의 답이 필요 — 서버) — 옵션은 둘만 ④ **접힌 띠의 몫(층 등급 — 노트 · 걸음 0 대로)과 펼친 띠 오른쪽의 "롤 등급 분포"(bar 의 최종 등급)는 다른 수** — 한 화면에 둘이 다르게 보임: 어느 쪽으로 맞출지 여쭘. 걸음 3 뒤 옛 틀 e2e 862 · 흔들림 0. S5-6b 의 답대로: 묶지 않음은 뺌 · 접힌 띠 = 층 등급 / 오른쪽 열 = bar 최종 등급(이름으로 가름). 걸음 4 `dd1297b`(MatrixPanel onEdge · keysActive) · `58223d6`(core — pick.these 의 자리에 'band', 낱말 하나) · `3a77397`(머리의 층 등급 막대 · 누르면 그 모델이 지금 것 · 퀵 메뉴 band · 접힌 칸의 툴팁 · '롤 등급 분포' → 'bar 최종 등급' · ↑ ↓ 가 띠를 넘음). **rc1 에 든 결함 하나(여쭘)**: 3-가 의 매트릭스에서 탐색기가 아직 읽지 않은 롤의 칸을 누르면 틀이 bar 를 묶음 밖으로 보아 고름을 그 bar 하나로 바꿈(고른 롤의 표식 · 다른 창의 모델이 사라짐) — 걸음 4 의 시험이 잡아 `3a77397` 에서 고침(매트릭스가 bar 를 제 롤 밑에 먼저 놓음 · `BaroTree.place`). 04:00 앞에 받으시면 rc1 의 기준을 옮기고, 아니면 `CHECK_rc1` 의 '알려진 것'에 한 줄. 다음: 옛 틀 e2e(걸음 4 — 도는 중) → 걸음 5(섞인 고름의 기간 막대 · 줄 줄임 · 95 % 폭 · 좁은 창 720 · uid 표). 04:00 rc1.
저녁 점검 11/25 19:56 — 세마포어 9721 · 스왑 3.5 GB 씀 / 4 GB(앞날의 값 없음 — 오늘이 첫 줄) · 메모리 여유 43 % · 서버: 문의 판 둘(백엔드 :8061 · 화면 :8048 — 쓰는 중) · 시험 브라우저 0(떠 있는 headless 하나는 편집기의 것) → 다시 켤 까닭 없음 · 이어 감.

점검 요청: 있음 — **5단계 차례 3-나 걸음 1 ~ 7(섞인 고름을 한 장에 — 묶음의 띠)** · 코드 `c72610e`(1) · `1d8fdcc`(2 서버) · `1b350ec` · `68d0c23`(3) · `dd1297b` · `58223d6`(core) · `3a77397`(4) · `3b84631` · `a3e10e9` · `c71c8cb` · `8795808`(5) · `9c1b533`(6 core) · `cef47a1` · `8088133`(7 — 고침 둘 + 문) · 따로: `bb8b75a`(rc1 의 문 글)
  **먼저 볼 파일 셋**: `frontend/src/baro/matrixBody.tsx`(OneMatrix · MatrixBands · BandRow) · `frontend/src/baro/matrixBands.ts` · `scripts/matrix_bands_check.cjs`
  ① **꼴(안 A)**: 모델 여럿 = 설비 · 모델마다 띠(rc8 의 매트릭스) · 묶는 기준 둘(설비 › 모델 / 모델 › 설비 — "묶지 않음"은 뺌, S5-6b ③) · 같은 열의 폭(bar 순번 = 롤의 95 % — 가장 긴 롤은 가로로 밂) · 색의 눈금 하나(펼친 띠를 다 읽으면 굳힘 · 그동안 "색의 범위: 읽은 묶음 n / m") · 30 롤까지 다 펼침 · 31 ~ 200 펼침 + 줄 10 px · 200 위는 접힌 띠(롤마다 층 등급의 몫 — `/explorer` 의 `gshare`, 묻지 않음) · 펼친 띠는 화면에 들 때 물음 · 1,000 롤 위는 "남은 묶음 n · 롤 n" · 모델 하나는 3-가 그대로.
  ② **머리 · 조작(걸음 4)**: 머리에 층 등급 몫의 막대를 늘 · 누르면 그 모델이 지금 것(묶음은 그대로) · 오른쪽 클릭 = 자리 `band` 의 퀵 메뉴(이것들을 고름 = 그 띠의 롤 · 접기 / 펼치기 — core 는 at 의 낱말 하나) · ↑ ↓ 가 띠를 넘음(지금 bar 를 쥔 띠가 글쇠를 받음) · 접힌 칸의 툴팁 "층 등급(층의 몫)" · 펼친 띠 오른쪽 열의 머리 "bar 최종 등급"(S5-6b ④ — 이름으로 가름).
  ③ **걸음 5 · 6**: 섞인 고름의 기간 막대 하나(띠들의 막대그래프를 한 시간 줄에 — 고르면 띠마다 그 기간으로) · uid → 칸 표(S5-4 ⑨) · 좁은 창 720 px(미니맵 숨김 · 위의 글 셋 짧게 — 긴 말은 툴팁 · 1366 의 창 565 에서 위의 글 60 px(세 줄) → 20 px(한 줄)) · 대상 0 = "대상 없음"(core +5 −1 — 고른 것이 있는데 이 창에 그릴 것이 0 일 때만).
  ④ **시험이 잡은 결함 넷**: (가) `3a77397` — 탐색기가 읽지 않은 롤의 칸을 누르면 고름이 그 bar 하나로 바뀜(**3-가 에도 — rc1 에 듦**) → 매트릭스가 bar 를 제 롤 밑에 먼저 놓음 (나) `cef47a1` — 200 롤 위에서 펼친 띠가 칸을 누를 때마다 다시 접힘(잼이 잡음) (다) `8088133` — 묶음의 지금 것이 읽지 않은 롤의 bar 면 따르는 창 모두가 "0개 · 불러오는 중"에서 멈춤(롤 이름에 시각 없는 시험 자료에서 여섯에 셋) → **나무가 그 모델의 롤들을 한 번 읽음**(`BaroTree.hunt` — b721cb7 · (가)가 창마다 막던 것을 한 곳에서) (라) `bb8b75a` — 옛 틀의 문 글이 열쇠로 보임(rc1 — S5-6d 의 사진이 찾음).
  ⑤ **문**: `matrix_bands_same_check` — rc8 의 섞인 고름 화면(구간 둘을 펼침)이 보이는 **bar 269 의 값 · 표식 · 최종 등급이 2판의 띠와 같음 · 다름 0**(띠가 다른 지수를 물으면 269 다름) · `matrix_bands_check` 열일곱(모델 둘 · 열하나(34 롤 · 줄 10 px · 폭 60 = 95 %) · 324 모델 접힘 · 머리의 수 = 탐색기 · 기간 막대 · 퀵 메뉴 · ↑ ↓ · 칸 누름이 묶음을 지킴 — 셋을 빼면 셋이 제 이름으로 짐) · `matrix_frame_check` 스물아홉 · 3-가 의 문 그대로(check 스물넷 · same 열 · words) · e2e `v070_follow_reload`(FP 연속 차트 · FP 차트 · 롤 요약 — 고친 뒤 여섯 번 모두, hunt 를 빼면 여섯에 넷 짐) · 옛 매트릭스 그림 넷 0(걸음마다) · 옛 틀 e2e: 걸음 3 · 4 · 5 뒤 각 862 · 흔들림 0 · 1 ~ 7 뒤(`8088133` — 새 시나리오 둘 더함): **863 지남 · 흔들림 1(`rc7_wait:57` "1 초 안에 끝남" — 이 판이 도는 동안 따로 꺼낸 rc1 의 가지로 시험을 함께 돌려 짐이 컸음, 다시 돌려 지남) · 4 건너뜀 · 세마포어 9721 → 9721**.
  ⑥ **잼**(`matrix_bands_measure` — 324 모델 · 약 800 롤 접힘): 첫 띠 130 ms · JS 힙 19 MB · 펼침 → 그림 133 ms · **누름 → 표식 p95 38 ms**(같은 잼으로 모델 하나 7 ms — 띠 324 줄을 다시 그리는 몫; 띠의 줄을 memo 하면 줄일 수 있음 — 할지 여쭘). 사진 `docs/v070_review/img/S5_3나_띠_12롤 · _34롤 · _많음`.
  ⑦ **하지 않은 것 · 여쭘**: 범례의 한 줄(S5-6b ④ ③)은 **`854ac27`에서 띠 위의 한 줄로 함**(2판 상세 창에 범례의 자리가 없어 — 상세 창으로 옮길지 여쭘) · 띠를 넘는 끌기(미룸 — S5-6 Q3) · 1,000 롤은 합성 데이터가 874 라 324 모델(약 800 롤)로 잼.
  - core: +1 −1(58223d6) · +5 −1(9c1b533). 옛 틀 파일: `MatrixPanel`(받침 — axisMax · compact · onEdge · keysActive · narrow · rowPx · uid 표 · 오른쪽 글의 문턱; 주지 않는 옛 틀은 그대로) · `OldFrameDoor`(용어).
  - **U-번호와 부딪치는 줄**: 없음(U-43 · U-128 ④ · U-129 · U-133 따름).

점검 요청: 받음(REVIEW_S5_6) — **U-133 ADDITIONAL_DATUM 의 "지금 시작해도 되는 둘"(검토 S5-5 §3 ① ②)** · 코드 `fcf6371`(① 서버) · `d9c0db0`(① 화면) · B1 `c84bcf2`
  **먼저 볼 파일 셋**: `backend/app/layer_name.py` · `frontend/src/lib/layerName.ts` · `backend/barshape/dbsource/columns.py`
  ① **층의 이름 함수 하나씩**: 사람이 읽는 번호 = 안의 번호 + bar 의 더미 층 수(`src.dummy.n` — 아직 없음: 늘 0). 서버 — bar 의 이야기 · 설명의 결론 · "기준 불확실"의 사건 · 결론 조각 R1 · R3 · R5 · **원인의 결론은 엔진이 쓴 "{k}층"을 서버가 내줄 때 고쳐 씀(B5 — `cause.py` 0 줄 · "µm/100층" 같은 율은 건드리지 않음)** · 내보내기의 "층" 열 둘 · 답에 bar 의 n(`BarDetail.dummy` · FP 연속 차트의 bar 목록). 화면 — 2판 창만 기계의 번호(창의 문맥 `WinHost.layers` · FP 연속 차트는 `WinLink.hosted`) · **옛 틀은 안의 번호 그대로(S5-5 Q7)**. 옮긴 창: FP 차트(층 축의 숫자 · 맨 위 층 · 툴팁 · 선택 · 보정 표식) · FP 연속 차트(툴팁 · 점 · 선택의 글 · 퀵 메뉴의 머리 · 사건 · 추세 구간의 글) · 카드 · 매트릭스는 지금 층의 **위치**를 보이는 곳이 없음(층 **수**는 답 뒤 — 매트릭스의 누적 층과 함께).
  ② **n ≥ 1 의 시험**(더미가 든 자료가 아직 없어): `scripts/layer_name_check` — bar 의 답에 `dummy: 2` 를 얹어 받게 하고 FP 차트의 층 축을 읽음: **2판 100 … 600 → 102 … 602 · 옛 틀 그대로**(2판 창의 `layers` 를 빼면 짐) · 서버 `test_layer_name`(n 2 = 위치만 옮김 · 율은 그대로 · src 없음 · 깨짐 = 0).
  ③ **n = 0 은 글자 하나 다르지 않음**: same 넷(FP 연속 5 · FP 차트 4 · 카드 5 · 매트릭스 10) · 글 넷 · 옛 그림 FP 셋 · 카드 여섯 · 매트릭스 넷 · T-2 여덟 **모두 0** · 옛 틀의 e2e 전부(`d9c0db0`): **862 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721** · `backend/barshape` 0 줄(①).
  ④ **B1 고를 수 있는 열**: `schema.TABLE` 에 `ADDITIONAL_DATUM`(선택 — `schema.OPTIONAL`) · `dbsource/columns.py`(사이트마다 본 것 — 메모리 + `config/site_columns.json`) · `query.select_columns` 는 **본 사이트에서만** 그 열을 SELECT(모르면 읽지 않음 — 없는 열을 부르지 않음) · 보는 곳 하나(`app/site_columns.py`)를 **읽기의 문 넷 모두**에서 먼저: 연결 점검(늘 다시 봄 · 답에 "ADDITIONAL_DATUM 열: 있음 / 없음") · 미리 보기 · 받기 · 모으기. **시험이 잡은 것**: 처음엔 받기 · 모으기가 보기를 거치지 않아 두 번째 받기에서 행 캐시의 열쇠가 바뀌어 캐시를 못 씀(`test_cache` 넷) → 문 넷 모두로. `dbcheck.py` 0 줄(S5-5 B3) · 엔진 지문 그대로(`dbsource` 는 지문 밖). 시험 `test_db_columns`(모름 = 읽지 않음 · 봄 = 읽음 · 사이트마다 · 이름 짝은 사이트의 설정대로 · 다시 켜도 기억 · 깨진 파일 무시 · **시험용 DB 에서 열이 든 표와 뺀 복사본 둘 다 읽힘** — 거르기를 빼면 둘이 짐) · 시험용 DB 의 표에 열이 생겨 `test_dbcheck` 의 "컬럼 52개" → 53 · 예시 yaml 다시 만듦 · pytest 868 · **옛 틀의 e2e 전부(`c84bcf2` — 시험용 DB 의 표에 열이 생긴 채): 862 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721**.
  ⑤ **여쭐 것 하나**: 연결 점검의 "열: 있음 / 없음"은 지금 서버의 답에만 — 화면(옛 틀의 DB 받기 창 `DbLoad.tsx` 의 연결 줄)에 보일지. 보이면 옛 틀 파일이라 옛 틀의 문으로.
  ⑥ **메모**: 롤 단위의 결론 L3 은 한 롤의 bar 마다 n 이 다를 수 있어 제품 번호 그대로 둠 — 값의 꼴의 답(Q5) 뒤에 정함. 시험용 DB 를 다시 채우면 표에 열이 생김(값 NULL = n 0).
  - **U-번호와 부딪치는 줄**: 없음(U-133 · S5-5 의 정함 따름).

점검 요청: 받음(REVIEW_S5_5) — **5단계 차례 3-가 걸음 7 ~ 15(롤 매트릭스 — 기간 · 툴팁 · 자리의 메뉴 · 글쇠 · 어둡게 · 글 · 문 · 켬) + 검토 S5-4 의 고칠 것** · 코드 `282cc8d`(7) · `bcf25d2`(8) · `7b11cbe`(9 core) · `225ad02`(9 매트릭스) · `0eb8360`(S5-4 ① ② core) · `458a0ef`(④ core) · `095a98b`(④ ⑥ ⑧) · `d205134`(10 core) · `136aeab`(10) · `ce3fc23`(12) · `6b96509`(13) · `b721cb7`(14 고침) · `59e8747`(14 문) · `7bf900c`(15 켬)
  **먼저 볼 파일 셋**: `frontend/src/baro/matrixBody.tsx` · `scripts/matrix_same_check.cjs` · `frontend/src/core/app/commands.ts`(`firstOfKind` · 자리의 메뉴)
  ① **걸음 7 ~ 9**(S5-4 에서 본 것 — 말 고침만): 앞 줄에 `225ad02`(core) · `7b11cbe`(매트릭스)로 적었으나 **거꾸로** — `7b11cbe` 가 core +57 −21 · `225ad02` 가 매트릭스. `282cc8d` 의 글 "Esc 로 기간을 품"은 틀림(코드는 풀지 않음 — S5-4 ⑤ 그대로).
  ② **S5-4 의 고칠 것**: ① ② 첫 창의 규칙 하나(`firstOfKind` — 눌린 것의 종류 → 없으면 묶음의 첫 것 → 목록의 첫 창; Enter · "…에서 열기" · 자리의 메뉴가 함께, core +12 −4) · ④ **창의 머리 줄 뒤의 ×**(`WinReport.lineClear` — 본문이 줄과 그 줄을 푸는 명령을 알림, core +10 −3) · 묶음의 기간을 그 기간으로 묻는 창마다 머리에("기간 11/09 18:00 ~ 11/13 06:59" — 매트릭스 · 카드 셋) · 어느 창의 × 로나 풂 · ⑥ ⑧ 매트릭스의 안쪽 단추(− · + · 맞춤 · 선택 영역 확대 · 선택 해제)와 rc8 의 도움말 줄을 2판 창에서 걷음(영역의 수는 남김).
  ③ **걸음 10 글쇠**(UI_02 2.2b — 격자 꼴의 지도 `GRID_MAP`, core +15 데이터 · 글): 매트릭스 위에서 ← → 줄의 다음 칸 · ↑ ↓ 다음 줄의 같은 자리(지금 것이 틀의 pick — 다른 창이 따라감) · Home 전체 · + − 확대 · 축소 · Esc 는 영역을 먼저 놓음 · [?] 에 격자 꼴의 줄. **시험이 잡은 것**: 메뉴를 Esc 로 닫으면 영역도 함께 사라졌음 → 틀이 위에 무엇을 띄웠으면(메뉴 · 대화) 그쪽이 먼저.
  ④ **걸음 12 · 13**: 캔버스의 무늬 없는 색(글 · 종이 · 선 · 고름 · 미니맵 상자)을 테마의 이름으로 · 캔버스 글 12 px · 그 위의 글 12 px · 머리 폭을 그 글로 잼(롤 코드가 잘렸음) · 뜻이 있는 색(등급 · 지수 눈금 · 원인 · 형상)은 rc8 그대로 · 옛 틀은 받침(`paint`)을 주지 않아 rc8 그대로. 잼(어둡게 1920 넷 · 1366 둘): **가장 작은 12 px · 12 아래 0 · 낮은 대비 0 · 캔버스 글 55 낮은 대비 0**(받침을 빼면 55 모두). 글 열쇠 스물(기간 막대 — 2판은 "클릭 = 해제"를 뺌 · 머리 · 위의 글 · 줄 머리 툴팁 · 오른쪽 열 · 영역의 수 · 형상 이름) — 열쇠 밖 0(`matrix_words_check`).
  ⑤ **걸음 14 의 문**: **같은 숫자** `matrix_same_check` 열 — rc8 의 롤 화면(같은 모델)과 **기간 없음 · 기간 하나**: 같은 물음 · 매트릭스의 수(줄 5 · 칸 234 · 열 평균 42 / 기간: 줄 2 · 칸 87) **같음** · 줄마다 첫 칸의 툴팁 같음 · 기간 막대의 수 같음 · **기간 안 롤 요약의 NG 7 · 6 = rc8 7 · 6(고침 13)** — 2판의 기간 끝을 빼면 다섯이 짐(NG 7 · 16). **틀의 값** `matrix_frame_check` 스물다섯(네 장면). **시나리오** e2e `v070_matrix_window`(모델 · 지수를 묶음에 · 칸 · 기간과 그 × · 새로 고침).
  ⑥ **시나리오가 잡은 결함**(`b721cb7`): 칸을 누른 뒤 새로 고치면 **롤 요약이 "0개 · 불러오는 중"에서 멈춤**(합성 데이터에서는 나지 않고 시험 자료에서만 — 롤 이름에 시각이 없음). 묶음의 고름 = 모델 · 지금 것 = 그 bar 인데 bar 의 롤을 아무도 읽지 않아 틀이 bar 의 길을 몰랐음 → 매트릭스가 지금 bar 의 롤을 나무에 읽힘(FP 연속 차트의 고리와 같게). 이것을 빼면 e2e 가 짐.
  ⑦ **물음 하나**(1366 · 사진 `img/S5_MX14_matrix_d1366_two.png`): 창 폭 565 에서 칸의 그림이 본문 폭의 48 %(822 에서 64 % · 1650 에서 82 %) — rc8 의 줄 머리(약 150)와 오른쪽 열(약 125)이 고정 폭. 문은 "칸이 남은 폭을 다 씀"으로 잼(제가 카드의 70 %를 빌려 걸었다가 거둠). 또 위의 글(bar 1 · 열 평균 · 롤 끝)이 두 ~ 세 줄로 접힘. **좁은 창에서 오른쪽 열 · 위의 글을 줄일지** — 정해 주시면 따름(지금은 rc8 그대로).
  ⑧ **틀에 대한 한 줄**(고치지 않음 — 보신 뒤): 창의 대상이 0 개로 풀리면 본문이 묻지 않고 틀의 말은 "불러오는 중"으로 남음(⑥ 의 겉모습). 대상이 0 이면 "대상 없음"이 맞을 것 — 풀이가 기다리는 중과 정말 0 을 가르는 것은 core 의 일.
  ⑨ **S5-4b 의 한 줄**(관계 보기 — 7단계): 자리의 메뉴는 자리 = 문자열(`MenuAt.place` · 명령의 `place.at` · 종류의 `optionsAt`) · 틀은 격자를 모름 → 점 그림이 "점 · 영역 · 빈 곳"을 제 자리로 선언하면 그대로 씀(core 0).
  ⑩ **옛 틀의 e2e 전부**(`6b96509` — 걸음 10 ~ 13 뒤 · 도는 동안 고치지 않음): **859 지남 · 흔들림 1(`rc8_span:32` — FLAKY 의 줄) · 4 건너뜀 · 세마포어 9721 → 9721**. 걸음 14 · 15 는 2판 쪽(`matrixBody` · `kinds` · 시험)만 — 옛 틀 파일 0.
  - 문: 단위 471 · lint · tsc · `matrix_check` 스물넷(?unfinished 없이) · same 열 · frame 스물다섯 · words 둘 · cards_check · cards_same · fpchart_check · v07_check · 옛 매트릭스 그림 넷 0(걸음마다).
  - core(시험 밖, 이 차례): 걸음 9 +57 −21(S5-4 받음) · 그 뒤 +37 −7(① ② · ④ · 10).
  - 사진: `docs/v070_review/img/S5_MX14_matrix_d1920_four.png` · `…_d1366_two` · `…_l1920_one` · `…_d1920_twomx`.
  - 다음: 3-나(섞인 고름을 한 장에) **걸음 0 의 한 장**(노트 ⑨ — 가리킴의 uid → 칸 표 포함) · 받기 전 코드는 시작하지 않음(받지 않은 코드 = 이 차례 하나).
  - **U-번호와 부딪치는 줄**: 없음(U-43 · U-80 · U-128 · U-129 따름 · U-130 은 S5-4b 로 정해짐 — 3-다 없음).

점검 요청: 받음(REVIEW_S5_4) — **5단계 차례 3-가 걸음 0 ~ 6(롤 매트릭스 — 바탕 그림 · 종류 · 본문 · 표시 층 · 통로)** · 코드 `0c28f82`(0 바탕 그림) · `a2ebc0c`(1 ~ 3) · `9f9d3c1`(4) · `380552f`(5 · 6) · 걸음 0 의 한 장 받음(S5-3)
  **먼저 볼 파일 셋**: `frontend/src/baro/matrixBody.tsx` · `frontend/src/views/roll/MatrixPanel.tsx` 의 받침(`pointer` · `onContext` · mods — 옛 틀은 주지 않음) · `scripts/matrix_check.cjs`
  ① **걸음 1 ~ 3**: 종류 `rollmatrix`(롤 분석 탭 개요 · 큰 단추) · 받는 꼴 = 그 모델의 롤 모두(`part: whole` — 고른 롤 · bar 는 표식 = rc8 의 둘레 · 위험 2) · 모델 하나(여럿은 거절 — 3-나) · 옵션 여덟(지수 · 열 기준 = 묶음 — 카드와 같은 물건 · 겹치기는 하나를 고름 · 셀 표시 · 색 범위 = 앱 · 흐리게 = 같은 종류 · 행 정렬 · 고른 롤만 = 창). core 0.
  ② **걸음 4**: rc8 의 `MatrixPanel`(props 만)을 창에 · 매트릭스는 카드와 같은 물음(창 넷에 한 번) · 줄 머리 · 칸 = 틀의 pick — **모델이 묶음이면 그 안의 롤 · bar 는 "지금 것"**(ARCH_02 — 탐색기와 같음) → 지금 것도 고른 것처럼 그림. **리본의 옛 틀 줄 "롤 매트릭스"를 걷고 종류가 그 자리**(내준 판은 `toOld` 로 옛 롤 화면 — 단추 하나). 이에 따라 `ribbon_check` · e2e S-8 의 "옛 틀로 가는 줄"을 Datum 추세로 바꿈.
  ③ **걸음 5 · 6**: Ctrl · Shift 가 틀의 pick 으로(위 끝 없음 — rc8 의 "5 까지 · 말없이 빠짐"이 없어짐) · 가리킴 = 묶음의 신호(다른 매트릭스가 그 칸을 그림 · 본문을 다시 그리지 않음) · **오른쪽 클릭 = 그 bar 의 틀의 퀵 메뉴**(rc8 결함 ① 없어짐) · 영역은 창의 것(그 수). 누름 → 표식 p95 **11 ms**.
  ④ **문**: `matrix_check` 아홉(통로를 빼면 셋이 짐 · pick 을 빼면 걸음 4 가 짐) · 옛 매트릭스 그림 넷 0 · 옛 카드 여섯 0 · T-2 여덟 0(한 판은 span LOOK 16 화소 · 채널 ≤ 20 — 다시 돌려 0: 알려진 흔들림) · 롤 화면 e2e 164 · **옛 틀의 e2e 전부(`380552f`): 860 지남 · 흔들림 0 · 세마포어 9721 → 9721**.
  - 사진(검토 S5-3 §3 의 것): `docs/v070_review/img/S5_MX6_d1920_group.png` — 매트릭스 · 롤 요약 · FP 차트가 한 묶음: 칸을 누르자 FP 차트가 Bar 1 → **Bar 17(18 / 45)** · 탐색기의 지금 것도 Bar 17 · 매트릭스는 그 칸을 테두리로. 사진에 보이는 것(다음 걸음): 줄 머리의 롤 이름이 어둡게에서 흐림(12) · 아래의 rc8 도움말 "셀 클릭 → ④ Bar 뷰 · 행 머리글 클릭 = 롤 선택(최대 5개)"은 2판에서 틀린 말(13).
  ⑤ **아직**(다음 걸음): 7 기간을 묶음의 보기로(S5-3 물음 2 — 카드의 fix 13 도) · 8 틀의 툴팁 · 두 번 클릭 = 상세 창 · 9 자리의 메뉴(core 30 ~ 40 — S5-3 물음 1) · Enter = 대상의 종류마다 첫 창 · 10 격자 꼴 지도의 글쇠(GRID_MAP) · 12 어둡게(색 34 곳 — 지금 줄 머리의 롤 이름이 어둡게에서 거의 안 보임) · 13 글 · 14 · 15.
  - **U-번호와 부딪치는 줄**: 없음(U-43 · U-80 · U-128 · U-129 따름).

점검 요청: 받음(REVIEW_S5_3) — **5단계 차례 2 끝(③ 카드 셋 — 롤 요약 · 프로파일 비교 · 롤 비교 · 0 ~ 15 · 켬)** · 코드 `7fe84d1`(1 ~ 3) · `d404f47`(4 ~ 6) · `a0409ad`(12) · `88879ae`(8) · `71d6074`(13 · 8) · `6a832b2`(14) · `b91e9b7`(15) · 걸음 0 `S5_차례2_걸음0_Cards.md` · 바탕 그림 `scripts/old_cards_pix.cjs`
  **먼저 볼 파일 셋**: `frontend/src/baro/cardsBody.tsx` · `frontend/src/baro/oldParts.css`(2판 창 안의 rc8 부품의 색 · 글 — `.baro-old`) · `scripts/cards_same_check.cjs`
  ① **받는 꼴**(S5-2 §6 그대로): 요약 · 비교 = 한 모델의 롤(모델 → 그 롤 · bar → 그 롤 · 비교는 다섯까지) · 롤 비교 = 그 모델(롤 · bar 를 골라도 올라감 — `fit: 'up'` 은 틀에 있었음, core 0) · 머리 "롤 n개 — 고른 롤과 무관". 지수 = **묶음의 옵션 하나**(셋이 같은 값 — 한 창에서 바꾸면 셋이 따름: e2e). 열의 꼴 = bar(옵션으로 두지 않음 — 매트릭스(차례 3)에서 함께 정함) · 기간 = 전체(묶음의 보기에 기간이 생기면 — 차례 3).
  ② **물음**: 그 모델의 매트릭스 하나를 셋이 **한 번**(틀의 저장소) · 롤 요약의 bar 목록 · 롤 1 ~ 5 의 한 줄 결론(옛 틀은 제가 물음 그대로). 모델을 고르면 "고른 롤 없음"(rc8: 보이는 롤 모두).
  ③ **걸음 12(색 · 글 · 크기)**: 2판 창 안의 rc8 부품이 읽는 rc8 의 색 이름(--panel · --bg · --text …)을 테마의 것으로(`.baro-old` — 옛 틀은 그 꼴이 없어 그대로) · rc8 의 작은 글은 12 px · 비교 선 다섯 · 격자 · 눈금 · CI 를 이름의 색으로(밝게는 rc8 의 것) · 차트 카드는 창을 채움(롤 비교는 상자 크기로 그림 — 그림을 늘이면 글이 커지고 끝 이름이 잘렸음). 잼: 창 셋 × 1920 넷 · 1366 둘 — **가장 작은 12 px · 12 아래 0 · 낮은 대비 0**(`.baro-old` 를 빼면 56 · 28).
  ④ **걸음 8 · 13**: 프로파일 비교의 가리킨 값 = 틀의 툴팁(Recharts 의 상자를 그리지 않음) · 카드를 오른쪽 클릭 = 그 모델의 틀의 퀵 메뉴 · 글 열쇠 서른 남짓(형상 이름 · GradeDistBar 의 title 포함) · 프로파일 비교의 도움말을 2판의 말로("탐색기에서 고른 롤(다섯까지)" — 2판에 매트릭스의 행 머리글 · ④ 칸이 없음) · 롤 요약의 결론 한 줄은 서버의 문장이라 따로 셈. **옛 틀의 그림 시험이 잡은 것**: rc8 의 글이 JSX 의 글 마디 여럿이던 곳을 한 줄의 글로 바꾸자 옛 카드 그림 셋이 1 화소씩 움직임(마디마다 글자를 따로 놓음) → 옛 틀에는 rc8 의 마디 그대로(`useWinWordsNode`) · 다시 여섯 0.
  ⑤ **걸음 14 의 문**: **같은 숫자** `cards_same_check` — rc8 의 롤 화면과 같은 모델 · 롤 둘: 롤 요약 카드 일곱의 수 · 롤 비교의 몫 0.310 · 점 다섯 · 프로파일 비교 선 둘의 점 42 · 62 **모두 같음**(2판이 다른 지수를 물으면 둘이 짐) · **틀의 값** `cards_frame_check` 스물넷(그림 75 ~ 89 % · title 은 틀의 툴팁으로 · 끝 줄까지) · **글** `cards_words_check` 열쇠 밖 0 · **시나리오** e2e `v070_cards_window`(다섯 번 × 두 시간대) · **C-18**: G9(한 줄 결론 1 ~ 5 롤 — e2e) · O ②(롤 비교는 고른 롤과 무관 — e2e · cards_check) · fix 13(기간 안의 NG)은 2판에 기간이 아직 없어 차례 3 에서.
  ⑥ **S5-3 의 답**: 사진의 옅은 상자는 rc8 의 제 팁이었고 걸음 8(`f3b5fb0`)에서 걷힘 — 사진을 다시 찍음 `img/S5_3_fpchart_d1920_group.png`(틀의 툴팁 · 값 상자의 글이 읽힘).
  ⑦ **옛 틀의 e2e 전부**(`b91e9b7` — 도는 동안 고치지 않음): **860 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721**(새 시나리오 하나 × 두 시간대). 차례 안에서: 걸음 4 ~ 6 뒤 857 + 흔들림 1(`rc8_span:32` — FLAKY 의 줄) · 걸음 13 뒤 858.
  - 문: 단위 465 · lint · tsc · 옛 카드 그림 여섯 0 · 옛 FP 창 셋 0 · T-2 여덟 0.
  - 사진: `docs/v070_review/img/S5_C14_cards_d1920_four.png`(셋 + 요약 하나 — 어둡게) · `…_d1366_two` · `…_l1920_three` · `…_d1920_one`.
  - core 0 줄(이 차례).
  - 다음: 차례 3-가(롤 매트릭스 — S5-2b) **걸음 0 의 한 장을 올림** `S5_차례3가_걸음0_매트릭스.md` — 받는 꼴(모델 · `part: whole` · 고른 롤 · bar 는 표식 = 위험 2) · 옵션 표 · C-18 열 줄 · **격자 꼴 지도의 표**(UI_02 로 옮겨 주십시오 = 위험 1) · **물음 둘**(§10: ① 자리의 메뉴를 core 에 30 ~ 40 줄 ② 기간을 묶음의 보기로 3-가 에서). 받지 않은 코드는 이 차례 하나 — 3-가 의 걸음 1(바탕 그림 · 종류)은 물음을 기다리지 않고 시작.
  - **U-번호와 부딪치는 줄**: 없음(U-46 · U-100 · U-128 은 차례 3).

점검 요청: 받음(REVIEW_S5_2) — **5단계 차례 1 끝(④ FP 차트 걸음 7 ~ 15 — 켬)** · 코드 `5853f79`(7) · `77a4136`(9 · 11) · `9a8f88d`(12) · `f3b5fb0`(8) · `2dca0a6`(10) · `2108353`(13) · `5dead62`(14) · `7856adc`(15) · core 넷 `b57fc35` · `c51d08c`(S5-1 받음) · **`24c5044` · `984d7dc`(새로)**
  **먼저 볼 파일 셋**: `frontend/src/baro/fpchartBody.tsx`(물음 셋 · 창의 문맥 — 표 · 팁 · 메뉴 · 글) · `frontend/src/core/targets/resolve.ts`(`pages`) · `scripts/fpchart_same_check.cjs`
  ① **걸음 7 ~ 13**: 물음 셋(bar · FP 계열 · 카메라 구간)을 틀의 저장소로(같은 bar 의 창 둘이 한 번) · 9 · 11 명령(전체 범위 · 값 맞춤 · 그림 · 표 · 표시 옵션) · 안쪽 도구 줄 걷음 · 12 이름의 색 · 틀의 글 크기(가장 작은 12 px) · **흰 바탕 걷음** · 8 틀의 툴팁 · 오른쪽 클릭 = 틀의 퀵 메뉴(전엔 브라우저의 것) · 두 번 클릭 = 상세 창(U-43) · 10 ↑ ↓ ± 1 · ± 10 · Home 두 축 · Shift + F10 · 13 글 열쇠 열여섯(2판의 "3D 범위로" → "층 범위로"). 옛 틀은 문맥이 없어 그대로(옛 FP 창 그림 세 장면 0 — 걸음마다).
  ② **걸음 14 의 문**(START_S5 §3): **같은 숫자** `fpchart_same_check` — 옛 틀의 FP 창과 같은 bar · FP1, 두 차트를 훑어 둘이 본 층 **89 · 다른 것 0** · 값 축의 끝 같음(2판이 보정값을 물으면 89 다름 · 끝 다름으로 짐) · **틀의 값** `fpchart_frame_check` 스물여섯(네 장면: 그림 88 ~ 94 % · 빈 띠 0 · 안쪽 줄 0 · title 0 · 4xx · 5xx 0 · 가장 작은 크기) · **어둡게의 받는 값**(`ui_measure` + `v07_scenes kind=fpchart`): 1920 넷 글 262 · 1366 둘 161 — **가장 작은 12 px · 12 아래 0 · 낮은 대비 0** · **글** `fpchart_words_check` 열쇠 밖 0(옵션을 켠 겹침 열여섯 포함) · **시나리오** e2e `v070_fpchart_window`(다섯 번 × 두 시간대) · **묶음**: 걸음 6 그대로(`fpchart_check` 서른하나).
  ③ **C-18**(V070_13c I 의 "알려진 것"): fix 1(3D 위 자동 배치) · 위아래 겹침 막음 = **틀이 창의 자리를 가져 없어짐** · MULTIWINDOW 4.1(가리킴 겹 따로) = 걸음 5 의 시험(값 층 다시 짓지 않음) · 0-가(본문 그리는 횟수) · 값 맞춤 80 % = same 의 값 축 끝 · **G-4(Esc 가 창을 닫음) → 2판: Esc 는 구간을 놓고 창은 남음**(e2e) · **G-1(다시 불러오면 범위가 사라짐) → 2판: 남음**(e2e) · G-5(옵션을 꺼도 열림) = 2판에 그 옵션 없음.
  ④ **이 차례가 잡은 틀의 결함 넷**(창이 늘면서 드러남): `b57fc35` 다른 종류의 꺼진 줄 · `c51d08c` 화면보다 긴 메뉴(S5-1 받음) · **`24c5044` 도구 줄이 열 개 넘으면 말없이 버림**(UI_04 R-6 — ⋯ 목록, core +6) · **`984d7dc` PageUp · PageDown 이 [?] 의 지도에만 있고 받는 곳이 없었음**(UI_02 B-21 — 넘겨 보는 창이 그리는 하나만 남겨 넘길 목록이 없었음 → 풀이가 `pages` 를 줌 · 틀의 명령 둘). **core +22 −1 — START_S5 §4 의 20 줄을 넘음**: 창 하나 때문이 아니라 모든 넘겨 보는 종류의 글쇠(첫 본보기에서는 점을 골라 넘어가는 길만 시험해 몰랐음)라 묻지 않고 넣고 여기 적음 — 뼈대가 비켜 가는 신호인지 봐 주십시오.
  ⑤ **T-2 의 흔들림**(까닭 찾는 중): 장면 몇이 0 ~ 16 화소(도구의 "same" 안) · 한 번 `LOOK`(twoLanes 12 화소 — 흩어진 점 하나씩, 채널 ≤ 20). **나의 잘못**: 문의 거름이 `ok · FAIL` 만 보아 `LOOK` 줄을 버렸음(그래서 "장면 하나가 사라짐"으로 보였음) — 고침. 어림: 롤의 답 여럿이 오는 차례에 따라 반투명 점이 겹치는 차례가 다름(본 것 아님). 이 차례는 FP 연속 차트를 건드리지 않음.
  ⑥ **옛 틀의 e2e 전부**(`7856adc` — 도는 동안 고치지 않음): **858 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721**(새 시나리오 하나 × 두 시간대 더함). 차례 1 안에서 한 판씩: 856 × 4(걸음 7 · 9 · 11 · 12 · 8 · 10 · 13 뒤) 모두 흔들림 0.
  - 문: 단위 460 · lint · tsc · 스크립트 스물다섯 · same 다섯(FP 연속) · same 넷(FP 차트) · 옛 FP 창 그림 셋 0 · T-2 여덟 0(마지막 판). `bus_check` 는 판 둘을 따로 차려야 하는 8 의 도구라 이번 문에서 뺌(잘못 불러 0 줄).
  - 사진: `docs/v070_review/img/S5_12_fpchart_d1920_group.png`(FP 연속 차트와 나란히 — 흰 바탕 · 안쪽 줄이 걷힘) · `S5_14_fpchart_m_d1920.png` · `S5_14_fpchart_*`(네 장면).
  - 다음(기다리지 않음): 차례 2(롤 요약 · 프로파일 비교 · 롤 비교) — 걸음 0 의 한 장 `S5_차례2_걸음0_Cards.md` 는 올림. 받지 않은 코드 둘(차례 1 · 차례 2)이 되면 기다림.
  - **U-번호와 부딪치는 줄**: 없음(U-43 두 번 클릭 · U-46 꺼진 것 · U-100 1366 — 따름).

점검 요청: 받음(REVIEW_S5_1) — **5단계 차례 0(틀의 일 셋 — 검토 G4 §2 · §3)** · 코드 `db2124b`(0-가 `winStore`) · `03d59f0`(0-나 FP 차트를 그 위로 · `lib/winBar` 걷음) · `7803d38`(0-다 문과 다리)
  **먼저 볼 파일 셋**: `frontend/src/lib/winStore.ts` · `frontend/src/baro/fpchartBody.tsx`(표 하나 — 필드 열둘) · `frontend/src/baro/legacy/OldFrameDoor.tsx`
  ① **0-가**: 창의 store = 앱 store 와 같은 꼴. 창의 필드는 표 하나(`links` — 읽는 곳 · 쓰는 곳) · 표에 없는 필드는 앱 store 를 통과(읽고 · 따라가고 · 그리로 씀) · 옛 틀은 문맥이 없어 앱 store 그대로. 시험 `winStore.test` 둘. 규칙 "본문은 표시의 값을 구독하지 않음"의 시험 = `fpchart_check`(가리킴 스물 · 약 2.5 초 — 본문의 그리는 횟수 그대로). **이 시험이 잡은 것**: 틀이 2 초마다 일의 목록을 새 배열로 받아 **틀 전체와 모든 창의 본문을 다시 그렸음**(`FrameApp` — 같은 목록이면 그대로). 고친 것을 빼면 10 → 12 로 짐.
  ② **0-나**: 본문의 값 하나 만들기를 표의 줄 열둘로 · 데이터 세트와 가리킴은 창의 문맥(`WinHostContext`) · FpWindow 는 `useWinStore()`. 옛 틀 FP 창 그림 세 장면 0 · `fpchart_check` 열아홉 그대로 · 누름 → 표시 p95 7.0 ms(앞 8.2).
  ③ **0-다**(§2 ②): 옛 틀(rc8)의 문 → **2판**(2판은 제 앱 뿌리라 주소를 불러 엶 — 작업 공간을 되살림) · 2판의 다리 "옛 틀에서 엽니다" → **rc8 의 틀**(`shell=old`) · 1판은 `?shell=new` 로만 · 처음 열리는 틀은 그대로 옛 틀. 문의 말과 자리 그대로(`door_check` 열넷). **e2e S-8**(옛 틀로 갔다 문으로 돌아와 창 · 묶음 그대로) — 다섯 번 × 두 시간대 지남. 첫 판에 가끔 짐: 탐색기의 수가 창보다 조금 늦게 옴("bar 0") → 기다려 봄(흔들림의 까닭).
  ④ **옛 틀의 e2e 전부**(차례 0 뒤): **855 지남 · 흔들림 1(`rc8_span:32` — FLAKY 의 줄) · 4 건너뜀 · 세마포어 9721 → 9721**. 단 e2e 는 dev 서버라 돌던 동안 고친 차례 1 걸음 7 의 파일이 뒤 쪽에 섞였을 수 있음 — 걸음 7 을 올린 뒤(`5853f79`) 다시 한 판: **856 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721**(고치지 않은 채 돎).
  - 문: 단위 455 · lint · tsc · 스크립트 스물하나 · same 다섯 · T-2 여덟 0.
  - **이어 감(기다리지 않음)**: 차례 1 걸음 7 `5853f79` — FP 차트의 물음 셋(bar · FP 계열 · 카메라 구간)을 틀의 결과 저장소로 · 같은 bar 의 FP 차트 둘이 한 번 물음(차트가 제가 물으면 둘로 짐). 홀짝을 바꾸면 차트가 처음부터 다시 서던 것을 `fpchart_check` 가 잡아 고침(같은 bar 의 앞 답을 쥠). 차례 1 의 점검 요청은 14 · 15 에서.
  - 정리: `NOW` 826 → 106 줄 · 앞 덩이는 `LOG_4단계.md`(START_S5 §4).
  - **U-번호와 부딪치는 줄**: 없음.

점검 요청: 받음(REVIEW_S4_G4) — **G4 의 "아직"을 채움(검토 S4-32 §3) + S4-68 + 5단계 준비 글 둘** · 코드 `85d0499`(S4-68) · `f57607d`(S-1 고침 + e2e) · `g4_more_check`(이 커밋) · 표 `G4_표.md`(고침) · 글 `PROPOSAL_1125_옛부품의_store.md` · `S5_걸음0_롤_창.md`
  **먼저 볼 파일 셋**: `docs/v070_reports/G4_표.md` · `frontend/src/core/app/commands.ts`(`inSet`) · `scripts/g4_more_check.cjs`
  ① **S4-68**: 원래 크기에서 봄 — **실제로 겹침**(뒤의 bar 선이 롤 이름을 지나감). 2판 꼴에서만 이름을 선 뒤에, 종이의 색 바탕과 함께 그림(옛 꼴은 그대로 — T-2 여덟 0 · 첫 판 playhead 26 화소는 다시 찍으니 0).
  ② **G4 의 아직 → 됨**: **S-1**(e2e — **잡은 것**: bar 셋 가운데 하나를 오른쪽 클릭해 FP 연속 차트를 열면 묶음이 그 하나로 줄었음 → 묶음의 하나면 그대로 · UI_07 E-60 · E-62 는 그대로 — `detail_menu_check` 마흔) · **S-6**(e2e — 다시 불러와도 창과 값 종류) · **M-1**(100 / 100 같음 · 다시 연 탭 10 / 10) · **M-2**(깨진 값 0) · **R-1**(창 여섯 · 탭 둘 — p95 39.6 ms) · **R-2**(55 Hz — 받은 자리 97 % · p95 17.3 ms) · **R-6**(창 하나 ≈ 2.5 MB · 여닫기 스물 뒤 늘지 않음 — 닫아도 남는 15 MB 는 받은 답으로 봄).
  ③ **아직 + 까닭**: **S-8** — 다리가 옛 화면을 1판 틀로 열고 그 틀에 2판으로 오는 문이 없음(rc8 틀의 문도 1판으로) · 2판이 "새 틀"이 될 때 정할 일 — 여쭘. R-3 ~ R-5 · Edge 는 사용자 · S-2 · S-3 은 Bar 3D 를 옮길 때.
  ④ **옛 틀의 e2e 전부**(S4-68 · S-1 고침 뒤 `f57607d`): **854 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721**(새 시험 둘 × 두 시간대 더함).
  ⑤ **5단계 준비**(글 — 받지 않은 코드에 들지 않음): (가) **제안 — 옛 부품의 store 길을 `winStore` 하나로**(표 하나로 창의 필드를 묶음 · 옵션에 잇고 나머지는 앱 store 통과 · FP 차트를 먼저 옮겨 봄) · (나) **롤 분석 창 열하나의 걸음 0 의 표**(받는 꼴 · 옵션 · store 를 읽는 곳 · 상태 · 서버 · C-18 어림 · 크기) + **권하는 차례**(Cards 셋 → 풀링 · 마진 → 품질 사슬 · 진단 · 롤 경향 → Datum → 히트맵 · 애니메이션) + 걸음 0 에서 먼저 정할 물음 셋.
  - 문: 단위 453 · lint · tsc · 스크립트 스물 · same 셋 0 · `g4_more_check` 여섯.
  - **U-번호와 부딪치는 줄**: 없음.

점검 요청: 받음(REVIEW_S4_32) — **차례 8(진짜 탭 둘의 버스) + G4 의 표** · 코드 `ade7278` · 표 `docs/v070_reports/G4_표.md` · **받지 않은 코드 둘(차례 7 과 이것) — 여기서 기다림**
  **먼저 볼 파일 셋**: `docs/v070_reports/G4_표.md` · `scripts/bus_check.cjs` · `frontend/src/core/app/world.ts`(readOnly)
  ① **차례 8**(`bus_check` — `r2r.test` · 안전하지 않은 출처 · Chrome · 앱을 주는 서버로 · 일곱): A 의 고름이 B 에 곧 · 뒤에 연 탭이 곧 따라잡음 · http 에서 복사 → 붙여 넣어 되돌려 봄(머리 줄 + 값 한 줄 — 점 하나) · **같은 주소의 다른 판**(판 둘을 지어 같은 폴더에 바꿔 놓음): 판을 건너 아무것도 넘지 않음 · **잡은 것**: 옛 탭이 더 새 판을 **늦게** 만나면 말없이 쓰기를 멈췄음(말은 처음 시작할 때만) → 그때 "이 창에서 바꾼 것은 남지 않습니다 — 더 새 판이 열려 있습니다"를 말함(고치기 전 판에서 이 줄이 짐). 지나가는 말이라 오래 가는 표시는 아님(남김). **Edge: 이 맥에 없음 — 아직**.
  ② **G4 의 표**(`G4_표.md`): 본보기 둘의 문 · 구조 시험 넷 · G4 줄의 나머지 — **아직**: R-2 · R-3 ~ R-5(사용자 — 보이는 Chrome · Windows · 모니터 둘) · R-6 · C-2(Edge) · M-1 · M-2 · S-1 · S-6 · S-8 의 e2e(길은 있음) · S-2 · S-3(Bar 3D 를 옮기지 않음). 창 하나에 든 일: 둘째 본보기 core **+63 −20**(첫 본보기 +1,004 −138 — 덜 셈) · baro +226 · 옛 부품 +100 · 시험 스크립트 +211.
  - 여쭐 것(사용자 — 아침): Edge 설치(C-2 · 차례 8 의 Edge 줄) · 보이는 Chrome 으로 잴 때(R-3 · SP-5 의 3D 빠르기).
  - 다음(받으면): G4 의 "아직" 가운데 이 맥에서 되는 것 — S-1 · S-6 · S-8 의 e2e · M-1 · M-2(탭 둘 · 100 번) · R-6.
  - **U-번호와 부딪치는 줄**: 없음.

점검 요청: 받음(REVIEW_S4_32) — **차례 7(구조 시험 넷) + S4-66(장면 둘 더) + S4-67** · 코드 `8f0439e` · 보고 `SP6_재기.md` 의 끝(S4-66) · **다음은 차례 8(두 탭) · G4 의 표**
  **먼저 볼 파일 셋**: `frontend/src/core/ws/board.ts`(`moveWindow`) · `scripts/struct_check.cjs` · `frontend/src/core/ws/board.test.ts`(끝의 둘)
  ① **구조 시험 넷**(얇게라도 실제로):
     | 시험 | 결과 | 어디서 |
     |---|---|---|
     | ① FP 연속 차트 창 둘 · 값 종류가 따로 | **됨** — 측정값 · Datum 상대값 | `struct_check` · 사진 `img/S4_7_1_two_windows.png` |
     | ② 하나를 새 탭으로 · 동기화 | **얇게 됨** — 퀵 메뉴 "새 탭으로 보내기"(표시 옵션… 앞) → 새 탭이 `?take=` 로 그 창을 가져감(core 의 `moveWindow` — 이쪽 자리를 비우고 저쪽 첫 빈 자리에 · 같은 창 · 옵션 · 묶음) · 이쪽 창 하나 · 저쪽 하나(값 종류 그대로) · **탭을 건너 같은 점**(Bar43 · 569층). 처음에 잡은 것: 스크립트가 연 탭은 이 탭의 세션 저장소를 복사해 같은 창 id 를 가져 "복사된 탭"으로 여겨짐(창이 둘로 복제) → `noopener` 로 엶 | `struct_check` · `board.test` ② · 사진 `img/S4_7_2_new_tab.png` |
     | ③ bar 셋 → 상세 창에 합 + 각각 | **됨**(있던 것) | `struct_check` · 사진 `img/S4_7_3_three_bars.png` |
     | ④ 작업 공간을 글로 내보냈다 되살림 | **얇게 됨** — `wsToText` · `wsFromText`(살아 있는 줄 · 언제 누가 적었는지째) · 되살린 모델이 창 · 두 탭의 작업판 · 옵션 · 묶음의 보기가 같음 · 글이 아니면 거절. **사용자의 명령은 아직 없음**(리본의 작업 공간 저장 · 열기는 U-46 으로 꺼 둔 그대로) | `board.test` ④ |
     **구조에 고칠 것**: 탭을 건넌 창은 그 탭의 작업판에만 있음 — 탭을 닫으면 창이 자리 없이 남음(되찾는 길이 없음 — 8단계 · 9단계의 "탭을 닫음"). 새 탭의 탐색기는 접힌 채 시작(제 탭의 기억). 같은 작업 공간의 둘째 페이지에서 bar 줄을 이름으로 못 찾은 일 한 번 — 시험을 새 작업 공간으로 바꿔 지남(까닭은 보지 않음 · 남김).
  ② **S4-66**(규칙 그대로 · `SP6_재기.md` 끝): ③ 한 카메라가 롤마다 다른 자리 → `cam_step` **10 ~ 30 %**(롤이 적을수록) · ④ 제품 모델 경계에서 한 카메라만 자리가 다름 → 마진 기준 × 1 에서 **50 ~ 60 %** · × 2 에서 **100 %**, 모두 "유지"(M7 — 카메라 조정으로 읽음) · 번갈아 바뀌면 **아무것도 못 잡음**. 8장의 조건 (ㄷ)(ㄹ)이 필요하다는 수. (③ 의 첫 판은 치우침을 한 번만 뽑아 0 / 20 꼴이었음 — 고쳐 다시 잼.)
  ③ **S4-67**: **옛 틀(rc8 의 길)도 같음** — 옛 Bar 화면의 3D 를 끌어 돌리고 놓으면 층이 골라짐(세 번 모두: 364 · 426 · 271층 · 주소의 `layer=` 도 바뀜). 고치지 않음 — 사용자께 알림(시연 화면).
  - 문: 단위 452 · lint · tsc · 스크립트 스물(`struct_check` 다섯 — 새) · same 셋 0. 옛 틀의 파일은 손대지 않음.
  - **U-번호와 부딪치는 줄**: 없음(U-46 — 작업 공간 저장의 명령은 꺼 둔 그대로 · U-86 — rc8 그대로).

점검 요청: 받음(REVIEW_S4_31) — **차례 6 — SP-5 · SP-6(버리는 실험 둘)** · 보고 `docs/v070_reports/SP6_재기.md` · 실험의 글 `docs/v070/arch/SPIKE_5.md` · `SPIKE_6.md` · 사진 `img/SP5_d1920_3d_fpchart.png` · 실험의 코드는 가지 둘(`spike/sp6-say` `a375e05` · `spike/sp5-bar3d` `c5a838f`) — **원격에 올리는 것이 도구의 허락에서 막혀 이 PC 에만**(버리는 코드라 그대로)
  **먼저 볼 파일 셋**: `docs/v070/arch/SPIKE_5.md` · `docs/v070/arch/SPIKE_6.md` · `docs/v070_reports/SP6_재기.md`
  ① **SP-6**: 판정을 열쇠 + 자리(`say`)로 — `verdict_of` · `with_cause` 가 글과 함께 줌 · 합성 장면 X1 ~ X19 × 씨앗 다섯 × 크기 둘에서 **열쇠로 다시 만든 글 = 서버의 글 287 / 287**(③ 의 줄 190 · ⑤ 의 판정 97). 진단의 서버 글은 436 곳(수 · 이름이 든 것 43) — 판정 밖은 하지 않음. 그림의 재료(롤마다의 값)가 `per_roll` · `tests.rolls` · `series` 셋으로 갈림.
  ② **검토 29 §5 (가) 드는 때**: 무거운 걸음 롤 하나 p50 0.67 · p90 1.36 · 가장 김 1.94 초(롤 874 ≈ 11 분 · 코어 하나) · 원인 단계 롤 5 = 2.6 ~ 5.3 초(없을 때) / 0.7 ~ 1.4 초(있을 때) · 롤 10 = 9.0 ~ 10.0 / 3.4 ~ 4.0 초 · **롤 20 은 이 자료에 없음**(설비마다 가장 많아야 12). **(나) 합성 장면 둘**: `cam_step` 이 잘못 잡은 것 **0 / 240**(흔들림만 큰 카메라 → `cam_noise` 20 / 20 · 제품 모델이 바뀜 · 모든 카메라가 함께 뜸 → 아무것도 없음 — bar 안의 변위라 함께 뜬 것은 지워짐).
  ③ **SP-5**(Bar 3D): 창마다의 store(`Bar3D` 부품 여덟에 한 줄씩) · 묶음의 고름 · 가리킴 양쪽(3D → FP 차트 · FP 차트 → 3D) · 휠은 창 밖으로 새지 않음 · 끌기는 돎. **가리킴 → 표시 p50 1.3 ms** — 단 본문이 store 를 통째로 구독하면 **406 ms**(본문은 표시를 읽지 않음 — 규칙으로). **잡은 것**: 끌기가 끝나며 층이 골라짐(`onClick` 에 움직인 거리 확인 없음 — rc8 의 줄, 옛 틀도 같을 것). 선 · 테두리의 색은 아직 직접 적은 색(scene-* 아님 — 12-가 의 일). 빠르기는 소프트웨어 WebGL 의 것 — 보이는 Chrome 에서 다시(사용자).
  - 받지 않은 것: 이것과 위의 S4-63 ~ 65 — **둘이라 여기서 기다림**.
  - **U-번호와 부딪치는 줄**: 없음(실험 — 엔진 · 판정 0 줄).

점검 요청: 받음(REVIEW_S4_31) — **S4-63 ~ S4-65 + S4-61 (나)** · 코드 `3fbf51a`(S4-63) · `53cb2a2`(S4-61 (나)) · `28efdd6`(S4-64) · `3a29299`(S4-65) · **다음은 차례 6(기다리지 않고 — 받지 않은 코드 둘까지)**
  **먼저 볼 파일 셋**: `backend/app/jobs/remote.py`(`run_remote` 의 `finally`) · `backend/tests/test_remote_release.py` · (잰 것은 아래)
  ① **가림**(켜 둔 e2e 서버에 `db_load.spec` 한 판 — 로드 넷, 쥔 수 = 판 앞 − 판 뒤): 고치기 전 **90** · 로드 아이가 만든 엔진의 풀을 아이가 끝날 때 닫아 봄 **90**(이것이 아님 — 그 고침은 걷음) · **서버 쪽의 큐와 제어 이벤트 셋을 로드가 끝나면 놓음 0**. 일의 기록(`job.token.ctl`)이 서버가 사는 동안 multiprocessing 의 이벤트를 쥐고 있었음.
  ② **고침**(`app/jobs/remote.py` 5 줄 · 엔진 0 줄): 아이가 끝난 뒤 `q.close()` · 이벤트 셋을 보통의 `threading.Event` 로(끝난 뒤의 취소는 그 위에 — 시험이 봄). 문: 세 판 뒤 남은 수 **0 · 0 · 0**(전엔 90 · 180 · 270) · pytest 전부 **859** · 세마포어 9721 → 9721 · 로드의 결과(`db_load.spec` 넷 — 세 판 모두 지남) · 새 시험(없는 사이트로의 로드가 끝난 뒤 제어 이벤트가 보통의 것 — 고치기 전이면 짐) · 옛 틀의 e2e 전부는 도는 중(이 줄을 고침).
  ③ **Windows 에서 재는 법**(현장): 서버를 띄운 PowerShell 옆 창에서 `(Get-Process -Id <서버의 python PID>).HandleCount` 를 로드 앞뒤로 — 늘어난 채 그대로면 쥐는 것. 이 고침 전에는 로드마다 늘었을 것(따져 본 것 — 잰 것이 아님), 뒤에는 그대로여야 함. rc8 은 고치지 않음(사용자께 알림).
  ④ **옛 틀의 e2e 전부**(S4-63 뒤 `3fbf51a`): **850 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721**.
  ⑤ **S4-64**(2판의 U-7): `scripts/fprun_span_check.cjs` — 창 둘 · 묶음 하나: 새 구간 밖의 점은 사라짐 · 안을 누르면 점이 옮겨가고 구간은 그대로 · 다른 창도 둘 다 · 밖을 누르면 아무것도 고르지 않음 · 점을 두른 새 구간은 점을 지킴(여섯). `RollFpRun` 의 밖-누름 막음을 빼면 둘이 짐.
  ⑥ **S4-65**: 그전엔 **먹었음**(주소만 보던 것) → 막음. 일하는 판 = 개발 서버 · `VITE_R2R_WORK=1` 로 지은 판(문의 빌드 — 이제 이것으로 지음), 그 판에서만 `?unfinished`. 시험 `unfinishedOf`(넷) · 내주는 판을 따로 지어 봄: `?unfinished=1` 이어도 FP 차트에 '옛 틀에서 엽니다' · 문의 판은 '만드는 중'. **검토 서버(`review_srv.sh` — `npm run build`)는 내주는 판이라 FP 차트가 옛 틀로 감** — 2판의 FP 차트를 보시려면 개발 서버이거나 그 줄에 `VITE_R2R_WORK=1`.
  ⑦ **S4-61 (나)**: 롤의 줄 "bar 42" 그대로 · 수의 툴팁 "bar 45 — 정상 42 · NG 3"(틀의 줄에 `countTip`) · `explorer_check` 하나 · `UI_07` E-78 덧 한 줄. (커밋의 틈: 툴팁의 말 `baro.unit.barNgTip` 이 S4-65 의 커밋 `3a29299` 에 들어감 — `53cb2a2` 만으로는 말이 빠짐 · 역사는 고치지 않음.)
  ⑧ 사진 다시: `img/S4_14_fprun_d1920_four.png`(아래 줄 "롤 2 · bar 104 · NG 10" — 자리 "EQ001 · C…"가 줄어듦) · 나머지 셋도 같은 때.
  - 스크립트 열아홉(새 `fprun_span_check`) · 현장 일곱 · same 셋 0 · 단위 450.
  - **U-번호와 부딪치는 줄**: 없음(U-86 — rc8 은 그대로).

점검 요청: 받음(REVIEW_S4_30) — **14(문) · 15(켬) · S4-61** — 첫 본보기 FP 연속 차트 · 코드 `f0b9a95`(S4-61) · `1d59e5b`(아래 줄) · `4393cb7`(시나리오) · `521e812`(현장 — 복사) · `5ad4247`(scale 시험) · `1783b06`(15)
  **먼저 볼 파일 셋**: `frontend/src/core/app/commands.ts`(열기 명령 — done · toOld · unfinished) · `frontend/e2e/v070_fprun_window.spec.ts`(창의 시나리오) · `scripts/field_insecure_check.cjs`(현장의 조건)
  ① **14 — 문**(`ARCH_07` 6.5):
     | 문 | 결과 |
     |---|---|
     | G-a 옛 틀의 e2e | 전부 **849 지남 · 흔들림 1**(`scale.spec.ts:37` — 두 번째라 결함: 시험의 경합을 고침 `5ad4247` · 그 파일 70 지남) · 세마포어 9721 → 9721 |
     | G-b 옛 틀의 그림 | T-2 여덟 **0** · 옛 틀 FP 창 세 장면 0 |
     | G-c 빠르기(묶은 판) | 2판 창 p95 24 ~ 44 ms(다른 창 30 · 44). R-1 ~ R-6(보이는 Chrome · Windows · 모니터 둘)은 이 맥에서 못 함 — 사용자의 일 |
     | G-d 이름 | `layer.test` C-3 · C-4(옛 이름은 다리 밖에 없음) 지남 |
     | G-e 시나리오 · 사진 | **새 e2e `v070_fprun_window.spec.ts`**(2판 틀 · e2e 자료 — 롤 둘 → 리본으로 엶 · 도구 줄의 값 종류 · 점 → 틀의 말 · 퀵 메뉴의 끝 '표시 옵션…' · Esc · 문제 0 — 두 시간대 × 셋). 처음 돌릴 때 잡은 것: 창 안의 MemoryRouter 의 콘솔 경고 둘 → 옛 앱과 같은 표시. 사진(어둡게 먼저): `img/S4_14_fprun_d1920_one` · `d1920_four` · `d1366_two` · `l1920_four` |
     | G-f 현장의 조건 | **안전하지 않은 출처**: `scripts/field_insecure_check.cjs`(Chrome 에서 `r2r.test` 를 이 PC 로 묶음 · 앱을 주는 서버로 — 일곱 지남). **잡은 것**: 평문 http 에서 FP 연속 차트의 값 복사가 늘 '복사하지 못함'(rc8 도 같음 — `navigator.clipboard` 없음) → 복사를 창의 맞춤쇠로(2판 = 틀의 `copyText` · 옛 틀은 rc8 그대로) `521e812` — 2판의 것을 rc8 의 것으로 바꾸면 짐. **Edge: 이 맥에 없음** — 설치는 사용자의 일(Playwright 의 `msedge` 채널은 Edge 가 깔려 있어야 함) |
     **C-18 — rc8 의 그 단위의 막음**(FP 연속 차트 — `V070_13b` B "알려진 것"): 모두 그리는 부품 `RollFpRun` 안의 것이라 두 틀이 같은 줄을 씀(한 벌).
     | 막음 | 옛 틀에서 지키는 시험 | 2판 창 |
     |---|---|---|
     | RB1 열이 바뀌면 점 · 구간을 버림 · RB2 손으로 만든 값 축의 범위 | `rc6_prerelease` | 같은 코드 — 옵션이 창의 것이 됐을 뿐(RB2 의 열쇠는 그대로) |
     | RB4 별도 창의 실패 · RB10 재생 줄이 화면 밖 | `rc6_prerelease` | **해당 없음** — 2판에 별도 창 · 애니메이션이 없음(꺼 둠 · 까닭 — U-46) |
     | B18 · B24 줄인 열의 점 · B23 · B33 홀짝의 점 · B32 두 칸 · B30 구간의 끝 층 | `rc7_scenarios` | 같은 코드 · 2판의 점은 `fprun_channels_check` · 시나리오 e2e |
     | B29 모든 창이 따라감 | `rc7_scenarios` | 2판은 묶음의 고름(`sel`) — `fprun_channels_check` · `fpchart_check` 걸음 6 |
     | U-7 구간 안에서만 점 | `rc8_span` · `rc8_anim_span` · `rc7_scenarios` | 같은 코드 · 2판의 구간은 묶음의 고름 — **2판 쪽의 시험은 없음**(빚으로 적음) |
     | RC8 묶음 D 앞당겨 받기 | `rc8_speed` | 같은 코드(물음은 걸음 7 의 저장소) |
  ② **15 — 켬**(`ARCH_07` 6.2 를 코드로): 창 종류에 `done`(일곱 걸음을 마침) · `toOld`. 마치지 않은 종류는 **내주는 판에서 옛 틀의 화면으로**(리본의 안 옮긴 분석과 같은 표시 '옛 틀에서 엽니다'), **일하는 판**(개발 서버 · `?unfinished`)에서만 새 틀의 창(표시 '만드는 중'). **FP 연속 차트 = done** · FP 차트(0 ~ 6) = 옛 틀의 Bar 화면으로. **'옮기지 못한 것'의 목록을 등록부에서 만듦**(`notMoved` — 리본의 옛 틀 줄 + 마치지 않은 종류) · 정보 창에 "옛 틀에서 여는 것 31"과 이름들(FP 연속 차트는 없음 · FP 차트는 있음). 시험: core 하나 · baro 하나(각각 빼면 짐) · `fpchart_check` 걸음 15(`?unfinished` 없이 FP 차트 → `/bar/…` · 표시 · FP 연속 차트는 표시 없음). FP 차트를 여는 스크립트 둘은 `?unfinished=1`.
  ③ **S4-61**: 아래 줄 "롤 1 · bar 42 · NG 3"(Ctrl + A 874 롤: "· NG 2,613") — 넣음 · 아래 줄이 고른 것을 지키고 자리(설비 · 모델)가 먼저 줄어듦. **롤의 줄 "bar 42 · NG 3"은 넣지 않음 — 여쭘**: 넣으니 1920 의 탐색기 폭에서 **롤 이름이 모두 "R…1000"으로 잘림**(사진 `img/S4_61_row_ng_1920.png` · S4-49 의 가운데 자름). 고르실 것: (가) 그대로 넣음(이름이 잘림) · (나) 롤의 줄은 "bar 42", NG 는 줄의 툴팁과 아래 줄 · (다) 롤의 줄 "42 · NG 3"(낱말 bar 를 뺌 — 탐색기 폭을 조금 넓혀야 할 수도).
  - 그동안 받은 것: REVIEW_S4_29. 남은 것: S4-63(켜 둔 서버가 로드마다 쥐는 것) → 차례 6.
  - **U-번호와 부딪치는 줄**: 없음(U-46 · U-96 — 현장의 http 에서의 복사 · U-102 — 탐색기의 말은 여쭘).

점검 요청: 받음(REVIEW_S4_29) — **S4-60 (ㄴ) + 첫 본보기의 `hoverText` 걷기 + S4-62** · 코드 `dd495ad`((ㄴ)) · `78b058b`(hoverText) · **받지 않은 코드 둘(아래 S4-58 의 것과 이것)이라 여기서 기다림 — 다음은 14**
  **먼저 볼 파일 셋**: `frontend/src/core/commands/registry.ts`(`withRuns`) · `frontend/src/core/app/handlers.ts`(ref 를 받는 등록) · `scripts/fprun_frame_check.cjs`(S4-48 줄을 "가리키면 틀의 툴팁"으로)
  ① **(ㄴ)** — 어젯밤의 패치를 그대로 깨끗한 맥에서: 단위 447(`withRuns` 시험 — `run` 을 채우지 않으면 짐) · 스크립트 열여덟 모두(어젯밤 진 셋 — `fprun_window` · `fprun_cmds` · `fprun_options` 10 / 10 — 모두 지남 → 어젯밤의 것은 맥의 것) · same 셋 0. 등록을 빈 것으로 바꾸면 `fprun_cmds_check` 가 짐. 걷은 줄: `fprunBody` 의 손잡이를 늘어놓던 넷 → 하나 · `fprunCommands` 의 `run` 셋(`fprun.png` · `fprun.xlsx` 는 리본의 내보내기와 한 손잡이를 나눠 `run` 을 둠).
  ② **`hoverText` 걷기**(옛 틀의 `RollFpRun` — 넷 + 도움 함수): 다시 `title`(옛 틀은 rc8 그대로) · 2판은 S4-60 (ㄱ) 이 틀의 툴팁으로. 시험을 바꿈: `fprun_frame_check` 의 S4-48 줄 — 본문의 `title` 이 있어도 되고, **가리키면 틀의 툴팁 · 남은 `title` 0**(넷을 가리킴 · 본문의 title 10) · `fprun_words_check` 가 `title` 도 읽음(열쇠 밖의 말 0). 옛 틀의 문: **e2e 전부 848 지남 · 흔들림 0 · 4 건너뜀 · 세마포어 9721 → 9721** · T-2 여덟 같음 · 옛 틀의 FP 창 그림 0 · 2판 창 p95 24 ~ 44 ms(다른 창 30 · 44).
  ③ **S4-62 의 답**: 같은 판(`78b058b` 의 빌드)으로 T-2 를 두 번 — 첫째 `point` 2 · `zoomPoint` 16 화소(`_D.png` — 솎아 그린 점 줄의 낱 화소 몇, 모양 · 선이 아님), **둘째 여덟 모두 0**. 걸음 6 의 `pointerFrom` 11 도 이 판에선 0. 판이 같아도 찍을 때마다 오가는 낱 화소(S4-40 의 "같은 판끼리의 잡음 0 ~ 35")로 봄 — 고친 것 때문에 생긴 화소가 아님.
  - **U-번호와 부딪치는 줄**: 없음.

점검 요청: 받음(REVIEW_S4_29) — **M-9 + S4-58(세마포어를 남기던 곳) + 빚(옛 틀의 e2e 전부)** · 코드 `81bbab3` · 보고 `0ea8c34`(M-9)
  **먼저 볼 파일 셋**: `frontend/e2e/global-teardown.ts`(고침) · `frontend/playwright.config.ts`(그것을 부름 · 틀렸던 주석) · `backend/app/jobs/remote.py`(로드가 세마포어를 쥐는 곳 — 고치지 않음)
  ① **M-9**: 위의 줄(세마포어 9,991 · 스왑 0 · DB 둘 healthy).
  ② **S4-58 — 남기던 곳**: **Playwright 1.49.1 은 `gracefulShutdown` 을 읽지 않는다**(코드에 그 낱말이 없음 — `processLauncher` 가 web server 의 프로세스 그룹에 `process.kill(-pid, 'SIGKILL')`). RC6 N2-2 의 "SIGTERM 과 기다림" 은 처음부터 효과가 없었음. 그룹의 SIGKILL 이 백엔드의 `resource_tracker` 까지 죽여, DB 로드(`app/jobs/remote.py` — spawn 의 아이 · 이벤트 · 큐 · 아이의 분석 풀)가 쥔 이름 있는 세마포어를 아무도 지우지 못함.
     잰 것(남은 수 — 한 일마다):
     | 일 | 전 → 뒤 |
     |---|---|
     | 서버 켜기 · 데이터 세트 열기 · fp-run · xlsx 의 긴 일(11 MB) · SIGTERM 끄기 | 9991 → 9991(0) |
     | 빈 캐시로 작은 데이터 세트 열기 · SIGTERM | 0 |
     | `db_load.spec.ts` 한 판(로드 넷) — 고치기 전 | 9991 → 9901 · 9901 → 9811(**−90** 두 번) · `exec` 로 감싸도 −90 |
     | 같은 것 — 서버를 손으로 띄워 켜 둔 채 | −90(쥐고 있음) → SIGTERM 하니 +90(트래커: "90 leaked semaphore objects to clean up") |
     | **고친 뒤**(`globalTeardown` 이 SIGTERM 하고 아이들까지 기다림 — Playwright 의 끄기 앞) | 9721 → **9721(0)** |
     | 백엔드 pytest 한 판(859 지남 · 11 분) | 9721 → 9721(0) |
     | **옛 틀의 e2e 전부**(아래 ③) | 9721 → **9721(0)** |
     받는 기준 "e2e 한 판 뒤 늘어난 수 0" — 지남. 고친 것을 빼면 지는 것: 고치기 전 판이 같은 spec 에서 −90 두 번.
     **켜 둔 서버에 쌓이는 것(고치지 않음 — rc8 의 길, 사용자께 알림)**: 서버를 끄지 않고 같은 spec 세 판 — 9631 → 9541 → 9451(로드마다 약 22 개를 쥐고 · 끝이 없음) → 끄면 9721 로 모두 돌아옴. 어느 물건인지는 아직 못 가림(후보: 일의 기록에 남는 제어 이벤트 셋 · 로드 아이의 풀). **운영 서버**: 현장은 Windows(`run.bat`) — Windows 의 multiprocessing 은 이름 없는 커널 핸들이라 macOS 의 `kern.posix.sem.max`(10,000) 같은 체제 전체의 한도가 없음(프로세스의 핸들 수가 로드마다 늘고 다시 켜면 풀림). macOS 에서 오래 켜 둔 서버라면 약 440 번의 로드 뒤 그 서버의 새 세마포어가 errno 28 로 막힘. rc8 에도 같은 길(같은 `remote.py` · 같은 config) — rc8 은 고치지 않음.
  ③ **빚 — 옛 틀의 e2e 전부(DB 포함)**: `81bbab3` 에서 **848 지남 · 0 실패 · 흔들림 0 · 4 건너뜀**(30.2 분 · 일꾼 하나) — 12-나 부터 S4-60 (ㄱ)까지의 빚을 갚음. 오늘 낮의 DB 의 것 여섯(errno 28)은 모두 지남. 기록 `~/r2r_v070/logs/e2e_full_1124.log`.
  ④ **S4-61 의 답(본 것 — 고치기 전에 물음)**: R00101000 의 bar 는 **45 = 정상 42 + NG 3**(`Bar5-미완` 15층 · `Bar13-NG1` 291층 · `Bar21-NG1` 218층 — `bar_features.status`). 탐색기의 롤 줄과 아래 줄 "bar 42" 는 `status == valid` 만 셈(`explorer.py` `n_bars`), 롤을 펼친 bar 목록 · FP 차트의 "1 / 45" 는 NG 까지(`/explorer/bars` — 볼 수 있는 bar 모두). 데이터 세트 전체 30,362 중 정상 27,749. **말을 달리할 안**: 롤 줄 "bar 42 · NG 3"(펼친 목록과 맞음) — 또는 창의 넘김 "1 / 45(NG 3 포함)". 어느 쪽인지 정해 주시면 넣음(탐색기는 1판의 E-번호의 말이라 제가 고르지 않음).
  - **U-번호와 부딪치는 줄**: 없음.

