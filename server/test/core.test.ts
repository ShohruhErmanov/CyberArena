import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { stopLabSession } from '../src/services/labs.js';

let s: Awaited<ReturnType<typeof startServers>>;
let admin: string, mentor: string, alice: string, bob: string;

beforeAll(async () => {
  s = await startServers();
  admin = await login(s.server, 'admin', 'Admin123!');
  mentor = await login(s.server, 'mentor@cyberarena.local', 'Mentor123!');
  alice = await login(s.server, 'alice', 'Student123!');
  bob = await login(s.server, 'bob', 'Student123!');
});
afterAll(async () => {
  for (const l of await prisma.labSession.findMany({ where: { status: 'RUNNING' } })) await stopLabSession(l.id);
  await s.close();
  await prisma.$disconnect();
});

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

describe('auth & roles', () => {
  it('registers, logs in and returns profile', async () => {
    const r = await request(s.server).post('/api/auth/register').send({ email: 'eve@test.io', username: 'eve_test', password: 'SuperSecret1' });
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('STUDENT');
    const me = await request(s.server).get('/api/auth/me').set(auth(r.body.token));
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('eve_test');
    expect(me.body.profile.levelInfo.name).toBe('Skript havaskori');
  });

  it('rejects bad credentials with a generic error and duplicate registration', async () => {
    const bad = await request(s.server).post('/api/auth/login').send({ login: 'nobody', password: 'x' });
    const wrong = await request(s.server).post('/api/auth/login').send({ login: 'alice', password: 'wrong-password' });
    expect(bad.status).toBe(401);
    expect(wrong.body.error).toBe(bad.body.error);
    const dup = await request(s.server).post('/api/auth/register').send({ email: 'eve@test.io', username: 'eve_test', password: 'SuperSecret1' });
    expect(dup.status).toBe(409);
  });

  it('cannot self-register as admin (role ignored)', async () => {
    const r = await request(s.server).post('/api/auth/register').send({ email: 'x@test.io', username: 'sneaky', password: 'SuperSecret1', role: 'ADMIN' });
    expect(r.body.user.role).toBe('STUDENT');
  });

  it('enforces role permissions', async () => {
    expect((await request(s.server).get('/api/users/students')).status).toBe(401);
    expect((await request(s.server).get('/api/users/students').set(auth(alice))).status).toBe(403);
    expect((await request(s.server).get('/api/users/students').set(auth(mentor))).status).toBe(200);
    expect((await request(s.server).get('/api/users/admin/users').set(auth(mentor))).status).toBe(403);
    expect((await request(s.server).get('/api/users/admin/users').set(auth(admin))).status).toBe(200);
    expect((await request(s.server).post('/api/bounty/reports/x/decision').set(auth(alice)).send({ decision: 'APPROVE' })).status).toBe(403);
  });

  it('lets an admin reset a user password; the user then logs in with the new one', async () => {
    const users = await request(s.server).get('/api/users/admin/users').set(auth(admin));
    const carol = users.body.find((u: { username: string }) => u.username === 'carol');
    // Mentor cannot reset passwords.
    expect((await request(s.server).post(`/api/users/admin/users/${carol.id}/reset-password`).set(auth(mentor))).status).toBe(403);
    // Admin generates a temporary password.
    const r = await request(s.server).post(`/api/users/admin/users/${carol.id}/reset-password`).set(auth(admin));
    expect(r.status).toBe(200);
    expect(r.body.temporaryPassword).toMatch(/.{10,}/);
    expect((await request(s.server).post('/api/auth/login').send({ login: 'carol', password: 'Student123!' })).status).toBe(401);
    const relog = await request(s.server).post('/api/auth/login').send({ login: 'carol', password: r.body.temporaryPassword });
    expect(relog.status).toBe(200);
    // Admin can also set an explicit password.
    await request(s.server).post(`/api/users/admin/users/${carol.id}/reset-password`).set(auth(admin)).send({ password: 'Student123!' });
    expect((await request(s.server).post('/api/auth/login').send({ login: 'carol', password: 'Student123!' })).status).toBe(200);
  });

  it('never exposes flag hashes', async () => {
    const r = await request(s.server).get('/api/challenges').set(auth(alice));
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.body)).not.toContain('flagHash');
  });
});

