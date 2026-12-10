// Missiya tizimi turlari. Javob kalitlari (correct/accept/rubric) faqat serverda qoladi.
import { z } from 'zod';

export const TASK_TYPES = ['mcq', 'quiz', 'flag', 'log', 'code', 'evidence', 'config', 'defense', 'report', 'terminal'] as const;
export type TaskType = (typeof TASK_TYPES)[number];

const choice = z.object({ id: z.string().min(1).max(40), label: z.string().min(1).max(500), detail: z.string().max(1000).optional() });
const baseTask = {
  key: z.string().min(1).max(40).regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(160),
  instructions: z.string().min(1).max(2000),
  outcome: z.string().min(1).max(500), // kutilgan o'quv natijasi
  explanation: z.string().min(1).max(2000), // to'g'ri javobdan keyin ko'rsatiladi
  hint: z.string().max(500).optional(), // vazifaga xos bepul yo'l-yo'riq
};

/** Tanlovli vazifalar: mcq, code, log, evidence, config, defense. */
const selectTask = z.object({
  ...baseTask,
  type: z.enum(['mcq', 'code', 'log', 'evidence', 'config', 'defense']),
  multiple: z.boolean().default(false),
  choices: z.array(choice).min(2).max(20),
  correct: z.array(z.string()).min(1),
  columns: z.array(z.string()).max(8).optional(), // log jadvali ustunlari
  rows: z.record(z.string(), z.array(z.string())).optional(), // choice id → ustun qiymatlari
  code: z.object({ title: z.string(), lang: z.string(), code: z.string().max(6000) }).optional(),
});
const quizTask = z.object({
  ...baseTask,
  type: z.literal('quiz'),
  passCount: z.number().int().min(1).optional(),
  questions: z.array(z.object({ q: z.string().min(1), options: z.array(z.string()).min(2).max(6), correct: z.number().int().min(0) })).min(1).max(10),
});
const flagTask = z.object({
  ...baseTask,
  type: z.literal('flag'),
  material: z.string().max(4000).optional(),
  accept: z.array(z.string().min(1)).min(1),
});
const reportTask = z.object({
  ...baseTask,
  type: z.literal('report'),
  causeOptions: z.array(choice).min(2),
  causeCorrect: z.string(),
  evidenceRequired: z.array(z.string()).min(1), // dosyedagi topilma kalitlari
  evidenceDecoys: z.array(choice), // aloqasi yo'q "shovqin" elementlar
  risks: z.array(z.object({ key: z.string(), label: z.string(), accept: z.array(z.string()).min(1) })).min(1),
  severityOptions: z.array(z.string()).min(2),
  recommendations: z.array(choice).min(2),
  recommendationsCorrect: z.array(z.string()).min(1),
  sections: z.array(z.object({ key: z.string(), label: z.string(), minLength: z.number().int().min(10).max(2000) })).min(1),
  passScore: z.number().int().min(1).max(100).default(60),
});

/** Haqiqiy Linux terminali: javob yoki muhit holati konteyner ichida (ca-check) tekshiriladi. */
const terminalTask = z.object({
  ...baseTask,
  type: z.literal('terminal'),
  input: z.boolean().default(true), // false — faqat muhit holati tekshiriladi ("Tekshirish" tugmasi)
  placeholder: z.string().max(80).optional(),
});

export const taskSchema = z.discriminatedUnion('type', [selectTask, quizTask, flagTask, reportTask, terminalTask]);
export const stageSchema = z.object({ key: z.string().min(1).max(40), title: z.string().min(1).max(160), intro: z.string().max(2000).default(''), tasks: z.array(taskSchema).min(1).max(6) });
export const stagesSchema = z.array(stageSchema).min(1).max(6);
export const discoveriesSchema = z.array(z.object({ key: z.string().min(1).max(40), title: z.string().min(1).max(200), detail: z.string().max(1000) })).max(10);
export const hintsSchema = z.array(z.string().min(1).max(600)).max(3);

export type Task = z.infer<typeof taskSchema>;
export type SelectTask = z.infer<typeof selectTask>;
export type ReportTask = z.infer<typeof reportTask>;
export type TerminalTask = z.infer<typeof terminalTask>;
export type Stage = z.infer<typeof stageSchema>;
export type Discovery = z.infer<typeof discoveriesSchema>[number];

export interface MissionDef {
  slug: string;
  order: number;
  title: string;
  difficulty: 'EASY' | 'MEDIUM' | 'COMPLEX';
  category: string;
  estimatedMin: number;
  story: string;
  briefing: string;
  objectives: string[];
  stages: z.input<typeof stagesSchema>;
  hints: string[];
  discoveries: Discovery[];
  xpReward: number;
  hintPenaltyPct?: number;
  terminalScenario?: string;
}
