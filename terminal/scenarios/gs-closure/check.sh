check() {
  case "$1" in
    tampered-binary) expect tampered-binary "To'g'ri — bu fayl asl nusxadan farq qiladi (rootkit belgisi)." "Bu fayl emas. cd ~/evidence/bin && sha256sum -c ../known_good.sha256" ;;
    exfil-code) expect exfil-code "To'g'ri — chiqarib yuborilmoqchi bo'lgan ma'lumot aniqlandi." ;;
    final-report)
      f="$H/report.txt"; [ -f "$f" ] || fail "~/report.txt topilmadi."
      t=$(tr -d '\r' < "$f" | tr 'A-Z' 'a-z'); miss=()
      grep -qF "$(ans atk)" <<<"$t" || miss+=("hujumchi IP")
      grep -qF "$(norm "$(ans victim)")" <<<"$t" || miss+=("buzilgan hisob")
      grep -qF "$(norm "$(ans rogue)")" <<<"$t" || miss+=("yashirin root hisob")
      grep -qF "$(norm "$(ans tampered-binary)")" <<<"$t" || miss+=("o'zgartirilgan fayl")
      grep -q "tavsiya" <<<"$t" || miss+=("Tavsiyalar bo'limi")
      [ "$(grep -c '[^[:space:]]' "$f")" -ge 8 ] || miss+=("kamida 8 qator")
      [ ${#miss[@]} -eq 0 ] && ok "Hisobot to'liq — hodisa yopildi!" || fail "Hisobotda yetishmaydi: $(IFS=', '; echo "${miss[*]}")" ;;
  esac
}
