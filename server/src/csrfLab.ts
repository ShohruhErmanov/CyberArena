// VulnCSRF — CSRF va sessiya cookie himoyasi bo'yicha himoyaga yo'naltirilgan lab.
// Haqiqiy saytlararo so'rov yuborilmaydi, sessiya o'g'irlanmaydi, cookie chiqarilmaydi.
// So'rov inspektori, SameSite jadvali va sessiya vizualizatsiyasi src/lib/sessionSecurity.ts dagi
// haqiqiy tekshiruv funksiyalarini sintetik fixture'lar ustida ishga tushiradi.
import { z } from 'zod';
import type { Router } from 'express';
import type { CourseConfig, CourseExercise, CourseModule, Dataset } from './lib/courseLab.js';
import { ah } from './lib/http.js';
import { rateLimit } from './lib/cache.js';
import {
  type LabSession,
  type SameSite,
  assessCookie,
  cookieSentCrossSite,
  csrfTokenFor,
  logout,
  newSession,
  rotateSession,
  serializeCookie,
  SECURE_SESSION_COOKIE,
  validateRequest,
} from './lib/sessionSecurity.js';

export const CSRF_LAB_SLUG = 'vulncsrf';
export const LAB_ORIGIN = 'https://bank.lab.local';
const ATTACKER_LIKE_ORIGIN = 'https://boshqa-sayt.lab.local';
const HOUR = 3600_000;

interface CodeBlock {
  title: string;
  lang: 'ts' | 'http';
  code: string;
  notes: { line: number; text: string }[];
}
type Tool = 'requests' | 'cookies' | 'samesite' | 'session';
const q = (text: string, options: string[], correct: number, explanation: string) => ({ q: text, options, correct, explanation });

