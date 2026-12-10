// Missiya kampaniyalari API: talaba oqimi (/api/missions) va mentor/admin boshqaruvi (/api/missions/manage).
// Barcha qulf, tekshiruv va mukofotlar serverda; javob kalitlari hech qachon talabaga yuborilmaydi.
import { Router, type Request } from 'express';
import { z } from 'zod';
import { Prisma, type Mission, type MissionCampaign } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { rateLimit } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { afterXp, checkAchievements, grantXp, notify } from '../services/rewards.js';
import { answerSchemas, describeAnswer, evaluate, netXp, publicStages, type CaseItem, type Evaluation } from '../missions/engine.js';
import { activeTerminal, startTerminal, stopUserTerminals, terminalBackend, TERMINAL_SCENARIOS } from '../missions/terminal.js';
import { discoveriesSchema, hintsSchema, stagesSchema, type Discovery, type Stage, type Task } from '../missions/types.js';

export const missionsRouter = Router();
missionsRouter.use(requireAuth);

const stagesOf = (m: Mission) => m.stages as unknown as Stage[];
const tasksOf = (m: Mission) => stagesOf(m).flatMap((s) => s.tasks);
const hintsOf = (m: Mission) => m.hints as unknown as string[];
const discOf = (m: Mission) => m.discoveries as unknown as Discovery[];
const solvedOf = (p?: { solvedTasks: Prisma.JsonValue } | null) => new Set(((p?.solvedTasks as string[] | undefined) ?? []).map(String));

async function publishedCampaign(where: Prisma.MissionCampaignWhereInput) {
  return prisma.missionCampaign.findFirst({ where: { ...where, status: 'PUBLISHED' }, include: { missions: { where: { status: { not: 'ARCHIVED' } }, orderBy: { order: 'asc' } } } });
}

type CampaignWithMissions = MissionCampaign & { missions: Mission[] };

function prereqOf(c: CampaignWithMissions, m: Mission) {
  if (m.prerequisiteId) return m.prerequisiteId;
  const idx = c.missions.findIndex((x) => x.id === m.id);
  return idx > 0 ? c.missions[idx - 1].id : null;
}

async function campaignState(userId: string, c: CampaignWithMissions) {
  const progress = await prisma.missionProgress.findMany({ where: { userId, missionId: { in: c.missions.map((m) => m.id) } } });
  const byMission = new Map(progress.map((p) => [p.missionId, p]));
  const completed = new Set(progress.filter((p) => p.status === 'COMPLETED').map((p) => p.missionId));
  const missions = c.missions.map((m) => {
    const p = byMission.get(m.id);
    const pre = prereqOf(c, m);
    const state = completed.has(m.id) ? 'completed' : pre && !completed.has(pre) ? 'locked' : p ? 'active' : 'available';
    return { m, p, state: state as 'completed' | 'locked' | 'active' | 'available' };
  });
  const caseFile: CaseItem[] = missions
    .filter((x) => x.state === 'completed')
    .flatMap((x) => discOf(x.m).map((d) => ({ ...d, missionOrder: x.m.order, missionTitle: x.m.title })));
  return { missions, caseFile, progress };
}

async function deadlineFor(userId: string, campaignId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { groupId: true } });
  if (!u?.groupId) return null;
  const a = await prisma.missionAssignment.findUnique({ where: { campaignId_groupId: { campaignId, groupId: u.groupId } } });
  return a ? { deadline: a.deadline, assignedAt: a.createdAt } : null;
}

// ---------------------------------------------------------------------------
// Talaba oqimi
// ---------------------------------------------------------------------------
missionsRouter.get(
  '/campaigns',
  ah(async (req, res) => {
    const list = await prisma.missionCampaign.findMany({ where: { status: 'PUBLISHED' }, include: { missions: { where: { status: { not: 'ARCHIVED' } }, orderBy: { order: 'asc' } } }, orderBy: { createdAt: 'asc' } });
    const out = [];
    for (const c of list) {
      const st = await campaignState(req.user!.id, c);
      const done = st.missions.filter((x) => x.state === 'completed').length;
      out.push({
        id: c.id, slug: c.slug, title: c.title, tagline: c.tagline, missionsTotal: c.missions.length, missionsCompleted: done,
        xpTotal: c.missions.reduce((s, m) => s + m.xpReward, 0), xpEarned: st.progress.reduce((s, p) => s + p.xpAwarded, 0),
        assignment: await deadlineFor(req.user!.id, c.id),
      });
    }
    res.json(out);
  }),
);

