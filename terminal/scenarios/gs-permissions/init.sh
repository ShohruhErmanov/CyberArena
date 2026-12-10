mkdir -p "$H/srv/app/config" "$H/srv/app/js" "$H/srv/app/views" "$H/srv/bin" "$H/srv/docs"
printf 'DB_HOST=db.internal\nDB_USER=app\nDB_PASSWORD=<sintetik-parol-namuna>\nSESSION_SECRET=<sintetik-qiymat>\n' > "$H/srv/app/config/.env"
chmod 644 "$H/srv/app/config/.env"
for f in main.js cart.js utils.js analytics.js; do printf '// %s\nexport function init() { return true; }\n' "$f" > "$H/srv/app/js/$f"; done
for f in index.html login.html orders.html; do printf '<h1>%s</h1>\n' "$f" > "$H/srv/app/views/$f"; done
printf 'Ilovani ishga tushirish: bin/start.sh\nKalitlarni hech qachon kodga yozmang!\n' > "$H/srv/docs/README.md"
leak="legacy_$(token | tr 'A-Z' 'a-z').js"
printf '// eski integratsiya (o'"'"'chirilishi kerak edi)\nconst API_KEY="CA-DEMO-%s"; // sintetik kalit\n' "$(token)" > "$H/srv/app/js/$leak"
save secret-file "$leak"
scripts=(start.sh backup.sh rotate_logs.sh deploy.sh healthcheck.sh cleanup.sh)
for s in "${scripts[@]}"; do printf '#!/bin/sh\necho "%s ishga tushdi (o'"'"'quv namunasi)"\n' "$s" > "$H/srv/bin/$s"; chmod 755 "$H/srv/bin/$s"; done
ww=$(pick "${scripts[@]}"); chmod 777 "$H/srv/bin/$ww"
save world-writable "$ww"
