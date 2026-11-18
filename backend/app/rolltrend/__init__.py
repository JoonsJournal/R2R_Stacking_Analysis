"""RC6 롤 경향 분석기 (docs/RC6_DESIGN_ROLL_TREND.md) — outside the engine (backend/barshape stays byte-identical).

heavy step: a roll's layer values → bar features (P1 · P2), stored per roll; light step: bar features → modes, wording,
repeat · flow · reset, roll-direction trends, outlier bars, cases (P3 … P7) — never reads the layer values again.
The computing parts are pure functions of arrays so the synthetic cases (tests/rolltrend_cases.py) and the real
data go through the same code."""
