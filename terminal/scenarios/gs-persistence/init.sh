R="$H/case/snapshot"
mkdir -p "$R/etc/cron.d" "$R/home/deploy/.ssh" "$R/var/log" "$H/quarantine"
rogue=$(pick sysupdate backupd kworker-svc netcfg dbus-helper)
save rogue-user "$rogue"
{
  echo "root:x:0:0:root:/root:/bin/bash"
  echo "daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin"
  echo "www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin"
  echo "deploy:x:1001:1001:Deploy:/home/deploy:/bin/bash"
  echo "malika.r:x:1002:1002:Malika R:/home/malika.r:/bin/bash"
  echo "$rogue:x:0:0::/var/lib/$rogue:/bin/bash"
  echo "postgres:x:110:115:PostgreSQL:/var/lib/postgresql:/bin/bash"
} > "$R/etc/passwd"
dir=$(pick /var/tmp/.cache /dev/shm/.x11 /usr/lib/.fonts /var/lib/.udev)
name=$(pick update-check.sh fontcache.sh sys-health.sh)
c2=$(rip)
save cron-script "$dir/$name"; save c2-ip "$c2"
mkdir -p "$R$dir"
cat > "$R$dir/$name" <<S2
#!/bin/sh
# SIMULYATSIYA — o'quv namunasi. Bu fayl hech narsa bajarmaydi.
# Haqiqiy hujumda bu yerda boshqaruv serveriga ulanish bo'lardi:
#   beacon -> $c2:4444  (sintetik manzil)
echo "beacon $c2" > /dev/null
S2
cronf=$(pick 0hourly-sync php-sessionclean-x systemd-tmp)
save cron-file "$cronf"
printf '# Kunlik log rotatsiyasi\n25 6 * * * root test -x /usr/sbin/logrotate && /usr/sbin/logrotate /etc/logrotate.conf\n' > "$R/etc/cron.d/logrotate"
printf '# PHP sessiyalarini tozalash\n09,39 * * * * root /usr/lib/php/sessionclean\n' > "$R/etc/cron.d/php"
printf '# Zaxira nusxa\n0 2 * * * deploy /home/deploy/backup.sh\n' > "$R/etc/cron.d/backup"
printf '*/5 * * * * root %s >/dev/null 2>&1\n' "$dir/$name" > "$R/etc/cron.d/$cronf"
printf 'ssh-ed25519 AAAAC3NzaDemoKeyDeploy deploy@laptop\nssh-ed25519 AAAAC3NzaDemoKeyGhost%s ghost@%s\n' "$(token)" "$c2" > "$R/home/deploy/.ssh/authorized_keys"
printf 'Dec  7 03:02:11 web01 useradd[4410]: new user: name=%s, UID=0\n' "$rogue" > "$R/var/log/auth.log.1"
