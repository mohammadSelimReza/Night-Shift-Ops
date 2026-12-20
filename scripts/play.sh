#!/bin/bash
# One command: build what's missing, start the game on 127.0.0.1:7200 and open it.
set -e
cd "$(dirname "$0")/.."
PORT=${PORT:-7200}
URL="http://localhost:$PORT"

docker image inspect dq-sandbox:dev >/dev/null 2>&1 || npm run -s sandbox:build
npm run -s build
(sleep 3; explorer.exe "$URL" 2>/dev/null || xdg-open "$URL" 2>/dev/null || true) &
echo "Opening $URL  (Ctrl+C to stop)"
PORT=$PORT exec npx tsx server/index.ts
