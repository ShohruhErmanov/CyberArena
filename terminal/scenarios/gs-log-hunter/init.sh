atk=$(rip); decoy=$(rip); while [ "$decoy" = "$atk" ]; do decoy=$(rip); done
victim=$(pick deploy malika.r jasur.k admin_ops)
nfail=$(rnd 38 75)
save attacker-ip "$atk"; save failed-count "$nfail"; save victim-user "$victim"
awk -v atk="$atk" -v decoy="$decoy" -v victim="$victim" -v nfail="$nfail" -v seed="$RANDOM" '
BEGIN {
  srand(seed); t = 3600 * 1 + 600; pid = 2100
  split("malika.r jasur.k deploy admin_ops backup nodira.t", users, " ")
  split("root admin test oracle ubuntu deploy guest postgres", guess, " ")
  for (i = 0; i < 40; i++) { emit(sprintf("Accepted password for %s from 10.0.4.%d port %d ssh2", users[int(rand()*6)+1], int(rand()*200)+10, 40000+int(rand()*20000))) }
  for (i = 0; i < 5; i++) { emit(sprintf("Failed password for %s from %s port %d ssh2", guess[int(rand()*8)+1], decoy, 40000+int(rand()*20000))) }
  t = 3600 * 2 + 30 * 60
  for (i = 0; i < nfail; i++) {
    u = guess[int(rand()*8)+1]
    if (rand() < 0.3) emit(sprintf("Failed password for invalid user %s from %s port %d ssh2", u, atk, 40000+int(rand()*20000)))
    else emit(sprintf("Failed password for %s from %s port %d ssh2", (rand() < 0.5 ? victim : u), atk, 40000+int(rand()*20000)))
  }
  emit(sprintf("Accepted password for %s from %s port %d ssh2", victim, atk, 40000+int(rand()*20000)))
  t = 3600 * 8
  for (i = 0; i < 30; i++) { emit(sprintf("Accepted password for %s from 10.0.4.%d port %d ssh2", users[int(rand()*6)+1], int(rand()*200)+10, 40000+int(rand()*20000))) }
}
function emit(msg) { t += int(rand()*40)+3; pid++; printf "Dec  7 %02d:%02d:%02d web01 sshd[%d]: %s\n", int(t/3600)%24, int(t/60)%60, t%60, pid, msg }
' > "$H/logs/auth.log"
