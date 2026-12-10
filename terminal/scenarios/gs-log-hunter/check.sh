check() {
  case "$1" in
    attacker-ip) expect attacker-ip "To'g'ri — bu IP eng ko'p xato urinish qilgan." "Bu IP eng faol emas. Barcha 'Failed password' qatorlaridagi IP'larni sanab ko'ring." ;;
    failed-count) expect failed-count "To'g'ri son." "Son mos emas. Faqat hujumchi IP'sining 'Failed password' qatorlarini sanang." ;;
    victim-user) expect victim-user "To'g'ri — buzilgan hisob aniqlandi." ;;
    blocklist)
      f="$H/blocklist.txt"; [ -f "$f" ] || fail "~/blocklist.txt fayli topilmadi."
      grep -qxF "$(ans attacker-ip)" <(tr -d '\r' < "$f" | sed 's/[[:space:]]*$//') && ok "Bloklash ro'yxati tayyor." || fail "Faylda hujumchi IP manzili alohida qatorda yo'q." ;;
  esac
}
