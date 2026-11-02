#!/usr/bin/env sh
# R2R Bar Shape Analyzer — macOS / Linux launcher.
#   ./run.sh              → http://127.0.0.1:8000 (this PC only)
#   ./run.sh 8080         → port 8080
#   ./run.sh 8080 0.0.0.0 → other PCs on the network may connect
set -e
cd "$(dirname "$0")"
export PYTHONUTF8=1  # UTF-8 for text I/O whatever the OS locale
PORT="${1:-${R2R_PORT:-8000}}"
HOST="${2:-${R2R_HOST:-127.0.0.1}}"

if ! command -v uv >/dev/null 2>&1; then
  echo "[오류] uv 가 없습니다. 설치: curl -LsSf https://astral.sh/uv/install.sh | sh  (설치 후 터미널을 다시 여세요)"
  exit 1
fi
if [ ! -f frontend/dist/index.html ]; then
  echo "[주의] frontend/dist 가 없습니다 — 화면 없이 API 만 뜹니다. 릴리스 묶음(zip)을 쓰거나 frontend 에서 npm run build 하세요."
fi

cd backend
echo "의존성 확인 (uv sync) …"
uv sync --frozen --no-dev --inexact
if [ -f app/serve.py ]; then
  exec uv run --no-sync python -m app.serve --host "$HOST" --port "$PORT"
else  # older versions (≤ v0.3.1) have no app.serve
  echo "열 주소: http://$HOST:$PORT"
  exec uv run --no-sync uvicorn app.web:app --host "$HOST" --port "$PORT"
fi
