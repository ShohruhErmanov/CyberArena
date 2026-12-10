import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { rateLimit } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { labAccessUrl, resetLabSession, startLabSession, stopLabSession } from '../services/labs.js';
import { getToolsForLab } from '../lib/labTools.js';
import { HINT_PENALTY_CONFIG } from '../lib/game.js';

export const labsRouter = Router();
labsRouter.use(requireAuth);

export const LAB_STAGES = [
  {
    key: 'INTRODUCTION',
    title: 'Kirish',
    description: "Laboratoriya maqsadi, arxitekturasi va hujum yuzasi bilan tanishish",
  },
  {
    key: 'EXPLORATION',
    title: 'Muhitni kashf qilish',
    description: "Izolyatsiyalangan lab nusxasini ishga tushirish, yo'llar va so'rovlarni o'rganish",
  },
  {
    key: 'INVESTIGATION',
    title: 'Zaiflikni tekshirish',
    description: "Kiritish nuqtalarini sinash, zaif kodni tahlil qilish va kerak bo'lsa maslahatlardan foydalanish",
  },
  {
    key: 'EVIDENCE',
    title: "Dalillarni to'plash",
    description: "Topilgan zaiflikni skrinshot va tushuntirish bilan hujjatlashtirish",
  },
  {
    key: 'FLAG_SUBMISSION',
    title: 'Flagni topshirish',
    description: "Topilgan shaxsiy CA{...} flagini kiritish va server tasdig'ini olish",
  },
  {
    key: 'COMPLETED',
    title: 'Yakunlash',
    description: "Tuzatish choralari, xavfsiz kod va yakuniy tavsiyalar bilan tanishish",
  },
] as const;

export type LabStageKey = typeof LAB_STAGES[number]['key'];

async function solvedSet(userId: string) {
  const tx = await prisma.xPTransaction.findMany({ where: { userId, source: 'CHALLENGE' }, select: { refId: true } });
  return new Set(tx.map((t) => t.refId));
}

const publicSession = (s: { id: string; status: string; expiresAt: Date; createdAt: Date; projectId: string; driver: string }) => ({
  id: s.id,
  status: s.status,
  expiresAt: s.expiresAt,
  createdAt: s.createdAt,
  projectId: s.projectId,
  driver: s.driver,
});

labsRouter.get(
  '/',
  ah(async (req, res) => {
    const solved = await solvedSet(req.user!.id);
    const projects = await prisma.labProject.findMany({
      where: req.user!.role === 'STUDENT' ? { isActive: true } : {},
      include: { challenges: { where: { status: 'VERIFIED' }, select: { id: true, xpReward: true } } },
      orderBy: { createdAt: 'asc' },
    });
    res.json(
      projects.map(({ challenges, vulnerableCode: _v, secureCode: _s, remediationGuide: _r, ...p }) => ({
        ...p,
        challengeCount: challenges.length,
        solvedCount: challenges.filter((c) => solved.has(c.id)).length,
        totalXp: challenges.reduce((a, c) => a + c.xpReward, 0),
      })),
    );
  }),
);

labsRouter.get(
  '/sessions/active',
  ah(async (req, res) => {
    const s = await prisma.labSession.findFirst({
      where: { userId: req.user!.id, status: 'RUNNING', expiresAt: { gt: new Date() } },
      include: { project: { select: { slug: true, name: true } } },
    });
    res.json(s ? { ...publicSession(s), project: s.project } : null);
  }),
);

async function getOrCreateLabProgress(userId: string, projectId: string) {
  let p = await prisma.labProgress.findUnique({
    where: { userId_projectId: { userId, projectId } },
  });
  if (!p) {
    p = await prisma.labProgress.create({
      data: {
        userId,
        projectId,
        currentStage: 'INTRODUCTION',
        completedStages: ['INTRODUCTION'],
      },
    });
  }
  return p;
}

