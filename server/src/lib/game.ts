import crypto from 'node:crypto';
import type { Difficulty, Severity } from '@prisma/client';
import { config } from '../config.js';

export const DIFFICULTY_XP: Record<Difficulty, number> = {
  BEGINNER: 100,
  EASY: 150,
  MEDIUM: 300,
  HARD: 500,
  EXPERT: 800,
  ELITE: 1200,
};

export const SEVERITY_POINTS: Record<Severity, number> = {
  CRITICAL: 1000,
  HIGH: 700,
  MEDIUM: 400,
  LOW: 200,
  INFORMATIONAL: 50,
};

export const BONUS_XP = { explanation: 50, impact: 25, remediation: 25 };

export const LEVELS = [
  { level: 1, name: 'Skript havaskori', minXp: 0 },
  { level: 2, name: 'Kiber boshlovchi', minXp: 300 },
  { level: 3, name: 'Kichik xaker', minXp: 800 },
  { level: 4, name: 'Xavfsizlik tadqiqotchisi', minXp: 1500 },
  { level: 5, name: 'Veb xavfsizlik tahlilchisi', minXp: 2500 },
  { level: 6, name: 'Kichik pentester', minXp: 4000 },
  { level: 7, name: 'Xavfsizlik mutaxassisi', minXp: 6000 },
  { level: 8, name: 'Red Team operatori', minXp: 8500 },
  { level: 9, name: 'Elita xakeri', minXp: 11500 },
  { level: 10, name: 'Kiber afsona', minXp: 15000 },
];

export function levelFor(xp: number) {
  let cur = LEVELS[0];
  for (const l of LEVELS) if (xp >= l.minXp) cur = l;
  const next = LEVELS.find((l) => l.level === cur.level + 1) ?? null;
  return { ...cur, next, progress: next ? (xp - cur.minXp) / (next.minXp - cur.minXp) : 1 };
}

export function hashFlag(flag: string) {
  return crypto.createHash('sha256').update(flag.trim()).digest('hex');
}

/** Per-user dynamic flag: students cannot share flags with each other. */
export function dynamicFlag(userId: string, challengeSlug: string) {
  const mac = crypto.createHmac('sha256', config.flagSecret).update(`${userId}:${challengeSlug}`).digest('hex').slice(0, 20);
  return `CA{${challengeSlug.replace(/-/g, '_')}_${mac}}`;
}

export function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Kahoot scoring: correct answers earn 50% base + up to 50% speed bonus. */
export function quizPoints(maxPoints: number, responseMs: number, limitMs: number) {
  const ratio = Math.min(Math.max(responseMs / limitMs, 0), 1);
  return Math.round(maxPoints * (0.5 + 0.5 * (1 - ratio)));
}

export const QUIZ_XP_DIVISOR = 20; // 1000-pt question -> up to 50 XP

/**
 * Dynamic Hint System: Configurable XP bonus reduction.
 * Progressive hints: 3 progressive hints.
 * Sequential unlocks: 0 -> 1 -> 2.
 * - Hint 1 (index 0): 10% penalty
 * - Hint 2 (index 1): 15% penalty (cumulative 25%)
 * - Hint 3 (index 2): 15% penalty (cumulative 40%)
 * Max penalty is capped at 50% so students always receive at least 50% XP for solving.
 */
export const HINT_PENALTY_CONFIG = {
  penaltyRates: [0.10, 0.15, 0.15],
  maxPenaltyRate: 0.50,
};

export function calculateHintPenalty(unlockedIndices: number[], baseXp: number): {
  penaltyRate: number;
  penaltyXp: number;
  netXp: number;
} {
  const uniqueIndices = [...new Set(unlockedIndices)].filter(
    (i) => i >= 0 && i < HINT_PENALTY_CONFIG.penaltyRates.length,
  );
  let totalRate = 0;
  for (const idx of uniqueIndices) {
    totalRate += HINT_PENALTY_CONFIG.penaltyRates[idx];
  }
  totalRate = Math.min(totalRate, HINT_PENALTY_CONFIG.maxPenaltyRate);
  const penaltyXp = Math.round(baseXp * totalRate);
  const netXp = Math.max(1, baseXp - penaltyXp);
  return { penaltyRate: totalRate, penaltyXp, netXp };
}

