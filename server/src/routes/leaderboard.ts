import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth } from '../lib/auth.js';
import { cacheGet, cacheSet } from '../lib/cache.js';
import { levelFor } from '../lib/game.js';

export const leaderboardRouter = Router();
leaderboardRouter.use(requireAuth);

const BOARDS = ['global', 'weekly', 'monthly', 'group', 'bounty', 'ctf', 'kahoot'] as const;
type Board = (typeof BOARDS)[number];

export async function computeBoard(board: Board, groupId?: string) {
  const now = Date.now();
  const since = board === 'weekly' ? new Date(now - 7 * 86400_000) : board === 'monthly' ? new Date(now - 30 * 86400_000) : undefined;
  const users = await prisma.user.findMany({
    where: { role: 'STUDENT', isActive: true, ...(board === 'group' ? { groupId: groupId ?? '__none__' } : {}) },
    select: { id: true, username: true, avatar: true, groupId: true, profile: true },
  });
  const ids = users.map((u) => u.id);
  const [periodXp, ctfXp, challengeCounts, vulns, kahoot] = await Promise.all([
    since
      ? prisma.xPTransaction.groupBy({ by: ['userId'], where: { userId: { in: ids }, createdAt: { gte: since } }, _sum: { amount: true } })
      : Promise.resolve([]),
    prisma.xPTransaction.groupBy({ by: ['userId'], where: { userId: { in: ids }, source: 'CHALLENGE' }, _sum: { amount: true } }),
    prisma.xPTransaction.groupBy({ by: ['userId'], where: { userId: { in: ids }, source: 'CHALLENGE' }, _count: { _all: true } }),
    prisma.bugReport.groupBy({ by: ['reporterId'], where: { reporterId: { in: ids }, status: { in: ['APPROVED', 'REWARDED'] } }, _count: { _all: true } }),
    prisma.competitionParticipant.groupBy({
      by: ['userId'],
      where: { userId: { in: ids }, competition: { status: 'FINISHED' } },
      _sum: { score: true },
    }),
  ]);
  const m = <T extends { _sum?: { amount?: number | null; score?: number | null }; _count?: { _all: number } }>(rows: T[], key: (r: T) => string, val: (r: T) => number) =>
    new Map(rows.map((r) => [key(r), val(r)]));
  const pXp = m(periodXp as { userId: string; _sum: { amount: number | null } }[], (r) => r.userId, (r) => r._sum.amount ?? 0);
  const cXp = m(ctfXp, (r) => r.userId, (r) => r._sum.amount ?? 0);
  const cCnt = m(challengeCounts, (r) => r.userId, (r) => r._count._all);
  const vCnt = m(vulns, (r) => r.reporterId, (r) => r._count._all);
  const kSum = m(kahoot, (r) => r.userId, (r) => r._sum.score ?? 0);

  const rows = users.map((u) => {
    const xp = u.profile?.xp ?? 0;
    const score =
      board === 'weekly' || board === 'monthly'
        ? pXp.get(u.id) ?? 0
        : board === 'bounty'
          ? u.profile?.bountyPoints ?? 0
          : board === 'ctf'
            ? cXp.get(u.id) ?? 0
            : board === 'kahoot'
              ? kSum.get(u.id) ?? 0
              : xp;
    const lvl = levelFor(xp);
    return {
      user: { id: u.id, username: u.username, avatar: u.avatar },
      level: lvl.level,
      levelName: lvl.name,
      xp,
      bountyPoints: u.profile?.bountyPoints ?? 0,
      verifiedVulns: vCnt.get(u.id) ?? 0,
      completedChallenges: cCnt.get(u.id) ?? 0,
      score,
    };
  });
  rows.sort((a, b) => b.score - a.score || b.xp - a.xp || a.user.username.localeCompare(b.user.username));
  return rows.map((r, i) => ({ rank: i + 1, ...r }));
}

leaderboardRouter.get(
  '/',
  ah(async (req, res) => {
    const board = (req.query.board ?? 'global') as Board;
    if (!BOARDS.includes(board)) throw new HttpError(400, "Noma'lum reyting turi");
    let groupId = typeof req.query.groupId === 'string' ? req.query.groupId : undefined;
    if (board === 'group' && !groupId) {
      const me = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { groupId: true } });
      groupId = me?.groupId ?? undefined;
    }
    const key = `lb:${board}:${groupId ?? ''}`;
    const cached = await cacheGet(key);
    if (cached) return res.json(JSON.parse(cached));
    const rows = await computeBoard(board, groupId);
    await cacheSet(key, JSON.stringify(rows), 15);
    if (board === 'global') {
      const last = await prisma.leaderboardSnapshot.findFirst({ where: { board: 'global' }, orderBy: { createdAt: 'desc' } });
      if (!last || Date.now() - last.createdAt.getTime() > 3600_000)
        await prisma.leaderboardSnapshot.create({ data: { board: 'global', data: rows.slice(0, 50) as object } });
    }
    res.json(rows);
  }),
);
