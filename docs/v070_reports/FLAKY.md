# 흔들리는 시험의 목록 (검토 S4-2)

한 번 흔들리면 여기에 때와 함께 적는다. **같은 시험이 두 번째로 흔들리면 잡음이 아니라 결함으로 본다** — 고치거나 까닭을 찾을 때까지 그 문을 받지 않음.

| 때 | 시험 | 어디서 | 무엇이 | 다시 돌림 | 판단 |
|---|---|---|---|---|---|
| 11/23 01:30 | `frontend/e2e/datum.spec.ts:8` "Datum trend tab: charts, conclusion, footprint, scatter, both ways to the run chart, camera map" (`[utc]`) | e2e 전부(94 파일 · 852 — 문 `9479ad0` 의 문) | `getByTestId('datum-trend').getByTestId('datum-map')` 를 10 초 안에 못 찾음(카메라 Datum 지도) — 다시 돌림 한 번에 지남 | 그 파일만 `--repeat-each=5 --retries=0` 두 시간대(seoul · utc) = 20 모두 지남 | 첫 번째. 묶음 시험의 무게로 지도를 늦게 받음으로 봄 — 문을 누르는 일이 아님(문은 쪽의 (8, 392), 그 시험은 그 자리를 누르지 않음) |
| 11/23 22:58 | `frontend/e2e/scale.spec.ts:37` "② at company scale: 155 rows drawn only in view, sort · search · groups · minimap" (`[utc]`) | e2e 전부(852 — 문 `6edd882`) | 다시 돌림 한 번에 지남(그 판의 결과: 846 지남 · 흔들림 2 · 4 건너뜀). **무엇이 흔들렸는지의 글은 남지 않음** — 출력을 `tail -4` 로 잘라 둔 내 잘못 | 그 파일만 `--repeat-each=5 --retries=0` 두 시간대 = 70 모두 지남 · 같은 판의 e2e 전부를 다시(출력을 모두 남김): 848 지남 · 흔들림 0 | 첫 번째 |
| 11/23 22:58 | **이름 모름**(같은 판의 둘째 흔들림) | 위와 같음 | 출력을 잘라 이름이 남지 않음 | 다시 돌린 e2e 전부에서 흔들림 0 | 이름을 모르니 "두 번째"를 셀 수 없음 — 앞으로 e2e 의 출력은 잘라 두지 않음 |
| 11/24 00:10 | `frontend/e2e/v070_shell.spec.ts:33` "new frame: the five screens open from the ribbon buttons" (`[seoul]`) | e2e 전부(852 — 문 `24d3873`) | 1판 틀의 리본 단추 `go.data` 를 누르는 동안 "움직임 · DOM 에서 떨어짐"이 이어져 60 초에 넘음 — 다시 돌림 한 번에 1.8 초로 지남 | 그 파일만 `--repeat-each=5 --retries=0` 두 시간대 = 60 모두 지남 | 첫 번째. 1판 틀(`shell/`)의 리본 — 이 판이 바꾼 곳이 아님 |
