// VulnSQL — SQL in'eksiya bo'yicha himoyaga yo'naltirilgan o'quv laboratoriyasi.
// Bu yerda hech qanday SQL bajarilmaydi: barcha misollar sintetik, natijalar oldindan hisoblangan.
// Mashqlar kod tahlili va to'g'ri tuzatishni tanlashga asoslangan; hujum uchun tayyor matnlar yo'q.
import type { Difficulty } from '@prisma/client';

export interface CodeNote {
  line: number;
  text: string;
}
export interface CodeBlock {
  title: string;
  lang: 'sql' | 'ts';
  code: string;
  notes: CodeNote[];
}
export interface QuizQuestion {
  q: string;
  options: string[];
  correct: number;
  explanation: string;
}
export interface TestCase {
  label: string;
  input: string;
  vulnerable: string;
  secure: string;
}
export interface SqlModule {
  key: string;
  order: number;
  title: string;
  summary: string;
  objectives: string[];
  theory: string[];
  flow: string[];
  tables: string[];
  vulnerable: CodeBlock;
  secure: CodeBlock;
  testCases: TestCase[];
  remediation: string[];
  quiz: QuizQuestion[];
}
export interface ExerciseOption {
  label: string;
  code?: string;
}
export interface SqlExercise {
  slug: string;
  moduleKey: string;
  title: string;
  difficulty: Difficulty;
  timeLimitMin: number;
  description: string;
  objective: string;
  prompt: string;
  code?: CodeBlock;
  options: ExerciseOption[];
  correct: number;
  explanation: string;
  hints: [string, string, string];
  remediation: string;
}

export const SQL_LAB_SLUG = 'vulnsql';
export const QUIZ_PASS_RATIO = 0.7;

// ---------------------------------------------------------------------------
// Sintetik ma'lumotlar bazasi (faqat ko'rsatish uchun; parol xeshlari hech qachon ko'rsatilmaydi)
// ---------------------------------------------------------------------------
export const SCHEMA = {
  tables: [
    {
      name: 'users',
      description: "Do'kon foydalanuvchilari",
      columns: [
        { name: 'id', type: 'integer', key: 'PK' },
        { name: 'username', type: 'text', key: 'UNIQUE' },
        { name: 'password_hash', type: 'text', key: '', sensitive: true },
        { name: 'role', type: 'text', key: '' },
      ],
      rows: [
        { id: 1, username: 'demo_admin', password_hash: '•••• yashirin', role: 'admin' },
        { id: 2, username: 'ali_xaridor', password_hash: '•••• yashirin', role: 'customer' },
        { id: 3, username: "o'brien_test", password_hash: '•••• yashirin', role: 'customer' },
      ],
    },
    {
      name: 'products',
      description: 'Mahsulotlar katalogi',
      columns: [
        { name: 'id', type: 'integer', key: 'PK' },
        { name: 'name', type: 'text', key: '' },
        { name: 'description', type: 'text', key: '' },
        { name: 'price', type: 'numeric(10,2)', key: '' },
      ],
      rows: [
        { id: 1, name: 'Xavfsiz klaviatura', description: 'Mexanik, 87 tugma', price: '89.00' },
        { id: 2, name: "O'Brien krujkasi", description: 'Nomida apostrof bor', price: '12.50' },
        { id: 3, name: '100% paxta futbolka', description: 'Nomida foiz belgisi bor', price: '19.90' },
      ],
    },
    {
      name: 'orders',
      description: 'Buyurtmalar',
      columns: [
        { name: 'id', type: 'integer', key: 'PK' },
        { name: 'user_id', type: 'integer', key: 'FK → users.id' },
        { name: 'total', type: 'numeric(10,2)', key: '' },
      ],
      rows: [
        { id: 1001, user_id: 2, total: '101.50' },
        { id: 1002, user_id: 3, total: '12.50' },
      ],
    },
  ],
  relations: [{ from: 'orders.user_id', to: 'users.id', label: "har bir buyurtma bitta foydalanuvchiga tegishli (ko'pga-bir)" }],
};

// ---------------------------------------------------------------------------
// Yonma-yon taqqoslashlar (loyihaning haqiqiy PostgreSQL + Prisma steki asosida)
// ---------------------------------------------------------------------------
export const COMPARISONS: { key: string; title: string; intro: string; vulnerable: CodeBlock; secure: CodeBlock }[] = [
  {
    key: 'pg-raw',
    title: "node-postgres: satr ulash va parametrlar",
    intro: "Bir xil qidiruv ikki xil yozilgan. Farq — foydalanuvchi matni SQL matniga qo'shiladimi yoki alohida qiymat sifatida yuboriladimi.",
    vulnerable: {
      title: 'Zaif: satr ulash',
      lang: 'ts',
      code: `async function searchProducts(q: string) {
  const sql = "SELECT id, name, price FROM products WHERE name ILIKE '%" + q + "%'";
  const { rows } = await pool.query(sql);
  return rows;
}`,
      notes: [
        { line: 2, text: "Foydalanuvchi matni (q) to'g'ridan-to'g'ri SQL matni ichiga ulanmoqda. Ma'lumot va buyruq aralashib ketadi." },
        { line: 3, text: "Ma'lumotlar bazasi tayyor matnni oladi va qaysi qism foydalanuvchiniki ekanini ajrata olmaydi." },
      ],
    },
    secure: {
      title: 'Xavfsiz: parametrlangan so\'rov',
      lang: 'ts',
      code: `async function searchProducts(q: string) {
  const sql = "SELECT id, name, price FROM products WHERE name ILIKE '%' || $1 || '%'";
  const { rows } = await pool.query(sql, [q]);
  return rows;
}`,
      notes: [
        { line: 2, text: "So'rov matni o'zgarmaydi: foydalanuvchi qiymati o'rnida faqat $1 joy belgisi bor." },
        { line: 3, text: "Qiymat alohida yuboriladi. Baza uni har doim ma'lumot sifatida qabul qiladi, SQL sifatida emas." },
      ],
    },
  },
  {
    key: 'prisma-raw',
    title: 'Prisma: $queryRawUnsafe va $queryRaw',
    intro: "Prisma'da xom so'rovning ikki usuli bor. Tashqi ko'rinishi o'xshash, lekin xavfsizligi butunlay farq qiladi.",
    vulnerable: {
      title: 'Zaif: $queryRawUnsafe + shablon satri',
      lang: 'ts',
      code: `export async function findUser(username: string) {
  return prisma.$queryRawUnsafe(
    \`SELECT id, username, role FROM users WHERE username = '\${username}'\`
  );
}`,
      notes: [
        { line: 2, text: "«Unsafe» nomining o'zi ogohlantirish: bu metod berilgan matnni o'zgartirmasdan bajaradi." },
        { line: 3, text: "Oddiy shablon satri (backtick) qiymatni matnga qo'shadi — bu satr ulash bilan bir xil." },
      ],
    },
    secure: {
      title: 'Xavfsiz: $queryRaw tegli shablon',
      lang: 'ts',
      code: `export async function findUser(username: string) {
  return prisma.$queryRaw\`
    SELECT id, username, role FROM users WHERE username = \${username}
  \`;
}`,
      notes: [
        { line: 2, text: "$queryRaw tegli shablon (tagged template): Prisma har bir ${...} ni avtomatik ravishda parametrga aylantiradi." },
        { line: 3, text: "Qo'shtirnoq qo'yilmagan — ular kerak emas, chunki qiymat matnga emas, parametrga tushadi." },
      ],
    },
  },
  {
    key: 'prisma-orm',
    title: 'Prisma ORM: xavfsiz so\'rov metodlari',
    intro: "Ko'p hollarda xom SQL umuman kerak emas. ORM metodlari barcha qiymatlarni o'zi parametrlaydi.",
    vulnerable: {
      title: 'Zaif: saralash ustunini foydalanuvchidan olish',
      lang: 'ts',
      code: `export async function listProducts(sort: string) {
  return prisma.$queryRawUnsafe(
    'SELECT id, name, price FROM products ORDER BY ' + sort
  );
}`,
      notes: [
        { line: 3, text: "Ustun va jadval nomlarini parametr qilib bo'lmaydi, shuning uchun dasturchilar ko'pincha ularni ulaydi. Bu xato." },
      ],
    },
    secure: {
      title: 'Xavfsiz: ruxsat ro\'yxati + ORM',
      lang: 'ts',
      code: `const SORTABLE = { name: 'name', price: 'price' } as const;

export async function listProducts(sort: string) {
  const field = SORTABLE[sort as keyof typeof SORTABLE] ?? 'name';
  return prisma.product.findMany({
    select: { id: true, name: true, price: true },
    orderBy: { [field]: 'asc' },
  });
}`,
      notes: [
        { line: 1, text: "Faqat oldindan ma'lum ustunlar ruxsat etiladi (allowlist)." },
        { line: 4, text: "Noma'lum qiymat kelsa, xavfsiz standart qiymat ishlatiladi — xato yoki ulash yo'q." },
        { line: 5, text: "findMany so'rovni o'zi quradi va barcha qiymatlarni parametrlaydi." },
      ],
    },
  },
];

const q = (text: string, options: string[], correct: number, explanation: string): QuizQuestion => ({ q: text, options, correct, explanation });