describe('challenges & XP', () => {
  it('verifies static flag, awards XP once, blocks duplicates (including concurrent)', async () => {
    const c = await prisma.labChallenge.findUniqueOrThrow({ where: { slug: 'warmup-encoding' } });
    const wrong = await request(s.server).post(`/api/challenges/${c.id}/submit`).set(auth(alice)).send({ flag: 'CA{nope}' });
    expect(wrong.body.correct).toBe(false);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => request(s.server).post(`/api/challenges/${c.id}/submit`).set(auth(alice)).send({ flag: 'CA{enc0d1ng_1s_n0t_crypt0}' })),
    );
    expect(results.every((r) => r.body.correct)).toBe(true);
    expect(results.filter((r) => r.body.xpAwarded === 100)).toHaveLength(1);
    const ledger = await prisma.xPTransaction.count({ where: { refId: c.id, source: 'CHALLENGE' } });
    expect(ledger).toBe(1);

    const again = await request(s.server).post(`/api/challenges/${c.id}/submit`).set(auth(alice)).send({ flag: 'CA{enc0d1ng_1s_n0t_crypt0}' });
    expect(again.body.alreadySolved).toBe(true);
    expect(again.body.xpAwarded).toBe(0);
  });

  it('unlocks First Blood and keeps profile XP consistent with the ledger', async () => {
    const u = await prisma.user.findUniqueOrThrow({ where: { username: 'alice' }, include: { profile: true, achievements: { include: { achievement: true } } } });
    expect(u.achievements.map((a) => a.achievement.key)).toContain('FIRST_BLOOD');
    const sum = await prisma.xPTransaction.aggregate({ where: { userId: u.id }, _sum: { amount: true } });
    expect(u.profile!.xp).toBe(sum._sum.amount);
    const notes = await request(s.server).get('/api/users/notifications').set(auth(alice));
    expect(notes.body.some((n: { type: string }) => n.type === 'ACHIEVEMENT')).toBe(true);
  });

  it('mentor can create a challenge with fixed XP per difficulty', async () => {
    const r = await request(s.server)
      .post('/api/challenges')
      .set(auth(mentor))
      .send({ title: 'Mentor Test', description: 'A test challenge for students.', category: 'Misc', difficulty: 'HARD', flag: 'CA{mentor}', status: 'VERIFIED' });
    expect(r.status).toBe(201);
    expect(r.body.xpReward).toBe(500);
    const solve = await request(s.server).post(`/api/challenges/${r.body.id}/submit`).set(auth(bob)).send({ flag: 'CA{mentor}' });
    expect(solve.body.xpAwarded).toBe(500);
    expect((await request(s.server).post('/api/challenges').set(auth(alice)).send({})).status).toBe(403);
  });

  it('accepts flags typed without the CA{ } wrapper or with surrounding text, rejects wrong ones', async () => {
    const dave = await login(s.server, 'dave', 'Student123!');
    const c = await prisma.labChallenge.findUniqueOrThrow({ where: { slug: 'warmup-encoding' } });
    const wrong = await request(s.server).post(`/api/challenges/${c.id}/submit`).set(auth(dave)).send({ flag: 'enc0d1ng_wrong' });
    expect(wrong.body.correct).toBe(false);
    const inner = await request(s.server).post(`/api/challenges/${c.id}/submit`).set(auth(dave)).send({ flag: ' enc0d1ng_1s_n0t_crypt0 ' });
    expect(inner.body.correct).toBe(true);
    expect(inner.body.xpAwarded).toBe(100);
  });
});

