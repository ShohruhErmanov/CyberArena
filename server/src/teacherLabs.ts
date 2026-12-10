// O'qituvchi amaliy labolari: darsda zaiflik va himoyani jonli namoyish qilish uchun.
// Mavjud VulnSQL / VulnXSS / VulnCSRF kontenti va himoya funksiyalari qayta ishlatiladi.
// Har bir namoyish faqat sintetik, sessiyaga xos holat ustida ishlaydi: kod bajarilmaydi,
// tashqi tarmoqqa so'rov yuborilmaydi, talabalar XP/challenge tizimiga tegilmaydi.
import { Router, type Request } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from './lib/prisma.js';
import { ah, HttpError } from './lib/http.js';
import { requireAuth, requireRole } from './lib/auth.js';
import { rateLimit } from './lib/cache.js';
import { audit } from './lib/audit.js';
import { escapeHtml, looksActive, safeHref } from './lib/outputSafety.js';
import { validateRequest } from './lib/sessionSecurity.js';
import { COMPARISONS as SQL_COMPARISONS } from './sqlLab.js';
import { COMPARISONS as XSS_COMPARISONS } from './xssLab.js';
import { COMPARISONS as CSRF_COMPARISONS, SCENARIOS as CSRF_SCENARIOS, buildScenario, LAB_ORIGIN, type ScenarioKey } from './csrfLab.js';

export const TEACHER_SESSION_TTL_MS = 60 * 60 * 1000;
export const MAX_ACTIVE_PER_INSTRUCTOR = 3;
const DEMO_HOST = 'https://demo.lab.local';

type State = Record<string, unknown>;
interface Scenario {
  key: string;
  label: string;
  input: string;
}
interface RunResult {
  state: State;
  request: { method: string; url: string; headers: Record<string, string>; body?: unknown };
  response: { status: number; body: unknown };
  query?: { text: string; params?: string[] };
  checks?: { name: string; ok: boolean; detail: string }[];
  verdict: { safe: boolean; title: string; detail: string };
}
interface Engine {
  scenarios: Scenario[];
  initialState: () => State;
  run: (state: State, scenario: string, protection: boolean) => RunResult;
}
interface Step {
  title: string;
  teacher: string; // o'qituvchi uchun izoh
  say: string; // sinfga aytiladigan gap
  scenario?: string;
  protection?: boolean;
}
export interface TeacherLabDef {
  key: string;
  title: string;
  category: string;
  owasp: string;
  summary: string;
  durationMin: number;
  studentLab?: string; // talabalar uchun mos lab yo'li
  objectives: string[];
  notes: string[];
  steps: Step[];
  code?: { vulnerable: unknown; secure: unknown };
  stateView?: 'table' | 'comments' | 'account';
  planned?: string[]; // hali tayyor bo'lmagan lab uchun rejalashtirilgan imkoniyatlar
}

