// Umumiy "o'quv laboratoriyasi" (VulnSQL, VulnXSS): modullar, viktorinalar, kod tahlili mashqlari.
// Mashqlar mavjud challenge/flag/XP/maslahat-jarima tizimi orqali tekshiriladi.
import { Router } from 'express';
import { z } from 'zod';
import type { Difficulty } from '@prisma/client';
import { prisma } from './prisma.js';
import { ah, HttpError } from './http.js';
import { requireAuth } from './auth.js';
import { rateLimit } from './cache.js';
import { audit } from './audit.js';
import { dynamicFlag, calculateHintPenalty } from './game.js';

export interface CodeNote {
  line: number;
  text: string;
}
export interface CodeBlock {
  title: string;
  lang: 'sql' | 'ts' | 'html';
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
export interface LearningModule {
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
export interface LearningExercise {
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
export interface Comparison {
  key: string;
  title: string;
  intro: string;
  vulnerable: CodeBlock;
  secure: CodeBlock;
}
export interface LearningLabConfig {
  slug: string;
  modules: LearningModule[];
  exercises: LearningExercise[];
  comparisons: Comparison[];
  /** Har bir modul sahifasida ko'rsatiladigan jadvallar (ixtiyoriy, masalan VulnSQL sxemasi). */
  tablesFor?: (m: LearningModule) => unknown[];
}

export const QUIZ_PASS_RATIO = 0.7;

/** Modullar, viktorina va mashqlar uchun umumiy API. Qo'shimcha marshrutlarni chaqiruvchi qo'shadi. */
export function createLearningLabRouter(cfg: LearningLabConfig) {
  const r = Router();
  r.use(requireAuth);
  const moduleByKey = (k: string) => cfg.modules.find((m) => m.key === k) ?? null;
  const exerciseBySlug = (s: string) => cfg.exercises.find((e) => e.slug === s) ?? null;

  // To'g'ri javoblar, tushuntirishlar va maslahatlar faqat javobdan keyin qaytariladi.
  const publicModule = (m: LearningModule) => ({ ...m, quiz: m.quiz.map(({ q, options }) => ({ q, options })) });
  const publicExercise = (e: LearningExercise) => {
    const { correct: _c, explanation: _e, hints: _h, remediation: _r, ...rest } = e;
    return rest;
  };
  async function challengeMap() {
    const list = await prisma.labChallenge.findMany({
      where: { slug: { in: cfg.exercises.map((e) => e.slug) } },
      select: { id: true, slug: true, xpReward: true },
    });
    return new Map(list.map((c) => [c.slug, c]));
  }
  async function solvedIds(userId: string, ids: string[]) {
    const tx = await prisma.xPTransaction.findMany({ where: { userId, source: 'CHALLENGE', refId: { in: ids } }, select: { refId: true } });
    return new Set(tx.map((t) => t.refId));
  }

  r.get(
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
        return {
          key: m.key,
          order: m.order,
          title: m.title,
          summary: m.summary,
          quizTotal: m.quiz.length,
          bestScore: p?.bestScore ?? 0,
          passed: !!p?.passedAt,
          exercises: cfg.exercises.filter((e) => e.moduleKey === m.key).map((e) => e.slug),
        };
      });
      const exercises = cfg.exercises.map((e) => {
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

  r.get('/comparisons', (_req, res) => res.json(cfg.comparisons));

  r.get(
    '/modules/:key',
    ah(async (req, res) => {
      const m = moduleByKey(req.params.key);
      if (!m) throw new HttpError(404, 'Modul topilmadi');
      const p = await prisma.moduleProgress.findUnique({
        where: { userId_labSlug_moduleKey: { userId: req.user!.id, labSlug: cfg.slug, moduleKey: m.key } },
      });
      const idx = cfg.modules.indexOf(m);
      res.json({
        module: publicModule(m),
        progress: p ? { bestScore: p.bestScore, total: p.total, attempts: p.attempts, passed: !!p.passedAt } : null,
        prev: cfg.modules[idx - 1] ? { key: cfg.modules[idx - 1].key, title: cfg.modules[idx - 1].title } : null,
        next: cfg.modules[idx + 1] ? { key: cfg.modules[idx + 1].key, title: cfg.modules[idx + 1].title } : null,
        exercises: cfg.exercises.filter((e) => e.moduleKey === m.key).map((e) => ({ slug: e.slug, title: e.title, difficulty: e.difficulty })),
        tables: cfg.tablesFor ? cfg.tablesFor(m) : [],
      });
    }),
  );

  const quizSchema = z.object({ answers: z.array(z.number().int().min(0).max(10)).max(20) });
  r.post(
    '/modules/:key/quiz',
    rateLimit(`${cfg.slug}-quiz`, 30, 60),
    ah(async (req, res) => {
      const m = moduleByKey(req.params.key);
      if (!m) throw new HttpError(404, 'Modul topilmadi');
      const { answers } = quizSchema.parse(req.body);
      if (answers.length !== m.quiz.length) throw new HttpError(400, 'Barcha savollarga javob bering');
      const results = m.quiz.map((qq, i) => ({ correct: answers[i] === qq.correct, correctIndex: qq.correct, explanation: qq.explanation }));
      const score = results.filter((x) => x.correct).length;
      const passed = score / m.quiz.length >= QUIZ_PASS_RATIO;
      const key = { userId_labSlug_moduleKey: { userId: req.user!.id, labSlug: cfg.slug, moduleKey: m.key } };
      const prev = await prisma.moduleProgress.findUnique({ where: key });
      const saved = await prisma.moduleProgress.upsert({
        where: key,
        create: { userId: req.user!.id, labSlug: cfg.slug, moduleKey: m.key, bestScore: score, total: m.quiz.length, attempts: 1, passedAt: passed ? new Date() : null },
        update: {
          bestScore: Math.max(prev?.bestScore ?? 0, score),
          total: m.quiz.length,
          attempts: { increment: 1 },
          ...(passed && !prev?.passedAt ? { passedAt: new Date() } : {}),
        },
      });
      if (passed && !prev?.passedAt) await audit(req, `${cfg.slug}.module_passed`, m.key, { score });
      res.json({ score, total: m.quiz.length, passed, bestScore: saved.bestScore, results });
    }),
  );

  r.get(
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
  r.post(
    '/exercises/:slug/answer',
    rateLimit(`${cfg.slug}-answer`, 20, 60),
    ah(async (req, res) => {
      const e = exerciseBySlug(req.params.slug);
      if (!e) throw new HttpError(404, 'Mashq topilmadi');
      const { choice } = answerSchema.parse(req.body);
      if (choice >= e.options.length) throw new HttpError(400, "Noto'g'ri variant");
      await audit(req, `${cfg.slug}.answer`, e.slug, { correct: choice === e.correct });
      if (choice !== e.correct) {
        return res.json({ correct: false, message: "Bu javob noto'g'ri. Kodni yana bir bor ko'rib chiqing yoki maslahatdan foydalaning." });
      }
      // Flag faqat to'g'ri javobdan keyin, shu foydalanuvchi uchun serverda hosil qilinadi.
      // XP mavjud /challenges/:id/submit orqali beriladi (maslahat jarimasi va takrorlanishdan himoya bilan).
      res.json({ correct: true, explanation: e.explanation, remediation: e.remediation, flag: dynamicFlag(req.user!.id, e.slug) });
    }),
  );

  return r;
}
