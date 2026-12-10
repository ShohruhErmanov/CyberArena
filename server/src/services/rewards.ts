import { Prisma, type XPSource } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { levelFor, LEVELS } from '../lib/game.js';
import { emitAll, emitToUser } from '../lib/realtime.js';
import { cacheDelPrefix } from '../lib/cache.js';
import { CAT } from '../labsData.js';
import { STEGO_BADGE } from '../stego/content.js';
import { stegoLabCompleted } from '../stego/progress.js';

type Tx = Prisma.TransactionClient;

export async function notify(userId: string, type: string, title: string, body: string, db: Tx | typeof prisma = prisma) {
  const n = await db.notification.create({ data: { userId, type, title, body } });
  emitToUser(userId, 'notification', n);
  return n;
}

export interface XpResult {
  granted: boolean;
  xp: number;
  level: number;
  leveledUp: boolean;
}

/**
 * The ONLY way XP is granted. Idempotent via unique (userId, source, refId):
 * a duplicate event (double submit, replay, race) creates nothing.
 * Must run inside a transaction supplied by the caller.
 */
export async function grantXp(tx: Tx, userId: string, amount: number, source: XPSource, refId: string, reason: string): Promise<XpResult> {
  const before = await tx.studentProfile.upsert({ where: { userId }, create: { userId }, update: {} });
  try {
    await tx.xPTransaction.create({ data: { userId, amount, source, refId, reason } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { granted: false, xp: before.xp, level: before.level, leveledUp: false };
    }
    throw e;
  }
  const updated = await tx.studentProfile.update({ where: { userId }, data: { xp: { increment: amount } } });
  const lvl = levelFor(updated.xp).level;
  if (lvl !== updated.level) await tx.studentProfile.update({ where: { userId }, data: { level: lvl } });
  return { granted: true, xp: updated.xp, level: lvl, leveledUp: lvl > before.level };
}

/** Post-commit side effects: notifications, socket events, achievement checks. */
export async function afterXp(userId: string, r: XpResult, reason: string) {
  if (!r.granted) return;
  await cacheDelPrefix('lb:');
  emitToUser(userId, 'xp', { xp: r.xp, level: r.level, reason });
  emitAll('leaderboard:changed', {});
  if (r.leveledUp) {
    const name = LEVELS[r.level - 1].name;
    await notify(userId, 'LEVEL_UP', `${r.level}-daraja: ${name}`, `Siz ${r.level}-darajaga yetdingiz.`);
    emitToUser(userId, 'levelup', { level: r.level, name });
  }
  await checkAchievements(userId);
}

async function unlock(userId: string, key: string): Promise<boolean> {
  const ach = await prisma.achievement.findUnique({ where: { key } });
  if (!ach) return false;
  const result = await prisma.$transaction(async (tx) => {
    try {
      await tx.userAchievement.create({ data: { userId, achievementId: ach.id } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null;
      throw e;
    }
    return grantXp(tx, userId, ach.xpBonus, 'ACHIEVEMENT', ach.key, `Yutuq: ${ach.name}`);
  });
  if (!result) return false;
  await notify(userId, 'ACHIEVEMENT', `Yangi yutuq: ${ach.name}`, ach.description);
  emitToUser(userId, 'achievement', { key: ach.key, name: ach.name, icon: ach.icon, description: ach.description });
  if (result.granted) await afterXpNoAch(userId, result);
  return true;
}

async function afterXpNoAch(userId: string, r: XpResult) {
  await cacheDelPrefix('lb:');
  emitToUser(userId, 'xp', { xp: r.xp, level: r.level });
  if (r.leveledUp) {
    const name = LEVELS[r.level - 1].name;
    await notify(userId, 'LEVEL_UP', `${r.level}-daraja: ${name}`, `Siz ${r.level}-darajaga yetdingiz.`);
    emitToUser(userId, 'levelup', { level: r.level, name });
  }
}

/** Evaluates every achievement rule from verified database state only. */
export async function checkAchievements(userId: string, ctx: { firstBloodChallengeId?: string; speedSolve?: boolean } = {}) {
  const have = new Set(
    (await prisma.userAchievement.findMany({ where: { userId }, include: { achievement: true } })).map((u) => u.achievement.key),
  );
  const want: string[] = [];
  const solves = await prisma.xPTransaction.findMany({ where: { userId, source: 'CHALLENGE' }, select: { refId: true, createdAt: true } });
  const solvedIds = solves.map((s) => s.refId);
  const solved = solvedIds.length
    ? await prisma.labChallenge.findMany({ where: { id: { in: solvedIds } }, select: { category: true, project: { select: { slug: true } } } })
    : [];

  if (!have.has('FIRST_BLOOD') && ctx.firstBloodChallengeId) want.push('FIRST_BLOOD');
  if (!have.has('SPEED_DEMON') && ctx.speedSolve) want.push('SPEED_DEMON');
  if (!have.has('SQL_MASTER') && solved.filter((c) => c.category === CAT.SQLI).length >= 1) want.push('SQL_MASTER');
  if (!have.has('XSS_HUNTER') && solved.filter((c) => c.category === CAT.XSS).length >= 2) want.push('XSS_HUNTER');
  if (!have.has('API_BREAKER')) {
    const apiTotal = await prisma.labChallenge.count({ where: { project: { slug: 'vulnapi' }, status: 'VERIFIED' } });
    if (apiTotal > 0 && solved.filter((c) => c.project?.slug === 'vulnapi').length >= apiTotal) want.push('API_BREAKER');
  }
  const vulnxssSolved = solved.filter((c) => c.project?.slug === 'vulnxss').length;
  if (!have.has('XSS_BEGINNER') && vulnxssSolved >= 1) want.push('XSS_BEGINNER');
  if (!have.has('OUTPUT_SAFETY_EXPERT')) {
    const xssTotal = await prisma.labChallenge.count({ where: { project: { slug: 'vulnxss' }, status: 'VERIFIED' } });
    if (xssTotal > 0 && vulnxssSolved >= xssTotal) want.push('OUTPUT_SAFETY_EXPERT');
  }
  if (!have.has('CSP_DEFENDER')) {
    const csp = await prisma.moduleProgress.findFirst({ where: { userId, labSlug: 'vulnxss', moduleKey: 'csp', passedAt: { not: null } } });
    if (csp) want.push('CSP_DEFENDER');
  }
  const vulncsrfSolved = solved.filter((c) => c.project?.slug === 'vulncsrf').length;
  if (!have.has('CSRF_BEGINNER') && vulncsrfSolved >= 1) want.push('CSRF_BEGINNER');
  if (!have.has('SESSION_GUARDIAN')) {
    const csrfTotal = await prisma.labChallenge.count({ where: { project: { slug: 'vulncsrf' }, status: 'VERIFIED' } });
    if (csrfTotal > 0 && vulncsrfSolved >= csrfTotal) want.push('SESSION_GUARDIAN');
  }
  if (!have.has('COOKIE_INSPECTOR')) {
    const ck = await prisma.moduleProgress.findFirst({ where: { userId, labSlug: 'vulncsrf', moduleKey: 'cookies', passedAt: { not: null } } });
    if (ck) want.push('COOKIE_INSPECTOR');
  }
  if (!have.has(STEGO_BADGE) && (await stegoLabCompleted(userId))) want.push(STEGO_BADGE);
  const approvedReports = await prisma.bugReport.count({ where: { reporterId: userId, status: { in: ['APPROVED', 'REWARDED'] } } });
  if (!have.has('BUG_HUNTER') && approvedReports >= 1) want.push('BUG_HUNTER');
  if (!have.has('SECURITY_GUARDIAN')) {
    const withFix = await prisma.bugReport.count({ where: { reporterId: userId, status: { in: ['APPROVED', 'REWARDED'] }, goodRemediation: true } });
    if (withFix >= 5) want.push('SECURITY_GUARDIAN');
  }
  if (!have.has('CTF_CHAMPION')) {
    const wins = await prisma.competitionParticipant.count({ where: { userId, rank: 1, competition: { status: 'FINISHED' } } });
    if (wins >= 1) want.push('CTF_CHAMPION');
  }
  if (!have.has('PERFECT_WEEK')) {
    const since = new Date(Date.now() - 7 * 86400_000);
    const days = new Set(
      (await prisma.xPTransaction.findMany({ where: { userId, createdAt: { gte: since }, source: { not: 'ACHIEVEMENT' } }, select: { createdAt: true } })).map(
        (t) => t.createdAt.toISOString().slice(0, 10),
      ),
    );
    if (days.size >= 7) want.push('PERFECT_WEEK');
  }
  // Missiya kampaniyalari: barcha missiyalar yakunlanganda kampaniya nishoni beriladi.
  const campaigns = await prisma.missionCampaign.findMany({ where: { status: 'PUBLISHED', badgeKey: { not: null } }, select: { badgeKey: true, missions: { where: { status: { not: 'ARCHIVED' } }, select: { id: true } } } });
  for (const c of campaigns) {
    if (!c.badgeKey || have.has(c.badgeKey) || want.includes(c.badgeKey) || !c.missions.length) continue;
    const done = await prisma.missionProgress.count({ where: { userId, status: 'COMPLETED', missionId: { in: c.missions.map((m) => m.id) } } });
    if (done >= c.missions.length) want.push(c.badgeKey);
  }
  for (const k of want) await unlock(userId, k);

  // Level-based achievement evaluated last (other unlocks may have raised the level).
  if (!have.has('CYBER_LEGEND')) {
    const p = await prisma.studentProfile.findUnique({ where: { userId } });
    if (p && p.level >= 10) await unlock(userId, 'CYBER_LEGEND');
  }
}
