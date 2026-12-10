import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { rateLimit } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { dynamicFlag, calculateHintPenalty } from '../lib/game.js';
import { COMPARISONS, EXERCISES, MODULES, QUIZ_PASS_RATIO, SCHEMA, SQL_LAB_SLUG, exerciseBySlug, moduleByKey, type SqlExercise, type SqlModule } from '../sqlLab.js';

/** VulnSQL: himoyaga yo'naltirilgan simulyatsiya qilingan lab. Hech qanday SQL bajarilmaydi. */
export const sqlLabRouter = Router();
sqlLabRouter.use(requireAuth);

// To'g'ri javoblar va tushuntirishlar faqat javob yuborilgandan keyin qaytariladi.
const publicModule = (m: SqlModule) => ({
  ...m,
  quiz: m.quiz.map(({ q, options }) => ({ q, options })),
});
const publicExercise = (e: SqlExercise) => {
  const { correct: _c, explanation: _e, hints: _h, remediation: _r, ...rest } = e;
  return rest;
};

async function challengeMap() {
  const list = await prisma.labChallenge.findMany({
    where: { slug: { in: EXERCISES.map((e) => e.slug) } },
    select: { id: true, slug: true, xpReward: true, status: true },
  });
  return new Map(list.map((c) => [c.slug, c]));
}

async function solvedIds(userId: string, ids: string[]) {
  const tx = await prisma.xPTransaction.findMany({ where: { userId, source: 'CHALLENGE', refId: { in: ids } }, select: { refId: true } });
  return new Set(tx.map((t) => t.refId));
}

sqlLabRouter.get(
  '/overview',
  ah(async (req, res) => {
    const userId = req.user!.id;
    const [chMap, progress, project] = await Promise.all([
      challengeMap(),
      prisma.moduleProgress.findMany({ where: { userId, labSlug: SQL_LAB_SLUG } }),
      prisma.labProject.findUnique({ where: { slug: SQL_LAB_SLUG }, select: { id: true, name: true, tagline: true, description: true, isActive: true, hints: true } }),
    ]);
    if (!project || (!project.isActive && req.user!.role === 'STUDENT')) throw new HttpError(404, 'Lab topilmadi');
    const solved = await solvedIds(userId, [...chMap.values()].map((c) => c.id));
    const prog = new Map(progress.map((p) => [p.moduleKey, p]));
    const modules = MODULES.map((m) => {
      const p = prog.get(m.key);
      return {
        key: m.key,
        order: m.order,
        title: m.title,
        summary: m.summary,
        quizTotal: m.quiz.length,
        bestScore: p?.bestScore ?? 0,
        passed: !!p?.passedAt,
        exercises: EXERCISES.filter((e) => e.moduleKey === m.key).map((e) => e.slug),
      };
    });
    const exercises = EXERCISES.map((e) => {
      const c = chMap.get(e.slug);
      return { slug: e.slug, title: e.title, difficulty: e.difficulty, moduleKey: e.moduleKey, timeLimitMin: e.timeLimitMin, xpReward: c?.xpReward ?? 0, challengeId: c?.id ?? null, solved: !!c && solved.has(c.id) };
    });
    res.json({
      lab: project,
      modules,
      exercises,
      progress: {
        modulesPassed: modules.filter((m) => m.passed).length,
        modulesTotal: modules.length,
        exercisesSolved: exercises.filter((e) => e.solved).length,
        exercisesTotal: exercises.length,
      },
    });
  }),
);

sqlLabRouter.get('/schema', (_req, res) => res.json(SCHEMA));
sqlLabRouter.get('/comparisons', (_req, res) => res.json(COMPARISONS));

sqlLabRouter.get(
  '/modules/:key',
  ah(async (req, res) => {
    const m = moduleByKey(req.params.key);
    if (!m) throw new HttpError(404, 'Modul topilmadi');
    const p = await prisma.moduleProgress.findUnique({
      where: { userId_labSlug_moduleKey: { userId: req.user!.id, labSlug: SQL_LAB_SLUG, moduleKey: m.key } },
    });
    const idx = MODULES.indexOf(m);
    res.json({
      module: publicModule(m),
      progress: p ? { bestScore: p.bestScore, total: p.total, attempts: p.attempts, passed: !!p.passedAt } : null,
      prev: MODULES[idx - 1] ? { key: MODULES[idx - 1].key, title: MODULES[idx - 1].title } : null,
      next: MODULES[idx + 1] ? { key: MODULES[idx + 1].key, title: MODULES[idx + 1].title } : null,
      exercises: EXERCISES.filter((e) => e.moduleKey === m.key).map((e) => ({ slug: e.slug, title: e.title, difficulty: e.difficulty })),
      tables: SCHEMA.tables.filter((t) => m.tables.includes(t.name)),
    });
  }),
);

