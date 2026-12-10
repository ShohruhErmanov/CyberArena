import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { rateLimit } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { DIFFICULTY_XP, dynamicFlag, hashFlag, safeEqual, HINT_PENALTY_CONFIG, calculateHintPenalty } from '../lib/game.js';
import { afterXp, checkAchievements, grantXp } from '../services/rewards.js';
import { getCorrectFeedback, getIncorrectFeedback } from '../lib/learningFeedback.js';

export const challengesRouter = Router();
challengesRouter.use(requireAuth);

const difficulty = z.enum(['BEGINNER', 'EASY', 'MEDIUM', 'HARD', 'EXPERT', 'ELITE']);

challengesRouter.get(
  '/',
  ah(async (req, res) => {
    const staff = req.user!.role !== 'STUDENT';
    const list = await prisma.labChallenge.findMany({
      where: staff ? { status: { not: 'ARCHIVED' } } : { status: 'VERIFIED' },
      include: { project: { select: { slug: true, name: true } }, _count: { select: { submissions: { where: { correct: true } } } } },
      orderBy: [{ projectId: 'asc' }, { xpReward: 'asc' }],
    });
    const solved = new Set(
      (await prisma.xPTransaction.findMany({ where: { userId: req.user!.id, source: 'CHALLENGE' }, select: { refId: true } })).map((t) => t.refId),
    );
    res.json(list.map(({ flagHash: _f, _count, ...c }) => ({ ...c, solves: _count.submissions, solved: solved.has(c.id) })));
  }),
);

challengesRouter.get(
  '/:id',
  ah(async (req, res) => {
    const c = await prisma.labChallenge.findUnique({ where: { id: req.params.id }, include: { project: true } });
    if (!c || (req.user!.role === 'STUDENT' && c.status !== 'VERIFIED')) throw new HttpError(404, 'Topshiriq topilmadi');
    const { flagHash: _f, ...rest } = c;
    const solved = await prisma.xPTransaction.findUnique({
      where: { userId_source_refId: { userId: req.user!.id, source: 'CHALLENGE', refId: c.id } },
    });
    const attempts = await prisma.challengeSubmission.count({ where: { userId: req.user!.id, challengeId: c.id } });

    const isStaff = req.user!.role !== 'STUDENT';
    const unlocked = await prisma.unlockedHint.findMany({
      where: { userId: req.user!.id, targetType: 'CHALLENGE', targetId: c.id },
      orderBy: { hintIndex: 'asc' },
    });
    const unlockedMap = new Map(unlocked.map((u) => [u.hintIndex, u]));

    const hints = c.hints.map((text, i) => {
      const u = unlockedMap.get(i);
      if (isStaff || u) {
        return { index: i, text, unlocked: true, unlockedAt: u?.unlockedAt ?? null };
      }
      return {
        index: i,
        unlocked: false,
        penaltyRate: HINT_PENALTY_CONFIG.penaltyRates[i] || 0.15,
      };
    });

    const penaltyInfo = calculateHintPenalty(
      unlocked.map((u) => u.hintIndex),
      c.xpReward,
    );

    res.json({
      ...rest,
      hints,
      hintSummary: {
        total: c.hints.length,
        unlockedCount: unlocked.length,
        penaltyRate: penaltyInfo.penaltyRate,
        penaltyXp: penaltyInfo.penaltyXp,
        potentialXp: penaltyInfo.netXp,
      },
      solved: !!solved,
      attempts,
    });
  }),
);

