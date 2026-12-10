E="$H/evidence"; mkdir -p "$E/bin"
bins=(ls ps netstat ss top sshd login cron curl wget find grep awk sed tar gzip mount passwd sudo bash)
bad=$(pick ps netstat ss sshd login find)
for b in "${bins[@]}"; do printf 'ELF-SIMULATION %s v2.36 (o%squv namunasi)\n' "$b" "'" > "$E/bin/$b"; done
( cd "$E/bin" && sha256sum "${bins[@]}" > ../known_good.sha256 )
printf 'ELF-SIMULATION %s v2.36 (o%squv namunasi)\n# yashirish moduli: 203.0.113.0/24 ulanishlarini ko%srsatma\n' "$bad" "'" "'" > "$E/bin/$bad"
save tampered-binary "$bad"
code="EXF-$(token)"
save exfil-code "$code"
printf 'Eslatma: HR eksportini 03:05 da yuborish.\nEksport kodi: %s\n' "$code" | base64 > "$E/exfil.b64"
atk=$(rip); victim=$(pick deploy malika.r jasur.k admin_ops); rogue=$(pick sysupdate backupd kworker-svc netcfg)
save atk "$atk"; save victim "$victim"; save rogue "$rogue"
{
  for i in $(seq 1 12); do printf 'Dec  7 02:%02d:%02d web01 sshd[%d]: Failed password for root from %s port %d ssh2\n' $((30+i)) $(rnd 0 59) $((3000+i)) "$atk" $(rnd 40000 60000); done
  printf 'Dec  7 02:44:10 web01 sshd[3020]: Accepted password for %s from %s port %d ssh2\n' "$victim" "$atk" $(rnd 40000 60000)
  printf 'Dec  7 08:01:12 web01 sshd[3100]: Accepted password for malika.r from 10.0.4.33 port 51022 ssh2\n'
} > "$E/auth.log"
printf 'root:x:0:0:root:/root:/bin/bash\ndeploy:x:1001:1001::/home/deploy:/bin/bash\n%s:x:0:0::/var/lib/%s:/bin/bash\n' "$rogue" "$rogue" > "$E/passwd"
