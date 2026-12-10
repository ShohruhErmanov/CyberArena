import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { levelFor, LEVELS } from '../lib/game.js';
import { afterXp, grantXp } from '../services/rewards.js';

/** Profile, achievements, notifications, students & groups (mentor), users & settings (admin). */
export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.get('/levels', (_req, res) => res.json(LEVELS));

usersRouter.get(
  '/me/dashboard',
  ah(async (req, res) => {
    const userId = req.user!.id;
    const [profile, recentXp, achievements, solvedCount, reports, totalChallenges, activeSession] = await Promise.all([
      prisma.studentProfile.upsert({ where: { userId }, create: { userId }, update: {} }),
      prisma.xPTransaction.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 10 }),
      prisma.userAchievement.findMany({ where: { userId }, include: { achievement: true }, orderBy: { unlockedAt: 'desc' } }),
      prisma.xPTransaction.count({ where: { userId, source: 'CHALLENGE' } }),
      prisma.bugReport.groupBy({ by: ['status'], where: { reporterId: userId }, _count: { _all: true } }),
      prisma.labChallenge.count({ where: { status: 'VERIFIED' } }),
      prisma.labSession.findFirst({ where: { userId, status: 'RUNNING', expiresAt: { gt: new Date() } }, include: { project: { select: { slug: true, name: true } } } }),
    ]);
    const since = new Date(Date.now() - 13 * 86400_000);
    since.setHours(0, 0, 0, 0);
    const xpSeries = await prisma.xPTransaction.findMany({ where: { userId, createdAt: { gte: since } }, select: { amount: true, createdAt: true } });
    const daily: { day: string; xp: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(since.getTime() + i * 86400_000).toISOString().slice(0, 10);
      daily.push({ day: d.slice(5), xp: xpSeries.filter((x) => x.createdAt.toISOString().slice(0, 10) === d).reduce((a, x) => a + x.amount, 0) });
    }
    const rank = (await prisma.studentProfile.count({ where: { xp: { gt: profile.xp }, user: { role: 'STUDENT', isActive: true } } })) + 1;
    res.json({
      profile: { ...profile, levelInfo: levelFor(profile.xp) },
      rank,
      recentXp,
      achievements: achievements.map((a) => ({ ...a.achievement, unlockedAt: a.unlockedAt })),
      solvedCount,
      totalChallenges,
      reports: Object.fromEntries(reports.map((r) => [r.status, r._count._all])),
      daily,
      activeSession: activeSession ? { id: activeSession.id, expiresAt: activeSession.expiresAt, project: activeSession.project } : null,
    });
  }),
);

usersRouter.patch(
  '/me',
  ah(async (req, res) => {
    const b = z
      .object({ avatar: z.string().url().max(500).nullable().optional(), bio: z.string().max(500).optional(), password: z.string().min(8).max(128).optional(), currentPassword: z.string().optional() })
      .parse(req.body);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (b.password) {
      if (!b.currentPassword || !(await bcrypt.compare(b.currentPassword, u.passwordHash))) throw new HttpError(400, "Joriy parol noto'g'ri");
      await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(b.password, 10) } });
      await audit(req, 'user.password_change', u.id);
    }
    if (b.avatar !== undefined) await prisma.user.update({ where: { id: u.id }, data: { avatar: b.avatar } });
    if (b.bio !== undefined) await prisma.studentProfile.upsert({ where: { userId: u.id }, create: { userId: u.id, bio: b.bio }, update: { bio: b.bio } });
    res.json({ ok: true });
  }),
);

usersRouter.get(
  '/achievements',
  ah(async (req, res) => {
    const all = await prisma.achievement.findMany({ orderBy: { xpBonus: 'asc' }, include: { _count: { select: { users: true } } } });
    const mine = await prisma.userAchievement.findMany({ where: { userId: req.user!.id } });
    const got = new Map(mine.map((m) => [m.achievementId, m.unlockedAt]));
    res.json(all.map(({ _count, ...a }) => ({ ...a, holders: _count.users, unlocked: got.has(a.id), unlockedAt: got.get(a.id) ?? null })));
  }),
);

