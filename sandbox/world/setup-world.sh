#!/bin/bash
# Linux Town as it was found: an intruder left traces last night. Idempotent; runs once per machine.
set -u
write_old_authlog() {
  # The file covers yesterday evening (d0) until this morning's rotation (d).
  local d0 d h=linux-town ips=(198.51.100.23) i t u users=(admin test oracle ubuntu postgres git)
  d0=$(date -d yesterday '+%b %e'); d=$(date '+%b %e')
  {
    echo "$d0 21:02:11 $h sshd[1201]: Accepted publickey for player from 10.0.0.12 port 50122 ssh2: ED25519 SHA256:q2N0bW9yZV9zZWNyZXRz"
    echo "$d0 21:02:11 $h sshd[1201]: pam_unix(sshd:session): session opened for user player(uid=1000) by player(uid=0)"
    echo "$d0 21:17:01 $h CRON[1288]: pam_unix(cron:session): session opened for user root(uid=0) by root(uid=0)"
    echo "$d0 23:40:52 $h sshd[1201]: pam_unix(sshd:session): session closed for user player"
    for i in $(seq 0 79); do
      u=${users[i % 6]}
      t=$(printf '01:%02d:%02d' $((i / 4 + 3)) $(((i * 13) % 60)))
      echo "$d $t $h sshd[$((1500 + i))]: Failed password for invalid user $u from ${ips[0]} port $((40000 + i * 37)) ssh2"
    done
    for i in $(seq 0 34); do
      t=$(printf '02:%02d:%02d' $((i / 3 + 1)) $(((i * 17) % 60)))
      if (( i % 3 == 0 )); then u="root"; else u="svc-backup"; fi
      echo "$d $t $h sshd[$((2100 + i))]: Failed password for $u from 203.0.113.66 port $((51000 + i * 23)) ssh2"
    done
    echo "$d 02:14:07 $h sshd[2231]: Accepted password for svc-backup from 203.0.113.66 port 51877 ssh2"
    echo "$d 02:14:07 $h sshd[2231]: pam_unix(sshd:session): session opened for user svc-backup(uid=1337) by svc-backup(uid=0)"
    echo "$d 02:15:30 $h sudo: svc-backup : TTY=pts/1 ; PWD=/home/svc-backup ; USER=root ; COMMAND=/usr/bin/cp /bin/bash /var/tmp/.cache/.sh"
    echo "$d 02:15:41 $h sudo: svc-backup : TTY=pts/1 ; PWD=/home/svc-backup ; USER=root ; COMMAND=/usr/bin/chmod 4755 /var/tmp/.cache/.sh"
    echo "$d 02:16:02 $h sudo: svc-backup : TTY=pts/1 ; PWD=/home/svc-backup ; USER=root ; COMMAND=/usr/bin/cp /usr/bin/yes /usr/lib/.k/kworker-upd"
    echo "$d 02:16:20 $h sudo: svc-backup : TTY=pts/1 ; PWD=/home/svc-backup ; USER=root ; COMMAND=/usr/bin/cp /usr/bin/perl /usr/lib/.k/cityd-cache"
    echo "$d 02:31:44 $h sshd[2231]: pam_unix(sshd:session): session closed for user svc-backup"
  } > /var/log/auth.log.1
  chown syslog:adm /var/log/auth.log.1 2>/dev/null; chmod 640 /var/log/auth.log.1
}
setup_world() {

  # The account nobody hired. Weak password, hidden full-root sudo rule.
  useradd -m -s /bin/bash -u 1337 -c "backup service" svc-backup
  echo 'svc-backup:Summer2024!' | chpasswd
  echo 'svc-backup ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/zz-svc
  chmod 440 /etc/sudoers.d/zz-svc

  # The app ops will need to restart.
  mkdir -p /var/log/citylights; chmod 755 /var/log/citylights
  cat > /usr/local/bin/citylights-restart <<'EOF'
#!/bin/bash
[ "$EUID" -eq 0 ] || { echo "citylights-restart: must run as root" >&2; exit 1; }
echo "$(date '+%F %T') restarted by ${SUDO_USER:-root}" >> /var/log/citylights/restart.log
echo "citylights: restarted"
EOF
  chmod 755 /usr/local/bin/citylights-restart
  local i
  for i in $(seq 1 200); do echo "$(date '+%F') 0$((i % 10)):$((10 + i % 50)):00 INFO request served path=/lights/$i ms=$((RANDOM % 90))"; done > /var/log/citylights/app.log

  # What the intruder left behind last night.
  mkdir -p /var/tmp/.cache /usr/lib/.k
  cp /bin/bash /var/tmp/.cache/.sh; chmod 4755 /var/tmp/.cache/.sh
  cp /usr/bin/yes  /usr/lib/.k/kworker-upd
  cp /usr/bin/perl /usr/lib/.k/cityd-cache
  write_old_authlog

}
id svc-backup >/dev/null 2>&1 || setup_world
mkdir -p /var/lib/dq && touch /var/lib/dq/world-ready
