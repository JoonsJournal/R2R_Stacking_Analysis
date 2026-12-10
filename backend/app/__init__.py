"""FastAPI application exposing barshape results."""
import os

# 검토 S7-165c §3: the numeric libraries' threads — 1 by default for the server and every process it starts (the load's
# calculation workers · the roll-file workers inherit it): the field's 32 cores gave a small calculation 1.69 × slower with the
# library's own threads than with one, and many requests and workers at once only fight over them. Set before numpy is first
# imported (this package is imported before any module that uses it). R2R_BLAS_THREADS overrides (0 = the library's own).
_n = os.environ.get("R2R_BLAS_THREADS", "1")
if _n != "0":
    for _k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "VECLIB_MAXIMUM_THREADS", "NUMEXPR_NUM_THREADS"):
        os.environ.setdefault(_k, _n)
