// Missiya vazifalari uchun interaktiv komponentlar. Javoblar faqat serverda tekshiriladi.
import { useState } from 'react';
import { CheckCircle2, XCircle, Lightbulb, FileCode2, Send } from 'lucide-react';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Input, Select, Textarea, cn } from '../../components/ui';
import { useToast } from '../../components/Toaster';

export const TASK_LABEL: Record<string, string> = {
  mcq: 'Test savoli', quiz: 'Viktorina', flag: 'Kod / flag', log: 'Jurnal tahlili', code: 'Kod tahlili', evidence: 'Dalil tahlili',
  config: 'Konfiguratsiya tahlili', defense: 'Himoya tanlovi', report: 'Yozma hisobot', terminal: 'Linux terminali',
};

export type SubmitResult = {
  correct: boolean; feedback: string; explanation: string | null; alreadySolved?: boolean; stageCompleted?: boolean; missionCompleted?: boolean;
  xpAwarded?: number; discoveries?: { key: string; title: string; detail: string }[]; next?: { id: string; title: string } | null; campaignCompleted?: boolean;
  report?: { criteria: { key: string; label: string; score: number; max: number; feedback: string }[]; total: number; passed: boolean } | null;
};

function useSubmit(missionId: string, taskKey: string, onResult: (r: SubmitResult) => void) {
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<SubmitResult | null>(null);
  const { toast } = useToast();
  const send = async (answer: unknown) => {
    setBusy(true);
    try {
      const r = await api<SubmitResult>(`/missions/missions/${missionId}/tasks/${taskKey}/submit`, { method: 'POST', body: { answer } });
      setLast(r);
      onResult(r);
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { busy, last, send };
}

function Feedback({ r }: { r: SubmitResult | null }) {
  if (!r || r.correct) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
      <XCircle className="mt-0.5 size-4 shrink-0" /> <span>{r.feedback}</span>
    </div>
  );
}

export function SolvedNote({ explanation }: { explanation: string | null }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-100">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
      <span><b className="text-emerald-300">Bajarildi.</b> {explanation}</span>
    </div>
  );
}

