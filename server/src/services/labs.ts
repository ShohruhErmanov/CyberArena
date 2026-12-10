import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { HttpError } from '../lib/http.js';
import { dynamicFlag } from '../lib/game.js';
import { labDriver } from './labDrivers.js';
import { SIMULATED_LABS } from '../labsData.js';
import { invalidateGatewaySession } from '../gateway.js';

async function sessionMinutes() {
  const s = await prisma.platformSetting.findUnique({ where: { key: 'labSessionMinutes' } });
  return Number(s?.value ?? config.labSessionMinutes) || config.labSessionMinutes;
}

export async function startLabSession(userId: string, projectSlug: string) {
  const project = await prisma.labProject.findUnique({ where: { slug: projectSlug }, include: { challenges: true } });
  if (!project || !project.isActive) throw new HttpError(404, 'Lab topilmadi');
  if (SIMULATED_LABS.has(project.slug)) throw new HttpError(400, "Bu lab muhit talab qilmaydi: u to'g'ridan-to'g'ri brauzerda ishlaydi");

  // One active lab per student: stop any previous session first.
  const running = await prisma.labSession.findMany({ where: { userId, status: 'RUNNING' } });
  for (const s of running) await stopLabSession(s.id, 'STOPPED');

  const minutes = await sessionMinutes();
  const session = await prisma.labSession.create({
    data: { userId, projectId: project.id, driver: labDriver.name, expiresAt: new Date(Date.now() + minutes * 60_000) },
  });
  const flags: Record<string, string> = {};
  for (const c of project.challenges) if (c.flagType === 'DYNAMIC') flags[c.slug] = dynamicFlag(userId, c.slug);
  try {
    const t = await labDriver.start({ sessionId: session.id, app: project.slug, flags, basePath: `/s/${session.id}`, ttlSec: minutes * 60 });
    return prisma.labSession.update({ where: { id: session.id }, data: { targetHost: t.host, targetPort: t.port, handle: t.handle } });
  } catch (e) {
    console.error('lab start failed', e);
    await prisma.labSession.update({ where: { id: session.id }, data: { status: 'FAILED', endedAt: new Date() } });
    throw new HttpError(503, "Lab muhitini ishga tushirib bo'lmadi");
  }
}

export async function stopLabSession(id: string, status: 'STOPPED' | 'EXPIRED' = 'STOPPED') {
  const s = await prisma.labSession.findUnique({ where: { id } });
  if (!s || s.status !== 'RUNNING') return;
  await prisma.labSession.update({ where: { id }, data: { status, endedAt: new Date() } });
  invalidateGatewaySession(id);
  await labDriver.stop(id, s.handle).catch((e) => console.error('lab stop failed', e));
}

export async function resetLabSession(userId: string, id: string) {
  const s = await prisma.labSession.findFirst({ where: { id, userId, status: 'RUNNING' }, include: { project: true } });
  if (!s) throw new HttpError(404, 'Sessiya topilmadi');
  return startLabSession(userId, s.project.slug);
}

/**
 * GATEWAY_PUBLIC_URL may contain "{host}": it is replaced with the hostname the student
 * used to reach the platform (LAN IP, Tailscale IP, ...), so lab links work on every network.
 */
export function gatewayBase(reqHost?: string) {
  const host = (reqHost ?? '').toLowerCase();
  const safe = /^[a-z0-9.-]{1,253}$/.test(host) ? host : '127.0.0.1';
  return config.gatewayPublicUrl.replace('{host}', safe);
}

export function labAccessUrl(sessionId: string, userId: string, reqHost?: string) {
  const t = jwt.sign({ sid: sessionId, sub: userId, typ: 'lab-entry' }, config.gatewaySecret, { expiresIn: '2m', algorithm: 'HS256' });
  return `${gatewayBase(reqHost)}/s/${sessionId}/__enter?t=${encodeURIComponent(t)}`;
}

export async function sweepExpiredSessions() {
  const expired = await prisma.labSession.findMany({ where: { status: 'RUNNING', expiresAt: { lt: new Date() } } });
  for (const s of expired) await stopLabSession(s.id, 'EXPIRED');
  return expired.length;
}

export function startSweeper() {
  const t = setInterval(() => sweepExpiredSessions().catch((e) => console.error('sweep', e)), 30_000);
  t.unref();
}