describe('flag input normalisation', () => {
  it('builds candidates from common student input shapes', async () => {
    const { flagCandidates } = await import('../src/routes/challenges.js');
    expect(flagCandidates('shop_xss_abc')).toContain('CA{shop_xss_abc}');
    expect(flagCandidates('ca{shop_xss_abc}')).toContain('CA{shop_xss_abc}');
    expect(flagCandidates('<!-- moderator-bot: isbot=CA{shop_xss_abc} -->')).toContain('CA{shop_xss_abc}');
    expect(flagCandidates('"CA{shop_xss_abc}"')).toContain('CA{shop_xss_abc}');
  });
});

describe('lab isolation & dynamic flags', () => {
  it('starts an isolated lab, gates access via the gateway and verifies per-user flags', async () => {
    const start = await request(s.server).post('/api/labs/vulnshop/sessions').set(auth(bob));
    expect(start.status).toBe(201);
    const url = new URL(start.body.accessUrl);
    const sid = start.body.session.id;

    // No credential -> denied.
    const anon = await fetch(`${s.gatewayUrl}/s/${sid}/`);
    expect(anon.status).toBe(401);

    // Another user's entry link cannot open bob's session.
    const aliceStart = await request(s.server).post('/api/labs/vulnblog/sessions').set(auth(alice));
    const aliceUrl = new URL(aliceStart.body.accessUrl);
    const cross = await fetch(`${s.gatewayUrl}/s/${sid}/__enter${aliceUrl.search}`, { redirect: 'manual' });
    expect(cross.status).toBe(403);

    const enter = await fetch(`${s.gatewayUrl}${url.pathname}${url.search}`, { redirect: 'manual' });
    expect(enter.status).toBe(302);
    const cookie = enter.headers.get('set-cookie')!.split(';')[0];
    const home = await fetch(`${s.gatewayUrl}/s/${sid}/`, { headers: { cookie } });
    expect(home.status).toBe(200);
    expect(await home.text()).toContain('VulnShop');

    // Bob exploits the IDOR in his own sandbox and gets HIS flag.
    const order = await (await fetch(`${s.gatewayUrl}/s/${sid}/orders/1001`, { headers: { cookie } })).text();
    const flag = order.match(/CA\{[a-z_0-9]+\}/)![0];
    const ch = await prisma.labChallenge.findUniqueOrThrow({ where: { slug: 'shop-idor' } });

    // Bob's flag is useless to Alice (per-user dynamic flags).
    const shared = await request(s.server).post(`/api/challenges/${ch.id}/submit`).set(auth(alice)).send({ flag });
    expect(shared.body.correct).toBe(false);
    const ok = await request(s.server).post(`/api/challenges/${ch.id}/submit`).set(auth(bob)).send({ flag });
    expect(ok.body.correct).toBe(true);
    expect(ok.body.xpAwarded).toBe(150);

    // Stopping the session revokes gateway access.
    expect((await request(s.server).delete(`/api/labs/sessions/${sid}`).set(auth(bob))).status).toBe(200);
    const after = await fetch(`${s.gatewayUrl}/s/${sid}/`, { headers: { cookie } });
    expect(after.status).toBe(410);
  });

  it('a student cannot control another student\'s lab session', async () => {
    const active = await prisma.labSession.findFirstOrThrow({ where: { status: 'RUNNING', user: { username: 'alice' } } });
    expect((await request(s.server).delete(`/api/labs/sessions/${active.id}`).set(auth(bob))).status).toBe(404);
    expect((await request(s.server).post(`/api/labs/sessions/${active.id}/access`).set(auth(bob))).status).toBe(404);
  });
});

