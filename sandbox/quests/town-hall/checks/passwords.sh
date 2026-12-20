#!/bin/bash
# passwords: aria, bram, chen have passwords
source /opt/lib/checks.sh
for u in aria bram chen; do has_password $u || exit 1; done
