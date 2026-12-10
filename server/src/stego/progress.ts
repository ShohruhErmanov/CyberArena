// Steganography Lab progressi. Alohida jadval yo'q: mavjud ModuleProgress ishlatiladi.
//   <modul>               — viktorina (umumiy kurs dvigateli yozadi)
//   task:<modul>:<vazifa> — interaktiv vazifa
//   challenge:<slug>      — topshiriq urinishlari; hisobot uchun oxirgi ball
import { prisma } from '../lib/prisma.js';
import { EXERCISES, MODULES, STEGO_LAB_SLUG, TASKS } from './content.js';

export const taskKey = (moduleKey: string, task: string) => `task:${moduleKey}:${task}`;
export const challengeKey = (slug: string) => `challenge:${slug}`;

export interface ModuleState {
  key: string;
  quizPassed: boolean;
  tasksDone: number;
  tasksTotal: number;
  completed: boolean;
}

/** `passed` — passedAt to'ldirilgan ModuleProgress kalitlari. */
export function moduleStates(passed: Set<string>): ModuleState[] {
  return MODULES.map((m) => {
    const tasks = TASKS[m.key];
    const tasksDone = tasks.filter((t) => passed.has(taskKey(m.key, t.key))).length;
    const quizPassed = passed.has(m.key);
    return { key: m.key, quizPassed, tasksDone, tasksTotal: tasks.length, completed: quizPassed && tasksDone === tasks.length };
  });
}

export async function passedKeys(userId: string) {
  const rows = await prisma.moduleProgress.findMany({ where: { userId, labSlug: STEGO_LAB_SLUG, passedAt: { not: null } }, select: { moduleKey: true } });
  return new Set(rows.map((r) => r.moduleKey));
}

export async function allModulesCompleted(userId: string) {
  return moduleStates(await passedKeys(userId)).every((m) => m.completed);
}

/** Nishon sharti: 6 modul yakunlangan va 8 topshiriqning hammasi XP daftarida yechilgan. */
export async function stegoLabCompleted(userId: string) {
  const ids = (await prisma.labChallenge.findMany({ where: { slug: { in: EXERCISES.map((e) => e.slug) } }, select: { id: true } })).map((c) => c.id);
  if (ids.length < EXERCISES.length) return false;
  const solved = await prisma.xPTransaction.count({ where: { userId, source: 'CHALLENGE', refId: { in: ids } } });
  return solved >= ids.length && allModulesCompleted(userId);
}

export async function recordAttempt(userId: string, moduleKey: string, score: number, total: number, passed: boolean, keepLast = false) {
  const key = { userId_labSlug_moduleKey: { userId, labSlug: STEGO_LAB_SLUG, moduleKey } };
  const prev = await prisma.moduleProgress.findUnique({ where: key });
  return prisma.moduleProgress.upsert({
    where: key,
    create: { userId, labSlug: STEGO_LAB_SLUG, moduleKey, bestScore: score, total, attempts: 1, passedAt: passed ? new Date() : null },
    update: { bestScore: keepLast ? score : Math.max(prev?.bestScore ?? 0, score), total, attempts: { increment: 1 }, ...(passed && !prev?.passedAt ? { passedAt: new Date() } : {}) },
  });
}