labsRouter.get(
  '/:slug',
  ah(async (req, res) => {
    const project = await prisma.labProject.findUnique({
      where: { slug: req.params.slug },
      include: { challenges: { where: { status: 'VERIFIED' }, orderBy: { xpReward: 'asc' } } },
    });
    if (!project || (!project.isActive && req.user!.role === 'STUDENT')) throw new HttpError(404, 'Lab topilmadi');
    const solved = await solvedSet(req.user!.id);
    const session = await prisma.labSession.findFirst({
      where: { userId: req.user!.id, projectId: project.id, status: 'RUNNING', expiresAt: { gt: new Date() } },
    });

    const isStaff = req.user!.role !== 'STUDENT';
    const unlockedLabHints = await prisma.unlockedHint.findMany({
      where: { userId: req.user!.id, targetType: 'LAB', targetId: project.id },
      orderBy: { hintIndex: 'asc' },
    });
    const unlockedMap = new Map(unlockedLabHints.map((u) => [u.hintIndex, u]));

    const labHints = project.hints.map((text, i) => {
      const u = unlockedMap.get(i);
      if (isStaff || u) {
        return { index: i, text, unlocked: true };
      }
      return {
        index: i,
        unlocked: false,
        penaltyRate: HINT_PENALTY_CONFIG.penaltyRates[i] || 0.15,
      };
    });

    const tools = getToolsForLab(project.slug);
    const progress = await getOrCreateLabProgress(req.user!.id, project.id);

    res.json({
      ...project,
      hints: labHints,
      tools,
      progress: {
        currentStage: progress.currentStage,
        completedStages: progress.completedStages,
      },
      challenges: project.challenges.map(({ flagHash: _f, ...c }) => ({ ...c, solved: solved.has(c.id) })),
      session: session ? publicSession(session) : null,
    });
  }),
);

labsRouter.get(
  '/:slug/tools',
  ah(async (req, res) => {
    const tools = getToolsForLab(req.params.slug);
    res.json(tools);
  }),
);

labsRouter.get(
  '/:slug/progress',
  ah(async (req, res) => {
    const project = await prisma.labProject.findUnique({
      where: { slug: req.params.slug },
      include: { challenges: { where: { status: 'VERIFIED' }, select: { id: true } } },
    });
    if (!project) throw new HttpError(404, 'Lab topilmadi');

    const progress = await getOrCreateLabProgress(req.user!.id, project.id);
    const solved = await solvedSet(req.user!.id);
    const solvedCount = project.challenges.filter((c) => solved.has(c.id)).length;
    const challengeIds = project.challenges.map((c) => c.id);

    const hintsUnlocked = await prisma.unlockedHint.count({
      where: {
        userId: req.user!.id,
        OR: [
          { targetType: 'LAB', targetId: project.id },
          { targetType: 'CHALLENGE', targetId: { in: challengeIds } },
        ],
      },
    });

    const evidenceCount = await prisma.labEvidence.count({
      where: { userId: req.user!.id, projectId: project.id },
    });

    const completedSet = new Set(progress.completedStages);
    if (solvedCount > 0) completedSet.add('FLAG_SUBMISSION');
    if (evidenceCount > 0) completedSet.add('EVIDENCE');
    if (solvedCount >= project.challenges.length && project.challenges.length > 0) {
      completedSet.add('COMPLETED');
    }

    const stagesWithState = LAB_STAGES.map((st) => ({
      ...st,
      completed: completedSet.has(st.key),
      isCurrent: progress.currentStage === st.key,
    }));

    res.json({
      currentStage: progress.currentStage,
      completedStages: Array.from(completedSet),
      stages: stagesWithState,
      solvedCount,
      totalChallenges: project.challenges.length,
      hintsUnlocked,
      evidenceCount,
      lastActiveAt: progress.lastActiveAt,
    });
  }),
);

labsRouter.post(
  '/:slug/progress/stage',
  ah(async (req, res) => {
    const schema = z.object({
      stage: z.enum(['INTRODUCTION', 'EXPLORATION', 'INVESTIGATION', 'EVIDENCE', 'FLAG_SUBMISSION', 'COMPLETED']),
    });
    const { stage } = schema.parse(req.body);

    const project = await prisma.labProject.findUnique({ where: { slug: req.params.slug } });
    if (!project) throw new HttpError(404, 'Lab topilmadi');

    const prog = await getOrCreateLabProgress(req.user!.id, project.id);
    const completed = new Set(prog.completedStages);

    const stageIdx = LAB_STAGES.findIndex((s) => s.key === stage);
    for (let i = 0; i <= stageIdx; i++) {
      completed.add(LAB_STAGES[i].key);
    }

    const updated = await prisma.labProgress.update({
      where: { id: prog.id },
      data: {
        currentStage: stage,
        completedStages: Array.from(completed),
        lastActiveAt: new Date(),
      },
    });

    res.json({
      currentStage: updated.currentStage,
      completedStages: updated.completedStages,
    });
  }),
);

