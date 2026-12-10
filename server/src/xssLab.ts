// VulnXSS — Cross-Site Scripting & chiqishni xavfsiz berish bo'yicha himoyaga yo'naltirilgan lab.
// Hech qanday zararli skript bajarilmaydi: barcha misollar sintetik, natijalar oldindan hisoblangan,
// virtual brauzer esa faol kontentni ISHGA TUSHIRMAYDI — faqat «shu yerda skript ishlardi» degan
// zararsiz ko'rsatkichni chizadi. Kuki o'g'irlash, sessiya, tashqi tarmoq — yo'q.
import type { CourseConfig, CourseExercise, CourseModule, Dataset } from './lib/courseLab.js';

export const XSS_LAB_SLUG = 'vulnxss';
const PASS = 0.7;

export interface CodeNote {
  line: number;
  text: string;
}
export interface CodeBlock {
  title: string;
  lang: 'ts' | 'html' | 'http';
  code: string;
  notes: CodeNote[];
}
/** Virtual brauzer uchun xavfsiz namuna: kontekst va oldindan belgilangan natija. */
export interface Demo {
  label: string;
  context: 'html' | 'attribute' | 'url' | 'js' | 'dom';
  input: string;
  active: boolean; // kiritilgan matn faol kontent bo'lardimi (zaif holatda ko'rsatkich chiqadi)
  secureResult: string; // xavfsiz holatda nima ko'rinadi (matn sifatida)
}

const q = (text: string, options: string[], correct: number, explanation: string) => ({ q: text, options, correct, explanation });

// ---------------------------------------------------------------------------
// VulnBoard — sintetik jamoa muhokamasi platformasi (faqat ko'rsatish uchun)
// ---------------------------------------------------------------------------
export const DATASETS: Dataset[] = [
  {
    name: 'comments',
    title: 'Izohlar',
    description: "Foydalanuvchilar qoldirgan izohlar (sintetik). «body» maydoni muhokama uchun namuna matn.",
    columns: ['id', 'author', 'body'],
    rows: [
      { id: 1, author: 'dilnoza', body: 'Juda foydali mavzu, rahmat!' },
      { id: 2, author: 'test_user', body: 'Salom <b>hammaga</b>' },
      { id: 3, author: 'anon', body: "Narx 5 < 10 va a>b bo'lsa nima bo'ladi?" },
    ],
  },
  {
    name: 'profiles',
    title: 'Profillar',
    description: 'Foydalanuvchi profillari (sintetik). «displayName» va «bio» erkin matn.',
    columns: ['id', 'username', 'displayName', 'bio'],
    rows: [
      { id: 1, username: 'dilnoza', displayName: 'Dilnoza', bio: 'Frontend o\'rganyapman.' },
      { id: 2, username: 'mradmin', displayName: 'Admin', bio: 'Platforma moderatori.' },
    ],
  },
  {
    name: 'search',
    title: 'Qidiruv',
    description: 'Qidiruv so\'rovi URL parametridan olinadi: /search?q=... — natija sahifasida qayta ko\'rsatiladi.',
    columns: ['parametr', 'misol qiymat'],
    rows: [
      { parametr: 'q', 'misol qiymat': 'react' },
      { parametr: 'q', 'misol qiymat': "o'quv qo'llanma" },
    ],
  },
];

// ---------------------------------------------------------------------------
// Yonma-yon taqqoslashlar (loyihaning haqiqiy React + Express steki)
// ---------------------------------------------------------------------------
export const COMPARISONS = [
  {
    key: 'react-text',
    title: "React: matn interpolatsiyasi va dangerouslySetInnerHTML",
    intro: "React {matn} orqali chiqarilgan qiymatni avtomatik ekranlaydi. Xavf faqat bu himoyani ataylab chetlab o'tganda paydo bo'ladi.",
    vulnerable: {
      title: 'Zaif: dangerouslySetInnerHTML',
      lang: 'ts',
      code: `function Comment({ body }: { body: string }) {
  return <div dangerouslySetInnerHTML={{ __html: body }} />;
}`,
      notes: [
        { line: 2, text: "dangerouslySetInnerHTML foydalanuvchi matnini HTML sifatida joylaydi — React himoyasi o'chiriladi." },
        { line: 2, text: "«dangerously» so'zining o'zi ogohlantirish: bu API ishonchli, tozalangan HTML uchungina." },
      ],
    },
    secure: {
      title: 'Xavfsiz: matn interpolatsiyasi',
      lang: 'ts',
      code: `function Comment({ body }: { body: string }) {
  return <div>{body}</div>;
}`,
      notes: [{ line: 2, text: "{body} — React matnni ekranlab chiqaradi. <b> yozilsa, u teg emas, oddiy matn bo'lib ko'rinadi." }],
    },
  },
  {
    key: 'dom-text',
    title: 'DOM: innerHTML va textContent',
    intro: "Bevosita DOM bilan ishlaganda ham xuddi shunday tanlov bor: matnni HTML sifatida joylash yoki matn sifatida.",
    vulnerable: {
      title: 'Zaif: innerHTML',
      lang: 'ts',
      code: `const q = new URLSearchParams(location.search).get('q') ?? '';
document.getElementById('out').innerHTML = 'Natija: ' + q;`,
      notes: [
        { line: 1, text: "Qiymat URL'dan — foydalanuvchi boshqaradi." },
        { line: 2, text: "innerHTML matnni HTML sifatida tahlil qiladi: ichidagi teglar faollashadi (DOM-asosidagi XSS)." },
      ],
    },
    secure: {
      title: 'Xavfsiz: textContent',
      lang: 'ts',
      code: `const q = new URLSearchParams(location.search).get('q') ?? '';
document.getElementById('out').textContent = 'Natija: ' + q;`,
      notes: [{ line: 2, text: "textContent qiymatni faqat matn sifatida qo'yadi — hech qanday teg faollashmaydi." }],
    },
  },
  {
    key: 'attribute',
    title: 'Atribut konteksti',
    intro: "Qiymat atribut ichiga qo'yilsa, HTML matn konteksti uchun ekranlash yetarli emas: atributdan «chiqib ketish» yoki javascript: sxemasi xavfi bor.",
    vulnerable: {
      title: 'Zaif: atributga xom qo\'yish',
      lang: 'ts',
      code: `// href foydalanuvchi qiymatidan quriladi
const html = '<a href="' + url + '">Profil</a>';
// yoki React'da:
<a href={url}>Profil</a>  // url = "javascript:alert(1)" bo'lsa?`,
      notes: [
        { line: 2, text: "Qo'shtirnoq ichidan chiqib, boshqa atribut (masalan onmouseover) qo'shilishi mumkin." },
        { line: 4, text: "React atributni ekranlaydi, lekin javascript: sxemasini bloklamaydi — sxema tekshirilishi kerak." },
      ],
    },
    secure: {
      title: 'Xavfsiz: sxema tekshiruvi',
      lang: 'ts',
      code: `function safeHref(url: string): string {
  try {
    const u = new URL(url, location.origin);
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : '#';
  } catch {
    return '#';
  }
}
<a href={safeHref(url)}>Profil</a>`,
      notes: [
        { line: 4, text: "Faqat ruxsat etilgan sxemalar o'tadi; javascript:, data: va boshqalar rad etiladi." },
        { line: 9, text: "React atribut qiymatini ham ekranlaydi, shuning uchun qo'shtirnoqdan chiqib bo'lmaydi." },
      ],
    },
  },
  {
    key: 'sanitize',
    title: "HTML sanitizatsiya (boy matn kerak bo'lganda)",
    intro: "Ba'zan foydalanuvchiga haqiqiy HTML (qalin, ro'yxat) kerak. Unda matnni o'zi ekranlash o'rniga, ishonchli sanitizator bilan tozalash kerak.",
    vulnerable: {
      title: 'Zaif: xom HTML yoki qo\'lda filtr',
      lang: 'ts',
      code: `// Xom:
el.innerHTML = body;
// «Qo'lda tozalash» — ishonchsiz:
el.innerHTML = body.replace(/<script>/gi, '');`,
      notes: [
        { line: 2, text: "Xom HTML — eng xavfli yo'l." },
        { line: 4, text: "Qo'lda filtr mo'rt: <scr<script>ipt>, <img onerror=...>, <svg> kabilar o'tib ketadi." },
      ],
    },
    secure: {
      title: 'Xavfsiz: DOMPurify ruxsat ro\'yxati bilan',
      lang: 'ts',
      code: `import DOMPurify from 'dompurify';

const clean = DOMPurify.sanitize(body, {
  ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'ul', 'li', 'p'],
  ALLOWED_ATTR: ['href'],
});
el.innerHTML = clean; // yoki React: dangerouslySetInnerHTML={{ __html: clean }}`,
      notes: [
        { line: 3, text: "Faqat ruxsat etilgan teglar va atributlar qoladi; <script>, onerror va boshqalar olib tashlanadi." },
        { line: 6, text: "Sanitizatsiyadan keyingina HTML sifatida joylash mumkin — ishonchli kutubxona bilan." },
      ],
    },
  },
  {
    key: 'csp',
    title: 'Content Security Policy (qo\'shimcha qatlam)',
    intro: "CSP — brauzer darajasidagi qo'shimcha himoya. U to'g'ri chiqarish kodining o'rnini BOSMAYDI, balki xato bo'lsa zararni cheklaydi.",
    vulnerable: {
      title: 'Zaif: CSP yo\'q yoki unsafe-inline',
      lang: 'http',
      code: `Content-Security-Policy: default-src *; script-src 'unsafe-inline'`,
      notes: [{ line: 1, text: "'unsafe-inline' — inline skriptlarga ruxsat beradi, ya'ni CSP XSS'dan deyarli himoya qilmaydi." }],
    },
    secure: {
      title: 'Xavfsiz: qat\'iy CSP',
      lang: 'http',
      code: `Content-Security-Policy: default-src 'self';
  script-src 'self'; object-src 'none'; base-uri 'none';
  frame-ancestors 'none'`,
      notes: [
        { line: 2, text: "Skriptlar faqat o'z domendan; inline skript bloklanadi." },
        { line: 3, text: "Qo'shimcha qatlamlar: object, base va frame cheklovlari." },
      ],
    },
  },
];

