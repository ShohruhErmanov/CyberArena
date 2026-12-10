import type { Difficulty } from '@prisma/client';

export interface ChallengeSeed {
  slug: string;
  title: string;
  description: string;
  category: string;
  difficulty: Difficulty;
  timeLimitMin: number;
  hints: string[];
  learningObjective: string;
  remediation: string;
  /** Berilmasa, qiyinlik bo'yicha standart XP ishlatiladi. */
  xpReward?: number;
}
export interface LabSeed {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  difficulty: Difficulty;
  learningObjective: string;
  vulnerableCode: string;
  secureCode: string;
  remediationGuide: string;
  vulnerabilities: string[];
  hints: string[];
  challenges: ChallengeSeed[];
}

/** Zaiflik toifalari (ilova bo'ylab bir xil nomlar ishlatiladi). */
export const CAT = {
  SQLI: "SQL in'eksiya",
  XSS: 'XSS',
  IDOR: 'IDOR',
  BAC: 'Kirish nazorati buzilishi',
  CSRF: 'CSRF',
  SSRF: 'SSRF',
  TRAVERSAL: 'Path Traversal',
  AUTH: 'Autentifikatsiya zaifliklari',
  MISCONFIG: 'Xavfsizlik sozlamalari xatosi',
  EXPOSURE: "Maxfiy ma'lumotlar oshkor bo'lishi",
  UPLOAD: "Xavfsiz bo'lmagan fayl yuklash",
  MASS: 'Mass Assignment',
  API_AUTH: 'API avtorizatsiyasi buzilishi',
  LOGIC: 'Biznes mantiq xatolari',
  RACE: 'Poyga holati (Race Condition)',
  RATE: "So'rovlar cheklovining yo'qligi",
  STEGO: 'Raqamli ekspertiza va steganografiya',
};