labsRouter.post(
  '/:slug/hints/:index/unlock',
  rateLimit('hint-unlock', 30, 60),
  ah(async (req, res) => {
    const userId = req.user!.id;
    const index = parseInt(req.params.index, 10);
    if (isNaN(index) || index < 0) throw new HttpError(400, "Noto'g'ri maslahat indeksi");

    const lab = await prisma.labProject.findUnique({ where: { slug: req.params.slug } });
    if (!lab || (!lab.isActive && req.user!.role === 'STUDENT')) throw new HttpError(404, 'Lab topilmadi');

    if (index >= lab.hints.length) throw new HttpError(400, "Mavjud bo'lmagan maslahat");

    if (index > 0) {
      const prev = await prisma.unlockedHint.findUnique({
        where: {
          userId_targetType_targetId_hintIndex: {
            userId,
            targetType: 'LAB',
            targetId: lab.id,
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
          targetType: 'LAB',
          targetId: lab.id,
          hintIndex: index,
        },
      },
      create: {
        userId,
        targetType: 'LAB',
        targetId: lab.id,
        hintIndex: index,
        penaltyRate,
      },
      update: {},
    });

    const prog = await prisma.labProgress.findUnique({
      where: { userId_projectId: { userId, projectId: lab.id } },
    });
    const completed = new Set(prog?.completedStages || ['INTRODUCTION']);
    completed.add('INVESTIGATION');
    await prisma.labProgress.upsert({
      where: { userId_projectId: { userId, projectId: lab.id } },
      create: {
        userId,
        projectId: lab.id,
        currentStage: 'INVESTIGATION',
        completedStages: Array.from(completed),
      },
      update: {
        completedStages: Array.from(completed),
        lastActiveAt: new Date(),
      },
    });

    await audit(req, 'lab.hint_unlock', lab.id, { hintIndex: index });

    res.json({
      unlocked: true,
      hintIndex: index,
      hintText: lab.hints[index],
      penaltyRate,
    });
  }),
);

labsRouter.post(
  '/:slug/sessions',
  rateLimit('lab-start', 10, 600),
  ah(async (req, res) => {
    const s = await startLabSession(req.user!.id, req.params.slug);
    const p = await prisma.labProject.findUnique({ where: { slug: req.params.slug } });
    if (p) {
      const prog = await prisma.labProgress.findUnique({
        where: { userId_projectId: { userId: req.user!.id, projectId: p.id } },
      });
      const completed = new Set(prog?.completedStages || ['INTRODUCTION']);
      completed.add('INTRODUCTION');
      completed.add('EXPLORATION');
      await prisma.labProgress.upsert({
        where: { userId_projectId: { userId: req.user!.id, projectId: p.id } },
        create: {
          userId: req.user!.id,
          projectId: p.id,
          currentStage: 'EXPLORATION',
          completedStages: Array.from(completed),
        },
        update: {
          currentStage: prog?.currentStage === 'INTRODUCTION' ? 'EXPLORATION' : prog?.currentStage,
          completedStages: Array.from(completed),
          lastActiveAt: new Date(),
        },
      });
    }
    await audit(req, 'lab.start', s.id, { lab: req.params.slug });
    res.status(201).json({ session: publicSession(s), accessUrl: labAccessUrl(s.id, req.user!.id, req.hostname) });
  }),
);

async function ownSession(userId: string, id: string) {
  const s = await prisma.labSession.findFirst({ where: { id, userId, status: 'RUNNING' } });
  if (!s) throw new HttpError(404, 'Sessiya topilmadi');
  return s;
}

labsRouter.post(
  '/sessions/:id/access',
  ah(async (req, res) => {
    const s = await ownSession(req.user!.id, req.params.id);
    res.json({ accessUrl: labAccessUrl(s.id, req.user!.id, req.hostname) });
  }),
);

labsRouter.post(
  '/sessions/:id/reset',
  rateLimit('lab-start', 10, 600),
  ah(async (req, res) => {
    const s = await resetLabSession(req.user!.id, req.params.id);
    await audit(req, 'lab.reset', s.id);
    res.json({ session: publicSession(s), accessUrl: labAccessUrl(s.id, req.user!.id, req.hostname) });
  }),
);

labsRouter.delete(
  '/sessions/:id',
  ah(async (req, res) => {
    await ownSession(req.user!.id, req.params.id);
    await stopLabSession(req.params.id);
    await audit(req, 'lab.stop', req.params.id);
    res.json({ ok: true });
  }),
);
