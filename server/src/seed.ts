import bcrypt from 'bcryptjs';
import { prisma } from './lib/prisma.js';
import { config } from './config.js';
import { DIFFICULTY_XP, hashFlag } from './lib/game.js';
import { ACHIEVEMENTS, DEMO_QUIZ, LABS } from './labsData.js';
import { CYBER_SHIELD, CYBER_SHIELD_MISSIONS } from './missions/cyberShield.js';
import { GHOST_SHELL, GHOST_SHELL_MISSIONS } from './missions/ghostShell.js';
import type { MissionDef } from './missions/types.js';
import { stagesSchema } from './missions/types.js';

/**
 * Idempotent seed. Content (labs, challenges, achievements) is upserted every run.
 * Demo accounts are created in non-production only. Credentials for development:
 *   admin@cyberarena.local   / Admin123!
 *   mentor@cyberarena.local  / Mentor123!
 *   alice@cyberarena.local   / Student123!  (also bob, carol, dave)
 * In production set ADMIN_EMAIL + ADMIN_PASSWORD to bootstrap the first admin.
 */
export async function seed() {
  for (const a of ACHIEVEMENTS) await prisma.achievement.upsert({ where: { key: a.key }, create: a, update: a });
  await seedCampaign(CYBER_SHIELD, CYBER_SHIELD_MISSIONS);
  await seedCampaign(GHOST_SHELL, GHOST_SHELL_MISSIONS);

  for (const { challenges, ...lab } of LABS) {
    const p = await prisma.labProject.upsert({ where: { slug: lab.slug }, create: lab, update: { ...lab } });
    for (const c of challenges) {
      const data = { ...c, projectId: p.id, xpReward: c.xpReward ?? DIFFICULTY_XP[c.difficulty], flagType: 'DYNAMIC' as const, status: 'VERIFIED' as const };
      await prisma.labChallenge.upsert({ where: { slug: c.slug }, create: data, update: data });
    }
  }

  const warmup = {
    title: 'Kodlash shifrlash emas',
    description: "Amaliyotchi xush kelibsiz flagini e'lon qilishdan oldin uni «shifrlagan»: Q0F7ZW5jMGQxbmdfMXNfbjB0X2NyeXB0MH0= — uni tiklang.",
    category: 'Kriptografiya',
    difficulty: 'BEGINNER' as const,
    xpReward: DIFFICULTY_XP.BEGINNER,
    timeLimitMin: 15,
    hints: [
      "Oxiridagi = belgisi mashhur to'ldiruvchi (padding) belgidir.",
      "Bu matn Base64 kodlash tizimi orqali o'zgartirilgan.",
      "Terminalda 'echo <matn> | base64 -d' buyrug'ini yoki CyberChef vositasini sinab ko'ring.",
    ],
    flagType: 'STATIC' as const,
    flagHash: hashFlag('CA{enc0d1ng_1s_n0t_crypt0}'),
    status: 'VERIFIED' as const,
    learningObjective: 'Kodlashni shifrlashdan farqlash.',
    remediation: "Maxfiylik uchun boshqariladigan kalitlar bilan haqiqiy shifrlashdan (masalan, AES-GCM) foydalaning.",
  };
  await prisma.labChallenge.upsert({ where: { slug: 'warmup-encoding' }, create: { slug: 'warmup-encoding', ...warmup }, update: warmup });

  for (const [key, value] of Object.entries({ registrationOpen: 'true', labSessionMinutes: String(config.labSessionMinutes), platformName: 'CyberArena' }))
    await prisma.platformSetting.upsert({ where: { key }, create: { key, value }, update: {} });

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await prisma.user.upsert({
      where: { email: process.env.ADMIN_EMAIL.toLowerCase() },
      create: { email: process.env.ADMIN_EMAIL.toLowerCase(), username: 'admin', role: 'ADMIN', passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10), profile: { create: {} } },
      update: {},
    });
  }

  if (!config.isProd && (await prisma.user.count()) === 0) {
    const mk = async (username: string, role: 'ADMIN' | 'MENTOR' | 'STUDENT', pw: string, groupId?: string) =>
      prisma.user.create({
        data: { email: `${username}@cyberarena.local`, username, role, passwordHash: await bcrypt.hash(pw, 10), groupId, profile: { create: {} } },
      });
    await mk('admin', 'ADMIN', 'Admin123!');
    const mentor = await mk('mentor', 'MENTOR', 'Mentor123!');
    const g = await prisma.group.create({ data: { name: 'Red Team Alfa', mentorId: mentor.id } });
    for (const s of ['alice', 'bob', 'carol', 'dave']) await mk(s, 'STUDENT', 'Student123!', g.id);
    await prisma.quiz.create({
      data: {
        title: DEMO_QUIZ.title,
        description: DEMO_QUIZ.description,
        createdById: mentor.id,
        questions: { create: DEMO_QUIZ.questions.map((q, i) => ({ ...q, order: i, timeLimitSec: 20, points: 1000 })) },
      },
    });
  }
  // Eski inglizcha demo viktorinani o'zbekchaga yangilash.
  const oldQuiz = await prisma.quiz.findFirst({ where: { title: 'Web Security Fundamentals' } });
  if (oldQuiz) {
    await prisma.$transaction([
      prisma.quizQuestion.deleteMany({ where: { quizId: oldQuiz.id } }),
      prisma.quiz.update({
        where: { id: oldQuiz.id },
        data: {
          title: DEMO_QUIZ.title,
          description: DEMO_QUIZ.description,
          questions: { create: DEMO_QUIZ.questions.map((q, i) => ({ ...q, order: i, timeLimitSec: 20, points: 1000 })) },
        },
      }),
    ]);
  }
  console.log('Seed complete');
}

/** OPERATION: CYBER SHIELD kampaniyasi: yo'q bo'lsa nashr qilingan holda yaratiladi, mavjud bo'lsa kontent yangilanadi (holat saqlanadi). */
async function seedCampaign(def: { slug: string; title: string; tagline: string; story: string; badgeKey: string }, missions: MissionDef[]) {
  const c = await prisma.missionCampaign.upsert({
    where: { slug: def.slug },
    create: { ...def, status: 'PUBLISHED' },
    update: { title: def.title, tagline: def.tagline, story: def.story, badgeKey: def.badgeKey },
  });
  let prev: string | null = null;
  for (const m of missions) {
    const stages = stagesSchema.parse(m.stages);
    const content = {
      order: m.order, title: m.title, difficulty: m.difficulty, category: m.category, estimatedMin: m.estimatedMin, story: m.story, briefing: m.briefing,
      objectives: m.objectives, stages, hints: m.hints, discoveries: m.discoveries, xpReward: m.xpReward, hintPenaltyPct: m.hintPenaltyPct ?? 10, terminalScenario: m.terminalScenario ?? null, prerequisiteId: prev,
    };
    const row: { id: string } = await prisma.mission.upsert({
      where: { campaignId_slug: { campaignId: c.id, slug: m.slug } },
      create: { ...content, campaignId: c.id, slug: m.slug, status: c.status },
      update: content,
    });
    prev = row.id;
  }
}