challengesRouter.post(
  '/:id/hints/:index/unlock',
  rateLimit('hint-unlock', 30, 60),
  ah(async (req, res) => {
    const userId = req.user!.id;
    const index = parseInt(req.params.index, 10);
    if (isNaN(index) || index < 0) throw new HttpError(400, "Noto'g'ri maslahat indeksi");

    const c = await prisma.labChallenge.findUnique({ where: { id: req.params.id } });
    if (!c || (req.user!.role === 'STUDENT' && c.status !== 'VERIFIED')) throw new HttpError(404, 'Topshiriq topilmadi');

    if (index >= c.hints.length) throw new HttpError(400, "Mavjud bo'lmagan maslahat");

    if (index > 0) {
      const prev = await prisma.unlockedHint.findUnique({
        where: {
          userId_targetType_targetId_hintIndex: {
            userId,
            targetType: 'CHALLENGE',
            targetId: c.id,
            hintIndex: index - 1,
          },
        },
      });
      if (!prev) {
        throw new HttpError(400, `Maslahatlar ketma-ket ochilishi kerak. Avval ${index}-maslahatni oching.`);
      }
    }

    const penaltyRate = HINT_PENALTY_CONFIG.penaltyRates[index] || 0.15;
    await prisma.unlockedHint.upsert({
      where: {
        userId_targetType_targetId_hintIndex: {
          userId,
          targetType: 'CHALLENGE',
          targetId: c.id,
          hintIndex: index,
        },
      },
      create: {
        userId,
        targetType: 'CHALLENGE',
        targetId: c.id,
        hintIndex: index,
        penaltyRate,
      },
      update: {},
    });

    if (c.projectId) {
      const prog = await prisma.labProgress.findUnique({
        where: { userId_projectId: { userId, projectId: c.projectId } },
      });
      const completed = new Set(prog?.completedStages || ['INTRODUCTION']);
      completed.add('INVESTIGATION');
      await prisma.labProgress.upsert({
        where: { userId_projectId: { userId, projectId: c.projectId } },
        create: {
          userId,
          projectId: c.projectId,
          currentStage: 'INVESTIGATION',
          completedStages: Array.from(completed),
        },
        update: {
          completedStages: Array.from(completed),
          lastActiveAt: new Date(),
        },
      });
    }

    const allUnlocked = await prisma.unlockedHint.findMany({
      where: { userId, targetType: 'CHALLENGE', targetId: c.id },
    });
    const penaltyInfo = calculateHintPenalty(
      allUnlocked.map((u) => u.hintIndex),
      c.xpReward,
    );

    await audit(req, 'challenge.hint_unlock', c.id, { hintIndex: index, penaltyRate });

    res.json({
      unlocked: true,
      hintIndex: index,
      hintText: c.hints[index],
      penaltyRate,
      totalPenaltyRate: penaltyInfo.penaltyRate,
      penaltyXp: penaltyInfo.penaltyXp,
      potentialXp: penaltyInfo.netXp,
    });
  }),
);

const submitSchema = z.object({ flag: z.string().min(1).max(200) });