const htmlEncodeTable: CodeBlock = {
  title: 'HTML matn konteksti uchun ekranlash',
  lang: 'ts',
  code: `const map: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => map[c]);`,
  notes: [
    { line: 2, text: "< va > ni ekranlash teglarning faollashuvini to'xtatadi." },
    { line: 4, text: "React va aksariyat shablon dvigatellari buni avtomatik qiladi — qo'lda yozish kamdan-kam kerak." },
  ],
};

// ---------------------------------------------------------------------------
// 10 modul
// ---------------------------------------------------------------------------
export const MODULES: (CourseModule & { vulnerable: CodeBlock; secure: CodeBlock; demos?: Demo[] })[] = [
  {
    key: 'fundamentals',
    order: 1,
    title: 'XSS asoslari',
    summary: "Cross-Site Scripting nima, nega paydo bo'ladi va qanday turlari bor.",
    objectives: ['XSS ta\'rifini bilish', "Ishonchsiz kirish nega xavfli ekanini tushunish", 'Uch asosiy turini ajrata olish'],
    theory: [
      "Cross-Site Scripting (XSS) — ilova foydalanuvchidan kelgan matnni sahifaga xavfsiz chiqarmaganda paydo bo'ladigan zaiflik. Natijada matnning bir qismi oddiy kontent emas, brauzer bajaradigan kod sifatida talqin qilinishi mumkin.",
      "Sabab — kontekst aralashuvi: ma'lumot (foydalanuvchi matni) chiqish konteksti (HTML, atribut, JavaScript, URL) bilan aralashib ketadi. Yechim — matnni chiqarilayotgan kontekstga mos ravishda ekranlash yoki tozalash.",
      "Uch asosiy tur: Reflected (so'rovdan darhol qaytarilgan), Stored (bazada saqlanib, keyin ko'rsatilgan) va DOM-asosidagi (brauzerda, JavaScript orqali). Hammasining ildizi bir xil: ishonchsiz matn xavfsiz chiqarilmagan.",
      "Zamonaviy freymvorklar (React, Vue, Angular) matnni standart holda ekranlaydi, shuning uchun ko'p hollarda XSS faqat bu himoya ataylab chetlab o'tilganda yuzaga keladi.",
    ],
    flow: ['Foydalanuvchi kiritadi', 'Ilova qayta ishlaydi', 'HTML javobga qo\'shiladi', 'Brauzer tahlil qiladi (parse)', 'DOM', 'Chiqish — matn yoki bajariladigan kod'],
    datasets: ['comments'],
    vulnerable: { title: 'Zaif naqsh', lang: 'ts', code: `el.innerHTML = userComment;`, notes: [{ line: 1, text: 'Foydalanuvchi izohi HTML sifatida joylanmoqda.' }] },
    secure: { title: 'Xavfsiz naqsh', lang: 'ts', code: `el.textContent = userComment;`, notes: [{ line: 1, text: 'Izoh faqat matn sifatida ko\'rsatiladi.' }] },
    testCases: [
      { label: 'Oddiy matn', input: 'Rahmat!', vulnerable: 'Matn ko\'rinadi.', secure: 'Matn ko\'rinadi.' },
      { label: 'Teg bilan', input: '<b>salom</b>', vulnerable: 'Qalin «salom» — teg faollashdi.', secure: 'Ekranda «<b>salom</b>» matn sifatida.' },
    ],
    remediation: ["Matnni chiqarilayotgan kontekstga mos ekranlang.", "innerHTML/dangerouslySetInnerHTML o'rniga textContent/{matn}.", "Boy matn kerak bo'lsa — ishonchli sanitizator."],
    quiz: [
      q('XSS ning asosiy sababi nima?', ['Sekin server', "Ishonchsiz matnning chiqish konteksti bilan aralashishi", 'HTTPS yo\'qligi', 'Eski brauzer'], 1, "Muammo — ma'lumot va chiqish kontekstining aralashuvi."),
      q('OWASP da XSS qaysi oilaga kiradi?', ['Injection (Chiqarish/inyeksiya)', 'Broken Access Control', 'SSRF', 'Sening tanlovingga bog\'liq'], 0, "XSS — inyeksiya oilasiga kiruvchi zaiflik (ishonchsiz matn kod sifatida talqin qilinadi)."),
      q('React matnni {qiymat} orqali chiqarganda nima qiladi?', ['Hech narsa', 'Avtomatik ekranlaydi', 'Skript sifatida bajaradi', 'O\'chirib tashlaydi'], 1, "React {qiymat} ni standart holda ekranlaydi — teglar faollashmaydi."),
    ],
    demos: [
      { label: 'Oddiy izoh', context: 'html', input: 'Juda foydali, rahmat!', active: false, secureResult: 'Juda foydali, rahmat!' },
      { label: 'Teg qo\'shilgan izoh', context: 'html', input: '<b>e\'lon</b>', active: false, secureResult: "<b>e'lon</b>" },
      { label: 'Faol kontentli izoh', context: 'html', input: '<img src=x onerror=…>', active: true, secureResult: '<img src=x onerror=…>' },
    ],
  },
  {
    key: 'html-injection',
    order: 2,
    title: 'HTML inyeksiya va XSS farqi',
    summary: "Har qanday HTML joylash ham skript bajarishga olib kelmaydi — farqni tushunish.",
    objectives: ['HTML inyeksiya va XSS farqini bilish', "Nega ikkalasi ham xavfli ekanini tushunish", 'Bir xil yechim ikkala muammoni ham hal qilishini ko\'rish'],
    theory: [
      "HTML inyeksiya — foydalanuvchi sahifaga o'z HTML'ini (masalan, matn formati yoki soxta forma) joylay olishi. Agar bu HTML skript bajarsa, u XSS'ga aylanadi.",
      "Skriptsiz HTML inyeksiya ham zararli bo'lishi mumkin: soxta kirish formasi (fishing), sahifa ko'rinishini buzish, aldovchi havolalar.",
      "Muhimi: ikkalasining ildizi bir xil — ishonchsiz matn HTML sifatida talqin qilinmoqda. Shuning uchun yechim ham bir xil: ekranlash yoki sanitizatsiya.",
    ],
    flow: ['Foydalanuvchi HTML kiritadi', 'Sahifaga xom joylanadi', "Faqat ko'rinish buzildi (HTML inyeksiya) YOKI skript ishga tushdi (XSS)"],
    datasets: ['comments', 'profiles'],
    vulnerable: { title: 'Zaif: bio ni xom joylash', lang: 'ts', code: `profileEl.innerHTML = user.bio;`, notes: [{ line: 1, text: 'bio ichidagi HTML (forma, havola, skript) faollashadi.' }] },
    secure: { title: 'Xavfsiz: matn sifatida', lang: 'ts', code: `profileEl.textContent = user.bio;`, notes: [{ line: 1, text: 'bio faqat matn — hech qanday HTML faollashmaydi.' }] },
    testCases: [
      { label: 'Soxta forma', input: '<form>...</form>', vulnerable: 'Sahifada soxta forma chiqadi (fishing xavfi).', secure: 'Matn sifatida ko\'rinadi, forma faollashmaydi.' },
      { label: 'Skriptli teg', input: '<svg onload=…>', vulnerable: 'Skript ishga tushishi mumkin (XSS).', secure: 'Zararsiz matn.' },
    ],
    remediation: ["Ikkala holatda ham ekranlang yoki sanitizatsiya qiling.", "Foydalanuvchi HTML'iga hech qachon xom ishonmang."],
    quiz: [
      q('HTML inyeksiya har doim XSS ga olib keladimi?', ['Ha, har doim', "Yo'q — skript bajarilmasa, u HTML inyeksiya bo'lib qoladi", 'Faqat mobil brauzerda', 'Hech qachon'], 1, "Skriptsiz HTML inyeksiya ham zararli (fishing), lekin texnik jihatdan XSS emas."),
      q('Skriptsiz HTML inyeksiya nega xavfli?', ['Xavfli emas', "Soxta forma yoki aldovchi ko'rinish orqali fishing", 'Serverni sekinlashtiradi', 'SEO ni buzadi'], 1, "Soxta kirish formasi foydalanuvchini aldashi mumkin."),
      q('Ikkala muammoning yechimi qanday farqlanadi?', ['Butunlay boshqacha', "Bir xil: ekranlash yoki sanitizatsiya", 'HTML inyeksiyani tuzatib bo\'lmaydi', 'Faqat CSP yordam beradi'], 1, "Ildiz bir xil — ishonchsiz HTML; yechim ham bir xil."),
    ],
  },
  {
    key: 'reflected',
    order: 3,
    title: 'Reflected (aks etuvchi) XSS',
    summary: "So'rovdagi (URL/forma) ishonchsiz qiymat javobda darhol qaytarilganda.",
    objectives: ['Reflected XSS oqimini bilish', 'Qidiruv/xato sahifalari nega xavfli joy ekanini tushunish', 'Server va mijoz tomonini himoyalash'],
    theory: [
      "Reflected XSS — so'rovda kelgan qiymat (masalan, ?q=...) javob sahifasida darhol, saqlanmasdan qaytarilganda. Qidiruv natijasi, xato xabari, «Siz ... deb qidirdingiz» kabi joylar tipik nishondir.",
      "Masalan, «Natija topilmadi: <foydalanuvchi so'rovi>» matni xom chiqarilsa, so'rovdagi teglar faollashadi.",
      "Himoya: qiymatni chiqarilayotgan kontekstga mos ekranlang. React'da {q} buni avtomatik qiladi; qo'lda HTML qurilsa, escapeHtml ishlating.",
    ],
    flow: ['URL: /search?q=…', 'Server/mijoz javobga qo\'yadi', 'Xom bo\'lsa → teg faollashadi', 'Ekranlangan bo\'lsa → matn'],
    datasets: ['search'],
    vulnerable: {
      title: 'Zaif: qidiruv natijasi',
      lang: 'ts',
      code: `app.get('/search', (req, res) => {
  const q = req.query.q;
  res.send('<h2>Natija: ' + q + '</h2>');
});`,
      notes: [
        { line: 2, text: "q — URL'dan, foydalanuvchi boshqaradi." },
        { line: 3, text: "Xom satr ulash — q ichidagi HTML faollashadi." },
      ],
    },
    secure: {
      title: 'Xavfsiz: ekranlash yoki React',
      lang: 'ts',
      code: `// Express + ekranlash:
res.send('<h2>Natija: ' + escapeHtml(String(q)) + '</h2>');
// React (afzal):
<h2>Natija: {q}</h2>`,
      notes: [
        { line: 2, text: "escapeHtml < va > ni zararsiz qiladi." },
        { line: 4, text: "React {q} ni avtomatik ekranlaydi." },
      ],
    },
    testCases: [
      { label: 'Oddiy so\'rov', input: 'react', vulnerable: '«Natija: react»', secure: '«Natija: react»' },
      { label: 'Teg bilan so\'rov', input: '<img src=x onerror=…>', vulnerable: 'Teg faollashadi (XSS).', secure: 'Matn sifatida ko\'rinadi.' },
    ],
    remediation: ["So'rov qiymatini chiqishda ekranlang.", "Freymvork avtomatik ekranlashiga tayaning (dangerouslySetInnerHTML'dan qoching)."],
    quiz: [
      q('Reflected XSS da qiymat qayerdan keladi?', ['Bazadan', "So'rovdan (URL/forma), darhol qaytariladi", 'Boshqa foydalanuvchidan', 'Serverning o\'zidan'], 1, "Reflected — so'rovdagi qiymat javobda darhol aks etadi."),
      q('Qaysi sahifa tipik reflected XSS nishoni?', ['Statik «Biz haqimizda»', 'Qidiruv natijasi / xato xabari', 'Rasm fayli', 'CSS fayli'], 1, "Foydalanuvchi so'rovini qaytaradigan sahifalar."),
      q('React da reflected qiymatni xavfsiz ko\'rsatish uchun?', ['dangerouslySetInnerHTML', '{q} matn interpolatsiyasi', 'innerHTML', 'eval'], 1, "{q} avtomatik ekranlanadi."),
    ],
    demos: [
      { label: '/search?q=react', context: 'html', input: 'react', active: false, secureResult: 'Natija: react' },
      { label: '/search?q=<img onerror>', context: 'html', input: '<img src=x onerror=…>', active: true, secureResult: 'Natija: <img src=x onerror=…>' },
    ],
  },
  {
    key: 'stored',
    order: 4,
    title: 'Stored (saqlanuvchi) XSS',
    summary: "Ishonchsiz kontent bazada saqlanib, keyin boshqa foydalanuvchilarga ko'rsatilganda.",
    objectives: ['Stored XSS oqimini bilish', 'Nega u reflected\'dan xavfliroq ekanini tushunish', 'Saqlashda emas, chiqishda himoyalash'],
    theory: [
      "Stored XSS — foydalanuvchi kontenti (izoh, profil, xabar) bazaga saqlanadi va keyin uni ko'rgan har bir foydalanuvchiga ko'rsatiladi. Agar chiqarish xavfsiz bo'lmasa, bitta zararli izoh ko'plab foydalanuvchiga ta'sir qiladi.",
      "Shuning uchun stored XSS odatda reflected'dan jiddiyroq: u bir marta joylanadi, ko'p marta «otiladi».",
      "Keng tarqalgan xato — «saqlashda tozalayman» deb o'ylash. To'g'ri joy — CHIQISH. Bir xil ma'lumot turli kontekstlarda (HTML, atribut, JSON) ko'rsatilishi mumkin, har biri o'z ekranlashini talab qiladi. Idealda: xavfsiz saqla (xom), xavfsiz chiqar (kontekstga mos).",
    ],
    flow: ['Foydalanuvchi izoh yozadi', 'Bazaga saqlanadi (xom, parametrlangan)', "Boshqa foydalanuvchi sahifani ochadi", 'Chiqishda ekranlash → xavfsiz; xom → XSS'],
    datasets: ['comments'],
    vulnerable: {
      title: 'Zaif: izohni xom ko\'rsatish',
      lang: 'ts',
      code: `{comments.map((c) => (
  <div key={c.id} dangerouslySetInnerHTML={{ __html: c.body }} />
))}`,
      notes: [{ line: 2, text: "Har bir saqlangan izoh HTML sifatida chiqarilmoqda — stored XSS." }],
    },
    secure: {
      title: 'Xavfsiz: matn interpolatsiyasi',
      lang: 'ts',
      code: `{comments.map((c) => (
  <div key={c.id}>{c.body}</div>
))}`,
      notes: [{ line: 2, text: "{c.body} ekranlanadi — teg yozilgan izoh ham faqat matn." }],
    },
    testCases: [
      { label: 'Oddiy izoh', input: 'Rahmat!', vulnerable: 'Matn.', secure: 'Matn.' },
      { label: 'Zararli izoh', input: '<script>…', vulnerable: 'Har bir ko\'ruvchida ishga tushishi mumkin.', secure: 'Matn sifatida, zararsiz.' },
    ],
    remediation: ["Chiqishda ekranlang (kontekstga mos).", "Saqlashda xom saqlab, chiqishda ishlov bering (kontekst har xil bo'lishi mumkin).", "Boy matn kerak bo'lsa — DOMPurify."],
    quiz: [
      q('Stored XSS reflected\'dan nega xavfliroq?', ['Tezroq', "Bir marta joylanib, ko'p foydalanuvchiga ta'sir qiladi", 'Serverda ishlaydi', 'Farqi yo\'q'], 1, "Saqlangan kontent uni ko'rgan har kimga ko'rsatiladi."),
      q('XSS ni tozalashning to\'g\'ri joyi qayer?', ['Faqat saqlashda', "Chiqishda (kontekstga mos)", 'Hech qayerda', 'Faqat URL da'], 1, "Bir xil ma'lumot turli kontekstda chiqishi mumkin; har biri o'z ekranlashini talab qiladi."),
      q('React da izohlar ro\'yxatini xavfsiz ko\'rsatish uchun?', ['dangerouslySetInnerHTML', '{c.body}', 'innerHTML += c.body', 'document.write'], 1, "{c.body} avtomatik ekranlanadi."),
    ],
    demos: [
      { label: 'Saqlangan izoh (oddiy)', context: 'html', input: 'Salom hammaga', active: false, secureResult: 'Salom hammaga' },
      { label: 'Saqlangan izoh (faol)', context: 'html', input: '<script>…</script>', active: true, secureResult: '<script>…</script>' },
    ],
  },
  {
    key: 'dom',
    order: 5,
    title: 'DOM-asosidagi XSS',
    summary: "Zaiflik butunlay brauzerda: JavaScript ishonchsiz qiymatni xavfsiz DOM API'siz joylaydi.",
    objectives: ['DOM XSS oqimini bilish', 'Xavfli va xavfsiz DOM API\'larni farqlash', 'location/hash kabi manbalarni tanish'],
    theory: [
      "DOM-asosidagi XSS'da server javobi to'g'ri bo'lishi mumkin — zaiflik mijoz tomondagi JavaScript qiymatni DOM'ga xavfsiz joylaganda yuzaga keladi.",
      "Tipik manbalar (source): location.search, location.hash, document.referrer, localStorage. Tipik xavfli chiqishlar (sink): innerHTML, outerHTML, document.write, insertAdjacentHTML, eval.",
      "Yechim: xavfsiz API'lardan foydalaning — textContent, setAttribute (tekshirilgan qiymat bilan), yoki freymvorkning o'z renderi. innerHTML'ga ishonchsiz qiymat bermang.",
    ],
    flow: ['Manba: location.hash / search', 'JS o\'qiydi', 'Xavfli sink: innerHTML', 'DOM da teg faollashadi'],
    datasets: ['search'],
    vulnerable: {
      title: 'Zaif: hash dan innerHTML ga',
      lang: 'ts',
      code: `const name = decodeURIComponent(location.hash.slice(1));
document.querySelector('#hi').innerHTML = 'Salom, ' + name;`,
      notes: [
        { line: 1, text: "location.hash — foydalanuvchi boshqaradigan manba." },
        { line: 2, text: "innerHTML — xavfli sink: teg faollashadi." },
      ],
    },
    secure: {
      title: 'Xavfsiz: textContent',
      lang: 'ts',
      code: `const name = decodeURIComponent(location.hash.slice(1));
document.querySelector('#hi').textContent = 'Salom, ' + name;`,
      notes: [{ line: 2, text: "textContent — xavfsiz sink: faqat matn." }],
    },
    testCases: [
      { label: '#Dilnoza', input: 'Dilnoza', vulnerable: '«Salom, Dilnoza»', secure: '«Salom, Dilnoza»' },
      { label: '#<img onerror>', input: '<img src=x onerror=…>', vulnerable: 'Teg faollashadi.', secure: 'Matn sifatida.' },
    ],
    remediation: ["Ishonchsiz qiymatni innerHTML/document.write/eval ga bermang.", "textContent, setAttribute (tekshirilgan) yoki freymvork renderidan foydalaning."],
    quiz: [
      q('DOM XSS da zaiflik qayerda?', ['Serverda', 'Bazada', 'Mijoz tomondagi JavaScript da', 'Tarmoqda'], 2, "Server javobi to'g'ri bo'lsa ham, mijoz JS qiymatni xavfsiz joylamasa XSS bo'ladi."),
      q('Qaysi xavfli «sink»?', ['textContent', 'innerHTML', 'setAttribute (tekshirilgan)', 'createTextNode'], 1, "innerHTML qiymatni HTML sifatida tahlil qiladi."),
      q('location.hash nima?', ['Server o\'zgaruvchisi', "URL dagi # dan keyingi, foydalanuvchi boshqaradigan qism", 'Parol xeshi', 'Kuki'], 1, "hash — foydalanuvchi boshqaradigan manba (source)."),
    ],
    demos: [
      { label: '#Dilnoza', context: 'dom', input: 'Dilnoza', active: false, secureResult: 'Salom, Dilnoza' },
      { label: '#<img onerror>', context: 'dom', input: '<img src=x onerror=…>', active: true, secureResult: 'Salom, <img src=x onerror=…>' },
    ],
  },
  {
    key: 'html-encoding',
    order: 6,
    title: 'HTML matn konteksti uchun ekranlash',
    summary: "Matn konteksti nima va qaysi belgilar ekranlanadi.",
    objectives: ['HTML matn kontekstini tanish', "Qaysi 5 belgi ekranlanishini bilish", 'Freymvork buni avtomatik qilishini tushunish'],
    theory: [
      "HTML matn konteksti — qiymat teglar orasida, oddiy matn sifatida chiqadigan joy (masalan, <p>bu yerda</p>). Bu eng keng tarqalgan kontekst.",
      "Bu kontekstda beshta belgi ekranlanadi: & → &amp;, < → &lt;, > → &gt;, \" → &quot;, ' → &#39;. < va > ni ekranlash teglar faollashuvini to'xtatadi.",
      "React, Vue, Angular va aksariyat server shablonlari (EJS <%= %>, Handlebars {{ }}) matn kontekstini avtomatik ekranlaydi. Qo'lda escapeHtml yozish faqat xom HTML qurganda kerak bo'ladi — undan ham qochgan ma'qul.",
    ],
    flow: ['Qiymat matn kontekstida', 'Freymvork ekranlaydi', '< va > zararsizlanadi', 'Teg emas, matn ko\'rinadi'],
    datasets: ['comments'],
    vulnerable: { title: 'Zaif: ekranlashsiz', lang: 'ts', code: `res.send('<p>' + name + '</p>');`, notes: [{ line: 1, text: 'name ichidagi < > faollashadi.' }] },
    secure: htmlEncodeTable,
    testCases: [
      { label: 'a < b', input: 'a < b', vulnerable: 'Brauzer «<b» ni teg boshlanishi deb o\'ylashi mumkin.', secure: '«a < b» to\'g\'ri ko\'rinadi (&lt;).' },
      { label: '<b>qalin</b>', input: '<b>qalin</b>', vulnerable: 'Qalin matn — teg faollashdi.', secure: '«<b>qalin</b>» matn sifatida.' },
    ],
    remediation: ["Matn kontekstida 5 belgini ekranlang (yoki freymvorkga ishoning).", "Qo'lda HTML qurishdan qoching."],
    quiz: [
      q('HTML matn kontekstida qancha belgi ekranlanadi?', ['1', '3', '5', '10'], 2, "& < > \" ' — beshta."),
      q('< belgisini ekranlash nega muhim?', ['Chiroyli ko\'rinishi uchun', "Teg boshlanishini to'xtatish uchun", 'Tezlik uchun', 'SEO uchun'], 1, "< ekranlanmasa, brauzer uni teg boshlanishi deb o'qiydi."),
      q('React matn kontekstini ekranlaydimi?', ['Yo\'q', 'Ha, avtomatik', 'Faqat productionda', 'Faqat raqamlar uchun'], 1, "React standart holda ekranlaydi."),
    ],
  },
  {
    key: 'js-context',
    order: 7,
    title: 'JavaScript konteksti xavfsizligi',
    summary: "Qiymat <script> ichiga yoki on-handler ga tushganda HTML ekranlash yetarli emas.",
    objectives: ["JS kontekstini tanish", "Nega HTML ekranlash bu yerda ishlamasligini tushunish", "Qiymatni ma'lumot sifatida uzatish"],
    theory: [
      "Agar qiymat <script> bloki ichiga yoki inline hodisa (onclick=...) ichiga tushsa, bu JavaScript konteksti. Bu yerda HTML ekranlash yetarli emas: qiymat JS kodi sifatida talqin qilinadi.",
      "Eng yaxshi yechim — qiymatni HTML/JS ichiga umuman qo'ymaslik. Ma'lumotni data-* atributi yoki JSON orqali uzating va JS uni DOM API bilan o'qisin. Yoki JSON.stringify bilan xavfsiz seriyalang.",
      "Inline hodisa atributlari (onclick=...) o'rniga addEventListener ishlating — bu JS va HTML'ni ajratadi va XSS yuzasini kamaytiradi.",
    ],
    flow: ['Qiymat <script>/onclick ichida', 'HTML ekranlash yetarli emas', 'Yechim: data-* / JSON / addEventListener'],
    datasets: ['profiles'],
    vulnerable: {
      title: 'Zaif: qiymatni skriptga ulash',
      lang: 'html',
      code: `<script>
  const user = "<%= username %>";  // username = '";alert(1);//'
</script>
<button onclick="greet('<%= username %>')">Salom</button>`,
      notes: [
        { line: 2, text: "HTML ekranlash qo'shtirnoqdan chiqishni to'xtatmaydi — JS kodi buziladi." },
        { line: 4, text: "Inline onclick — JS konteksti; ekranlash murakkab va xatoga moyil." },
      ],
    },
    secure: {
      title: 'Xavfsiz: JSON + data-atribut',
      lang: 'ts',
      code: `// Server: qiymatni xavfsiz seriyalash
<script id="cfg" type="application/json">{JSON.stringify({ username })}</script>

// Yoki data-atribut + addEventListener:
<button data-user={username} id="hi">Salom</button>
<script>
  const el = document.getElementById('hi');
  el.addEventListener('click', () => greet(el.dataset.user));
</script>`,
      notes: [
        { line: 2, text: "JSON.stringify qiymatni xavfsiz seriyalaydi; JS uni parse qiladi." },
        { line: 5, text: "data-* atribut qiymati React tomonidan ekranlanadi, addEventListener JS ni ajratadi." },
      ],
    },
    testCases: [
      { label: 'Oddiy ism', input: 'Dilnoza', vulnerable: 'Ishlaydi.', secure: 'Ishlaydi.' },
      { label: 'Qo\'shtirnoqli kirish', input: '";alert(1);//', vulnerable: 'JS kodi buziladi/bajariladi.', secure: 'Qiymat matn sifatida uzatiladi, zararsiz.' },
    ],
    remediation: ["Qiymatni JS/HTML ichiga qo'ymang; data-* yoki JSON orqali uzating.", "Inline handler o'rniga addEventListener.", "JSON.stringify bilan seriyalang."],
    quiz: [
      q('Qiymat <script> ichiga tushsa, HTML ekranlash yetarlimi?', ['Ha', "Yo'q — bu JS konteksti, boshqa ishlov kerak", 'Faqat raqamlar uchun', 'Har doim yetarli'], 1, "JS kontekstida qiymat kod sifatida talqin qilinadi."),
      q('Inline onclick o\'rniga nima tavsiya etiladi?', ['document.write', 'addEventListener', 'eval', 'innerHTML'], 1, "addEventListener JS va HTML'ni ajratadi."),
      q('Qiymatni skriptga xavfsiz uzatish usuli?', ['Satr ulash', 'JSON.stringify yoki data-atribut', 'eval', 'innerHTML'], 1, "JSON/data-* qiymatni ma'lumot sifatida saqlaydi."),
    ],
  },
  {
    key: 'url-attr',
    order: 8,
    title: 'URL va atribut konteksti xavfsizligi',
    summary: "href/src kabi atributlar va javascript: sxemasi xavfi.",
    objectives: ['Atribut va URL kontekstini tanish', 'javascript:/data: sxemalari xavfini bilish', 'URL sxemasini ruxsat ro\'yxati bilan tekshirish'],
    theory: [
      "Qiymat atribut ichiga (href=\"...\") tushsa, ikki xavf bor: (1) qo'shtirnoqdan chiqib yangi atribut qo'shish; (2) href/src ga javascript: yoki data: sxemasini berish — bosilganda kod ishga tushishi mumkin.",
      "React atribut qiymatini ekranlaydi, shuning uchun qo'shtirnoqdan chiqib bo'lmaydi. Lekin React javascript: sxemasini bloklamaydi — buni siz tekshirishingiz kerak.",
      "Yechim: URL'ni tahlil qilib, sxemasini ruxsat ro'yxati (http, https, mailto) bilan solishtiring. Noma'lum sxema → zararsiz qiymatga (# yoki bo'sh) almashtiring.",
    ],
    flow: ['Qiymat href/src da', 'Sxema tekshiriladi', "http/https/mailto → o'tadi", 'javascript:/data: → rad etiladi'],
    datasets: ['profiles'],
    vulnerable: { title: 'Zaif: xom href', lang: 'ts', code: `<a href={user.website}>Sayt</a>  // "javascript:alert(1)"`, notes: [{ line: 1, text: 'React ekranlaydi, lekin javascript: sxemasini bloklamaydi.' }] },
    secure: {
      title: 'Xavfsiz: sxema ruxsat ro\'yxati',
      lang: 'ts',
      code: `function safeHref(raw: string): string {
  try {
    const u = new URL(raw, location.origin);
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : '#';
  } catch { return '#'; }
}
<a href={safeHref(user.website)}>Sayt</a>`,
      notes: [{ line: 4, text: "Faqat ruxsat etilgan sxemalar; javascript:/data: → '#'." }],
    },
    testCases: [
      { label: 'https://misol.uz', input: 'https://misol.uz', vulnerable: 'Oddiy havola.', secure: 'Oddiy havola.' },
      { label: 'javascript:…', input: 'javascript:…', vulnerable: 'Bosilganda kod ishga tushishi mumkin.', secure: "'#' ga almashtiriladi, zararsiz." },
    ],
    remediation: ["href/src sxemasini ruxsat ro'yxati bilan tekshiring.", "Nisbiy yoki http(s) URL'ларни afzal ko'ring.", "Atribut qiymatlarini ekranlang (freymvork qiladi)."],
    quiz: [
      q('React href={url} da javascript: sxemasini bloklaydimi?', ['Ha', "Yo'q — buni siz tekshirishingiz kerak", 'Faqat productionda', 'Har doim'], 1, "React atributni ekranlaydi, lekin sxemani bloklamaydi."),
      q('href uchun qaysi sxemalar odatda xavfsiz?', ['javascript:, data:', 'http:, https:, mailto:', 'file:, ftp:', 'hammasi'], 1, "http/https/mailto — odatiy xavfsiz sxemalar."),
      q('Noma\'lum sxemali URL ni qanday ishlash kerak?', ['O\'zgartirmasdan qoldirish', "Zararsiz qiymatga (#) almashtirish", 'eval qilish', 'innerHTML ga qo\'yish'], 1, "Ruxsat ro'yxatidan o'tmagan URL rad etiladi."),
    ],
    demos: [
      { label: 'https havola', context: 'url', input: 'https://misol.uz', active: false, secureResult: 'https://misol.uz' },
      { label: 'javascript: havola', context: 'url', input: 'javascript:…', active: true, secureResult: '#' },
    ],
  },
  {
    key: 'sanitization',
    order: 9,
    title: 'HTML sanitizatsiya',
    summary: "Foydalanuvchiga haqiqiy boy matn kerak bo'lganda ishonchli sanitizator bilan tozalash.",
    objectives: ['Qachon sanitizatsiya kerakligini bilish', 'Qo\'lda filtr nega ishonchsizligini tushunish', 'DOMPurify ni ruxsat ro\'yxati bilan sozlash'],
    theory: [
      "Ba'zan ekranlash yetarli emas: foydalanuvchiga haqiqiy formatlangan matn (qalin, kursiv, ro'yxat, havola) kerak. Unda HTML'ni saqlab, lekin xavfli qismlarni olib tashlash kerak — bu sanitizatsiya.",
      "Qo'lda filtr (masalan, <script> ni o'chirish) ishonchsiz: <scr<script>ipt>, <img onerror=...>, <svg>, <iframe>, javascript: havola kabi ko'plab variant o'tib ketadi. Hech qachon qo'lda yozilgan filtrga tayanmang.",
      "To'g'ri yechim — maintained kutubxona (DOMPurify) ruxsat ro'yxati bilan: faqat kerakli teglar va atributlar qoldiriladi. Natija keyin dangerouslySetInnerHTML orqali joylanishi mumkin, chunki u endi tozalangan.",
    ],
    flow: ['Boy matn kerak', 'DOMPurify + ruxsat ro\'yxati', 'Xavfli teg/atribut olib tashlanadi', 'Tozalangan HTML joylanadi'],
    datasets: ['comments'],
    vulnerable: {
      title: 'Zaif: qo\'lda filtr',
      lang: 'ts',
      code: `const clean = body
  .replace(/<script>/gi, '')
  .replace(/onerror/gi, '');
el.innerHTML = clean;`,
      notes: [
        { line: 2, text: "<scr<script>ipt> → olib tashlangach <script> qoladi." },
        { line: 3, text: "onerror ni o'chirish onload, onmouseover va boshqalarni qoldiradi." },
      ],
    },
    secure: {
      title: 'Xavfsiz: DOMPurify',
      lang: 'ts',
      code: `import DOMPurify from 'dompurify';
const clean = DOMPurify.sanitize(body, {
  ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'a', 'p', 'ul', 'li'],
  ALLOWED_ATTR: ['href'],
});
<div dangerouslySetInnerHTML={{ __html: clean }} />`,
      notes: [
        { line: 3, text: "Faqat ruxsat etilgan teglar qoladi." },
        { line: 6, text: "Tozalangandan keyingina HTML sifatida joylash xavfsiz." },
      ],
    },
    testCases: [
      { label: 'Qalin matn', input: '<b>muhim</b>', vulnerable: 'Qoladi.', secure: '<b> qoladi (ruxsat ro\'yxatida).' },
      { label: 'Yashirin skript', input: '<scr<script>ipt>…', vulnerable: 'Qo\'lda filtrdan o\'tib ketadi.', secure: 'DOMPurify butunlay olib tashlaydi.' },
      { label: 'onerror li img', input: '<img src=x onerror=…>', vulnerable: 'onerror qolishi mumkin.', secure: 'img ruxsat ro\'yxatida yo\'q → olib tashlanadi.' },
    ],
    remediation: ["Qo'lda filtr yozmang.", "DOMPurify ni qat'iy ruxsat ro'yxati bilan sozlang.", "Iloji bo'lsa — boy matn o'rniga oddiy matn/markdown (xavfsiz render bilan)."],
    quiz: [
      q('Qachon sanitizatsiya kerak (ekranlash emas)?', ['Har doim', "Foydalanuvchiga haqiqiy formatlangan HTML kerak bo'lganda", 'Hech qachon', 'Faqat raqamlarda'], 1, "Boy matn kerak bo'lganda; aks holda oddiy ekranlash afzal."),
      q('Qo\'lda <script> ni o\'chirish nega yetarli emas?', ['Yetarli', "Ko'p boshqa vektorlar (onerror, svg, yashirin teg) qoladi", 'Sekin ishlaydi', 'Faqat eski brauzerda'], 1, "Qo'lda filtr mo'rt va chetlab o'tiladi."),
      q('DOMPurify ni qanday sozlash xavfsizroq?', ['Hamma tegga ruxsat', "Ruxsat ro'yxati (ALLOWED_TAGS/ATTR)", 'Taqiq ro\'yxati', 'Sozlamasdan'], 1, "Ruxsat ro'yxati — faqat kerakli teglar qoladi."),
    ],
    demos: [
      { label: 'Qalin matn', context: 'html', input: '<b>muhim</b>', active: false, secureResult: 'muhim (qalin)' },
      { label: 'Yashirin skript', context: 'html', input: '<scr<script>ipt>…', active: true, secureResult: '(olib tashlandi)' },
    ],
  },
  {
    key: 'csp',
    order: 10,
    title: 'Content Security Policy (CSP) va cookie himoyasi',
    summary: "Brauzer darajasidagi qo'shimcha qatlamlar: CSP, HttpOnly/Secure/SameSite, xavfsizlik sarlavhalari.",
    objectives: ['CSP vazifasini bilish', "Nega CSP ekranlash o'rnini bosmasligini tushunish", 'Cookie va sarlavha himoyalarini bilish'],
    theory: [
      "Content Security Policy (CSP) — server yuboradigan sarlavha; brauzerga qaysi manbalardan skript yuklash/bajarishga ruxsat borligini aytadi. Qat'iy CSP (script-src 'self', inline'siz) XSS zararini sezilarli kamaytiradi.",
      "Muhim: CSP — qo'shimcha qatlam, asosiy himoya emas. To'g'ri chiqarish kodi (ekranlash/sanitizatsiya) baribir birinchi o'rinda. CSP faqat biror xato o'tib ketsa, zararni cheklaydi. 'unsafe-inline' CSP ni deyarli befoyda qiladi.",
      "Qo'shimcha qatlamlar: sessiya cookie'siga HttpOnly (JS o'qiy olmaydi — XSS bo'lsa ham cookie o'g'irlanmaydi), Secure (faqat HTTPS), SameSite (CSRF himoyasi). Shuningdek X-Content-Type-Options: nosniff va o'quv labini asosiy saytdan alohida originda ishlatish.",
    ],
    flow: ['Server CSP sarlavhasini yuboradi', 'Brauzer inline/tashqi skriptni cheklaydi', "Xato o'tib ketsa ham zarar cheklanadi"],
    datasets: [],
    vulnerable: { title: 'Zaif: himoyasiz cookie + CSP yo\'q', lang: 'http', code: `Set-Cookie: session=abc; Path=/
(CSP sarlavhasi yo'q)`, notes: [{ line: 1, text: 'HttpOnly yo\'q — JS cookie\'ni o\'qiy oladi.' }] },
    secure: {
      title: 'Xavfsiz: qat\'iy sarlavhalar',
      lang: 'http',
      code: `Set-Cookie: session=abc; Path=/; HttpOnly; Secure; SameSite=Lax
Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none'
X-Content-Type-Options: nosniff`,
      notes: [
        { line: 1, text: "HttpOnly: JS cookie'ni o'qiy olmaydi; Secure: faqat HTTPS; SameSite: CSRF himoyasi." },
        { line: 2, text: "Qat'iy CSP: inline skript bloklanadi." },
      ],
    },
    testCases: [
      { label: 'Inline skript urinishi', input: '<script>…</script>', vulnerable: 'CSP yo\'q → bajariladi.', secure: "Qat'iy CSP → bloklanadi (lekin ekranlash baribir birlamchi)." },
    ],
    remediation: ["Qat'iy CSP (inline'siz) qo'shing — qo'shimcha qatlam.", "Sessiya cookie'siga HttpOnly, Secure, SameSite.", "nosniff va alohida lab origini.", "CSP ni to'g'ri ekranlash o'rniga emas, ustiga qo'llang."],
    quiz: [
      q('CSP ning roli qanday?', ["To'g'ri ekranlash o'rnini bosadi", "Qo'shimcha qatlam: xato o'tsa zararni cheklaydi", 'Parollarni xeshlaydi', 'Serverni tezlashtiradi'], 1, "CSP — qo'shimcha himoya, asosiy yechim emas."),
      q('HttpOnly cookie nimaga yordam beradi?', ['Tezlikka', "JS cookie'ni o'qiy olmaydi — XSS bo'lsa ham sessiya himoyalanadi", 'SEO ga', 'Dizaynga'], 1, "HttpOnly cookie'ni skriptdan yashiradi."),
      q("'unsafe-inline' CSP ga qanday ta'sir qiladi?", ['Xavfsizlashtiradi', 'Inline skriptga ruxsat berib, himoyani deyarli yo\'qqa chiqaradi', 'Hech qanday', 'Tezlashtiradi'], 1, "'unsafe-inline' inline skriptlarga yo'l ochadi."),
    ],
  },
];