// ---------------------------------------------------------------------------
// 10 ta o'quv moduli
// ---------------------------------------------------------------------------
export const MODULES: SqlModule[] = [
  {
    key: 'fundamentals',
    order: 1,
    title: "SQL in'eksiya asoslari",
    summary: "SQL in'eksiya nima, nima uchun paydo bo'ladi va qanday oqibatlarga olib keladi.",
    objectives: ["SQL in'eksiya tushunchasini ta'riflash", "Ma'lumot va buyruq aralashuvini tushunish", 'OWASP Top 10 dagi o\'rnini bilish'],
    theory: [
      "SQL in'eksiya — ilova foydalanuvchidan kelgan ma'lumotni SQL so'rov matniga to'g'ridan-to'g'ri qo'shganda paydo bo'ladigan zaiflik. Natijada ma'lumotlar bazasi foydalanuvchi matnining bir qismini ma'lumot emas, buyruq sifatida tushunishi mumkin.",
      "Asosiy sabab bitta: kod va ma'lumotning aralashishi. So'rov matni dasturchining niyatini ifodalashi kerak, foydalanuvchi qiymati esa faqat ma'lumot bo'lib qolishi kerak.",
      "OWASP Top 10 (2021) da u «A03: Injection» toifasiga kiradi. Oqibatlari: maxfiy ma'lumotlarning sizib chiqishi, autentifikatsiyani chetlab o'tish, ma'lumotlarni o'zgartirish yoki o'chirish.",
      "Yaxshi xabar: bu zaiflikning ishonchli va oddiy yechimi bor — parametrlangan so'rovlar. Keyingi modullarda buni bosqichma-bosqich ko'ramiz.",
    ],
    flow: ['Foydalanuvchi kiritadi', "Ilova SQL matniga ulaydi", "Baza matnni tahlil qiladi (parse)", "Foydalanuvchi matni buyruqqa aylanishi mumkin"],
    tables: ['products'],
    vulnerable: {
      title: 'Zaif naqsh',
      lang: 'ts',
      code: `const sql = "SELECT * FROM products WHERE id = " + req.query.id;
const { rows } = await pool.query(sql);`,
      notes: [{ line: 1, text: "req.query.id — foydalanuvchi boshqaradigan qiymat. U SQL matnining bir qismiga aylanmoqda." }],
    },
    secure: {
      title: 'Xavfsiz naqsh',
      lang: 'ts',
      code: `const id = Number.parseInt(String(req.query.id), 10);
if (!Number.isInteger(id)) return res.status(400).json({ error: "ID noto'g'ri" });
const { rows } = await pool.query('SELECT * FROM products WHERE id = $1', [id]);`,
      notes: [
        { line: 1, text: "Kiritilgan qiymat kutilgan turga keltiriladi (qo'shimcha himoya)." },
        { line: 3, text: "Asosiy himoya: qiymat $1 parametri orqali alohida yuboriladi." },
      ],
    },
    testCases: [
      { label: 'Oddiy raqam', input: '2', vulnerable: "Kutilganidek ishlaydi: 2-mahsulot qaytadi.", secure: "Kutilganidek ishlaydi: 2-mahsulot qaytadi." },
      { label: 'Raqam emas', input: 'abc', vulnerable: "Baza sintaksis xatosini qaytaradi va xato matni foydalanuvchiga ko'rsatiladi.", secure: "Ilova 400 «ID noto'g'ri» deb javob beradi, baza umuman chaqirilmaydi." },
    ],
    remediation: ["Har qanday foydalanuvchi qiymatini parametr orqali yuboring.", "Kutilgan turni tekshiring (raqam, sana, enum).", "Bazaga minimal huquqli akkaunt bilan ulaning."],
    quiz: [
      q("SQL in'eksiyaning asosiy sababi nima?", ["Sekin server", "Foydalanuvchi ma'lumotining SQL matniga qo'shilishi", "HTTPS yo'qligi", "Eski brauzer"], 1, "Muammo kod va ma'lumotning aralashishida: foydalanuvchi qiymati so'rov matnining bir qismiga aylanadi."),
      q("OWASP Top 10 (2021) da SQL in'eksiya qaysi toifada?", ['A01: Broken Access Control', 'A03: Injection', 'A07: Identification Failures', 'A10: SSRF'], 1, "SQL in'eksiya A03: Injection toifasiga kiradi."),
      q("Eng ishonchli himoya qaysi?", ["Kirishdagi qo'shtirnoqlarni o'chirish", "Parametrlangan so'rovlar", "Xato xabarlarini yashirish", "Uzun parollar"], 1, "Parametrlangan so'rovlar ma'lumot va buyruqni tuzilmaviy jihatdan ajratadi. Qolganlari faqat qo'shimcha chora."),
    ],
  },
  {
    key: 'construction',
    order: 2,
    title: "SQL so'rovlar qanday quriladi",
    summary: "Baza so'rovni qanday tahlil qiladi va parametrlar nima uchun xavfsiz.",
    objectives: ["So'rovni tahlil qilish (parsing) bosqichini tushunish", "Joy belgilari ($1, ?) vazifasini bilish", "Satr ulash va parametr farqini tushuntirish"],
    theory: [
      "Ma'lumotlar bazasi so'rovni ikki bosqichda bajaradi: avval SQL matnini tahlil qilib, bajarish rejasini tuzadi, keyin qiymatlarni qo'yib bajaradi.",
      "Satr ulashda foydalanuvchi qiymati tahlil bosqichigacha matnga qo'shiladi. Shuning uchun baza uni so'rov tuzilmasining bir qismi sifatida o'qiydi.",
      "Parametrlangan so'rovda tahlil faqat dasturchi yozgan matn bo'yicha bo'ladi. Qiymatlar keyinroq, tayyor tuzilmaga «ma'lumot» sifatida qo'yiladi va so'rov tuzilmasini o'zgartira olmaydi.",
    ],
    flow: ["SQL matni (joy belgilari bilan)", 'Tahlil va reja', "Qiymatlar alohida biriktiriladi", "Bajarish: qiymat faqat ma'lumot"],
    tables: ['users'],
    vulnerable: {
      title: "Matn ichida qiymat",
      lang: 'sql',
      code: `-- Ilova quradigan yakuniy matn (foydalanuvchi: ali_xaridor)
SELECT id, role FROM users WHERE username = 'ali_xaridor';`,
      notes: [{ line: 2, text: "Qiymat matnning ichida. Agar qiymatda maxsus belgi bo'lsa, matn tuzilmasi buziladi." }],
    },
    secure: {
      title: 'Joy belgisi bilan',
      lang: 'sql',
      code: `-- Tahlil qilinadigan matn har doim bir xil:
SELECT id, role FROM users WHERE username = $1;
-- Qiymat alohida: $1 = 'ali_xaridor'`,
      notes: [
        { line: 2, text: "Baza aynan shu matnni tahlil qiladi; foydalanuvchi bunga ta'sir qila olmaydi." },
        { line: 3, text: "Qiymat tahlildan keyin biriktiriladi." },
      ],
    },
    testCases: [
      { label: 'Oddiy nom', input: 'ali_xaridor', vulnerable: '1 ta qator topildi.', secure: '1 ta qator topildi.' },
      { label: 'Apostrofli nom', input: "o'brien_test", vulnerable: "Matn tuzilmasi buziladi → sintaksis xatosi, haqiqiy foydalanuvchi topilmaydi.", secure: "1 ta qator topildi: apostrof oddiy belgi sifatida qabul qilinadi." },
    ],
    remediation: ["So'rov matnini o'zgarmas qiling, qiymatlarni faqat joy belgilari orqali bering.", "Drayverning parametr mexanizmidan foydalaning ($1 — PostgreSQL, ? — MySQL/SQLite)."],
    quiz: [
      q("Parametrlangan so'rovda qiymat qachon biriktiriladi?", ["Tahlildan oldin, matnga qo'shiladi", "Tahlildan keyin, alohida", 'Hech qachon', 'Faqat raqamlar uchun'], 1, "Qiymat tahlildan keyin biriktiriladi, shuning uchun so'rov tuzilmasiga ta'sir qila olmaydi."),
      q("PostgreSQL'da (node-postgres) joy belgisi qanday yoziladi?", ['?', '$1', ':value', '{{value}}'], 1, "node-postgres $1, $2 … joy belgilaridan foydalanadi."),
      q("\"O'Brien\" kabi apostrofli ism parametrlangan so'rovda qanday ishlaydi?", ['Xato beradi', 'Oddiy matn sifatida to\'g\'ri topiladi', "Apostrof o'chiriladi", 'Bloklanadi'], 1, "Parametr qiymatidagi har qanday belgi oddiy ma'lumot hisoblanadi."),
    ],
  },
  {
    key: 'auth',
    order: 3,
    title: 'Zaif autentifikatsiya mantiqi',
    summary: "Kirish so'rovi satr ulash bilan qurilganda autentifikatsiya mantiqi qanday buzilishi mumkin.",
    objectives: ["Kirish so'rovidagi zaiflikni aniqlash", 'Nega parolni SQL ichida solishtirish xato ekanini tushunish', 'Xavfsiz kirish oqimini qurish'],
    theory: [
      "Ko'p eski ilovalarda kirish shunday tekshiriladi: «username VA parol mos keladigan qator bormi?». Agar so'rov satr ulash bilan qurilsa, foydalanuvchi matni WHERE shartining mantiqini o'zgartirishi mumkin va baza «ha, bor» deb javob qaytarishi mumkin.",
      "Ikkinchi xato — parolni SQL ichida oddiy matn sifatida solishtirish. Parollar hech qachon ochiq saqlanmasligi kerak: bazada faqat bcrypt/argon2 xeshi turadi.",
      "To'g'ri oqim: foydalanuvchini faqat username bo'yicha parametrlangan so'rov bilan toping, keyin parolni ilova kodida xavfsiz xesh solishtirish funksiyasi bilan tekshiring.",
    ],
    flow: ["username bo'yicha parametrlangan qidiruv", 'Foydalanuvchi topilmasa → umumiy xato', "bcrypt.compare(parol, xesh)", "Bir xil xato matni (foydalanuvchini aniqlab bo'lmaydi)"],
    tables: ['users'],
    vulnerable: {
      title: "Zaif kirish so'rovi",
      lang: 'ts',
      code: `const sql =
  "SELECT id, role FROM users WHERE username = '" + body.username +
  "' AND password = '" + body.password + "'";
const { rows } = await pool.query(sql);
if (rows.length) return startSession(rows[0]);`,
      notes: [
        { line: 2, text: "Ikkala qiymat ham shart matniga ulanmoqda — WHERE mantiqi foydalanuvchi qo'lida." },
        { line: 3, text: "Parol ochiq matn sifatida bazada solishtirilmoqda: parollar xeshlanmagan." },
        { line: 5, text: "«Qator topildimi?» degan yagona tekshiruv. Shart o'zgarsa, kirish ruxsat etiladi." },
      ],
    },
    secure: {
      title: 'Xavfsiz kirish',
      lang: 'ts',
      code: `const user = await prisma.user.findUnique({ where: { username: body.username } });
const ok = await bcrypt.compare(body.password, user?.passwordHash ?? DUMMY_HASH);
if (!user || !ok) throw new HttpError(401, "Login yoki parol noto'g'ri");
return startSession(user);`,
      notes: [
        { line: 1, text: "ORM qiymatni parametrlaydi; qidiruv faqat username bo'yicha." },
        { line: 2, text: "Parol ilovada xesh bilan solishtiriladi. Foydalanuvchi topilmasa ham soxta xesh bilan bir xil vaqt sarflanadi." },
        { line: 3, text: "Yagona umumiy xato matni — qaysi qismi noto'g'ri ekani oshkor qilinmaydi." },
      ],
    },
    testCases: [
      { label: "To'g'ri login va parol", input: "ali_xaridor / to'g'ri parol", vulnerable: 'Kirish ruxsat etiladi.', secure: 'Kirish ruxsat etiladi.' },
      { label: 'Apostrofli login', input: "o'brien_test / to'g'ri parol", vulnerable: "Sintaksis xatosi — haqiqiy foydalanuvchi kira olmaydi, xato matni ichki tafsilotlarni ko'rsatadi.", secure: 'Kirish ruxsat etiladi.' },
    ],
    remediation: ["Foydalanuvchini faqat identifikator bo'yicha parametrlangan so'rov bilan toping.", 'Parollarni bcrypt/argon2 bilan xeshlang va ilovada solishtiring.', "Kirish urinishlarini cheklang (rate limiting) va bir xil xato matnini qaytaring."],
    quiz: [
      q("Zaif kirish so'rovining asosiy xavfi nima?", ["Sekin ishlashi", "Foydalanuvchi matni WHERE shartining mantiqini o'zgartirishi mumkin", "Ko'p xotira ishlatishi", 'Faqat mobil qurilmada ishlamasligi'], 1, "Satr ulash shart mantiqini foydalanuvchiga beradi; natijada tekshiruv chetlab o'tilishi mumkin."),
      q("Parolni qanday tekshirish to'g'ri?", ["SQL ichida ochiq matn bilan solishtirish", "Ilovada bcrypt.compare bilan xeshni solishtirish", 'Base64 bilan kodlab solishtirish', 'Cookie\'da saqlash'], 1, "Bazada faqat xesh turadi; solishtirish maxsus sekin xesh funksiyasi bilan ilovada qilinadi."),
      q("Nega «Login yoki parol noto'g'ri» degan bitta umumiy xato qaytariladi?", ["Chiroyli ko'rinishi uchun", "Qaysi loginlar mavjudligini oshkor qilmaslik uchun", "Tarjimani osonlashtirish uchun", 'Server yukini kamaytirish uchun'], 1, "Alohida xatolar foydalanuvchilar ro'yxatini aniqlashga yordam beradi."),
    ],
  },
  {
    key: 'search',
    order: 4,
    title: "Xavfsiz bo'lmagan qidiruv so'rovi",
    summary: "LIKE/ILIKE qidiruvlari, maxsus belgilar va saralash parametrlari.",
    objectives: ['Qidiruv funksiyasidagi satr ulashni topish', "LIKE uchun maxsus belgilarni (%, _) to'g'ri qayta ishlash", "Saralash ustunlari uchun ruxsat ro'yxatini qo'llash"],
    theory: [
      "Qidiruv — eng ko'p zaiflik uchraydigan joylardan biri, chunki u erkin matn qabul qiladi va dasturchilar ko'pincha `'%' + q + '%'` ko'rinishida tez yozib qo'yishadi.",
      "Parametrlash bu yerda ham ishlaydi: `ILIKE '%' || $1 || '%'`. Qo'shimcha nuance: LIKE ichida % va _ belgilari maxsus ma'noga ega. Ular xavfsizlik muammosi emas, lekin natijani buzishi mumkin — kerak bo'lsa, ularni ekranlang (escape).",
      "Saralash (ORDER BY) va ustun nomlarini parametr qilib bo'lmaydi. Ularni faqat oldindan belgilangan ruxsat ro'yxatidan tanlang.",
    ],
    flow: ['Qidiruv matni q', "Uzunlik va turini tekshirish", "ILIKE '%' || $1 || '%' parametr bilan", "Saralash — faqat ruxsat ro'yxatidan"],
    tables: ['products'],
    vulnerable: {
      title: 'Zaif qidiruv',
      lang: 'ts',
      code: `app.get('/search', async (req, res) => {
  const sql = "SELECT id, name, price FROM products " +
              "WHERE name ILIKE '%" + req.query.q + "%' " +
              "ORDER BY " + req.query.sort;
  res.json((await pool.query(sql)).rows);
});`,
      notes: [
        { line: 3, text: "Qidiruv matni satr ulash bilan qo'shilgan." },
        { line: 4, text: "Saralash ustuni ham to'g'ridan-to'g'ri ulangan — identifikatorlarni parametrlab bo'lmaydi, lekin ulash ham mumkin emas." },
      ],
    },
    secure: {
      title: 'Xavfsiz qidiruv',
      lang: 'ts',
      code: `const SORT = { name: 'name', price: 'price' } as const;
app.get('/search', async (req, res) => {
  const q = String(req.query.q ?? '').slice(0, 100);
  const sort = SORT[req.query.sort as keyof typeof SORT] ?? 'name';
  const items = await prisma.product.findMany({
    where: { name: { contains: q, mode: 'insensitive' } },
    orderBy: { [sort]: 'asc' },
    take: 50,
  });
  res.json(items);
});`,
      notes: [
        { line: 3, text: "Uzunlik cheklangan — qo'shimcha himoya va resurslarni tejash." },
        { line: 4, text: "Saralash faqat ruxsat ro'yxatidan." },
        { line: 6, text: "contains — Prisma qiymatni parametrlaydi." },
        { line: 8, text: "Natijalar soni cheklangan (sahifalash)." },
      ],
    },
    testCases: [
      { label: 'Oddiy qidiruv', input: 'klaviatura', vulnerable: '1 ta mahsulot.', secure: '1 ta mahsulot.' },
      { label: 'Apostrofli qidiruv', input: "O'Brien", vulnerable: "Sintaksis xatosi, foydalanuvchi bazaning xato matnini ko'radi.", secure: "1 ta mahsulot: «O'Brien krujkasi»." },
      { label: "Noma'lum saralash", input: 'sort=rating', vulnerable: "Baza xatosi: ustun topilmadi (ichki tuzilma oshkor bo'ladi).", secure: "Standart saralash (name) qo'llanadi, xato yo'q." },
    ],
    remediation: ["Qidiruv matnini parametr orqali bering yoki ORM metodlaridan foydalaning.", "Saralash va ustun nomlari uchun faqat ruxsat ro'yxati.", "Uzunlik va natijalar sonini cheklang."],
    quiz: [
      q("ORDER BY ustunini qanday xavfsiz qilish mumkin?", ['Parametr $1 bilan', "Ruxsat etilgan ustunlar ro'yxatidan tanlash", "Qo'shtirnoq ichiga olish", 'Base64 bilan kodlash'], 1, "Identifikatorlarni parametr qilib bo'lmaydi, faqat ruxsat ro'yxati ishonchli."),
      q("LIKE ichidagi % va _ belgilari nima?", ["Xavfsizlik teshigi", "Maxsus shablon belgilari — kerak bo'lsa ekranlanadi", "Taqiqlangan belgilar", 'Izoh belgilari'], 1, "Ular shablon belgilari; parametrlangan so'rovda xavfsizlik muammosi emas, lekin natijaga ta'sir qiladi."),
      q("Prisma'da qaysi qidiruv xavfsiz?", ["$queryRawUnsafe(`...${q}...`)", "findMany({ where: { name: { contains: q } } })", "eval(q)", "$executeRawUnsafe(q)"], 1, "findMany qiymatlarni o'zi parametrlaydi."),
    ],
  },
  {
    key: 'errors',
    order: 5,
    title: "Ma'lumotlar bazasi xatolarining oshkor bo'lishi",
    summary: "Batafsil xato xabarlari nima uchun xavfli va xatolarni qanday xavfsiz qayta ishlash kerak.",
    objectives: ["Xato xabarlari orqali ma'lumot sizishini tushunish", 'Xavfsiz xato javobini qurish', "Xatolarni to'g'ri jurnalga yozish"],
    theory: [
      "Ishlab chiqish paytida batafsil xato foydali, lekin foydalanuvchiga ko'rsatilsa, u jadval va ustun nomlari, SQL matni, drayver versiyasi kabi ichki tafsilotlarni oshkor qiladi.",
      "Bu ma'lumot hujumchiga ilova tuzilmasini o'rganishni osonlashtiradi. Xato asosidagi (error-based) zaifliklar aynan shu oshkor bo'lishga tayanadi.",
      "To'g'ri yondashuv: foydalanuvchiga umumiy xabar va so'rov identifikatori, tafsilotlar esa faqat server jurnaliga. Jurnalga ham maxfiy qiymatlar (parollar, tokenlar) yozilmaydi.",
    ],
    flow: ["Bazada xato", "Server jurnaliga: xato + so'rov ID", "Foydalanuvchiga: «Serverda ichki xato» + so'rov ID", 'Monitoring va ogohlantirish'],
    tables: ['products'],
    vulnerable: {
      title: 'Zaif xato ishlovi',
      lang: 'ts',
      code: `app.use((err, req, res, next) => {
  res.status(500).json({
    error: err.message,
    stack: err.stack,
    query: err.query,
  });
});`,
      notes: [
        { line: 3, text: "Bazaning xom xato matni — jadval/ustun nomlari va SQL parchalari ko'rinadi." },
        { line: 4, text: "Stack trace fayl yo'llari va kutubxona versiyalarini oshkor qiladi." },
        { line: 5, text: "SQL matnining o'zi foydalanuvchiga qaytarilmoqda." },
      ],
    },
    secure: {
      title: 'Xavfsiz xato ishlovi',
      lang: 'ts',
      code: `app.use((err, req, res, next) => {
  const requestId = crypto.randomUUID();
  logger.error({ requestId, code: err.code, route: req.path }, 'db error');
  res.status(500).json({ error: 'Serverda ichki xato', requestId });
});`,
      notes: [
        { line: 3, text: "Tafsilotlar faqat server jurnaliga; maxfiy qiymatlar yozilmaydi." },
        { line: 4, text: "Foydalanuvchi umumiy xabar va murojaat uchun ID oladi." },
      ],
    },
    testCases: [
      { label: "Mavjud bo'lmagan ustun bo'yicha saralash", input: 'sort=rating', vulnerable: "Javobda «column \"rating\" does not exist» va SQL matni ko'rinadi.", secure: "Javob: «Serverda ichki xato» + requestId. Tafsilot faqat jurnalda." },
    ],
    remediation: ["Productionda xom xato, stack trace va SQL matnini qaytarmang.", "So'rov ID bilan markazlashgan jurnal yuriting.", "Maxfiy ma'lumotlarni jurnalga yozmang."],
    quiz: [
      q("Foydalanuvchiga qaysi javob xavfsiz?", ["err.message va err.stack", "Umumiy xabar va so'rov ID", "SQL matni", "Bazaning versiyasi"], 1, "Ichki tafsilotlar faqat jurnalda qolishi kerak."),
      q("Batafsil xato xabari nima uchun xavfli?", ["Ekran sig'maydi", "Ilovaning ichki tuzilmasini oshkor qiladi", 'Sekin ishlaydi', 'Tarjima qilinmaydi'], 1, "Jadval/ustun nomlari va SQL parchalari hujumchiga yo'l ko'rsatadi."),
      q("Jurnalga nimani yozmaslik kerak?", ["So'rov ID", 'Xato kodi', 'Parollar va tokenlar', "Marshrut nomi"], 2, "Maxfiy qiymatlar jurnalga tushmasligi kerak."),
    ],
  },
  {
    key: 'blind',
    order: 6,
    title: "Ko'r (blind) SQL in'eksiya tushunchalari",
    summary: "Natija ko'rinmasa ham, javoblardagi farqlar qanday qilib ma'lumot sizdirishi mumkin.",
    objectives: ["Mantiqiy (boolean) va vaqtga asoslangan yon kanal tushunchasini bilish", "Javob farqlari nima uchun xavfli ekanini tushunish", 'Asosiy va qo\'shimcha himoya choralarini bilish'],
    theory: [
      "Ba'zan zaif so'rov natijasi sahifada ko'rinmaydi. Lekin ilova ikki xil holatda ikki xil javob qaytarsa (masalan, «Topildi» va «Topilmadi»), shu farqning o'zi «ha/yo'q» savollariga javob beruvchi yon kanalga aylanishi mumkin. Bu mantiqiy (boolean) ko'r in'eksiya deyiladi.",
      "Vaqtga asoslangan variantda farq javob vaqtida bo'ladi: so'rov ba'zan sekinroq bajarilsa, vaqt farqi ham ma'lumot tashishi mumkin.",
      "Muhimi: ko'r in'eksiyaning sababi oddiy SQL in'eksiyaniki bilan bir xil — satr ulash. Shuning uchun yechim ham bir xil: parametrlangan so'rovlar. Qo'shimcha choralar: so'rovlarga vaqt chegarasi (statement_timeout), so'rovlar sonini cheklash va monitoring.",
    ],
    flow: ["Zaif so'rov", "Javob ikki xil (matn yoki vaqt)", "Farq yon kanalga aylanadi", "Himoya: parametrlash + vaqt chegarasi + rate limit"],
    tables: ['products'],
    vulnerable: {
      title: 'Zaif tekshiruv endpointi',
      lang: 'ts',
      code: `app.get('/api/products/exists', async (req, res) => {
  const sql = "SELECT 1 FROM products WHERE name = '" + req.query.name + "'";
  const { rowCount } = await pool.query(sql);
  res.json({ exists: rowCount > 0 });
});`,
      notes: [
        { line: 2, text: "Satr ulash — asosiy sabab." },
        { line: 4, text: "Natija ko'rinmaydi, faqat true/false qaytadi. Lekin bu farq yon kanal bo'lib xizmat qilishi mumkin." },
      ],
    },
    secure: {
      title: 'Xavfsiz tekshiruv endpointi',
      lang: 'ts',
      code: `app.get('/api/products/exists', rateLimit('exists', 30, 60), async (req, res) => {
  const name = String(req.query.name ?? '').slice(0, 100);
  const count = await prisma.product.count({ where: { name } });
  res.json({ exists: count > 0 });
});
// Bazada: ALTER ROLE app_user SET statement_timeout = '2s';`,
      notes: [
        { line: 1, text: "So'rovlar soni cheklangan — ko'p sonli savollarni sekinlashtiradi." },
        { line: 3, text: "Asosiy himoya: qiymat parametr sifatida (Prisma count)." },
        { line: 6, text: "Har bir so'rovga vaqt chegarasi — uzoq bajariladigan so'rovlar to'xtatiladi." },
      ],
    },
    testCases: [
      { label: 'Mavjud mahsulot', input: 'Xavfsiz klaviatura', vulnerable: 'exists: true', secure: 'exists: true' },
      { label: "Mavjud bo'lmagan mahsulot", input: 'Planshet', vulnerable: 'exists: false', secure: 'exists: false' },
      { label: 'Apostrofli nom', input: "O'Brien krujkasi", vulnerable: "Sintaksis xatosi → 500. Ilova kutilmagan uchinchi holatga tushadi.", secure: "exists: true — apostrof oddiy belgi." },
    ],
    remediation: ["Asosiy yechim — parametrlangan so'rovlar.", 'statement_timeout bilan so\'rov vaqtini cheklang.', "Rate limiting va g'ayrioddiy so'rovlar oqimini monitoring qiling."],
    quiz: [
      q("Mantiqiy ko'r in'eksiyada ma'lumot qanday sizadi?", ["To'g'ridan-to'g'ri sahifada", "Ilova javoblaridagi farq orqali", 'Email orqali', 'Cookie orqali'], 1, "Ikki xil javob «ha/yo'q» savoliga javob beruvchi yon kanal bo'ladi."),
      q("Ko'r in'eksiyaning asosiy yechimi?", ['Javoblarni sekinlashtirish', "Parametrlangan so'rovlar", 'CAPTCHA', "Sahifani yashirish"], 1, "Sabab bir xil — satr ulash; yechim ham bir xil."),
      q("statement_timeout nima uchun foydali?", ["Parollarni xeshlaydi", "Uzoq bajariladigan so'rovlarni to'xtatadi", "Jadvallarni shifrlaydi", 'Indeks yaratadi'], 1, "Vaqtga asoslangan yon kanallarni va resurs suiiste'molini cheklaydi (qo'shimcha chora)."),
    ],
  },
  {
    key: 'union',
    order: 7,
    title: "UNION asosidagi in'eksiya tushunchalari",
    summary: "Xavfsiz bo'lmagan so'rov tuzilmasi natijalar to'plamining kutilmagan tarzda kengayishiga qanday olib kelishi mumkin.",
    objectives: ["UNION operatorining vazifasini tushunish", "Nega zaif so'rov boshqa jadval ma'lumotlarini qaytarishi mumkinligini tushuntirish", "Minimal huquq tamoyilini qo'llash"],
    theory: [
      "UNION operatori ikki SELECT natijasini bitta ro'yxatga birlashtiradi. Bu oddiy va foydali SQL imkoniyati.",
      "Agar ro'yxat sahifasining so'rovi satr ulash bilan qurilgan bo'lsa, foydalanuvchi matni so'rov tuzilmasini kengaytirib, natijaga dasturchi ko'zda tutmagan boshqa jadval qatorlarini qo'shishi mumkin. Natijada mahsulotlar ro'yxati o'rnida, masalan, foydalanuvchilar ma'lumoti ko'rinib qolishi mumkin.",
      "Ikki qatlamli himoya: (1) parametrlash — tuzilma o'zgarmaydi; (2) minimal huquq — ilovaning DB akkaunti faqat kerakli jadval va ustunlarga kira oladi, shuning uchun hatto xato bo'lsa ham zarar cheklanadi.",
    ],
    flow: ["Ro'yxat so'rovi", "Satr ulash → tuzilma kengayishi mumkin", "Natijaga boshqa jadval qatorlari qo'shilishi mumkin", "Himoya: parametrlash + minimal huquqli rol"],
    tables: ['products', 'users'],
    vulnerable: {
      title: "Zaif ro'yxat so'rovi",
      lang: 'ts',
      code: `app.get('/api/products', async (req, res) => {
  const sql = "SELECT name, description FROM products WHERE category = '" +
              req.query.category + "'";
  res.json((await pool.query(sql)).rows);
});
-- Ilova akkaunti: superuser (barcha jadvallarga ruxsat)`,
      notes: [
        { line: 3, text: "Satr ulash — so'rov tuzilmasi foydalanuvchi qo'lida." },
        { line: 4, text: "Natija qanday bo'lsa, shundayligicha qaytariladi." },
        { line: 6, text: "Ortiqcha huquqli akkaunt: xato bo'lsa, users jadvali ham yetib boriladi." },
      ],
    },
    secure: {
      title: "Xavfsiz ro'yxat + minimal huquq",
      lang: 'ts',
      code: `app.get('/api/products', async (req, res) => {
  const items = await prisma.product.findMany({
    where: { category: String(req.query.category ?? '') },
    select: { name: true, description: true },
  });
  res.json(items);
});
-- GRANT SELECT (name, description, price, category) ON products TO app_user;`,
      notes: [
        { line: 3, text: "Qiymat parametr sifatida — tuzilmani o'zgartirib bo'lmaydi." },
        { line: 4, text: "Faqat kerakli ustunlar qaytariladi." },
        { line: 8, text: "Ilova roli faqat kerakli ustunlarni o'qiy oladi; users jadvaliga kirish yo'q." },
      ],
    },
    testCases: [
      { label: 'Mavjud toifa', input: 'klaviaturalar', vulnerable: 'Mahsulotlar ro\'yxati.', secure: "Mahsulotlar ro'yxati." },
      { label: 'Apostrofli toifa', input: "bolalar'", vulnerable: "Sintaksis xatosi → 500, xato matni ko'rinadi.", secure: "Bo'sh ro'yxat — bunday toifa yo'q, xato yo'q." },
    ],
    remediation: ["Parametrlash yoki ORM.", "Ilova uchun minimal huquqli alohida DB roli (GRANT faqat kerakli ustunlarga).", "Javobda faqat kerakli maydonlarni qaytaring (select)."],
    quiz: [
      q('UNION operatori nima qiladi?', ["Jadvalni o'chiradi", 'Ikki SELECT natijasini birlashtiradi', 'Indeks yaratadi', 'Tranzaksiya ochadi'], 1, "UNION — oddiy SQL imkoniyati; xavf faqat so'rov tuzilmasi foydalanuvchiga ochiq bo'lsa paydo bo'ladi."),
      q("Minimal huquq tamoyili qanday yordam beradi?", ["Zaiflikni butunlay yo'qotadi", "Xato bo'lsa ham zararni cheklaydi", "So'rovni tezlashtiradi", "Parolni xeshlaydi"], 1, "Bu qo'shimcha qatlam: asosiy himoya baribir parametrlash."),
      q("Javobda faqat kerakli ustunlarni qaytarish uchun Prisma'da nima ishlatiladi?", ['include', 'select', 'orderBy', 'take'], 1, "select faqat ko'rsatilgan maydonlarni qaytaradi."),
    ],
  },
  {
    key: 'second-order',
    order: 8,
    title: "Ikkinchi tartibli (second-order) SQL in'eksiya",
    summary: "Xavfsiz saqlangan ma'lumot keyinroq boshqa so'rovda xavfli ishlatilganda.",
    objectives: ["Ikkinchi tartibli in'eksiya oqimini tushunish", "«Bazadagi ma'lumot ishonchli» degan xato fikrni rad etish", 'Har bir so\'rovni alohida himoyalash'],
    theory: [
      "Birinchi bosqichda foydalanuvchi ma'lumoti to'g'ri, parametrlangan so'rov bilan bazaga saqlanadi — bu yerda zaiflik yo'q.",
      "Ikkinchi bosqichda boshqa funksiya (masalan, hisobot yoki fon jarayoni) o'sha qiymatni bazadan o'qiydi va uni «bizning bazamizdan keldi, demak ishonchli» deb o'ylab, yangi so'rovga satr ulash bilan qo'shadi. Zaiflik aynan shu ikkinchi so'rovda.",
      "Qoida: ma'lumot qayerdan kelganidan qat'i nazar (forma, baza, fayl, boshqa servis), har bir so'rovda parametrlash ishlatiladi.",
    ],
    flow: ["1-bosqich: ro'yxatdan o'tish — parametrlangan INSERT (xavfsiz)", 'Qiymat bazada saqlanadi', "2-bosqich: hisobot — qiymat bazadan o'qiladi", "Satr ulash bilan yangi so'rov (zaif nuqta)"],
    tables: ['users', 'orders'],
    vulnerable: {
      title: "Zaif hisobot funksiyasi",
      lang: 'ts',
      code: `// 1-bosqich (xavfsiz): await pool.query('INSERT INTO users(username) VALUES ($1)', [name]);

async function ordersReport(userId: number) {
  const { rows: [u] } = await pool.query('SELECT username FROM users WHERE id = $1', [userId]);
  const sql = "SELECT id, total FROM orders o JOIN users u ON u.id = o.user_id " +
              "WHERE u.username = '" + u.username + "'";
  return (await pool.query(sql)).rows;
}`,
      notes: [
        { line: 1, text: "Saqlash bosqichi to'g'ri — bu yerda muammo yo'q." },
        { line: 4, text: "Bu so'rov ham xavfsiz." },
        { line: 6, text: "Zaif nuqta: bazadan kelgan username ishonchli deb satrga ulanmoqda." },
      ],
    },
    secure: {
      title: 'Xavfsiz hisobot funksiyasi',
      lang: 'ts',
      code: `async function ordersReport(userId: number) {
  return prisma.order.findMany({
    where: { userId },
    select: { id: true, total: true },
  });
}`,
      notes: [
        { line: 3, text: "Username umuman kerak emas: ishonchli kalit (userId) bo'yicha parametrlangan so'rov." },
      ],
    },
    testCases: [
      { label: 'Oddiy foydalanuvchi', input: 'username = ali_xaridor', vulnerable: '1 ta buyurtma.', secure: '1 ta buyurtma.' },
      { label: 'Apostrofli foydalanuvchi', input: "username = o'brien_test", vulnerable: "Ro'yxatdan o'tish ishlaydi, lekin hisobot sintaksis xatosi bilan yiqiladi.", secure: '1 ta buyurtma — hisobot ishlaydi.' },
    ],
    remediation: ["Bazadan o'qilgan qiymatlarni ham parametr orqali bering.", "Iloji bo'lsa, matnli maydonlar o'rniga ichki ID kalitlardan foydalaning.", 'Fon jarayonlari va hisobotlarni ham kod tahlilidan o\'tkazing.'],
    quiz: [
      q("Ikkinchi tartibli in'eksiyada zaiflik qayerda?", ["Ma'lumotni saqlashda", "Saqlangan qiymat keyinroq satr ulash bilan ishlatilganda", 'Brauzerda', 'DNS da'], 1, "Saqlash xavfsiz bo'lishi mumkin; muammo keyingi so'rovda."),
      q("Bazadan o'qilgan qiymat ishonchlimi?", ["Ha, har doim", "Yo'q — har bir so'rovda parametrlash kerak", 'Faqat admin uchun', 'Faqat raqamlar'], 1, "Qiymat manbasidan qat'i nazar parametrlanadi."),
      q("Hisobot funksiyasini qanday qilib xavfsizroq qilish mumkin?", ["Username bo'yicha satr ulash", 'Ichki userId bo\'yicha parametrlangan so\'rov', "Apostroflarni o'chirish", 'Hisobotni o\'chirish'], 1, "Ishonchli kalit + parametrlash."),
    ],
  },
  {
    key: 'prepared',
    order: 9,
    title: "Tayyorlangan so'rovlar (prepared statements)",
    summary: "Parametrlash amalda: node-postgres, Prisma $queryRaw, Prisma.sql va ORM metodlari.",
    objectives: ["Har bir drayverda parametrlashni to'g'ri yozish", "$queryRaw va $queryRawUnsafe farqini bilish", "Dinamik so'rovni xavfsiz yig'ish (Prisma.sql, Prisma.join)"],
    theory: [
      "Tayyorlangan so'rov (prepared statement) — SQL matni bir marta tahlil qilinadi, qiymatlar esa har safar alohida yuboriladi. node-postgres'da `pool.query(text, values)` aynan shunday ishlaydi.",
      "Prisma'da: ORM metodlari (findMany, create, update…) doim xavfsiz. Xom SQL kerak bo'lsa — `$queryRaw` tegli shablon. `$queryRawUnsafe` faqat qiymatlar alohida argument sifatida berilganda xavfsiz, shablon satri bilan esa hech qachon.",
      "Dinamik shartlar kerak bo'lsa, `Prisma.sql` bo'laklari va `Prisma.join` dan foydalaning — ular ham qiymatlarni parametrlaydi.",
    ],
    flow: ["Doimiy SQL matni", 'Qiymatlar massivi', 'Drayver: PREPARE + EXECUTE', "Natija"],
    tables: ['products'],
    vulnerable: {
      title: "Noto'g'ri «xavfsizlik» urinishlari",
      lang: 'ts',
      code: `// 1) Qo'lda tozalash — ishonchsiz
const safe = q.replace(/'/g, "''");
await prisma.$queryRawUnsafe(\`SELECT * FROM products WHERE name = '\${safe}'\`);

// 2) Unsafe metod + shablon satri
await prisma.$queryRawUnsafe(\`SELECT * FROM products WHERE id = \${id}\`);`,
      notes: [
        { line: 2, text: "Qo'lda ekranlash — mo'rt usul: kodlash, drayver sozlamalari va chekka holatlar tufayli osongina xato bo'ladi." },
        { line: 6, text: "Unsafe metod + backtick = satr ulash." },
      ],
    },
    secure: {
      title: "To'g'ri usullar",
      lang: 'ts',
      code: `// node-postgres
await pool.query('SELECT * FROM products WHERE name = $1', [q]);

// Prisma tegli shablon
await prisma.$queryRaw\`SELECT * FROM products WHERE name = \${q}\`;

// Unsafe metod, lekin qiymat alohida argumentda
await prisma.$queryRawUnsafe('SELECT * FROM products WHERE id = $1', id);

// Dinamik ro'yxat
await prisma.$queryRaw\`SELECT * FROM products WHERE id IN (\${Prisma.join(ids)})\`;`,
      notes: [
        { line: 2, text: "Qiymatlar massivi alohida — klassik prepared statement." },
        { line: 5, text: "Tegli shablon: ${q} avtomatik parametrga aylanadi." },
        { line: 8, text: "Unsafe metod faqat shu shaklda xavfsiz: matn doimiy, qiymat alohida argument." },
        { line: 11, text: "Prisma.join har bir elementni alohida parametr qiladi." },
      ],
    },
    testCases: [
      { label: "Apostrofli nom (to'g'ri usul)", input: "O'Brien krujkasi", vulnerable: "Qo'lda tozalash: ba'zi holatlarda ishlaydi, ba'zilarida yo'q — ishonchsiz.", secure: "Har doim to'g'ri: 1 ta mahsulot." },
    ],
    remediation: ["ORM metodlarini birinchi tanlov qiling.", "Xom SQL uchun faqat $queryRaw tegli shablon yoki qiymatlar alohida argumentda.", "Qo'lda ekranlashga tayanmang.", "Kod tahlilida $queryRawUnsafe/$executeRawUnsafe ni qidirib tekshiring."],
    quiz: [
      q("Qaysi Prisma chaqiruvi xavfsiz?", ["$queryRawUnsafe(`... ${q}`)", "$queryRaw`... ${q}`", "$executeRawUnsafe(`... ${q}`)", 'Hech qaysi'], 1, "Tegli shablon qiymatni parametrga aylantiradi."),
      q("Qo'lda apostrofni ikkilantirish (replace) nima uchun yomon?", ['Sekin', "Mo'rt va ishonchsiz — chekka holatlarda buziladi", 'Taqiqlangan', "Hech qanday farqi yo'q"], 1, "To'g'ri yechim — parametrlash, qo'lda ekranlash emas."),
      q("IN (...) ro'yxatini Prisma'da xavfsiz qurish uchun?", ["ids.join(',') ni ulash", "Prisma.join(ids)", "JSON.stringify(ids)", "eval"], 1, "Prisma.join har bir elementni parametr qiladi."),
    ],
  },
  {
    key: 'secure-design',
    order: 10,
    title: "Xavfsiz ma'lumotlar bazasi dizayni",
    summary: "Chuqur himoya: minimal huquq, tekshiruv, xato ishlovi, jurnal va testlar.",
    objectives: ["Chuqur himoya (defense in depth) qatlamlarini sanash", 'Ilova uchun minimal huquqli rolni loyihalash', "Xavfsizlik testlarini rejalashtirish"],
    theory: [
      "Parametrlash — asosiy himoya, lekin yagona emas. Chuqur himoya bir nechta qatlamdan iborat, shunda bitta xato butun tizimni ochib qo'ymaydi.",
      "Qatlamlar: (1) parametrlash yoki ORM; (2) kirishni tekshirish (tur, uzunlik, ruxsat ro'yxati); (3) minimal huquqli DB roli; (4) xavfsiz xato ishlovi; (5) maxfiy ma'lumotlarsiz jurnal; (6) avtomatik testlar va kod tahlili (SAST, masalan, $queryRawUnsafe ni qidirish).",
      "Ilova roli jadval egasi bo'lmasligi, DDL (CREATE/DROP) huquqiga ega bo'lmasligi va faqat kerakli jadvallarga kerakli amallar bilan kirishi kerak.",
    ],
    flow: ['Kirishni tekshirish', "Parametrlangan so'rov / ORM", 'Minimal huquqli rol', 'Xavfsiz xato + jurnal', 'Testlar va monitoring'],
    tables: ['users', 'products', 'orders'],
    vulnerable: {
      title: "Zaif sozlamalar",
      lang: 'sql',
      code: `-- Ilova superuser sifatida ulanadi
DATABASE_URL=postgresql://postgres:postgres@db:5432/shop
-- Ilova roli barcha jadvallarning egasi va DROP qila oladi`,
      notes: [
        { line: 2, text: "Superuser + standart parol: har qanday xato butun bazani xavf ostiga qo'yadi." },
      ],
    },
    secure: {
      title: "Minimal huquqli rol",
      lang: 'sql',
      code: `CREATE ROLE app_user LOGIN PASSWORD '<maxfiy, .env da>';
GRANT SELECT ON products TO app_user;
GRANT SELECT, INSERT ON orders TO app_user;
GRANT SELECT (id, username, role, password_hash) ON users TO app_user;
ALTER ROLE app_user SET statement_timeout = '2s';
-- Migratsiyalar alohida, kuchliroq rol bilan bajariladi`,
      notes: [
        { line: 1, text: "Ilova uchun alohida rol; parol koddan tashqarida saqlanadi." },
        { line: 2, text: "Har bir jadvalga faqat kerakli amallar." },
        { line: 5, text: "So'rovlarga vaqt chegarasi." },
        { line: 6, text: "DDL huquqlari ilova rolida yo'q." },
      ],
    },
    testCases: [
      { label: "Ilova tasodifan DROP chaqirsa", input: 'DROP TABLE products', vulnerable: "Superuser — jadval o'chiriladi.", secure: "permission denied — minimal huquqli rol bunga yo'l qo'ymaydi." },
    ],
    remediation: ["Alohida minimal huquqli DB roli.", "Kirishni tekshirish + parametrlash.", "Xavfsiz xato ishlovi va jurnal.", "CI da SAST va xavfsizlik testlari."],
    quiz: [
      q("Chuqur himoya nima?", ['Bitta kuchli parol', "Bir nechta mustaqil himoya qatlami", "Faqat firewall", 'Faqat HTTPS'], 1, "Bir qatlam ishlamasa, keyingisi zararni cheklaydi."),
      q("Ilova DB roliga qaysi huquq kerak emas?", ['SELECT', 'INSERT', 'DROP TABLE', "Hech biri"], 2, "DDL huquqlari migratsiya rolida bo'ladi, ilova rolida emas."),
      q("Kod tahlilida nimani qidirish foydali?", ['console.log', '$queryRawUnsafe va $executeRawUnsafe', 'CSS fayllar', 'README'], 1, "Bu metodlar satr ulash xavfi bor joylarni ko'rsatadi."),
    ],
  },
];