missionsRouter.get(
  '/campaigns/:slug',
  ah(async (req, res) => {
    const c = await publishedCampaign({ slug: req.params.slug });
    if (!c) throw new HttpError(404, 'Kampaniya topilmadi');
    const userId = req.user!.id;
    const st = await campaignState(userId, c);
    const ids = c.missions.map((m) => m.id);
    const [subs, report, badge] = await Promise.all([
      prisma.missionSubmission.groupBy({ by: ['correct'], where: { userId, missionId: { in: ids } }, _count: true }),
      prisma.missionReport.findFirst({ where: { userId, missionId: { in: ids } }, select: { status: true, totalScore: true, mentorScore: true, feedback: true, submittedAt: true } }),
      c.badgeKey ? prisma.userAchievement.findFirst({ where: { userId, achievement: { key: c.badgeKey } }, include: { achievement: true } }) : null,
    ]);
    const total = subs.reduce((s, g) => s + g._count, 0);
    const right = subs.find((g) => g.correct)?._count ?? 0;
    const done = st.missions.filter((x) => x.state === 'completed').length;
    const current = st.missions.find((x) => x.state === 'active' || x.state === 'available');
    res.json({
      campaign: { id: c.id, slug: c.slug, title: c.title, tagline: c.tagline, story: c.story, badgeKey: c.badgeKey },
      missions: st.missions.map(({ m, p, state }) => ({
        id: m.id, order: m.order, title: m.title, difficulty: m.difficulty, category: m.category, estimatedMin: m.estimatedMin, xpReward: m.xpReward,
        story: m.story, objectives: m.objectives, state, hintsUsed: p?.hintsUsed ?? 0, xpAwarded: p?.xpAwarded ?? 0, completedAt: p?.completedAt ?? null,
        stagesTotal: stagesOf(m).length, tasksTotal: tasksOf(m).length, tasksSolved: solvedOf(p).size,
      })),
      caseFile: st.caseFile,
      stats: {
        completion: c.missions.length ? Math.round((done / c.missions.length) * 100) : 0,
        missionsCompleted: done,
        missionsTotal: c.missions.length,
        currentMissionId: current?.m.id ?? null,
        xpEarned: st.progress.reduce((s, p) => s + p.xpAwarded, 0),
        xpTotal: c.missions.reduce((s, m) => s + m.xpReward, 0),
        hintsUsed: st.progress.reduce((s, p) => s + p.hintsUsed, 0),
        successRate: total ? Math.round((right / total) * 100) : null,
        attempts: total,
        report,
        badge: badge ? { name: badge.achievement.name, unlockedAt: badge.unlockedAt } : null,
        completed: c.missions.length > 0 && done === c.missions.length,
      },
      assignment: await deadlineFor(userId, c.id),
    });
  }),
);

/** Missiyani topadi va qulfni serverda tekshiradi. */
async function accessibleMission(req: Request) {
  const m = await prisma.mission.findUnique({ where: { id: req.params.id } });
  if (!m || m.status === 'ARCHIVED') throw new HttpError(404, 'Missiya topilmadi');
  const c = await publishedCampaign({ id: m.campaignId });
  if (!c) throw new HttpError(404, 'Missiya topilmadi');
  const st = await campaignState(req.user!.id, c);
  const me = st.missions.find((x) => x.m.id === m.id)!;
  if (me.state === 'locked') throw new HttpError(403, 'Bu missiya qulflangan: avval oldingi missiyani yakunlang');
  return { m, c, st, me };
}

function missionView(m: Mission, p: { solvedTasks: Prisma.JsonValue; hintsUsed: number; status: string; xpAwarded: number; completedAt: Date | null } | null, caseFile: CaseItem[]) {
  const hints = hintsOf(m);
  const used = p?.hintsUsed ?? 0;
  return {
    id: m.id, order: m.order, title: m.title, difficulty: m.difficulty, category: m.category, estimatedMin: m.estimatedMin, story: m.story, briefing: m.briefing,
    objectives: m.objectives, xpReward: m.xpReward, hintPenaltyPct: m.hintPenaltyPct,
    stages: publicStages(stagesOf(m), caseFile, solvedOf(p)),
    hints: { total: hints.length, unlocked: hints.slice(0, used) },
    potentialXp: netXp(m.xpReward, used, m.hintPenaltyPct),
    discoveries: p?.status === 'COMPLETED' ? discOf(m) : [],
    progress: p ? { status: p.status, hintsUsed: used, xpAwarded: p.xpAwarded, completedAt: p.completedAt } : null,
  };
}