const quizSchema = z.object({ answers: z.array(z.number().int().min(0).max(10)).max(20) });

sqlLabRouter.post(
  '/modules/:key/quiz',
  rateLimit('sql-quiz', 30, 60),
  ah(async (req, res) => {
    const m = moduleByKey(req.params.key);
    if (!m) throw new HttpError(404, 'Modul topilmadi');
    const { answers } = quizSchema.parse(req.body);
    if (answers.length !== m.quiz.length) throw new HttpError(400, 'Barcha savollarga javob bering');
    const results = m.quiz.map((qq, i) => ({ correct: answers[i] === qq.correct, correctIndex: qq.correct, explanation: qq.explanation }));
    const score = results.filter((r) => r.correct).length;
    const passed = score / m.quiz.length >= QUIZ_PASS_RATIO;
    const key = { userId_labSlug_moduleKey: { userId: req.user!.id, labSlug: SQL_LAB_SLUG, moduleKey: m.key } };
    const prev = await prisma.moduleProgress.findUnique({ where: key });
    const saved = await prisma.moduleProgress.upsert({
      where: key,
      create: { userId: req.user!.id, labSlug: SQL_LAB_SLUG, moduleKey: m.key, bestScore: score, total: m.quiz.length, attempts: 1, passedAt: passed ? new Date() : null },
      update: {
        bestScore: Math.max(prev?.bestScore ?? 0, score),
        total: m.quiz.length,
        attempts: { increment: 1 },
        ...(passed && !prev?.passedAt ? { passedAt: new Date() } : {}),
      },
    });
    if (passed && !prev?.passedAt) await audit(req, 'sqllab.module_passed', m.key, { score });
    res.json({ score, total: m.quiz.length, passed, bestScore: saved.bestScore, results });
  }),
);

sqlLabRouter.get(
  '/exercises/:slug',
  ah(async (req, res) => {
    const e = exerciseBySlug(req.params.slug);
    if (!e) throw new HttpError(404, 'Mashq topilmadi');
    const c = (await challengeMap()).get(e.slug);
    if (!c) throw new HttpError(404, 'Mashq hali sozlanmagan');
    const solved = (await solvedIds(req.user!.id, [c.id])).has(c.id);
    const unlocked = await prisma.unlockedHint.findMany({ where: { userId: req.user!.id, targetType: 'CHALLENGE', targetId: c.id } });
    const pen = calculateHintPenalty(unlocked.map((u) => u.hintIndex), c.xpReward);
    const m = moduleByKey(e.moduleKey)!;
    res.json({
      exercise: publicExercise(e),
      challengeId: c.id,
      xpReward: c.xpReward,
      potentialXp: pen.netXp,
      hintsUnlocked: unlocked.length,
      hintsTotal: e.hints.length,
      solved,
      module: { key: m.key, title: m.title },
      // Yechilgan bo'lsa, tushuntirish va tuzatish qayta ko'rsatiladi.
      review: solved ? { explanation: e.explanation, remediation: e.remediation, correct: e.correct } : null,
    });
  }),
);

const answerSchema = z.object({ choice: z.number().int().min(0).max(10) });

sqlLabRouter.post(
  '/exercises/:slug/answer',
  rateLimit('sql-answer', 20, 60),
  ah(async (req, res) => {
    const e = exerciseBySlug(req.params.slug);
    if (!e) throw new HttpError(404, 'Mashq topilmadi');
    const { choice } = answerSchema.parse(req.body);
    if (choice >= e.options.length) throw new HttpError(400, "Noto'g'ri variant");
    await audit(req, 'sqllab.answer', e.slug, { correct: choice === e.correct });
    if (choice !== e.correct) {
      return res.json({ correct: false, message: "Bu javob noto'g'ri. Kodni yana bir bor ko'rib chiqing yoki maslahatdan foydalaning." });
    }
    // Flag faqat to'g'ri javobdan keyin, shu foydalanuvchi uchun serverda hosil qilinadi.
    // XP mavjud /challenges/:id/submit orqali tekshirilib beriladi (maslahat jarimasi va takrorlanishdan himoya bilan).
    res.json({ correct: true, explanation: e.explanation, remediation: e.remediation, flag: dynamicFlag(req.user!.id, e.slug) });
  }),
);