// ---------------------------------------------------------------------------
// 10 ta amaliy mashq (3 Boshlang'ich, 3 Oson, 2 O'rta, 1 Qiyin, 1 Ekspert)
// ---------------------------------------------------------------------------
export const EXERCISES: SqlExercise[] = [
  {
    slug: 'sql-spot-concat',
    moduleKey: 'fundamentals',
    title: 'Zaif qatorni toping',
    difficulty: 'BEGINNER',
    timeLimitMin: 10,
    description: "Mahsulot sahifasi kodini o'qing va zaiflik qaysi qatorda ekanini aniqlang.",
    objective: "Satr ulash orqali yuzaga keladigan SQL in'eksiya manbasini topish.",
    prompt: 'Qaysi qator zaiflikning asosiy sababi?',
    code: {
      title: 'product.ts',
      lang: 'ts',
      code: `app.get('/product', async (req, res) => {
  const id = req.query.id;
  const sql = "SELECT name, price FROM products WHERE id = " + id;
  const { rows } = await pool.query(sql);
  res.json(rows[0] ?? null);
});`,
      notes: [],
    },
    options: [{ label: '2-qator: id o\'zgaruvchisini olish' }, { label: '3-qator: SQL matnini satr ulash bilan qurish' }, { label: "4-qator: so'rovni bajarish" }, { label: '5-qator: javob qaytarish' }],
    correct: 1,
    explanation: "Foydalanuvchi qiymati 3-qatorda SQL matniga ulanmoqda. 4-qator shunchaki tayyor (allaqachon zaif) matnni bajaradi.",
    hints: ["Foydalanuvchi qiymati qaysi qatorda so'rov matni bilan uchrashadi?", "«+» belgisi bilan matn va o'zgaruvchi qo'shilayotgan joyga qarang.", "pool.query muammo emas — u faqat oldingi qatorda qurilgan matnni bajaradi."],
    remediation: "pool.query('SELECT name, price FROM products WHERE id = $1', [id]) ko'rinishida parametrlang.",
  },
  {
    slug: 'sql-choose-param',
    moduleKey: 'construction',
    title: "Parametrlangan so'rovni tanlang",
    difficulty: 'BEGINNER',
    timeLimitMin: 10,
    description: "To'rtta variantdan qaysi biri foydalanuvchi qiymatini ma'lumot sifatida yuborishini aniqlang.",
    objective: 'Parametrlangan so\'rov sintaksisini tanish.',
    prompt: "Qaysi variant xavfsiz?",
    options: [
      { label: 'A', code: `pool.query("SELECT * FROM users WHERE username = '" + name + "'")` },
      { label: 'B', code: "pool.query(`SELECT * FROM users WHERE username = '${name}'`)" },
      { label: 'C', code: `pool.query('SELECT * FROM users WHERE username = $1', [name])` },
      { label: 'D', code: `pool.query('SELECT * FROM users WHERE username = ' + JSON.stringify(name))` },
    ],
    correct: 2,
    explanation: "C variantda SQL matni doimiy, qiymat esa ikkinchi argumentda alohida yuboriladi. A, B va D — barchasi har xil ko'rinishdagi satr ulash.",
    hints: ["Qaysi variantda SQL matni foydalanuvchi qiymatidan qat'i nazar doim bir xil?", "Shablon satri (backtick) va JSON.stringify ham qiymatni matnga qo'shadi.", "pool.query ning ikkinchi argumenti nima uchun mo'ljallangan?"],
    remediation: "Doim pool.query(text, values) shaklidan foydalaning.",
  },
  {
    slug: 'sql-apostrophe-root',
    moduleKey: 'search',
    title: "O'Brien muammosi",
    difficulty: 'BEGINNER',
    timeLimitMin: 10,
    description: "Mijoz «O'Brien krujkasi»ni qidirganda sahifa 500 xatosini beradi, boshqa qidiruvlar ishlaydi. Sababini aniqlang.",
    objective: "Oddiy foydalanuvchi ma'lumotidagi buzilish orqali satr ulashni tanish.",
    prompt: 'Eng to\'g\'ri tashxis qaysi?',
    code: {
      title: 'Jurnaldagi xato (qisqartirilgan)',
      lang: 'sql',
      code: `ERROR: syntax error at or near "Brien"
QUERY: SELECT id, name FROM products WHERE name ILIKE '%O'Brien%'`,
      notes: [],
    },
    options: [
      { label: "Mahsulot bazada yo'q" },
      { label: "Qidiruv matni so'rovga satr ulash bilan qo'shilgan va apostrof so'rov tuzilmasini buzdi" },
      { label: 'Server xotirasi tugagan' },
      { label: "Brauzer apostrofni noto'g'ri yuborgan" },
    ],
    correct: 1,
    explanation: "Apostrof SQL'dagi matn chegarasini yopdi, chunki qiymat matnga ulangan edi. Bu xuddi in'eksiya sababining o'zi: oddiy ma'lumot ham so'rov tuzilmasini o'zgartiryapti. Bunday xatolar ko'pincha zaiflikning birinchi belgisidir.",
    hints: ["Jurnaldagi QUERY qatorida qo'shtirnoqlar qanday joylashganiga qarang.", "Apostrof SQL'da matn boshlanishi va tugashini bildiradi.", "Agar qiymat parametr sifatida yuborilganda, u matn ichida ko'rinarmidi?"],
    remediation: "ILIKE '%' || $1 || '%' bilan parametrlang yoki Prisma contains dan foydalaning.",
  },
  {
    slug: 'sql-login-logic',
    moduleKey: 'auth',
    title: 'Kirish mantiqining tahlili',
    difficulty: 'EASY',
    timeLimitMin: 15,
    description: "Eski kirish funksiyasini tahlil qiling va asosiy xavfni aniqlang.",
    objective: "Zaif autentifikatsiya so'rovining oqibatini tushunish.",
    prompt: 'Bu kodning eng jiddiy xavfi nima?',
    code: {
      title: 'login.ts',
      lang: 'ts',
      code: `const sql = "SELECT id FROM users WHERE username = '" + u +
            "' AND password = '" + p + "'";
const { rows } = await pool.query(sql);
if (rows.length > 0) loginAs(rows[0].id);`,
      notes: [],
    },
    options: [
      { label: "Kod sekin ishlaydi" },
      { label: "Foydalanuvchi matni WHERE shartining mantiqini o'zgartirishi va tekshiruvni chetlab o'tishi mumkin; parollar esa ochiq saqlangan" },
      { label: "Faqat apostrofli loginlar ishlamaydi, boshqa muammo yo'q" },
      { label: 'rows[0] mavjud bo\'lmasligi mumkin' },
    ],
    correct: 1,
    explanation: "Ikkita jiddiy muammo: (1) satr ulash shart mantiqini foydalanuvchiga beradi, «qator topildi» tekshiruvi esa yagona himoya; (2) parol bazada ochiq matn sifatida solishtirilmoqda. Apostrof muammosi faqat simptom.",
    hints: ["4-qatordagi yagona tekshiruv nimaga tayanadi?", "Agar WHERE sharti foydalanuvchi qo'lida bo'lsa, «qator topildi» natijasi ishonchlimi?", "Parol qanday ko'rinishda saqlanmoqda?"],
    remediation: "findUnique({ where: { username } }) + bcrypt.compare, bitta umumiy xato matni va rate limiting.",
  },
  {
    slug: 'sql-safe-errors',
    moduleKey: 'errors',
    title: 'Xavfsiz xato ishlovi',
    difficulty: 'EASY',
    timeLimitMin: 15,
    description: "Qaysi xato ishlovchisi foydalanuvchiga ichki tafsilotlarni oshkor qilmaydi?",
    objective: "Xato orqali ma'lumot sizishining oldini olish.",
    prompt: 'Productionda qaysi variant to\'g\'ri?',
    options: [
      { label: 'A', code: `res.status(500).json({ error: err.message })` },
      { label: 'B', code: `res.status(500).json({ error: err.message, sql: err.query })` },
      { label: 'C', code: `logger.error({ id, code: err.code }); res.status(500).json({ error: 'Serverda ichki xato', requestId: id })` },
      { label: 'D', code: `res.status(500).send(err.stack)` },
    ],
    correct: 2,
    explanation: "C: tafsilotlar faqat jurnalda, foydalanuvchi umumiy xabar va murojaat ID'sini oladi. A, B va D bazaning xom xatosini, SQL matnini yoki stack trace'ni oshkor qiladi.",
    hints: ["Qaysi variantlarda bazaning xom xabari foydalanuvchiga ketadi?", "Tafsilotlar kimga kerak: foydalanuvchigami yoki dasturchigami?", "Murojaat ID'si muammoni topishga qanday yordam beradi?"],
    remediation: "Markazlashgan xato ishlovchisi: umumiy xabar + requestId, tafsilotlar jurnalda (maxfiy qiymatlarsiz).",
  },
  {
    slug: 'sql-prisma-unsafe',
    moduleKey: 'prepared',
    title: "Xavfli Prisma chaqiruvini toping",
    difficulty: 'EASY',
    timeLimitMin: 15,
    description: "Kod tahlili: to'rtta Prisma chaqiruvidan qaysi biri SQL in'eksiyaga zaif?",
    objective: "$queryRaw va $queryRawUnsafe farqini amalda bilish.",
    prompt: 'Qaysi chaqiruv zaif?',
    options: [
      { label: 'A', code: 'prisma.product.findMany({ where: { name: { contains: q } } })' },
      { label: 'B', code: 'prisma.$queryRaw`SELECT * FROM products WHERE name = ${q}`' },
      { label: 'C', code: 'prisma.$queryRawUnsafe(`SELECT * FROM products WHERE name = \'${q}\'`)' },
      { label: 'D', code: "prisma.$queryRawUnsafe('SELECT * FROM products WHERE name = $1', q)" },
    ],
    correct: 2,
    explanation: "C: $queryRawUnsafe oddiy shablon satri bilan — qiymat matnga ulanadi. B tegli shablon (parametrlanadi), D da qiymat alohida argument, A — ORM metodi. Uchalasi xavfsiz.",
    hints: ["Ikkita $queryRawUnsafe chaqiruvining farqi nimada?", "Tegli shablon (`$queryRaw`...``) va oddiy backtick satr bir xil ishlamaydi.", "Qiymat alohida argument sifatida berilganmi yoki matn ichidami?"],
    remediation: "$queryRaw tegli shablon yoki qiymatni alohida argument sifatida bering; eng yaxshisi — ORM metodlari.",
  },
  {
    slug: 'sql-blind-oracle',
    moduleKey: 'blind',
    title: 'Javob farqlari',
    difficulty: 'MEDIUM',
    timeLimitMin: 20,
    description: "`/api/products/exists` endpointi faqat true yoki false qaytaradi va so'rovni satr ulash bilan quradi. Jamoadoshingiz «natija ko'rinmaydi, demak xavf yo'q» deyapti.",
    objective: "Ko'r in'eksiya tushunchasini va to'g'ri himoya to'plamini bilish.",
    prompt: "Eng to'g'ri baho va himoya qaysi?",
    options: [
      { label: "To'g'ri, natija ko'rinmagani uchun xavf yo'q" },
      { label: "Xavf bor: true/false farqi yon kanal bo'lishi mumkin. Asosiy yechim — parametrlash; qo'shimcha: rate limiting va statement_timeout" },
      { label: "Xavf bor, yechim — javoblarni tasodifiy kechiktirish" },
      { label: "Xavf bor, yechim — endpoint nomini o'zgartirish" },
    ],
    correct: 1,
    explanation: "Natija ko'rinmasa ham, ikki xil javobning o'zi ma'lumot tashishi mumkin. Sabab — satr ulash, shuning uchun asosiy yechim parametrlash. Rate limiting va vaqt chegarasi qo'shimcha qatlam. Tasodifiy kechiktirish yoki nomni yashirish muammoni hal qilmaydi.",
    hints: ["Ikki xil javob (true/false) o'z-o'zidan qandaydir ma'lumot beradimi?", "Muammoning sababi javob formatidami yoki so'rov qanday qurilganidami?", "Asosiy yechim va qo'shimcha choralarni farqlang."],
    remediation: "prisma.product.count({ where: { name } }) + rateLimit + statement_timeout.",
  },
  {
    slug: 'sql-orderby-allowlist',
    moduleKey: 'search',
    title: 'Saralash parametri',
    difficulty: 'MEDIUM',
    timeLimitMin: 20,
    description: "Mahsulotlar ro'yxati `?sort=` parametri bilan saralanadi. Dasturchi uni $1 parametr qilib ko'rdi, lekin saralash ishlamay qoldi.",
    objective: "Identifikatorlar (ustun nomlari) uchun to'g'ri himoyani tanlash.",
    prompt: 'Qaysi yechim to\'g\'ri?',
    options: [
      { label: 'A', code: `pool.query('SELECT * FROM products ORDER BY ' + req.query.sort)` },
      { label: 'B', code: "const col = { name: 'name', price: 'price' }[req.query.sort] ?? 'name';\npool.query(`SELECT * FROM products ORDER BY ${col}`)" },
      { label: 'C', code: "pool.query(`SELECT * FROM products ORDER BY '${req.query.sort}'`)" },
      { label: 'D', code: "pool.query('SELECT * FROM products ORDER BY ' + req.query.sort.replace(/'/g, ''))" },
    ],
    correct: 1,
    explanation: "Ustun nomini parametr qilib bo'lmaydi ($1 qiymat sifatida qabul qilinadi, shuning uchun saralash ishlamagan). To'g'ri yechim — ruxsat ro'yxati (B): matnga faqat dasturchi belgilagan qiymat tushadi. A, C, D baribir foydalanuvchi matnini ulaydi.",
    hints: ["Nega $1 bilan saralash ishlamadi? $1 qiymat uchunmi yoki ustun nomi uchunmi?", "Qaysi variantda SQL matniga faqat dasturchi yozgan qiymat tushadi?", "Apostroflarni olib tashlash yetarlimi?"],
    remediation: "Ruxsat ro'yxati yoki Prisma orderBy: { [field]: 'asc' } (field — ruxsat ro'yxatidan).",
  },
  {
    slug: 'sql-second-order',
    moduleKey: 'second-order',
    title: "Ikkinchi tartibli zaiflik",
    difficulty: 'HARD',
    timeLimitMin: 25,
    description: "Ro'yxatdan o'tish parametrlangan INSERT bilan qilingan. Lekin apostrofli username'ga ega foydalanuvchilarning oylik hisoboti yiqilyapti.",
    objective: "Saqlangan ma'lumot keyinroq zaif ishlatilgan joyni topish.",
    prompt: 'Zaif nuqta qayerda va eng yaxshi tuzatish qaysi?',
    code: {
      title: 'report.ts',
      lang: 'ts',
      code: `// register(): await pool.query('INSERT INTO users(username) VALUES ($1)', [name]);

async function monthlyReport(userId: number) {
  const { rows: [u] } = await pool.query('SELECT username FROM users WHERE id = $1', [userId]);
  return pool.query(
    "SELECT o.id, o.total FROM orders o JOIN users u ON u.id = o.user_id " +
    "WHERE u.username = '" + u.username + "'"
  );
}`,
      notes: [],
    },
    options: [
      { label: "Ro'yxatdan o'tishda — INSERT'ni o'zgartirish kerak" },
      { label: "4-qatorda — id bo'yicha qidiruv zaif" },
      { label: "7-qatorda — bazadan kelgan username satr ulash bilan ishlatilgan; o.user_id = $1 bo'yicha parametrlangan so'rov bilan almashtirish" },
      { label: "Apostrofli username'larni ro'yxatdan o'tishda taqiqlash yetarli" },
    ],
    correct: 2,
    explanation: "Saqlash va id bo'yicha o'qish xavfsiz. Zaif nuqta — 7-qator: bazadan kelgan qiymat «ishonchli» deb ulangan. Eng yaxshi tuzatish — username umuman ishlatmasdan, userId bo'yicha parametrlangan so'rov. Belgilarni taqiqlash — mo'rt qo'shimcha chora, yechim emas.",
    hints: ["Uchta so'rovdan qaysi biri parametrlanmagan?", "Bazadan o'qilgan qiymat avtomatik ravishda xavfsizmi?", "Hisobot uchun username umuman kerakmi, yoki userId yetarlimi?"],
    remediation: "prisma.order.findMany({ where: { userId } }) yoki WHERE o.user_id = $1.",
  },
  {
    slug: 'sql-secure-implementation',
    moduleKey: 'secure-design',
    title: "To'liq xavfsiz implementatsiya",
    difficulty: 'EXPERT',
    timeLimitMin: 30,
    description: "Qidiruv + saralash + sahifalash endpointining to'rtta implementatsiyasi bor. Faqat bittasi barcha xavfsizlik talablariga javob beradi: parametrlash, ruxsat ro'yxati, kirish cheklovlari, xavfsiz xato ishlovi.",
    objective: "Chuqur himoya qatlamlarini birlashtirgan implementatsiyani baholash.",
    prompt: 'Qaysi implementatsiya to\'liq xavfsiz?',
    options: [
      {
        label: 'A',
        code: `const q = String(req.query.q ?? '');
const rows = await prisma.$queryRawUnsafe(
  \`SELECT * FROM products WHERE name ILIKE '%\${q}%' LIMIT 50\`);
res.json(rows);`,
      },
      {
        label: 'B',
        code: `const SORT = { name: 'name', price: 'price' } as const;
try {
  const q = String(req.query.q ?? '').slice(0, 100);
  const sort = SORT[req.query.sort as keyof typeof SORT] ?? 'name';
  const page = Math.max(0, Math.min(100, Number(req.query.page) || 0));
  const items = await prisma.product.findMany({
    where: { name: { contains: q, mode: 'insensitive' } },
    select: { id: true, name: true, price: true },
    orderBy: { [sort]: 'asc' }, skip: page * 20, take: 20,
  });
  res.json(items);
} catch (e) {
  logger.error({ code: (e as any).code }, 'search failed');
  res.status(500).json({ error: 'Serverda ichki xato' });
}`,
      },
      {
        label: 'C',
        code: `const items = await prisma.product.findMany({
  where: { name: { contains: String(req.query.q) } },
  orderBy: { [String(req.query.sort)]: 'asc' },
});
res.json(items);`,
      },
      {
        label: 'D',
        code: `try {
  const { rows } = await pool.query(
    'SELECT * FROM products WHERE name ILIKE $1 ORDER BY ' + req.query.sort,
    ['%' + req.query.q + '%']);
  res.json(rows);
} catch (e) { res.status(500).json({ error: (e as Error).message }); }`,
      },
    ],
    correct: 1,
    explanation: "B: qidiruv ORM orqali parametrlangan, saralash ruxsat ro'yxatidan, uzunlik va sahifa cheklangan, faqat kerakli ustunlar qaytadi, xato xavfsiz qayta ishlanadi. A — satr ulash; C — saralash maydoni foydalanuvchidan to'g'ridan-to'g'ri (ruxsat ro'yxatisiz) va cheklovlar yo'q; D — qidiruv parametrlangan, lekin ORDER BY ulangan va xato matni oshkor qilinadi.",
    hints: ["Har bir variantni to'rt mezon bo'yicha tekshiring: parametrlash, saralash, cheklovlar, xato ishlovi.", "C va D da qisman to'g'ri qismlar bor — qaysi mezonda yiqiladi?", "Xato javobida err.message qaytarilsa nima bo'ladi?"],
    remediation: "B variantdagi naqsh: ORM + ruxsat ro'yxati + uzunlik/sahifa cheklovi + select + umumiy xato javobi.",
  },
];

export function moduleByKey(key: string) {
  return MODULES.find((m) => m.key === key) ?? null;
}
export function exerciseBySlug(slug: string) {
  return EXERCISES.find((e) => e.slug === slug) ?? null;
}
