import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { dynamicFlag, hashFlag, DIFFICULTY_XP } from '../src/lib/game.js';
import { stopLabSession } from '../src/services/labs.js';

let s: Awaited<ReturnType<typeof startServers>>;
let admin: string, mentor: string, student1: string, student2: string;
let student1User: any, student2User: any;

beforeAll(async () => {
  s = await startServers();
  admin = await login(s.server, 'admin', 'Admin123!');
  mentor = await login(s.server, 'mentor@cyberarena.local', 'Mentor123!');

  // Create isolated student users so core.test.ts expectations on alice/bob are never mutated
  const reg1 = await request(s.server).post('/api/auth/register').send({
    email: 'guided_alice@cyberarena.local',
    username: 'guided_alice',
    password: 'Password123!',
  });
  student1 = reg1.body.token;
  student1User = reg1.body.user;

  const reg2 = await request(s.server).post('/api/auth/register').send({
    email: 'guided_bob@cyberarena.local',
    username: 'guided_bob',
    password: 'Password123!',
  });
  student2 = reg2.body.token;
  student2User = reg2.body.user;
});

afterAll(async () => {
  for (const l of await prisma.labSession.findMany({ where: { status: 'RUNNING' } })) {
    await stopLabSession(l.id);
  }
  await s.close();
  await prisma.$disconnect();
});

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

describe('Guided Lab 2.0: Student permissions', () => {
  it('blocks unauthenticated access to evidence and hints', async () => {
    const r1 = await request(s.server).get('/api/evidence');
    expect(r1.status).toBe(401);

    const r2 = await request(s.server).post('/api/challenges/shop-xss/hints/0/unlock');
    expect(r2.status).toBe(401);
  });

  it('prevents students from reviewing evidence (mentor/admin only)', async () => {
    // Student submits evidence first
    const lab = await prisma.labProject.findFirstOrThrow({ where: { slug: 'vulnshop' } });
    const sub = await request(s.server)
      .post('/api/evidence')
      .set(auth(student1))
      .send({
        projectId: lab.id,
        title: 'XSS Injection PoC',
        explanation: 'Tested stored script injection in comment field.',
      });
    expect(sub.status).toBe(201);
    const evidenceId = sub.body.id;

    // Student tries to review evidence -> 403 Forbidden
    const reviewByStudent = await request(s.server)
      .post(`/api/evidence/${evidenceId}/review`)
      .set(auth(student1))
      .send({ status: 'APPROVED', feedback: 'Self approval' });
    expect(reviewByStudent.status).toBe(403);

    // Mentor can review evidence -> 200 OK
    const reviewByMentor = await request(s.server)
      .post(`/api/evidence/${evidenceId}/review`)
      .set(auth(mentor))
      .send({ status: 'APPROVED', feedback: 'Ajoyib tushuntirish!', reviewNotes: 'To\'liq tekshirildi' });
    expect(reviewByMentor.status).toBe(200);
    expect(reviewByMentor.body.status).toBe('APPROVED');
    expect(reviewByMentor.body.feedback).toBe('Ajoyib tushuntirish!');
  });

  it('prevents student from seeing or downloading another student\'s private evidence file', async () => {
    const lab = await prisma.labProject.findFirstOrThrow({ where: { slug: 'vulnshop' } });
    const pngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const sub = await request(s.server)
      .post('/api/evidence')
      .set(auth(student1))
      .send({
        projectId: lab.id,
        title: 'Alice Private Evidence',
        explanation: 'Detailed step-by-step reproduction.',
        file: {
          name: 'screenshot.png',
          type: 'image/png',
          data: pngBase64,
        },
      });
    expect(sub.status).toBe(201);
    const evidenceId = sub.body.id;

    // Student2 tries to access Student1's evidence detail -> 403
    const viewByBob = await request(s.server)
      .get(`/api/evidence/${evidenceId}`)
      .set(auth(student2));
    expect(viewByBob.status).toBe(403);

    // Student2 tries to download Student1's evidence file -> 403
    const fileByBob = await request(s.server)
      .get(`/api/evidence/${evidenceId}/file`)
      .set(auth(student2));
    expect(fileByBob.status).toBe(403);

    // Student1 can download their own file -> 200
    const fileByAlice = await request(s.server)
      .get(`/api/evidence/${evidenceId}/file`)
      .set(auth(student1));
    expect(fileByAlice.status).toBe(200);
    expect(fileByAlice.headers['content-type']).toBe('image/png');
  });
});