export const LABS: LabSeed[] = [
  {
    slug: 'vulnshop',
    name: 'VulnShop',
    tagline: 'Elektron tijorat xavfsizligi',
    description:
      "Mahsulot qidiruvi, sharhlar, buyurtmalar tarixi va to'lov sahifasiga ega kichik onlayn do'kon. Dasturchilar shoshilib ishlagan va brauzerga haddan tashqari ishongan. Avval xaridor kabi, keyin hujumchi kabi o'rganib chiqing.",
    category: 'Elektron tijorat',
    difficulty: 'EASY',
    learningObjective: "In'eksiya, avtorizatsiya tekshiruvining yo'qligi va mijozga ishonilgan biznes qiymatlar onlayn do'konni qanday buzishini tushunish.",
    vulnerableCode: `// Mahsulot qidiruvi (zaif)
const rows = db.exec("SELECT id,name,price FROM products WHERE name LIKE '%" + req.query.q + "%'");

// Buyurtmani ko'rish (zaif): egasi tekshirilmaydi
app.get('/orders/:id', (req, res) => res.json(db.getOrder(req.params.id)));

// To'lov (zaif): narx mijozdan olinadi
const total = req.body.items.reduce((s, i) => s + i.price * i.qty, 0);`,
    secureCode: `// Parametrlangan so'rov
const stmt = db.prepare("SELECT id,name,price FROM products WHERE name LIKE ?");
stmt.bind(['%' + req.query.q + '%']);

// Egasini tekshirish
const order = db.getOrder(req.params.id);
if (!order || order.userId !== req.session.userId) return res.sendStatus(404);

// Serverda qayta hisoblash, miqdorni tekshirish
const total = items.reduce((s, i) => { if (!Number.isInteger(i.qty) || i.qty < 1) throw new Error(); return s + catalog[i.id].price * i.qty; }, 0);`,
    remediationGuide:
      "1. Hamma joyda parametrlangan so'rovlardan foydalaning.\n2. ID qabul qiladigan har bir so'rovda obyekt egasini tekshiring.\n3. Narx, jami summa va miqdorga mijozdan kelganicha ishonmang — serverda qayta hisoblang.\n4. Foydalanuvchi kontentini chiqarishda kodlang (escape) va Content-Security-Policy qo'shing.",
    vulnerabilities: [CAT.SQLI, CAT.IDOR, CAT.LOGIC, CAT.XSS],
    hints: [
      "Do'konning qidiruv, savatcha, sharhlar va buyurtmalar sahifalarini ochib, URL va so'rov parametrlarini o'rganing.",
      "Parametrlarga maxsus belgilar (') kiritish va buyurtma ID raqamlarini o'zgartirish orqali server javoblarini taqqoslang.",
      "Topilgan parametrlar orqali SQL in'eksiya va IDOR usullarini qo'llab, yashirin ma'lumotlarni oling.",
    ],
    challenges: [
      {
        slug: 'shop-xss',
        title: 'Sharhlar devori',
        description: "Mijozlar sharhlari hammaga, jumladan ularni moderatsiya qiladigan xodimlarga ham ko'rsatiladi. Sharh moderator brauzerida kod ishga tushira olishini isbotlang.",
        category: CAT.XSS,
        difficulty: 'BEGINNER',
        timeLimitMin: 30,
        hints: ['Sharh sahifasi siz yozgan matn bilan qanday ishlaydi?', "Yozganingizni sahifaning manba kodidagi ko'rinish bilan solishtiring.", 'Moderator boti faol kontent ishga tushganini tasdiqlaydi.'],
        learningObjective: 'Ishonchsiz kiritilgan maʼlumotni HTML sifatida chiqarish natijasida yuzaga keladigan saqlanuvchi XSS ni aniqlash.',
        remediation: "Chiqishda standart HTML kodlashdan foydalaning (shablonlarda avtomatik escape) va qat'iy CSP qo'shing.",
      },
      {
        slug: 'shop-idor',
        title: 'Birovning cheki',
        description: "Siz o'z buyurtmalaringizni ko'ra olasiz. O'zingizga tegishli bo'lmagan buyurtmalarni-chi? Do'kon egasi juda alohida buyurtma bergan.",
        category: CAT.IDOR,
        difficulty: 'EASY',
        timeLimitMin: 30,
        hints: ["URL'da bitta buyurtma qanday ko'rsatilganiga qarang.", 'Ketma-ket raqamlangan identifikatorlarni taxmin qilish oson.', "Buyurtma raqamini o'zgartirib, javob sarlavhalari va qaytgan JSON obyektini o'rganing."],
        learningObjective: "Xavfsiz bo'lmagan to'g'ridan-to'g'ri obyekt havolalarini (IDOR) va nima uchun avtorizatsiya har bir obyekt uchun tekshirilishi kerakligini tushunish.",
        remediation: "So'rov yuborgan foydalanuvchi obyekt egasi ekanini tekshiring; qo'shimcha himoya sifatida taxmin qilib bo'lmaydigan ID'lardan foydalaning.",
      },
      {
        slug: 'shop-sqli',
        title: 'Qidiruv tizimi sirlari',
        description: "Mahsulot qidiruvi bevosita ma'lumotlar bazasi bilan ishlaydi. Bazada mijozlar hech qachon ko'rmasligi kerak bo'lgan jadval bor.",
        category: CAT.SQLI,
        difficulty: 'MEDIUM',
        timeLimitMin: 45,
        hints: ["Qidiruvda bitta tirnoq belgisi bo'lsa nima bo'ladi?", "Xato xabarlari so'rov qanday tuzilganini oshkor qilishi mumkin.", "SQLite o'z jadvallarining ro'yxatini saqlaydi."],
        learningObjective: "SQL so'rovida satrlarni ulash kiritilgan ma'lumotga so'rov tuzilishini o'zgartirishga qanday imkon berishini tushunish.",
        remediation: "Parametrlangan so'rovlar / prepared statement, minimal huquqli DB akkaunti va umumiy xato xabarlaridan foydalaning.",
      },
      {
        slug: 'shop-logic',
        title: 'Kolleksioner posteri',
        description: "Cheklangan nashrdagi «Golden Flag Poster» hamyoningizdagi puldan ancha qimmat. Baribir uni qo'lga kiriting.",
        category: CAT.LOGIC,
        difficulty: 'MEDIUM',
        timeLimitMin: 45,
        hints: ["To'lov so'rovini diqqat bilan kuzating.", 'Server brauzeringizdan kelgan qaysi qiymatlarga ishonadi?', "Parametrlar (narx yoki miqdor) manfiy yoki nol bo'lganda server hisob-kitobini tekshiring."],
        learningObjective: 'Server mijozdan kelgan qiymatlarga ishonadigan biznes mantiq xatolarini aniqlash.',
        remediation: "Narxlarni serverda qayta hisoblang, miqdorni tekshiring (musbat butun son) va qoidalarni majburiy qiling.",
      },
    ],
  },
  {
    slug: 'vulnapi',
    name: 'VulnAPI',
    tagline: 'REST API xavfsizligi',
    description:
      "Jamoalarni boshqarish SaaS xizmatining JSON REST API'si. U interaktiv hujjatlar bilan birga keladi. Endpointlar, obyektlar va xususiyatlarni o'rganish uchun istalgan HTTP mijozdan (brauzer, curl, Burp) foydalaning.",
    category: 'API',
    difficulty: 'MEDIUM',
    learningObjective: "OWASP API Security Top 10 ni amalda o'rganish: obyekt darajasidagi avtorizatsiya, mass assignment, SSRF va ortiqcha ma'lumot oshkor bo'lishi.",
    vulnerableCode: `// BOLA: istalgan autentifikatsiyalangan foydalanuvchi istalgan profilni o'qiy oladi
app.get('/api/v1/users/:id', auth, (req, res) => res.json(users[req.params.id]));

// Mass assignment: so'rov tanasi to'g'ridan-to'g'ri foydalanuvchiga qo'shiladi
Object.assign(req.user, req.body);

// SSRF: server mijoz bergan istalgan URL'ni yuklab oladi
const img = await fetch(req.body.url);`,
    secureCode: `// Obyekt darajasidagi avtorizatsiya
if (req.params.id !== req.user.id && req.user.role !== 'admin') return res.sendStatus(403);
res.json(pick(users[req.params.id], ['id','name','team']));

// Yozish mumkin bo'lgan maydonlar ro'yxati
const { displayName, bio } = req.body; Object.assign(req.user, { displayName, bio });

// SSRF: ruxsat etilgan manzillar ro'yxati, DNS tekshiruvi, ichki tarmoqlarni bloklash, redirect yo'q
if (!ALLOWED_HOSTS.has(new URL(url).hostname)) throw new Error('blocked');`,
    remediationGuide:
      "1. Har bir obyektga murojaatda avtorizatsiyani tekshiring (BOLA).\n2. Yoziladigan va o'qiladigan xususiyatlar uchun aniq DTO / ruxsat ro'yxatlari belgilang.\n3. Server tomonidagi so'rovlar uchun ruxsat ro'yxatlari, ichki manzillarni bloklash va redirectlarni o'chirishdan foydalaning.\n4. Productionda debug endpointlar va batafsil xato xabarlarini o'chiring.",
    vulnerabilities: [CAT.API_AUTH, CAT.MASS, CAT.SSRF, CAT.EXPOSURE, CAT.MISCONFIG],
    hints: [
      "API endpointlari va so'rov/javob tuzilmasini DevTools Network yoki hujjatlar orqali tekshiring.",
      "Profil yangilashda qo'shimcha maydonlar (mass assignment) va boshqa foydalanuvchi ID larini sinab ko'ring.",
      "Avatar yoki tashqi URL qabul qiluvchi endpointlarda ichki tarmoq manzillarini (SSRF) o'rganing.",
    ],
    challenges: [
      {
        slug: 'api-exposure',
        title: 'Sergap hujjatlar',
        description: "API hujjatlari juda saxiy. Balki haddan tashqari. Hech qachon ochiq bo'lmasligi kerak bo'lgan sozlamalarni toping.",
        category: CAT.MISCONFIG,
        difficulty: 'BEGINNER',
        timeLimitMin: 20,
        hints: ["API hujjatlarining har bir qatorini, jumladan eskirgan bo'limni ham o'qing.", 'Dasturchilar debug yordamchilarini unutib qoldirishni yaxshi ko\'radi.', "Javob sarlavhalari va qaytgan JSON obyektidagi barcha konfiguratsiya kalitlarini tahlil qiling."],
        learningObjective: "Ochiq qolgan debug endpointlar va sozlamalar sizib chiqishini aniqlash.",
        remediation: "Production buildlardan debug yo'llarini olib tashlang va sirlarni javoblarga qo'shmang.",
      },
      {
        slug: 'api-bola',
        title: "Profilga mo'ralash",
        description: "Siz o'z profilingizni o'qiy olasiz. Platforma adminining profilida API kaliti saqlangan.",
        category: CAT.API_AUTH,
        difficulty: 'EASY',
        timeLimitMin: 30,
        hints: ["O'z foydalanuvchi identifikatoringizni yozib oling.", "API siz kimning profilini so'rayotganingizni tekshiradimi?", "Boshqa ID raqamlariga bevosita GET so'rovlarini yuborib ko'ring."],
        learningObjective: "Obyekt darajasidagi avtorizatsiya buzilishini (BOLA, API1) tushunish.",
        remediation: "Har bir so'rovda serverda obyekt egasi/rolini tekshiring; minimal maydonlarni qaytaring.",
      },
      {
        slug: 'api-mass',
        title: "O'zini o'zi lavozimga ko'tarish",
        description: "Oddiy foydalanuvchilar ko'rinadigan ismini o'zgartira oladi. Adminlar esa admin seyfini o'qiy oladi. Admin bo'ling.",
        category: CAT.MASS,
        difficulty: 'MEDIUM',
        timeLimitMin: 40,
        hints: ['Siz yubora oladigan maydonlarni API qaytaradigan maydonlar bilan solishtiring.', "Forma hech qachon ko'rsatmaydigan xususiyatni yuborsangiz-chi?", "Profilni yangilash so'rovida 'role': 'admin' kabi qo'shimcha parametrni qo'shing."],
        learningObjective: "Mass assignment / obyekt xususiyatlari darajasidagi avtorizatsiya buzilishini tushunish.",
        remediation: "Faqat ruxsat etilgan maydonlarni bog'lang; xom so'rov tanasini hech qachon modelga qo'shmang.",
      },
      {
        slug: 'api-ssrf',
        title: 'Har qayerdan avatar',
        description: "Foydalanuvchilar avatarni URL orqali import qila oladi. API'da tashqi murojaatlarni rad etadigan faqat ichki metadata endpointi ham bor.",
        category: CAT.SSRF,
        difficulty: 'HARD',
        timeLimitMin: 60,
        hints: ["Avatar import qilganingizda so'rovni kim yuboradi?", "Filtr manzilni emas, so'zni bloklaydi.", "Ichki endpointlar ko'pincha shu mashinaning o'zidan kelgan so'rovlarga ishonadi."],
        learningObjective: "Server tomonidagi so'rovlarni soxtalashtirish (SSRF) va nima uchun taqiqlar ro'yxati ishlamasligini tushunish.",
        remediation: "Manzillar uchun ruxsat ro'yxatidan foydalaning, DNS aniqlangandan keyin loopback/ichki tarmoqlarni bloklang va ichki xizmatlarni ajrating.",
      },
    ],
  },
  {
    slug: 'vulnblog',
    name: 'VulnBlog',
    tagline: 'CMS xavfsizligi',
    description: "Izohlar, mavzular (theme) va admin bo'limiga ega kichik blog CMS. Kontent boshqaruv tizimlari xavfsizligini o'rganish uchun klassik nishon.",
    category: 'CMS',
    difficulty: 'EASY',
    learningObjective: "CMS imkoniyatlari (izohlar, mavzular, admin panellar, zaxira nusxalar) qanday qilib hujum yuzasiga aylanishini o'rganish.",
    vulnerableCode: `// Izohlar xom holda chiqariladi
html += '<div class="comment">' + c.body + '</div>';

// Mavzu yuklovchi foydalanuvchi kiritganini yo'lga qo'shadi
const css = fs.readFileSync(path.join('themes', req.query.file));

// Admin tekshiruvi mijoz cookie'siga ishonadi
if (req.cookies.role === 'admin') showAdmin();`,
    secureCode: `html += '<div class="comment">' + escapeHtml(c.body) + '</div>';

const base = path.resolve('themes');
const target = path.resolve(base, req.query.file);
if (!target.startsWith(base + path.sep)) return res.sendStatus(400);

// Rol faqat server sessiyasidan olinadi
if (req.session.user?.role !== 'admin') return res.sendStatus(403);`,
    remediationGuide:
      "1. Barcha foydalanuvchi kontentini chiqarishda kodlang.\n2. Fayl yo'llarini kanonik shaklga keltiring va ruxsat etilgan papkadan chiqmasligini tekshiring; fayl nomlari o'rniga ID'lardan foydalaning.\n3. Rollarni mijoz o'zgartira oladigan cookie'da emas, server sessiyasida saqlang.\n4. Zaxira va sozlama fayllarini hech qachon veb-ildizga joylashtirmang.",
    vulnerabilities: [CAT.XSS, CAT.TRAVERSAL, CAT.BAC, CAT.MISCONFIG, CAT.CSRF],
    hints: [
      "Saytning robots.txt, /admin va ommaviy sahifalarini kashf qiling.",
      "Cookie qiymatlari va mavzu tanlashdagi URL yo'llarini tahlil qiling.",
      "Path traversal yordamida yuqori katalogdagi konfiguratsiya yoki zaxira fayllarni o'qishga harakat qiling.",
    ],
    challenges: [
      {
        slug: 'blog-misconfig',
        title: 'Unutilgan zaxira nusxa',
        description: "Admin o'tgan hafta serverni ko'chirdi va nimadir qoldirib ketgan bo'lishi mumkin.",
        category: CAT.MISCONFIG,
        difficulty: 'BEGINNER',
        timeLimitMin: 20,
        hints: ["Qidiruv robotlariga qayerga kirmaslik kerakligi aytiladi.", "Fayllarning eski nusxalari ko'pincha boshqa kengaytmaga ega bo'ladi.", "robots.txt orqali ko'rsatilgan taqiqlangan yo'llarni brauzerda tekshirib ko'ring."],
        learningObjective: "Qolib ketgan fayllar orqali ma'lumot oshkor bo'lishini tushunish.",
        remediation: "Zaxira nusxalarni deploydan chiqarib tashlang va maxfiy kengaytmalarga kirishni taqiqlang.",
      },
      {
        slug: 'blog-xss',
        title: "Izohlar bo'limidagi tartibsizlik",
        description: "Izohlarni muallif admin panelda o'qib, moderatsiya qiladi. Ishga tushadigan izoh yozing.",
        category: CAT.XSS,
        difficulty: 'EASY',
        timeLimitMin: 30,
        hints: ["Izohlar ko'rsatilganda escape qilinadimi?", 'Muallif boti faol kontentni ko\'rsatganda izoh qoldiradi.', "HTML teglari va hodisalari (masalan, img onerror) orqali JavaScript ishga tushirishni sinang."],
        learningObjective: 'CMS kontekstida saqlanuvchi XSS ni topish va tushunish.',
        remediation: "Kontekstga mos chiqish kodlashi va CSP.",
      },
      {
        slug: 'blog-bac',
        title: 'Cookie orqali admin',
        description: "Admin panel havolasi oddiy tashrifchilardan yashirilgan. Yashirilgan degani himoyalangan degani emas.",
        category: CAT.BAC,
        difficulty: 'EASY',
        timeLimitMin: 30,
        hints: ['Sayt brauzeringizda nimani saqlayotganini tekshiring.', 'Rolingizni kim belgilaydi — server yoki siz?', "DevTools Application bo'limida cookie qiymatini 'admin' ga o'zgartirib sahifani yangilang."],
        learningObjective: "Mijoz boshqaradigan avtorizatsiya holati orqali kirish nazorati buzilishini tushunish.",
        remediation: "Avtorizatsiyani ishonchli sessiya asosida serverda bajaring.",
      },
      {
        slug: 'blog-traversal',
        title: 'Mavzudan qochish',
        description: "Mavzular fayl nomi bo'yicha yuklanadi. CMS sozlamalari mavzular papkasidan tashqarida joylashgan.",
        category: CAT.TRAVERSAL,
        difficulty: 'MEDIUM',
        timeLimitMin: 45,
        hints: ["Uslublar fayli qanday so'ralayotganiga qarang.", "Papkalarning ota-papkalari bor.", "URL parametrida ../../../ ketma-ketligi bilan server sozlama fayllarini chaqiring."],
        learningObjective: "Papkadan tashqariga chiqish (directory traversal) va yo'lni kanonik shaklga keltirishni tushunish.",
        remediation: "Yo'lni aniqlab, u asosiy papka ichida qolishini tekshiring yoki ID'larni fayllarga moslang.",
      },
    ],
  },
  {
    slug: 'vulnauth',
    name: 'VulnAuth',
    tagline: 'Autentifikatsiya xavfsizligi',
    description: "Parolni tiklash va token bilan himoyalangan boshqaruv paneliga ega kirish portali. Bu yerda identifikatsiyaga oid hamma narsa bor — va hammasi biroz noto'g'ri.",
    category: 'Autentifikatsiya',
    difficulty: 'MEDIUM',
    learningObjective: "Autentifikatsiya jarayonlarida foydalanuvchilarni aniqlash (enumeration), zaif tokenlar va so'rovlar cheklovining yo'qligini tushunish.",
    vulnerableCode: `// Turli xatolar qaysi foydalanuvchilar mavjudligini oshkor qiladi
if (!user) return res.status(404).send('Unknown user');
if (!check(pw)) return res.status(401).send('Wrong password');

// 3 xonali tiklash kodi, urinishlar cheklanmagan
user.resetCode = String(Math.floor(Math.random()*1000)).padStart(3,'0');

// Token tekshiruvi sarlavhadagi algoritmga ishonadi
const { alg } = header; if (alg === 'none') return payload;`,
    secureCode: `// Bir xil javob
if (!user || !check(pw)) return res.status(401).send('Invalid credentials');

// Uzun tasodifiy tokenlar, amal qilish muddati, urinishlar cheklovi
user.resetToken = crypto.randomBytes(32).toString('hex');
if (await limiter.hit(user.id) > 5) return res.sendStatus(429);

// Algoritmni qat'iy belgilash
jwt.verify(token, secret, { algorithms: ['HS256'] });`,
    remediationGuide:
      "1. Noma'lum foydalanuvchi va noto'g'ri parol uchun bir xil javob qaytaring.\n2. Amal qilish muddati va akkaunt bo'yicha urinishlar cheklovi bo'lgan uzun tasodifiy tiklash tokenlaridan foydalaning.\n3. JWT algoritmlarini qat'iy belgilang va kuchli sirlardan foydalaning.\n4. Imtiyozli akkauntlar uchun MFA qo'shing.",
    vulnerabilities: [CAT.AUTH, CAT.RATE, CAT.EXPOSURE],
    hints: [
      "Login va parolni tiklash formalarida mavjud va mavjud bo'lmagan foydalanuvchilar bilan javoblarni taqqoslang.",
      "Parol tiklash kodi urinishlarida tezlik cheklovi (rate limit) bor-yo'qligini tekshiring.",
      "JWT tokenni dekodlab, imzo va 'alg' algoritmini o'rganing.",
    ],
    challenges: [
      {
        slug: 'auth-enum',
        title: 'Bu yerda kim yashaydi?',
        description: "Faqat kirish formasining xatti-harakatidan foydalanib, haqiqiy xodim foydalanuvchi nomini toping va shu xodim sifatida tizimga kiring. Xodimlar kompaniya e'lon qilgan «zaif parollar» o'quv ro'yxatidagi parollardan foydalanadi.",
        category: CAT.AUTH,
        difficulty: 'EASY',
        timeLimitMin: 30,
        hints: ["O'ylab topilgan va haqiqiy foydalanuvchi uchun chiqadigan xatolarni solishtiring.", "Yordam sahifasida xodimlarning foydalanuvchi nomlari qanday tuzilishi aytilgan.", "Xato matni yoki javob vaqti orqali foydalanuvchi mavjudligini tasdiqlab, keng tarqalgan parol bilan kiring."],
        learningObjective: "Foydalanuvchilarni aniqlash (enumeration) va zaif parol siyosati xavfini tushunish.",
        remediation: "Bir xil xato xabarlari, kuchli parol siyosati, bloklash/so'rovlar cheklovi, MFA.",
      },
      {
        slug: 'auth-reset',
        title: 'Tiklash ruletkasi',
        description: "Parolni tiklashda foydalanuvchiga qisqa kod yuboriladi. Admin hech qachon emailini o'qimaydi. Admin akkauntini egallang.",
        category: CAT.RATE,
        difficulty: 'MEDIUM',
        timeLimitMin: 45,
        hints: ['Jami nechta mumkin bo\'lgan kod bor?', "Server sizni taxmin qilishdan biror marta to'xtatadimi?", "Kod 3 xonali bo'lgani uchun 000 dan 999 gacha bo'lgan variantlarni ketma-ket yuborib ko'ring."],
        learningObjective: "Nima uchun qisqa kodlarga so'rovlar cheklovi va amal qilish muddati kerakligini tushunish.",
        remediation: "Uzun tasodifiy tokenlar, amal qilish muddati, urinishlar cheklovi va monitoring.",
      },
      {
        slug: 'auth-token',
        title: 'Ishonch muammolari',
        description: "Boshqaruv paneli API'si imzolangan tokenlardan foydalanadi. VIP seyf uchun «vip» roli kerak, sizda esa u yo'q.",
        category: CAT.AUTH,
        difficulty: 'HARD',
        timeLimitMin: 60,
        hints: ['Tokeningizni dekodlang. Uning sarlavhasida nima yozilgan?', 'Imzo qanday tekshirilishini nima belgilaydi?', "JWT sarlavhasida alg parametrini 'none' ga o'zgartirib, imzosiz tokenni tekshirib ko'ring."],
        learningObjective: "JWT algoritm chalkashligini va nima uchun server algoritmni qat'iy belgilashi kerakligini tushunish.",
        remediation: "Ruxsat etilgan algoritmlarni serverda qat'iy belgilang; token sarlavhasiga hech qachon ishonmang.",
      },
    ],
  },
  {
    slug: 'vulnfiles',
    name: 'VulnFiles',
    tagline: 'Fayllar xavfsizligi',
    description: "Yuklash, yuklab olish va umumiy papkalarga ega fayl almashish portali. Fayllar bilan ishlash qanday buzilishini o'rganing.",
    category: 'Fayllar',
    difficulty: 'MEDIUM',
    learningObjective: "Papkadan chiqish (path traversal), xavfsiz bo'lmagan yuklashlar va fayllarning tasodifan oshkor bo'lishini tushunish.",
    vulnerableCode: `// Nom bo'yicha yuklab olish
res.send(fs.readFileSync('files/' + req.query.name));

// Yuklash: faqat e'lon qilingan kontent turi tekshiriladi
if (file.mimetype.startsWith('image/')) save('uploads/' + file.originalname);`,
    secureCode: `// Ochiq bo'lmagan ID'larni fayllarga moslang, yo'llarni qabul qilmang
const f = db.files.get(req.params.id); if (!f || f.owner !== user.id) return 404;

// Kengaytma va magic baytlarni tekshiring, nomini o'zgartiring, veb-ildizdan tashqarida saqlang,
// Content-Disposition: attachment va X-Content-Type-Options: nosniff bilan bering`,
    remediationGuide:
      "1. Fayl yo'llarini hech qachon foydalanuvchi kiritganidan qurmang; ID'lardan foydalaning.\n2. Yuklanganlarni kengaytmalar ruxsat ro'yxati va mazmuni bo'yicha tekshiring, nomini o'zgartiring va veb-ildizdan tashqarida saqlang.\n3. Foydalanuvchi fayllarini Content-Disposition: attachment va nosniff bilan bering.\n4. Papkalar ro'yxatini ko'rsatishni o'chiring.",
    vulnerabilities: [CAT.TRAVERSAL, CAT.UPLOAD, CAT.EXPOSURE],
    hints: [
      "Fayl yuklash va yuklab olish sahifalaridagi parametrlarni va ochiq kataloglarni ko'ring.",
      "Yuklab olish parametrida ../ ketma-ketligi bilan tizim fayllarini so'rab ko'ring.",
      "Fayl yuklashda MIME type va kengaytma filtrlarini aylanib o'tish usullarini tahlil qiling.",
    ],
    challenges: [
      {
        slug: 'files-exposure',
        title: 'Ochiq javonlar',
        description: "Umumiy papkalarni ko'zdan kechirish mumkin. Ulardagi hamma narsa ulashish uchun mo'ljallanganmi?",
        category: CAT.EXPOSURE,
        difficulty: 'EASY',
        timeLimitMin: 20,
        hints: ["Papka manzilini fayl nomisiz ochib ko'ring.", "Serverdagi papkalar ro'yxatini (directory listing) ochiq qolganligini tekshiring.", "Brauzer manzil qatorida fayl nomisiz faqat papka manzilini ochib ko'ring."],
        learningObjective: "Papkalar ro'yxati orqali ma'lumot oshkor bo'lishini aniqlash.",
        remediation: "Papkalar ro'yxatini o'chiring va har bir faylga kirish nazoratini qo'llang.",
      },
      {
        slug: 'files-traversal',
        title: 'Istalgan narsani yuklab olish',
        description: "Yuklab olish endpointi fayllarni ochiq papkadan beradi. Serverning maxfiy kalit fayli boshqa joyda.",
        category: CAT.TRAVERSAL,
        difficulty: 'MEDIUM',
        timeLimitMin: 45,
        hints: ['Fayl qanday tanlanadi?', "Filtr naqshni bir marta olib tashlaydi. Faqat bir marta.", "Yuklab olish URL manzilida ../../../ yordamida yuqori papkalarga o'tishni sinab ko'ring."],
        learningObjective: "Papkadan chiqishni va nima uchun bir martalik filtrlar ishlamasligini tushunish.",
        remediation: "Yo'llarni kanonik shaklga keltirib tekshiring yoki ID'lardan foydalaning; satrdan olib tashlashga tayanmang.",
      },
      {
        slug: 'files-upload',
        title: 'Shunchaki rasm emas',
        description: "Go'yoki faqat rasmlarni yuklash mumkin. /uploads/ dagi fayllar beriladi va ayrim turlarini server ishga tushiradi.",
        category: CAT.UPLOAD,
        difficulty: 'MEDIUM',
        timeLimitMin: 45,
        hints: ['Yuklash aynan nimani tekshiradi?', "Server ayrim kengaytmalarni skript sifatida qabul qiladi.", "Fayl kengaytmasi va Content-Type sarlavhasi mosligini tekshirib, serverda skript bajarilishi mumkinligini tahlil qiling."],
        learningObjective: "Fayl yuklashni noto'g'ri tekshirish xavfini tushunish.",
        remediation: "Kengaytmalar ruxsat ro'yxati, mazmunni tekshirish, nomini o'zgartirish va yuklangan fayllarni hech qachon ishga tushirmaslik.",
      },
    ],
  },
  {
    slug: 'vulnbank',
    name: 'VulnBank',
    tagline: 'Biznes mantiq xavfsizligi',
    description: "O'tkazmalar va promo vaucherlarga ega kichik onlayn bank. Pul mantiqiy xatolarni o'rgatishda ajoyib ustoz.",
    category: 'Moliya',
    difficulty: 'HARD',
    learningObjective: "Moliyaviy jarayonlardagi poyga holatlari, biznes mantiqni suiiste'mol qilish va CSRF ni tushunish.",
    vulnerableCode: `// O'tkazma: summa ishorasi tekshirilmaydi
from.balance -= amount; to.balance += amount;

// Vaucher: tekshirish va bajarish orasida await bor
if (voucher.used) return fail();
await ledger.write(...);      // sekin I/O
voucher.used = true; user.balance += voucher.value;

// Holatni o'zgartirish tokensiz, boshqa saytdan yuborilgan formani qabul qiladi
app.post('/settings/email', (req, res) => { user.email = req.body.email; });`,
    secureCode: `if (!Number.isInteger(amount) || amount <= 0 || amount > from.balance) throw new Error();

// Atomar: UPDATE vouchers SET used=true WHERE code=$1 AND used=false RETURNING value
// DB tranzaksiyasi (yoki qatorni qulflash) ichida

// CSRF: SameSite=Strict cookie + har bir holat o'zgarishida CSRF tokenni tekshirish`,
    remediationGuide:
      "1. Summalarni serverda tekshiring (musbat, cheklovlar doirasida).\n2. Tekshirish-va-yangilash amallarini tranzaksiyalar, qulflar yoki shartli yangilashlar bilan atomar qiling.\n3. Holatni o'zgartiruvchi so'rovlarni CSRF tokenlar va SameSite cookie bilan himoyalang.\n4. Hisob daftarlarini solishtirib turing va g'ayrioddiy holatlarda ogohlantiring.",
    vulnerabilities: [CAT.RACE, CAT.LOGIC, CAT.CSRF],
    hints: [
      "Pul o'tkazish, balans va vaucher ishlatish so'rovlarini Network tabida to'liq yozib oling.",
      "Summa maydoniga manfiy son yoki nostandart qiymatlar kiritilganda server qanday munosabat bildirishini ko'ring.",
      "Bitta vaucher yoki o'tkazmani ikki brauzer tabida bir vaqtning o'zida yuborib poyga holatini (race condition) sinang.",
    ],
    challenges: [
      {
        slug: 'bank-logic',
        title: "Teskari o'tkazma",
        description: "Boshqa mijozlarga pul o'tkazing. Balansingizni kamida 10 000 kreditga yetkazing.",
        category: CAT.LOGIC,
        difficulty: 'MEDIUM',
        timeLimitMin: 45,
        hints: ["Summa maydoni qanday sonlarni qabul qiladi?", "Pul o'tkazish formasida manfiy qiymat kiritib ko'ring.", "Hisobdan pul yechish va to'ldirish amallarida tranzaksiya yaxlitligini sinang."],
        learningObjective: "Moliyaviy mantiqda kiritilgan ma'lumot uchun majburiy qoidalar yo'qligini tushunish.",
        remediation: "Summaning ishorasi va chegarasini serverda tekshiring.",
      },
      {
        slug: 'bank-race',
        title: 'Ikki marta olish',
        description: "Xush kelibsiz vaucheringizni bir marta ishlatish mumkin. Uni bir martadan ko'p ishlating.",
        category: CAT.RACE,
        difficulty: 'HARD',
        timeLimitMin: 60,
        hints: ["Vaucherni ishlatish so'rovi g'ayrioddiy uzoq davom etadi.", "Ikki so'rov bir vaqtda kelsa-chi?", "Bir vaqtning o'zida parallel yuborilgan ikkita so'rov orqali bir xil chek yoki balansni ikki marta ishlatishni sinab ko'ring."],
        learningObjective: "Tekshirish vaqti/foydalanish vaqti (TOCTOU) poyga holatlarini tushunish.",
        remediation: "Tranzaksiya ichida atomar shartli yangilash yoki qulflashdan foydalaning.",
      },
    ],
  },
];

