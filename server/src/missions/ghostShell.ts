// OPERATION: GHOST SHELL — haqiqiy Linux terminalida bajariladigan 5 ta missiya.
// Har bir talaba alohida, tarmoqsiz konteyner oladi; javoblar (IP, kodlar, fayl nomlari) har sessiyada tasodifiy
// yaratiladi va faqat konteyner ichidagi root-only skript bilan tekshiriladi.
import type { MissionDef } from './types.js';

export const GHOST_SHELL_SLUG = 'operation-ghost-shell';
export const GHOST_SHELL_BADGE = 'GHOST_SHELL_HUNTER';

export const GHOST_SHELL = {
  slug: GHOST_SHELL_SLUG,
  title: 'OPERATION: GHOST SHELL',
  tagline: 'Haqiqiy Linux terminalida buzilgan serverni tergov qiling',
  story:
    "SecureTech'ning web01 serveri buzilgan. GUI yo'q, faqat terminal. Siz SOC jamoasining Linux tergovchisisiz: jurnallarni grep va awk bilan tahlil qilasiz, xavfli ruxsatlarni tuzatasiz, yashirin orqa eshikni topib zararsizlantirasiz va yakuniy hisobotni terminalda yozasiz. Har bir missiya uchun sizga alohida, internetdan uzilgan o'quv konteyneri beriladi — bemalol tajriba qiling.",
  badgeKey: GHOST_SHELL_BADGE,
};

const T = (key: string, title: string, instructions: string, outcome: string, explanation: string, extra: { input?: boolean; placeholder?: string; hint?: string } = {}) => ({
  key, type: 'terminal' as const, title, instructions, outcome, explanation, input: extra.input ?? true, placeholder: extra.placeholder, hint: extra.hint,
});

