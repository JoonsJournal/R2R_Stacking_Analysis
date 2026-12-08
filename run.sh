#!/usr/bin/env sh
# R2R Bar Shape Analyzer — macOS / Linux launcher (split mode: screen + API on two ports).
#   ./run.sh                    → screen http://127.0.0.1:8010, API 127.0.0.1:8011 (ports.json)
#   ./run.sh 8010 8011          → screen port, API port
#   ./run.sh 8010 8011 0.0.0.0  → other PCs may open the screen (the API stays on 127.0.0.1)
# Environment: R2R_API_HOST=0.0.0.0 opens the API port too; R2R_MODE=single for one port.
set -e
cd "$(dirname "$0")"
echo "프로젝트 폴더: $(pwd)"
export PYTHONUTF8=1  # UTF-8 for text I/O whatever the OS locale
export R2R_ASSUME="${R2R_ASSUME:-1}"  # rc6 (review S7-150 (3)): the what-if window is on as a trial - ASSUME on unless set
WEB_PORT="$1"
API_PORT="$2"
HOST="$3"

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
  exec uv run --no-sync python -m app.serve ${WEB_PORT:+--web-port "$WEB_PORT"} ${API_PORT:+--api-port "$API_PORT"} \
    ${HOST:+--host "$HOST"}
else  # older versions (≤ v0.3.1) have no app.serve
  echo "열 주소: http://${HOST:-127.0.0.1}:${WEB_PORT:-8010}"
  exec uv run --no-sync uvicorn app.web:app --host "${HOST:-127.0.0.1}" --port "${WEB_PORT:-8010}"
fi
