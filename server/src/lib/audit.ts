import type { Request } from 'express';
import { prisma } from './prisma.js';

export async function audit(req: Request | null, action: string, target?: string, meta?: Record<string, unknown>, actorId?: string) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actorId ?? req?.user?.id ?? null,
        action,
        target: target ?? null,
        meta: (meta ?? undefined) as object | undefined,
        ip: req?.ip ?? null,
      },
    });
  } catch (e) {
    console.error('audit failed', e);
  }
}
