# NOTE 11/22 00:15 — CI 가 돌지 않음 (GitHub Actions 예산) — 사용자에게

**무엇**: `feat/v0.7` 의 push 마다 CI(`ci.yml`)가 4초 만에 "실패". 까닭은 시험의 실패가 아니라 **"The job was not started because an Actions budget is preventing further use."** — 작업이 시작조차 되지 않음. G0(`c97e7c6`)부터 모두 그렇다(내가 G5 를 끝낼 때까지 알아채지 못함 — 묶음마다 CI 를 보지 않았음).

**영향**: 계획서 7장 "rc 마다 … CI 가 녹색" — 릴리스 경로의 Windows pytest · Windows offline 묶음 + run.bat 스모크 · DB 2019 / 2022 · 묶음 두 개 `--check` 를 CI 로 볼 수 없음.

**이 Mac 에서 대신하는 것**: 전체 검사(pytest + 같은 값 대조 + R2R_PERF + DB 2019 · 2022 시험 DB(docker 둘) + ruff + vitest + lint + build + e2e 전체)는 묶음마다 녹색. 일반 묶음 `make bundle` + `--check` OK(G6). **Windows(pytest · run.bat 스모크)는 대신할 수 없음.**

**사용자에게**: GitHub 의 Actions 예산(결제 · 한도)을 늘리거나, 이번 rc1 은 CI 없이(로컬 전체 검사 + 묶음 `--check`) 릴리스할지 정해 주세요. 답이 오기 전까지 작업은 이어 가고, 화 04:00 의 릴리스 점검에서 CI 를 다시 돌려 본다.

**00:20 사용자**: "예산을 늘렸다." → 같은 실행을 다시 돌림 — 아직 "Actions budget is preventing further use"(3 작업 모두 시작 안 됨). 반영 시간 또는 예산의 대상(계정 · 조직)을 사용자가 확인. G6 의 전체 검사 뒤 다시 돌려 봄.

**00:3x**: 예산이 풀림 — 실행 44917628251(`9d399fe`)을 다시 돌려 pytest(ubuntu) 8분 27초 · DB 2019 5분 16초 · DB 2022 4분 14초 모두 ✓. U-58 로 앞으로는 묶음의 문마다 손으로 한 번(평소 것), 릴리스 때 `release=true` 한 번.
