#!/bin/bash
# Build/refresh DevOps Quest on the server. Safe to re-run; touches only dq-* containers and images.
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
docker build -q -t dq-sandbox:dev sandbox
docker compose -f deploy/docker-compose.yml up -d --build
for _ in $(seq 1 30); do curl -fs "http://127.0.0.1:${DQ_PORT:-7200}/api/health" >/dev/null && { echo "dq-server healthy"; exit 0; }; sleep 1; done
echo "dq-server did not become healthy"; docker logs --tail 30 dq-server; exit 1
