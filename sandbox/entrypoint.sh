#!/bin/bash
# Start syslog, build the world once, then idle. Players attach with `docker exec ... su - player`.
rm -f /run/rsyslogd.pid
rsyslogd >/dev/null 2>&1 || true
[ -f /var/lib/dq/world-ready ] || bash /opt/world/setup-world.sh
exec sleep infinity