missionsRouter.get(
  '/missions/:id',
  ah(async (req, res) => {
    const { m, c, st, me } = await accessibleMission(req);
    // Davom ettirish: birinchi ochilishda progress yaratiladi, keyin saqlangan holat qaytariladi.
    const p = me.p ?? (await prisma.missionProgress.upsert({ where: { userId_missionId: { userId: req.user!.id, missionId: m.id } }, create: { userId: req.user!.id, missionId: m.id }, update: {} }));
    const prior = st.caseFile.filter((x) => x.missionOrder < m.order);
    const idx = c.missions.findIndex((x) => x.id === m.id);
    const report = await prisma.missionReport.findUnique({ where: { userId_missionId: { userId: req.user!.id, missionId: m.id } } });
    const term = m.terminalScenario ? await activeTerminal(req.user!.id, m.id) : null;
    res.json({
      mission: missionView(m, p, prior),
      terminal: m.terminalScenario ? { enabled: terminalBackend().enabled, session: term ? { expiresAt: term.expiresAt } : null } : null,
      campaign: { slug: c.slug, title: c.title, total: c.missions.length },
      caseFile: prior,
      next: c.missions[idx + 1] ? { id: c.missions[idx + 1].id, title: c.missions[idx + 1].title } : null,
      report: report ? { status: report.status, totalScore: report.totalScore, autoScore: report.autoScore, mentorScore: report.mentorScore, feedback: report.feedback, content: report.content } : null,
    });
  }),
);

missionsRouter.post(
  '/missions/:id/terminal',
  rateLimit('mission-terminal', 10, 60),
  ah(async (req, res) => {
    const { m } = await accessibleMission(req);
    if (!m.terminalScenario) throw new HttpError(400, "Bu missiyada terminal yo'q");
    if (!terminalBackend().enabled) throw new HttpError(503, 'Terminal muhiti hozir mavjud emas (Docker rejimida ishlaydi)');
    const cur = await activeTerminal(req.user!.id, m.id);
    if (cur && !req.body?.reset) return res.json({ expiresAt: cur.expiresAt, resumed: true });
    try {
      const s = await startTerminal(req.user!.id, m.id, m.terminalScenario);
      await audit(req, 'mission.terminal_start', m.id, { reset: !!req.body?.reset });
      res.status(201).json({ expiresAt: s.expiresAt, resumed: false });
    } catch (e) {
      throw new HttpError(503, (e as { status?: number }).status === 503 ? "Hozir juda ko'p terminal ochiq, birozdan keyin urinib ko'ring" : "Terminalni ishga tushirib bo'lmadi");
    }
  }),
);

missionsRouter.delete(
  '/missions/:id/terminal',
  ah(async (req, res) => {
    await stopUserTerminals(req.user!.id, req.params.id);
    res.json({ ok: true });
  }),
);

missionsRouter.post(
  '/missions/:id/hints/:index/unlock',
  rateLimit('mission-hint', 30, 60),
  ah(async (req, res) => {
    const { m, me } = await accessibleMission(req);
    const index = Number(req.params.index);
    const hints = hintsOf(m);
    if (!Number.isInteger(index) || index < 0 || index >= hints.length) throw new HttpError(400, "Noto'g'ri maslahat");
    const p = me.p ?? (await prisma.missionProgress.create({ data: { userId: req.user!.id, missionId: m.id } }));
    if (index > p.hintsUsed) throw new HttpError(400, 'Maslahatlar ketma-ket ochiladi');
    let hintsUsed = p.hintsUsed;
    if (index === p.hintsUsed && p.status !== 'COMPLETED') {
      // Shartli yangilash: parallel so'rovlar jarimani ikki marta qo'llamaydi.
      const r = await prisma.missionProgress.updateMany({ where: { id: p.id, hintsUsed: index }, data: { hintsUsed: index + 1 } });
      if (r.count) hintsUsed = index + 1;
    }
    res.json({ index, hint: hints[index], hintsUsed, potentialXp: netXp(m.xpReward, hintsUsed, m.hintPenaltyPct) });
  }),
);

