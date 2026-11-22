"""Review S4-17: what the stamp headers (main.py `stamp_headers` — on every answer) cost the old frames' requests: the
same app in one process, with the middleware and without it, a light request (/datasets) and a large one (a roll's FP
run chart — three rolls), the median of N each. Run with the server's environment (R2R_HOME …) from backend/:
  uv run python ../scripts/stamp_cost.py [dataset] [n]
"""
from __future__ import annotations

import statistics
import sys
import time

from fastapi.testclient import TestClient

from app import main

DS = sys.argv[1] if len(sys.argv) > 1 else "1c2dfd18de"
N = int(sys.argv[2]) if len(sys.argv) > 2 else 30


def timed(c: TestClient, url: str) -> float:
    xs = []
    for _ in range(N):
        t = time.perf_counter()
        r = c.get(url)
        xs.append((time.perf_counter() - t) * 1000)
        assert r.status_code == 200, (url, r.status_code)
    return statistics.median(xs)


def without_stamps() -> None:
    main.app.user_middleware = [m for m in main.app.user_middleware if getattr(m, "kwargs", {}).get("dispatch") is not main.stamp_headers]
    main.app.middleware_stack = None  # (built again on the next request)


with TestClient(main.app) as c:
    tree = c.get(f"/explorer?dataset={DS}").json()
    e = tree["equipments"][0]
    p = e["products"][0]
    rolls = ",".join(r["roll"] for r in p["rolls"][:3])
    big = f"/equipments/{e['equip']}/fp-run?dataset={DS}&product={p['product']}&rolls={rolls}"
    light = "/datasets"
    c.get(big)  # (made once — both measure the answer, not the first computation)
    assert "X-Anda-Boot" in c.get(light).headers
    on = (timed(c, light), timed(c, big))
    without_stamps()
    assert "X-Anda-Boot" not in c.get(light).headers
    off = (timed(c, light), timed(c, big))
print(f"dataset {DS} · median of {N}")
print(f"light /datasets            without {off[0]:.2f} ms · with {on[0]:.2f} ms · +{on[0] - off[0]:.2f}")
print(f"large fp-run (3 rolls)     without {off[1]:.2f} ms · with {on[1]:.2f} ms · +{on[1] - off[1]:.2f}")
