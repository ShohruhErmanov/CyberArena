export PS1='\[\e[1;32m\]analyst@ghost-lab\[\e[0m\]:\[\e[1;34m\]\w\[\e[0m\]\$ '
alias ll='ls -la --color=auto'
alias ls='ls --color=auto'
alias grep='grep --color=auto'
cat ~/MISSION.txt 2>/dev/null
echo
echo "Yordam: 'cat ~/MISSION.txt' — topshiriq, 'help-ca' — foydali buyruqlar."
help-ca() {
  cat <<'H'
  ls -la            fayllar ro'yxati (yashirinlari bilan)
  cd <papka>        papkaga o'tish;  pwd — hozirgi joy
  cat / less        faylni o'qish
  grep -r "matn" .  matn qidirish;  grep -c — sonini sanash
  wc -l             qatorlar soni
  sort | uniq -c    takrorlarni sanash;  sort -nr — kattadan kichikka
  awk '{print $1}'  ustunni ajratish
  find . -name ..   fayl qidirish;  find . -perm -o+w — hamma yoza oladiganlar
  chmod 600 fayl    ruxsatni o'zgartirish;  stat -c %a fayl — ruxsatni ko'rish
  sha256sum -c      xesh ro'yxatini tekshirish
  base64 -d         Base64 ni ochish
H
}
