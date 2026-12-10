import type { Server, Socket } from 'socket.io';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { quizPoints, QUIZ_XP_DIVISOR } from '../lib/game.js';
import { afterXp, checkAchievements, grantXp, notify } from '../services/rewards.js';
import type { AuthUser } from '../lib/auth.js';
import { audit } from '../lib/audit.js';

interface Q {
  id: string;
  text: string;
  options: string[];
  correctIndex: number;
  timeLimitSec: number;
  points: number;
}
interface Game {
  id: string;
  hostId: string;
  questions: Q[];
  index: number;
  phase: 'lobby' | 'question' | 'reveal' | 'finished';
  startedAt: number;
  endsAt: number;
  answered: Set<string>; // userIds answered current question
  timer?: NodeJS.Timeout;
}

const games = new Map<string, Game>();
const room = (id: string) => `comp:${id}`;
const hostRoom = (id: string) => `comp:${id}:host`;

type Ack = (r: unknown) => void;
const safeAck = (ack: unknown): Ack => (typeof ack === 'function' ? (ack as Ack) : () => {});

async function loadGame(id: string): Promise<Game | null> {
  const existing = games.get(id);
  if (existing) return existing;
  const c = await prisma.competition.findUnique({ where: { id }, include: { quiz: { include: { questions: { orderBy: { order: 'asc' } } } } } });
  if (!c || c.status === 'FINISHED') return null;
  const g: Game = {
    id: c.id,
    hostId: c.hostId,
    questions: c.quiz.questions.map((q) => ({ id: q.id, text: q.text, options: q.options, correctIndex: q.correctIndex, timeLimitSec: q.timeLimitSec, points: q.points })),
    index: c.currentQuestion,
    // After a restart a running game resumes at the reveal of its current question.
    phase: c.status === 'LOBBY' ? 'lobby' : 'reveal',
    startedAt: 0,
    endsAt: 0,
    answered: new Set(),
  };
  games.set(id, g);
  return g;
}

async function leaderboard(id: string) {
  const ps = await prisma.competitionParticipant.findMany({
    where: { competitionId: id },
    include: { user: { select: { id: true, username: true, avatar: true } } },
    orderBy: [{ score: 'desc' }, { joinedAt: 'asc' }],
  });
  return ps.map((p, i) => ({ rank: i + 1, userId: p.userId, username: p.user.username, avatar: p.user.avatar, score: p.score, correctCount: p.correctCount }));
}

async function broadcastParticipants(io: Server, id: string) {
  io.to(room(id)).emit('battle:participants', await leaderboard(id));
}

/** Public question payload — never includes the correct answer. */
function publicQuestion(g: Game) {
  const q = g.questions[g.index];
  return { competitionId: g.id, index: g.index, total: g.questions.length, text: q.text, options: q.options, timeLimitSec: q.timeLimitSec, endsAt: g.endsAt };
}

async function nextQuestion(io: Server, g: Game) {
  if (g.index + 1 >= g.questions.length) return finish(io, g);
  g.index += 1;
  g.phase = 'question';
  g.answered = new Set();
  const q = g.questions[g.index];
  g.startedAt = Date.now();
  g.endsAt = g.startedAt + q.timeLimitSec * 1000;
  await prisma.competition.update({ where: { id: g.id }, data: { currentQuestion: g.index } });
  io.to(room(g.id)).emit('battle:question', publicQuestion(g));
  clearTimeout(g.timer);
  g.timer = setTimeout(() => reveal(io, g).catch(console.error), q.timeLimitSec * 1000 + 300);
}

async function reveal(io: Server, g: Game) {
  if (g.phase !== 'question') return;
  clearTimeout(g.timer);
  g.phase = 'reveal';
  const q = g.questions[g.index];
  const answers = await prisma.quizAnswer.findMany({ where: { competitionId: g.id, questionId: q.id } });
  const counts = q.options.map((_, i) => answers.filter((a) => a.choiceIndex === i).length);
  const lb = await leaderboard(g.id);
  io.to(room(g.id)).emit('battle:reveal', {
    index: g.index,
    correctIndex: q.correctIndex,
    counts,
    leaderboard: lb,
    isLast: g.index + 1 >= g.questions.length,
  });
}

