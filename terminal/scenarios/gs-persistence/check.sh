check() {
  case "$1" in
    rogue-user) expect rogue-user "To'g'ri — bu foydalanuvchi root huquqiga ega yashirin hisob." "Bu emas. awk -F: '\$3==0' bilan UID 0 ni qidiring." ;;
    cron-script)
      a=$(norm "$A"); a="${a#*snapshot}"; a="/${a#/}"
      [ "$a" = "$(norm "$(ans cron-script)")" ] && ok "To'g'ri — bu skript har 5 daqiqada ishga tushadi." || fail "Yo'l mos emas. snapshot/etc/cron.d fayllarini o'qing." ;;
    c2-ip) expect c2-ip "To'g'ri — boshqaruv serveri manzili aniqlandi." ;;
    quarantine)
      R="$H/case/snapshot"; s=$(ans cron-script); n=$(basename "$s")
      [ -e "$R$s" ] && fail "Skript hali asl joyida turibdi."
      [ -f "$H/quarantine/$n" ] || fail "~/quarantine/$n topilmadi — skriptni o'chirmang, ko'chiring (mv)."
      [ -e "$R/etc/cron.d/$(ans cron-file)" ] && fail "Shubhali cron fayli hali o'chirilmagan."
      for f in logrotate php backup; do [ -f "$R/etc/cron.d/$f" ] || fail "Oddiy cron fayli ($f) ham o'chirilgan — muhitni qayta boshlang."; done
      ok "Orqa eshik zararsizlantirildi, dalil karantinda saqlandi." ;;
  esac
}