export const ACHIEVEMENTS = [
  { key: 'FIRST_BLOOD', name: 'Birinchi qon', description: 'Topshiriqni birinchi bo\'lib yeching.', icon: 'Droplet', xpBonus: 100 },
  { key: 'BUG_HUNTER', name: 'Zaiflik ovchisi', description: 'Birinchi hisobotingiz tasdiqlansin.', icon: 'Bug', xpBonus: 50 },
  { key: 'SQL_MASTER', name: 'SQL ustasi', description: "SQL in'eksiya topshirig'ini yeching.", icon: 'Database', xpBonus: 50 },
  { key: 'XSS_HUNTER', name: 'XSS ovchisi', description: 'Ikkita XSS topshirig\'ini yeching.', icon: 'Code', xpBonus: 50 },
  { key: 'API_BREAKER', name: 'API buzuvchi', description: 'VulnAPI ning barcha topshiriqlarini yeching.', icon: 'Webhook', xpBonus: 100 },
  { key: 'CTF_CHAMPION', name: 'CTF chempioni', description: "Jonli jangda g'olib bo'ling.", icon: 'Trophy', xpBonus: 100 },
  { key: 'SPEED_DEMON', name: 'Chaqmoq', description: 'Labni boshlaganingizdan keyin 5 daqiqa ichida topshiriqni yeching.', icon: 'Zap', xpBonus: 50 },
  { key: 'PERFECT_WEEK', name: 'Mukammal hafta', description: 'Bir hafta ichida 7 xil kunda XP to\'plang.', icon: 'CalendarCheck', xpBonus: 100 },
  { key: 'SECURITY_GUARDIAN', name: "Xavfsizlik qo'riqchisi", description: "Yaxshi tuzatish tavsiyasi bilan tasdiqlangan 5 ta hisobotga ega bo'ling.", icon: 'ShieldCheck', xpBonus: 150 },
  { key: 'CYBER_LEGEND', name: 'Kiber afsona', description: '10-darajaga yeting.', icon: 'Crown', xpBonus: 200 },
  ...XSS_ACHIEVEMENTS,
  ...CSRF_ACHIEVEMENTS,
  ...STEGO_ACHIEVEMENTS,
  { key: 'GHOST_SHELL_HUNTER', name: 'Ghost Shell ovchisi', description: "«Operation: Ghost Shell» kampaniyasining barcha terminal missiyalarini yakunlang.", icon: 'Terminal', xpBonus: 150 },
  { key: 'CYBER_SHIELD_INVESTIGATOR', name: 'Cyber Shield tergovchisi', description: "«Operation: Cyber Shield» kampaniyasining barcha 6 missiyasini yakunlang.", icon: 'ShieldCheck', xpBonus: 150 },
];

