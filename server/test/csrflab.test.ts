import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { EXERCISES, MODULES } from '../src/csrfLab.js';

let s: Awaited<ReturnType<typeof startServers>>;
let st1: string, st2: string, mentor: string;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function register(username: string) {
  const r = await request(s.server).post('/api/auth/register').send({ email: `${username}@test.io`, username, password: 'CsrfStudent123' });
  return r.body.token as string;
}

beforeAll(async () => {
  s = await startServers();
  st1 = await register('csrf_student_one');
  st2 = await register('csrf_student_two');
  mentor = await login(s.server, 'mentor', 'Mentor123!');
});
afterAll(async () => {
  await s.close();
  await prisma.$disconnect();
});

describe('VulnCSRF lab', () => {
  it('requires authentication', async () => {
    expect((await request(s.server).get('/api/csrf-lab/overview')).status).toBe(401);
    expect((await request(s.server).get('/api/csrf-lab/modules/samesite')).status).toBe(401);
  });

  it('appears in the labs catalog and does not start a container', async () => {
    const labs = await request(s.server).get('/api/labs').set(auth(st1));
    expect(labs.body.some((l: { slug: string }) => l.slug === 'vulncsrf')).toBe(true);
    const start = await request(s.server).post('/api/labs/vulncsrf/sessions').set(auth(st1));
    expect(start.status).toBe(400);
  });

  it('exposes 10 modules and 10 exercises with the required difficulty spread', async () => {
    const r = await request(s.server).get('/api/csrf-lab/overview').set(auth(st1));
    expect(r.status).toBe(200);
    expect(r.body.modules).toHaveLength(10);
    expect(r.body.exercises).toHaveLength(10);
    const count = (d: string) => r.body.exercises.filter((e: { difficulty: string }) => e.difficulty === d).length;
    expect([count('BEGINNER'), count('EASY'), count('MEDIUM'), count('HARD'), count('EXPERT')]).toEqual([3, 3, 2, 1, 1]);
    expect(r.body.exercises.every((e: { challengeId: string | null }) => !!e.challengeId)).toBe(true);
  });

  it('never leaks correct answers, explanations or hints before submission', async () => {
    for (const m of MODULES) {
      const r = await request(s.server).get(`/api/csrf-lab/modules/${m.key}`).set(auth(st1));
      expect(r.status).toBe(200);
      for (const qq of r.body.module.quiz) {
        expect(qq).not.toHaveProperty('correct');
        expect(qq).not.toHaveProperty('explanation');
      }
    }
    for (const e of EXERCISES) {
      const r = await request(s.server).get(`/api/csrf-lab/exercises/${e.slug}`).set(auth(st1));
      expect(r.status).toBe(200);
      expect(r.body.exercise).not.toHaveProperty('correct');
      expect(r.body.exercise).not.toHaveProperty('hints');
      expect(r.body.review).toBeNull();
    }
  });

  it('request inspector runs the real validator on synthetic fixtures for every scenario', async () => {
    const expected: Record<string, number> = { valid: 200, 'missing-token': 403, 'invalid-token': 403, 'untrusted-origin': 403, expired: 401, rotated: 401 };
    const list = await request(s.server).get('/api/csrf-lab/scenarios').set(auth(st1));
    expect(list.body.map((x: { key: string }) => x.key).sort()).toEqual(Object.keys(expected).sort());
    for (const [key, status] of Object.entries(expected)) {
      const r = await request(s.server).post('/api/csrf-lab/inspect').set(auth(st1)).send({ key });
      expect(r.status).toBe(200);
      expect(r.body.result.status).toBe(status);
      expect(r.body.result.accepted).toBe(status === 200);
      // Only fictional lab hosts and synthetic session ids — never platform tokens.
      expect(r.body.request.url.startsWith('https://bank.lab.local/')).toBe(true);
      expect(r.body.request.cookie).toMatch(/^session=sess_[0-9a-f]+ \(uydirma\)$/);
      expect(JSON.stringify(r.body)).not.toMatch(/eyJ[\w-]+\./); // no JWT
    }
    expect((await request(s.server).post('/api/csrf-lab/inspect').set(auth(st1)).send({ key: 'https://example.com' })).status).toBe(400);
  });

  it('serves SameSite matrix, cookie assessments and session timeline from the real functions', async () => {
    const m = await request(s.server).get('/api/csrf-lab/samesite').set(auth(st1));
    const form = m.body.cases.find((c: { key: string }) => c.key === 'form');
    expect(form.results).toEqual({ Strict: false, Lax: false, None: true });
    const link = m.body.cases.find((c: { key: string }) => c.key === 'link');
    expect(link.results).toEqual({ Strict: false, Lax: true, None: true });

    const c = await request(s.server).get('/api/csrf-lab/cookies').set(auth(st1));
    expect(c.body.map((x: { key: string; assessment: { level: string } }) => [x.key, x.assessment.level])).toEqual([['A', 'zaif'], ['B', 'yaxshi'], ['C', 'yaxshi']]);

    const t = await request(s.server).get('/api/csrf-lab/session-timeline').set(auth(st1));
    const states = t.body.map((x: { state: string }) => x.state);
    for (const st of ['ANONYMOUS', 'AUTHENTICATED', 'ACTIVE', 'ROTATION', 'INVALIDATED', 'EXPIRED']) expect(states).toContain(st);
    const rejected = t.body.filter((x: { ok?: boolean }) => x.ok === false);
    expect(rejected).toHaveLength(3); // eski id, logout, muddat
  });

  it('main platform API stays token-based and sets no weakened cookies', async () => {
    const r = await request(s.server).post('/api/auth/login').send({ login: 'mentor', password: 'Mentor123!' });
    expect(r.status).toBe(200);
    expect(r.body.token).toBeTruthy();
    const set = ([] as string[]).concat(r.headers['set-cookie'] ?? []);
    for (const c of set) {
      expect(c).toMatch(/HttpOnly/i);
      expect(c).not.toMatch(/SameSite=None/i);
    }
  });

  it('scores quizzes server-side and awards COOKIE_INSPECTOR on passing the cookies module', async () => {
    const m = MODULES.find((x) => x.key === 'cookies')!;
    const wrong = await request(s.server).post(`/api/csrf-lab/modules/${m.key}/quiz`).set(auth(st1)).send({ answers: m.quiz.map((q) => (q.correct + 1) % q.options.length) });
    expect(wrong.body.passed).toBe(false);
    const ok = await request(s.server).post(`/api/csrf-lab/modules/${m.key}/quiz`).set(auth(st1)).send({ answers: m.quiz.map((q) => q.correct) });
    expect(ok.body.passed).toBe(true);
    const ach = await request(s.server).get('/api/users/achievements').set(auth(st1));
    expect(ach.body.find((a: { key: string }) => a.key === 'COOKIE_INSPECTOR')?.unlocked).toBe(true);
  });

  it('issues a per-user flag only for the correct answer; XP via server verification, once; unlocks CSRF_BEGINNER', async () => {
    const e = EXERCISES[0];
    const ex = await request(s.server).get(`/api/csrf-lab/exercises/${e.slug}`).set(auth(st1));
    const wrong = await request(s.server).post(`/api/csrf-lab/exercises/${e.slug}/answer`).set(auth(st1)).send({ choice: (e.correct + 1) % e.options.length });
    expect(wrong.body.correct).toBe(false);
    expect(wrong.body).not.toHaveProperty('flag');

    const right = await request(s.server).post(`/api/csrf-lab/exercises/${e.slug}/answer`).set(auth(st1)).send({ choice: e.correct });
    expect(right.body.flag).toMatch(/^CA\{csrf_missing_protection_[0-9a-f]{20}\}$/);

    // A different student cannot reuse this flag.
    const stolen = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st2)).send({ flag: right.body.flag });
    expect(stolen.body.correct).toBe(false);

    const submit = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st1)).send({ flag: right.body.flag });
    expect(submit.body.correct).toBe(true);
    expect(submit.body.xpAwarded).toBe(100);
    const again = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st1)).send({ flag: right.body.flag });
    expect(again.body.alreadySolved).toBe(true);

    const ach = await request(s.server).get('/api/users/achievements').set(auth(st1));
    expect(ach.body.find((a: { key: string }) => a.key === 'CSRF_BEGINNER')?.unlocked).toBe(true);
  });

  it('applies the existing hint penalty and never reveals the flag in hints', async () => {
    const e = EXERCISES.find((x) => x.difficulty === 'HARD')!;
    const ex = await request(s.server).get(`/api/csrf-lab/exercises/${e.slug}`).set(auth(st2));
    const unlock = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/hints/0/unlock`).set(auth(st2));
    expect(unlock.body.hintText).toBe(e.hints[0]);
    expect(unlock.body.hintText).not.toMatch(/CA\{/);
    const ex2 = await request(s.server).get(`/api/csrf-lab/exercises/${e.slug}`).set(auth(st2));
    expect(ex2.body.hintsUnlocked).toBe(1);
    expect(ex2.body.potentialXp).toBe(450);
    const right = await request(s.server).post(`/api/csrf-lab/exercises/${e.slug}/answer`).set(auth(st2)).send({ choice: e.correct });
    const submit = await request(s.server).post(`/api/challenges/${ex.body.challengeId}/submit`).set(auth(st2)).send({ flag: right.body.flag });
    expect(submit.body.xpAwarded).toBe(450);
  });

  it('requires component and root cause for VulnCSRF bug reports and keeps mentor review', async () => {
    const lab = await prisma.labProject.findUniqueOrThrow({ where: { slug: 'vulncsrf' } });
    const base = {
      title: "Pul o'tkazish endpointida CSRF token tekshiruvi yo'q",
      labProjectId: lab.id,
      category: 'CSRF',
      severity: 'HIGH',
      explanation: "POST /transfer faqat sessiya cookie'siga tayanadi, sessiyaga bog'langan token tekshirilmaydi.",
      impact: "Foydalanuvchi niyatisiz holatni o'zgartiruvchi so'rov qabul qilinishi mumkin.",
      evidence: 'Kod tahlili: csrf-missing-protection mashqidagi transfer.ts.',
      remediation: "verifyCsrf middleware, SameSite=Lax cookie va Origin tekshiruvi.",
    };
    expect((await request(s.server).post('/api/bounty/reports').set(auth(st1)).send(base)).status).toBe(400);
    const r = await request(s.server)
      .post('/api/bounty/reports')
      .set(auth(st1))
      .send({ ...base, component: 'VulnBank — transfer.ts', rootCause: "Holatni o'zgartiruvchi so'rov faqat cookie bilan tasdiqlanadi." });
    expect(r.status).toBe(201);
    expect(r.body.component).toBeTruthy();
    const d = await request(s.server).post(`/api/bounty/reports/${r.body.id}/decision`).set(auth(mentor)).send({ decision: 'APPROVE', goodRemediation: true });
    expect(d.body.status).toBe('REWARDED');
    expect(d.body.reward.bountyPoints).toBe(700);
  });
});