describe('bug bounty', () => {
  it('runs the full workflow with correct rewards and no double rewards', async () => {
    const lab = await prisma.labProject.findUniqueOrThrow({ where: { slug: 'vulnbank' } });
    const report = {
      title: 'CSRF on email change',
      labProjectId: lab.id,
      category: 'CSRF',
      severity: 'HIGH',
      explanation: 'The email change endpoint accepts cross-site form posts without any anti-CSRF token.',
      impact: 'Account takeover via email change.',
      evidence: 'POST /settings/email accepted from a foreign origin.',
      remediation: 'Add CSRF tokens and SameSite=Strict cookies.',
    };
    const r = await request(s.server).post('/api/bounty/reports').set(auth(bob)).send(report);
    expect(r.status).toBe(201);
    expect(r.body.status).toBe('SUBMITTED');
    expect((await request(s.server).post('/api/bounty/reports').set(auth(bob)).send(report)).status).toBe(409);
    expect((await request(s.server).post('/api/bounty/reports').set(auth(mentor)).send(report)).status).toBe(403);

    const before = await prisma.studentProfile.findFirstOrThrow({ where: { user: { username: 'bob' } } });
    expect((await request(s.server).post(`/api/bounty/reports/${r.body.id}/review`).set(auth(mentor))).body.status).toBe('REVIEWING');
    const decided = await request(s.server)
      .post(`/api/bounty/reports/${r.body.id}/decision`)
      .set(auth(mentor))
      .send({ decision: 'APPROVE', goodExplanation: true, correctImpact: true, goodRemediation: true });
    expect(decided.status).toBe(200);
    expect(decided.body.status).toBe('REWARDED');
    expect(decided.body.reward.bountyPoints).toBe(700);
    expect(decided.body.reward.bonusXp).toBe(100);

    const again = await request(s.server).post(`/api/bounty/reports/${r.body.id}/reward`).set(auth(mentor));
    expect(again.status).toBe(409);
    const redecide = await request(s.server).post(`/api/bounty/reports/${r.body.id}/decision`).set(auth(mentor)).send({ decision: 'APPROVE' });
    expect(redecide.status).toBe(409);

    const after = await prisma.studentProfile.findFirstOrThrow({ where: { user: { username: 'bob' } } });
    expect(after.bountyPoints - before.bountyPoints).toBe(700);
    // XP and bounty points are separate: bonus XP (100) + Bug Hunter achievement (50).
    expect(after.xp - before.xp).toBe(150);
  });

  it('rejects reports without rewards', async () => {
    const lab = await prisma.labProject.findUniqueOrThrow({ where: { slug: 'vulnshop' } });
    const r = await request(s.server).post('/api/bounty/reports').set(auth(alice)).send({
      title: 'Not really a bug',
      labProjectId: lab.id,
      category: 'Other',
      severity: 'LOW',
      explanation: 'The footer has a typo which is not a vulnerability at all.',
      impact: 'None really.',
      evidence: 'Screenshot of footer.',
      remediation: 'Fix the typo please.',
    });
    const d = await request(s.server).post(`/api/bounty/reports/${r.body.id}/decision`).set(auth(mentor)).send({ decision: 'REJECT', note: 'Not a security issue' });
    expect(d.body.status).toBe('REJECTED');
    expect(d.body.reward).toBeNull();
  });
});

describe('leaderboards', () => {
  it('returns real ranked data for every board', async () => {
    for (const board of ['global', 'weekly', 'monthly', 'group', 'bounty', 'ctf', 'kahoot']) {
      const r = await request(s.server).get(`/api/leaderboard?board=${board}`).set(auth(alice));
      expect(r.status).toBe(200);
      expect(Array.isArray(r.body)).toBe(true);
    }
    const g = await request(s.server).get('/api/leaderboard?board=global').set(auth(alice));
    const scores = g.body.map((x: { score: number }) => x.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    const bobRow = g.body.find((x: { user: { username: string } }) => x.user.username === 'bob');
    expect(bobRow.bountyPoints).toBe(700);
    expect(bobRow.verifiedVulns).toBe(1);
    expect(bobRow.completedChallenges).toBe(2);
    const bounty = await request(s.server).get('/api/leaderboard?board=bounty').set(auth(alice));
    expect(bounty.body[0].user.username).toBe('bob');
  });
});