// ---------------------------------------------------------------------------
// Sintetik VulnBank (o'quv muhiti) ma'lumotlari
// ---------------------------------------------------------------------------
export const DATASETS: Dataset[] = [
  {
    name: 'accounts',
    title: 'Hisoblar',
    description: "Soxta foydalanuvchilar va soxta balanslar. Haqiqiy to'lov funksiyasi yo'q.",
    columns: ['id', 'egasi', 'balans'],
    rows: [
      { id: 1, egasi: 'demo_mijoz', balans: '1 250.00 (soxta)' },
      { id: 2, egasi: 'test_ali', balans: '480.00 (soxta)' },
    ],
  },
  {
    name: 'sessions',
    title: 'Sessiyalar',
    description: "Uydirma sessiya identifikatorlari. Platformaning haqiqiy tokenlari hech qachon ko'rsatilmaydi.",
    columns: ['sessiya', 'foydalanuvchi', 'holat'],
    rows: [
      { sessiya: 'sess_demo_a1', foydalanuvchi: 'demo_mijoz', holat: 'faol' },
      { sessiya: 'sess_demo_b2', foydalanuvchi: 'test_ali', holat: 'muddati tugagan' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Cookie inspektori uchun uchta namunaviy cookie (faqat o'quv uchun)
// ---------------------------------------------------------------------------
const COOKIE_SAMPLES = [
  { key: 'A', name: 'session', domain: 'bank.lab.local', path: '/', expires: 'Sessiya oxirigacha', secure: false, httpOnly: false, sameSite: 'None' as SameSite },
  { key: 'B', name: 'session', domain: 'bank.lab.local', path: '/', expires: '1 soat', secure: true, httpOnly: true, sameSite: 'Lax' as SameSite },
  { key: 'C', name: 'session', domain: 'bank.lab.local', path: '/', expires: '1 soat', secure: true, httpOnly: true, sameSite: 'Strict' as SameSite },
].map((c) => ({ ...c, assessment: assessCookie(c), header: serializeCookie(c.name, 'sess_demo_a1', { httpOnly: c.httpOnly, secure: c.secure, sameSite: c.sameSite, path: c.path }) }));

// SameSite jadvali — haqiqiy cookieSentCrossSite funksiyasi bilan hisoblanadi.
const SAMESITE_CASES = [
  { key: 'same', label: "Bir xil saytdagi so'rov", crossSite: false, method: 'POST', topLevelNavigation: false },
  { key: 'link', label: 'Boshqa saytdan havola bosildi (GET, yuqori daraja)', crossSite: true, method: 'GET', topLevelNavigation: true },
  { key: 'form', label: 'Boshqa saytdagi forma (POST)', crossSite: true, method: 'POST', topLevelNavigation: true },
  { key: 'bg', label: "Boshqa saytdan fon so'rovi (fetch/rasm)", crossSite: true, method: 'GET', topLevelNavigation: false },
];
function sameSiteMatrix() {
  return {
    policies: ['Strict', 'Lax', 'None'] as SameSite[],
    cases: SAMESITE_CASES.map((c) => ({
      ...c,
      results: Object.fromEntries((['Strict', 'Lax', 'None'] as SameSite[]).map((p) => [p, cookieSentCrossSite(p, { ...c, secure: true })])),
    })),
  };
}

// ---------------------------------------------------------------------------
// So'rov inspektori stsenariylari — har safar yangi uydirma sessiya bilan ishga tushiriladi
// ---------------------------------------------------------------------------
export const SCENARIOS = [
  { key: 'valid', label: "To'g'ri autentifikatsiyalangan so'rov" },
  { key: 'missing-token', label: "CSRF token yo'q" },
  { key: 'invalid-token', label: "Noto'g'ri CSRF token" },
  { key: 'untrusted-origin', label: 'Ishonchsiz kelib chiqish (Origin)' },
  { key: 'expired', label: 'Muddati tugagan sessiya' },
  { key: 'rotated', label: "Aylantirilgan (eski) sessiya identifikatori" },
] as const;
export type ScenarioKey = (typeof SCENARIOS)[number]['key'];

/** Stsenariy uchun uydirma sessiya ombori va so'rov metadatasi (o'qituvchi labi ham ishlatadi). */
export function buildScenario(key: ScenarioKey) {
  const store = new Map<string, LabSession>();
  const now = Date.now();
  let s = newSession(HOUR, now);
  store.set(s.id, s);
  const base = { method: 'POST', path: '/transfer', origin: LAB_ORIGIN, referer: `${LAB_ORIGIN}/transfer`, sessionId: s.id, csrfToken: csrfTokenFor(s) };
  let meta = { ...base };
  let note = '';
  switch (key) {
    case 'missing-token':
      meta = { ...base, csrfToken: null as unknown as string };
      break;
    case 'invalid-token':
      meta = { ...base, csrfToken: '0'.repeat(32) };
      break;
    case 'untrusted-origin':
      meta = { ...base, origin: ATTACKER_LIKE_ORIGIN, referer: `${ATTACKER_LIKE_ORIGIN}/sahifa` };
      break;
    case 'expired':
      s.expiresAt = now - 1000;
      break;
    case 'rotated': {
      const oldId = s.id;
      s = rotateSession(store, oldId, HOUR, now);
      meta = { ...base, sessionId: oldId };
      note = `Login'dan keyin sessiya ${oldId} → ${s.id} ga almashtirildi; eski identifikator endi ishlamaydi.`;
      break;
    }
  }
  return { meta, store, now, note };
}

function runScenario(key: ScenarioKey) {
  const { meta, store, now, note } = buildScenario(key);
  const result = validateRequest(meta, store, { trustedOrigins: [LAB_ORIGIN], now });
  return {
    key,
    request: {
      method: meta.method,
      url: `${LAB_ORIGIN}${meta.path}`,
      origin: meta.origin,
      referer: meta.referer,
      cookie: `session=${meta.sessionId} (uydirma)`,
      csrfToken: meta.csrfToken ? `${meta.csrfToken.slice(0, 8)}…` : null,
    },
    result,
    note,
  };
}

// Sessiya hayot sikli — haqiqiy funksiyalar bilan har safar yangi uydirma identifikatorlar.
function sessionTimeline() {
  const store = new Map<string, LabSession>();
  const now = Date.now();
  const steps: { state: string; event: string; detail: string; sessionId?: string; ok?: boolean }[] = [];
  const pre = newSession(HOUR, now);
  store.set(pre.id, pre);
  steps.push({ state: 'ANONYMOUS', event: 'Sahifa ochildi', detail: 'Mehmon sessiyasi yaratildi.', sessionId: pre.id });
  const auth = rotateSession(store, pre.id, HOUR, now);
  steps.push({ state: 'AUTHENTICATED', event: 'Login', detail: `Fixation himoyasi: ${pre.id} bekor qilindi, yangi ${auth.id} berildi.`, sessionId: auth.id });
  steps.push({ state: 'COOKIE', event: 'Cookie berildi', detail: serializeCookie('session', auth.id, SECURE_SESSION_COOKIE), sessionId: auth.id });
  const r1 = validateRequest({ method: 'POST', path: '/transfer', origin: LAB_ORIGIN, sessionId: auth.id, csrfToken: csrfTokenFor(auth) }, store, { trustedOrigins: [LAB_ORIGIN], now });
  steps.push({ state: 'ACTIVE', event: "Himoyalangan so'rov", detail: `Natija: ${r1.status}`, sessionId: auth.id, ok: r1.accepted });
  const rot = rotateSession(store, auth.id, HOUR, now);
  steps.push({ state: 'ROTATION', event: 'Sessiya aylantirildi (huquq oshganda/vaqti-vaqti bilan)', detail: `${auth.id} → ${rot.id}`, sessionId: rot.id });
  const r2 = validateRequest({ method: 'POST', path: '/transfer', origin: LAB_ORIGIN, sessionId: auth.id, csrfToken: csrfTokenFor(auth) }, store, { trustedOrigins: [LAB_ORIGIN], now });
  steps.push({ state: 'ROTATION', event: 'Eski identifikator bilan urinish', detail: `Natija: ${r2.status} — rad etildi`, sessionId: auth.id, ok: r2.accepted });
  logout(store, rot.id);
  const r3 = validateRequest({ method: 'POST', path: '/transfer', origin: LAB_ORIGIN, sessionId: rot.id, csrfToken: csrfTokenFor(rot) }, store, { trustedOrigins: [LAB_ORIGIN], now });
  steps.push({ state: 'INVALIDATED', event: 'Logout', detail: `Serverda sessiya bekor qilindi. Keyingi so'rov: ${r3.status}`, sessionId: rot.id, ok: r3.accepted });
  const e = newSession(HOUR, now);
  e.expiresAt = now - 1;
  store.set(e.id, e);
  const r4 = validateRequest({ method: 'POST', path: '/transfer', origin: LAB_ORIGIN, sessionId: e.id, csrfToken: csrfTokenFor(e) }, store, { trustedOrigins: [LAB_ORIGIN], now });
  steps.push({ state: 'EXPIRED', event: 'Muddat tugadi', detail: `Muddati o'tgan sessiya bilan so'rov: ${r4.status}`, sessionId: e.id, ok: r4.accepted });
  return steps;
}

// ---------------------------------------------------------------------------
// Yonma-yon taqqoslashlar (loyihaning haqiqiy Express steki)
// ---------------------------------------------------------------------------
export const COMPARISONS = [
  {
    key: 'token',
    title: 'Synchronizer token naqshi',
    intro: "Holatni o'zgartiruvchi har bir so'rov sessiyaga bog'langan, oldindan aytib bo'lmaydigan token bilan tasdiqlanadi.",
    vulnerable: { title: "Zaif: faqat cookie'ga tayanish", lang: 'ts', code: `app.post('/transfer', requireSession, (req, res) => {
  doTransfer(req.session.userId, req.body.to, req.body.amount);
  res.json({ ok: true });
});`, notes: [{ line: 1, text: "Faqat sessiya cookie tekshiriladi — brauzer uni saytlararo so'rovga ham avtomatik qo'shishi mumkin." }] },
    secure: { title: 'Xavfsiz: token tekshiruvi', lang: 'ts', code: `app.post('/transfer', requireSession, (req, res) => {
  const expected = csrfTokenFor(req.session);
  if (!timingSafeEqual(req.get('x-csrf-token') ?? '', expected))
    return res.status(403).json({ error: 'CSRF token noto\\'g\\'ri' });
  doTransfer(req.session.userId, req.body.to, req.body.amount);
  res.json({ ok: true });
});`, notes: [{ line: 2, text: "Token sessiya siridan hosil qilinadi; boshqa sayt uni bila olmaydi." }, { line: 3, text: "Doimiy vaqtli solishtirish." }] },
  },
  {
    key: 'cookie',
    title: 'Sessiya cookie sozlamalari',
    intro: 'Cookie atributlari CSRF va XSS ta\'sirini sezilarli kamaytiradi.',
    vulnerable: { title: 'Zaif: atributlarsiz', lang: 'http', code: `Set-Cookie: session=sess_demo_a1; Path=/`, notes: [{ line: 1, text: "HttpOnly, Secure, SameSite yo'q." }] },
    secure: { title: 'Xavfsiz', lang: 'http', code: `Set-Cookie: session=sess_demo_a1; Path=/; Max-Age=3600; HttpOnly; Secure; SameSite=Lax`, notes: [{ line: 1, text: 'HttpOnly — JS o\'qiy olmaydi; Secure — faqat HTTPS; SameSite=Lax — saytlararo POST\'da yuborilmaydi.' }] },
  },
  {
    key: 'origin',
    title: 'Origin / Referer tekshiruvi',
    intro: "Brauzer saytlararo so'rovda Origin sarlavhasini qo'yadi; server uni ishonchli ro'yxat bilan solishtiradi. Bu token ustiga qo'shimcha qatlam.",
    vulnerable: { title: "Zaif: kelib chiqish tekshirilmaydi", lang: 'ts', code: `app.post('/settings/email', requireSession, updateEmail);`, notes: [{ line: 1, text: "Qayerdan kelgani tekshirilmaydi." }] },
    secure: { title: 'Xavfsiz', lang: 'ts', code: `const TRUSTED = ['https://bank.lab.local'];
function checkOrigin(req, res, next) {
  const src = req.get('origin') ?? originOf(req.get('referer'));
  if (!src || !TRUSTED.includes(src)) return res.status(403).end();
  next();
}
app.post('/settings/email', requireSession, checkOrigin, verifyCsrf, updateEmail);`, notes: [{ line: 3, text: "Origin bo'lmasa Referer'ning kelib chiqishi ishlatiladi." }, { line: 4, text: 'Ikkalasi ham yo\'q yoki ishonchsiz — rad etiladi.' }] },
  },
  {
    key: 'rotation',
    title: 'Login\'dan keyin sessiyani almashtirish',
    intro: "Session fixation: oldindan ma'lum identifikator login'dan keyin ham saqlanib qolsa xavfli. Yechim — autentifikatsiyadan keyin yangi identifikator.",
    vulnerable: { title: "Zaif: o'sha sessiya davom etadi", lang: 'ts', code: `app.post('/login', async (req, res) => {
  const user = await checkPassword(req.body);
  req.session.userId = user.id; // identifikator o'zgarmadi
  res.redirect('/');
});`, notes: [{ line: 3, text: "Login oldidagi identifikator login'dan keyin ham amal qiladi." }] },
    secure: { title: 'Xavfsiz: regenerate', lang: 'ts', code: `app.post('/login', async (req, res, next) => {
  const user = await checkPassword(req.body);
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    res.redirect('/');
  });
});
app.post('/logout', (req, res) => req.session.destroy(() => res.clearCookie('session').end()));`, notes: [{ line: 3, text: 'Yangi identifikator beriladi, eskisi bekor qilinadi.' }, { line: 9, text: 'Logout serverda sessiyani yo\'q qiladi.' }] },
  },
];

// ---------------------------------------------------------------------------
// 10 modul
// ---------------------------------------------------------------------------
type Mod = CourseModule & { vulnerable: CodeBlock; secure: CodeBlock; tool: Tool };
const M = (m: Omit<Mod, "datasets"> & { datasets?: string[] }): Mod => ({ ...m, datasets: m.datasets ?? [] }) as Mod;

export const MODULES: Mod[] = [
  M({
    key: 'fundamentals', order: 1, tool: 'requests', title: 'CSRF asoslari',
    summary: "Cross-Site Request Forgery nima va nega himoya kerak.",
    objectives: ['CSRF ta\'rifini bilish', "Holatni o'zgartiruvchi so'rovlarni tanish", 'Brauzer cookie\'ni avtomatik qo\'shishini tushunish'],
    theory: [
      "Cross-Site Request Forgery (CSRF) — foydalanuvchi bir saytga kirgan holatda, brauzer o'sha saytga boshqa joydan boshlangan so'rov yuborganda paydo bo'ladigan xavf. Brauzer sessiya cookie'sini avtomatik qo'shgani uchun server so'rovni foydalanuvchiniki deb o'ylashi mumkin.",
      "Xavf holatni o'zgartiruvchi so'rovlarda: pul o'tkazish, email yoki parolni o'zgartirish, sozlamalar. GET so'rovlari hech qachon holatni o'zgartirmasligi kerak.",
      "Himoya qatlamlari: CSRF token (asosiy), SameSite cookie, Origin/Referer tekshiruvi va muhim amallar uchun qayta autentifikatsiya.",
    ],
    flow: ['Foydalanuvchi bankka kirgan', "Boshqa sahifadan so'rov boshlanadi", "Brauzer cookie'ni qo'shishi mumkin", 'Himoya: token + SameSite + Origin'],
    datasets: ['accounts'],
    vulnerable: COMPARISONS[0].vulnerable as CodeBlock, secure: COMPARISONS[0].secure as CodeBlock,
    testCases: [
      { label: "Bank sahifasidan so'rov", input: 'Origin: bank.lab.local + token', vulnerable: 'Qabul qilinadi.', secure: 'Qabul qilinadi.' },
      { label: "Boshqa saytdan boshlangan so'rov", input: "Origin: boshqa-sayt, token yo'q", vulnerable: 'Faqat cookie bilan qabul qilinishi mumkin.', secure: '403 — token va Origin tekshiruvidan o\'tmaydi.' },
    ],
    remediation: ["Holatni o'zgartiruvchi so'rovlar uchun CSRF token talab qiling.", "GET bilan holatni o'zgartirmang.", 'SameSite=Lax/Strict cookie va Origin tekshiruvi.'],
    quiz: [
      q('CSRF nimaga tayanadi?', ['Parolni taxmin qilishga', "Brauzer sessiya cookie'sini avtomatik qo'shishiga", 'SQL in\'eksiyaga', 'DNS ga'], 1, "Brauzer cookie'ni so'rovga avtomatik qo'shadi; himoyasiz server bunga ishonib qoladi."),
      q("Qaysi so'rov CSRF uchun eng muhim?", ['Rasm yuklash (GET)', "Pul o'tkazish (POST)", 'Bosh sahifani ochish', 'CSS fayl'], 1, "Holatni o'zgartiruvchi so'rovlar himoyalanishi kerak."),
      q("GET so'rovlari haqida qaysi gap to'g'ri?", ["Holatni o'zgartirishi mumkin", "Holatni o'zgartirmasligi kerak", 'Faqat admin uchun', 'Har doim shifrlangan'], 1, "GET xavfsiz usul bo'lishi kerak; holat POST/PUT/DELETE bilan o'zgaradi."),
    ],
  }),
  M({
    key: 'cookies', order: 2, tool: 'cookies', title: 'Brauzer cookie mexanikasi',
    summary: "Cookie qanday saqlanadi, yuboriladi va qaysi atributlar bor.",
    objectives: ['Cookie atributlarini bilish', 'Domain va Path vazifasini tushunish', 'Cookie qachon yuborilishini bilish'],
    theory: [
      "Server Set-Cookie sarlavhasi bilan cookie beradi; brauzer uni saqlab, keyingi mos so'rovlarga Cookie sarlavhasi sifatida qo'shadi.",
      "Asosiy atributlar: Domain va Path (qaysi manzillarga yuboriladi), Expires/Max-Age (qachongacha), Secure (faqat HTTPS), HttpOnly (JS o'qiy olmaydi), SameSite (saytlararo so'rovlarda yuboriladimi).",
      "Sessiya cookie'si eng qimmatli cookie: uning atributlari to'g'ri sozlanishi CSRF va XSS ta'sirini kamaytiradi.",
    ],
    flow: ['Server: Set-Cookie', 'Brauzer saqlaydi', "Mos so'rovda Cookie sarlavhasi", 'Atributlar qachon yuborilishini belgilaydi'],
    datasets: ['sessions'],
    vulnerable: COMPARISONS[1].vulnerable as CodeBlock, secure: COMPARISONS[1].secure as CodeBlock,
    testCases: [{ label: 'Atributsiz cookie', input: 'session=…; Path=/', vulnerable: 'HTTP orqali, JS orqali va saytlararo yuboriladi.', secure: 'HttpOnly; Secure; SameSite=Lax bilan cheklangan.' }],
    remediation: ['Sessiya cookie\'siga HttpOnly, Secure, SameSite qo\'ying.', 'Qisqa amal qilish muddati.', 'Path/Domain\'ni keragicha toraytiring.'],
    quiz: [
      q('Cookie qaysi sarlavha bilan beriladi?', ['Cookie', 'Set-Cookie', 'Authorization', 'Origin'], 1, 'Server Set-Cookie, brauzer esa Cookie sarlavhasini yuboradi.'),
      q('Max-Age nimani belgilaydi?', ['Domenni', "Cookie qancha vaqt amal qilishini", 'Shifrlashni', 'SameSite ni'], 1, 'Max-Age/Expires — muddat.'),
      q("Eng qimmatli cookie odatda qaysi?", ['Til sozlamasi', 'Sessiya cookie\'si', 'Mavzu (dark/light)', 'Analitika'], 1, 'Sessiya cookie — foydalanuvchini autentifikatsiya qiladi.'),
    ],
  }),
  M({
    key: 'samesite', order: 3, tool: 'samesite', title: 'SameSite cookie siyosatlari',
    summary: 'Strict, Lax va None saytlararo so\'rovlarda qanday ishlaydi.',
    objectives: ['Strict/Lax/None farqini bilish', "Lax nega standart tanlov ekanini tushunish", 'None faqat Secure bilan ishlashini bilish'],
    theory: [
      "SameSite brauzerga cookie'ni boshqa saytdan boshlangan so'rovlarga qo'shish-qo'shmaslikni aytadi.",
      "Strict — hech qachon saytlararo yuborilmaydi (eng qat'iy; tashqi havoladan kelganda foydalanuvchi tizimdan chiqqan bo'lib ko'rinadi). Lax — faqat yuqori darajadagi navigatsiya va xavfsiz usul (GET) bo'lsa yuboriladi; saytlararo POST'da yo'q. None — har doim yuboriladi va Secure talab qiladi.",
      "Ko'pchilik zamonaviy brauzerlar atribut ko'rsatilmasa Lax'ni qo'llaydi. SameSite kuchli qatlam, lekin CSRF token o'rnini to'liq bosmaydi (masalan, bir xil saytdagi subdomenlar, eski brauzerlar).",
    ],
    flow: ['Saytlararo so\'rov', 'Strict: yuborilmaydi', 'Lax: faqat GET navigatsiyada', 'None: yuboriladi (Secure bilan)'],
    vulnerable: { title: 'Zaif: SameSite=None', lang: 'http', code: `Set-Cookie: session=…; Secure; SameSite=None`, notes: [{ line: 1, text: "Saytlararo POST so'rovlariga ham qo'shiladi." }] },
    secure: { title: 'Xavfsiz: Lax yoki Strict', lang: 'http', code: `Set-Cookie: session=…; HttpOnly; Secure; SameSite=Lax`, notes: [{ line: 1, text: "Saytlararo POST'da yuborilmaydi; oddiy havolalar ishlayveradi." }] },
    testCases: [
      { label: 'Boshqa saytdagi forma (POST)', input: 'SameSite=None', vulnerable: 'Cookie yuboriladi.', secure: 'Lax/Strict: yuborilmaydi.' },
      { label: 'Boshqa saytdan havola (GET)', input: 'SameSite=Lax', vulnerable: '—', secure: 'Lax: yuboriladi; Strict: yuborilmaydi.' },
    ],
    remediation: ['Sessiya cookie\'si uchun SameSite=Lax (yoki Strict).', 'None faqat zarur bo\'lsa va Secure bilan.', 'SameSite\'ni token bilan birga ishlating.'],
    quiz: [
      q("SameSite=Lax saytlararo POST formada cookie yuboradimi?", ['Ha', "Yo'q", 'Faqat Chrome\'da', 'Faqat HTTP\'da'], 1, 'Lax faqat yuqori darajadagi GET navigatsiyada yuboradi.'),
      q('SameSite=None uchun qaysi atribut majburiy?', ['HttpOnly', 'Secure', 'Path', 'Domain'], 1, 'Brauzerlar None\'ni faqat Secure bilan qabul qiladi.'),
      q("SameSite CSRF token o'rnini to'liq bosadimi?", ['Ha', "Yo'q — qo'shimcha qatlam", 'Faqat Strict bossa', 'Faqat None bossa'], 1, 'Token asosiy himoya bo\'lib qoladi.'),
    ],
  }),
  M({
    key: 'tokens', order: 4, tool: 'requests', title: 'CSRF token himoyasi',
    summary: 'Synchronizer token va double-submit naqshlari.',
    objectives: ['Synchronizer token qanday ishlashini bilish', "Double-submit naqshi va uning cheklovlarini bilish", 'Tokenni to\'g\'ri tekshirish'],
    theory: [
      "Synchronizer token: server har bir sessiya uchun oldindan aytib bo'lmaydigan token yaratadi, uni formaga yoki sarlavhaga qo'yadi va har bir holatni o'zgartiruvchi so'rovda sessiyadagi qiymat bilan solishtiradi. Boshqa sayt bu tokenni bila olmaydi.",
      "Double-submit cookie: token ham cookie'da, ham so'rov tanasida/sarlavhada yuboriladi, server ikkalasini solishtiradi. Sessiyasiz ilovalar uchun qulay, lekin cheklovlari bor: subdomen orqali cookie o'rnatilishi mumkin bo'lsa zaiflashadi; HMAC bilan imzolangan variant afzal.",
      "Tokenni doimiy vaqtda solishtiring, uni URL'ga qo'ymang (loglarga tushadi) va har bir sessiya uchun alohida qiling.",
    ],
    flow: ['Server token yaratadi', 'Formaga/sarlavhaga qo\'yiladi', "So'rov bilan qaytadi", 'Server sessiya bilan solishtiradi'],
    vulnerable: { title: "Zaif: token faqat bor-yo'qligi tekshiriladi", lang: 'ts', code: `if (!req.body.csrf) return res.status(403).end();
doTransfer(/* ... */);`, notes: [{ line: 1, text: "Istalgan qiymat o'tadi — token sessiyaga solishtirilmayapti." }] },
    secure: { title: 'Xavfsiz: sessiyaga solishtirish', lang: 'ts', code: `const expected = csrfTokenFor(req.session);
if (!timingSafeEqual(req.body.csrf ?? '', expected)) return res.status(403).end();
doTransfer(/* ... */);`, notes: [{ line: 2, text: 'Qiymat sessiyadagi token bilan doimiy vaqtda solishtiriladi.' }] },
    testCases: [
      { label: "Token yo'q", input: 'csrf: —', vulnerable: '403 (yaxshi).', secure: '403.' },
      { label: 'Ixtiyoriy qiymat', input: 'csrf: 000…', vulnerable: 'Qabul qilinadi (xato!).', secure: '403 — sessiyaga mos emas.' },
    ],
    remediation: ['Tokenni sessiyaga bog\'lang va doimiy vaqtda solishtiring.', 'Tokenni URL\'ga qo\'ymang.', 'Double-submit ishlatilsa — imzolangan (HMAC) variant.'],
    quiz: [
      q('Synchronizer token qayerda saqlanadi?', ['Faqat URL\'da', 'Server sessiyasida (va formada)', "Hech qayerda", 'DNS da'], 1, 'Server sessiyadagi qiymat bilan solishtiradi.'),
      q('Token mavjudligini tekshirish yetarlimi?', ['Ha', "Yo'q — sessiyadagi qiymatga solishtirish kerak", 'Faqat POST uchun', 'Faqat GET uchun'], 1, 'Istalgan qiymat o\'tib ketmasligi kerak.'),
      q('Double-submit naqshining zaif tomoni?', ['Juda sekin', "Subdomen orqali cookie o'rnatilishi mumkin bo'lsa zaiflashadi", 'HTTPS da ishlamaydi', 'Hech qanday'], 1, 'Imzolangan (HMAC) variant bu xavfni kamaytiradi.'),
    ],
  }),
  M({
    key: 'origin', order: 5, tool: 'requests', title: 'Origin va Referer tekshiruvi',
    summary: "So'rov qayerdan boshlanganini sarlavhalar orqali tekshirish.",
    objectives: ['Origin sarlavhasini bilish', "Referer'ni zaxira sifatida ishlatish", "Sarlavha yo'q holatini to'g'ri boshqarish"],
    theory: [
      "Brauzer ko'p so'rovlarga Origin sarlavhasini qo'yadi — so'rovni boshlagan sahifaning sxema+domen+porti. Server uni ishonchli kelib chiqishlar ro'yxati bilan solishtiradi.",
      "Origin bo'lmasa, Referer'ning kelib chiqishi zaxira sifatida ishlatiladi. Ikkalasi ham yo'q bo'lsa, holatni o'zgartiruvchi so'rovni rad etish xavfsizroq.",
      "Bu tekshiruv chuqur himoya qatlami: u token bilan birga ishlatiladi, uning o'rniga emas.",
    ],
    flow: ["So'rov keldi", 'Origin bormi?', "Yo'q bo'lsa Referer kelib chiqishi", "Ishonchli ro'yxat bilan solishtirish"],
    vulnerable: COMPARISONS[2].vulnerable as CodeBlock, secure: COMPARISONS[2].secure as CodeBlock,
    testCases: [
      { label: 'Ishonchli Origin', input: 'https://bank.lab.local', vulnerable: 'Qabul.', secure: 'Qabul (token ham to\'g\'ri bo\'lsa).' },
      { label: 'Boshqa Origin', input: 'https://boshqa-sayt.lab.local', vulnerable: 'Qabul (xato!).', secure: '403.' },
    ],
    remediation: ['Origin\'ni ishonchli ro\'yxat bilan solishtiring.', "Origin yo'q bo'lsa Referer kelib chiqishidan foydalaning.", 'Ikkalasi ham yo\'q bo\'lsa rad eting.'],
    quiz: [
      q('Origin sarlavhasi nimani bildiradi?', ["So'rovni boshlagan sahifaning kelib chiqishi", 'Foydalanuvchi IP manzili', 'Cookie qiymati', 'Server nomi'], 0, 'Sxema + domen + port.'),
      q("Origin yo'q bo'lsa nima qilinadi?", ['Darhol qabul qilinadi', "Referer kelib chiqishi tekshiriladi; u ham yo'q bo'lsa rad etiladi", 'Cookie o\'chiriladi', 'Hech narsa'], 1, 'Zaxira va xavfsiz standart.'),
      q('Origin tekshiruvi tokenning o\'rnini bosadimi?', ['Ha', "Yo'q — qo'shimcha qatlam", 'Faqat GET uchun', 'Faqat admin uchun'], 1, 'Chuqur himoya.'),
    ],
  }),
  M({
    key: 'httponly-secure', order: 6, tool: 'cookies', title: 'HttpOnly va Secure cookie',
    summary: 'Cookie\'ni JS va shifrlanmagan aloqadan himoyalash.',
    objectives: ['HttpOnly vazifasini bilish', 'Secure vazifasini bilish', 'Ularning CSRF bilan munosabatini tushunish'],
    theory: [
      "HttpOnly — cookie'ni document.cookie orqali JavaScript o'qiy olmaydi. XSS bo'lgan taqdirda ham sessiya identifikatori skriptga ochilmaydi.",
      "Secure — cookie faqat HTTPS orqali yuboriladi; tarmoqni tinglash orqali olinmaydi.",
      "Muhim: HttpOnly va Secure CSRF'ni to'xtatmaydi — brauzer cookie'ni baribir so'rovga qo'shadi. Ular boshqa xavflarni kamaytiradi; CSRF uchun token va SameSite kerak.",
    ],
    flow: ['HttpOnly: JS o\'qiy olmaydi', 'Secure: faqat HTTPS', "CSRF uchun: token + SameSite"],
    vulnerable: { title: 'Zaif: JS cookie\'ni o\'qiy oladi', lang: 'http', code: `Set-Cookie: session=sess_demo_a1; Path=/`, notes: [{ line: 1, text: "HttpOnly va Secure yo'q." }] },
    secure: { title: 'Xavfsiz', lang: 'ts', code: `res.cookie('session', id, {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  maxAge: 60 * 60 * 1000,
});`, notes: [{ line: 2, text: 'JS o\'qiy olmaydi.' }, { line: 3, text: 'Faqat HTTPS.' }, { line: 4, text: 'Saytlararo POST\'da yuborilmaydi.' }] },
    testCases: [{ label: 'XSS bo\'lgan sahifada', input: 'document.cookie', vulnerable: 'Sessiya identifikatori ko\'rinadi.', secure: "HttpOnly — sessiya cookie'si ko'rinmaydi." }],
    remediation: ['Sessiya cookie\'siga HttpOnly va Secure.', 'Faqat HTTPS.', 'CSRF uchun alohida token va SameSite.'],
    quiz: [
      q('HttpOnly nimani taqiqlaydi?', ['HTTPS ni', "JavaScript'ning cookie'ni o'qishini", 'Saytlararo so\'rovni', 'Cookie muddatini'], 1, 'document.cookie orqali o\'qib bo\'lmaydi.'),
      q('Secure atributi nimani ta\'minlaydi?', ['Cookie faqat HTTPS orqali yuboriladi', 'Cookie shifrlanadi', 'JS o\'qiy olmaydi', 'CSRF to\'xtaydi'], 0, 'Faqat xavfsiz kanal.'),
      q("HttpOnly CSRF'ni to'xtatadimi?", ['Ha', "Yo'q — brauzer cookie'ni baribir qo'shadi", 'Faqat Strict bilan', 'Faqat GET uchun'], 1, 'CSRF uchun token va SameSite kerak.'),
    ],
  }),
  M({
    key: 'lifecycle', order: 7, tool: 'session', title: 'Sessiya hayot sikli',
    summary: 'Mehmondan autentifikatsiyagacha, faollikdan bekor qilishgacha.',
    objectives: ['Sessiya holatlarini bilish', 'Har bir bosqichda nima bo\'lishini tushunish', 'Serverda sessiya saqlashning ahamiyatini bilish'],
    theory: [
      "Tipik sikl: ANONYMOUS (mehmon) → AUTHENTICATED (login) → ACTIVE (so'rovlar) → ROTATION (identifikator almashtirilishi) → EXPIRED/INVALIDATED (muddat yoki logout).",
      "Sessiya holati serverda saqlanadi; cookie faqat identifikatorni tashiydi. Shu sababli server sessiyani istalgan payt bekor qila oladi.",
      "Har bir bosqich xavfsizlik nuqtasi: login'da almashtirish, faollikda token tekshiruvi, logout'da serverda yo'q qilish.",
    ],
    flow: ['ANONYMOUS', 'AUTHENTICATED', 'ACTIVE', 'ROTATION', 'EXPIRED / INVALIDATED'],
    datasets: ['sessions'],
    vulnerable: { title: 'Zaif: logout faqat cookie\'ni o\'chiradi', lang: 'ts', code: `app.post('/logout', (req, res) => {
  res.clearCookie('session').end(); // serverda sessiya qoladi
});`, notes: [{ line: 2, text: "Identifikator boshqa joyda saqlangan bo'lsa, u hali ham amal qiladi." }] },
    secure: { title: 'Xavfsiz: serverda yo\'q qilish', lang: 'ts', code: `app.post('/logout', (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('session').end();
  });
});`, notes: [{ line: 2, text: 'Sessiya serverda bekor qilinadi.' }] },
    testCases: [{ label: "Logout'dan keyingi so'rov", input: 'eski sessiya identifikatori', vulnerable: 'Hali qabul qilinishi mumkin.', secure: '401 — sessiya bekor qilingan.' }],
    remediation: ['Logout\'da sessiyani serverda yo\'q qiling.', 'Sessiya holatini serverda saqlang.', 'Muddat va faolsizlik chegarasi qo\'ying.'],
    quiz: [
      q('Sessiya holati qayerda saqlanishi kerak?', ['Faqat cookie\'da', 'Serverda; cookie faqat identifikatorni tashiydi', 'URL\'da', 'localStorage\'da'], 1, 'Server istalgan payt bekor qila oladi.'),
      q('To\'g\'ri logout nima qiladi?', ["Faqat cookie'ni o'chiradi", 'Serverda sessiyani yo\'q qiladi va cookie\'ni tozalaydi', 'Sahifani yangilaydi', 'Hech narsa'], 1, 'Serverda bekor qilish shart.'),
      q('Sikldagi qaysi bosqichda identifikator almashtiriladi?', ['ANONYMOUS', 'ROTATION (va login)', 'EXPIRED', 'Hech qachon'], 1, "Login va huquq oshganda yangi identifikator."),
    ],
  }),
  M({
    key: 'fixation', order: 8, tool: 'session', title: 'Session fixation himoyasi',
    summary: "Login'dan keyin identifikatorni almashtirish nega shart.",
    objectives: ['Session fixation tushunchasini bilish', 'regenerate() ishlatish', 'URL\'da identifikator tashimaslik'],
    theory: [
      "Session fixation: agar login oldidagi sessiya identifikatori login'dan keyin ham o'zgarmasa, kimdir oldindan bilgan identifikator autentifikatsiyalangan sessiyaga aylanib qolishi mumkin.",
      "Yechim oddiy: muvaffaqiyatli autentifikatsiyadan keyin yangi identifikator bering va eskisini bekor qiling (Express: req.session.regenerate).",
      "Qo'shimcha: identifikatorni hech qachon URL'da tashimang, faqat HttpOnly cookie'da; tashqi manbadan kelgan identifikatorni qabul qilmang.",
    ],
    flow: ['Login oldidan identifikator X', 'Muvaffaqiyatli login', 'X bekor qilinadi', 'Yangi identifikator Y beriladi'],
    vulnerable: COMPARISONS[3].vulnerable as CodeBlock, secure: COMPARISONS[3].secure as CodeBlock,
    testCases: [{ label: "Login'dan keyin eski identifikator", input: 'X', vulnerable: 'Autentifikatsiyalangan sessiya sifatida ishlaydi.', secure: '401 — X bekor qilingan, faqat Y ishlaydi.' }],
    remediation: ["Login'dan keyin req.session.regenerate().", 'Identifikatorni URL\'da tashimang.', 'Tashqaridan kelgan identifikatorni qabul qilmang.'],
    quiz: [
      q("Session fixation'ning asosiy sababi?", ["Login'dan keyin identifikator o'zgarmasligi", 'Zaif parol', 'HTTPS yo\'qligi', 'Katta cookie'], 0, 'Oldindan ma\'lum identifikator autentifikatsiyalangan bo\'lib qoladi.'),
      q('Express\'da qaysi metod yangi identifikator beradi?', ['req.session.save', 'req.session.regenerate', 'res.clearCookie', 'req.session.touch'], 1, 'regenerate — yangi identifikator.'),
      q('Sessiya identifikatorini qayerda tashish xavfsiz?', ["URL so'rov parametrida", 'HttpOnly cookie\'da', 'Sahifa sarlavhasida', 'localStorage\'da'], 1, "URL loglarga va Referer'ga tushadi."),
    ],
  }),
  M({
    key: 'rotation', order: 9, tool: 'session', title: 'Sessiya aylanishi va muddati',
    summary: "Identifikatorni vaqti-vaqti bilan almashtirish va muddat chegaralari.",
    objectives: ['Mutlaq va faolsizlik muddatini farqlash', 'Huquq oshganda aylantirish', 'Muhim amallar uchun qayta autentifikatsiya'],
    theory: [
      "Ikki xil muddat: faolsizlik muddati (masalan, 30 daqiqa harakatsizlik) va mutlaq muddat (masalan, 8 soatdan keyin baribir qayta login).",
      "Identifikatorni login'da, huquq oshganda (masalan, admin rejimi) va vaqti-vaqti bilan almashtiring; eski identifikator darhol ishlamasligi kerak.",
      "Muhim amallar (parol yoki email o'zgartirish, katta o'tkazma) uchun qayta autentifikatsiya so'rang — sessiya ochiq qolgan bo'lsa ham.",
    ],
    flow: ['Faol sessiya', 'Aylantirish: yangi identifikator', 'Eskisi rad etiladi', "Muddat tugasa — qayta login"],
    vulnerable: { title: 'Zaif: cheksiz sessiya', lang: 'ts', code: `res.cookie('session', id); // muddat yo'q, aylanish yo'q`, notes: [{ line: 1, text: 'Sessiya cheksiz amal qiladi.' }] },
    secure: { title: 'Xavfsiz: muddat + qayta autentifikatsiya', lang: 'ts', code: `app.use(session({ rolling: true, cookie: { maxAge: 30 * 60 * 1000 } })); // faolsizlik
if (Date.now() - req.session.createdAt > 8 * HOUR) return forceLogin(res);    // mutlaq
app.post('/settings/password', requireRecentAuth(5 * 60 * 1000), changePassword);`, notes: [{ line: 1, text: 'Faolsizlik muddati.' }, { line: 2, text: 'Mutlaq muddat.' }, { line: 3, text: 'Muhim amal uchun yaqinda autentifikatsiya talab qilinadi.' }] },
    testCases: [
      { label: 'Muddati o\'tgan sessiya', input: 'expiresAt < now', vulnerable: 'Qabul.', secure: '401.' },
      { label: 'Aylantirilgan eski identifikator', input: 'eski id', vulnerable: 'Qabul.', secure: '401.' },
    ],
    remediation: ['Faolsizlik va mutlaq muddat.', 'Login va huquq oshganda aylantirish.', 'Muhim amallar uchun qayta autentifikatsiya.'],
    quiz: [
      q('Faolsizlik muddati nimani bildiradi?', ['Sessiya umuman tugamaydi', 'Harakatsizlikdan keyin sessiya tugaydi', 'Faqat logout\'da tugaydi', 'Parol muddati'], 1, 'Masalan, 30 daqiqa harakatsizlik.'),
      q('Identifikator qachon almashtirilishi kerak?', ['Hech qachon', 'Login, huquq oshganda va vaqti-vaqti bilan', 'Faqat logout\'da', 'Har bir so\'rovda'], 1, 'Eski identifikator darhol bekor qilinadi.'),
      q('Parolni o\'zgartirishdan oldin nima so\'rash kerak?', ['Hech narsa', 'Qayta autentifikatsiya', 'Faqat CAPTCHA', 'Email manzil'], 1, 'Ochiq sessiya yetarli emas.'),
    ],
  }),
  M({
    key: 'defense', order: 10, tool: 'requests', title: 'Chuqur himoya arxitekturasi',
    summary: 'Barcha qatlamlarni birlashtirgan sessiya xavfsizligi.',
    objectives: ['Qatlamlarni sanab berish', "Har bir qatlam qaysi xavfdan himoya qilishini bilish", 'To\'liq tekshiruv zanjirini qurish'],
    theory: [
      "Hech bir qatlam yagona emas. Tavsiya etilgan to'plam: (1) holatni faqat POST/PUT/DELETE bilan o'zgartirish; (2) CSRF token; (3) SameSite=Lax/Strict; (4) Origin/Referer tekshiruvi; (5) HttpOnly + Secure; (6) login'da aylantirish, muddat, server tomonida logout; (7) muhim amallar uchun qayta autentifikatsiya.",
      "Tekshiruv tartibi: sessiya faolmi → kelib chiqish ishonchlimi → token mosmi. Har bir rad etish sababini jurnalga yozing (maxfiy qiymatlarsiz).",
      "Bu laboratoriyadagi so'rov inspektori aynan shu zanjirni ishga tushiradi.",
    ],
    flow: ['Xavfsiz HTTP usuli', 'Faol sessiya', 'Ishonchli kelib chiqish', 'To\'g\'ri CSRF token', 'Qayta autentifikatsiya (muhim amal)'],
    datasets: ['accounts', 'sessions'],
    vulnerable: { title: 'Zaif: bitta qatlam', lang: 'ts', code: `app.post('/transfer', requireSession, doTransfer);`, notes: [{ line: 1, text: 'Faqat sessiya — boshqa qatlamlar yo\'q.' }] },
    secure: { title: 'Xavfsiz: zanjir', lang: 'ts', code: `app.post('/transfer',
  requireSession,        // faol, muddati o'tmagan, bekor qilinmagan
  checkOrigin,           // Origin / Referer
  verifyCsrf,            // synchronizer token
  requireRecentAuth(),   // muhim amal
  doTransfer);`, notes: [{ line: 2, text: 'Sessiya.' }, { line: 3, text: 'Kelib chiqish.' }, { line: 4, text: 'Token.' }, { line: 5, text: 'Qayta autentifikatsiya.' }] },
    testCases: [{ label: "Barcha tekshiruvlardan o'tgan so'rov", input: 'faol sessiya + ishonchli Origin + to\'g\'ri token', vulnerable: '—', secure: '200.' }],
    remediation: ['Qatlamlarni birga qo\'llang.', 'Rad etish sabablarini jurnalga yozing.', 'Muntazam test va kod tahlili.'],
    quiz: [
      q("Chuqur himoya nima?", ['Bitta kuchli qatlam', 'Bir nechta mustaqil qatlam', 'Faqat HTTPS', 'Faqat token'], 1, 'Bir qatlam yiqilsa, boshqasi ushlab qoladi.'),
      q('Tavsiya etilgan tekshiruv tartibi?', ['Token → Sessiya → Origin', 'Sessiya → Kelib chiqish → Token', 'Faqat token', 'Faqat Origin'], 1, 'Avval sessiya, keyin kelib chiqish, keyin token.'),
      q('Qaysi biri CSRF qatlami EMAS?', ['CSRF token', 'SameSite', 'Origin tekshiruvi', 'Rasmni siqish'], 3, 'Rasmni siqish xavfsizlikka aloqador emas.'),
    ],
  }),
];

// ---------------------------------------------------------------------------
// 10 mashq (3 Boshlang'ich, 3 Oson, 2 O'rta, 1 Qiyin, 1 Ekspert)
// ---------------------------------------------------------------------------
type Ex = CourseExercise & { code?: CodeBlock };
export const EXERCISES: Ex[] = [
  {
    slug: 'csrf-missing-protection', moduleKey: 'fundamentals', title: "Yetishmayotgan CSRF himoyasi", difficulty: 'BEGINNER', timeLimitMin: 10,
    description: "Pul o'tkazish endpointini o'qing va nima yetishmayotganini aniqlang.",
    objective: "Faqat cookie'ga tayanadigan holatni o'zgartiruvchi endpointni tanish.",
    prompt: 'Bu endpointda asosan nima yetishmayapti?',
    code: { title: 'transfer.ts', lang: 'ts', code: `app.post('/transfer', requireSession, (req, res) => {
  doTransfer(req.session.userId, req.body.to, req.body.amount);
  res.json({ ok: true });
});`, notes: [] },
    options: [{ label: 'Rate limiting' }, { label: "CSRF token tekshiruvi (holatni o'zgartiruvchi so'rov faqat cookie'ga tayanmoqda)" }, { label: 'Kesh sarlavhalari' }, { label: 'JSON sxema' }],
    correct: 1,
    explanation: "Endpoint faqat sessiya cookie'siga tayanadi. Brauzer cookie'ni avtomatik qo'shishi mumkin bo'lgani uchun sessiyaga bog'langan CSRF token tekshiruvi kerak.",
    hints: ["Bu so'rov holatni o'zgartiradimi?", "Server foydalanuvchi niyatini nimaga qarab tasdiqlayapti — faqat cookie'gami?", 'Boshqa sayt bila olmaydigan qaysi qiymat qo\'shilishi kerak?'],
    remediation: "verifyCsrf middleware: sessiyaga bog'langan token, doimiy vaqtli solishtirish.",
  },
  {
    slug: 'csrf-state-changing', moduleKey: 'fundamentals', title: "Holatni o'zgartiruvchi so'rov", difficulty: 'BEGINNER', timeLimitMin: 10,
    description: "Qaysi endpoint HTTP usullarining to'g'ri ishlatilishiga zid?",
    objective: "Xavfsiz va holatni o'zgartiruvchi usullarni farqlash.",
    prompt: 'Qaysi variant muammoli?',
    options: [
      { label: 'A', code: `app.get('/balance', requireSession, showBalance);` },
      { label: 'B', code: `app.get('/transfer', requireSession, (req, res) => doTransfer(req.query.to, req.query.amount));` },
      { label: 'C', code: `app.post('/transfer', requireSession, verifyCsrf, doTransfer);` },
      { label: 'D', code: `app.get('/history', requireSession, showHistory);` },
    ],
    correct: 1,
    explanation: "B: pul o'tkazish GET bilan qilinmoqda. GET holatni o'zgartirmasligi kerak — u havola yoki rasm orqali ham ishga tushishi mumkin va SameSite=Lax ham uni to'xtatmaydi.",
    hints: ["Qaysi variant ma'lumotni faqat o'qiydi, qaysi biri o'zgartiradi?", "GET so'rovlari qanday yo'llar bilan avtomatik yuborilishi mumkin?", "SameSite=Lax yuqori darajadagi GET navigatsiyada cookie yuboradimi?"],
    remediation: "Holatni o'zgartiruvchi amallarni POST/PUT/DELETE ga o'tkazing va CSRF token qo'shing.",
  },
  {
    slug: 'csrf-compare-samesite', moduleKey: 'samesite', title: 'SameSite siyosatlarini solishtiring', difficulty: 'BEGINNER', timeLimitMin: 10,
    description: "Boshqa saytdagi forma bankka POST yuboradi. Qaysi siyosatda sessiya cookie'si qo'shilmaydi?",
    objective: 'Strict/Lax/None farqini amalda bilish.',
    prompt: "Qaysi javob to'g'ri?",
    options: [{ label: "Faqat None'da qo'shilmaydi" }, { label: "Strict va Lax'da qo'shilmaydi, None'da qo'shiladi" }, { label: "Uchalasida ham qo'shiladi" }, { label: "Faqat Lax'da qo'shilmaydi" }],
    correct: 1,
    explanation: "Saytlararo POST'da Strict ham, Lax ham cookie yubormaydi. None esa (Secure bilan) yuboradi — shuning uchun sessiya cookie'si uchun None tavsiya etilmaydi.",
    hints: ["Bu saytlararo so'rovmi yoki bir xil saytdagi?", "Lax qaysi holatda cookie yuboradi — GET navigatsiyada yoki POST'da?", "None qanday atribut bilan birga ishlaydi va nima qiladi?"],
    remediation: 'Sessiya cookie\'si uchun SameSite=Lax (yoki Strict).',
  },
  {
    slug: 'csrf-token-validation', moduleKey: 'tokens', title: 'CSRF token tekshiruvini sozlang', difficulty: 'EASY', timeLimitMin: 15,
    description: "To'rtta middleware'dan qaysi biri tokenni to'g'ri tekshiradi?",
    objective: "Tokenni sessiyaga to'g'ri solishtirish.",
    prompt: 'Qaysi variant xavfsiz?',
    options: [
      { label: 'A', code: `if (!req.body.csrf) return res.status(403).end();` },
      { label: 'B', code: `if (req.body.csrf !== req.cookies.csrf) return res.status(403).end(); // imzosiz` },
      { label: 'C', code: `if (!timingSafeEqual(req.get('x-csrf-token') ?? '', csrfTokenFor(req.session)))\n  return res.status(403).end();` },
      { label: 'D', code: `if (req.query.csrf === undefined) return res.status(403).end();` },
    ],
    correct: 2,
    explanation: "C: token sessiyadan hosil qilingan qiymat bilan doimiy vaqtda solishtiriladi. A va D faqat mavjudlikni tekshiradi; B — imzosiz double-submit (cookie boshqa yo'l bilan o'rnatilishi mumkin bo'lsa zaif).",
    hints: ['Qaysi variantda token biror maxfiy qiymatga solishtirilyapti?', "Faqat «token bormi» tekshiruvi istalgan qiymatni o'tkazadimi?", "Imzosiz double-submit naqshining cheklovi nima?"],
    remediation: "Sessiyaga bog'langan synchronizer token, timingSafeEqual bilan.",
  },
  {
    slug: 'csrf-unsafe-cookie', moduleKey: 'cookies', title: 'Xavfli cookie atributlari', difficulty: 'EASY', timeLimitMin: 15,
    description: "Quyidagi sessiya cookie'sining eng jiddiy kamchiliklarini aniqlang.",
    objective: "Cookie atributlarini xavfsizlik nuqtai nazaridan baholash.",
    prompt: "Qaysi baho to'g'ri?",
    code: { title: 'javob sarlavhasi', lang: 'http', code: `Set-Cookie: session=sess_demo_a1; Path=/; SameSite=None`, notes: [] },
    options: [{ label: "Hammasi joyida" }, { label: "HttpOnly va Secure yo'q, SameSite=None saytlararo so'rovlarga ham yuboradi (va Secure'siz brauzer uni rad etadi)" }, { label: 'Faqat Path noto\'g\'ri' }, { label: "Faqat muddat yo'q" }],
    correct: 1,
    explanation: "HttpOnly yo'q — JS o'qiy oladi; Secure yo'q — HTTP orqali yuboriladi; SameSite=None — saytlararo so'rovlarga qo'shiladi va Secure'siz zamonaviy brauzerlar uni qabul qilmaydi.",
    hints: ["Qaysi atributlar ro'yxatda umuman yo'q?", 'SameSite=None qanday shartni talab qiladi?', "JS bu cookie'ni o'qiy oladimi?"],
    remediation: 'HttpOnly; Secure; SameSite=Lax; Max-Age.',
  },
  {
    slug: 'csrf-secure-cookie-options', moduleKey: 'httponly-secure', title: 'Xavfsiz cookie sozlamalari', difficulty: 'EASY', timeLimitMin: 15,
    description: "Express'da sessiya cookie'sini qaysi sozlamalar bilan berish kerak?",
    objective: "res.cookie sozlamalarini to'g'ri tanlash.",
    prompt: 'Qaysi variant eng xavfsiz?',
    options: [
      { label: 'A', code: `res.cookie('session', id);` },
      { label: 'B', code: `res.cookie('session', id, { httpOnly: false, secure: true, sameSite: 'none' });` },
      { label: 'C', code: `res.cookie('session', id, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 3600000 });` },
      { label: 'D', code: `res.cookie('session', id, { httpOnly: true, secure: false, sameSite: 'none' });` },
    ],
    correct: 2,
    explanation: "C: HttpOnly, Secure, SameSite=Lax va cheklangan muddat. B'da JS o'qiy oladi va None; D'da Secure yo'q va None (brauzer rad etadi); A — hech qanday atribut yo'q.",
    hints: ['Har bir variantda uchta atributni tekshiring: httpOnly, secure, sameSite.', "sameSite: 'none' qanday shart talab qiladi?", "Muddat (maxAge) nima uchun foydali?"],
    remediation: "{ httpOnly: true, secure: true, sameSite: 'lax', maxAge }",
  },
  {
    slug: 'csrf-validate-origin', moduleKey: 'origin', title: 'Kelib chiqishni tekshiring', difficulty: 'MEDIUM', timeLimitMin: 20,
    description: "Origin tekshiruvini qaysi implementatsiya to'g'ri qiladi?",
    objective: "Origin/Referer tekshiruvini xavfsiz qurish.",
    prompt: 'Qaysi variant to\'g\'ri?',
    options: [
      { label: 'A', code: `if (req.get('origin') && !TRUSTED.includes(req.get('origin'))) return res.status(403).end();` },
      { label: 'B', code: `const src = req.get('origin') ?? originOf(req.get('referer'));\nif (!src || !TRUSTED.includes(src)) return res.status(403).end();` },
      { label: 'C', code: `if (!req.get('referer')?.includes('bank.lab.local')) return res.status(403).end();` },
      { label: 'D', code: `if (req.get('origin') === 'null') return res.status(403).end();` },
    ],
    correct: 1,
    explanation: "B: Origin yoki zaxira sifatida Referer'ning kelib chiqishi aniq ro'yxat bilan solishtiriladi; ikkalasi yo'q bo'lsa rad etiladi. A — Origin yo'q bo'lsa o'tkazib yuboradi; C — includes() bilan qisman moslik (bank.lab.local.boshqa-sayt kabi domenlar o'tadi); D — faqat bitta qiymatni tekshiradi.",
    hints: ["Origin sarlavhasi bo'lmasa A nima qiladi?", "includes() bilan domen tekshiruvi nima uchun ishonchsiz?", "Ikkala sarlavha ham yo'q bo'lsa qaysi variant rad etadi?"],
    remediation: "Aniq kelib chiqish ro'yxati, Referer zaxira, yo'q bo'lsa rad etish.",
  },
  {
    slug: 'csrf-session-fixation', moduleKey: 'fixation', title: 'Session fixation xavfi', difficulty: 'MEDIUM', timeLimitMin: 20,
    description: "Login funksiyasini o'qing va xavfni aniqlang.",
    objective: "Login'dan keyin identifikator almashtirilmasligini tanish.",
    prompt: "Eng to'g'ri tashxis qaysi?",
    code: { title: 'login.ts', lang: 'ts', code: `app.post('/login', async (req, res) => {
  const user = await checkPassword(req.body);
  if (!user) return res.status(401).end();
  req.session.userId = user.id;
  res.redirect('/dashboard');
});`, notes: [] },
    options: [{ label: 'Parol tekshiruvi zaif' }, { label: "Login'dan keyin sessiya identifikatori almashtirilmayapti — session fixation xavfi" }, { label: "redirect noto'g'ri" }, { label: "Muammo yo'q" }],
    correct: 1,
    explanation: "Login oldidagi identifikator login'dan keyin ham amal qiladi. Oldindan ma'lum identifikator autentifikatsiyalangan sessiyaga aylanib qolishi mumkin. req.session.regenerate() kerak.",
    hints: ['Login oldidan va keyin sessiya identifikatori bir xilmi?', "Kimdir login oldidagi identifikatorni bilsa nima bo'ladi?", "Express'da yangi identifikator beradigan metod qaysi?"],
    remediation: "Muvaffaqiyatli login'dan keyin req.session.regenerate().",
  },
  {
    slug: 'csrf-session-rotation', moduleKey: 'rotation', title: 'Sessiya aylanishini amalga oshiring', difficulty: 'HARD', timeLimitMin: 25,
    description: "Qaysi implementatsiya login, logout va muddatni to'g'ri boshqaradi?",
    objective: "Aylanish, muddat va server tomonida bekor qilishni birlashtirish.",
    prompt: 'Qaysi variant to\'g\'ri?',
    options: [
      { label: 'A', code: `login: req.session.userId = user.id;\nlogout: res.clearCookie('session');` },
      { label: 'B', code: `login: req.session.regenerate(() => { req.session.userId = user.id; });\nlogout: req.session.destroy(() => res.clearCookie('session'));\ncookie: { maxAge: 30 * 60 * 1000 }, rolling: true` },
      { label: 'C', code: `login: req.session.regenerate(() => { req.session.userId = user.id; });\nlogout: res.clearCookie('session');` },
      { label: 'D', code: `login: res.cookie('session', user.id);\nlogout: res.clearCookie('session');` },
    ],
    correct: 1,
    explanation: "B: login'da yangi identifikator, logout'da serverda yo'q qilish, faolsizlik muddati. A — aylanish ham, server tomonida logout ham yo'q; C — logout faqat cookie'ni o'chiradi; D — foydalanuvchi ID'si cookie'da (taxmin qilinadigan) va server sessiyasi yo'q.",
    hints: ['Har bir variantni uch mezon bo\'yicha tekshiring: login\'da aylanish, logout\'da server, muddat.', "Faqat clearCookie() qilish serverdagi sessiyani yo'q qiladimi?", "Foydalanuvchi ID'sini to'g'ridan-to'g'ri cookie'ga yozish nima uchun xavfli?"],
    remediation: 'regenerate() + destroy() + maxAge/rolling.',
  },
  {
    slug: 'csrf-architecture-review', moduleKey: 'defense', title: "To'liq sessiya arxitekturasi tahlili", difficulty: 'EXPERT', timeLimitMin: 30,
    description: "Pul o'tkazish oqimining to'rtta arxitekturasidan faqat bittasi barcha qatlamlarni to'g'ri birlashtiradi.",
    objective: 'Chuqur himoya qatlamlarini to\'liq baholash.',
    prompt: "Qaysi arxitektura to'liq xavfsiz?",
    options: [
      { label: 'A', code: `cookie: SameSite=Strict
app.get('/transfer', requireSession, doTransfer)` },
      { label: 'B', code: `cookie: HttpOnly; Secure; SameSite=Lax
login: regenerate();  logout: destroy();  maxAge 30m
app.post('/transfer', requireSession, checkOrigin, verifyCsrf, requireRecentAuth(), doTransfer)` },
      { label: 'C', code: `cookie: HttpOnly; Secure; SameSite=None
app.post('/transfer', requireSession, verifyCsrf, doTransfer)` },
      { label: 'D', code: `cookie: HttpOnly; Secure; SameSite=Lax
app.post('/transfer', requireSession, doTransfer)   // login'da aylanish yo'q` },
    ],
    correct: 1,
    explanation: "B: xavfsiz cookie, login'da aylanish, server tomonida logout, muddat, POST + kelib chiqish + token + qayta autentifikatsiya. A — GET bilan holat o'zgaradi; C — SameSite=None va kelib chiqish tekshiruvi yo'q; D — token ham, aylanish ham yo'q.",
    hints: ["Har bir variantda HTTP usuli, cookie atributlari, token va sessiya boshqaruvini tekshiring.", 'Qaysi variant holatni GET bilan o\'zgartiradi?', "Qaysi variantda token va login'da aylanish birga bor?"],
    remediation: "B naqshi: xavfsiz cookie + aylanish + server logout + muddat + POST + Origin + token + qayta autentifikatsiya.",
  },
];

export const CSRF_ACHIEVEMENTS = [
  { key: 'CSRF_BEGINNER', name: 'CSRF boshlovchisi', description: "VulnCSRF'da birinchi mashqni yeching.", icon: 'ShieldAlert', xpBonus: 40 },
  { key: 'COOKIE_INSPECTOR', name: 'Cookie inspektori', description: "«Brauzer cookie mexanikasi» viktorinasidan o'ting.", icon: 'ShieldCheck', xpBonus: 50 },
  { key: 'SESSION_GUARDIAN', name: "Sessiya qo'riqchisi", description: "VulnCSRF'ning barcha mashqlarini yeching.", icon: 'ShieldCheck', xpBonus: 150 },
];

/** CSRF labiga xos endpointlar: so'rov inspektori, SameSite jadvali, sessiya hayot sikli. */
function extend(router: Router) {
  router.get('/cookies', (_req, res) => res.json(COOKIE_SAMPLES));
  router.get('/samesite', (_req, res) => res.json(sameSiteMatrix()));
  router.get('/scenarios', (_req, res) => res.json(SCENARIOS));
  const inspectSchema = z.object({ key: z.enum(SCENARIOS.map((s) => s.key) as [ScenarioKey, ...ScenarioKey[]]) });
  router.post(
    '/inspect',
    rateLimit('csrf-inspect', 60, 60),
    ah(async (req, res) => {
      const { key } = inspectSchema.parse(req.body);
      res.json(runScenario(key));
    }),
  );
  router.get(
    '/session-timeline',
    ah(async (_req, res) => res.json(sessionTimeline())),
  );
}

export const CSRF_CONFIG: CourseConfig = {
  slug: CSRF_LAB_SLUG,
  auditPrefix: 'csrflab',
  passRatio: 0.7,
  modules: MODULES,
  exercises: EXERCISES,
  datasets: DATASETS,
  comparisons: COMPARISONS,
  extend,
};
