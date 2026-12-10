import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { sweepTeacherLabSessions } from '../src/teacherLabs.js';

let s: Awaited<ReturnType<typeof startServers>>;
let admin: string, mentor: string, mentor2: string, student: string;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  s = await startServers();
  admin = await login(s.server, 'admin', 'Admin123!');
  mentor = await login(s.server, 'mentor', 'Mentor123!');
  student = await login(s.server, 'alice', 'Student123!');
  const bcrypt = (await import('bcryptjs')).default;
  await prisma.user.upsert({
    where: { username: 'mentor_two' },
    update: {},
    create: { username: 'mentor_two', email: 'mentor_two@test.io', role: 'MENTOR', passwordHash: await bcrypt.hash('MentorTwo123!', 10), profile: { create: {} } },
  });
  mentor2 = await login(s.server, 'mentor_two', 'MentorTwo123!');
});
afterAll(async () => {
  await s.close();
  await prisma.$disconnect();
});

const launch = (t: string, key: string, body: object = {}) => request(s.server).post(`/api/teacher-labs/${key}/launch`).set(auth(t)).send(body);

describe('Teacher labs — permissions', () => {
  it('rejects anonymous and student access server-side', async () => {
    expect((await request(s.server).get('/api/teacher-labs')).status).toBe(401);
    expect((await request(s.server).get('/api/teacher-labs').set(auth(student))).status).toBe(403);
    expect((await launch(student, 'sql')).status).toBe(403);
    expect((await request(s.server).get('/api/teacher-labs/sql').set(auth(student))).status).toBe(403);
  });

  it('lists 10 labs for mentors with 3 available and the rest marked unavailable', async () => {
    const r = await request(s.server).get('/api/teacher-labs').set(auth(mentor));
    expect(r.status).toBe(200);
    expect(r.body.labs).toHaveLength(10);
    const avail = r.body.labs.filter((l: { available: boolean }) => l.available).map((l: { key: string }) => l.key);
    expect(avail.sort()).toEqual(['csrf', 'sql', 'xss']);
    expect((await launch(mentor, 'ssrf')).status).toBe(409);
  });

  it('only admins can enable/disable labs; disabled labs cannot be launched', async () => {
    expect((await request(s.server).patch('/api/teacher-labs/xss').set(auth(mentor)).send({ enabled: false })).status).toBe(403);
    const sess = await launch(mentor, 'xss');
    expect(sess.status).toBe(201);
    expect((await request(s.server).patch('/api/teacher-labs/xss').set(auth(admin)).send({ enabled: false })).status).toBe(200);
    expect((await launch(mentor, 'xss')).status).toBe(403);
    // Disabling terminates running demos.
    expect((await request(s.server).post(`/api/teacher-labs/sessions/${sess.body.id}/reset`).set(auth(mentor))).status).toBe(410);
    await request(s.server).patch('/api/teacher-labs/xss').set(auth(admin)).send({ enabled: true });
    expect((await launch(mentor, 'xss')).status).toBe(201);
  });

  it('mentors can launch only for their own groups; admin for any', async () => {
    const own = await prisma.group.findFirstOrThrow({ where: { mentor: { username: 'mentor' } } });
    expect((await launch(mentor, 'sql', { groupId: own.id })).status).toBe(201);
    expect((await launch(mentor2, 'sql', { groupId: own.id })).status).toBe(403);
    expect((await launch(admin, 'sql', { groupId: own.id })).status).toBe(201);
  });

  it("other mentors cannot see or control someone else's session; admin can", async () => {
    const sess = (await launch(mentor, 'csrf')).body;
    expect((await request(s.server).get(`/api/teacher-labs/sessions/${sess.id}`).set(auth(mentor2))).status).toBe(404);
    expect((await request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/run`).set(auth(mentor2)).send({ scenario: 'valid' })).status).toBe(404);
    expect((await request(s.server).get(`/api/teacher-labs/sessions/${sess.id}`).set(auth(admin))).status).toBe(200);
    expect((await request(s.server).get(`/api/teacher-labs/sessions/${sess.id}`).set(auth(student))).status).toBe(403);
  });
});

describe('Teacher labs — demo lifecycle', () => {
  it('SQL demo: protection OFF changes state, reset restores it, protection ON blocks it', async () => {
    const sess = (await launch(mentor, 'sql')).body;
    const run = (scenario: string) => request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/run`).set(auth(mentor)).send({ scenario });

    const apos = await run('apostrophe');
    expect(apos.body.result.response.status).toBe(500);
    const logic = await run('logic');
    expect(logic.body.result.response.body).toHaveLength(4);
    const mod = await run('modify');
    expect(mod.body.session.state.rows.find((r: { id: number }) => r.id === 3).rol).toBe('admin');

    const reset = await request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/reset`).set(auth(mentor));
    expect(reset.body.state.rows.find((r: { id: number }) => r.id === 3).rol).toBe('mijoz');
    expect(reset.body.protection).toBe(false);

    await request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/protection`).set(auth(mentor)).send({ enabled: true });
    const safe = await run('logic');
    expect(safe.body.result.query.text).toContain('$1');
    expect(safe.body.result.response.body).toHaveLength(0);
    expect((await run('apostrophe')).body.result.response.status).toBe(200);
    expect((await run('modify')).body.session.state.rows.find((r: { id: number }) => r.id === 3).rol).toBe('mijoz');
    expect((await run('nope')).status).toBe(400);
  });

  it('XSS demo never ships executable markup when protection is ON, and stores comments per session', async () => {
    const sess = (await launch(mentor, 'xss')).body;
    const run = (scenario: string) => request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/run`).set(auth(mentor)).send({ scenario });
    const off = await run('active');
    expect(off.body.result.verdict.safe).toBe(false);
    await request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/protection`).set(auth(mentor)).send({ enabled: true });
    const on = await run('active');
    expect(on.body.result.response.body.html).not.toMatch(/<img/i);
    expect(on.body.result.verdict.safe).toBe(true);
    expect(on.body.session.state.comments).toHaveLength(4);
    // No scenario input contains runnable code.
    const d = await request(s.server).get('/api/teacher-labs/xss').set(auth(mentor));
    for (const sc of d.body.scenarios) expect(sc.input).not.toMatch(/\b(alert|eval|fetch|document|cookie)\b|\w+\(/i);
  });

  it('CSRF demo: OFF accepts forged-like request, ON rejects with the real validator', async () => {
    const sess = (await launch(mentor, 'csrf')).body;
    const run = (scenario: string) => request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/run`).set(auth(mentor)).send({ scenario });
    const off = await run('missing-token');
    expect(off.body.result.response.status).toBe(200);
    expect(off.body.session.state.balance).toBe(1150);
    expect((await run('expired')).body.result.response.status).toBe(401);
    await request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/protection`).set(auth(mentor)).send({ enabled: true });
    const on = await run('missing-token');
    expect(on.body.result.response.status).toBe(403);
    expect(on.body.session.state.balance).toBe(1150);
    expect(on.body.result.request.url.startsWith('https://bank.lab.local/')).toBe(true);
  });

  it('sessions are isolated from each other and from platform data', async () => {
    const a = (await launch(mentor, 'sql')).body;
    const b = (await launch(admin, 'sql')).body;
    await request(s.server).post(`/api/teacher-labs/sessions/${a.id}/run`).set(auth(mentor)).send({ scenario: 'modify' });
    const bView = await request(s.server).get(`/api/teacher-labs/sessions/${b.id}`).set(auth(admin));
    expect(bView.body.state.rows.find((r: { id: number }) => r.id === 3).rol).toBe('mijoz');
    // Synthetic only: no platform usernames or emails leak into demo state.
    const users = await prisma.user.findMany({ select: { email: true } });
    const blob = JSON.stringify(bView.body);
    for (const u of users) expect(blob).not.toContain(u.email);
    expect(blob).not.toMatch(/eyJ[\w-]+\./);
  });

  it('does not award XP or touch student challenge progress', async () => {
    const me = await prisma.user.findUniqueOrThrow({ where: { username: 'mentor' }, include: { profile: true } });
    const before = { xp: me.profile?.xp ?? 0, tx: await prisma.xPTransaction.count({ where: { userId: me.id } }) };
    const sess = (await launch(mentor, 'csrf')).body;
    for (const sc of ['valid', 'missing-token', 'rotated']) await request(s.server).post(`/api/teacher-labs/sessions/${sess.id}/run`).set(auth(mentor)).send({ scenario: sc });
    const after = await prisma.user.findUniqueOrThrow({ where: { id: me.id }, include: { profile: true } });
    expect(after.profile?.xp ?? 0).toBe(before.xp);
    expect(await prisma.xPTransaction.count({ where: { userId: me.id } })).toBe(before.tx);
  });

  it('terminate clears state and blocks further actions; one active demo per lab; cap enforced', async () => {
    const first = (await launch(mentor2, 'sql')).body;
    const second = (await launch(mentor2, 'sql')).body;
    expect((await request(s.server).get(`/api/teacher-labs/sessions/${first.id}`).set(auth(mentor2))).body.status).toBe('TERMINATED');
    const del = await request(s.server).delete(`/api/teacher-labs/sessions/${second.id}`).set(auth(mentor2));
    expect(del.body.status).toBe('TERMINATED');
    expect(del.body.state).toEqual({});
    expect((await request(s.server).post(`/api/teacher-labs/sessions/${second.id}/run`).set(auth(mentor2)).send({ scenario: 'normal' })).status).toBe(410);

    expect((await launch(mentor2, 'sql')).status).toBe(201);
    expect((await launch(mentor2, 'xss')).status).toBe(201);
    expect((await launch(mentor2, 'csrf')).status).toBe(201);
    // Cap of 3: a 4th distinct lab would exceed it — simulate by creating an extra active row.
    const me2 = await prisma.user.findUniqueOrThrow({ where: { username: 'mentor_two' } });
    await prisma.teacherLabSession.create({ data: { labKey: 'idor', instructorId: me2.id, state: {}, expiresAt: new Date(Date.now() + 60_000) } });
    expect((await launch(mentor2, 'sql')).status).toBe(429);
  });

  it('expired sessions are swept and their state cleared', async () => {
    const sess = (await launch(admin, 'xss')).body;
    await prisma.teacherLabSession.update({ where: { id: sess.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await sweepTeacherLabSessions()).toBeGreaterThanOrEqual(1);
    const row = await prisma.teacherLabSession.findUniqueOrThrow({ where: { id: sess.id } });
    expect(row.status).toBe('EXPIRED');
    expect(row.state).toEqual({});
  });
});
