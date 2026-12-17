"""만약 보기 — 가정의 층 (S7_rc6_걸음0_만약보기 §1 · U-192 의 rc6 몫). app only: barshape's public functions are called, never
changed (barshape 0 · core 0). The judged grades are ASSUMED — never the stored verdict, never written over the data.

  transforms.py  pure: (a copy of cause_inputs, the assumption) → the changed actual (the input is never changed)
  judge.py       actual′ → margin.datum → d′ → whatif.rates → margin.layer_margin → margin.grade
  scenario.py    the assumption's definition · its key · the run over a scope (progress · stop)
  store.py       the results as <data set>/whatif/<key>.parquet (+ .json) — dropped when the data set's stamp changes
"""
import os

ON = os.environ.get("R2R_ASSUME") == "1"  # (switch ASSUME — off first: the API answers 'off' · the screen has no window · line · button; R2R_ASSUME=1 turns it on — tests · the scratch copy)
ASSUME_V = 5  # (5: 걸음 0 판 8 §3 — an M1 result's rows carry twist · tilt now / assumed · 4: 걸음 0 사행 셈 S-3 — P1's wave per window · the results' version — in the key · 2: rc7 M1 · the M2 order after it · 3: the camera by its name (transforms.col) — M1 · M2 had taken the corners' place)
LABEL = "가정 — 실제 판정이 아님"