export const DEMO_QUIZ = {
  title: 'Veb xavfsizlik asoslari',
  description: 'OWASP asoslari bo\'yicha qizdiruvchi jang.',
  questions: [
    { text: "SQL in'eksiyadan eng yaxshi himoya qaysi?", options: ['Kiritish uzunligini cheklash', "Parametrlangan so'rovlar", 'Xato xabarlarini yashirish', 'HTTPS'], correctIndex: 1 },
    { text: 'IDOR nimani anglatadi?', options: ['Insecure Direct Object Reference', 'Internal Data Output Routine', 'Indirect DOM Rendering', 'Invalid Domain Origin Request'], correctIndex: 0 },
    { text: "XSS ta'sirini kamaytirishga qaysi HTTP sarlavha yordam beradi?", options: ['X-Powered-By', 'Content-Security-Policy', 'Accept-Encoding', 'ETag'], correctIndex: 1 },
    { text: "JavaScript'ning cookie'ga kirishini bloklaydigan bayroq…", options: ['Secure', 'SameSite', 'HttpOnly', 'Path'], correctIndex: 2 },
    { text: 'OWASP API Top 10 (2023) da 1-o\'rindagi xavf qaysi?', options: ['SSRF', 'Broken Object Level Authorization', 'Mass Assignment', 'Injection'], correctIndex: 1 },
  ],
};

