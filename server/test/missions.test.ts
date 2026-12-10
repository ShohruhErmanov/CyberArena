import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { CYBER_SHIELD_BADGE, CYBER_SHIELD_MISSIONS, CYBER_SHIELD_SLUG } from '../src/missions/cyberShield.js';
import type { Task } from '../src/missions/types.js';
import { netXp } from '../src/missions/engine.js';

let s: Awaited<ReturnType<typeof startServers>>;
let admin: string, mentor: string, mentor2: string, student: string, outsider: string;
let studentId: string, groupId: string;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const ids: Record<number, string> = {};

async function makeUser(username: string, role: 'STUDENT' | 'MENTOR', password: string, gid?: string | null) {
  const u = await prisma.user.upsert({
    where: { username },
    update: { groupId: gid ?? null },
    create: { username, email: `${username}@test.io`, role, groupId: gid ?? null, passwordHash: await bcrypt.hash(password, 10), profile: { create: {} } },
  });
  return u.id;
}

/** Server tomonidagi ta'rifdan to'g'ri javob (faqat testda; API hech qachon qaytarmaydi). */
function correctAnswer(t: Task): unknown {
  switch (t.type) {
    case 'quiz':
      return { answers: t.questions.map((q) => q.correct) };
    case 'flag':
      return { value: t.accept[0] };
    case 'report':
      return {
        cause: t.causeCorrect,
        evidence: t.evidenceRequired,
        risks: Object.fromEntries(t.risks.map((r) => [r.key, r.accept[0]])),
        recommendations: t.recommendationsCorrect,
        sections: Object.fromEntries(t.sections.map((x) => [x.key, `Tergov xulosasi: ${'dalillar MFA va avtorizatsiya kamchiligini tasdiqlaydi. '.repeat(4)}`])),
      };
    default:
      return { selected: t.correct };
  }
}
function wrongAnswer(t: Task): unknown {
  if (t.type === 'quiz') return { answers: t.questions.map((q) => (q.correct + 1) % q.options.length) };
  if (t.type === 'flag') return { value: 'NOT-THE-CODE' };
  if (t.type === 'report') return { cause: 'x', evidence: [], risks: {}, recommendations: [], sections: {} };
  const wrong = t.choices.find((c) => !t.correct.includes(c.id))!;
  return { selected: [wrong.id] };
}
const submit = (tok: string, mid: string, key: string, answer: unknown) =>
  request(s.server).post(`/api/missions/missions/${mid}/tasks/${key}/submit`).set(auth(tok)).send({ answer });

async function completeMission(tok: string, order: number) {
  const def = CYBER_SHIELD_MISSIONS[order - 1];
  let last: request.Response | undefined;
  for (const st of def.stages) for (const t of st.tasks) {
    last = await submit(tok, ids[order], t.key, correctAnswer(t as Task));
    expect(last.status, `${def.slug}/${t.key}: ${JSON.stringify(last.body)}`).toBe(200);
    expect(last.body.correct, `${def.slug}/${t.key}: ${JSON.stringify(last.body)}`).toBe(true);
  }
  return last!;
}

beforeAll(async () => {
  s = await startServers();
  admin = await login(s.server, 'admin', 'Admin123!');
  mentor = await login(s.server, 'mentor', 'Mentor123!');
  const g = await prisma.group.findFirstOrThrow({ where: { mentor: { username: 'mentor' } } });
  groupId = g.id;
  studentId = await makeUser('mission_student', 'STUDENT', 'MissionStudent1!', groupId);
  const outsiderId = await makeUser('mission_outsider', 'STUDENT', 'MissionOutsider1!', null);
  await makeUser('mission_mentor2', 'MENTOR', 'MissionMentor2!', null);
  // Toza holat (testni qayta ishga tushirish uchun).
  await prisma.missionSubmission.deleteMany({ where: { userId: { in: [studentId, outsiderId] } } });
  await prisma.missionReport.deleteMany({ where: { userId: { in: [studentId, outsiderId] } } });
  await prisma.missionProgress.deleteMany({ where: { userId: { in: [studentId, outsiderId] } } });
  student = await login(s.server, 'mission_student', 'MissionStudent1!');
  outsider = await login(s.server, 'mission_outsider', 'MissionOutsider1!');
  mentor2 = await login(s.server, 'mission_mentor2', 'MissionMentor2!');
  const c = await prisma.missionCampaign.findUniqueOrThrow({ where: { slug: CYBER_SHIELD_SLUG }, include: { missions: true } });
  for (const m of c.missions) ids[m.order] = m.id;
});
afterAll(async () => {
  await s.close();
  await prisma.$disconnect();
});

