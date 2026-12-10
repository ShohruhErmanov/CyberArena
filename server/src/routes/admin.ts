import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah } from '../lib/http.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { stopLabSession } from '../services/labs.js';

export const adminRouter = Router();
adminRouter.use(requireAuth);

adminRouter.get(
  '/analytics',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (_req, res) => {
    const since = new Date(Date.now() - 13 * 86400_000);
    since.setHours(0, 0, 0, 0);
    const [roles, subs, solvesTx, reportStatus, activeLabs, challenges, sessions14, xpTotal, bountyTotal] = await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      prisma.challengeSubmission.groupBy({ by: ['correct'], _count: { _all: true } }),
      prisma.xPTransaction.findMany({ where: { source: 'CHALLENGE', createdAt: { gte: since } }, select: { createdAt: true } }),
      prisma.bugReport.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.labSession.count({ where: { status: 'RUNNING', expiresAt: { gt: new Date() } } }),
      prisma.labChallenge.findMany({
        where: { status: 'VERIFIED' },
        select: { id: true, title: true, category: true, difficulty: true, _count: { select: { submissions: true } } },
      }),
      prisma.labSession.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
      prisma.studentProfile.aggregate({ _sum: { xp: true } }),
      prisma.studentProfile.aggregate({ _sum: { bountyPoints: true } }),
    ]);
    const solvedCounts = await prisma.xPTransaction.groupBy({ by: ['refId'], where: { source: 'CHALLENGE' }, _count: { _all: true } });
    const daily = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(since.getTime() + i * 86400_000).toISOString().slice(0, 10);
      return {
        day: d.slice(5),
        solves: solvesTx.filter((s) => s.createdAt.toISOString().slice(0, 10) === d).length,
        labs: sessions14.filter((s) => s.createdAt.toISOString().slice(0, 10) === d).length,
      };
    });
    const byCategory = new Map<string, number>();
    for (const c of challenges) byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + (solvedCounts.find((s) => s.refId === c.id)?._count._all ?? 0));
    res.json({
      users: Object.fromEntries(roles.map((r) => [r.role, r._count._all])),
      submissions: { correct: subs.find((s) => s.correct)?._count._all ?? 0, incorrect: subs.find((s) => !s.correct)?._count._all ?? 0 },
      reports: Object.fromEntries(reportStatus.map((r) => [r.status, r._count._all])),
      activeLabs,
      totalXp: xpTotal._sum.xp ?? 0,
      totalBounty: bountyTotal._sum.bountyPoints ?? 0,
      daily,
      categories: [...byCategory.entries()].map(([category, solves]) => ({ category, solves })),
      challenges: challenges
        .map((c) => ({ id: c.id, title: c.title, difficulty: c.difficulty, attempts: c._count.submissions, solves: solvedCounts.find((s) => s.refId === c.id)?._count._all ?? 0 }))
        .sort((a, b) => b.attempts - a.attempts),
    });
  }),
);

const admin = requireRole('ADMIN');

adminRouter.patch(
  '/labs/:id',
  admin,
  ah(async (req, res) => {
    const b = z.object({ isActive: z.boolean().optional(), description: z.string().max(5000).optional(), difficulty: z.enum(['BEGINNER', 'EASY', 'MEDIUM', 'HARD', 'EXPERT', 'ELITE']).optional() }).parse(req.body);
    const p = await prisma.labProject.update({ where: { id: req.params.id }, data: b });
    if (b.isActive === false) {
      const running = await prisma.labSession.findMany({ where: { projectId: p.id, status: 'RUNNING' } });
      for (const s of running) await stopLabSession(s.id);
    }
    await audit(req, 'admin.lab_update', p.id, b);
    res.json(p);
  }),
);

adminRouter.get(
  '/lab-sessions',
  admin,
  ah(async (_req, res) => {
    res.json(
      await prisma.labSession.findMany({
        include: { user: { select: { username: true } }, project: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }),
);

adminRouter.delete(
  '/lab-sessions/:id',
  admin,
  ah(async (req, res) => {
    await stopLabSession(req.params.id);
    await audit(req, 'admin.lab_session_stop', req.params.id);
    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/rewards',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (_req, res) => {
    const [bounty, xp] = await Promise.all([
      prisma.bugReward.findMany({
        include: { user: { select: { username: true } }, report: { select: { title: true, severity: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.xPTransaction.findMany({ include: { user: { select: { username: true } } }, orderBy: { createdAt: 'desc' }, take: 200 }),
    ]);
    res.json({ bounty, xp });
  }),
);
