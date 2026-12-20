# Reference solution for the Town Hall quest (runs as root inside the sandbox).
groupadd devs
groupadd -g 2000 ops
useradd -m -s /bin/bash -G devs aria
useradd -m -s /bin/bash -G devs bram
useradd -m -s /bin/bash -u 1500 -c "Chen Wei" -G ops chen
for u in aria bram chen; do echo "$u:Welcome-2026" | chpasswd; done
