// Missiya vazifalarini serverda tekshirish va talabaga javobsiz ko'rinish tayyorlash.
import { z } from 'zod';
import type { Discovery, ReportTask, SelectTask, Stage, Task } from './types.js';

export interface CaseItem extends Discovery {
  missionOrder: number;
  missionTitle: string;
}

/** Talabaga yuboriladigan vazifa: javob kalitlari olib tashlanadi. */
export function publicTask(t: Task, caseFile: CaseItem[]) {
  const base = { key: t.key, type: t.type, title: t.title, instructions: t.instructions, outcome: t.outcome, hint: t.hint ?? null };
  switch (t.type) {
    case 'quiz':
      return { ...base, passCount: t.passCount ?? t.questions.length, questions: t.questions.map(({ q, options }) => ({ q, options })) };
    case 'flag':
      return { ...base, material: t.material ?? null };
    case 'terminal':
      return { ...base, input: t.input, placeholder: t.placeholder ?? null };
    case 'report': {
      const evidence = [
        ...caseFile.filter((c) => !c.key.startsWith('m6-')).map((c) => ({ id: c.key, label: c.title, detail: `${c.missionOrder}-missiya: ${c.detail}` })),
        ...t.evidenceDecoys,
      ].sort((a, b) => a.label.localeCompare(b.label));
      return {
        ...base,
        causeOptions: t.causeOptions,
        evidence,
        risks: t.risks.map(({ key, label }) => ({ key, label })),
        severityOptions: t.severityOptions,
        recommendations: t.recommendations,
        sections: t.sections,
        passScore: t.passScore,
      };
    }
    default:
      return { ...base, multiple: t.multiple, choices: t.choices, columns: t.columns ?? null, rows: t.rows ?? null, code: t.code ?? null };
  }
}

export function publicStages(stages: Stage[], caseFile: CaseItem[], solved: Set<string>) {
  let open = true;
  return stages.map((s) => {
    const done = s.tasks.every((t) => solved.has(t.key));
    const view = {
      key: s.key,
      title: s.title,
      intro: s.intro,
      unlocked: open,
      completed: done,
      tasks: s.tasks.map((t) => ({ ...publicTask(t, caseFile), solved: solved.has(t.key), explanation: solved.has(t.key) ? t.explanation : null })),
    };
    if (!done) open = false;
    return view;
  });
}

const norm = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '');
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export const answerSchemas = {
  select: z.object({ selected: z.array(z.string().max(40)).min(1).max(20) }),
  quiz: z.object({ answers: z.array(z.number().int().min(0).max(10)).max(10) }),
  flag: z.object({ value: z.string().min(1).max(500) }),
  terminal: z.object({ value: z.string().max(200).default('') }),
  report: z.object({
    cause: z.string().max(40),
    evidence: z.array(z.string().max(40)).max(30),
    risks: z.record(z.string().max(40), z.string().max(40)),
    recommendations: z.array(z.string().max(40)).max(20),
    sections: z.record(z.string().max(40), z.string().max(5000)),
  }),
};

export interface Criterion {
  key: string;
  label: string;
  score: number;
  max: number;
  feedback: string;
}
export interface Evaluation {
  correct: boolean;
  feedback: string;
  stored: unknown; // tahlil uchun saqlanadigan javob
  report?: { criteria: Criterion[]; total: number; passed: boolean; content: z.infer<typeof answerSchemas.report> };
}

function evalSelect(t: SelectTask, raw: unknown): Evaluation {
  const { selected } = answerSchemas.select.parse(raw);
  const valid = new Set(t.choices.map((c) => c.id));
  const picked = [...new Set(selected)].filter((s) => valid.has(s));
  if (!picked.length) throw new z.ZodError([{ code: 'custom', path: ['selected'], message: "Noto'g'ri variant" }]);
  if (!t.multiple && picked.length !== 1) throw new z.ZodError([{ code: 'custom', path: ['selected'], message: 'Bitta variant tanlang' }]);
  const correct = sameSet(picked, t.correct);
  if (correct) return { correct, feedback: "To'g'ri!", stored: picked };
  if (!t.multiple) return { correct, feedback: "Bu javob noto'g'ri. Brifing va topilmalarni qayta ko'rib chiqing yoki maslahatdan foydalaning.", stored: picked };
  const hit = picked.filter((p) => t.correct.includes(p)).length;
  const extra = picked.length - hit;
  return { correct, feedback: `Hali to'liq emas: ${hit} ta to'g'ri tanlov topildi${extra ? `, ${extra} ta tanlov ortiqcha` : ''}${hit < t.correct.length ? ', ba\'zilari hali tanlanmagan' : ''}.`, stored: picked };
}