// ---------------------------------------------------------------------------
// SQL in'eksiya namoyishi — sintetik "mijozlar" jadvali, haqiqiy SQL bajarilmaydi
// ---------------------------------------------------------------------------
const SQL_ROWS = [
  { id: 1, ism: 'Ali', familiya: 'Valiyev', email: 'ali@demo.lab.local', rol: 'mijoz' },
  { id: 2, ism: 'Dilnoza', familiya: "O'ktamova", email: 'dilnoza@demo.lab.local', rol: 'mijoz' },
  { id: 3, ism: 'Bobur', familiya: 'Karimov', email: 'bobur@demo.lab.local', rol: 'mijoz' },
  { id: 4, ism: 'Demo', familiya: 'Administrator', email: 'admin@demo.lab.local', rol: 'admin' },
];
const sqlEngine: Engine = {
  scenarios: [
    { key: 'normal', label: 'Oddiy qidiruv', input: 'Valiyev' },
    { key: 'apostrophe', label: 'Apostrofli familiya', input: "O'ktamova" },
    { key: 'logic', label: "Shartni o'zgartirish", input: "x' OR <doim rost shart> --" },
    { key: 'modify', label: "Ma'lumotni o'zgartirish", input: "x'; <rolni o'zgartiruvchi buyruq> --" },
  ],
  initialState: () => ({ rows: SQL_ROWS.map((r) => ({ ...r })), changed: [] as number[] }),
  run(state, key, protection) {
    const sc = sqlEngine.scenarios.find((s) => s.key === key)!;
    const rows = (state.rows as typeof SQL_ROWS).map((r) => ({ ...r }));
    const changed = [...((state.changed as number[]) ?? [])];
    const pick = (r: (typeof SQL_ROWS)[number]) => ({ id: r.id, ism: r.ism, familiya: r.familiya, email: r.email });
    const request = { method: 'GET', url: `${DEMO_HOST}/api/mijozlar?familiya=${encodeURIComponent(sc.input)}`, headers: { Accept: 'application/json' } };
    if (protection) {
      const found = rows.filter((r) => r.familiya === sc.input).map(pick);
      return {
        state: { rows, changed },
        request,
        query: { text: 'SELECT id, ism, familiya, email FROM mijozlar WHERE familiya = $1', params: [sc.input] },
        response: { status: 200, body: found },
        verdict: { safe: true, title: 'Parametrlangan so\'rov', detail: `Kiritish faqat qiymat sifatida yuborildi. Topildi: ${found.length} ta qator. SQL tuzilmasi o'zgarmadi.` },
      };
    }
    const text = `SELECT id, ism, familiya, email FROM mijozlar WHERE familiya = '${sc.input}'`;
    if (key === 'normal')
      return { state: { rows, changed }, request, query: { text }, response: { status: 200, body: rows.filter((r) => r.familiya === sc.input).map(pick) }, verdict: { safe: true, title: 'Oddiy holatda ishlaydi', detail: "Zaif kod oddiy kiritishda to'g'ri ishlaydi — shuning uchun xato ko'pincha sezilmaydi." } };
    if (key === 'apostrophe')
      return { state: { rows, changed }, request, query: { text }, response: { status: 500, body: { error: 'syntax error at or near "ktamova"', detail: 'mijozlar jadvali, 1-qator (simulyatsiya)' } }, verdict: { safe: false, title: "Apostrof so'rovni buzdi", detail: "Haqiqiy familiya SQL matnini buzdi va server ichki xato tafsilotini oshkor qildi. Bu kiritish SQL tuzilmasiga ta'sir qilishining belgisi." } };
    if (key === 'logic')
      return { state: { rows, changed }, request, query: { text }, response: { status: 200, body: rows.map(pick) }, verdict: { safe: false, title: "WHERE sharti o'zgardi", detail: `Kiritish shartning bir qismiga aylandi: bitta mijoz o'rniga barcha ${rows.length} ta qator qaytdi (admin hisobi ham).` } };
    const bob = rows.find((r) => r.id === 3)!;
    bob.rol = 'admin';
    if (!changed.includes(3)) changed.push(3);
    return { state: { rows, changed }, request, query: { text }, response: { status: 200, body: [] }, verdict: { safe: false, title: "Jadval holati o'zgardi", detail: "Ikkinchi buyruq bajarildi (simulyatsiya): 3-mijozning roli «admin» ga o'zgardi. «Qayta tiklash» bilan boshlang'ich holatga qaytaring." } };
  },
};

