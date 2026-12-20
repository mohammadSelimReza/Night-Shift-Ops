#!/bin/bash
# chen: UID 1500, Chen Wei, in ops, home + bash
source /opt/lib/checks.sh
uid_is chen 1500 && gecos_starts chen "Chen Wei" && in_group chen ops && home_shell_ok chen