// ---------------------------------------------------------------------------
// 10 mashq (3 Boshlang'ich, 3 Oson, 2 O'rta, 1 Qiyin, 1 Ekspert)
// ---------------------------------------------------------------------------
export const EXERCISES: (CourseExercise & { code?: CodeBlock })[] = [
  {
    slug: 'xss-spot-innerhtml',
    moduleKey: 'fundamentals',
    title: 'Xavfli chiqarishni toping',
    difficulty: 'BEGINNER',
    timeLimitMin: 10,
    description: 'Izohlarni ko\'rsatuvchi kodni o\'qing va xavfli qatorni aniqlang.',
    objective: 'Ishonchsiz matnni HTML sifatida chiqarishni tanish.',
    prompt: 'Qaysi qator XSS ga olib keladi?',
    code: { title: 'CommentList.tsx', lang: 'ts', code: `function CommentList({ items }: { items: Comment[] }) {
  return items.map((c) =>
    <div key={c.id}
      dangerouslySetInnerHTML={{ __html: c.body }} />
  );
}`, notes: [] },
    options: [{ label: '1-qator: funksiya e\'loni' }, { label: '2-qator: ro\'yxatni aylantirish' }, { label: '3–4-qator: dangerouslySetInnerHTML bilan c.body ni chiqarish' }, { label: '6-qator: yopuvchi qavs' }],
    correct: 2,
    explanation: "dangerouslySetInnerHTML foydalanuvchi izohini HTML sifatida joylaydi — React himoyasi o'chiriladi. {c.body} ishlatish kerak edi.",
    hints: ['Foydalanuvchi qiymati (c.body) qayerda HTML bo\'lib chiqmoqda?', "«dangerously» so'zi qaysi qatorda?", "React matnni {qiymat} orqali avtomatik ekranlaydi — bu yerda nega unday qilinmagan?"],
    remediation: "<div>{c.body}</div> ishlating — React avtomatik ekranlaydi.",
  },
  {
    slug: 'xss-choose-safe-render',
    moduleKey: 'html-encoding',
    title: 'Xavfsiz chiqarishni tanlang',
    difficulty: 'BEGINNER',
    timeLimitMin: 10,
    description: 'To\'rtta variantdan qaysi biri foydalanuvchi matnini xavfsiz ko\'rsatishini aniqlang.',
    objective: 'Xavfsiz React renderini tanish.',
    prompt: 'Qaysi variant xavfsiz?',
    options: [
      { label: 'A', code: `<div dangerouslySetInnerHTML={{ __html: text }} />` },
      { label: 'B', code: `<div>{text}</div>` },
      { label: 'C', code: `el.innerHTML = text;` },
      { label: 'D', code: `document.write(text);` },
    ],
    correct: 1,
    explanation: "B: {text} React tomonidan avtomatik ekranlanadi. A, C, D — barchasi matnni HTML sifatida talqin qiladi.",
    hints: ['Qaysi variant matnni HTML emas, matn sifatida chiqaradi?', "innerHTML va document.write qiymatni qanday talqin qiladi?", "React {qiymat} standart holda nima qiladi?"],
    remediation: "Matn uchun {text}; boy matn kerak bo'lsa DOMPurify.",
  },
  {
    slug: 'xss-reflected-search',
    moduleKey: 'reflected',
    title: 'Qidiruv sahifasidagi xavf',
    difficulty: 'BEGINNER',
    timeLimitMin: 10,
    description: 'Qidiruv natijasi sahifasining kodini o\'qing va muammoni aniqlang.',
    objective: 'Reflected XSS ni kodda tanish.',
    prompt: 'Eng to\'g\'ri tashxis qaysi?',
    code: { title: 'search route', lang: 'ts', code: `app.get('/search', (req, res) => {
  res.send('<h2>Siz qidirdingiz: ' + req.query.q + '</h2>');
});`, notes: [] },
    options: [
      { label: 'Muammo yo\'q — bu oddiy qidiruv' },
      { label: "URL dagi q qiymati javobga xom qo'shilgan — reflected XSS" },
      { label: 'Server juda sekin' },
      { label: 'q raqam bo\'lishi kerak' },
    ],
    correct: 1,
    explanation: "req.query.q — foydalanuvchi boshqaradigan URL qiymati — satr ulash bilan HTML javobga qo'shilgan. Teg yozilsa faollashadi.",
    hints: ['q qayerdan keladi?', "Qiymat javobga qanday qo'shilyapti — ekranlangani?", "React yoki escapeHtml bo'lsa, natija boshqacha bo'larmidi?"],
    remediation: "escapeHtml(String(q)) yoki React'da {q}.",
  },
  {
    slug: 'xss-stored-review',
    moduleKey: 'stored',
    title: 'Saqlangan izohlar tahlili',
    difficulty: 'EASY',
    timeLimitMin: 15,
    description: 'Izohlar ro\'yxatini ko\'rsatuvchi komponentni tahlil qiling.',
    objective: 'Stored XSS ni va uning kengroq ta\'sirini tushunish.',
    prompt: 'Bu kodning eng jiddiy xavfi nima?',
    code: { title: 'Thread.tsx', lang: 'ts', code: `{comments.map((c) => (
  <div key={c.id}>
    <b>{c.author}</b>
    <span dangerouslySetInnerHTML={{ __html: c.body }} />
  </div>
))}`, notes: [] },
    options: [
      { label: 'c.author ekranlanmagan' },
      { label: "c.body saqlangan va HTML sifatida chiqarilgan — stored XSS, uni ko'rgan har bir foydalanuvchiga ta'sir qiladi" },
      { label: 'key noto\'g\'ri' },
      { label: 'span o\'rniga div kerak' },
    ],
    correct: 1,
    explanation: "c.author xavfsiz ({} bilan). Muammo — c.body dangerouslySetInnerHTML bilan: bu saqlangan kontent bo'lgani uchun uni ko'rgan har kimga ta'sir qiladi (stored XSS).",
    hints: ['Qaysi qiymat {} bilan, qaysi biri dangerouslySetInnerHTML bilan chiqyapti?', "c.body qayerda saqlanadi va kim ko'radi?", "Saqlangan kontent nega reflected'dan xavfliroq?"],
    remediation: "<span>{c.body}</span>; boy matn kerak bo'lsa DOMPurify bilan tozalab.",
  },
  {
    slug: 'xss-dom-sink',
    moduleKey: 'dom',
    title: 'DOM manipulyatsiyasi',
    difficulty: 'EASY',
    timeLimitMin: 15,
    description: 'Mijoz tomondagi skriptni o\'qing va zaif nuqtani toping.',
    objective: 'Xavfli DOM sink va manbani tanish.',
    prompt: 'Zaiflik qayerda?',
    code: { title: 'greeting.js', lang: 'ts', code: `const name = new URLSearchParams(location.search).get('name');
const box = document.getElementById('welcome');
box.innerHTML = 'Xush kelibsiz, ' + name + '!';`, notes: [] },
    options: [
      { label: '1-qator: URL dan name olish' },
      { label: '2-qator: elementni topish' },
      { label: '3-qator: innerHTML ga ishonchsiz name ni qo\'yish (xavfli sink)' },
      { label: 'Hech qayerda' },
    ],
    correct: 2,
    explanation: "name — URL manbasidan (source). 3-qatorda u innerHTML (xavfli sink) ga satr ulash bilan qo'yilmoqda — DOM XSS. textContent kerak edi.",
    hints: ['name qaysi manbadan keladi?', "Qaysi qator qiymatni DOM ga joylaydi — innerHTML mi, textContent mi?", "innerHTML va textContent qanday farq qiladi?"],
    remediation: "box.textContent = 'Xush kelibsiz, ' + name + '!';",
  },
  {
    slug: 'xss-attr-href',
    moduleKey: 'url-attr',
    title: 'Havola atributi xavfi',
    difficulty: 'EASY',
    timeLimitMin: 15,
    description: 'Profil sahifasidagi havola kodini baholang.',
    objective: 'URL sxemasi xavfini va React chekovini tushunish.',
    prompt: "Bu React kodi haqida qaysi gap to'g'ri?",
    code: { title: 'Profile.tsx', lang: 'ts', code: `<a href={user.website}>Veb-saytim</a>`, notes: [] },
    options: [
      { label: 'Mutlaqo xavfsiz — React hammasini bloklaydi' },
      { label: "React qiymatni ekranlaydi, lekin website = 'javascript:…' bo'lsa, bosilganda kod ishga tushishi mumkin — sxema tekshirilmagan" },
      { label: 'href raqam bo\'lishi kerak' },
      { label: 'a o\'rniga button kerak' },
    ],
    correct: 1,
    explanation: "React atribut qiymatini ekranlaydi (qo'shtirnoqdan chiqib bo'lmaydi), lekin javascript: sxemasini bloklamaydi. URL sxemasini ruxsat ro'yxati bilan tekshirish kerak.",
    hints: ['React atributni ekranlaydi — bu qanday xavfdan himoya qiladi?', "href ga javascript: qiymat berilsa nima bo'ladi?", "Qaysi sxemalar xavfsiz deb hisoblanadi?"],
    remediation: "safeHref() bilan sxemani tekshiring (http/https/mailto), aks holda '#'.",
  },
  {
    slug: 'xss-choose-encoding',
    moduleKey: 'js-context',
    title: 'To\'g\'ri chiqarish usulini tanlang',
    difficulty: 'MEDIUM',
    timeLimitMin: 20,
    description: "username qiymatini <script> bloki ichidagi JS o'zgaruvchiga xavfsiz uzatish kerak. Qaysi usul to'g'ri?",
    objective: 'Kontekstga mos chiqarishni tanlash (JS konteksti).',
    prompt: 'Qaysi variant xavfsiz?',
    options: [
      { label: 'A', code: `<script>const u = "<%= username %>";</script>` },
      { label: 'B', code: `<script>const u = "<%= escapeHtml(username) %>";</script>` },
      { label: 'C', code: `<script id="d" type="application/json"><%- JSON.stringify(username) %></script>\n<script>const u = JSON.parse(document.getElementById('d').textContent);</script>` },
      { label: 'D', code: `<script>const u = '<%= username %>';</script>` },
    ],
    correct: 2,
    explanation: "C: qiymat JSON sifatida seriyalanadi va JS uni parse qiladi — JS konteksti uchun to'g'ri. A va D satr ulash (qo'shtirnoqdan chiqish mumkin); B — HTML ekranlash JS kontekstida yetarli emas.",
    hints: ['Qiymat qaysi kontekstda — HTML matnmi yoki JS kodimi?', "HTML ekranlash (escapeHtml) JS ichidagi qo'shtirnoqdan chiqishni to'xtatadimi?", "JSON.stringify qiymatni qanday xavfsiz qiladi?"],
    remediation: "Qiymatni JSON.stringify bilan seriyalang yoki data-atribut + addEventListener.",
  },
  {
    slug: 'xss-sanitize-config',
    moduleKey: 'sanitization',
    title: 'Xavfsiz sanitizatsiya sozlamasi',
    difficulty: 'MEDIUM',
    timeLimitMin: 20,
    description: 'Forum boy matnni (qalin, havola) qo\'llab-quvvatlashi kerak. To\'rtta implementatsiyadan qaysi biri xavfsiz?',
    objective: 'HTML sanitizatsiyani to\'g\'ri sozlash.',
    prompt: 'Qaysi variant xavfsiz?',
    options: [
      { label: 'A', code: `el.innerHTML = body.replace(/<script>/gi, '');` },
      { label: 'B', code: `el.innerHTML = DOMPurify.sanitize(body, {\n  ALLOWED_TAGS: ['b','i','a','p','ul','li'],\n  ALLOWED_ATTR: ['href'] });` },
      { label: 'C', code: `el.innerHTML = body;` },
      { label: 'D', code: `el.innerHTML = body.replace(/on\\w+=/gi, '');` },
    ],
    correct: 1,
    explanation: "B: DOMPurify ruxsat ro'yxati bilan — faqat kerakli teglar qoladi. A va D qo'lda filtr (chetlab o'tiladi), C — xom HTML.",
    hints: ['Qo\'lda replace() bilan filtr ishonchli mi?', "<scr<script>ipt> yoki onload= kabi variantlar qaysi usullardan o'tib ketadi?", "DOMPurify ruxsat ro'yxati nima qiladi?"],
    remediation: "DOMPurify ni ALLOWED_TAGS/ALLOWED_ATTR ruxsat ro'yxati bilan.",
  },
  {
    slug: 'xss-review-csp',
    moduleKey: 'csp',
    title: 'CSP sarlavhasini baholang',
    difficulty: 'HARD',
    timeLimitMin: 25,
    description: 'Jamoadosh XSS ni tuzatish uchun quyidagi CSP ni qo\'shdi va «endi ekranlash shart emas» dedi. Eng to\'g\'ri baho qaysi?',
    objective: 'CSP ning o\'rni va cheklovlarini tushunish.',
    prompt: 'Qaysi baho to\'g\'ri?',
    code: { title: 'javob sarlavhasi', lang: 'http', code: `Content-Security-Policy: default-src *;
  script-src 'self' 'unsafe-inline'`, notes: [] },
    options: [
      { label: "To'g'ri — CSP qo'shilgach ekranlash shart emas" },
      { label: "CSP ikki jihatdan zaif ('unsafe-inline' va default-src *), va u baribir to'g'ri ekranlash o'rnini bosmaydi — ekranlash birlamchi bo'lib qolishi kerak" },
      { label: "CSP mukammal, muammo yo'q" },
      { label: 'CSP XSS ga aloqador emas' },
    ],
    correct: 1,
    explanation: "Ikki muammo: 'unsafe-inline' inline skriptga ruxsat berib himoyani yo'qqa chiqaradi, default-src * esa juda keng. Eng muhimi — CSP qo'shimcha qatlam, to'g'ri ekranlash/sanitizatsiya baribir birlamchi himoya.",
    hints: ["'unsafe-inline' CSP himoyasiga qanday ta'sir qiladi?", "default-src * nimani anglatadi?", "CSP asosiy himoyami yoki qo'shimcha qatlammi?"],
    remediation: "script-src 'self' (inline'siz), default-src 'self'; va baribir chiqishda ekranlash/sanitizatsiya.",
  },
  {
    slug: 'xss-secure-implementation',
    moduleKey: 'sanitization',
    title: 'To\'liq xavfsiz izoh komponenti',
    difficulty: 'EXPERT',
    timeLimitMin: 30,
    description: 'Izoh komponenti matn, muallif ismini va ixtiyoriy havolani ko\'rsatadi. To\'rtta implementatsiyadan faqat bittasi barcha kontekstlarni to\'g\'ri boshqaradi.',
    objective: 'Bir nechta chiqarish kontekstini birga xavfsiz boshqarish.',
    prompt: 'Qaysi implementatsiya to\'liq xavfsiz?',
    options: [
      {
        label: 'A',
        code: `<div>
  <b>{c.author}</b>
  <span dangerouslySetInnerHTML={{ __html: c.body }} />
  <a href={c.website}>sayt</a>
</div>`,
      },
      {
        label: 'B',
        code: `<div>
  <b>{c.author}</b>
  <span>{c.body}</span>
  {c.website && <a href={safeHref(c.website)}>sayt</a>}
</div>`,
      },
      {
        label: 'C',
        code: `<div dangerouslySetInnerHTML={{
  __html: c.author + ': ' + c.body }} />`,
      },
      {
        label: 'D',
        code: `<div>
  <b>{c.author}</b>
  <span>{c.body}</span>
  <a href={c.website}>sayt</a>
</div>`,
      },
    ],
    correct: 1,
    explanation: "B: muallif va matn {} bilan ekranlanadi (HTML kontekst), havola esa safeHref() bilan sxemasi tekshiriladi (URL kontekst). A — body xom HTML; C — hammasi xom HTML; D — body xavfsiz, lekin href tekshirilmagan (javascript: o'tadi).",
    hints: ['Har bir qiymatni kontekst bo\'yicha tekshiring: matn (HTML) va havola (URL).', "Qaysi variantda body xavfsiz, lekin href tekshirilmagan?", "safeHref() qaysi kontekst uchun kerak?"],
    remediation: "Matnni {} bilan, havolani safeHref() bilan: har bir kontekst o'z himoyasini oladi.",
  },
];

export const XSS_ACHIEVEMENTS = [
  { key: 'XSS_BEGINNER', name: 'XSS boshlovchisi', description: "VulnXSS'da birinchi mashqni yeching.", icon: 'ShieldAlert', xpBonus: 40 },
  { key: 'OUTPUT_SAFETY_EXPERT', name: 'Chiqish xavfsizligi ustasi', description: "VulnXSS'ning barcha mashqlarini yeching.", icon: 'ShieldCheck', xpBonus: 150 },
  { key: 'CSP_DEFENDER', name: 'CSP himoyachisi', description: "CSP modulining viktorinasidan o'ting.", icon: 'ShieldCheck', xpBonus: 60 },
];

export const XSS_CONFIG: CourseConfig = {
  slug: XSS_LAB_SLUG,
  auditPrefix: 'xsslab',
  passRatio: PASS,
  modules: MODULES,
  exercises: EXERCISES,
  datasets: DATASETS,
  comparisons: COMPARISONS,
};
