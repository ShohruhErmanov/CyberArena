import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { EXERCISES, MODULES } from '../src/sqlLab.js';

let s: Awaited<ReturnType<typeof startServers>>;
let st1: string, st2: string, mentor: string;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function register(username: string) {
  const r = await request(s.server).post('/api/auth/register').send({ email: `${username}@test.io`, username, password: 'SqlStudent123' });
  return r.body.token as string;
}

beforeAll(async () => {
  s = await startServers();
  st1 = await register('sql_student_one');
  st2 = await register('sql_student_two');
  mentor = await login(s.server, 'mentor', 'Mentor123!');
});
afterAll(async () => {
  await s.close();
  await prisma.$disconnect();
});

describe('VulnSQL lab', () => {
  it('requires authentication', async () => {
    expect((await request(s.server).get('/api/sql-lab/overview')).status).toBe(401);
    expect((await request(s.server).get('/api/sql-lab/modules/fundamentals')).status).toBe(401);
  });

  it('appears in the labs catalog and does not start a container', async () => {
    const labs = await request(s.server).get('/api/labs').set(auth(st1));
    expect(labs.body.some((l: { slug: string }) => l.slug === 'vulnsql')).toBe(true);
    const start = await request(s.server).post('/api/labs/vulnsql/sessions').set(auth(st1));
    expect(start.status).toBe(400);
  });

  it('exposes 10 modules and 10 exercises with the required difficulty spread', async () => {
    const r = await request(s.server).get('/api/sql-lab/overview').set(auth(st1));
    expect(r.status).toBe(200);
    expect(r.body.modules).toHaveLength(10);
    expect(r.body.exercises).toHaveLength(10);
    const count = (d: string) => r.body.exercises.filter((e: { difficulty: string }) => e.difficulty === d).length;
    expect([count('BEGINNER'), count('EASY'), count('MEDIUM'), count('HARD'), count('EXPERT')]).toEqual([3, 3, 2, 1, 1]);
    expect(r.body.exercises.every((e: { challengeId: string | null }) => !!e.challengeId)).toBe(true);
  });

  it('never leaks correct answers, explanations or hints before submission', async () => {
    for (const m of MODULES) {
      const r = await request(s.server).get(`/api/sql-lab/modules/${m.key}`).set(auth(st1));
      expect(r.status).toBe(200);
      for (const qq of r.body.module.quiz) {
        expect(qq).not.toHaveProperty('correct');
        expect(qq).not.toHaveProperty('explanation');
      }
    }
    for (const e of EXERCISES) {
      const r = await request(s.server).get(`/api/sql-lab/exercises/${e.slug}`).set(auth(st1));
      expect(r.status).toBe(200);
      expect(r.body.exercise).not.toHaveProperty('correct');
      expect(r.body.exercise).not.toHaveProperty('explanation');
      expect(r.body.exercise).not.toHaveProperty('hints');
      expect(r.body.review).toBeNull();
    }
  });

  it('hides password hashes in the schema explorer', async () => {
    const r = await request(s.server).get('/api/sql-lab/schema').set(auth(st1));
    const users = r.body.tables.find((t: { name: string }) => t.name === 'users');
    expect(users.rows.every((row: { password_hash: string }) => row.password_hash.includes('yashirin'))).toBe(true);
  });

  it('scores quizzes server-side and tracks module progress', async () => {
    const m = MODULES[0];
    expect((await request(s.server).post(`/api/sql-lab/modules/${m.key}/quiz`).set(auth(st1)).send({ answers: [0] })).status).toBe(400);
    const wrong = await request(s.server).post(`/api/sql-lab/modules/${m.key}/quiz`).set(auth(st1)).send({ answers: m.quiz.map((q) => (q.correct + 1) % q.options.length) });
    expect(wrong.body.passed).toBe(false);
    const ok = await request(s.server).post(`/api/sql-lab/modules/${m.key}/quiz`).set(auth(st1)).send({ answers: m.quiz.map((q) => q.correct) });
    expect(ok.body.passed).toBe(true);
    expect(ok.body.score).toBe(m.quiz.length);
    expect(ok.body.results[0]).toHaveProperty('explanation');
    const ov = await request(s.server).get('/api/sql-lab/overview').set(auth(st1));
    expect(ov.body.progress.modulesPassed).toBe(1);
    const p = await prisma.moduleProgress.findFirstOrThrow({ where: { user: { username: 'sql_student_one' }, moduleKey: m.key } });
    expect(p.attempts).toBe(2);
  });

  it('issues a per-user flag only for the correct answer; XP comes from server-side verification, once', async () => {
    const e = EXERCISES[0];
    const ex = await request(s.server).get(`/api/sql-lab/exercises/${e.slug}`).set(auth(st1));
    const wrong = await request(s.server).post(`/api/sql-lab/exercises/${e.slug}/answer`).set(auth(st1)).send({ choice: (e.correct + 1) % e.options.length });
    expect(wrong.body.correct).toBe(false);
    expect(wrong.body).not.toHaveProperty('flag');

    const right = await request(s.server).post(`/api/sql-lab/exercises/${e.slug}/answer`).set(auth(st1)).send({ choice: e.correct });
    expect(right.body.correct).toBe(true);
    expect(right.body.flag).toMatch(/^CA\{sql_spot_concat_[0-9a-f]{20}\}$/);

    // Another student cannot use this flag.
    const stolen = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st2)).send({ flag: right.body.flag });
    expect(stolen.body.correct).toBe(false);

    const submit = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st1)).send({ flag: right.body.flag });
    expect(submit.body.correct).toBe(true);
    expect(submit.body.xpAwarded).toBe(100);
    const again = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st1)).send({ flag: right.body.flag });
    expect(again.body.alreadySolved).toBe(true);
    expect(await prisma.xPTransaction.count({ where: { refId: ex.body.challengeId, source: 'CHALLENGE', user: { username: 'sql_student_one' } } })).toBe(1);

    const after = await request(s.server).get(`/api/sql-lab/exercises/${e.slug}`).set(auth(st1));
    expect(after.body.solved).toBe(true);
    expect(after.body.review.explanation).toBeTruthy();
  });

  it('applies the existing hint penalty to VulnSQL exercises', async () => {
    const e = EXERCISES.find((x) => x.difficulty === 'HARD')!;
    const ex = await request(s.server).get(`/api/sql-lab/exercises/${e.slug}`).set(auth(st2));
    const unlock = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/hints/0/unlock`).set(auth(st2));
    expect(unlock.body.unlocked).toBe(true);
    expect(unlock.body.hintText).toBe(e.hints[0]);
    expect(unlock.body.hintText).not.toMatch(/CA\{/);
    const ex2 = await request(s.server).get(`/api/sql-lab/exercises/${e.slug}`).set(auth(st2));
    expect(ex2.body.hintsUnlocked).toBe(1);
    expect(ex2.body.potentialXp).toBe(450);
    const right = await request(s.server).post(`/api/sql-lab/exercises/${e.slug}/answer`).set(auth(st2)).send({ choice: e.correct });
    const submit = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st2)).send({ flag: right.body.flag });
    expect(submit.body.xpAwarded).toBe(450);
  });

  it('requires component and root cause for VulnSQL bug reports and keeps mentor review', async () => {
    const lab = await prisma.labProject.findUniqueOrThrow({ where: { slug: 'vulnsql' } });
    const base = {
      title: 'Saralash parametri satr ulash bilan',
      labProjectId: lab.id,
      category: "SQL in'eksiya",
      severity: 'MEDIUM',
      explanation: "ORDER BY qismi foydalanuvchi qiymatini satr ulash bilan qo'shadi, ruxsat ro'yxati yo'q.",
      impact: "So'rov tuzilmasi foydalanuvchi qo'lida qoladi.",
      evidence: 'Kod tahlili: sql-orderby-allowlist mashqidagi A variant.',
      remediation: "Ruxsat ro'yxati va Prisma orderBy ishlatish.",
    };
    expect((await request(s.server).post('/api/bounty/reports').set(auth(st1)).send(base)).status).toBe(400);
    const r = await request(s.server)
      .post('/api/bounty/reports')
      .set(auth(st1))
      .send({ ...base, component: 'Mahsulotlar ro\'yxati — saralash', rootCause: "Identifikator (ustun nomi) satr ulash bilan qo'shilgan." });
    expect(r.status).toBe(201);
    expect(r.body.component).toBeTruthy();
    expect(r.body.status).toBe('SUBMITTED');
    const d = await request(s.server).post(`/api/bounty/reports/${r.body.id}/decision`).set(auth(mentor)).send({ decision: 'APPROVE', goodRemediation: true });
    expect(d.body.status).toBe('REWARDED');
    expect(d.body.reward.bountyPoints).toBe(400);
    expect((await request(s.server).post(`/api/bounty/reports/${r.body.id}/reward`).set(auth(mentor))).status).toBe(409);
  });
});
