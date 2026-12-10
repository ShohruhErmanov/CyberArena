# CyberArena terminal sandbox: one container per student mission session.
# No network, read-only root, scenario sources and check scripts are root-only.
FROM alpine:3.20
RUN apk add --no-cache bash coreutils grep findutils gawk sed file less nano vim tree jq openssl procps util-linux-misc tini ncurses \
 && adduser -D -u 1000 -s /bin/bash analyst \
 && rm -f /usr/bin/su /bin/su
COPY skel/ /opt/ca/skel/
COPY scenarios/ /opt/ca/scenarios/
COPY lib.sh /opt/ca/lib.sh
COPY bin/ /usr/local/bin/
RUN chmod 700 /opt/ca && chown -R root:root /opt/ca \
 && chmod 755 /usr/local/bin/ca-init /usr/local/bin/ca-check \
 && find / -xdev -perm /6000 -type f -exec chmod a-s {} + 2>/dev/null || true
ENV TERM=xterm-256color LANG=C.UTF-8
WORKDIR /home/analyst
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["sleep", "infinity"]
