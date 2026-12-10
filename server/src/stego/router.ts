// Steganography Lab API: umumiy kurs dvigateliga (lib/courseLab.ts) qo'shimcha endpointlar.
// Rasm faqat xotirada qayta ishlanadi: diskka yozilmaydi, bajarilmaydi, tashqariga yuborilmaydi.
// Fayl yo'li qabul qilinmaydi — namunalar faqat katalogdagi identifikator bilan tanlanadi.
import type { Request, Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireRole } from '../lib/auth.js';
import { rateLimit } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { dynamicFlag } from '../lib/game.js';
import { emitAll } from '../lib/realtime.js';
import { afterXp, checkAchievements, grantXp } from '../services/rewards.js';
import type { CourseConfig } from '../lib/courseLab.js';
import { decodePng, encodePng, ImageError, inspectFile, MAX_FILE_BYTES, type Raster } from './png.js';
import { analyzeLsb, capacityBytes, diffRasters, encodeMessage, extractMessage, lsbPlane, MAX_MESSAGE_CHARS, pixelsAt } from './lsb.js';
import { bitsPixels, buildSample, dataUrl, encodePhrase, sampleIdsOf, type SampleSet } from './samples.js';
import {
  type Activity, CHALLENGES, EXERCISES, INVESTIGATION_SLUG, MODULES, MODULES_BONUS_REF, MODULES_BONUS_XP, publicActivity, REPORT_FORM, REPORT_PASS, REPORT_SLUG, scoreReport,
  STEGO_BADGE, STEGO_LAB_SLUG, TASKS,
} from './content.js';
import { allModulesCompleted, challengeKey, moduleStates, passedKeys, recordAttempt, taskKey } from './progress.js';

const SETS = ['gallery', 'cover', 'meta', 'struct', 'extract', 'pair', 'detect', 'case'] as const satisfies readonly SampleSet[];
// 413 xabari aniq bo'lishi uchun zod chegarasi hajm chegarasidan katta.
const IMAGE_STRING_MAX = Math.ceil(MAX_FILE_BYTES / 3) * 8;
const isStudent = (req: Request) => req.user!.role === 'STUDENT';

/** ImageError matni foydalanuvchi uchun xavfsiz; qolgan xatolar umumiy ishlovchiga o'tadi. */
function safely<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ImageError) throw new HttpError(400, e.message);
    throw e;
  }
}

/** Yuklangan PNG: e'lon qilingan MIME, hajm, base64, imzo, CRC, o'lcham va piksel ma'lumoti tekshiriladi. */
function readUpload(input: string): Raster {
  const m = input.match(/^data:([a-z0-9.+/-]{1,60});base64,/i);
  if (!m || m[1].toLowerCase() !== 'image/png') throw new HttpError(415, 'Faqat PNG (image/png) fayl qabul qilinadi');
  const body = input.slice(m[0].length);
  if (Math.floor((body.length * 3) / 4) > MAX_FILE_BYTES + 2) throw new HttpError(413, `Fayl hajmi ${MAX_FILE_BYTES / 1024} KB dan oshmasligi kerak`);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body)) throw new HttpError(400, "Fayl ma'lumoti noto'g'ri kodlangan");
  return safely(() => decodePng(Buffer.from(body, 'base64')));
}

function sampleOr404(id: string, userId: string) {
  const s = buildSample(id, userId);
  if (!s) throw new HttpError(404, 'Namuna topilmadi');
  return s;
}

const index = z.number().int().min(0).max(50);
const answersSchema = z.object({ answers: z.record(z.string().max(20), z.union([index, z.array(index).max(20), z.string().max(IMAGE_STRING_MAX)])) });
type Answers = z.infer<typeof answersSchema>['answers'];