// ---------------------------------------------------------------------------
// XSS namoyishi — izohlar devori (stored). Skript BAJARILMAYDI.
// ---------------------------------------------------------------------------
const xssEngine: Engine = {
  scenarios: [
    { key: 'plain', label: 'Oddiy izoh', input: "Zo'r maqola, rahmat!" },
    { key: 'markup', label: 'HTML formatlash', input: '<b>Muhim:</b> yangilanish chiqdi' },
    { key: 'active', label: 'Faol kontentli izoh', input: '<img src="rasm.png" onerror="…">' },
    { key: 'link', label: 'Xavfli sxemali havola', input: '<a href="javascript:…">batafsil</a>' },
  ],
  initialState: () => ({ comments: [{ id: 1, author: 'demo_talaba', body: 'Birinchi izoh' }, { id: 2, author: 'demo_mentor', body: 'Savollar bo\'lsa yozing' }] }),
  run(state, key, protection) {
    const sc = xssEngine.scenarios.find((s) => s.key === key)!;
    const comments = [...(state.comments as { id: number; author: string; body: string }[])];
    comments.push({ id: comments.length + 1, author: 'demo_mehmon', body: sc.input });
    const href = sc.input.match(/href="([^"]*)"/)?.[1];
    const output = protection ? escapeHtml(sc.input) : sc.input;
    const active = looksActive(sc.input);
    const verdict = protection
      ? { safe: true, title: 'Matn sifatida chiqarildi', detail: `Ekranlash: < > " ' & zararsizlandi.${href ? ` Havola tekshiruvi: ${href} → ${safeHref(href)}` : ''} Brauzer teg yaratmaydi.` }
      : active
        ? { safe: false, title: "Faol kontent sahifaga tushdi", detail: "Izoh xom HTML sifatida saqlandi va har bir ko'ruvchiga chiqariladi. Haqiqiy brauzer bu hodisani bajarardi (bu yerda bajarilmadi)." }
        : key === 'markup'
          ? { safe: false, title: 'HTML talqin qilindi', detail: "Foydalanuvchi matni teg sifatida ishladi. Zararsiz ko'rinsa ham, bu kanal faol kontentga ham ochiq." }
          : { safe: true, title: 'Oddiy matn', detail: "Maxsus belgilar yo'q — natija ikkala rejimda bir xil." };
    return {
      state: { comments },
      request: { method: 'POST', url: `${DEMO_HOST}/api/izohlar`, headers: { 'Content-Type': 'application/json' }, body: { body: sc.input } },
      response: { status: 201, body: { html: `<li class="izoh">${output}</li>` } },
      verdict,
    };
  },
};

// ---------------------------------------------------------------------------
// CSRF namoyishi — sintetik hisob balansi; haqiqiy tekshiruv zanjiri
// ---------------------------------------------------------------------------
const csrfEngine: Engine = {
  scenarios: CSRF_SCENARIOS.map((s) => ({ key: s.key, label: s.label, input: s.key })),
  initialState: () => ({ balance: 1250, transfers: [] as { to: string; amount: number }[] }),
  run(state, key, protection) {
    const { meta, store, now, note } = buildScenario(key as ScenarioKey);
    let checks: RunResult['checks'];
    let accepted: boolean;
    let status: number;
    if (protection) {
      const r = validateRequest(meta, store, { trustedOrigins: [LAB_ORIGIN], now });
      ({ checks, accepted, status } = r);
    } else {
      // Himoya o'chiq: server faqat sessiya cookie'siga qaraydi.
      const s = meta.sessionId ? store.get(meta.sessionId) : undefined;
      const live = !!s && !s.revoked && s.expiresAt > now;
      accepted = live;
      status = live ? 200 : 401;
      checks = [
        { name: 'Sessiya', ok: live, detail: live ? 'Faol sessiya cookie — server shunga ishondi.' : "Sessiya yo'q yoki muddati o'tgan." },
        { name: 'Kelib chiqish', ok: false, detail: 'Tekshirilmadi (himoya o\'chiq).' },
        { name: 'CSRF token', ok: false, detail: 'Tekshirilmadi (himoya o\'chiq).' },
      ];
    }
    let balance = state.balance as number;
    const transfers = [...(state.transfers as { to: string; amount: number }[])];
    if (accepted) {
      balance -= 100;
      transfers.push({ to: key === 'valid' ? 'demo_dost' : "noma'lum_hisob", amount: 100 });
    }
    const unwanted = accepted && key !== 'valid';
    return {
      state: { balance, transfers },
      request: {
        method: meta.method,
        url: `${LAB_ORIGIN}${meta.path}`,
        headers: { Origin: meta.origin ?? '—', Referer: meta.referer ?? '—', Cookie: `session=${meta.sessionId} (uydirma)`, 'X-CSRF-Token': meta.csrfToken ? `${meta.csrfToken.slice(0, 8)}…` : '—' },
        body: { to: key === 'valid' ? 'demo_dost' : "noma'lum_hisob", amount: 100 },
      },
      response: { status, body: accepted ? { ok: true, balance } : { error: status === 401 ? 'Sessiya yaroqsiz' : "CSRF tekshiruvi o'tmadi" } },
      checks,
      verdict: unwanted
        ? { safe: false, title: "Foydalanuvchi niyatisiz o'tkazma bajarildi", detail: `Server faqat cookie'ga ishondi: balans ${balance} ga tushdi. ${note}`.trim() }
        : { safe: true, title: accepted ? "Qonuniy o'tkazma" : "So'rov rad etildi", detail: `${status} — ${note || (accepted ? "Barcha tekshiruvlar o'tdi." : 'Himoya qatlami so\'rovni to\'xtatdi.')}`.trim() },
    };
  },
};

