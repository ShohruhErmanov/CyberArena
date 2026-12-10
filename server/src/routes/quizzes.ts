import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';

export const quizzesRouter = Router();
quizzesRouter.use(requireAuth);
const staff = requireRole('MENTOR', 'ADMIN');

const questionSchema = z
  .object({
    text: z.string().min(3).max(500),
    options: z.array(z.string().min(1).max(200)).min(2).max(4),
    correctIndex: z.number().int().min(0).max(3),
    timeLimitSec: z.number().int().min(5).max(120).default(20),
    points: z.number().int().min(100).max(2000).default(1000),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: "To'g'ri javob raqami variantlar oralig'idan tashqarida" });
const quizSchema = z.object({ title: z.string().min(3).max(120), description: z.string().max(1000).optional(), questions: z.array(questionSchema).min(1).max(50) });

quizzesRouter.get(
  '/',
  staff,
  ah(async (_req, res) => {
    res.json(
      await prisma.quiz.findMany({
        include: { questions: { orderBy: { order: 'asc' } }, createdBy: { select: { username: true } }, _count: { select: { competitions: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    );
  }),
);

quizzesRouter.post(
  '/',
  staff,
  ah(async (req, res) => {
    const b = quizSchema.parse(req.body);
    const q = await prisma.quiz.create({
      data: {
        title: b.title,
        description: b.description,
        createdById: req.user!.id,
        questions: { create: b.questions.map((q, i) => ({ ...q, order: i })) },
      },
      include: { questions: true },
    });
    await audit(req, 'quiz.create', q.id);
    res.status(201).json(q);
  }),
);

quizzesRouter.put(
  '/:id',
  staff,
  ah(async (req, res) => {
    const b = quizSchema.parse(req.body);
    const running = await prisma.competition.count({ where: { quizId: req.params.id, status: { in: ['LOBBY', 'RUNNING'] } } });
    if (running) throw new HttpError(409, 'Viktorina faol musobaqada ishlatilmoqda');
    const q = await prisma.$transaction(async (tx) => {
      await tx.quizQuestion.deleteMany({ where: { quizId: req.params.id } });
      return tx.quiz.update({
        where: { id: req.params.id },
        data: { title: b.title, description: b.description, questions: { create: b.questions.map((q, i) => ({ ...q, order: i })) } },
        include: { questions: true },
      });
    });
    await audit(req, 'quiz.update', q.id);
    res.json(q);
  }),
);

quizzesRouter.delete(
  '/:id',
  staff,
  ah(async (req, res) => {
    await prisma.quiz.delete({ where: { id: req.params.id } });
    await audit(req, 'quiz.delete', req.params.id);
    res.json({ ok: true });
  }),
);

// ---------- Competitions ----------
export const competitionsRouter = Router();
competitionsRouter.use(requireAuth);

async function uniquePin() {
  for (let i = 0; i < 20; i++) {
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    const clash = await prisma.competition.count({ where: { pin, status: { in: ['LOBBY', 'RUNNING'] } } });
    if (!clash) return pin;
  }
  throw new HttpError(500, "PIN yaratib bo'lmadi");
}

competitionsRouter.post(
  '/',
  staff,
  ah(async (req, res) => {
    const { quizId } = z.object({ quizId: z.string() }).parse(req.body);
    const quiz = await prisma.quiz.findUnique({ where: { id: quizId }, include: { _count: { select: { questions: true } } } });
    if (!quiz || !quiz._count.questions) throw new HttpError(400, "Viktorina topilmadi yoki unda savol yo'q");
    const c = await prisma.competition.create({ data: { quizId, hostId: req.user!.id, pin: await uniquePin() } });
    await audit(req, 'competition.create', c.id, { quizId });
    res.status(201).json(c);
  }),
);

competitionsRouter.get(
  '/',
  ah(async (req, res) => {
    const where = req.user!.role === 'STUDENT' ? { participants: { some: { userId: req.user!.id } } } : {};
    res.json(
      await prisma.competition.findMany({
        where,
        include: { quiz: { select: { title: true } }, host: { select: { username: true } }, _count: { select: { participants: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );
  }),
);

competitionsRouter.get(
  '/:id/results',
  ah(async (req, res) => {
    const c = await prisma.competition.findUnique({
      where: { id: req.params.id },
      include: {
        quiz: { include: { questions: { orderBy: { order: 'asc' } } } },
        participants: { include: { user: { select: { id: true, username: true, avatar: true } } }, orderBy: [{ score: 'desc' }] },
        answers: true,
      },
    });
    if (!c) throw new HttpError(404, 'Musobaqa topilmadi');
    const isStaff = req.user!.role !== 'STUDENT';
    if (!isStaff && !c.participants.some((p) => p.userId === req.user!.id)) throw new HttpError(404, 'Musobaqa topilmadi');
    const showAnswers = c.status === 'FINISHED' || isStaff;
    res.json({
      id: c.id,
      pin: isStaff ? c.pin : undefined,
      status: c.status,
      title: c.quiz.title,
      startedAt: c.startedAt,
      endedAt: c.endedAt,
      ranking: c.participants.map((p, i) => ({ rank: p.rank ?? i + 1, user: p.user, score: p.score, correctCount: p.correctCount })),
      questions: showAnswers
        ? c.quiz.questions.map((q) => ({
            text: q.text,
            options: q.options,
            correctIndex: q.correctIndex,
            correctRate: c.participants.length ? c.answers.filter((a) => a.questionId === q.id && a.correct).length / c.participants.length : 0,
          }))
        : [],
    });
  }),
);
