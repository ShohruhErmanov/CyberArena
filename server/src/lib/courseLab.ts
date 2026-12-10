// Simulyatsiya qilingan, himoyaga yo'naltirilgan o'quv labolari uchun umumiy API fabrikasi.
// VulnSQL va VulnXSS aynan shu endpointlarni ulashadi. Hech qanday zararli kod bajarilmaydi.
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from './prisma.js';
import { ah, HttpError } from './http.js';
import { requireAuth } from './auth.js';
import { rateLimit } from './cache.js';
import { audit } from './audit.js';
import { dynamicFlag, calculateHintPenalty } from './game.js';
import { checkAchievements } from '../services/rewards.js';

export interface QuizQuestion {
  q: string;
  options: string[];
  correct: number;
  explanation: string;
}
export interface CourseModule {
  key: string;
  order: number;
  title: string;
  summary: string;
  objectives: string[];
  theory: string[];
  flow: string[];
  datasets: string[]; // modul sahifasida ko'rsatiladigan sintetik ma'lumot to'plamlari
  vulnerable: unknown;
  secure: unknown;
  testCases: unknown[];
  remediation: string[];
  quiz: QuizQuestion[];
  [extra: string]: unknown;
}
export interface CourseExercise {
  slug: string;
  moduleKey: string;
  title: string;
  difficulty: 'BEGINNER' | 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
  timeLimitMin: number;
  description: string;
  objective: string;
  prompt: string;
  options: { label: string; code?: string }[];
  correct: number;
  explanation: string;
  hints: [string, string, string];
  remediation: string;
  [extra: string]: unknown;
}
export interface Dataset {
  name: string;
  [extra: string]: unknown;
}
export interface CourseConfig {
  slug: string;
  auditPrefix: string;
  passRatio: number;
  modules: CourseModule[];
  exercises: CourseExercise[];
  datasets: Dataset[];
  comparisons: unknown[];
  /** Qo'shimcha faqat-o'qish endpointlari (slug → ma'lumot). */
  extras?: Record<string, unknown>;
  /** Labga xos qo'shimcha endpointlar (masalan, CSRF so'rov inspektori). */
  extend?: (router: Router) => void;
  /** /overview javobiga qo'shiladigan labga xos maydonlar. */
  overviewExtra?: (userId: string) => Promise<Record<string, unknown>>;
  /** Viktorina birinchi marta o'tilgach (masalan, yakuniy bonusni tekshirish uchun). */
  onQuizPassed?: (userId: string) => Promise<void>;
}

