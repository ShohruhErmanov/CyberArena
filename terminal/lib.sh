# Umumiy yordamchilar (faqat root: ca-init / ca-check).
token() { head -c 4 /dev/urandom | od -An -tx1 | tr -d ' \n' | tr 'a-f' 'A-F'; }
pick() { shuf -n1 -e "$@"; }
rnd() { shuf -i "$1-$2" -n1; }
rip() { echo "203.0.113.$(rnd 10 250)"; }
save() { printf '%s' "$2" > "$ANS/$1"; }
ans() { cat "$ANS/$1" 2>/dev/null; }
norm() { printf '%s' "$1" | tr -d '\r' | sed -e 's/^[[:space:]"'"'"']*//' -e 's/[[:space:]"'"'"']*$//' | tr 'A-Z' 'a-z'; }
ok() { echo "$1"; exit 0; }
fail() { echo "$1"; exit 1; }
# Javobni saqlangan qiymat bilan solishtirish (katta-kichik harf farqsiz).
expect() {
  local okm="${2:-}" failm="${3:-}"
  [ -n "$okm" ] || okm="Javob qabul qilindi."
  [ -n "$failm" ] || failm="Javob mos kelmadi, terminalda qayta tekshiring."
  if [ "$(norm "$A")" = "$(norm "$(ans "$1")")" ]; then ok "$okm"; else fail "$failm"; fi
}