/** Kiritilgan matndan tekshiriladigan flag variantlarini hosil qiladi. */
export function flagCandidates(input: string): string[] {
  const given = input.trim().replace(/^["'`]+|["'`]+$/g, '').trim();
  const out = new Set<string>([given]);
  const m = given.match(/ca\{([^{}\s]+)\}/i);
  if (m) out.add(`CA{${m[1]}}`);
  else if (!/[{}\s]/.test(given)) out.add(`CA{${given}}`);
  return [...out];
}

challengesRouter.post(
  '/:id/submit',
  rateLimit('flag', 15, 60),
  ah(async (req, res) => {
    const { flag } = submitSchema.parse(req.body);
    const userId = req.user!.id;
    const c = await prisma.labChallenge.findUnique({ where: { id: req.params.id } });
    if (!c || c.status !== 'VERIFIED') throw new HttpError(404, 'Topshiriq topilmadi');

    const unlocked = await prisma.unlockedHint.findMany({
      where: { userId, targetType: 'CHALLENGE', targetId: c.id },
    });
    const attempts = await prisma.challengeSubmission.count({ where: { userId, challengeId: c.id } });

    // Talabalar flagni turli shaklda kiritadi: "CA{...}", faqat ichki qism, "ca{...}" yoki butun "isbot=CA{...}" qatori.
    const candidates = flagCandidates(flag);
    const correct =
      c.flagType === 'DYNAMIC'
        ? candidates.some((g) => safeEqual(g, dynamicFlag(userId, c.slug)))
        : !!c.flagHash && candidates.some((g) => safeEqual(hashFlag(g), c.flagHash!));

    await prisma.challengeSubmission.create({ data: { userId, challengeId: c.id, correct, ip: req.ip } });
    if (!correct) {
      return res.status(200).json({
        correct: false,
        message: "Flag noto'g'ri",
        feedback: getIncorrectFeedback(attempts, unlocked.length, c.hints.length),
      });
    }

    const { penaltyRate, penaltyXp, netXp } = calculateHintPenalty(
      unlocked.map((u) => u.hintIndex),
      c.xpReward,
    );

    const firstBlood = (await prisma.xPTransaction.count({ where: { source: 'CHALLENGE', refId: c.id } })) === 0;
    const reason =
      unlocked.length > 0
        ? `Yechildi: ${c.title} (${unlocked.length} maslahat, -${penaltyXp} XP jarima)`
        : `Yechildi: ${c.title}`;

    const result = await prisma.$transaction((tx) =>
      grantXp(tx, userId, netXp, 'CHALLENGE', c.id, reason),
    );

    if (!result.granted) {
      return res.json({
        correct: true,
        alreadySolved: true,
        xpAwarded: 0,
        message: 'Allaqachon yechilgan — XP qayta berilmaydi',
        learningFeedback: getCorrectFeedback(c),
      });
    }

    // Update LabProgress
    if (c.projectId) {
      const allChallenges = await prisma.labChallenge.findMany({
        where: { projectId: c.projectId, status: 'VERIFIED' },
        select: { id: true },
      });
      const solvedCount = await prisma.xPTransaction.count({
        where: { userId, source: 'CHALLENGE', refId: { in: allChallenges.map((ch) => ch.id) } },
      });

      const prog = await prisma.labProgress.findUnique({
        where: { userId_projectId: { userId, projectId: c.projectId } },
      });
      const completed = new Set(prog?.completedStages || ['INTRODUCTION']);
      completed.add('FLAG_SUBMISSION');
      const allDone = solvedCount >= allChallenges.length;
      if (allDone) {
        completed.add('COMPLETED');
      }

      await prisma.labProgress.upsert({
        where: { userId_projectId: { userId, projectId: c.projectId } },
        create: {
          userId,
          projectId: c.projectId,
          currentStage: allDone ? 'COMPLETED' : 'FLAG_SUBMISSION',
          completedStages: Array.from(completed),
        },
        update: {
          currentStage: allDone ? 'COMPLETED' : undefined,
          completedStages: Array.from(completed),
          lastActiveAt: new Date(),
        },
      });
    }

    let speedSolve = false;
    if (c.projectId) {
      const s = await prisma.labSession.findFirst({ where: { userId, projectId: c.projectId }, orderBy: { createdAt: 'desc' } });
      speedSolve = !!s && Date.now() - s.createdAt.getTime() < 5 * 60_000;
    }
    await audit(req, 'challenge.solve', c.id, { xp: netXp, baseXp: c.xpReward, penaltyXp, hintsUsed: unlocked.length });
    await afterXp(userId, result, reason);
    await checkAchievements(userId, { firstBloodChallengeId: firstBlood ? c.id : undefined, speedSolve });

    res.json({
      correct: true,
      xpAwarded: netXp,
      baseXp: c.xpReward,
      penaltyXp,
      hintsUsed: unlocked.length,
      xp: result.xp,
      level: result.level,
      leveledUp: result.leveledUp,
      firstBlood,
      learningFeedback: getCorrectFeedback(c),
    });
  }),
);

const createSchema = z.object({
  title: z.string().min(3).max(120),
  description: z.string().min(10).max(5000),
  category: z.string().min(2).max(60),
  difficulty,
  timeLimitMin: z.number().int().min(5).max(600).default(60),
  hints: z.array(z.string().max(500)).max(5).default([]),
  flag: z.string().min(4).max(200),
  projectId: z.string().nullable().optional(),
  status: z.enum(['DRAFT', 'VERIFIED', 'ARCHIVED']).default('DRAFT'),
  learningObjective: z.string().max(2000).optional(),
  remediation: z.string().max(5000).optional(),
});

challengesRouter.post(
  '/',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    const b = createSchema.parse(req.body);
    const slug = `${b.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${Date.now().toString(36)}`;
    const c = await prisma.labChallenge.create({
      data: {
        slug,
        title: b.title,
        description: b.description,
        category: b.category,
        difficulty: b.difficulty,
        xpReward: DIFFICULTY_XP[b.difficulty],
        timeLimitMin: b.timeLimitMin,
        hints: b.hints,
        flagType: 'STATIC',
        flagHash: hashFlag(b.flag),
        projectId: b.projectId ?? null,
        status: b.status,
        learningObjective: b.learningObjective,
        remediation: b.remediation,
        createdById: req.user!.id,
      },
    });
    await audit(req, 'challenge.create', c.id);
    const { flagHash: _f, ...rest } = c;
    res.status(201).json(rest);
  }),
);

challengesRouter.patch(
  '/:id',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    const b = createSchema.partial().parse(req.body);
    const existing = await prisma.labChallenge.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new HttpError(404, 'Topshiriq topilmadi');
    if (req.user!.role === 'MENTOR' && existing.createdById && existing.createdById !== req.user!.id && b.flag)
      throw new HttpError(403, "Bu flagni faqat muallif yoki admin o'zgartira oladi");
    if (b.flag && existing.flagType === 'DYNAMIC') throw new HttpError(400, 'Lab topshiriqlarida har bir talabaga alohida dinamik flag beriladi');
    const { flag, ...data } = b;
    const c = await prisma.labChallenge.update({
      where: { id: existing.id },
      data: { ...data, ...(b.difficulty ? { xpReward: DIFFICULTY_XP[b.difficulty] } : {}), ...(flag ? { flagHash: hashFlag(flag) } : {}) },
    });
    await audit(req, 'challenge.update', c.id, { fields: Object.keys(b) });
    const { flagHash: _f, ...rest } = c;
    res.json(rest);
  }),
);

challengesRouter.delete(
  '/:id',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    await prisma.labChallenge.update({ where: { id: req.params.id }, data: { status: 'ARCHIVED' } });
    await audit(req, 'challenge.archive', req.params.id);
    res.json({ ok: true });
  }),
);