// ---------------------------------------------------------------------------
// VulnSQL — simulyatsiya qilingan, himoyaga yo'naltirilgan o'quv laboratoriyasi.
// Konteyner talab qilmaydi: mashqlar kod tahliliga asoslangan (src/sqlLab.ts).
// ---------------------------------------------------------------------------
import { COMPARISONS, EXERCISES, MODULES, SQL_LAB_SLUG } from './sqlLab.js';
import { EXERCISES as XSS_EXERCISES, XSS_ACHIEVEMENTS, XSS_LAB_SLUG } from './xssLab.js';
import { EXERCISES as CSRF_EXERCISES, CSRF_ACHIEVEMENTS, CSRF_LAB_SLUG, COMPARISONS as CSRF_COMPARISONS } from './csrfLab.js';
import { EXERCISES as STEGO_EXERCISES, STEGO_ACHIEVEMENTS, STEGO_LAB_SLUG, STEGO_XP } from './stego/content.js';

/** Konteyner ishga tushirilmaydigan (simulyatsiya qilingan) labolar. */
export const SIMULATED_LABS = new Set([SQL_LAB_SLUG, XSS_LAB_SLUG, CSRF_LAB_SLUG, STEGO_LAB_SLUG]);

LABS.push({
  slug: SQL_LAB_SLUG,
  name: 'VulnSQL',
  tagline: "SQL in'eksiya xavfsizligi laboratoriyasi",
  description:
    "SQL in'eksiya qanday paydo bo'lishini, uni kod tahlilida qanday aniqlashni, oqibatlarini va eng muhimi — qanday oldini olishni o'rgatadigan laboratoriya. 10 ta modul, zaif va xavfsiz kodning yonma-yon taqqoslanishi, sintetik ma'lumotlar bazasi va 10 ta amaliy mashq. OWASP: A03 Injection. Taxminiy davomiyligi 60–90 daqiqa.",
  category: 'Veb-ilovalar xavfsizligi',
  difficulty: 'BEGINNER',
  learningObjective:
    "SQL in'eksiyaning sababini (kod va ma'lumot aralashuvi) tushunish, zaif so'rovlarni kod tahlilida topish va parametrlangan so'rovlar, ORM, minimal huquq hamda xavfsiz xato ishlovi bilan himoyalash.",
  vulnerableCode: COMPARISONS[0].vulnerable.code,
  secureCode: COMPARISONS[0].secure.code,
  remediationGuide:
    "1. Har qanday foydalanuvchi qiymatini parametr orqali bering yoki ORM metodlaridan foydalaning.\n2. Ustun va saralash nomlari uchun faqat ruxsat ro'yxati.\n3. Xato javobida ichki tafsilotlarni ko'rsatmang.\n4. Ilova uchun minimal huquqli DB roli.\n5. $queryRawUnsafe / $executeRawUnsafe ni kod tahlilida tekshiring.",
  vulnerabilities: [CAT.SQLI, 'Xato orqali oshkor bo\'lish', "Ko'r SQL in'eksiya", 'Ikkinchi tartibli in\'eksiya'],
  hints: [
    "Har bir modulni tartib bilan o'ting: nazariya → kod taqqoslash → viktorina.",
    "Mashqlarda avval kodni o'qing va foydalanuvchi qiymati qayerda SQL matni bilan uchrashishini toping.",
    "Javobni tanlashdan oldin «asosiy yechim» va «qo'shimcha chora»ni farqlang.",
  ],
  challenges: EXERCISES.map((e) => ({
    slug: e.slug,
    title: e.title,
    description: `${e.description} Mashqni VulnSQL laboratoriyasida bajaring: to'g'ri javob bergach, shaxsiy flagingiz chiqadi.`,
    category: CAT.SQLI,
    difficulty: e.difficulty,
    timeLimitMin: e.timeLimitMin,
    hints: [...e.hints],
    learningObjective: e.objective,
    remediation: e.remediation,
  })),
});
void MODULES;

