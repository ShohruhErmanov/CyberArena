import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { rateLimit, cacheDelPrefix } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { BONUS_XP, SEVERITY_POINTS } from '../lib/game.js';
import { afterXp, checkAchievements, grantXp, notify, type XpResult } from '../services/rewards.js';
import { emitAll } from '../lib/realtime.js';
import { SIMULATED_LABS } from '../labsData.js';

export const bountyRouter = Router();
bountyRouter.use(requireAuth);

const severity = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATIONAL']);
const reportSchema = z.object({
  title: z.string().min(5).max(150),
  labProjectId: z.string().min(1),
  category: z.string().min(2).max(60),
  severity,
  explanation: z.string().min(20).max(10000),
  impact: z.string().min(10).max(5000),
  evidence: z.string().min(10).max(10000),
  remediation: z.string().min(10).max(5000),
  component: z.string().trim().min(3).max(150).optional(),
  rootCause: z.string().trim().min(10).max(3000).optional(),
});

const normTitle = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const fingerprint = (lab: string, cat: string, title: string) =>
  crypto.createHash('sha256').update(`${lab}|${cat.toLowerCase()}|${normTitle(title)}`).digest('hex');

const include = {
  reporter: { select: { id: true, username: true, avatar: true } },
  reviewer: { select: { id: true, username: true } },
  labProject: { select: { id: true, slug: true, name: true } },
  reward: true,
} as const;

bountyRouter.post(
  '/reports',
  requireRole('STUDENT'),
  rateLimit('bounty', 10, 3600),
  ah(async (req, res) => {
    const b = reportSchema.parse(req.body);
    const lab = await prisma.labProject.findUnique({ where: { id: b.labProjectId } });
    if (!lab) throw new HttpError(400, "Noma'lum lab");
    // VulnSQL hisobotlarida ta'sirlangan komponent va asosiy sabab majburiy.
    if (SIMULATED_LABS.has(lab.slug) && (!b.component || !b.rootCause))
      throw new HttpError(400, "VulnSQL hisobotida «Ta'sirlangan komponent» va «Asosiy sabab» maydonlari majburiy");
    const fp = fingerprint(lab.id, b.category, b.title);
    const dup = await prisma.bugReport.findUnique({ where: { reporterId_fingerprint: { reporterId: req.user!.id, fingerprint: fp } } });
    if (dup) throw new HttpError(409, 'Siz bu hisobotni allaqachon yuborgansiz');
    const r = await prisma.bugReport.create({ data: { ...b, reporterId: req.user!.id, fingerprint: fp }, include });
    await audit(req, 'bounty.submit', r.id, { severity: b.severity });
    emitAll('bounty:new', { id: r.id });
    res.status(201).json(r);
  }),
);

bountyRouter.get(
  '/reports/mine',
  ah(async (req, res) => {
    res.json(await prisma.bugReport.findMany({ where: { reporterId: req.user!.id }, include, orderBy: { createdAt: 'desc' } }));
  }),
);

bountyRouter.get(
  '/reports',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const list = await prisma.bugReport.findMany({
      where: status ? { status: status as never } : {},
      include,
      orderBy: { createdAt: 'desc' },
    });
    // Flag likely duplicates of reports already accepted from other students.
    const accepted = await prisma.bugReport.findMany({ where: { status: { in: ['APPROVED', 'REWARDED'] } }, select: { id: true, fingerprint: true } });
    res.json(list.map((r) => ({ ...r, possibleDuplicate: accepted.some((a) => a.fingerprint === r.fingerprint && a.id !== r.id) })));
  }),
);

bountyRouter.get(
  '/reports/:id',
  ah(async (req, res) => {
    const r = await prisma.bugReport.findUnique({ where: { id: req.params.id }, include });
    if (!r || (req.user!.role === 'STUDENT' && r.reporterId !== req.user!.id)) throw new HttpError(404, 'Hisobot topilmadi');
    res.json(r);
  }),
);

bountyRouter.post(
  '/reports/:id/review',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    const n = await prisma.bugReport.updateMany({
      where: { id: req.params.id, status: 'SUBMITTED' },
      data: { status: 'REVIEWING', reviewerId: req.user!.id },
    });
    if (!n.count) throw new HttpError(409, "Hisobot «Yuborildi» holatida emas");
    const r = await prisma.bugReport.findUniqueOrThrow({ where: { id: req.params.id }, include });
    await notify(r.reporterId, 'BOUNTY', "Hisobot ko'rib chiqilmoqda", `«${r.title}» hisobotini ${req.user!.username} ko'rib chiqmoqda.`);
    await audit(req, 'bounty.review', r.id);
    res.json(r);
  }),
);

const decisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  note: z.string().max(3000).optional(),
  severity: severity.optional(),
  goodExplanation: z.boolean().default(false),
  correctImpact: z.boolean().default(false),
  goodRemediation: z.boolean().default(false),
  reward: z.boolean().default(true),
});

async function issueReward(reportId: string, approverId: string) {
  return prisma.$transaction(async (tx) => {
    // Status guard makes the transition atomic: only one request can move APPROVED -> REWARDED.
    const moved = await tx.bugReport.updateMany({ where: { id: reportId, status: 'APPROVED' }, data: { status: 'REWARDED' } });
    if (!moved.count) throw new HttpError(409, 'Hisobot tasdiqlangan va hali mukofotlanmagan bo\'lishi kerak');
    const r = await tx.bugReport.findUniqueOrThrow({ where: { id: reportId } });
    const points = SEVERITY_POINTS[r.severity];
    const bonus = (r.goodExplanation ? BONUS_XP.explanation : 0) + (r.correctImpact ? BONUS_XP.impact : 0) + (r.goodRemediation ? BONUS_XP.remediation : 0);
    await tx.bugReward.create({ data: { reportId, userId: r.reporterId, bountyPoints: points, bonusXp: bonus, approvedById: approverId } });
    await tx.studentProfile.upsert({
      where: { userId: r.reporterId },
      create: { userId: r.reporterId, bountyPoints: points },
      update: { bountyPoints: { increment: points } },
    });
    let xp: XpResult | null = null;
    if (bonus > 0) xp = await grantXp(tx, r.reporterId, bonus, 'BUG_BOUNTY', reportId, `Hisobot sifati uchun bonus: ${r.title}`);
    return { report: r, points, bonus, xp };
  });
}

async function afterReward(out: Awaited<ReturnType<typeof issueReward>>) {
  const { report, points, bonus, xp } = out;
  await cacheDelPrefix('lb:');
  emitAll('leaderboard:changed', {});
  await notify(report.reporterId, 'BOUNTY', 'Bounty mukofoti berildi', `«${report.title}» uchun ${points} Bounty ball${bonus ? ` va +${bonus} XP` : ''} berildi.`);
  if (xp) await afterXp(report.reporterId, xp, 'Bug bounty bonusi');
  else await checkAchievements(report.reporterId);
}

bountyRouter.post(
  '/reports/:id/decision',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    const b = decisionSchema.parse(req.body);
    const id = req.params.id;
    const n = await prisma.bugReport.updateMany({
      where: { id, status: { in: ['SUBMITTED', 'REVIEWING'] } },
      data: {
        status: b.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        reviewerId: req.user!.id,
        reviewNote: b.note,
        reviewedAt: new Date(),
        ...(b.severity ? { severity: b.severity } : {}),
        goodExplanation: b.decision === 'APPROVE' && b.goodExplanation,
        correctImpact: b.decision === 'APPROVE' && b.correctImpact,
        goodRemediation: b.decision === 'APPROVE' && b.goodRemediation,
      },
    });
    if (!n.count) throw new HttpError(409, "Hisobot bo'yicha qaror allaqachon qabul qilingan");
    await audit(req, `bounty.${b.decision.toLowerCase()}`, id, { severity: b.severity });
    const r = await prisma.bugReport.findUniqueOrThrow({ where: { id } });
    if (b.decision === 'REJECT') {
      await notify(r.reporterId, 'BOUNTY', 'Hisobot rad etildi', `«${r.title}» rad etildi.${b.note ? ` Izoh: ${b.note}` : ''}`);
    } else if (b.reward) {
      await afterReward(await issueReward(id, req.user!.id));
      await audit(req, 'bounty.reward', id);
    } else {
      await notify(r.reporterId, 'BOUNTY', 'Hisobot tasdiqlandi', `«${r.title}» tasdiqlandi. Mukofot kutilmoqda.`);
      await checkAchievements(r.reporterId);
    }
    res.json(await prisma.bugReport.findUniqueOrThrow({ where: { id }, include }));
  }),
);

bountyRouter.post(
  '/reports/:id/reward',
  requireRole('MENTOR', 'ADMIN'),
  ah(async (req, res) => {
    await afterReward(await issueReward(req.params.id, req.user!.id));
    await audit(req, 'bounty.reward', req.params.id);
    res.json(await prisma.bugReport.findUniqueOrThrow({ where: { id: req.params.id }, include }));
  }),
);
