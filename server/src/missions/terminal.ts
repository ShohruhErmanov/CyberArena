// Missiyalar uchun haqiqiy Linux terminali. Konteynerlarni faqat lab-runner yaratadi (Docker soketi faqat unda).
// API: sessiya hisobi, javobni konteyner ichida tekshirish, brauzer <-> TTY oqimini socket.io orqali uzatish.
import http from 'node:http';
import type { Duplex } from 'node:stream';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';

export const TERMINAL_SCENARIOS = ['gs-orientation', 'gs-log-hunter', 'gs-permissions', 'gs-persistence', 'gs-closure'] as const;
export const TERMINAL_TTL_MIN = 60;

export interface TerminalBackend {
  enabled: boolean;
  create(sessionId: string, scenario: string, ttlSec: number): Promise<{ handle: string }>;
  destroy(sessionId: string): Promise<void>;
  check(sessionId: string, task: string, answer: string): Promise<{ ok: boolean; message: string }>;
  attach(sessionId: string, cols: number, rows: number): Promise<{ stream: Duplex; execId: string }>;
  resize(sessionId: string, execId: string, cols: number, rows: number): Promise<void>;
}

class RunnerBackend implements TerminalBackend {
  enabled = true;
  private async call(method: string, p: string, body?: unknown) {
    const r = await fetch(`${config.labRunnerUrl}${p}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-runner-token': config.labRunnerToken },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(45000),
    });
    const data = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) throw Object.assign(new Error(String(data.error ?? `runner ${r.status}`)), { status: r.status });
    return data;
  }
  async create(sessionId: string, scenario: string, ttlSec: number) {
    const d = await this.call('POST', '/terminals', { sessionId, scenario, ttlSec });
    return { handle: String(d.handle ?? '') };
  }
  async destroy(sessionId: string) {
    await this.call('DELETE', `/terminals/${sessionId}`);
  }
  async check(sessionId: string, task: string, answer: string) {
    const d = await this.call('POST', `/terminals/${sessionId}/check`, { task, answer });
    return { ok: d.ok === true, message: String(d.message ?? '') };
  }
  async resize(sessionId: string, execId: string, cols: number, rows: number) {
    await this.call('POST', `/terminals/${sessionId}/resize`, { execId, cols, rows });
  }
  attach(sessionId: string, cols: number, rows: number) {
    return new Promise<{ stream: Duplex; execId: string }>((resolve, reject) => {
      const u = new URL(`${config.labRunnerUrl}/terminals/${sessionId}/attach?cols=${cols}&rows=${rows}`);
      const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers: { 'x-runner-token': config.labRunnerToken, Connection: 'Upgrade', Upgrade: 'tcp' } });
      req.on('upgrade', (res, socket) => resolve({ stream: socket, execId: String(res.headers['x-exec-id'] ?? '') }));
      req.on('response', (res) => reject(new Error(`attach ${res.statusCode}`)));
      req.on('error', reject);
      req.setTimeout(20000, () => req.destroy(new Error('attach timeout')));
      req.end();
    });
  }
}

const disabled: TerminalBackend = {
  enabled: false,
  create: async () => { throw new Error('disabled'); },
  destroy: async () => {},
  check: async () => { throw new Error('disabled'); },
  attach: async () => { throw new Error('disabled'); },
  resize: async () => {},
};

let backend: TerminalBackend = config.labDriver === 'docker' || process.env.TERMINAL_ENABLED === '1' ? new RunnerBackend() : disabled;
export const terminalBackend = () => backend;
/** Testlar uchun: soxta backend o'rnatish. */
export const setTerminalBackend = (b: TerminalBackend) => { backend = b; };

export function activeTerminal(userId: string, missionId: string) {
  return prisma.terminalSession.findFirst({ where: { userId, missionId, status: 'RUNNING', expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
}

async function stop(id: string) {
  await prisma.terminalSession.update({ where: { id }, data: { status: 'STOPPED' } }).catch(() => {});
  await backend.destroy(id).catch((e) => console.error('terminal destroy', (e as Error).message));
}

export async function stopUserTerminals(userId: string, missionId?: string) {
  const list = await prisma.terminalSession.findMany({ where: { userId, status: { in: ['RUNNING', 'STARTING'] }, ...(missionId ? { missionId } : {}) } });
  for (const s of list) await stop(s.id);
}

/** Bitta talabaga bitta faol terminal: yangisi ochilsa, eskisi yopiladi. */
export async function startTerminal(userId: string, missionId: string, scenario: string) {
  await stopUserTerminals(userId);
  const s = await prisma.terminalSession.create({ data: { userId, missionId, scenario, expiresAt: new Date(Date.now() + TERMINAL_TTL_MIN * 60_000) } });
  try {
    const r = await backend.create(s.id, scenario, TERMINAL_TTL_MIN * 60);
    return await prisma.terminalSession.update({ where: { id: s.id }, data: { status: 'RUNNING', handle: r.handle } });
  } catch (e) {
    await prisma.terminalSession.update({ where: { id: s.id }, data: { status: 'FAILED' } });
    throw e;
  }
}

export async function sweepTerminals() {
  const old = await prisma.terminalSession.findMany({ where: { status: { in: ['RUNNING', 'STARTING'] }, expiresAt: { lt: new Date() } } });
  for (const s of old) await stop(s.id);
}
export function startTerminalSweeper() {
  setInterval(() => sweepTerminals().catch((e) => console.error('terminal sweep', e.message)), 60_000).unref();
}
