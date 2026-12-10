import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as ioc, type Socket } from 'socket.io-client';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';

let s: Awaited<ReturnType<typeof startServers>>;
const sockets: Socket[] = [];

beforeAll(async () => {
  s = await startServers();
});
afterAll(async () => {
  sockets.forEach((x) => x.close());
  await s.close();
  await prisma.$disconnect();
});

function connect(token: string) {
  const sock = ioc(s.apiUrl, { auth: { token }, transports: ['websocket'], forceNew: true });
  sockets.push(sock);
  return new Promise<Socket>((resolve, reject) => {
    sock.on('connect', () => resolve(sock));
    sock.on('connect_error', reject);
  });
}
const emit = <T = Record<string, unknown>>(sock: Socket, ev: string, data: unknown) => new Promise<T>((r) => sock.emit(ev, data, r));
const once = <T = Record<string, unknown>>(sock: Socket, ev: string) => new Promise<T>((r) => sock.once(ev, r));

describe('live battle', () => {
  it('rejects unauthenticated sockets', async () => {
    await expect(connect('bad-token')).rejects.toThrow();
  });

  it('runs a multiplayer quiz with server-side scoring, hidden answers and persistent results', async () => {
    const mentorTok = await login(s.server, 'mentor', 'Mentor123!');
    const tokens = await Promise.all(['carol', 'dave', 'alice'].map((u) => login(s.server, u, 'Student123!')));
    const quiz = await request(s.server)
      .post('/api/quizzes')
      .set('Authorization', `Bearer ${mentorTok}`)
      .send({
        title: 'Battle Test',
        questions: [
          { text: 'Q1?', options: ['a', 'b', 'c'], correctIndex: 2, timeLimitSec: 10 },
          { text: 'Q2?', options: ['x', 'y'], correctIndex: 0, timeLimitSec: 10 },
        ],
      });
    expect(quiz.status).toBe(201);
    const comp = await request(s.server).post('/api/competitions').set('Authorization', `Bearer ${mentorTok}`).send({ quizId: quiz.body.id });
    expect(comp.body.pin).toMatch(/^\d{6}$/);

    const host = await connect(mentorTok);
    const hostState = await emit(host, 'battle:host', { competitionId: comp.body.id });
    expect(hostState.ok).toBe(true);

    const players = await Promise.all(tokens.map(connect));
    // Mentor cannot join as a player; wrong PIN fails.
    expect((await emit(host, 'battle:join', { pin: comp.body.pin })).error).toBeTruthy();
    expect((await emit(players[0], 'battle:join', { pin: '000000' })).error).toBeTruthy();
    for (const p of players) expect((await emit(p, 'battle:join', { pin: comp.body.pin })).ok).toBe(true);

    const q1 = Promise.all(players.map((p) => once<{ index: number; options: string[]; correctIndex?: number }>(p, 'battle:question')));
    expect((await emit(host, 'battle:start', { competitionId: comp.body.id })).ok).toBe(true);
    const qs = await q1;
    expect(qs[0].index).toBe(0);
    expect(qs[0]).not.toHaveProperty('correctIndex');

    // carol correct fast, dave wrong, alice correct slower.
    const reveal1 = once<{ correctIndex: number; leaderboard: { username: string; score: number }[] }>(host, 'battle:reveal');
    const r0 = await emit(players[0], 'battle:answer', { competitionId: comp.body.id, index: 0, choice: 2 });
    expect(r0).toEqual({ ok: true, received: true });
    expect((await emit(players[0], 'battle:answer', { competitionId: comp.body.id, index: 0, choice: 2 })).error).toBe('Allaqachon javob berilgan');
    await emit(players[1], 'battle:answer', { competitionId: comp.body.id, index: 0, choice: 0 });
    await new Promise((r) => setTimeout(r, 400));
    await emit(players[2], 'battle:answer', { competitionId: comp.body.id, index: 0, choice: 2 });
    const rev = await reveal1; // all answered -> early reveal
    expect(rev.correctIndex).toBe(2);
    const lb = Object.fromEntries(rev.leaderboard.map((x) => [x.username, x.score]));
    expect(lb.dave).toBe(0);
    expect(lb.carol).toBeGreaterThan(lb.alice);
    expect(lb.alice).toBeGreaterThanOrEqual(500);

    const q2 = once(players[0], 'battle:question');
    await emit(host, 'battle:next', { competitionId: comp.body.id });
    await q2;
    const reveal2 = once(host, 'battle:reveal');
    for (const p of players) await emit(p, 'battle:answer', { competitionId: comp.body.id, index: 1, choice: 0 });
    await reveal2;

    const finished = once<{ podium: { username: string; rank: number }[] }>(players[1], 'battle:finished');
    await emit(host, 'battle:next', { competitionId: comp.body.id });
    const fin = await finished;
    expect(fin.podium[0].username).toBe('carol');

    const results = await request(s.server).get(`/api/competitions/${comp.body.id}/results`).set('Authorization', `Bearer ${tokens[0]}`);
    expect(results.body.status).toBe('FINISHED');
    expect(results.body.ranking[0].rank).toBe(1);
    const carol = await prisma.user.findUniqueOrThrow({ where: { username: 'carol' }, include: { achievements: { include: { achievement: true } } } });
    expect(carol.achievements.map((a) => a.achievement.key)).toContain('CTF_CHAMPION');
    const quizXp = await prisma.xPTransaction.findMany({ where: { source: 'QUIZ', refId: comp.body.id } });
    expect(quizXp.length).toBe(3);
  });
});