// ---------------------------------------------------------------------------
// VulnXSS — simulyatsiya qilingan, himoyaga yo'naltirilgan XSS o'quv laboratoriyasi (src/xssLab.ts).
// ---------------------------------------------------------------------------
LABS.push({
  slug: XSS_LAB_SLUG,
  name: 'VulnXSS',
  tagline: 'Cross-Site Scripting va chiqish xavfsizligi',
  description:
    "XSS qanday paydo bo'lishini, Reflected/Stored/DOM turlarini va eng muhimi — chiqishni xavfsiz berish orqali qanday oldini olishni o'rgatadigan laboratoriya. 10 modul, zaif va xavfsiz kod taqqoslashi, xavfsiz virtual brauzer (skript bajarmaydi), sintetik VulnBoard ma'lumotlari va 10 amaliy mashq. OWASP: A03 Injection. Taxminiy davomiyligi 60–90 daqiqa.",
  category: 'Veb-ilovalar xavfsizligi',
  difficulty: 'BEGINNER',
  learningObjective:
    "XSS sababini (ishonchsiz matn va chiqish konteksti aralashuvi) tushunish, zaif chiqarishni kod tahlilida topish va matn ekranlash, textContent, kontekstga mos chiqarish, sanitizatsiya hamda CSP bilan himoyalash.",
  vulnerableCode: COMPARISONS[0].vulnerable.code,
  secureCode: COMPARISONS[0].secure.code,
  remediationGuide:
    "1. Matnni chiqarilayotgan kontekstga mos ekranlang (React {matn}, textContent).\n2. dangerouslySetInnerHTML/innerHTML dan qoching.\n3. Boy matn kerak bo'lsa — DOMPurify ruxsat ro'yxati bilan.\n4. href/src sxemasini ruxsat ro'yxati bilan tekshiring.\n5. Qo'shimcha qatlam: qat'iy CSP va HttpOnly cookie.",
  vulnerabilities: ['XSS', 'Reflected XSS', 'Stored XSS', 'DOM-asosidagi XSS'],
  hints: [
    "Har bir modulni tartib bilan o'ting: nazariya → kod taqqoslash → virtual brauzer → viktorina.",
    "Mashqlarda avval kodni o'qing va ishonchsiz qiymat qaysi kontekstda (HTML, atribut, JS, URL) chiqayotganini aniqlang.",
    "«Asosiy himoya» (ekranlash/sanitizatsiya) va «qo'shimcha qatlam» (CSP) ni farqlang.",
  ],
  challenges: XSS_EXERCISES.map((e) => ({
    slug: e.slug,
    title: e.title,
    description: `${e.description} Mashqni VulnXSS laboratoriyasida bajaring: to'g'ri javob bergach, shaxsiy flagingiz chiqadi.`,
    category: CAT.XSS,
    difficulty: e.difficulty,
    timeLimitMin: e.timeLimitMin,
    hints: [...e.hints],
    learningObjective: e.objective,
    remediation: e.remediation,
  })),
});