const ENGINES: Record<string, Engine> = { sql: sqlEngine, xss: xssEngine, csrf: csrfEngine };

const tpl = (key: string, title: string, category: string, owasp: string, summary: string, planned: string[]): TeacherLabDef => ({
  key, title, category, owasp, summary, durationMin: 30, objectives: [], notes: [], steps: [], planned,
});

export const TEACHER_LABS: TeacherLabDef[] = [
  {
    key: 'sql', title: "SQL in'eksiya", category: 'Injection', owasp: 'A03', durationMin: 25, studentLab: '/sql-lab', stateView: 'table',
    summary: "Satr ulash bilan yozilgan qidiruv so'rovi kiritish orqali qanday buziladi va parametrlangan so'rov buni qanday to'xtatadi.",
    objectives: ["Kod va ma'lumot aralashuvini ko'rsatish", 'Xato xabari orqali oshkor bo\'lishni ko\'rsatish', "Parametrlangan so'rovning ta'sirini isbotlash"],
    notes: ["Avval himoyani O'CHIQ holatda ko'rsating, keyin YOQIB bir xil stsenariylarni takrorlang.", "Apostrofli familiya — eng xavfsiz va tushunarli boshlanish: haqiqiy ism ham tizimni buzadi.", "Payload sintaksisini emas, sababni (satr ulash) tushuntiring. Kiritishlar ataylab joy egallovchi bilan berilgan."],
    steps: [
      { title: 'Oddiy qidiruv', teacher: "Himoya o'chiq. Oddiy familiya bilan qidiring.", say: "Kod ishlayapti — demak xavfsiz deb o'ylash mumkin. Keling, tekshiramiz.", scenario: 'normal', protection: false },
      { title: 'Apostrof', teacher: "O'ktamova familiyasini qidiring, 500 xato va oshkor bo'lgan xabarni ko'rsating.", say: "Haqiqiy foydalanuvchi familiyasi ham so'rovni buzdi. Nega?", scenario: 'apostrophe', protection: false },
      { title: "Shart o'zgarishi", teacher: "SQL matni panelida kiritish shartga aylanganini ko'rsating.", say: 'Kiritish ma\'lumot emas, kodga aylandi — barcha qatorlar qaytdi.', scenario: 'logic', protection: false },
      { title: "Holat o'zgarishi", teacher: "Jadvaldagi 3-qator rolining o'zgarganini ko'rsating.", say: "Bu faqat o'qish emas — ma'lumot ham o'zgarishi mumkin.", scenario: 'modify', protection: false },
      { title: 'Himoyani yoqish', teacher: "Qayta tiklang, himoyani yoqing va 2–4 stsenariylarni takrorlang.", say: "Parametrlangan so'rovda kiritish faqat qiymat — tuzilma o'zgarmaydi.", scenario: 'logic', protection: true },
      { title: 'Xulosa', teacher: 'Kod inspektorida ikkala variantni solishtiring.', say: "Qoida: foydalanuvchi qiymati hech qachon SQL matniga ulanmaydi." },
    ],
    code: { vulnerable: SQL_COMPARISONS[0].vulnerable, secure: SQL_COMPARISONS[0].secure },
  },
  {
    key: 'xss', title: 'Cross-Site Scripting (XSS)', category: 'Injection', owasp: 'A03', durationMin: 25, studentLab: '/xss-lab', stateView: 'comments',
    summary: "Izohlar devorida foydalanuvchi matni xom HTML sifatida chiqarilsa nima bo'ladi va kontekstga mos ekranlash buni qanday to'xtatadi.",
    objectives: ['Stored XSS oqimini ko\'rsatish', 'Ekranlash natijasini ko\'rsatish', 'Xavfli havola sxemalarini tushuntirish'],
    notes: ["Namoyishda hech qanday skript bajarilmaydi — faqat natija va ko'rsatkich chiziladi.", "Saqlangan izoh keyingi stsenariylarda ham qoladi: bu stored XSS ning ma'nosi. «Qayta tiklash» bilan tozalang.", 'Yakunda CSP va HttpOnly cookie qo\'shimcha qatlam ekanini eslating.'],
    steps: [
      { title: 'Oddiy izoh', teacher: 'Himoya o\'chiq. Oddiy izoh qo\'shing.', say: 'Oddiy matnda farq yo\'q.', scenario: 'plain', protection: false },
      { title: 'HTML formatlash', teacher: 'Javob HTML ida teg xom holda qolganini ko\'rsating.', say: 'Foydalanuvchi matni teg sifatida ishladi.', scenario: 'markup', protection: false },
      { title: 'Faol kontent', teacher: "Hukmda «faol kontent» ogohlantirishini ko'rsating, izohlar devorida saqlanganini ta'kidlang.", say: "Bu izohni ko'rgan har bir foydalanuvchi brauzeri uni bajarardi.", scenario: 'active', protection: false },
      { title: 'Himoyani yoqish', teacher: 'Qayta tiklang, himoyani yoqing, faol kontentni takrorlang.', say: 'Ekranlashdan keyin bu shunchaki matn.', scenario: 'active', protection: true },
      { title: 'Havola sxemasi', teacher: 'Havola stsenariysida safeHref natijasini ko\'rsating.', say: 'href uchun ekranlash yetmaydi — sxema ruxsat ro\'yxati kerak.', scenario: 'link', protection: true },
    ],
    code: { vulnerable: XSS_COMPARISONS[0].vulnerable, secure: XSS_COMPARISONS[0].secure },
  },
  {
    key: 'csrf', title: 'CSRF va sessiya xavfsizligi', category: 'Sessiya', owasp: 'A01 · A07', durationMin: 25, studentLab: '/csrf-lab', stateView: 'account',
    summary: "Faqat cookie'ga tayanadigan pul o'tkazish endpointi va token + Origin + sessiya tekshiruvi zanjiri.",
    objectives: ["Cookie avtomatik yuborilishini tushuntirish", 'Token va Origin tekshiruvi ta\'sirini ko\'rsatish', "Sessiya aylanishi va muddatini ko'rsatish"],
    notes: ["Himoya o'chiq: token va Origin stsenariylarida balans kamayadi. Himoya yoqiq: 403.", "Muddati o'tgan va aylantirilgan sessiya ikkala rejimda ham 401 — bu sessiya boshqaruvi alohida qatlam ekanini ko'rsatadi.", 'Barcha identifikatorlar uydirma; platformaning haqiqiy cookie\'lari ishlatilmaydi.'],
    steps: [
      { title: "Qonuniy o'tkazma", teacher: "Himoya o'chiq, «To'g'ri so'rov» stsenariysi.", say: "Foydalanuvchi o'zi o'tkazdi — balans 100 ga kamaydi.", scenario: 'valid', protection: false },
      { title: 'Tokensiz so\'rov', teacher: 'Token yo\'q stsenariysi: balans yana kamayganini ko\'rsating.', say: "Server kim yuborganini bilmaydi — faqat cookie'ga qaradi.", scenario: 'missing-token', protection: false },
      { title: 'Boshqa kelib chiqish', teacher: 'Ishonchsiz Origin stsenariysi.', say: "So'rov boshqa saytdan boshlangan bo'lsa ham qabul qilindi.", scenario: 'untrusted-origin', protection: false },
      { title: 'Himoyani yoqish', teacher: 'Qayta tiklang, himoyani yoqing, 2–3 stsenariylarni takrorlang.', say: "Endi tekshiruv zanjiri: sessiya → kelib chiqish → token. 403.", scenario: 'untrusted-origin', protection: true },
      { title: 'Sessiya aylanishi', teacher: 'Aylantirilgan sessiya stsenariysi.', say: "Login'dan keyin eski identifikator ishlamaydi — fixation himoyasi.", scenario: 'rotated', protection: true },
    ],
    code: { vulnerable: CSRF_COMPARISONS[0].vulnerable, secure: CSRF_COMPARISONS[0].secure },
  },
  tpl('idor', 'IDOR va kirish nazorati', 'Kirish nazorati', 'A01', "Obyekt identifikatorini o'zgartirib boshqa foydalanuvchi ma'lumotiga kirish va egalik tekshiruvi.", ['Ikki foydalanuvchili sintetik buyurtmalar', 'Egalik tekshiruvi ON/OFF', "So'rov inspektori"]),
  tpl('auth', 'Autentifikatsiya xavfsizligi', 'Autentifikatsiya', 'A07', 'Zaif parol siyosati, cheklanmagan urinishlar va xavfsiz login oqimi.', ['Rate limiting ON/OFF', 'Xeshlash taqqoslashi', "Xato xabarlarining bir xilligi"]),
  tpl('upload', 'Fayl yuklash xavfsizligi', 'Fayl yuklash', 'A04', "Fayl turi, hajmi va saqlash joyini tekshirmaslik oqibatlari.", ['MIME va kengaytma tekshiruvi', 'Xavfsiz saqlash yo\'li', 'Hajm cheklovi']),
  tpl('traversal', 'Path Traversal', 'Fayl tizimi', 'A01', "Fayl yo'lini foydalanuvchi kiritishidan qurish va kanonik yo'l tekshiruvi.", ["Sintetik fayl daraxti", "Kanonik yo'l tekshiruvi ON/OFF"]),
  tpl('api', 'API xavfsizligi', 'API', 'API Top 10', "Ortiqcha ma'lumot qaytarish, mass assignment va obyekt darajasidagi avtorizatsiya.", ['Javob filtrlash', 'Ruxsat etilgan maydonlar ro\'yxati']),
  tpl('ssrf', 'SSRF', 'Server so\'rovlari', 'A10', "Server foydalanuvchi bergan manzilga so'rov yuborishi va manzil ruxsat ro'yxati.", ['Faqat sintetik ichki manzillar', "Ruxsat ro'yxati ON/OFF"]),
  tpl('network', 'Tarmoq xavfsizligi', 'Tarmoq', '—', 'Ochiq portlar, segmentatsiya va firewall qoidalari vizualizatsiyasi.', ['Sintetik tarmoq xaritasi', 'Firewall qoidalari ON/OFF']),
];
const labByKey = (k: string) => TEACHER_LABS.find((l) => l.key === k) ?? null;