missionsRouter.post(
  '/missions/:id/tasks/:taskKey/submit',
  rateLimit('mission-submit', 40, 60),
  ah(async (req, res) => {
    const { m, c, st, me } = await accessibleMission(req);
    const userId = req.user!.id;
    const stages = stagesOf(m);
    const stageIdx = stages.findIndex((s) => s.tasks.some((t) => t.key === req.params.taskKey));
    if (stageIdx < 0) throw new HttpError(404, 'Vazifa topilmadi');
    const task = stages[stageIdx].tasks.find((t) => t.key === req.params.taskKey)! as Task;
    let p = me.p ?? (await prisma.missionProgress.upsert({ where: { userId_missionId: { userId, missionId: m.id } }, create: { userId, missionId: m.id }, update: {} }));
    const solved = solvedOf(p);
    if (solved.has(task.key)) return res.json({ correct: true, alreadySolved: true, feedback: 'Bu vazifa allaqachon bajarilgan.', explanation: task.explanation });
    const firstOpen = stages.findIndex((s) => !s.tasks.every((t) => solved.has(t.key)));
    if (stageIdx > firstOpen) throw new HttpError(403, 'Avval oldingi bosqichni yakunlang');

    if (task.type === 'report') {
      const existing = await prisma.missionReport.findUnique({ where: { userId_missionId: { userId, missionId: m.id } } });
      if (existing?.status === 'REVIEWED') throw new HttpError(409, "Hisobot mentor tomonidan ko'rib chiqilgan");
    }
    let ev: Evaluation;
    if (task.type === 'terminal') {
      const { value } = answerSchemas.terminal.parse(req.body?.answer ?? {});
      if (task.input && !value.trim()) throw new HttpError(400, 'Javobni kiriting');
      const term = await activeTerminal(userId, m.id);
      if (!term) throw new HttpError(409, 'Avval terminalni ishga tushiring');
      const r = await terminalBackend().check(term.id, task.key, value).catch(() => { throw new HttpError(502, "Terminal javob bermadi, qayta urinib ko'ring"); });
      ev = { correct: r.ok, feedback: r.message || (r.ok ? "To'g'ri!" : "Hali to'g'ri emas"), stored: value.slice(0, 120) };
    } else ev = evaluate(task, req.body?.answer);
    await prisma.missionSubmission.create({ data: { userId, missionId: m.id, taskKey: task.key, answer: ev.stored as Prisma.InputJsonValue, correct: ev.correct } });
    if (ev.report) {
      const data = { content: ev.report.content as unknown as Prisma.InputJsonValue, autoScore: ev.report.criteria as unknown as Prisma.InputJsonValue, totalScore: ev.report.total, submittedAt: new Date(), status: 'SUBMITTED' };
      await prisma.missionReport.upsert({ where: { userId_missionId: { userId, missionId: m.id } }, create: { userId, missionId: m.id, ...data }, update: data });
    }
    p = await prisma.missionProgress.update({
      where: { id: p.id },
      data: { attempts: { increment: 1 }, ...(ev.correct ? { solvedTasks: [...solved, task.key] } : { wrong: { increment: 1 } }) },
    });
    const nowSolved = solvedOf(p);
    const stageCompleted = ev.correct && stages[stageIdx].tasks.every((t) => nowSolved.has(t.key));
    const allDone = tasksOf(m).every((t) => nowSolved.has(t.key));

    let xpAwarded = 0;
    let missionCompleted = false;
    if (allDone && p.status !== 'COMPLETED') {
      const amount = netXp(m.xpReward, p.hintsUsed, m.hintPenaltyPct);
      const reason = `Missiya: ${m.title}`;
      const result = await prisma.$transaction(async (tx) => {
        // Faqat ACTIVE holatdan bir marta o'tadi; XP grantXp ning noyob kaliti bilan ham himoyalangan.
        const flip = await tx.missionProgress.updateMany({ where: { id: p.id, status: 'ACTIVE' }, data: { status: 'COMPLETED', completedAt: new Date(), xpAwarded: amount } });
        if (!flip.count) return null;
        return grantXp(tx, userId, amount, 'MISSION', m.id, reason);
      });
      if (result) {
        missionCompleted = true;
        xpAwarded = result.granted ? amount : 0;
        await afterXp(userId, result, reason);
        if (!result.granted) await checkAchievements(userId);
        await notify(userId, 'MISSION', `Missiya yakunlandi: ${m.title}`, `+${xpAwarded} XP. Yangi topilmalar dosyengizga qo'shildi.`);
        await audit(req, 'mission.completed', m.id, { xp: xpAwarded, hints: p.hintsUsed });
        if (m.terminalScenario) await stopUserTerminals(userId, m.id);
      }
    }
    const idx = c.missions.findIndex((x) => x.id === m.id);
    const campaignCompleted = missionCompleted && st.missions.filter((x) => x.state === 'completed').length + 1 === c.missions.length;
    res.json({
      correct: ev.correct,
      feedback: ev.feedback,
      explanation: ev.correct ? task.explanation : null,
      report: ev.report ? { criteria: ev.report.criteria, total: ev.report.total, passed: ev.report.passed } : null,
      stageCompleted,
      missionCompleted,
      xpAwarded,
      discoveries: missionCompleted ? discOf(m) : [],
      next: missionCompleted && c.missions[idx + 1] ? { id: c.missions[idx + 1].id, title: c.missions[idx + 1].title } : null,
      campaignCompleted,
    });
  }),
);