// ---------------------------------------------------------------------------
// VulnCSRF — CSRF va sessiya cookie himoyasi (src/csrfLab.ts). Simulyatsiya, konteynersiz.
// ---------------------------------------------------------------------------
LABS.push({
  slug: CSRF_LAB_SLUG,
  name: 'VulnCSRF',
  tagline: 'CSRF va sessiya cookie himoyasi — Tushun. Simulyatsiya qil. Himoyala. Tekshir.',
  description:
    "CSRF qanday paydo bo'lishini, brauzer cookie'larni qachon yuborishini va sessiyani qanday xavfsiz boshqarishni o'rgatadigan laboratoriya. 10 modul, cookie inspektori, so'rov inspektori (haqiqiy tekshiruv zanjiri sintetik ma'lumotda), SameSite jadvali, sessiya hayot sikli va 10 amaliy mashq. Fiktiv «VulnBank — o'quv muhiti». OWASP: A01 Broken Access Control, A07 Identification and Authentication Failures. Taxminiy davomiyligi 60–90 daqiqa.",
  category: 'Veb-ilovalar xavfsizligi',
  difficulty: 'BEGINNER',
  learningObjective:
    "CSRF sababini tushunish, himoyasiz holatni o'zgartiruvchi so'rovlarni kod tahlilida topish va CSRF token, SameSite, Origin tekshiruvi, HttpOnly/Secure cookie hamda xavfsiz sessiya hayot sikli bilan himoyalash.",
  vulnerableCode: CSRF_COMPARISONS[0].vulnerable.code,
  secureCode: CSRF_COMPARISONS[0].secure.code,
  remediationGuide:
    "1. Holatni faqat POST/PUT/DELETE bilan o'zgartiring.\n2. Sessiyaga bog'langan CSRF token, doimiy vaqtli solishtirish.\n3. Sessiya cookie: HttpOnly; Secure; SameSite=Lax.\n4. Origin/Referer'ni ishonchli ro'yxat bilan tekshiring.\n5. Login'da sessiyani almashtiring, logout'da serverda yo'q qiling, muddat qo'ying.\n6. Muhim amallar uchun qayta autentifikatsiya.",
  vulnerabilities: [CAT.CSRF, 'Xavfli cookie atributlari', 'Session fixation', 'Sessiya boshqaruvi'],
  hints: [
    "Har bir modulni tartib bilan o'ting: nazariya → kod taqqoslash → ish stoli (inspektor) → viktorina.",
    "Mashqlarda so'rov holatni o'zgartiradimi va server foydalanuvchi niyatini nimaga qarab tasdiqlashini aniqlang.",
    "Har bir qatlam qaysi xavfdan himoya qilishini farqlang: token, SameSite, Origin, HttpOnly/Secure, sessiya aylanishi.",
  ],
  challenges: CSRF_EXERCISES.map((e) => ({
    slug: e.slug,
    title: e.title,
    description: `${e.description} Mashqni VulnCSRF laboratoriyasida bajaring: to'g'ri javob bergach, shaxsiy flagingiz chiqadi.`,
    category: CAT.CSRF,
    difficulty: e.difficulty,
    timeLimitMin: e.timeLimitMin,
    hints: [...e.hints],
    learningObjective: e.objective,
    remediation: e.remediation,
  })),
});