usersRouter.get(
  '/notifications',
  ah(async (req, res) => {
    res.json(await prisma.notification.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' }, take: 50 }));
  }),
);
usersRouter.post(
  '/notifications/read',
  ah(async (req, res) => {
    await prisma.notification.updateMany({ where: { userId: req.user!.id, read: false }, data: { read: true } });
    res.json({ ok: true });
  }),
);

usersRouter.get(
  '/profile/:username',
  ah(async (req, res) => {
    const u = await prisma.user.findUnique({
      where: { username: req.params.username },
      include: { profile: true, group: true, achievements: { include: { achievement: true } } },
    });
    if (!u) throw new HttpError(404, 'Foydalanuvchi topilmadi');
    const solved = await prisma.xPTransaction.findMany({ where: { userId: u.id, source: 'CHALLENGE' }, orderBy: { createdAt: 'desc' } });
    const vulns = await prisma.bugReport.count({ where: { reporterId: u.id, status: { in: ['APPROVED', 'REWARDED'] } } });
    res.json({
      id: u.id,
      username: u.username,
      avatar: u.avatar,
      role: u.role,
      createdAt: u.createdAt,
      group: u.group?.name ?? null,
      bio: u.profile?.bio ?? null,
      xp: u.profile?.xp ?? 0,
      bountyPoints: u.profile?.bountyPoints ?? 0,
      levelInfo: levelFor(u.profile?.xp ?? 0),
      achievements: u.achievements.map((a) => ({ ...a.achievement, unlockedAt: a.unlockedAt })),
      solved: solved.map((s) => ({ reason: s.reason, amount: s.amount, at: s.createdAt })),
      verifiedVulns: vulns,
    });
  }),
);

// ---------- Mentor: students & groups ----------
const staff = requireRole('MENTOR', 'ADMIN');

usersRouter.get(
  '/students',
  staff,
  ah(async (_req, res) => {
    const students = await prisma.user.findMany({
      where: { role: 'STUDENT' },
      include: { profile: true, group: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const solves = await prisma.xPTransaction.groupBy({ by: ['userId'], where: { source: 'CHALLENGE' }, _count: { _all: true } });
    const reports = await prisma.bugReport.groupBy({ by: ['reporterId'], _count: { _all: true } });
    const lastXp = await prisma.xPTransaction.groupBy({ by: ['userId'], _max: { createdAt: true } });
    res.json(
      students.map((s) => ({
        id: s.id,
        username: s.username,
        email: s.email,
        avatar: s.avatar,
        isActive: s.isActive,
        group: s.group,
        xp: s.profile?.xp ?? 0,
        bountyPoints: s.profile?.bountyPoints ?? 0,
        level: levelFor(s.profile?.xp ?? 0),
        solved: solves.find((x) => x.userId === s.id)?._count._all ?? 0,
        reports: reports.find((x) => x.reporterId === s.id)?._count._all ?? 0,
        lastActivity: lastXp.find((x) => x.userId === s.id)?._max.createdAt ?? s.lastLoginAt,
        createdAt: s.createdAt,
      })),
    );
  }),
);

usersRouter.get(
  '/groups',
  ah(async (_req, res) => {
    res.json(
      await prisma.group.findMany({
        include: { mentor: { select: { id: true, username: true } }, members: { select: { id: true, username: true, role: true } } },
        orderBy: { name: 'asc' },
      }),
    );
  }),
);

usersRouter.post(
  '/groups',
  staff,
  ah(async (req, res) => {
    const b = z.object({ name: z.string().min(2).max(60), mentorId: z.string().optional() }).parse(req.body);
    const g = await prisma.group.create({ data: { name: b.name, mentorId: b.mentorId ?? (req.user!.role === 'MENTOR' ? req.user!.id : null) } });
    await audit(req, 'group.create', g.id, { name: b.name });
    res.status(201).json(g);
  }),
);

usersRouter.patch(
  '/groups/:id',
  staff,
  ah(async (req, res) => {
    const b = z.object({ name: z.string().min(2).max(60).optional(), mentorId: z.string().nullable().optional(), addUserIds: z.array(z.string()).optional(), removeUserIds: z.array(z.string()).optional() }).parse(req.body);
    const g = await prisma.group.update({ where: { id: req.params.id }, data: { name: b.name, mentorId: b.mentorId } });
    if (b.addUserIds?.length) await prisma.user.updateMany({ where: { id: { in: b.addUserIds }, role: 'STUDENT' }, data: { groupId: g.id } });
    if (b.removeUserIds?.length) await prisma.user.updateMany({ where: { id: { in: b.removeUserIds }, groupId: g.id }, data: { groupId: null } });
    await audit(req, 'group.update', g.id, b);
    res.json(g);
  }),
);

usersRouter.delete(
  '/groups/:id',
  staff,
  ah(async (req, res) => {
    await prisma.group.delete({ where: { id: req.params.id } });
    await audit(req, 'group.delete', req.params.id);
    res.json({ ok: true });
  }),
);

// ---------- Admin: users ----------
const admin = requireRole('ADMIN');

usersRouter.get(
  '/admin/users',
  admin,
  ah(async (_req, res) => {
    const users = await prisma.user.findMany({ include: { profile: true, group: { select: { name: true } } }, orderBy: { createdAt: 'asc' } });
    res.json(users.map(({ passwordHash: _p, ...u }) => u));
  }),
);

usersRouter.post(
  '/admin/users',
  admin,
  ah(async (req, res) => {
    const b = z
      .object({
        email: z.string().email().transform((s) => s.toLowerCase()),
        username: z.string().regex(/^[a-zA-Z0-9_]{3,24}$/),
        password: z.string().min(8).max(128),
        role: z.enum(['ADMIN', 'MENTOR', 'STUDENT']),
        groupId: z.string().nullable().optional(),
      })
      .parse(req.body);
    const u = await prisma.user.create({
      data: { email: b.email, username: b.username, passwordHash: await bcrypt.hash(b.password, 10), role: b.role, groupId: b.groupId ?? null, profile: { create: {} } },
    });
    await audit(req, 'admin.user_create', u.id, { role: b.role });
    const { passwordHash: _p, ...rest } = u;
    res.status(201).json(rest);
  }),
);

usersRouter.patch(
  '/admin/users/:id',
  admin,
  ah(async (req, res) => {
    const b = z.object({ role: z.enum(['ADMIN', 'MENTOR', 'STUDENT']).optional(), isActive: z.boolean().optional(), groupId: z.string().nullable().optional() }).parse(req.body);
    if (req.params.id === req.user!.id && (b.role && b.role !== 'ADMIN' || b.isActive === false)) throw new HttpError(400, "O'zingizni pasaytira yoki bloklay olmaysiz");
    const u = await prisma.user.update({ where: { id: req.params.id }, data: b });
    await audit(req, 'admin.user_update', u.id, b);
    const { passwordHash: _p, ...rest } = u;
    res.json(rest);
  }),
);

/** Admin resets a user's password (e.g. a student who forgot it). Returns a temporary password to share. */
usersRouter.post(
  '/admin/users/:id/reset-password',
  admin,
  ah(async (req, res) => {
    const b = z.object({ password: z.string().min(8).max(128).optional() }).parse(req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, username: true } });
    if (!target) throw new HttpError(404, 'Foydalanuvchi topilmadi');
    // Generated temporary password: easy to read, no ambiguous chars.
    const gen = () => {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
      let s = '';
      for (let i = 0; i < 10; i++) s += chars[crypto.randomInt(chars.length)];
      return s + '!2';
    };
    const password = b.password ?? gen();
    await prisma.user.update({ where: { id: target.id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
    await audit(req, 'admin.password_reset', target.id);
    res.json({ ok: true, username: target.username, temporaryPassword: password });
  }),
);

/** Manual XP adjustment: still goes through the idempotent ledger. */
usersRouter.post(
  '/admin/users/:id/xp',
  admin,
  ah(async (req, res) => {
    const b = z.object({ amount: z.number().int().min(-5000).max(5000), reason: z.string().min(3).max(200) }).parse(req.body);
    const refId = `admin:${req.user!.id}:${Date.now()}`;
    const r = await prisma.$transaction((tx) => grantXp(tx, req.params.id, b.amount, 'ADMIN', refId, b.reason));
    await audit(req, 'admin.xp_adjust', req.params.id, b);
    await afterXp(req.params.id, r, b.reason);
    res.json(r);
  }),
);

usersRouter.get(
  '/admin/settings',
  admin,
  ah(async (_req, res) => {
    const rows = await prisma.platformSetting.findMany();
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  }),
);

usersRouter.put(
  '/admin/settings',
  admin,
  ah(async (req, res) => {
    const b = z
      .object({ registrationOpen: z.enum(['true', 'false']).optional(), labSessionMinutes: z.string().regex(/^\d{1,3}$/).optional(), platformName: z.string().max(60).optional() })
      .parse(req.body);
    for (const [key, value] of Object.entries(b)) if (value !== undefined) await prisma.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    await audit(req, 'admin.settings_update', undefined, b);
    res.json({ ok: true });
  }),
);

usersRouter.get(
  '/admin/audit',
  admin,
  ah(async (req, res) => {
    const action = typeof req.query.action === 'string' && req.query.action ? req.query.action : undefined;
    res.json(
      await prisma.auditLog.findMany({
        where: action ? { action: { contains: action } } : {},
        include: { actor: { select: { username: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
    );
  }),
);