async function finish(io: Server, g: Game) {
  clearTimeout(g.timer);
  g.phase = 'finished';
  const lb = await leaderboard(g.id);
  await prisma.$transaction(async (tx) => {
    for (const r of lb) await tx.competitionParticipant.update({ where: { competitionId_userId: { competitionId: g.id, userId: r.userId } }, data: { rank: r.rank } });
    await tx.competition.update({ where: { id: g.id }, data: { status: 'FINISHED', endedAt: new Date() } });
  });
  // XP is granted once per participant per competition (idempotent ledger key = competition id).
  for (const r of lb) {
    const xp = Math.round(r.score / QUIZ_XP_DIVISOR);
    if (xp > 0) {
      const res = await prisma.$transaction((tx) => grantXp(tx, r.userId, xp, 'QUIZ', g.id, `Jonli jang: ${r.rank}-o'rin`));
      await afterXp(r.userId, res, 'Jonli jang');
    } else await checkAchievements(r.userId);
    await notify(r.userId, 'BATTLE', 'Jonli jang yakunlandi', `Siz ${r.score} ball bilan ${r.rank}-o'rinni egalladingiz.`);
  }
  io.to(room(g.id)).emit('battle:finished', { competitionId: g.id, leaderboard: lb, podium: lb.slice(0, 3) });
  games.delete(g.id);
}