describe('Guided Lab 2.0: Dynamic hint progression', () => {
  it('enforces sequential unlocking (cannot unlock hint 1 before hint 0)', async () => {
    // Create a dedicated challenge for clean testing
    const testCh = await prisma.labChallenge.create({
      data: {
        slug: `hint-test-${Date.now()}`,
        title: 'Hint Progression Test Challenge',
        description: 'Testing progressive hint unlocking sequence.',
        category: 'Test',
        difficulty: 'BEGINNER',
        xpReward: 100,
        hints: ['Hint 0: General concept', 'Hint 1: Parameter inspection', 'Hint 2: Payload structure'],
        flagType: 'STATIC',
        flagHash: hashFlag('CA{hint_test_flag}'),
        status: 'VERIFIED',
      },
    });

    // Try to unlock hint 1 directly without unlocking hint 0 -> 400 Bad Request
    const skip = await request(s.server)
      .post(`/api/challenges/${testCh.id}/hints/1/unlock`)
      .set(auth(student1));
    expect(skip.status).toBe(400);
    expect(skip.body.error).toContain('ketma-ket');

    // Unlock hint 0 -> 200 OK
    const h0 = await request(s.server)
      .post(`/api/challenges/${testCh.id}/hints/0/unlock`)
      .set(auth(student1));
    expect(h0.status).toBe(200);
    expect(h0.body.unlocked).toBe(true);
    expect(h0.body.hintIndex).toBe(0);
    expect(h0.body.hintText).toBe('Hint 0: General concept');
    expect(h0.body.penaltyRate).toBe(0.10);

    // Now unlock hint 1 -> 200 OK
    const h1 = await request(s.server)
      .post(`/api/challenges/${testCh.id}/hints/1/unlock`)
      .set(auth(student1));
    expect(h1.status).toBe(200);
    expect(h1.body.hintIndex).toBe(1);
    expect(h1.body.hintText).toBe('Hint 1: Parameter inspection');
    expect(h1.body.totalPenaltyRate).toBe(0.25);

    // Out of bounds hint index 5 -> 400
    const outOfBounds = await request(s.server)
      .post(`/api/challenges/${testCh.id}/hints/5/unlock`)
      .set(auth(student1));
    expect(outOfBounds.status).toBe(400);

    // Verify GET /api/challenges/:id hides locked hint text from student
    const chDetail = await request(s.server)
      .get(`/api/challenges/${testCh.id}`)
      .set(auth(student1));
    expect(chDetail.status).toBe(200);
    expect(chDetail.body.hints[0].unlocked).toBe(true);
    expect(chDetail.body.hints[0].text).toBe('Hint 0: General concept');
    expect(chDetail.body.hints[1].unlocked).toBe(true);
    expect(chDetail.body.hints[1].text).toBe('Hint 1: Parameter inspection');
    expect(chDetail.body.hints[2].unlocked).toBe(false);
    expect(chDetail.body.hints[2].text).toBeUndefined(); // Locked hint text is NEVER exposed
  });

  it('verifies hints never reveal the final flag', async () => {
    const allChallenges = await prisma.labChallenge.findMany({ select: { hints: true } });
    const allLabs = await prisma.labProject.findMany({ select: { hints: true } });

    for (const c of allChallenges) {
      for (const h of c.hints) {
        expect(h).not.toMatch(/CA\{/i);
      }
    }

    for (const l of allLabs) {
      for (const h of l.hints) {
        expect(h).not.toMatch(/CA\{/i);
      }
    }
  });
});

describe('Guided Lab 2.0: XP calculations with hint penalties & idempotency', () => {
  it('awards 100% XP with 0 hints, and applies transparent penalties for hints used', async () => {
    const chZeroHints = await prisma.labChallenge.create({
      data: {
        slug: `xp-zero-hints-${Date.now()}`,
        title: 'XP Calculation Zero Hints',
        description: 'Solves without hints.',
        category: 'Test',
        difficulty: 'BEGINNER',
        xpReward: 100,
        hints: ['H0', 'H1', 'H2'],
        flagType: 'STATIC',
        flagHash: hashFlag('CA{zero_hints_flag}'),
        status: 'VERIFIED',
      },
    });

    // Student 2 solves with 0 hints
    const r0 = await request(s.server)
      .post(`/api/challenges/${chZeroHints.id}/submit`)
      .set(auth(student2))
      .send({ flag: 'CA{zero_hints_flag}' });
    expect(r0.status).toBe(200);
    expect(r0.body.correct).toBe(true);
    expect(r0.body.baseXp).toBe(100);
    expect(r0.body.penaltyXp).toBe(0);
    expect(r0.body.xpAwarded).toBe(100);

    // Verify duplicate solve attempt gives 0 XP
    const dup = await request(s.server)
      .post(`/api/challenges/${chZeroHints.id}/submit`)
      .set(auth(student2))
      .send({ flag: 'CA{zero_hints_flag}' });
    expect(dup.body.correct).toBe(true);
    expect(dup.body.alreadySolved).toBe(true);
    expect(dup.body.xpAwarded).toBe(0);

    // Create challenge for 1 hint solve
    const chOneHint = await prisma.labChallenge.create({
      data: {
        slug: `xp-one-hint-${Date.now()}`,
        title: 'XP Calculation One Hint',
        description: 'Solves with 1 hint.',
        category: 'Test',
        difficulty: 'BEGINNER',
        xpReward: 100,
        hints: ['H0', 'H1', 'H2'],
        flagType: 'STATIC',
        flagHash: hashFlag('CA{one_hint_flag}'),
        status: 'VERIFIED',
      },
    });

    // Student 1 unlocks hint 0 (10% penalty)
    await request(s.server)
      .post(`/api/challenges/${chOneHint.id}/hints/0/unlock`)
      .set(auth(student1));

    // Student 1 solves
    const r1 = await request(s.server)
      .post(`/api/challenges/${chOneHint.id}/submit`)
      .set(auth(student1))
      .send({ flag: 'CA{one_hint_flag}' });
    expect(r1.status).toBe(200);
    expect(r1.body.correct).toBe(true);
    expect(r1.body.baseXp).toBe(100);
    expect(r1.body.penaltyXp).toBe(10);
    expect(r1.body.xpAwarded).toBe(90);

    // Verify XP transaction record has transparent reason
    const tx = await prisma.xPTransaction.findUnique({
      where: { userId_source_refId: { userId: student1User.id, source: 'CHALLENGE', refId: chOneHint.id } },
    });
    expect(tx).not.toBeNull();
    expect(tx!.amount).toBe(90);
    expect(tx!.reason).toContain('-10 XP jarima');

    // Create challenge for 2 hints solve (25% penalty)
    const chTwoHints = await prisma.labChallenge.create({
      data: {
        slug: `xp-two-hints-${Date.now()}`,
        title: 'XP Calculation Two Hints',
        description: 'Solves with 2 hints.',
        category: 'Test',
        difficulty: 'BEGINNER',
        xpReward: 100,
        hints: ['H0', 'H1', 'H2'],
        flagType: 'STATIC',
        flagHash: hashFlag('CA{two_hints_flag}'),
        status: 'VERIFIED',
      },
    });

    await request(s.server).post(`/api/challenges/${chTwoHints.id}/hints/0/unlock`).set(auth(student1));
    await request(s.server).post(`/api/challenges/${chTwoHints.id}/hints/1/unlock`).set(auth(student1));

    const r2 = await request(s.server)
      .post(`/api/challenges/${chTwoHints.id}/submit`)
      .set(auth(student1))
      .send({ flag: 'CA{two_hints_flag}' });
    expect(r2.body.penaltyXp).toBe(25);
    expect(r2.body.xpAwarded).toBe(75);
  });
});

describe('Guided Lab 2.0: Evidence upload validation & security', () => {
  it('validates file type and size on upload', async () => {
    const lab = await prisma.labProject.findFirstOrThrow({ where: { slug: 'vulnshop' } });

    // Rejects non-allowed MIME type (.txt or .exe)
    const invalidType = await request(s.server)
      .post('/api/evidence')
      .set(auth(student1))
      .send({
        projectId: lab.id,
        title: 'Malicious Executable Upload',
        explanation: 'Testing invalid file type rejection.',
        file: {
          name: 'payload.exe',
          type: 'application/x-msdownload',
          data: Buffer.from('MZ fake binary').toString('base64'),
        },
      });
    expect(invalidType.status).toBe(400);

    // Rejects mismatched magic bytes (pretending to be PNG but content is text)
    const spoofedPng = await request(s.server)
      .post('/api/evidence')
      .set(auth(student1))
      .send({
        projectId: lab.id,
        title: 'Spoofed Extension',
        explanation: 'Testing header magic bytes validation.',
        file: {
          name: 'fake.png',
          type: 'image/png',
          data: Buffer.from('This is not a real PNG image file!').toString('base64'),
        },
      });
    expect(spoofedPng.status).toBe(400);

    // Accepts valid PNG with genuine magic bytes
    const validPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const ok = await request(s.server)
      .post('/api/evidence')
      .set(auth(student1))
      .send({
        projectId: lab.id,
        title: 'Valid Lab Evidence PoC',
        explanation: 'Captured screenshot of reflected parameter.',
        file: {
          name: 'poc.png',
          type: 'image/png',
          data: validPng,
        },
      });
    expect(ok.status).toBe(201);
    expect(ok.body.fileType).toBe('image/png');
    expect(ok.body.status).toBe('SUBMITTED');
  });
});

describe('Guided Lab 2.0: Lab Progress Tracker & Lab Completion', () => {
  it('tracks all 6 stages and reflects progress accurately', async () => {
    // Check initial lab progress
    const initProg = await request(s.server)
      .get('/api/labs/vulnshop/progress')
      .set(auth(student1));
    expect(initProg.status).toBe(200);
    expect(initProg.body.stages.length).toBe(6);
    expect(initProg.body.stages.map((st: any) => st.key)).toEqual([
      'INTRODUCTION',
      'EXPLORATION',
      'INVESTIGATION',
      'EVIDENCE',
      'FLAG_SUBMISSION',
      'COMPLETED',
    ]);

    // Advance stage to INVESTIGATION
    const adv = await request(s.server)
      .post('/api/labs/vulnshop/progress/stage')
      .set(auth(student1))
      .send({ stage: 'INVESTIGATION' });
    expect(adv.status).toBe(200);
    expect(adv.body.currentStage).toBe('INVESTIGATION');
    expect(adv.body.completedStages).toContain('INTRODUCTION');
    expect(adv.body.completedStages).toContain('EXPLORATION');
    expect(adv.body.completedStages).toContain('INVESTIGATION');

    // Contextual tools recommendation endpoint
    const tools = await request(s.server)
      .get('/api/labs/vulnshop/tools')
      .set(auth(student1));
    expect(tools.status).toBe(200);
    expect(Array.isArray(tools.body)).toBe(true);
    expect(tools.body.length).toBeGreaterThan(0);
    expect(tools.body[0].safeExample).toBeDefined();
    expect(tools.body[0].safetyWarning).toContain('CyberArena');
  });
});