export function scoreReport(t: ReportTask, raw: unknown) {
  const a = answerSchemas.report.parse(raw);
  const criteria: Criterion[] = [];
  const causeOk = a.cause === t.causeCorrect;
  criteria.push({ key: 'identification', label: "Hodisani to'g'ri aniqlash", max: 20, score: causeOk ? 20 : 0, feedback: causeOk ? 'Asosiy sabab to\'g\'ri aniqlangan.' : "Asosiy sabab dosyedagi topilmalarga mos emas." });

  const ev = new Set(a.evidence);
  const tp = t.evidenceRequired.filter((k) => ev.has(k)).length;
  const decoys = t.evidenceDecoys.filter((d) => ev.has(d.id)).length;
  const evScore = Math.max(0, Math.round((20 * tp) / t.evidenceRequired.length) - 5 * decoys);
  criteria.push({ key: 'evidence', label: 'Dalilga asoslanish', max: 20, score: evScore, feedback: `${tp}/${t.evidenceRequired.length} ta asosiy dalil keltirilgan${decoys ? `; ${decoys} ta element hodisaga aloqasiz` : ''}.` });

  const riskOk = t.risks.filter((r) => r.accept.includes(a.risks[r.key] ?? '')).length;
  criteria.push({ key: 'risk', label: 'Xavfni baholash', max: 20, score: Math.round((20 * riskOk) / t.risks.length), feedback: `${riskOk}/${t.risks.length} ta xavf darajasi asosli baholangan.` });

  const recs = new Set(a.recommendations);
  const recTp = t.recommendationsCorrect.filter((k) => recs.has(k)).length;
  const recBad = [...recs].filter((k) => !t.recommendationsCorrect.includes(k)).length;
  criteria.push({ key: 'recommendations', label: 'Himoya tavsiyalari', max: 20, score: Math.max(0, Math.round((20 * recTp) / t.recommendationsCorrect.length) - 5 * recBad), feedback: `${recTp}/${t.recommendationsCorrect.length} ta muhim tavsiya${recBad ? `; ${recBad} ta tavsiya samarasiz yoki zararli` : ''}.` });

  const filled = t.sections.filter((s) => (a.sections[s.key] ?? '').trim().length >= s.minLength).length;
  criteria.push({ key: 'completeness', label: "Hisobot to'liqligi", max: 20, score: Math.round((20 * filled) / t.sections.length), feedback: `${filled}/${t.sections.length} ta bo'lim yetarli darajada yozilgan.` });

  const total = criteria.reduce((s, c) => s + c.score, 0);
  return { criteria, total, passed: total >= t.passScore, content: a };
}

export function evaluate(t: Task, raw: unknown): Evaluation {
  switch (t.type) {
    case 'quiz': {
      const { answers } = answerSchemas.quiz.parse(raw);
      if (answers.length !== t.questions.length) throw new z.ZodError([{ code: 'custom', path: ['answers'], message: 'Barcha savollarga javob bering' }]);
      const right = t.questions.filter((q, i) => answers[i] === q.correct).length;
      const need = t.passCount ?? t.questions.length;
      return { correct: right >= need, feedback: right >= need ? `${right}/${t.questions.length} — o'tdingiz!` : `${right}/${t.questions.length} to'g'ri. O'tish uchun kamida ${need} ta kerak.`, stored: answers };
    }
    case 'flag': {
      const { value } = answerSchemas.flag.parse(raw);
      const v = norm(value);
      const ok = t.accept.some((x) => v === norm(x) || v.includes(norm(x)));
      return { correct: ok, feedback: ok ? "To'g'ri!" : "Bu qiymat mos kelmadi. Matnni to'liq ochganingizni tekshiring.", stored: value.slice(0, 120) };
    }
    case 'report': {
      const r = scoreReport(t, raw);
      return {
        correct: r.passed,
        feedback: r.passed ? `Hisobot qabul qilindi: ${r.total}/100.` : `Hisobot ${r.total}/100 ball oldi — o'tish uchun ${t.passScore} kerak. Mezonlar bo'yicha izohlarni ko'rib, qayta topshiring.`,
        stored: { cause: r.content.cause, evidence: r.content.evidence, recommendations: r.content.recommendations },
        report: r,
      };
    }
    case 'terminal':
      throw new Error('Terminal vazifalari konteyner ichida tekshiriladi');
    default:
      return evalSelect(t, raw);
  }
}

/** Javobni tahlil uchun o'qiladigan matnga aylantirish (keng tarqalgan xatolar). */
export function describeAnswer(t: Task, stored: unknown): string {
  if (t.type === 'quiz' && Array.isArray(stored)) return stored.map((a, i) => `${i + 1}:${t.questions[i]?.options[a as number] ?? a}`).join('; ');
  if (t.type === 'flag') return String(stored);
  if (t.type === 'terminal') return String(stored ?? '') || '(muhit holati tekshirildi)';
  if (t.type === 'report') return 'Hisobot';
  if (Array.isArray(stored) && 'choices' in t) return stored.map((id) => t.choices.find((c) => c.id === id)?.label ?? String(id)).join(' + ');
  return JSON.stringify(stored);
}

export const netXp = (xp: number, hints: number, pct: number) => Math.round(xp * (1 - Math.min(hints * pct, 50) / 100));
