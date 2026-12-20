#!/bin/bash
# aria-bram: home, bash, in devs
source /opt/lib/checks.sh
for u in aria bram; do home_shell_ok $u && in_group $u devs || exit 1; done