describe('Operation Cyber Shield — student flow', () => {
  it('is seeded as a published 6-mission campaign; only mission 1 is open', async () => {
    const r = await request(s.server).get(`/api/missions/campaigns/${CYBER_SHIELD_SLUG}`).set(auth(student));
    expect(r.status).toBe(200);
    expect(r.body.missions).toHaveLength(6);
    expect(r.body.missions.map((m: { xpReward: number }) => m.xpReward)).toEqual([100, 150, 200, 250, 300, 500]);
    expect(r.body.missions[0].state).toBe('available');
    expect(r.body.missions.slice(1).every((m: { state: string }) => m.state === 'locked')).toBe(true);
    expect(r.body.stats.completion).toBe(0);
  });

  it('blocks locked missions server-side (view, submit and hints)', async () => {
    expect((await request(s.server).get(`/api/missions/missions/${ids[2]}`).set(auth(student))).status).toBe(403);
    expect((await submit(student, ids[2], 'suspicious-rows', { selected: ['r2'] })).status).toBe(403);
    expect((await request(s.server).post(`/api/missions/missions/${ids[2]}/hints/0/unlock`).set(auth(student))).status).toBe(403);
  });

  it('never exposes answer keys or flags in mission responses', async () => {
    for (const order of [1]) {
      const r = await request(s.server).get(`/api/missions/missions/${ids[order]}`).set(auth(student));
      expect(r.status).toBe(200);
      const text = JSON.stringify(r.body);
      expect(text).not.toMatch(/"correct"|"accept"|"causeCorrect"|"recommendationsCorrect"|"evidenceRequired"/);
      expect(r.body.mission.hints.unlocked).toEqual([]);
    }
    const c = await request(s.server).get(`/api/missions/campaigns/${CYBER_SHIELD_SLUG}`).set(auth(student));
    expect(JSON.stringify(c.body)).not.toContain('SHIELD-0305');
  });

  it('rejects invalid and wrong answers, records them and enforces stage order', async () => {
    const def = CYBER_SHIELD_MISSIONS[0];
    const t1 = def.stages[0].tasks[0] as Task;
    const t2 = def.stages[1].tasks[0] as Task;
    expect((await submit(student, ids[1], t1.key, { nonsense: true })).status).toBe(400);
    expect((await submit(student, ids[1], 'no-such-task', { selected: ['a'] })).status).toBe(404);
    expect((await submit(student, ids[1], t2.key, correctAnswer(t2))).status).toBe(403); // keyingi bosqich hali yopiq
    const w = await submit(student, ids[1], t1.key, wrongAnswer(t1));
    expect(w.status).toBe(200);
    expect(w.body.correct).toBe(false);
    expect(w.body.explanation).toBeNull();
    const p = await prisma.missionProgress.findUniqueOrThrow({ where: { userId_missionId: { userId: studentId, missionId: ids[1] } } });
    expect(p.wrong).toBe(1);
    expect(p.solvedTasks).toEqual([]);
  });

  it('unlocks hints sequentially and applies the configured deduction', async () => {
    expect((await request(s.server).post(`/api/missions/missions/${ids[1]}/hints/1/unlock`).set(auth(student))).status).toBe(400);
    const h = await request(s.server).post(`/api/missions/missions/${ids[1]}/hints/0/unlock`).set(auth(student));
    expect(h.status).toBe(200);
    expect(h.body.hintsUsed).toBe(1);
    expect(h.body.hint).toBe(CYBER_SHIELD_MISSIONS[0].hints[0]);
    expect(h.body.potentialXp).toBe(90);
    // Qayta ochish jarimani qayta qo'llamaydi.
    const again = await request(s.server).post(`/api/missions/missions/${ids[1]}/hints/0/unlock`).set(auth(student));
    expect(again.body.hintsUsed).toBe(1);
    // Hech qachon to'liq mukofot olib tashlanmaydi.
    expect(netXp(100, 3, 30)).toBeGreaterThan(0);
  });

  it('persists progress (resume) and completes mission 1 with net XP once', async () => {
    const def = CYBER_SHIELD_MISSIONS[0];
    await submit(student, ids[1], def.stages[0].tasks[0].key, correctAnswer(def.stages[0].tasks[0] as Task));
    const resumed = await request(s.server).get(`/api/missions/missions/${ids[1]}`).set(auth(student));
    expect(resumed.body.mission.stages[0].completed).toBe(true);
    expect(resumed.body.mission.stages[1].unlocked).toBe(true);
    expect(resumed.body.mission.hints.unlocked).toHaveLength(1);

    const before = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: studentId } });
    const last = await completeMission(student, 1);
    expect(last.body.missionCompleted).toBe(true);
    expect(last.body.xpAwarded).toBe(90);
    expect(last.body.next.id).toBe(ids[2]);
    expect(last.body.discoveries.length).toBeGreaterThan(0);
    const after = await prisma.studentProfile.findUniqueOrThrow({ where: { userId: studentId } });
    expect(after.xp - before.xp).toBeGreaterThanOrEqual(90);
  });

  it('does not grant duplicate XP on repeated submissions', async () => {
    const def = CYBER_SHIELD_MISSIONS[0];
    const t = def.stages[1].tasks[0] as Task;
    const r = await submit(student, ids[1], t.key, correctAnswer(t));
    expect(r.body.alreadySolved).toBe(true);
    expect(await prisma.xPTransaction.count({ where: { userId: studentId, source: 'MISSION', refId: ids[1] } })).toBe(1);
  });

  it('unlocks mission 2 and carries mission 1 discoveries forward', async () => {
    const c = await request(s.server).get(`/api/missions/campaigns/${CYBER_SHIELD_SLUG}`).set(auth(student));
    expect(c.body.missions[0].state).toBe('completed');
    expect(c.body.missions[1].state).toBe('available');
    expect(c.body.missions[2].state).toBe('locked');
    const m2 = await request(s.server).get(`/api/missions/missions/${ids[2]}`).set(auth(student));
    expect(m2.status).toBe(200);
    const keys = m2.body.caseFile.map((x: { key: string }) => x.key);
    expect(keys).toEqual(expect.arrayContaining(CYBER_SHIELD_MISSIONS[0].discoveries.map((d) => d.key)));
  });

  it('runs the full campaign, auto-scores the final report, and awards the badge once', async () => {
    for (const order of [2, 3, 4, 5]) {
      await request(s.server).get(`/api/missions/missions/${ids[order]}`).set(auth(student));
      const r = await completeMission(student, order);
      expect(r.body.missionCompleted).toBe(true);
      expect(r.body.xpAwarded).toBe(CYBER_SHIELD_MISSIONS[order - 1].xpReward);
    }
    const m6 = await request(s.server).get(`/api/missions/missions/${ids[6]}`).set(auth(student));
    expect(m6.status).toBe(200);
    // Yakuniy hisobotdagi dalillar ro'yxati oldingi missiyalar topilmalaridan tuziladi.
    const reportTask = m6.body.mission.stages.flatMap((st: { tasks: { type: string; evidence?: { id: string }[] }[] }) => st.tasks).find((t: { type: string }) => t.type === 'report');
    const evIds = reportTask.evidence.map((e: { id: string }) => e.id);
    expect(evIds).toEqual(expect.arrayContaining(['m2-account', 'm3-idor', 'm4-export']));

    const last = await completeMission(student, 6);
    expect(last.body.report.passed).toBe(true);
    expect(last.body.report.total).toBe(100);
    expect(last.body.campaignCompleted).toBe(true);
    const badge = await prisma.userAchievement.findMany({ where: { userId: studentId, achievement: { key: CYBER_SHIELD_BADGE } } });
    expect(badge).toHaveLength(1);
    const c = await request(s.server).get(`/api/missions/campaigns/${CYBER_SHIELD_SLUG}`).set(auth(student));
    expect(c.body.stats.completion).toBe(100);
    expect(c.body.stats.completed).toBe(true);
    expect(c.body.stats.badge).not.toBeNull();
    expect(c.body.stats.report.status).toBe('SUBMITTED');
  });
});