export const GHOST_SHELL_MISSIONS: MissionDef[] = [
  {
    slug: 'gs-orientation',
    order: 1,
    title: 'TERMINALGA KIRISH — Birinchi qadam',
    difficulty: 'EASY',
    category: 'Linux asoslari',
    estimatedMin: 15,
    xpReward: 120,
    terminalScenario: 'gs-orientation',
    story: "Tergov web01 serverining nusxasidan boshlanadi. Avval terminalda erkin harakat qilishni o'rganing.",
    briefing:
      "Terminalni ishga tushiring — sizda ~/case papkasi bor. Topshiriq matni terminalda ham ko'rinadi (cat ~/MISSION.txt).\n\nAsosiy buyruqlar: ls -la (fayllar, yashirinlari bilan), cd (papkaga o'tish), cat (o'qish), grep (qidirish), wc -l (qatorlarni sanash), ls -lS (hajm bo'yicha saralash).",
    objectives: ['Terminalda papkalar bo\'ylab harakatlanish', 'Yashirin fayllarni topish', 'grep va ls bilan ma\'lumotni sanash'],
    stages: [
      {
        key: 'explore',
        title: 'Atrofni o\'rganish',
        intro: "Linuxda nuqta bilan boshlanadigan fayllar yashirin bo'ladi.",
        tasks: [
          {
            key: 'ls-flag', type: 'mcq', title: 'Yashirin fayllar', instructions: 'Qaysi buyruq yashirin fayllarni ham ko\'rsatadi?', outcome: 'ls parametrlarini bilish.',
            choices: [{ id: 'a', label: 'ls -a' }, { id: 'b', label: 'ls -h' }, { id: 'c', label: 'ls -r' }, { id: 'd', label: 'cat -a' }], correct: ['a'],
            explanation: "-a (all) nuqta bilan boshlanadigan fayllarni ham ko'rsatadi. -la — batafsil ro'yxat bilan.",
          },
          T('hidden-note', 'Yashirin eslatma', "~/case ichidagi yashirin faylni toping va undagi tergov kodini (GS-...) kiriting.", 'Yashirin fayllarni topish va o\'qish.', "ls -la ~/case yashirin .secret_note faylini ko'rsatadi, cat bilan o'qiladi.", { placeholder: 'GS-XXXXXXXX' }),
        ],
      },
      {
        key: 'count',
        title: 'Ma\'lumotni sanash',
        intro: 'Endi jurnal va fayllardan aniq raqamlarni chiqaring.',
        tasks: [
          T('count-errors', "HTTP 500 xatolari", "~/case/logs/web.log faylida nechta HTTP 500 javobi bor? Sonni kiriting.", 'grep -c bilan sanash.', "grep -c ' 500 ' web.log faqat 500 status kodli qatorlarni sanaydi.", { placeholder: 'masalan: 17', hint: "Status kodi qatorda bo'sh joylar orasida turadi: ' 500 '" }),
          T('largest-file', 'Eng katta fayl', "~/case/uploads ichidagi eng katta fayl nomini kiriting.", 'Fayllarni hajm bo\'yicha saralash.', "ls -lS fayllarni kattadan kichikka saralaydi; ls -lhS — o'qish uchun qulay hajm bilan.", { placeholder: 'fayl_nomi.kengaytma' }),
        ],
      },
    ],
    hints: [
      "Terminal ochilganda 'cat ~/MISSION.txt' va 'help-ca' buyruqlarini sinab ko'ring.",
      "Yashirin faylni ko'rish: ls -la ~/case. O'qish: cat ~/case/<fayl>.",
      "Sanash uchun: grep -c ' 500 ' ~/case/logs/web.log. Eng katta fayl: ls -lS ~/case/uploads | head",
    ],
    discoveries: [
      { key: 'gs1-web', title: "web01'da 500 xatolari ko'paygan", detail: 'Tunda veb-ilova ko\'p xato qaytargan — hujum belgisi bo\'lishi mumkin.' },
      { key: 'gs1-upload', title: 'Yuklamalarda katta shubhali fayl', detail: 'uploads papkasida odatdagidan katta fayl bor.' },
    ],
  },
  {
    slug: 'gs-log-hunter',
    order: 2,
    title: 'LOG HUNTER — SSH hujumini kuzatish',
    difficulty: 'EASY',
    category: 'SOC / jurnal tahlili',
    estimatedMin: 20,
    xpReward: 180,
    terminalScenario: 'gs-log-hunter',
    story: "~/logs/auth.log faylida yuzlab SSH yozuvlari. Ularning orasida parol taxmin qilish hujumi yashiringan.",
    briefing:
      "Har bir talabaning jurnali boshqacha — hujumchi IP manzili ham, buzilgan hisob ham sizning muhitingizga xos.\n\nQuvur (pipe) bilan ishlang: grep 'Failed password' auth.log | awk '{print $(NF-3)}' | sort | uniq -c | sort -nr | head",
    objectives: ['grep, awk, sort, uniq quvurlarini qurish', 'Brute-force hujumini aniqlash', 'Bloklash ro\'yxatini yaratish'],
    stages: [
      {
        key: 'attacker',
        title: 'Hujumchini aniqlash',
        intro: "Muvaffaqiyatsiz urinishlar ko'p bo'lgan IP — birinchi gumondor.",
        tasks: [
          {
            key: 'uniq-sort', type: 'mcq', title: 'Nega sort kerak?', instructions: 'Nega "uniq -c" dan oldin "sort" ishlatiladi?', outcome: 'Quvur mantiqini tushunish.',
            choices: [
              { id: 'a', label: 'uniq faqat ketma-ket turgan bir xil qatorlarni birlashtiradi' },
              { id: 'b', label: 'sort qatorlarni shifrlaydi' },
              { id: 'c', label: "uniq faqat raqamlar bilan ishlaydi" },
              { id: 'd', label: 'sort faylni o\'chiradi' },
            ],
            correct: ['a'],
            explanation: 'uniq qo\'shni takrorlarni sanaydi, shuning uchun avval sort bilan bir xil qiymatlarni yonma-yon qo\'yish kerak.',
          },
          T('attacker-ip', 'Hujumchi IP manzili', 'Eng ko\'p "Failed password" urinishi qilgan IP manzilni kiriting.', 'Jurnaldan eng faol manbani topish.', "awk '{print $(NF-3)}' har qatordan IP ustunini ajratadi, sort | uniq -c | sort -nr esa ularni sanab saralaydi.", { placeholder: '203.0.113.x' }),
          T('failed-count', 'Urinishlar soni', 'Shu IP manzildan nechta muvaffaqiyatsiz urinish bo\'lgan?', 'Hujum hajmini baholash.', "grep 'Failed password' auth.log | grep -c <IP> — aniq son.", { placeholder: 'son' }),
        ],
      },
      {
        key: 'impact',
        title: 'Ta\'sir va himoya',
        intro: 'Hujum muvaffaqiyatli tugaganmi? Bo\'lsa — qaysi hisob?',
        tasks: [
          T('victim-user', 'Buzilgan hisob', 'Hujumchi IP manzilidan muvaffaqiyatli kirilgan ("Accepted password") hisob nomini kiriting.', 'Buzilgan hisobni aniqlash.', 'Hujumchi IP bilan "Accepted" qatori — parol topilganining isboti. Bu hisob paroli darhol almashtirilishi kerak.', { placeholder: 'foydalanuvchi' }),
          T('blocklist', 'Bloklash ro\'yxati', "~/blocklist.txt faylini yarating va unga hujumchi IP manzilini alohida qatorda yozing. So'ng \"Tekshirish\"ni bosing.", 'Himoya chorasini qo\'llash.', "Haqiqiy tizimda bu ro'yxat firewall (masalan, nftables) yoki fail2ban'ga beriladi.", { input: false, hint: 'echo 203.0.113.x > ~/blocklist.txt' }),
        ],
      },
    ],
    hints: [
      "Faqat muvaffaqiyatsiz urinishlar: grep 'Failed password' ~/logs/auth.log",
      "IP ustunini ajratish: awk '{print $(NF-3)}' — oxiridan 4-ustun.",
      "Muvaffaqiyatli kirishlar: grep 'Accepted' ~/logs/auth.log | grep <IP>",
    ],
    discoveries: [
      { key: 'gs2-bruteforce', title: 'SSH brute-force hujumi', detail: "Bitta tashqi IP o'nlab parollarni sinab, oxiri bitta hisobga kirgan." },
      { key: 'gs2-account', title: 'Buzilgan SSH hisobi', detail: "Hujumchi oddiy xodim hisobi orqali serverga kirgan." },
    ],
  },
  {
    slug: 'gs-permissions',
    order: 3,
    title: 'PERMISSION LEAK — Ochiq qolgan sirlar',
    difficulty: 'MEDIUM',
    category: 'Linux xavfsizligi',
    estimatedMin: 20,
    xpReward: 220,
    terminalScenario: 'gs-permissions',
    story: "Hujumchi serverga kirgach, sirlarni qayerdan olgan? ~/srv ilovasida ochiq kalitlar va xavfli ruxsatlar bor.",
    briefing:
      "Endi siz himoyachisiz: faqat topish emas, tuzatish ham kerak. Tuzatish vazifalarida javob kiritilmaydi — muhitni o'zgartiring va \"Tekshirish\" tugmasini bosing, server konteyner holatini o'zi tekshiradi.\n\nFoydali: grep -rl, stat -c '%a %n', chmod, find -perm.",
    objectives: ['Kod ichidagi ochiq kalitlarni topish', 'Fayl ruxsatlarini (chmod) tushunish va tuzatish', 'Hamma yoza oladigan fayllarni topish'],
    stages: [
      {
        key: 'find',
        title: 'Sirlarni topish',
        intro: 'Kalit kodga yozilsa, kodni ko\'rgan har kim uni oladi.',
        tasks: [
          {
            key: 'perm-600', type: 'mcq', title: 'chmod 600', instructions: '"chmod 600 fayl" nimani anglatadi?', outcome: 'Raqamli ruxsatlarni o\'qish.',
            choices: [
              { id: 'a', label: 'Egasi o\'qiy va yoza oladi, boshqalar hech narsa qila olmaydi' },
              { id: 'b', label: 'Hamma o\'qiy oladi' },
              { id: 'c', label: 'Faqat bajarish mumkin' },
              { id: 'd', label: 'Fayl o\'chiriladi' },
            ],
            correct: ['a'],
            explanation: '6 = o\'qish(4)+yozish(2) egasi uchun, 0 = guruh va boshqalar uchun hech narsa.',
          },
          T('secret-file', 'Ochiq API kaliti', '~/srv ichida "API_KEY=" yozilgan fayl nomini kiriting.', 'Kod ichidagi sirlarni qidirish.', "grep -rl 'API_KEY=' ~/srv — kalit yozilgan barcha fayllar ro'yxati. Kalitlar maxfiy saqlash joyida (secret manager) turishi kerak.", { placeholder: 'fayl.js' }),
        ],
      },
      {
        key: 'fix',
        title: 'Tuzatish',
        intro: 'Endi muhitni xavfsiz holatga keltiring.',
        tasks: [
          T('fix-env', '.env ruxsati', '~/srv/app/config/.env faylining ruxsatini 600 qiling, so\'ng "Tekshirish"ni bosing.', 'chmod bilan ruxsatni cheklash.', "chmod 600 .env — endi parollarni faqat ilova egasi o'qiy oladi.", { input: false }),
          T('world-writable', 'Hamma yoza oladigan skript', "~/srv/bin ichida hamma yoza oladigan (o+w) skriptni toping va bu ruxsatni olib tashlang. Faylni o'chirmang!", 'find -perm bilan xavfli ruxsatlarni topish.', "Hamma yoza oladigan skriptga hujumchi o'z kodini qo'shib, keyingi ishga tushishda bajartirishi mumkin. find ~/srv -perm -o+w, so'ng chmod o-w.", { input: false }),
        ],
      },
    ],
    hints: [
      "Matn bo'yicha rekursiv qidiruv: grep -rl 'API_KEY=' ~/srv",
      "Ruxsatni ko'rish: stat -c '%a %n' ~/srv/app/config/.env. O'zgartirish: chmod 600 <fayl>",
      "Hamma yoza oladigan fayllar: find ~/srv -type f -perm -o+w. Tuzatish: chmod o-w <fayl>",
    ],
    discoveries: [
      { key: 'gs3-key', title: 'Kod ichida qolgan API kaliti', detail: 'Eski JS faylda kalit ochiq yozilgan — hujumchi uni ishlatgan bo\'lishi mumkin.' },
      { key: 'gs3-perms', title: 'Xavfli fayl ruxsatlari tuzatildi', detail: '.env 600 qilindi, hamma yoza oladigan skript yopildi.' },
    ],
  },
  {
    slug: 'gs-persistence',
    order: 4,
    title: 'PERSISTENCE HUNT — Orqa eshikni topish',
    difficulty: 'MEDIUM',
    category: 'Tahdid ovchiligi',
    estimatedMin: 25,
    xpReward: 260,
    terminalScenario: 'gs-persistence',
    story: "Hujumchi qaytib kelish uchun iz qoldirgan: yashirin root hisob va har 5 daqiqada ishlaydigan cron vazifa.",
    briefing:
      "~/case/snapshot — serverning fayl tizimi nusxasi (etc, var, home). Undagi skript zararsiz o'quv namunasi, hech narsa bajarmaydi.\n\nTekshiring: etc/passwd (UID 0), etc/cron.d (rejalashtirilgan vazifalar), home/*/.ssh/authorized_keys.",
    objectives: ['passwd faylini tahlil qilish', 'Cron orqali persistensiyani topish', 'Dalilni saqlab, tahdidni zararsizlantirish'],
    stages: [
      {
        key: 'hunt',
        title: 'Izlarni topish',
        intro: "Persistensiya — hujumchining tizimga qayta kirish usuli.",
        tasks: [
          T('rogue-user', 'Yashirin root hisob', "root'dan tashqari UID 0 ga ega foydalanuvchi nomini kiriting.", 'passwd tuzilishini tushunish.', "passwd'da 3-maydon UID. UID 0 — root huquqi. awk -F: '$3==0' bunday hisoblarni ko'rsatadi.", { placeholder: 'foydalanuvchi' }),
          T('cron-script', 'Shubhali cron', 'Shubhali cron vazifasi ishga tushiradigan skriptning to\'liq yo\'lini kiriting (masalan /var/...).', 'Rejalashtirilgan vazifalarni tahlil qilish.', "cat ~/case/snapshot/etc/cron.d/* — har 5 daqiqada (*/5) yashirin papkadagi skriptni root sifatida ishga tushiradigan qator shubhali.", { placeholder: '/yo\'l/skript.sh' }),
          T('c2-ip', 'Boshqaruv serveri', 'Skript qaysi IP manzilga ulanishga urinadi?', 'Indikatorlarni (IOC) ajratib olish.', "Skript ichidagi IP — boshqaruv (C2) serveri. Uni boshqa serverlar jurnallaridan ham qidirish kerak.", { placeholder: '203.0.113.x' }),
        ],
      },
      {
        key: 'contain',
        title: 'Zararsizlantirish',
        intro: "Dalilni yo'q qilmang — karantinga ko'chiring.",
        tasks: [
          T('quarantine', 'Karantin', "Skriptni ~/quarantine/ papkasiga ko'chiring (mv) va shubhali cron faylini o'chiring. Boshqa cron fayllariga tegmang. So'ng \"Tekshirish\"ni bosing.", 'Dalilni saqlagan holda tahdidni to\'xtatish.', "mv dalilni saqlaydi (forensika uchun kerak), cron faylini o'chirish esa qayta ishga tushishni to'xtatadi.", { input: false }),
          {
            key: 'next-steps', type: 'defense', multiple: true, title: 'Keyingi qadamlar', instructions: 'Haqiqiy serverda yana nimalar qilinishi kerak? Barcha to\'g\'ri javoblarni tanlang.', outcome: 'To\'liq tiklash rejasini tuzish.',
            choices: [
              { id: 'user', label: 'Yashirin UID 0 hisobni o\'chirish' },
              { id: 'keys', label: "authorized_keys'dagi begona kalitni olib tashlash" },
              { id: 'creds', label: 'Barcha parol va kalitlarni almashtirish' },
              { id: 'wipe', label: 'Jurnallarni tozalab, izlarni yo\'qotish' },
              { id: 'ignore', label: "Hech narsa qilmaslik — cron o'chirildi, yetarli" },
            ],
            correct: ['user', 'keys', 'creds'],
            explanation: "Hujumchida bir nechta kirish yo'li bo'lishi mumkin: yashirin hisob, SSH kalit, o'g'irlangan parollar. Jurnallar esa dalil — ular saqlanadi.",
          },
        ],
      },
    ],
    hints: [
      "UID 0 hisoblar: awk -F: '$3==0' ~/case/snapshot/etc/passwd",
      "Cron fayllarini birdaniga o'qish: cat ~/case/snapshot/etc/cron.d/* — '*/5' bilan boshlanadigan qatorga qarang.",
      "Ko'chirish: mv ~/case/snapshot<skript yo'li> ~/quarantine/  O'chirish: rm ~/case/snapshot/etc/cron.d/<fayl>",
    ],
    discoveries: [
      { key: 'gs4-rogue', title: 'Yashirin root hisob', detail: 'Hujumchi UID 0 bilan tizim xizmatiga o\'xshash hisob yaratgan.' },
      { key: 'gs4-cron', title: 'Cron orqali persistensiya', detail: 'Har 5 daqiqada C2 serverga ulanadigan skript topildi va karantinga olindi.' },
    ],
  },
  {
    slug: 'gs-closure',
    order: 5,
    title: 'INCIDENT CLOSURE — Hodisani yopish',
    difficulty: 'COMPLEX',
    category: 'Raqamli forensika',
    estimatedMin: 30,
    xpReward: 400,
    hintPenaltyPct: 5,
    terminalScenario: 'gs-closure',
    story: "So'nggi qadam: o'zgartirilgan tizim faylini isbotlash, chiqarib yuborilgan ma'lumotni aniqlash va hisobotni yozish.",
    briefing:
      "~/evidence papkasida: bin/ (tizim fayllari), known_good.sha256 (asl xeshlar), exfil.b64, auth.log, passwd.\n\nYakuniy hisobotni terminalda yozing: nano ~/report.txt (saqlash: Ctrl+O, Enter; chiqish: Ctrl+X) yoki echo/cat bilan.",
    objectives: ['sha256sum bilan butunlikni tekshirish', 'Base64 ma\'lumotni ochish', 'Terminalda yakuniy hodisa hisobotini yozish'],
    stages: [
      {
        key: 'forensics',
        title: 'Forensika',
        intro: 'Xesh bitta bayt o\'zgarsa ham butunlay boshqacha bo\'ladi.',
        tasks: [
          T('tampered-binary', "O'zgartirilgan fayl", "~/evidence/bin ichidagi qaysi fayl known_good.sha256 ro'yxatiga mos kelmaydi? Fayl nomini kiriting.", 'Fayl butunligini xesh bilan tekshirish.', "cd ~/evidence/bin && sha256sum -c ../known_good.sha256 — FAILED chiqqan fayl o'zgartirilgan (rootkit belgisi).", { placeholder: 'fayl nomi' }),
          T('exfil-code', 'Chiqarib yuborilgan eslatma', "~/evidence/exfil.b64 faylini oching va eksport kodini (EXF-...) kiriting.", "Base64 kodlashni ochish.", "base64 -d ~/evidence/exfil.b64 — Base64 shifrlash emas, uni har kim ochadi.", { placeholder: 'EXF-XXXXXXXX' }),
        ],
      },
      {
        key: 'report',
        title: 'Yakuniy hisobot',
        intro: 'Hodisani hujjatlashtirmasdan yopib bo\'lmaydi.',
        tasks: [
          T('final-report', 'report.txt', "~/report.txt faylini yozing: hujumchi IP, buzilgan hisob, yashirin root hisob, o'zgartirilgan fayl nomi, \"Tavsiyalar\" bo'limi va jami kamida 8 qator. So'ng \"Tekshirish\"ni bosing.", 'Topilmalarni hisobotga jamlash.', "Yaxshi hisobot: nima bo'ldi, qanday aniqlandi, qanday dalillar bor va qayta takrorlanmasligi uchun nima qilish kerak.", { input: false }),
        ],
      },
    ],
    hints: [
      "Butunlik: cd ~/evidence/bin && sha256sum -c ../known_good.sha256 | grep FAILED",
      "Base64: base64 -d ~/evidence/exfil.b64. Hujumchi IP va hisob: grep Accepted ~/evidence/auth.log",
      "Hisobotni tez yozish: nano ~/report.txt. Har bir topilmani alohida qatorga yozing va 'Tavsiyalar:' sarlavhasini qo'shing.",
    ],
    discoveries: [{ key: 'gs5-closed', title: 'Ghost Shell hodisasi yopildi', detail: 'Rootkit, chiqarib yuborish urinishi va kirish yo\'li hujjatlashtirildi.' }],
  },
];
