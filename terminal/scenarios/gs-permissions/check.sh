check() {
  case "$1" in
    secret-file)
      [ "$(norm "$(basename -- "$A")")" = "$(norm "$(ans secret-file)")" ] && ok "To'g'ri — kalit kod ichida ochiq qolgan." || fail "Bu fayl emas. grep -r yordamida qidiring." ;;
    fix-env)
      f="$H/srv/app/config/.env"; [ -f "$f" ] || fail ".env fayli o'chirilgan — muhitni qayta boshlang."
      m=$(stat -c %a "$f"); [ "$m" = 600 ] && ok "Ruxsat 600 — endi faqat egasi o'qiy oladi." || fail "Hozirgi ruxsat: $m. Kerakli: 600." ;;
    world-writable)
      f="$H/srv/bin/$(ans world-writable)"; [ -f "$f" ] || fail "Skript o'chirilgan — faqat ruxsatni olib tashlash kerak edi. Muhitni qayta boshlang."
      left=$(find "$H/srv" -type f -perm -0002 | wc -l)
      [ "$left" -eq 0 ] && ok "Hamma yoza oladigan fayl qolmadi." || fail "Hali $left ta hamma yoza oladigan fayl bor." ;;
  esac
}