// ---------------------------------------------------------------------------
// Mentor / admin boshqaruvi
// ---------------------------------------------------------------------------
const manage = Router();
manage.use(requireRole('MENTOR', 'ADMIN'));
missionsRouter.use('/manage', manage);

const isAdmin = (req: Request) => req.user!.role === 'ADMIN';

async function managedCampaign(req: Request, id: string) {
  const c = await prisma.missionCampaign.findUnique({ where: { id }, include: { missions: { orderBy: { order: 'asc' } }, assignments: { include: { group: { select: { id: true, name: true } } } } } });
  if (!c) throw new HttpError(404, 'Kampaniya topilmadi');
  if (!isAdmin(req) && c.ownerId !== req.user!.id && c.status !== 'PUBLISHED') throw new HttpError(404, 'Kampaniya topilmadi');
  return c;
}
function assertCanEdit(req: Request, c: MissionCampaign) {
  if (isAdmin(req)) return;
  if (c.ownerId !== req.user!.id) throw new HttpError(403, 'Faqat o\'z kampaniyangizni tahrirlay olasiz');
  if (c.status !== 'DRAFT' && c.status !== 'REVIEW') throw new HttpError(403, "Nashr qilingan yoki arxivlangan kampaniyani faqat admin o'zgartiradi");
}
async function myGroups(req: Request) {
  return prisma.group.findMany({ where: isAdmin(req) ? {} : { mentorId: req.user!.id }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
}
/** Mentor faqat o'z guruhlari talabalarini ko'radi; admin hammani. */
async function scopedStudents(req: Request, groupId?: string) {
  const groups = await myGroups(req);
  const allowed = groups.map((g) => g.id);
  if (groupId && !allowed.includes(groupId)) throw new HttpError(403, 'Bu guruh sizga biriktirilmagan');
  const where: Prisma.UserWhereInput = { role: 'STUDENT', ...(groupId ? { groupId } : isAdmin(req) ? {} : { groupId: { in: allowed } }) };
  return prisma.user.findMany({ where, select: { id: true, username: true, groupId: true }, orderBy: { username: 'asc' } });
}

manage.get(
  '/campaigns',
  ah(async (req, res) => {
    const where: Prisma.MissionCampaignWhereInput = isAdmin(req) ? {} : { OR: [{ status: 'PUBLISHED' }, { ownerId: req.user!.id }] };
    const list = await prisma.missionCampaign.findMany({ where, include: { _count: { select: { missions: true, assignments: true } }, owner: { select: { username: true } } }, orderBy: { createdAt: 'asc' } });
    res.json({
      campaigns: list.map((c) => ({ id: c.id, slug: c.slug, title: c.title, tagline: c.tagline, status: c.status, owner: c.owner?.username ?? null, mine: c.ownerId === req.user!.id, missions: c._count.missions, assignments: c._count.assignments, canEdit: isAdmin(req) || (c.ownerId === req.user!.id && (c.status === 'DRAFT' || c.status === 'REVIEW')) })),
      groups: await myGroups(req),
    });
  }),
);

const campaignInput = z.object({ title: z.string().min(3).max(160), tagline: z.string().max(240).default(''), story: z.string().min(10).max(5000), badgeKey: z.string().max(60).nullish() });

manage.post(
  '/campaigns',
  ah(async (req, res) => {
    const d = campaignInput.parse(req.body);
    const slug = `${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'kampaniya'}-${Date.now().toString(36)}`;
    const c = await prisma.missionCampaign.create({ data: { slug, title: d.title, tagline: d.tagline, story: d.story, badgeKey: isAdmin(req) ? (d.badgeKey ?? null) : null, ownerId: req.user!.id, status: 'DRAFT' } });
    await audit(req, 'mission.campaign_create', c.id);
    res.status(201).json(c);
  }),
);

manage.get(
  '/campaigns/:id',
  ah(async (req, res) => {
    const c = await managedCampaign(req, req.params.id);
    res.json({ ...c, canEdit: isAdmin(req) || (c.ownerId === req.user!.id && (c.status === 'DRAFT' || c.status === 'REVIEW')), groups: await myGroups(req) });
  }),
);

manage.patch(
  '/campaigns/:id',
  ah(async (req, res) => {
    const c = await managedCampaign(req, req.params.id);
    assertCanEdit(req, c);
    const d = campaignInput.partial().parse(req.body);
    if (!isAdmin(req)) delete d.badgeKey;
    res.json(await prisma.missionCampaign.update({ where: { id: c.id }, data: d }));
  }),
);

manage.post(
  '/campaigns/:id/status',
  ah(async (req, res) => {
    const c = await managedCampaign(req, req.params.id);
    const { status } = z.object({ status: z.enum(['DRAFT', 'REVIEW', 'PUBLISHED', 'ARCHIVED']) }).parse(req.body);
    if (!isAdmin(req)) {
      const ok = c.ownerId === req.user!.id && ((c.status === 'DRAFT' && status === 'REVIEW') || (c.status === 'REVIEW' && status === 'DRAFT'));
      if (!ok) throw new HttpError(403, "Mentor faqat qoralamani ko'rib chiqishga yuborishi yoki qaytarib olishi mumkin");
    }
    if (status === 'PUBLISHED') {
      if (!c.missions.length) throw new HttpError(400, "Kampaniyada kamida bitta missiya bo'lishi kerak");
      for (const m of c.missions) if (!stagesSchema.safeParse(m.stages).success) throw new HttpError(400, `«${m.title}» missiyasi tuzilmasi noto'g'ri`);
    }
    const updated = await prisma.$transaction(async (tx) => {
      await tx.mission.updateMany({ where: { campaignId: c.id }, data: { status } });
      return tx.missionCampaign.update({ where: { id: c.id }, data: { status } });
    });
    await audit(req, 'mission.campaign_status', c.id, { from: c.status, to: status });
    res.json(updated);
  }),
);

const missionInput = z.object({
  title: z.string().min(3).max(160),
  difficulty: z.enum(['EASY', 'MEDIUM', 'COMPLEX']),
  category: z.string().min(2).max(80),
  estimatedMin: z.number().int().min(5).max(240),
  story: z.string().min(10).max(4000),
  briefing: z.string().min(10).max(6000),
  objectives: z.array(z.string().min(1).max(300)).min(1).max(10),
  stages: stagesSchema,
  hints: hintsSchema,
  discoveries: discoveriesSchema,
  xpReward: z.number().int().min(0).max(2000),
  hintPenaltyPct: z.number().int().min(0).max(30).default(10),
  terminalScenario: z.enum(TERMINAL_SCENARIOS).nullish(),
});
function checkMission(req: Request, d: z.infer<typeof missionInput>) {
  if (!isAdmin(req) && d.xpReward > 300) throw new HttpError(403, 'Mentor uchun XP chegarasi — 300; kattaroq mukofotni admin belgilaydi');
  const keys = d.stages.flatMap((s) => s.tasks.map((t) => t.key));
  if (new Set(keys).size !== keys.length) throw new HttpError(400, 'Vazifa kalitlari takrorlanmasligi kerak');
  if (d.stages.some((s) => s.tasks.some((t) => t.type === 'terminal')) && !d.terminalScenario) throw new HttpError(400, 'Terminal vazifalari uchun terminal ssenariysini tanlang');
  for (const t of d.stages.flatMap((s) => s.tasks)) {
    if ('choices' in t) {
      const ids = new Set(t.choices.map((c) => c.id));
      if (!t.correct.every((x) => ids.has(x))) throw new HttpError(400, `«${t.title}»: to'g'ri javob variantlar ichida bo'lishi kerak`);
      if (!t.multiple && t.correct.length !== 1) throw new HttpError(400, `«${t.title}»: bitta to'g'ri javob kerak`);
    }
    if (t.type === 'quiz' && t.questions.some((q) => q.correct >= q.options.length)) throw new HttpError(400, `«${t.title}»: savol javobi noto'g'ri`);
  }
}

manage.post(
  '/campaigns/:id/missions',
  ah(async (req, res) => {
    const c = await managedCampaign(req, req.params.id);
    assertCanEdit(req, c);
    const d = missionInput.parse(req.body);
    checkMission(req, d);
    const order = (c.missions.at(-1)?.order ?? 0) + 1;
    const m = await prisma.mission.create({
      data: { ...d, campaignId: c.id, order, slug: `mission-${order}-${Date.now().toString(36)}`, prerequisiteId: c.missions.at(-1)?.id ?? null, status: c.status, objectives: d.objectives, stages: d.stages as Prisma.InputJsonValue, hints: d.hints, discoveries: d.discoveries },
    });
    await audit(req, 'mission.create', m.id);
    res.status(201).json(m);
  }),
);

manage.patch(
  '/missions/:id',
  ah(async (req, res) => {
    const m = await prisma.mission.findUnique({ where: { id: req.params.id } });
    if (!m) throw new HttpError(404, 'Missiya topilmadi');
    const c = await managedCampaign(req, m.campaignId);
    assertCanEdit(req, c);
    const d = missionInput.parse(req.body);
    checkMission(req, d);
    const updated = await prisma.mission.update({ where: { id: m.id }, data: { ...d, stages: d.stages as Prisma.InputJsonValue } });
    await audit(req, 'mission.update', m.id);
    res.json(updated);
  }),
);

manage.post(
  '/campaigns/:id/assign',
  ah(async (req, res) => {
    const c = await managedCampaign(req, req.params.id);
    if (c.status !== 'PUBLISHED') throw new HttpError(400, 'Faqat nashr qilingan kampaniyani tayinlash mumkin');
    const { groupId, deadline } = z.object({ groupId: z.string().min(1).max(64), deadline: z.coerce.date().nullish() }).parse(req.body);
    if (!(await myGroups(req)).some((g) => g.id === groupId)) throw new HttpError(403, 'Bu guruh sizga biriktirilmagan');
    const a = await prisma.missionAssignment.upsert({
      where: { campaignId_groupId: { campaignId: c.id, groupId } },
      create: { campaignId: c.id, groupId, assignedById: req.user!.id, deadline: deadline ?? null },
      update: { deadline: deadline ?? null, assignedById: req.user!.id },
    });
    const members = await prisma.user.findMany({ where: { groupId, role: 'STUDENT' }, select: { id: true } });
    for (const u of members) await notify(u.id, 'MISSION', `Yangi kampaniya: ${c.title}`, deadline ? `Muddat: ${deadline.toLocaleDateString('uz-UZ')}` : 'Missiyalar markazida boshlang.');
    await audit(req, 'mission.assign', c.id, { groupId, deadline });
    res.status(201).json(a);
  }),
);

manage.delete(
  '/assignments/:id',
  ah(async (req, res) => {
    const a = await prisma.missionAssignment.findUnique({ where: { id: req.params.id } });
    if (!a) throw new HttpError(404, 'Tayinlov topilmadi');
    if (!(await myGroups(req)).some((g) => g.id === a.groupId)) throw new HttpError(403, 'Bu guruh sizga biriktirilmagan');
    await prisma.missionAssignment.delete({ where: { id: a.id } });
    res.json({ ok: true });
  }),
);

manage.get(
  '/campaigns/:id/analytics',
  ah(async (req, res) => {
    const c = await managedCampaign(req, req.params.id);
    const groupId = typeof req.query.groupId === 'string' && req.query.groupId ? req.query.groupId : undefined;
    const students = await scopedStudents(req, groupId);
    const sIds = students.map((s) => s.id);
    const mIds = c.missions.map((m) => m.id);
    const [progress, subs, reports] = await Promise.all([
      prisma.missionProgress.findMany({ where: { userId: { in: sIds }, missionId: { in: mIds } } }),
      prisma.missionSubmission.findMany({ where: { userId: { in: sIds }, missionId: { in: mIds } }, select: { userId: true, missionId: true, taskKey: true, answer: true, correct: true } }),
      prisma.missionReport.findMany({ where: { userId: { in: sIds }, missionId: { in: mIds } }, include: { user: { select: { username: true } } }, orderBy: { submittedAt: 'desc' } }),
    ]);
    const assignments = await prisma.missionAssignment.findMany({ where: { campaignId: c.id }, select: { groupId: true, deadline: true } });
    const deadlineByGroup = new Map(assignments.map((a) => [a.groupId, a.deadline]));
    const studentRows = students.map((s) => {
      const ps = progress.filter((p) => p.userId === s.id);
      const done = ps.filter((p) => p.status === 'COMPLETED').length;
      const ss = subs.filter((x) => x.userId === s.id);
      const right = ss.filter((x) => x.correct).length;
      const current = c.missions.find((m) => !ps.some((p) => p.missionId === m.id && p.status === 'COMPLETED'));
      const curP = current ? ps.find((p) => p.missionId === current.id) : undefined;
      const deadline = s.groupId ? deadlineByGroup.get(s.groupId) ?? null : null;
      const successRate = ss.length ? Math.round((right / ss.length) * 100) : null;
      const reasons: string[] = [];
      if (curP && curP.wrong >= 4) reasons.push(`Joriy missiyada ${curP.wrong} ta xato urinish`);
      if (successRate !== null && ss.length >= 5 && successRate < 50) reasons.push(`Muvaffaqiyat ${successRate}%`);
      if (deadline && deadline < new Date() && done < c.missions.length) reasons.push("Muddat o'tgan");
      const r = reports.find((x) => x.userId === s.id);
      return {
        id: s.id, username: s.username, completed: done, total: c.missions.length, current: current ? { order: current.order, title: current.title } : null,
        xp: ps.reduce((a, p) => a + p.xpAwarded, 0), hints: ps.reduce((a, p) => a + p.hintsUsed, 0), attempts: ss.length, successRate,
        report: r ? { id: r.id, status: r.status, totalScore: r.totalScore, mentorScore: r.mentorScore } : null, struggling: reasons,
      };
    });
    const missionRows = c.missions.map((m) => {
      const ps = progress.filter((p) => p.missionId === m.id);
      const ms = subs.filter((x) => x.missionId === m.id);
      return {
        id: m.id, order: m.order, title: m.title, started: ps.length, completed: ps.filter((p) => p.status === 'COMPLETED').length,
        completionRate: students.length ? Math.round((ps.filter((p) => p.status === 'COMPLETED').length / students.length) * 100) : 0,
        successRate: ms.length ? Math.round((ms.filter((x) => x.correct).length / ms.length) * 100) : null,
        avgHints: ps.length ? Math.round((ps.reduce((a, p) => a + p.hintsUsed, 0) / ps.length) * 10) / 10 : 0,
      };
    });
    const wrongCounts = new Map<string, { mission: string; task: string; answer: string; count: number }>();
    for (const x of subs.filter((s) => !s.correct)) {
      const m = c.missions.find((mm) => mm.id === x.missionId)!;
      const t = tasksOf(m).find((tt) => tt.key === x.taskKey);
      if (!t || t.type === 'report') continue;
      const answer = describeAnswer(t, x.answer);
      const k = `${x.missionId}|${x.taskKey}|${answer}`;
      const cur = wrongCounts.get(k) ?? { mission: `${m.order}. ${m.title}`, task: t.title, answer, count: 0 };
      cur.count++;
      wrongCounts.set(k, cur);
    }
    res.json({
      campaign: { id: c.id, title: c.title, status: c.status },
      groups: await myGroups(req),
      assignments: c.assignments.map((a) => ({ id: a.id, group: a.group, deadline: a.deadline })),
      students: studentRows,
      missions: missionRows,
      struggling: studentRows.filter((s) => s.struggling.length),
      commonMistakes: [...wrongCounts.values()].sort((a, b) => b.count - a.count).slice(0, 10),
      reports: reports.map((r) => ({ id: r.id, username: r.user.username, status: r.status, totalScore: r.totalScore, mentorScore: r.mentorScore, submittedAt: r.submittedAt })),
    });
  }),
);

manage.get(
  '/reports/:id',
  ah(async (req, res) => {
    const r = await prisma.missionReport.findUnique({ where: { id: req.params.id }, include: { user: { select: { id: true, username: true } }, mission: true } });
    if (!r) throw new HttpError(404, 'Hisobot topilmadi');
    if (!(await scopedStudents(req)).some((s) => s.id === r.userId)) throw new HttpError(404, 'Hisobot topilmadi');
    const task = tasksOf(r.mission).find((t) => t.type === 'report');
    const siblings = await prisma.mission.findMany({ where: { campaignId: r.mission.campaignId }, select: { discoveries: true } });
    const evidenceLabels = [...siblings.flatMap((x) => (x.discoveries as unknown as Discovery[]).map((d) => ({ id: d.key, label: d.title }))), ...(task && task.type === 'report' ? task.evidenceDecoys.map((d) => ({ id: d.id, label: d.label })) : [])];
    res.json({
      id: r.id, username: r.user.username, mission: r.mission.title, status: r.status, totalScore: r.totalScore, autoScore: r.autoScore, content: r.content,
      mentorScore: r.mentorScore, feedback: r.feedback, submittedAt: r.submittedAt, reviewedAt: r.reviewedAt,
      labels: task && task.type === 'report' ? { causes: task.causeOptions, recommendations: task.recommendations, sections: task.sections, risks: task.risks.map(({ key, label }) => ({ key, label })), evidence: evidenceLabels } : null,
    });
  }),
);

manage.post(
  '/reports/:id/review',
  ah(async (req, res) => {
    const r = await prisma.missionReport.findUnique({ where: { id: req.params.id }, include: { mission: { select: { title: true } } } });
    if (!r) throw new HttpError(404, 'Hisobot topilmadi');
    if (!(await scopedStudents(req)).some((s) => s.id === r.userId)) throw new HttpError(404, 'Hisobot topilmadi');
    const { mentorScore, feedback } = z.object({ mentorScore: z.number().int().min(0).max(100), feedback: z.string().min(3).max(3000) }).parse(req.body);
    const saved = await prisma.missionReport.update({ where: { id: r.id }, data: { mentorScore, feedback, status: 'REVIEWED', reviewerId: req.user!.id, reviewedAt: new Date() } });
    await notify(r.userId, 'MISSION', 'Yakuniy hisobotingiz baholandi', `${r.mission.title}: ${mentorScore}/100`);
    await audit(req, 'mission.report_review', r.id, { mentorScore });
    res.json(saved);
  }),
);