/** Har bir maydon uchun to'g'ri/noto'g'ri. Barcha maydonlar to'ldirilishi shart. */
function grade(a: Activity, answers: Answers, userId: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const f of a.fields) {
    const v = answers[f.id];
    const want = a.expect[f.id];
    const missing = () => new HttpError(400, `«${f.label}» maydonini to'ldiring`);
    if (f.kind === 'choice') {
      if (typeof v !== 'number' || v >= f.options.length) throw missing();
      out[f.id] = v === want;
    } else if (f.kind === 'multi') {
      if (!Array.isArray(v) || !v.length || v.some((i) => i >= f.options.length)) throw missing();
      const got = new Set(v);
      out[f.id] = Array.isArray(want) && got.size === want.length && want.every((i) => got.has(i));
    } else if (f.kind === 'match') {
      if (!Array.isArray(v) || v.length !== f.left.length || v.some((i) => i >= f.right.length)) throw missing();
      out[f.id] = Array.isArray(want) && want.every((x, i) => x === v[i]);
    } else {
      if (typeof v !== 'string' || !v.trim()) throw missing();
      if (f.kind === 'text' && v.length > f.maxLength) throw new HttpError(400, `«${f.label}» juda uzun`);
      const value = f.kind === 'image' ? extractMessage(readUpload(v)) ?? '' : v;
      out[f.id] = typeof want === 'function' && want(value, userId);
    }
  }
  return out;
}

/** 6 modul yakunlanganda bir martalik bonus (XP daftaridagi unique kalit takrorni bloklaydi), so'ng nishon tekshiruvi. */
async function settleProgress(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (user?.role !== 'STUDENT' || !(await allModulesCompleted(userId))) return 0;
  const reason = 'Steganography Lab: barcha modullar yakunlandi';
  const r = await prisma.$transaction((tx) => grantXp(tx, userId, MODULES_BONUS_XP, 'ACHIEVEMENT', MODULES_BONUS_REF, reason));
  if (!r.granted) {
    await checkAchievements(userId);
    return 0;
  }
  await afterXp(userId, r, reason);
  return MODULES_BONUS_XP;
}

async function challengeIds() {
  const rows = await prisma.labChallenge.findMany({ where: { slug: { in: EXERCISES.map((e) => e.slug) } }, select: { id: true, slug: true } });
  return new Map(rows.map((c) => [c.slug, c.id]));
}
async function isSolved(userId: string, slug: string) {
  const id = (await challengeIds()).get(slug);
  return !!id && !!(await prisma.xPTransaction.findFirst({ where: { userId, source: 'CHALLENGE', refId: id }, select: { id: true } }));
}

const idx = (n: number) => z.number().int().min(0).max(n - 1);
const prose = (min: number, max: number) => z.string().trim().min(min).max(max);
const reportSchema = z.object({
  file: idx(REPORT_FORM.files.length),
  observations: prose(40, 2000),
  evidence: z.array(idx(REPORT_FORM.evidence.length)).min(1).max(REPORT_FORM.evidence.length),
  message: prose(3, 400),
  verdict: idx(REPORT_FORM.verdicts.length),
  conclusion: prose(30, 1500),
  measures: z.array(idx(REPORT_FORM.measures.length)).min(1).max(REPORT_FORM.measures.length),
  recommendations: prose(20, 1500),
});
const encodeSchema = z.object({
  sampleId: z.string().max(40),
  message: z
    .string()
    .trim()
    .min(1)
    .max(MAX_MESSAGE_CHARS)
    .refine((s) => !/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/.test(s), "Xabarda boshqaruv belgilari bo'lmasligi kerak"),
});
const extractSchema = z.union([z.object({ sampleId: z.string().max(40) }).strict(), z.object({ image: z.string().min(1).max(IMAGE_STRING_MAX) }).strict()]);