export function makeCourseRouter(cfg: CourseConfig) {
  const router = Router();
  router.use(requireAuth);
  const moduleByKey = (k: string) => cfg.modules.find((m) => m.key === k) ?? null;
  const exerciseBySlug = (s: string) => cfg.exercises.find((e) => e.slug === s) ?? null;

  // To'g'ri javoblar faqat yuborilgandan keyin qaytariladi.
  const publicModule = (m: CourseModule) => ({ ...m, quiz: m.quiz.map(({ q, options }) => ({ q, options })) });
  const publicExercise = (e: CourseExercise) => {
    const { correct: _c, explanation: _e, hints: _h, remediation: _r, ...rest } = e;
    return rest;
  };

  async function challengeMap() {
    const list = await prisma.labChallenge.findMany({
      where: { slug: { in: cfg.exercises.map((e) => e.slug) } },
      select: { id: true, slug: true, xpReward: true, status: true },
    });
    return new Map(list.map((c) => [c.slug, c]));
  }
  async function solvedIds(userId: string, ids: string[]) {
    const tx = await prisma.xPTransaction.findMany({ where: { userId, source: 'CHALLENGE', refId: { in: ids } }, select: { refId: true } });
    return new Set(tx.map((t) => t.refId));
  }

  router.get(
    '/overview',
    ah(async (req, res) => {
      const userId = req.user!.id;
      const [chMap, progress, project] = await Promise.all([
        challengeMap(),
        prisma.moduleProgress.findMany({ where: { userId, labSlug: cfg.slug } }),
        prisma.labProject.findUnique({ where: { slug: cfg.slug }, select: { id: true, name: true, tagline: true, description: true, isActive: true, hints: true } }),
      ]);
      if (!project || (!project.isActive && req.user!.role === 'STUDENT')) throw new HttpError(404, 'Lab topilmadi');
      const solved = await solvedIds(userId, [...chMap.values()].map((c) => c.id));
      const prog = new Map(progress.map((p) => [p.moduleKey, p]));
      const modules = cfg.modules.map((m) => {
        const p = prog.get(m.key);
        return { key: m.key, order: m.order, title: m.title, summary: m.summary, quizTotal: m.quiz.length, bestScore: p?.bestScore ?? 0, passed: !!p?.passedAt, exercises: cfg.exercises.filter((e) => e.moduleKey === m.key).map((e) => e.slug) };
      });
      const exercises = cfg.exercises.map((e) => {
        const c = chMap.get(e.slug);
        return { slug: e.slug, title: e.title, difficulty: e.difficulty, moduleKey: e.moduleKey, timeLimitMin: e.timeLimitMin, xpReward: c?.xpReward ?? 0, challengeId: c?.id ?? null, solved: !!c && solved.has(c.id) };
      });
      res.json({
        lab: project,
        modules,
        exercises,
        ...(cfg.overviewExtra ? await cfg.overviewExtra(userId) : {}),
        progress: { modulesPassed: modules.filter((m) => m.passed).length, modulesTotal: modules.length, exercisesSolved: exercises.filter((e) => e.solved).length, exercisesTotal: exercises.length },
      });
    }),
  );

  router.get('/datasets', (_req, res) => res.json({ datasets: cfg.datasets }));
  router.get('/comparisons', (_req, res) => res.json(cfg.comparisons));
  for (const [path, data] of Object.entries(cfg.extras ?? {})) router.get(`/${path}`, (_req, res) => res.json(data));

  router.get(
    '/modules/:key',
    ah(async (req, res) => {
      const m = moduleByKey(req.params.key);
      if (!m) throw new HttpError(404, 'Modul topilmadi');
      const p = await prisma.moduleProgress.findUnique({ where: { userId_labSlug_moduleKey: { userId: req.user!.id, labSlug: cfg.slug, moduleKey: m.key } } });
      const idx = cfg.modules.indexOf(m);
      res.json({
        module: publicModule(m),
        progress: p ? { bestScore: p.bestScore, total: p.total, attempts: p.attempts, passed: !!p.passedAt } : null,
        prev: cfg.modules[idx - 1] ? { key: cfg.modules[idx - 1].key, title: cfg.modules[idx - 1].title } : null,
        next: cfg.modules[idx + 1] ? { key: cfg.modules[idx + 1].key, title: cfg.modules[idx + 1].title } : null,
        exercises: cfg.exercises.filter((e) => e.moduleKey === m.key).map((e) => ({ slug: e.slug, title: e.title, difficulty: e.difficulty })),
        datasets: cfg.datasets.filter((d) => m.datasets.includes(d.name)),
      });
    }),
  );

  const quizSchema = z.object({ answers: z.array(z.number().int().min(0).max(10)).max(20) });
  router.post(
    '/modules/:key/quiz',
    rateLimit(`${cfg.auditPrefix}-quiz`, 30, 60),
    ah(async (req, res) => {
      const m = moduleByKey(req.params.key);
      if (!m) throw new HttpError(404, 'Modul topilmadi');
      const { answers } = quizSchema.parse(req.body);
      if (answers.length !== m.quiz.length) throw new HttpError(400, 'Barcha savollarga javob bering');
      const results = m.quiz.map((qq, i) => ({ correct: answers[i] === qq.correct, correctIndex: qq.correct, explanation: qq.explanation }));
      const score = results.filter((r) => r.correct).length;
      const passed = score / m.quiz.length >= cfg.passRatio;
      const key = { userId_labSlug_moduleKey: { userId: req.user!.id, labSlug: cfg.slug, moduleKey: m.key } };
      const prev = await prisma.moduleProgress.findUnique({ where: key });
      const saved = await prisma.moduleProgress.upsert({
        where: key,
        create: { userId: req.user!.id, labSlug: cfg.slug, moduleKey: m.key, bestScore: score, total: m.quiz.length, attempts: 1, passedAt: passed ? new Date() : null },
        update: { bestScore: Math.max(prev?.bestScore ?? 0, score), total: m.quiz.length, attempts: { increment: 1 }, ...(passed && !prev?.passedAt ? { passedAt: new Date() } : {}) },
      });
      if (passed && !prev?.passedAt) {
        await audit(req, `${cfg.auditPrefix}.module_passed`, m.key, { score });
        // Modul o'tilgach yutuqlarni qayta baholash (masalan, CSP himoyachisi).
        await checkAchievements(req.user!.id).catch(() => {});
        await cfg.onQuizPassed?.(req.user!.id);
      }
      res.json({ score, total: m.quiz.length, passed, bestScore: saved.bestScore, results });
    }),
  );

  router.get(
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
        review: solved ? { explanation: e.explanation, remediation: e.remediation, correct: e.correct } : null,
      });
    }),
  );

  const answerSchema = z.object({ choice: z.number().int().min(0).max(10) });
  router.post(
    '/exercises/:slug/answer',
    rateLimit(`${cfg.auditPrefix}-answer`, 20, 60),
    ah(async (req, res) => {
      const e = exerciseBySlug(req.params.slug);
      if (!e) throw new HttpError(404, 'Mashq topilmadi');
      const { choice } = answerSchema.parse(req.body);
      if (choice >= e.options.length) throw new HttpError(400, "Noto'g'ri variant");
      await audit(req, `${cfg.auditPrefix}.answer`, e.slug, { correct: choice === e.correct });
      if (choice !== e.correct) return res.json({ correct: false, message: "Bu javob noto'g'ri. Kodni yana bir bor ko'rib chiqing yoki maslahatdan foydalaning." });
      // Flag faqat to'g'ri javobdan keyin shu foydalanuvchi uchun; XP /challenges/:id/submit orqali tekshiriladi.
      res.json({ correct: true, explanation: e.explanation, remediation: e.remediation, flag: dynamicFlag(req.user!.id, e.slug) });
    }),
  );

  cfg.extend?.(router);
  return router;
}
