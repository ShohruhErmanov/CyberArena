check() {
  case "$1" in
    hidden-note) expect hidden-note "Kod to'g'ri — yashirin fayllarni 'ls -a' bilan topdingiz." ;;
    count-errors) expect count-errors "To'g'ri, 500 xatolari soni mos." "Son mos emas. Masalan: grep -c ' 500 ' fayl" ;;
    largest-file) expect largest-file "To'g'ri, eng katta fayl topildi." ;;
  esac
}
