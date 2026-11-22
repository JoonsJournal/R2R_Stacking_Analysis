# 흔들리는 시험의 목록 (검토 S4-2)

한 번 흔들리면 여기에 때와 함께 적는다. **같은 시험이 두 번째로 흔들리면 잡음이 아니라 결함으로 본다** — 고치거나 까닭을 찾을 때까지 그 문을 받지 않음.

| 때 | 시험 | 어디서 | 무엇이 | 다시 돌림 | 판단 |
|---|---|---|---|---|---|
| 11/23 01:30 | `frontend/e2e/datum.spec.ts:8` "Datum trend tab: charts, conclusion, footprint, scatter, both ways to the run chart, camera map" (`[utc]`) | e2e 전부(94 파일 · 852 — 문 `9479ad0` 의 문) | `getByTestId('datum-trend').getByTestId('datum-map')` 를 10 초 안에 못 찾음(카메라 Datum 지도) — 다시 돌림 한 번에 지남 | 그 파일만 `--repeat-each=5 --retries=0` 두 시간대(seoul · utc) = 20 모두 지남 | 첫 번째. 묶음 시험의 무게로 지도를 늦게 받음으로 봄 — 문을 누르는 일이 아님(문은 쪽의 (8, 392), 그 시험은 그 자리를 누르지 않음) |
