import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { setTerminalBackend, type TerminalBackend } from '../src/missions/terminal.js';
import { GHOST_SHELL_BADGE, GHOST_SHELL_MISSIONS, GHOST_SHELL_SLUG } from '../src/missions/ghostShell.js';
import type { Task } from '../src/missions/types.js';

// Soxta lab-runner: haqiqiy konteyner o'rniga sessiyaga xos "to'g'ri javob"larni saqlaydi.
const live = new Map<string, Record<string, string>>();
const calls: string[] = [];
const fake: TerminalBackend = {
  enabled: true,
  async create(id) { live.set(id, {}); calls.push(`create:${id}`); return { handle: 'fake' }; },
  async destroy(id) { live.delete(id); calls.push(`destroy:${id}`); },
  async check(id, task, answer) {
    if (!live.has(id)) throw new Error('not running');
    calls.push(`check:${task}`);
    return answer === 'WRONG' ? { ok: false, message: 'Javob mos kelmadi' } : { ok: true, message: "To'g'ri" };
  },
  async attach() { throw new Error('not in tests'); },
  async resize() {},
};

let s: Awaited<ReturnType<typeof startServers>>;
let student: string, other: string, studentId: string;
const ids: Record<number, string> = {};
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const submit = (tok: string, mid: string, key: string, answer: unknown) => request(s.server).post(`/api/missions/missions/${mid}/tasks/${key}/submit`).set(auth(tok)).send({ answer });
const answerFor = (t: Task) => (t.type === 'terminal' ? { value: t.input ? 'ok-answer' : '' } : t.type === 'mcq' || t.type === 'defense' ? { selected: t.correct } : null);

beforeAll(async () => {
  setTerminalBackend(fake);
  s = await startServers();
  const mk = async (u: string) => (await prisma.user.upsert({ where: { username: u }, update: {}, create: { username: u, email: `${u}@test.io`, role: 'STUDENT', passwordHash: await bcrypt.hash('TermStudent1!', 10), profile: { create: {} } } })).id;
  studentId = await mk('term_student');
  const otherId = await mk('term_other');
  await prisma.terminalSession.deleteMany({ where: { userId: { in: [studentId, otherId] } } });
  await prisma.missionSubmission.deleteMany({ where: { userId: { in: [studentId, otherId] } } });
  await prisma.missionProgress.deleteMany({ where: { userId: { in: [studentId, otherId] } } });
  student = await login(s.server, 'term_student', 'TermStudent1!');
  other = await login(s.server, 'term_other', 'TermStudent1!');
  const c = await prisma.missionCampaign.findUniqueOrThrow({ where: { slug: GHOST_SHELL_SLUG }, include: { missions: true } });
  for (const m of c.missions) ids[m.order] = m.id;
});
afterAll(async () => {
  await s.close();
  await prisma.$disconnect();
});

describe('Operation Ghost Shell — Linux terminal missions', () => {
  it('is seeded with 5 terminal missions and only the first is open', async () => {
    const r = await request(s.server).get(`/api/missions/campaigns/${GHOST_SHELL_SLUG}`).set(auth(student));
    expect(r.status).toBe(200);
    expect(r.body.missions.map((m: { xpReward: number }) => m.xpReward)).toEqual([120, 180, 220, 260, 400]);
    expect(r.body.missions[1].state).toBe('locked');
    expect((await request(s.server).post(`/api/missions/missions/${ids[2]}/terminal`).set(auth(student))).status).toBe(403);
  });

  it('exposes terminal info but no answer keys', async () => {
    const r = await request(s.server).get(`/api/missions/missions/${ids[1]}`).set(auth(student));
    expect(r.body.terminal).toEqual({ enabled: true, session: null });
    const t = r.body.mission.stages[0].tasks.find((x: { type: string }) => x.type === 'terminal');
    expect(t).toMatchObject({ input: true });
    expect(JSON.stringify(r.body)).not.toMatch(/"correct"|"accept"/);
  });

  it('requires a running terminal before terminal tasks can be checked', async () => {
    await submit(student, ids[1], 'ls-flag', { selected: ['a'] });
    const r = await submit(student, ids[1], 'hidden-note', { value: 'GS-1234' });
    expect(r.status).toBe(409);
  });

  it('starts one terminal per student, resumes it, and checks answers inside the container', async () => {
    const a = await request(s.server).post(`/api/missions/missions/${ids[1]}/terminal`).set(auth(student));
    expect(a.status).toBe(201);
    const b = await request(s.server).post(`/api/missions/missions/${ids[1]}/terminal`).set(auth(student));
    expect(b.body.resumed).toBe(true);
    const wrong = await submit(student, ids[1], 'hidden-note', { value: 'WRONG' });
    expect(wrong.body.correct).toBe(false);
    expect((await submit(student, ids[1], 'hidden-note', { value: '' })).status).toBe(400);
    const right = await submit(student, ids[1], 'hidden-note', { value: 'GS-ABCD' });
    expect(right.body.correct).toBe(true);
    expect(calls.filter((c) => c === 'check:hidden-note')).toHaveLength(2);
    // Boshqa talaba bu sessiyani ishlata olmaydi.
    expect((await submit(other, ids[1], 'hidden-note', { value: 'GS-ABCD' })).status).toBe(409);
  });

  it('reset recreates the environment; completing the mission grants XP once and stops the container', async () => {
    const before = calls.filter((c) => c.startsWith('destroy')).length;
    await request(s.server).post(`/api/missions/missions/${ids[1]}/terminal`).set(auth(student)).send({ reset: true });
    expect(calls.filter((c) => c.startsWith('destroy')).length).toBe(before + 1);
    let last: request.Response | undefined;
    for (const st of GHOST_SHELL_MISSIONS[0].stages) for (const t of st.tasks) last = await submit(student, ids[1], t.key, answerFor(t as Task));
    expect(last!.body.missionCompleted).toBe(true);
    expect(last!.body.xpAwarded).toBe(120);
    expect(await prisma.terminalSession.count({ where: { userId: studentId, status: 'RUNNING' } })).toBe(0);
    expect(await prisma.xPTransaction.count({ where: { userId: studentId, source: 'MISSION', refId: ids[1] } })).toBe(1);
  });

  it('completes the whole campaign and awards the Ghost Shell badge', async () => {
    for (const order of [2, 3, 4, 5]) {
      expect((await request(s.server).post(`/api/missions/missions/${ids[order]}/terminal`).set(auth(student))).status).toBe(201);
      let last: request.Response | undefined;
      for (const st of GHOST_SHELL_MISSIONS[order - 1].stages) for (const t of st.tasks) last = await submit(student, ids[order], t.key, answerFor(t as Task));
      expect(last!.body.missionCompleted).toBe(true);
    }
    expect(await prisma.userAchievement.count({ where: { userId: studentId, achievement: { key: GHOST_SHELL_BADGE } } })).toBe(1);
  });

  it('reports the terminal as unavailable when Docker mode is off', async () => {
    setTerminalBackend({ ...fake, enabled: false });
    const r = await request(s.server).post(`/api/missions/missions/${ids[1]}/terminal`).set(auth(other));
    expect(r.status).toBe(503);
    setTerminalBackend(fake);
  });
});