// ---------------------------------------------------------------------------
// Sessiyalar
// ---------------------------------------------------------------------------
type Sess = Awaited<ReturnType<typeof prisma.teacherLabSession.findUniqueOrThrow>>;
const view = (s: Sess) => ({ id: s.id, labKey: s.labKey, groupId: s.groupId, protection: s.protection, step: s.step, state: s.state, status: s.status, expiresAt: s.expiresAt, createdAt: s.createdAt });

/** Muddati o'tgan o'qituvchi sessiyalarini yopadi va sintetik holatni tozalaydi. */
export async function sweepTeacherLabSessions() {
  const r = await prisma.teacherLabSession.updateMany({ where: { status: 'ACTIVE', expiresAt: { lt: new Date() } }, data: { status: 'EXPIRED', endedAt: new Date(), state: {} } });
  return r.count;
}
export function startTeacherLabSweeper() {
  const t = setInterval(() => sweepTeacherLabSessions().catch((e) => console.error('teacher-lab sweep', e)), 60_000);
  t.unref();
}

async function enabledMap() {
  const rows = await prisma.teacherLabSetting.findMany();
  return new Map(rows.map((r) => [r.key, r.enabled]));
}

export function teacherLabsRouter() {
  const router = Router();
  router.use(requireAuth, requireRole('MENTOR', 'ADMIN'));

  async function ownSession(req: Request, active = true) {
    const s = await prisma.teacherLabSession.findUnique({ where: { id: req.params.id } });
    if (!s || (s.instructorId !== req.user!.id && req.user!.role !== 'ADMIN')) throw new HttpError(404, 'Sessiya topilmadi');
    if (active && s.status === 'ACTIVE' && s.expiresAt < new Date()) {
      await prisma.teacherLabSession.update({ where: { id: s.id }, data: { status: 'EXPIRED', endedAt: new Date(), state: {} } });
      throw new HttpError(410, 'Sessiya muddati tugagan');
    }
    if (active && s.status !== 'ACTIVE') throw new HttpError(410, 'Sessiya yakunlangan');
    return s;
  }

  router.get(
    '/',
    ah(async (req, res) => {
      const [enabled, active, groups] = await Promise.all([
        enabledMap(),
        prisma.teacherLabSession.findMany({ where: { instructorId: req.user!.id, status: 'ACTIVE', expiresAt: { gt: new Date() } }, select: { id: true, labKey: true } }),
        prisma.group.findMany({ where: req.user!.role === 'ADMIN' ? {} : { mentorId: req.user!.id }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      ]);
      res.json({
        labs: TEACHER_LABS.map((l) => ({
          key: l.key, title: l.title, category: l.category, owasp: l.owasp, summary: l.summary, durationMin: l.durationMin, studentLab: l.studentLab ?? null,
          available: !!ENGINES[l.key], enabled: enabled.get(l.key) ?? true, activeSessionId: active.find((a) => a.labKey === l.key)?.id ?? null, planned: l.planned ?? [],
        })),
        groups,
      });
    }),
  );

  router.get(
    '/:key',
    ah(async (req, res) => {
      const l = labByKey(req.params.key);
      if (!l) throw new HttpError(404, 'Lab topilmadi');
      const enabled = (await enabledMap()).get(l.key) ?? true;
      const e = ENGINES[l.key];
      res.json({ ...l, available: !!e, enabled, scenarios: e?.scenarios ?? [], initialState: e?.initialState() ?? null });
    }),
  );

  router.patch(
    '/:key',
    requireRole('ADMIN'),
    ah(async (req, res) => {
      const l = labByKey(req.params.key);
      if (!l) throw new HttpError(404, 'Lab topilmadi');
      const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
      await prisma.teacherLabSetting.upsert({ where: { key: l.key }, create: { key: l.key, enabled }, update: { enabled } });
      if (!enabled) await prisma.teacherLabSession.updateMany({ where: { labKey: l.key, status: 'ACTIVE' }, data: { status: 'TERMINATED', endedAt: new Date(), state: {} } });
      await audit(req, 'teacherlab.setting', l.key, { enabled });
      res.json({ key: l.key, enabled });
    }),
  );

  router.post(
    '/:key/launch',
    rateLimit('teacherlab-launch', 20, 60),
    ah(async (req, res) => {
      const l = labByKey(req.params.key);
      if (!l) throw new HttpError(404, 'Lab topilmadi');
      const e = ENGINES[l.key];
      if (!e) throw new HttpError(409, 'Bu lab hali tayyor emas');
      if ((await enabledMap()).get(l.key) === false) throw new HttpError(403, "Bu lab admin tomonidan o'chirilgan");
      const { groupId } = z.object({ groupId: z.string().max(64).nullish() }).parse(req.body ?? {});
      if (groupId) {
        const g = await prisma.group.findUnique({ where: { id: groupId } });
        if (!g || (req.user!.role !== 'ADMIN' && g.mentorId !== req.user!.id)) throw new HttpError(403, 'Bu guruh sizga biriktirilmagan');
      }
      await sweepTeacherLabSessions();
      // Bir lab uchun bitta faol sessiya: eskisi yopiladi.
      await prisma.teacherLabSession.updateMany({ where: { instructorId: req.user!.id, labKey: l.key, status: 'ACTIVE' }, data: { status: 'TERMINATED', endedAt: new Date(), state: {} } });
      const activeCount = await prisma.teacherLabSession.count({ where: { instructorId: req.user!.id, status: 'ACTIVE' } });
      if (activeCount >= MAX_ACTIVE_PER_INSTRUCTOR) throw new HttpError(429, `Bir vaqtda ko'pi bilan ${MAX_ACTIVE_PER_INSTRUCTOR} ta faol namoyish. Avvalgisini yakunlang.`);
      const s = await prisma.teacherLabSession.create({
        data: { labKey: l.key, instructorId: req.user!.id, groupId: groupId ?? null, state: e.initialState() as Prisma.InputJsonValue, expiresAt: new Date(Date.now() + TEACHER_SESSION_TTL_MS) },
      });
      await audit(req, 'teacherlab.launch', l.key, { sessionId: s.id, groupId: groupId ?? null });
      res.status(201).json(view(s));
    }),
  );

  router.get('/sessions/:id', ah(async (req, res) => res.json(view(await ownSession(req, false)))));

  router.post(
    '/sessions/:id/protection',
    ah(async (req, res) => {
      const s = await ownSession(req);
      const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
      res.json(view(await prisma.teacherLabSession.update({ where: { id: s.id }, data: { protection: enabled } })));
    }),
  );

  router.post(
    '/sessions/:id/step',
    ah(async (req, res) => {
      const s = await ownSession(req);
      const { step } = z.object({ step: z.number().int().min(0).max(50) }).parse(req.body);
      const max = Math.max(0, labByKey(s.labKey)!.steps.length - 1);
      res.json(view(await prisma.teacherLabSession.update({ where: { id: s.id }, data: { step: Math.min(step, max) } })));
    }),
  );

  router.post(
    '/sessions/:id/run',
    rateLimit('teacherlab-run', 120, 60),
    ah(async (req, res) => {
      const s = await ownSession(req);
      const e = ENGINES[s.labKey];
      const { scenario } = z.object({ scenario: z.string().max(40) }).parse(req.body);
      if (!e.scenarios.some((x) => x.key === scenario)) throw new HttpError(400, "Noma'lum stsenariy");
      const result = e.run(s.state as State, scenario, s.protection);
      const saved = await prisma.teacherLabSession.update({ where: { id: s.id }, data: { state: result.state as Prisma.InputJsonValue } });
      res.json({ result: { ...result, scenario, protection: s.protection }, session: view(saved) });
    }),
  );

  router.post(
    '/sessions/:id/reset',
    ah(async (req, res) => {
      const s = await ownSession(req);
      const saved = await prisma.teacherLabSession.update({ where: { id: s.id }, data: { state: ENGINES[s.labKey].initialState() as Prisma.InputJsonValue, step: 0, protection: false } });
      await audit(req, 'teacherlab.reset', s.labKey, { sessionId: s.id });
      res.json(view(saved));
    }),
  );

  router.delete(
    '/sessions/:id',
    ah(async (req, res) => {
      const s = await ownSession(req, false);
      const saved = await prisma.teacherLabSession.update({ where: { id: s.id }, data: { status: 'TERMINATED', endedAt: new Date(), state: {} } });
      await audit(req, 'teacherlab.terminate', s.labKey, { sessionId: s.id });
      res.json(view(saved));
    }),
  );

  return router;
}
