import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import type { Role } from '@prisma/client';
import { config } from '../config.js';
import { prisma } from './prisma.js';
import { HttpError } from './http.js';

export interface AuthUser {
  id: string;
  role: Role;
  username: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(u: AuthUser) {
  return jwt.sign({ sub: u.id, role: u.role, username: u.username }, config.jwtSecret, {
    expiresIn: '12h',
    algorithm: 'HS256',
  });
}

export async function verifyToken(token: string): Promise<AuthUser> {
  const p = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
  // Always re-check the database so deactivated users / role changes apply immediately.
  const user = await prisma.user.findUnique({ where: { id: String(p.sub) }, select: { id: true, role: true, username: true, isActive: true } });
  if (!user || !user.isActive) throw new HttpError(401, 'Akkaunt bloklangan');
  return { id: user.id, role: user.role, username: user.username };
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) throw new HttpError(401, 'Tizimga kirish talab qilinadi');
    req.user = await verifyToken(h.slice(7));
    next();
  } catch (e) {
    next(e instanceof HttpError ? e : new HttpError(401, "Token noto'g'ri yoki muddati tugagan"));
  }
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new HttpError(401, 'Tizimga kirish talab qilinadi'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, "Ruxsat yo'q"));
    next();
  };