describe('Operation Cyber Shield — management', () => {
  it('denies students and anonymous users access to management APIs', async () => {
    expect((await request(s.server).get('/api/missions/manage/campaigns')).status).toBe(401);
    expect((await request(s.server).get('/api/missions/manage/campaigns').set(auth(student))).status).toBe(403);
    expect((await request(s.server).post('/api/missions/manage/campaigns').set(auth(student)).send({ title: 'x', story: 'y' })).status).toBe(403);
  });

  it('lets mentors assign only to their own groups with a deadline', async () => {
    const c = await prisma.missionCampaign.findUniqueOrThrow({ where: { slug: CYBER_SHIELD_SLUG } });
    const other = await prisma.group.upsert({ where: { name: 'Mission Other Group' }, update: {}, create: { name: 'Mission Other Group' } });
    const deadline = new Date(Date.now() + 7 * 86400_000).toISOString();
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${c.id}/assign`).set(auth(mentor)).send({ groupId: other.id, deadline })).status).toBe(403);
    const ok = await request(s.server).post(`/api/missions/manage/campaigns/${c.id}/assign`).set(auth(mentor)).send({ groupId, deadline });
    expect(ok.status).toBe(201);
    const st = await request(s.server).get('/api/missions/campaigns').set(auth(student));
    expect(st.body.find((x: { slug: string }) => x.slug === CYBER_SHIELD_SLUG).assignment.deadline).toBe(deadline);
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${c.id}/assign`).set(auth(admin)).send({ groupId: other.id })).status).toBe(201);
  });

  it('shows mentors real analytics scoped to their students', async () => {
    const c = await prisma.missionCampaign.findUniqueOrThrow({ where: { slug: CYBER_SHIELD_SLUG } });
    const r = await request(s.server).get(`/api/missions/manage/campaigns/${c.id}/analytics?groupId=${groupId}`).set(auth(mentor));
    expect(r.status).toBe(200);
    const me = r.body.students.find((x: { username: string }) => x.username === 'mission_student');
    expect(me.completed).toBe(6);
    expect(r.body.students.some((x: { username: string }) => x.username === 'mission_outsider')).toBe(false);
    expect(r.body.missions[0].completed).toBeGreaterThanOrEqual(1);
    expect(r.body.commonMistakes.length).toBeGreaterThanOrEqual(1);
    const other = await prisma.group.findUniqueOrThrow({ where: { name: 'Mission Other Group' } });
    expect((await request(s.server).get(`/api/missions/manage/campaigns/${c.id}/analytics?groupId=${other.id}`).set(auth(mentor))).status).toBe(403);
  });

  it('lets the student’s mentor review the final report; others cannot; resubmission is then blocked', async () => {
    const rep = await prisma.missionReport.findFirstOrThrow({ where: { userId: studentId } });
    const body = { mentorScore: 88, feedback: "Yaxshi tergov, tavsiyalarni kengaytiring." };
    expect((await request(s.server).post(`/api/missions/manage/reports/${rep.id}/review`).set(auth(mentor2)).send(body)).status).toBe(404);
    expect((await request(s.server).post(`/api/missions/manage/reports/${rep.id}/review`).set(auth(student)).send(body)).status).toBe(403);
    const view = await request(s.server).get(`/api/missions/manage/reports/${rep.id}`).set(auth(mentor));
    expect(view.status).toBe(200);
    expect(view.body.autoScore).toHaveLength(5);
    const ok = await request(s.server).post(`/api/missions/manage/reports/${rep.id}/review`).set(auth(mentor)).send(body);
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('REVIEWED');
    const st = await request(s.server).get(`/api/missions/missions/${ids[6]}`).set(auth(student));
    expect(st.body.report.mentorScore).toBe(88);
    expect(st.body.report.feedback).toBe(body.feedback);
  });

  it('enforces the Draft → Review → Published → Archived lifecycle on the backend', async () => {
    const created = await request(s.server).post('/api/missions/manage/campaigns').set(auth(mentor)).send({ title: 'Mentor test kampaniyasi', story: "Sinov uchun qisqa hikoya matni." });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('DRAFT');
    const cid = created.body.id;
    const t = CYBER_SHIELD_MISSIONS[0];
    const mission = { title: 'Test missiya', difficulty: 'EASY', category: 'Asoslar', estimatedMin: 10, story: t.story, briefing: t.briefing, objectives: t.objectives, stages: t.stages, hints: t.hints, discoveries: t.discoveries, xpReward: 100, hintPenaltyPct: 10 };
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/missions`).set(auth(mentor)).send({ ...mission, xpReward: 1000 })).status).toBe(403);
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/missions`).set(auth(mentor)).send({ ...mission, stages: [] })).status).toBe(400);
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/missions`).set(auth(mentor)).send(mission)).status).toBe(201);
    // Qoralama talabaga ko'rinmaydi va tayinlanmaydi.
    const list = await request(s.server).get('/api/missions/campaigns').set(auth(student));
    expect(list.body.some((x: { id: string }) => x.id === cid)).toBe(false);
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/assign`).set(auth(mentor)).send({ groupId })).status).toBe(400);
    // Mentor o'zi nashr qila olmaydi, faqat ko'rib chiqishga yuboradi.
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/status`).set(auth(mentor)).send({ status: 'PUBLISHED' })).status).toBe(403);
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/status`).set(auth(mentor2)).send({ status: 'REVIEW' })).status).toBe(404);
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/status`).set(auth(mentor)).send({ status: 'REVIEW' })).body.status).toBe('REVIEW');
    const pub = await request(s.server).post(`/api/missions/manage/campaigns/${cid}/status`).set(auth(admin)).send({ status: 'PUBLISHED' });
    expect(pub.body.status).toBe('PUBLISHED');
    // Nashr qilingandan keyin mentor tahrirlay olmaydi.
    expect((await request(s.server).patch(`/api/missions/manage/campaigns/${cid}`).set(auth(mentor)).send({ title: "O'zgartirilgan nom" })).status).toBe(403);
    expect((await request(s.server).post(`/api/missions/manage/campaigns/${cid}/status`).set(auth(admin)).send({ status: 'ARCHIVED' })).body.status).toBe('ARCHIVED');
    const after = await request(s.server).get('/api/missions/campaigns').set(auth(student));
    expect(after.body.some((x: { id: string }) => x.id === cid)).toBe(false);
  });
});
