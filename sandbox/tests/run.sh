#!/bin/bash
# Usage: bash sandbox/tests/run.sh <quest-id>
# Proves a quest's checks: every check FAILS on a fresh machine and PASSES after the scripted solution.
set -u
Q=${1:?quest id}
HERE=$(cd "$(dirname "$0")/.." && pwd)
IMG=dq-sandbox:dev
NAME=dq-test-$Q-$$
docker build -q -t "$IMG" "$HERE" >/dev/null || { echo "FAIL $Q: image build failed"; exit 1; }
docker run -d --name "$NAME" --hostname linux-town --network none --memory 1g --pids-limit 256 "$IMG" >/dev/null || exit 1
trap 'docker rm -f "$NAME" >/dev/null 2>&1' EXIT
for _ in $(seq 1 30); do docker exec "$NAME" test -f /var/lib/dq/world-ready && break; sleep 0.5; done
docker exec "$NAME" test -f /var/lib/dq/world-ready || { echo "FAIL $Q: world-ready marker missing"; exit 1; }
docker exec "$NAME" getent hosts linux-town >/dev/null || { echo "FAIL $Q: hostname linux-town does not resolve (sudo will warn)"; exit 1; }
docker exec "$NAME" bash "/opt/quest/$Q/setup.sh" || { echo "FAIL $Q: setup.sh failed"; exit 1; }
checks=$(docker exec "$NAME" bash -c "ls /opt/quest/$Q/checks/*.sh") || { echo "FAIL $Q: no checks"; exit 1; }
total=0 freshfail=0 solvedpass=0
for c in $checks; do total=$((total+1)); docker exec "$NAME" bash "$c" >/dev/null 2>&1 || freshfail=$((freshfail+1)); done
docker exec -i "$NAME" bash < "$HERE/tests/$Q.solve.sh" >/dev/null 2>&1
for c in $checks; do
  if docker exec "$NAME" bash "$c" >/dev/null 2>&1; then solvedpass=$((solvedpass+1)); else echo "  still failing after solve: $c"; fi
done
if (( freshfail == total && solvedpass == total )); then
  echo "PASS $Q: $freshfail/$total fail fresh, $solvedpass/$total pass solved"
else
  echo "FAIL $Q: $freshfail/$total fail fresh, $solvedpass/$total pass solved"; exit 1
fi