function extend(router: Router) {
  router.use(
    ah(async (req, _res, next) => {
      if (isStudent(req)) {
        const p = await prisma.labProject.findUnique({ where: { slug: STEGO_LAB_SLUG }, select: { isActive: true } });
        if (!p?.isActive) throw new HttpError(404, 'Lab topilmadi');
      }
      next();
    }),
  );

  // --- Namunalar va tahlil vositalari --------------------------------------
  const view = rateLimit('stego-view', 240, 60);
  router.get(
    '/samples',
    view,
    ah(async (req, res) => {
      const { set } = z.object({ set: z.enum(SETS) }).parse(req.query);
      res.json(
        sampleIdsOf(set).map((id) => {
          const s = sampleOr404(id, req.user!.id);
          return { id, name: s.name, caption: s.caption, image: dataUrl(s.mime, s.file), width: s.raster.width, height: s.raster.height, sizeBytes: s.file.length };
        }),
      );
    }),
  );
  router.get(
    '/samples/:id/inspect',
    view,
    ah(async (req, res) => {
      const s = sampleOr404(req.params.id, req.user!.id);
      res.json(safely(() => inspectFile(s.name, s.file)));
    }),
  );
  router.get(
    '/samples/:id/analysis',
    view,
    ah(async (req, res) => {
      const s = sampleOr404(req.params.id, req.user!.id);
      res.json({ plane: dataUrl('image/png', encodePng(lsbPlane(s.raster))), stats: analyzeLsb(s.raster) });
    }),
  );
  router.get(
    '/samples/:id/pixels',
    view,
    ah(async (req, res) => {
      const { row, count } = z.object({ row: z.coerce.number().int().min(0).max(1023).default(0), count: z.coerce.number().int().min(1).max(64).default(16) }).parse(req.query);
      res.json({ pixels: pixelsAt(sampleOr404(req.params.id, req.user!.id).raster, row, count) });
    }),
  );

  // --- Simulyator ----------------------------------------------------------
  const sim = rateLimit('stego-sim', 40, 60);
  router.post(
    '/simulator/encode',
    sim,
    ah(async (req, res) => {
      const { sampleId, message } = encodeSchema.parse(req.body);
      const s = sampleOr404(sampleId, req.user!.id);
      if (s.set !== 'cover') throw new HttpError(400, 'Yashirish uchun faqat simulyator namunalari ishlatiladi');
      const raster = safely(() => encodeMessage(s.raster, message));
      const messageBytes = Buffer.byteLength(message, 'utf8');
      const file = encodePng(raster);
      res.json({
        image: dataUrl('image/png', file),
        fileName: s.name.replace(/\.png$/, '-stego.png'),
        sizeBytes: file.length,
        originalSizeBytes: s.file.length,
        messageBytes,
        bitsWritten: (messageBytes + 4) * 8,
        capacityBytes: capacityBytes(s.raster),
        diff: diffRasters(s.raster, raster),
        before: pixelsAt(s.raster, 0, 24),
        after: pixelsAt(raster, 0, 24),
      });
    }),
  );
  router.post(
    '/simulator/extract',
    sim,
    ah(async (req, res) => {
      const b = extractSchema.parse(req.body);
      const raster = 'sampleId' in b ? sampleOr404(b.sampleId, req.user!.id).raster : readUpload(b.image);
      const message = extractMessage(raster);
      res.json({ found: message !== null, message, width: raster.width, height: raster.height });
    }),
  );

  // --- Modul vazifalari ----------------------------------------------------
  const tasksOf = (key: string) => {
    if (!Object.hasOwn(TASKS, key)) throw new HttpError(404, 'Modul topilmadi');
    return TASKS[key];
  };
  router.get(
    '/modules/:key/tasks',
    ah(async (req, res) => {
      const tasks = tasksOf(req.params.key);
      const passed = await passedKeys(req.user!.id);
      res.json({
        state: moduleStates(passed).find((m) => m.key === req.params.key),
        tasks: tasks.map((t) => {
          const done = passed.has(taskKey(req.params.key, t.key));
          return { ...publicActivity(t), done, report: done ? t.report : null };
        }),
      });
    }),
  );
  router.post(
    '/modules/:key/tasks/:task',
    rateLimit('stego-task', 30, 60),
    ah(async (req, res) => {
      const t = tasksOf(req.params.key).find((x) => x.key === req.params.task);
      if (!t) throw new HttpError(404, 'Vazifa topilmadi');
      const fields = grade(t, answersSchema.parse(req.body).answers, req.user!.id);
      const score = Object.values(fields).filter(Boolean).length;
      const correct = score === t.fields.length;
      let bonusXp = 0;
      // Mentor va admin namoyish rejimida: natija saqlanmaydi.
      if (isStudent(req)) {
        await recordAttempt(req.user!.id, taskKey(req.params.key, t.key), score, t.fields.length, correct);
        if (correct) bonusXp = await settleProgress(req.user!.id);
      }
      res.json({ correct, fields, report: correct ? t.report : null, bonusXp });
    }),
  );
  router.post(
    '/modules/:key/reset',
    rateLimit('stego-reset', 10, 60),
    ah(async (req, res) => {
      const tasks = tasksOf(req.params.key);
      const keys = [req.params.key, ...tasks.map((t) => taskKey(req.params.key, t.key))];
      const r = await prisma.moduleProgress.deleteMany({ where: { userId: req.user!.id, labSlug: STEGO_LAB_SLUG, moduleKey: { in: keys } } });
      await audit(req, 'stegolab.module_reset', req.params.key, { rows: r.count });
      res.json({ reset: true });
    }),
  );

  // --- Topshiriqlar --------------------------------------------------------
  const challengeOf = (slug: string) => {
    if (!Object.hasOwn(CHALLENGES, slug)) throw new HttpError(404, 'Topshiriq topilmadi');
    return CHALLENGES[slug];
  };
  router.get(
    '/challenges/:slug',
    ah(async (req, res) => {
      const a = challengeOf(req.params.slug);
      res.json({
        ...publicActivity(a),
        pixels: a.key === 'stego-lsb-bits' ? bitsPixels(req.user!.id) : null,
        phrase: a.key === 'stego-encode-extract' ? encodePhrase(req.user!.id) : null,
      });
    }),
  );
  router.post(
    '/challenges/:slug/check',
    rateLimit('stego-check', 15, 60),
    ah(async (req, res) => {
      const a = challengeOf(req.params.slug);
      const fields = grade(a, answersSchema.parse(req.body).answers, req.user!.id);
      const score = Object.values(fields).filter(Boolean).length;
      const total = a.fields.length;
      const correct = score === total;
      if (isStudent(req)) await recordAttempt(req.user!.id, challengeKey(a.key), score, total, correct);
      await audit(req, 'stegolab.answer', a.key, { correct, score });
      // Qaysi maydon xato ekani aytilmaydi: javobni terib topish qiyinlashadi.
      if (!correct) return res.json({ correct, score, total, message: `${score}/${total} bo'lim to'g'ri. Dalillarni qayta tekshiring yoki maslahatdan foydalaning.` });
      const e = EXERCISES.find((x) => x.slug === a.key)!;
      // Flag faqat shu talaba uchun; XP mavjud /challenges/:id/submit orqali bir marta beriladi.
      res.json({ correct, score, total, explanation: e.explanation, remediation: e.remediation, ...(isStudent(req) ? { flag: dynamicFlag(req.user!.id, a.key) } : {}) });
    }),
  );

  // --- Yakuniy hisobot (mavjud LabEvidence oqimida saqlanadi) ---------------
  router.get(
    '/report',
    ah(async (req, res) => {
      const userId = req.user!.id;
      const unlocked = !isStudent(req) || (await isSolved(userId, INVESTIGATION_SLUG));
      const challengeId = (await challengeIds()).get(REPORT_SLUG);
      const submitted = challengeId
        ? await prisma.labEvidence.findFirst({ where: { userId, challengeId }, orderBy: { createdAt: 'desc' }, select: { id: true, status: true, feedback: true, explanation: true, updatedAt: true } })
        : null;
      res.json({ unlocked, form: unlocked ? REPORT_FORM : null, passScore: REPORT_PASS, submitted });
    }),
  );
  router.post(
    '/report',
    rateLimit('stego-report', 10, 300),
    ah(async (req, res) => {
      const userId = req.user!.id;
      const b = reportSchema.parse(req.body);
      if (isStudent(req) && !(await isSolved(userId, INVESTIGATION_SLUG))) throw new HttpError(403, "Avval «SecureTech ishi: to'liq ekspertiza» topshirig'ini yakunlang");
      const s = scoreReport(b, userId);
      const result = { passed: s.passed, total: s.total, rubric: s.rubric, passScore: REPORT_PASS };
      if (!isStudent(req)) return res.json({ ...result, message: 'Namoyish rejimi: hisobot saqlanmadi.' });

      const list = (opts: string[], chosen: number[]) => [...new Set(chosen)].sort((x, y) => x - y).map((i) => `- ${opts[i]}`).join('\n');
      const explanation = [
        `AVTOMATIK BAHO: ${s.total}/100\n${s.rubric.map((r) => `- ${r.label}: ${r.score}/${r.max}`).join('\n')}`,
        `TAHLIL QILINGAN FAYL\n${REPORT_FORM.files[b.file]}`,
        `KUZATUVLAR\n${b.observations}`,
        `TOPILGAN DALILLAR\n${list(REPORT_FORM.evidence, b.evidence)}`,
        `AJRATILGAN XABAR\n${b.message}`,
        `TAHLIL XULOSASI\n${REPORT_FORM.verdicts[b.verdict]}\n${b.conclusion}`,
        `TAVSIYA ETILGAN HIMOYA CHORALARI\n${list(REPORT_FORM.measures, b.measures)}\n${b.recommendations}`,
      ].join('\n\n');

      const project = await prisma.labProject.findUniqueOrThrow({ where: { slug: STEGO_LAB_SLUG }, select: { id: true, name: true } });
      const challengeId = (await challengeIds()).get(REPORT_SLUG)!;
      const saved = await prisma.$transaction(async (tx) => {
        // Parallel yuborishda ham bitta talaba uchun bitta hisobot qoladi.
        await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`stego-report:${userId}`}))`);
        const prev = await tx.labEvidence.findFirst({ where: { userId, challengeId }, orderBy: { createdAt: 'desc' } });
        if (prev?.status === 'APPROVED') throw new HttpError(409, "Hisobotingiz mentor tomonidan tasdiqlangan — uni qayta yuborib bo'lmaydi");
        const data = { title: 'SecureTech ishi — yakuniy ekspertiza hisoboti', explanation, status: 'SUBMITTED' as const };
        return prev
          ? tx.labEvidence.update({ where: { id: prev.id }, data: { ...data, reviewerId: null, reviewNotes: null, feedback: null } })
          : tx.labEvidence.create({ data: { ...data, userId, projectId: project.id, challengeId } });
      });
      await recordAttempt(userId, challengeKey(REPORT_SLUG), s.total, 100, s.passed, true);
      await audit(req, 'stegolab.report', saved.id, { score: s.total, passed: s.passed });
      emitAll('evidence:new', { id: saved.id, title: saved.title, lab: project.name });
      const e = EXERCISES.find((x) => x.slug === REPORT_SLUG)!;
      const message = s.passed
        ? "Hisobot o'tish balidan oshdi va mentorga yuborildi."
        : !s.fileOk
          ? 'Tahlil qilingan fayl dalillarga mos emas.'
          : !s.messageOk
            ? 'Ajratilgan xabarda uchrashuv kodi topilmadi.'
            : `O'tish uchun kamida ${REPORT_PASS} ball kerak.`;
      res.json({ ...result, message, ...(s.passed ? { flag: dynamicFlag(userId, REPORT_SLUG), explanation: e.explanation, remediation: e.remediation } : {}) });
    }),
  );

  // --- O'qituvchi paneli ---------------------------------------------------
  router.get(
    '/instructor/overview',
    requireRole('MENTOR', 'ADMIN'),
    ah(async (req, res) => {
      const isAdmin = req.user!.role === 'ADMIN';
      const { groupId } = z.object({ groupId: z.string().max(64).optional() }).parse(req.query);
      const groups = await prisma.group.findMany({ where: isAdmin ? {} : { mentorId: req.user!.id }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
      const allowed = groups.map((g) => g.id);
      if (groupId && !allowed.includes(groupId)) throw new HttpError(403, 'Bu guruh sizga biriktirilmagan');
      const students = await prisma.user.findMany({
        where: { role: 'STUDENT', ...(groupId ? { groupId } : isAdmin ? {} : { groupId: { in: allowed } }) },
        select: { id: true, username: true, avatar: true, groupId: true },
        orderBy: { username: 'asc' },
      });
      const ids = students.map((s) => s.id);
      const chIds = await challengeIds();
      const slugOf = new Map([...chIds].map(([slug, id]) => [id, slug]));
      const [progress, xp, badges, reports] = await Promise.all([
        prisma.moduleProgress.findMany({ where: { userId: { in: ids }, labSlug: STEGO_LAB_SLUG } }),
        prisma.xPTransaction.findMany({
          where: { userId: { in: ids }, OR: [{ source: 'CHALLENGE', refId: { in: [...chIds.values()] } }, { source: 'ACHIEVEMENT', refId: MODULES_BONUS_REF }] },
          select: { userId: true, source: true, refId: true, amount: true },
        }),
        prisma.userAchievement.findMany({ where: { userId: { in: ids }, achievement: { key: STEGO_BADGE } }, select: { userId: true } }),
        prisma.labEvidence.findMany({
          where: { userId: { in: ids }, challengeId: { in: [chIds.get(REPORT_SLUG) ?? ''] } },
          select: { id: true, userId: true, title: true, explanation: true, status: true, feedback: true, reviewNotes: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        }),
      ]);
      const groupName = new Map(groups.map((g) => [g.id, g.name]));
      const nameOf = new Map(students.map((s) => [s.id, s.username]));
      const rows = students.map((s) => {
        const mine = progress.filter((p) => p.userId === s.id);
        const modules = moduleStates(new Set(mine.filter((p) => p.passedAt).map((p) => p.moduleKey)));
        const myXp = xp.filter((x) => x.userId === s.id);
        const solved = new Set(myXp.filter((x) => x.source === 'CHALLENGE').map((x) => slugOf.get(x.refId)));
        return {
          id: s.id,
          username: s.username,
          avatar: s.avatar,
          group: s.groupId ? groupName.get(s.groupId) ?? null : null,
          modulesCompleted: modules.filter((m) => m.completed).length,
          modules,
          challenges: EXERCISES.map((e) => {
            const p = mine.find((x) => x.moduleKey === challengeKey(e.slug));
            return { slug: e.slug, solved: solved.has(e.slug), attempts: p?.attempts ?? 0, bestScore: p?.bestScore ?? 0, total: p?.total ?? 0 };
          }),
          challengesSolved: solved.size,
          xp: myXp.reduce((a, x) => a + x.amount, 0),
          badge: badges.some((b) => b.userId === s.id),
          started: mine.length > 0 || solved.size > 0,
        };
      });
      res.json({
        groups,
        modules: MODULES.map((m) => ({ key: m.key, order: m.order, title: m.title })),
        challenges: EXERCISES.map((e, i) => ({ slug: e.slug, title: e.title, difficulty: e.difficulty, solvedBy: rows.filter((r) => r.challenges[i].solved).length })),
        students: rows,
        reports: reports.map(({ userId, ...r }) => ({ ...r, username: nameOf.get(userId) ?? '—', score: progress.find((p) => p.userId === userId && p.moduleKey === challengeKey(REPORT_SLUG))?.bestScore ?? null })),
      });
    }),
  );
}

export const STEGO_CONFIG: CourseConfig = {
  slug: STEGO_LAB_SLUG,
  auditPrefix: 'stegolab',
  passRatio: 0.7,
  modules: MODULES,
  exercises: EXERCISES,
  datasets: [],
  comparisons: [],
  extend,
  onQuizPassed: async (userId) => {
    await settleProgress(userId);
  },
  overviewExtra: async (userId) => {
    const [passed, bonus, badge] = await Promise.all([
      passedKeys(userId),
      prisma.xPTransaction.findFirst({ where: { userId, source: 'ACHIEVEMENT', refId: MODULES_BONUS_REF }, select: { id: true } }),
      prisma.userAchievement.findFirst({ where: { userId, achievement: { key: STEGO_BADGE } }, select: { id: true } }),
    ]);
    const states = moduleStates(passed);
    return {
      moduleStates: MODULES.map((m, i) => ({ ...states[i], difficulty: m.difficulty, durationMin: m.durationMin })),
      rewards: { bonusXp: MODULES_BONUS_XP, bonusAwarded: !!bonus, badgeKey: STEGO_BADGE, badgeEarned: !!badge },
    };
  },
};
