import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, HttpError } from '../lib/http.js';
import { requireAuth, signToken } from '../lib/auth.js';
import { rateLimit } from '../lib/cache.js';
import { audit } from '../lib/audit.js';
import { levelFor } from '../lib/game.js';

export const authRouter = Router();
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const registerSchema = z.object({
  email: z.string().email().max(120).transform((s) => s.toLowerCase()),
  username: z.string().regex(/^[a-zA-Z0-9_]{3,24}$/, "3-24 ta harf, raqam yoki _"),
  password: z.string().min(8).max(128),
});

export const publicUser = (u: { id: string; email: string; username: string; role: string; avatar: string | null; groupId?: string | null }) => ({
  id: u.id,
  email: u.email,
  username: u.username,
  role: u.role,
  avatar: u.avatar,
  groupId: u.groupId ?? null,
});

authRouter.post(
  '/register',
  rateLimit('register', 10, 3600, (r) => r.ip ?? ''),
  ah(async (req, res) => {
    const open = await prisma.platformSetting.findUnique({ where: { key: 'registrationOpen' } });
    if (open?.value === 'false') throw new HttpError(403, "Ro'yxatdan o'tish yopiq");
    const body = registerSchema.parse(req.body);
    const exists = await prisma.user.findFirst({ where: { OR: [{ email: body.email }, { username: body.username }] } });
    if (exists) throw new HttpError(409, 'Bu email yoki foydalanuvchi nomi band');
    const user = await prisma.user.create({
      data: {
        email: body.email,
        username: body.username,
        passwordHash: await bcrypt.hash(body.password, 10),
        role: 'STUDENT',
        profile: { create: {} },
      },
    });
    await audit(req, 'user.register', user.id, undefined, user.id);
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  }),
);

const loginSchema = z.object({ login: z.string().min(1).max(120), password: z.string().min(1).max(128) });

authRouter.post(
  '/login',
  rateLimit('login', 10, 300, (r) => `${r.ip}:${String(r.body?.login ?? '').toLowerCase()}`),
  ah(async (req, res) => {
    const { login, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findFirst({ where: { OR: [{ email: login.toLowerCase() }, { username: login }] } });
    // Constant-ish work on unknown users and a single generic error (no user enumeration).
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, "Login yoki parol noto'g'ri");
    if (!user.isActive) throw new HttpError(403, 'Akkaunt bloklangan');
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await audit(req, 'user.login', user.id, undefined, user.id);
    res.json({ token: signToken(user), user: publicUser(user) });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  ah(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id }, include: { profile: true, group: true } });
    const xp = user.profile?.xp ?? 0;
    res.json({
      user: publicUser(user),
      profile: user.profile ? { ...user.profile, levelInfo: levelFor(xp) } : null,
      group: user.group ? { id: user.group.id, name: user.group.name } : null,
    });
  }),
);
