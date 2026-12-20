# The player's real Linux machine in Linux Town. One container per player.
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive TZ=Asia/Dhaka LANG=C.UTF-8
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      sudo procps sysstat psmisc lsof rsyslog logrotate tzdata \
      vim-tiny nano less iproute2 util-linux \
 && rm -rf /var/lib/apt/lists/* \
 && sed -i 's/^module(load="imklog"/#&/' /etc/rsyslog.conf \
 && (userdel -r ubuntu 2>/dev/null || true) \
 && useradd -m -s /bin/bash -c "Town Keeper" -G sudo player \
 && echo 'player:player' | chpasswd
COPY lib/ /opt/lib/
COPY world/ /opt/world/
COPY quests/ /opt/quest/
COPY entrypoint.sh /opt/entrypoint.sh
RUN chmod -R go-rwx /opt/lib /opt/world /opt/quest && chmod 755 /opt/entrypoint.sh
ENTRYPOINT ["/opt/entrypoint.sh"]
