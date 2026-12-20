#!/bin/bash
# groups: devs exists, ops has GID 2000
source /opt/lib/checks.sh
getent group devs >/dev/null && gid_is ops 2000