export function registerBattle(io: Server, socket: Socket) {
  const user = socket.data.user as AuthUser;

  socket.on('battle:host', async (p: { competitionId?: string }, ack) => {
    const done = safeAck(ack);
    try {
      const c = await prisma.competition.findUnique({ where: { id: String(p?.competitionId) }, include: { quiz: { select: { title: true } } } });
      if (!c || (c.hostId !== user.id && user.role !== 'ADMIN')) return done({ error: 'Bu sizning musobaqangiz emas' });
      socket.join([room(c.id), hostRoom(c.id)]);
      const g = await loadGame(c.id);
      done({
        ok: true,
        competition: { id: c.id, pin: c.pin, status: c.status, title: c.quiz.title },
        phase: g?.phase ?? 'finished',
        question: g && g.phase === 'question' ? publicQuestion(g) : null,
        total: g?.questions.length ?? 0,
        index: g?.index ?? -1,
        participants: await leaderboard(c.id),
      });
    } catch (e) {
      console.error(e);
      done({ error: 'Xatolik yuz berdi' });
    }
  });

  socket.on('battle:join', async (p: { pin?: string }, ack) => {
    const done = safeAck(ack);
    try {
      if (user.role !== 'STUDENT') return done({ error: "O'yinchi sifatida faqat talabalar qo'shila oladi" });
      const pin = String(p?.pin ?? '').trim();
      if (!/^\d{6}$/.test(pin)) return done({ error: "PIN 6 ta raqamdan iborat bo'lishi kerak" });
      const c = await prisma.competition.findFirst({ where: { pin, status: { in: ['LOBBY', 'RUNNING'] } }, include: { quiz: { select: { title: true } } } });
      if (!c) return done({ error: "Bu PIN bilan faol musobaqa yo'q" });
      await prisma.competitionParticipant.upsert({
        where: { competitionId_userId: { competitionId: c.id, userId: user.id } },
        create: { competitionId: c.id, userId: user.id },
        update: {},
      });
      socket.join(room(c.id));
      const g = await loadGame(c.id);
      await broadcastParticipants(io, c.id);
      done({
        ok: true,
        competition: { id: c.id, title: c.quiz.title, status: c.status },
        phase: g?.phase,
        question: g && g.phase === 'question' && !g.answered.has(user.id) ? publicQuestion(g) : null,
      });
    } catch (e) {
      console.error(e);
      done({ error: "Qo'shilib bo'lmadi" });
    }
  });

  socket.on('battle:start', async (p: { competitionId?: string }, ack) => {
    const done = safeAck(ack);
    const g = await loadGame(String(p?.competitionId));
    if (!g || (g.hostId !== user.id && user.role !== 'ADMIN')) return done({ error: "Ruxsat yo'q" });
    if (g.phase !== 'lobby') return done({ error: 'Allaqachon boshlangan' });
    const players = await prisma.competitionParticipant.count({ where: { competitionId: g.id } });
    if (!players) return done({ error: 'Kamida bitta ishtirokchini kuting' });
    await prisma.competition.update({ where: { id: g.id }, data: { status: 'RUNNING', startedAt: new Date() } });
    await audit(null, 'competition.start', g.id, { players }, user.id);
    // Countdown before the first question.
    io.to(room(g.id)).emit('battle:countdown', { seconds: 3 });
    g.phase = 'reveal';
    setTimeout(() => nextQuestion(io, g).catch(console.error), 3000);
    done({ ok: true });
  });

  socket.on('battle:next', async (p: { competitionId?: string }, ack) => {
    const done = safeAck(ack);
    const g = await loadGame(String(p?.competitionId));
    if (!g || (g.hostId !== user.id && user.role !== 'ADMIN')) return done({ error: "Ruxsat yo'q" });
    if (g.phase === 'question') await reveal(io, g);
    else if (g.phase === 'reveal') await nextQuestion(io, g);
    done({ ok: true });
  });

  socket.on('battle:end', async (p: { competitionId?: string }, ack) => {
    const done = safeAck(ack);
    const g = await loadGame(String(p?.competitionId));
    if (!g || (g.hostId !== user.id && user.role !== 'ADMIN')) return done({ error: "Ruxsat yo'q" });
    await finish(io, g);
    done({ ok: true });
  });

  socket.on('battle:answer', async (p: { competitionId?: string; index?: number; choice?: number }, ack) => {
    const done = safeAck(ack);
    try {
      const g = games.get(String(p?.competitionId));
      if (!g || g.phase !== 'question' || p.index !== g.index) return done({ error: 'Savol yopilgan' });
      const now = Date.now();
      if (now > g.endsAt + 250) return done({ error: 'Vaqt tugadi' });
      const q = g.questions[g.index];
      const choice = Number(p.choice);
      if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return done({ error: "Noto'g'ri variant" });
      if (g.answered.has(user.id)) return done({ error: 'Allaqachon javob berilgan' });
      const participant = await prisma.competitionParticipant.findUnique({ where: { competitionId_userId: { competitionId: g.id, userId: user.id } } });
      if (!participant) return done({ error: "Avval musobaqaga qo'shiling" });
      g.answered.add(user.id);
      // Timing and correctness are computed on the server only.
      const responseMs = now - g.startedAt;
      const correct = choice === q.correctIndex;
      const points = correct ? quizPoints(q.points, responseMs, q.timeLimitSec * 1000) : 0;
      try {
        await prisma.$transaction([
          prisma.quizAnswer.create({ data: { competitionId: g.id, participantId: participant.id, questionId: q.id, choiceIndex: choice, correct, points, responseMs } }),
          prisma.competitionParticipant.update({ where: { id: participant.id }, data: { score: { increment: points }, correctCount: { increment: correct ? 1 : 0 } } }),
        ]);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return done({ error: 'Allaqachon javob berilgan' });
        throw e;
      }
      done({ ok: true, received: true });
      // Correctness is delivered privately only after submission.
      socket.emit('battle:answerResult', { index: g.index, correct, points });
      const total = await prisma.competitionParticipant.count({ where: { competitionId: g.id } });
      // Scores stay hidden until reveal so nobody can infer the correct option mid-question.
      io.to(hostRoom(g.id)).emit('battle:answerCount', { answered: g.answered.size, total });
      if (g.answered.size >= total) await reveal(io, g);
    } catch (e) {
      console.error(e);
      done({ error: "Javobni yuborib bo'lmadi" });
    }
  });
}