// ---------------------------------------------------------------------------
// Steganography Lab — raqamli ekspertiza va steganografiya (src/stego/). Konteynersiz.
// ---------------------------------------------------------------------------
LABS.push({
  slug: STEGO_LAB_SLUG,
  name: 'Steganography Lab',
  tagline: 'Raqamli ekspertiza va steganografiya',
  description:
    "Ma'lumot rasm va media fayllar ichiga qanday yashirilishini o'rganing, LSB steganografiyani tushuning, shubhali fayllarni tekshiring va ekspertiza tahlili orqali yashirin xabarlarni toping. 6 modul, fayl inspektori, LSB vizualizatori, yashirish/ajratish simulyatori va 8 topshiriq. Barcha rasm va ma'lumotlar sintetik. Taxminiy davomiyligi 2 soat.",
  category: CAT.STEGO,
  difficulty: 'EASY',
  learningObjective:
    "Steganografiyani kriptografiyadan farqlash, rasm metadatasi va tuzilmasini o'qish, LSB usulini tushunish, shubhali rasmni aniqlash va dalilga asoslangan ekspert hisobotini yozish.",
  vulnerableCode: `// Ilova faqat kengaytmaga qarab qabul qilinadi va o'zgarishsiz uzatiladi
if (file.name.endsWith('.png')) {
  forward(file); // LSB yuk, metadata va ortiqcha baytlar ham chiqib ketadi
}`,
  secureCode: `// Imzo va o'lcham tekshiriladi, rasm qayta kodlanadi (CDR)
const raster = decodePng(file.bytes); // imzo, CRC, hajm va o'lcham cheklovi
const clean = encodePng(randomizeLsb(raster)); // metadata va yashirin yuk qolmaydi
forward(clean);`,
  remediationGuide:
    "1. Fayl turini kengaytmadan emas, imzo va tuzilmadan aniqlang.\n2. Chiquvchi rasmlarni qayta kodlang va metadatani tozalang (CDR).\n3. DLP qoidalari va g'ayrioddiy ilovalar uchun ogohlantirish qo'ying.\n4. Ish stansiyalarida ruxsat etilgan dasturlar ro'yxatini yuriting.\n5. Tergovda xesh oling, nusxada ishlang va bir nechta mustaqil dalil to'plang.",
  vulnerabilities: ['Steganografiya', 'LSB tahlili', 'Metadata (EXIF)', 'Raqamli ekspertiza'],
  hints: [
    "Modullarni tartib bilan o'ting: nazariya → ish stoli → vazifalar → viktorina. Modul barcha vazifalar va viktorina bajarilganda yakunlanadi.",
    "Har bir belgi uchun begunoh izohni ham qidiring: kamera shovqini va siqilmagan fayl ko'pincha chalg'itadi.",
    "Yakunda SecureTech ekspertizasini bajaring va hisobot yozing. Barcha modul va topshiriqlar uchun STEGO DETECTIVE nishoni beriladi.",
  ],
  challenges: STEGO_EXERCISES.map((e) => ({
    slug: e.slug,
    title: e.title,
    description: `${e.description} Topshiriqni Steganography Lab ichida bajaring: to'g'ri javobdan keyin shaxsiy flagingiz chiqadi.`,
    category: CAT.STEGO,
    difficulty: e.difficulty,
    timeLimitMin: e.timeLimitMin,
    hints: [...e.hints],
    learningObjective: e.objective,
    remediation: e.remediation,
    xpReward: STEGO_XP[e.difficulty],
  })),
});