function SelectTaskView({ task, missionId, onResult }: { task: any; missionId: string; onResult: (r: SubmitResult) => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const { busy, last, send } = useSubmit(missionId, task.key, onResult);
  const toggle = (id: string) => setSel((s) => (task.multiple ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]));
  return (
    <div className="space-y-3">
      {task.code && (
        <div className="overflow-hidden rounded-lg border border-white/10 bg-black/40">
          <div className="flex items-center gap-2 border-b border-white/10 px-3 py-1.5 text-xs text-slate-400"><FileCode2 className="size-3.5" /> {task.code.title}</div>
          <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-slate-200"><code>{task.code.code}</code></pre>
        </div>
      )}
      {task.rows ? (
        <div className="overflow-x-auto rounded-lg border border-white/10">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 text-slate-400">
              <tr><th className="w-8 p-2" />{(task.columns ?? []).map((c: string) => <th key={c} className="p-2 font-medium">{c}</th>)}</tr>
            </thead>
            <tbody>
              {task.choices.map((c: any) => (
                <tr key={c.id} onClick={() => !task.solved && toggle(c.id)} className={cn('cursor-pointer border-t border-white/5 font-mono transition', sel.includes(c.id) ? 'bg-brand-500/15' : 'hover:bg-white/5')}>
                  <td className="p-2"><input type={task.multiple ? 'checkbox' : 'radio'} readOnly checked={sel.includes(c.id)} disabled={task.solved} aria-label={c.label} /></td>
                  {(task.rows[c.id] ?? [c.label]).map((cell: string, i: number) => <td key={i} className="p-2 text-slate-200">{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-2">
          {task.choices.map((c: any) => (
            <button
              key={c.id}
              type="button"
              disabled={task.solved}
              onClick={() => toggle(c.id)}
              className={cn('rounded-lg border p-3 text-left text-sm transition', sel.includes(c.id) ? 'border-brand-400/60 bg-brand-500/15 text-white' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-white/20')}
            >
              <span className="font-medium">{c.label}</span>
              {c.detail && <span className="mt-0.5 block whitespace-pre-line font-mono text-xs text-slate-400">{c.detail}</span>}
            </button>
          ))}
        </div>
      )}
      {!task.solved && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" loading={busy} disabled={!sel.length} onClick={() => send({ selected: sel })}><Send className="size-4" /> Javobni yuborish</Button>
          <span className="text-xs text-slate-500">{task.multiple ? "Bir nechta javob tanlash mumkin" : 'Bitta javob tanlang'}</span>
        </div>
      )}
      <Feedback r={last} />
    </div>
  );
}

function QuizTaskView({ task, missionId, onResult }: { task: any; missionId: string; onResult: (r: SubmitResult) => void }) {
  const [ans, setAns] = useState<number[]>(() => task.questions.map(() => -1));
  const { busy, last, send } = useSubmit(missionId, task.key, onResult);
  return (
    <div className="space-y-4">
      {task.questions.map((q: any, qi: number) => (
        <div key={qi} className="space-y-2">
          <p className="text-sm font-medium text-white">{qi + 1}. {q.q}</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {q.options.map((o: string, oi: number) => (
              <button key={oi} type="button" disabled={task.solved} onClick={() => setAns((a) => a.map((x, i) => (i === qi ? oi : x)))}
                className={cn('rounded-lg border px-3 py-2 text-left text-sm transition', ans[qi] === oi ? 'border-brand-400/60 bg-brand-500/15 text-white' : 'border-white/10 text-slate-300 hover:border-white/20')}>
                {o}
              </button>
            ))}
          </div>
        </div>
      ))}
      {!task.solved && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" loading={busy} disabled={ans.some((a) => a < 0)} onClick={() => send({ answers: ans })}><Send className="size-4" /> Javoblarni yuborish</Button>
          <span className="text-xs text-slate-500">O'tish uchun kamida {task.passCount} ta to'g'ri javob</span>
        </div>
      )}
      <Feedback r={last} />
    </div>
  );
}

function FlagTaskView({ task, missionId, onResult }: { task: any; missionId: string; onResult: (r: SubmitResult) => void }) {
  const [v, setV] = useState('');
  const { busy, last, send } = useSubmit(missionId, task.key, onResult);
  return (
    <div className="space-y-3">
      {task.material && <pre className="overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-xs text-amber-200">{task.material}</pre>}
      {!task.solved && (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (v.trim()) send({ value: v }); }}>
          <Input value={v} onChange={(e) => setV(e.target.value)} placeholder="Topilgan kodni kiriting" className="max-w-xs font-mono" maxLength={200} />
          <Button size="sm" loading={busy} disabled={!v.trim()}><Send className="size-4" /> Tekshirish</Button>
        </form>
      )}
      <Feedback r={last} />
    </div>
  );
}

function TerminalTaskView({ task, missionId, onResult }: { task: any; missionId: string; onResult: (r: SubmitResult) => void }) {
  const [v, setV] = useState('');
  const { busy, last, send } = useSubmit(missionId, task.key, onResult);
  if (task.solved) return null;
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (!task.input || v.trim()) send({ value: v }); }}>
        {task.input && <Input value={v} onChange={(e) => setV(e.target.value)} placeholder={task.placeholder ?? 'Terminalda topilgan javob'} className="max-w-xs font-mono" maxLength={200} />}
        <Button size="sm" loading={busy} disabled={task.input && !v.trim()}><Send className="size-4" /> {task.input ? 'Javobni tekshirish' : 'Muhitni tekshirish'}</Button>
      </form>
      <Feedback r={last} />
    </div>
  );
}

function ReportTaskView({ task, missionId, onResult, saved }: { task: any; missionId: string; onResult: (r: SubmitResult) => void; saved: any }) {
  const prev = saved?.content;
  const [cause, setCause] = useState<string>(prev?.cause ?? '');
  const [evidence, setEvidence] = useState<string[]>(prev?.evidence ?? []);
  const [risks, setRisks] = useState<Record<string, string>>(prev?.risks ?? {});
  const [recs, setRecs] = useState<string[]>(prev?.recommendations ?? []);
  const [sections, setSections] = useState<Record<string, string>>(prev?.sections ?? {});
  const { busy, last, send } = useSubmit(missionId, task.key, onResult);
  const toggle = (arr: string[], set: (v: string[]) => void, id: string) => set(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  const result = last?.report ?? (saved ? { criteria: saved.autoScore, total: saved.totalScore, passed: saved.totalScore >= task.passScore } : null);
  const locked = task.solved || saved?.status === 'REVIEWED';
  const ready = cause && evidence.length && recs.length && task.sections.every((s: any) => (sections[s.key] ?? '').trim().length >= s.minLength);
  return (
    <div className="space-y-5">
      <fieldset disabled={locked} className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-semibold text-white">1. Hodisaning asosiy sababi</p>
          <div className="grid gap-1.5">
            {task.causeOptions.map((c: any) => (
              <label key={c.id} className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm', cause === c.id ? 'border-brand-400/60 bg-brand-500/10' : 'border-white/10')}>
                <input type="radio" name="cause" checked={cause === c.id} onChange={() => setCause(c.id)} className="mt-1" /> <span className="text-slate-200">{c.label}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1 text-sm font-semibold text-white">2. Dalillar (tergov dosyesidan)</p>
          <p className="mb-2 text-xs text-slate-500">Faqat hodisani tasdiqlaydigan dalillarni tanlang — aloqasizlari ball kamaytiradi.</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {task.evidence.map((e: any) => (
              <label key={e.id} className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm', evidence.includes(e.id) ? 'border-brand-400/60 bg-brand-500/10' : 'border-white/10')}>
                <input type="checkbox" checked={evidence.includes(e.id)} onChange={() => toggle(evidence, setEvidence, e.id)} className="mt-1" />
                <span><span className="text-slate-200">{e.label}</span>{e.detail && <span className="block text-xs text-slate-500">{e.detail}</span>}</span>
              </label>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-white">3. Xavf darajasi</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {task.risks.map((r: any) => (
              <label key={r.key} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 p-2.5 text-sm">
                <span className="text-slate-200">{r.label}</span>
                <Select value={risks[r.key] ?? ''} onChange={(e) => setRisks({ ...risks, [r.key]: e.target.value })} className="w-36">
                  <option value="">Tanlang</option>
                  {task.severityOptions.map((s: string) => <option key={s} value={s}>{s}</option>)}
                </Select>
              </label>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold text-white">4. Tavsiyalar</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {task.recommendations.map((c: any) => (
              <label key={c.id} className={cn('flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm', recs.includes(c.id) ? 'border-brand-400/60 bg-brand-500/10' : 'border-white/10')}>
                <input type="checkbox" checked={recs.includes(c.id)} onChange={() => toggle(recs, setRecs, c.id)} className="mt-1" /> <span className="text-slate-200">{c.label}</span>
              </label>
            ))}
          </div>
        </div>
        {task.sections.map((sec: any, i: number) => {
          const len = (sections[sec.key] ?? '').trim().length;
          return (
            <div key={sec.key}>
              <p className="mb-1 text-sm font-semibold text-white">{5 + i}. {sec.label}</p>
              <Textarea rows={4} value={sections[sec.key] ?? ''} onChange={(e) => setSections({ ...sections, [sec.key]: e.target.value })} maxLength={5000} />
              <p className={cn('mt-1 text-xs', len >= sec.minLength ? 'text-emerald-400' : 'text-slate-500')}>{len}/{sec.minLength} belgi (minimal)</p>
            </div>
          );
        })}
      </fieldset>
      {!locked && (
        <Button loading={busy} disabled={!ready} onClick={() => send({ cause, evidence, risks, recommendations: recs, sections })}><Send className="size-4" /> Hisobotni topshirish</Button>
      )}
      {result && (
        <div className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold text-white">Avtomatik baholash</p>
            <Badge tone={result.passed ? 'green' : 'red'}>{result.total}/100 · {result.passed ? "O'tdi" : `O'tish chegarasi ${task.passScore}`}</Badge>
          </div>
          <div className="space-y-1.5">
            {result.criteria.map((c: any) => (
              <div key={c.key} className="flex items-start justify-between gap-3 text-sm">
                <span className="text-slate-300">{c.label}<span className="block text-xs text-slate-500">{c.feedback}</span></span>
                <span className="font-mono text-slate-200">{c.score}/{c.max}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      {saved?.status === 'REVIEWED' && (
        <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-4 text-sm">
          <p className="font-semibold text-sky-200">Mentor bahosi: {saved.mentorScore}/100</p>
          <p className="mt-1 whitespace-pre-line text-slate-200">{saved.feedback}</p>
        </div>
      )}
      {saved && saved.status !== 'REVIEWED' && <p className="text-xs text-slate-500">Hisobot mentor ko'rib chiqishini kutmoqda.</p>}
      <Feedback r={last} />
    </div>
  );
}

export function TaskCard({ task, missionId, onResult, report, locked }: { task: any; missionId: string; onResult: (r: SubmitResult) => void; report?: any; locked?: boolean }) {
  const body = (() => {
    if (task.type === 'quiz') return <QuizTaskView task={task} missionId={missionId} onResult={onResult} />;
    if (task.type === 'terminal') return <TerminalTaskView task={task} missionId={missionId} onResult={onResult} />;
    if (task.type === 'flag') return <FlagTaskView task={task} missionId={missionId} onResult={onResult} />;
    if (task.type === 'report') return <ReportTaskView task={task} missionId={missionId} onResult={onResult} saved={report} />;
    return <SelectTaskView task={task} missionId={missionId} onResult={onResult} />;
  })();
  return (
    <div className={cn('space-y-3 rounded-xl border p-4', task.solved ? 'border-emerald-500/25 bg-emerald-500/[0.03]' : 'border-white/10 bg-white/[0.02]')}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-semibold text-white">{task.title}</h4>
          <p className="mt-0.5 text-sm text-slate-400">{task.instructions}</p>
        </div>
        <div className="flex gap-1.5">
          <Badge tone="slate">{TASK_LABEL[task.type] ?? task.type}</Badge>
          {task.solved && <Badge tone="green"><CheckCircle2 className="size-3" /> Bajarildi</Badge>}
        </div>
      </div>
      <p className="text-xs text-slate-500"><b className="text-slate-400">Kutilgan natija:</b> {task.outcome}</p>
      {task.hint && !task.solved && <p className="flex items-start gap-1.5 text-xs text-amber-200/80"><Lightbulb className="mt-0.5 size-3.5 shrink-0" /> {task.hint}</p>}
      {locked ? null : body}
      {task.solved && task.type !== 'report' && <SolvedNote explanation={task.explanation} />}
    </div>
  );
}
