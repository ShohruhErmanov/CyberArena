import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Circle, Clock, FileText, FlaskConical, ListChecks, RotateCcw, ShieldCheck, Target, XCircle } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, DiffBadge, Modal, Tabs, cn } from '../../components/ui';
import { FlowView } from '../../components/sqllab/CodeView';
import { useToast } from '../../components/Toaster';
import { Loadable } from '../../components/stegolab/SampleTools';
import { AnswerForm, isComplete, Options, Workspace } from '../../components/stegolab/Activity';
import type { Answers, ModuleResponse, TaskResult, TasksResponse, TaskView } from '../../lib/stego';

type Tab = 'theory' | 'workspace' | 'tasks' | 'quiz' | 'defense';

function Quiz({ moduleKey, questions, onDone }: { moduleKey: string; questions: { q: string; options: string[] }[]; onDone: () => void }) {
  const blank = () => questions.map(() => -1);
  const [answers, setAnswers] = useState<number[]>(blank);
  const [result, setResult] = useState<{ score: number; total: number; passed: boolean; results: { correct: boolean; correctIndex: number; explanation: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api(`/stego-lab/modules/${moduleKey}/quiz`, { method: 'POST', body: { answers } });
      setResult(r);
      toast(r.passed ? `Viktorinadan o'tdingiz: ${r.score}/${r.total}` : `${r.score}/${r.total} — o'tish uchun kamida 70% kerak`, r.passed ? 'success' : 'info');
      onDone();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      {questions.map((qq, i) => {
        const res = result?.results[i];
        return (
          <fieldset key={i} className="rounded-xl bg-ink-900/50 p-4 ring-1 ring-white/5">
            <legend className="sr-only">{i + 1}-savol</legend>
            <p className="mb-3 font-semibold text-white">{i + 1}. {qq.q}</p>
            <Options name={`quiz-${moduleKey}-${i}`} options={qq.options} value={answers[i] < 0 ? [] : [answers[i]]} disabled={!!result} onChange={(v) => setAnswers(answers.map((a, k) => (k === i ? v[0] : a)))} />
            {res && (
              <p className={cn('mt-3 flex gap-2 text-sm', res.correct ? 'text-mint-300' : 'text-rose-200')}>
                {res.correct ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
                <span>{!res.correct && <b>To'g'ri javob: {qq.options[res.correctIndex]}. </b>}{res.explanation}</span>
              </p>
            )}
          </fieldset>
        );
      })}
      {result ? (
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={result.passed ? 'green' : 'amber'} className="text-sm">{result.score}/{result.total} {result.passed ? "— o'tdingiz" : "— qayta urinib ko'ring"}</Badge>
          <Button variant="secondary" onClick={() => { setResult(null); setAnswers(blank()); }}>Qaytadan yechish</Button>
        </div>
      ) : (
        <Button onClick={submit} loading={busy} disabled={answers.some((a) => a < 0)}>Javoblarni tekshirish</Button>
      )}
    </div>
  );
}

function Task({ moduleKey, task, index, onDone }: { moduleKey: string; task: TaskView; index: number; onDone: () => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [result, setResult] = useState<TaskResult | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const { refresh } = useAuth();
  const report = result?.report ?? task.report;
  const set = (id: string, v: Answers[string]) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setResult(null);
  };
  const check = async () => {
    setBusy(true);
    try {
      const r = await api<TaskResult>(`/stego-lab/modules/${moduleKey}/tasks/${task.key}`, { method: 'POST', body: { answers } });
      setResult(r);
      if (r.correct) {
        toast(r.bonusXp ? `Barcha modullar yakunlandi: +${r.bonusXp} XP` : 'Vazifa bajarildi', 'success');
        if (r.bonusXp) await refresh();
        onDone();
      } else toast("Hali to'g'ri emas — belgilangan qismni qayta ko'ring", 'error');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={cn('space-y-4 rounded-2xl p-4 ring-1 sm:p-5', task.done ? 'bg-mint-500/5 ring-mint-500/25' : 'bg-ink-900/40 ring-white/10')} aria-labelledby={`task-${task.key}`}>
      <div className="flex items-start gap-3">
        {task.done ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-mint-400" aria-label="Bajarilgan" /> : <Circle className="mt-0.5 size-5 shrink-0 text-slate-600" aria-label="Bajarilmagan" />}
        <div className="min-w-0 flex-1">
          <h3 id={`task-${task.key}`} className="font-bold text-white">{index + 1}. {task.title}</h3>
          <p className="mt-0.5 text-sm text-slate-300">{task.intro}</p>
          <ul className="mt-2 space-y-1 text-sm text-slate-400">{task.instructions.map((s) => <li key={s}>• {s}</li>)}</ul>
        </div>
      </div>
      <Workspace tools={task.tools} samples={task.samples ?? 'cover'} onAttach={task.fields.some((f) => f.kind === 'image') ? (img) => set(task.fields.find((f) => f.kind === 'image')!.id, img) : undefined} />
      <AnswerForm idPrefix={`${moduleKey}-${task.key}`} fields={task.fields} answers={answers} onChange={set} result={result?.fields} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={check} loading={busy} disabled={!isComplete(task.fields, answers)}>Tekshirish</Button>
        <Button variant="ghost" onClick={() => { setAnswers({}); setResult(null); }}><RotateCcw className="size-3.5" /> Javobni tozalash</Button>
      </div>
      {report && (
        <div aria-live="polite" className="rounded-xl bg-ink-950 p-4 ring-1 ring-mint-500/25">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-mint-400"><FileText className="size-4" /> Tahlil hisoboti</p>
          <ul className="space-y-1.5 text-sm text-slate-300">{report.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      )}
    </section>
  );
}

export default function StegoModule() {
  const { key = '' } = useParams();
  const mod = useApi<ModuleResponse>(`/stego-lab/modules/${key}`);
  const tasks = useApi<TasksResponse>(`/stego-lab/modules/${key}/tasks`);
  // Modul almashganda eski ma'lumot yangi sahifada ko'rinmasin.
  const ready = mod.data?.module.key === key && tasks.data?.state.key === key;
  if (!ready) {
    const error = mod.error ?? tasks.error;
    return <Loadable state={{ data: null, error, loading: !error, reload: () => { mod.reload(); tasks.reload(); } }}>{() => null}</Loadable>;
  }
  return <View key={key} d={mod.data!} t={tasks.data!} reload={tasks.reload} />;
}

function View({ d, t, reload }: { d: ModuleResponse; t: TasksResponse; reload: () => void }) {
  const m = d.module;
  const [tab, setTab] = useState<Tab>('theory');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const { toast } = useToast();
  const s = t.state;
  const reset = async () => {
    setBusy(true);
    try {
      await api(`/stego-lab/modules/${m.key}/reset`, { method: 'POST' });
      setRound((r) => r + 1);
      setConfirm(false);
      toast('Modul progressi tozalandi', 'success');
      reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Link to="/stego-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> Steganography Lab</Link>
      <Card className="relative overflow-hidden p-6">
        <div className="absolute -right-12 -top-12 size-48 rounded-full bg-brand-600/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-4">
          <div className="grid size-12 place-items-center rounded-2xl bg-brand-500/20 text-lg font-extrabold text-brand-200">{m.order}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <DiffBadge d={m.difficulty} />
              <Badge tone="slate"><Clock className="size-3" /> ~{m.durationMin} daq</Badge>
              {s.completed && <Badge tone="green"><CheckCircle2 className="size-3" /> Modul yakunlangan</Badge>}
            </div>
            <h1 className="mt-1.5 text-2xl font-extrabold text-white">{m.title}</h1>
            <p className="mt-1 text-sm text-slate-300">{m.summary}</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setConfirm(true)} disabled={!s.tasksDone && !s.quizPassed}><RotateCcw className="size-3.5" /> Modulni qayta boshlash</Button>
        </div>
        <ul className="relative mt-4 grid gap-1.5 sm:grid-cols-3" aria-label="O'quv maqsadlari">
          {m.objectives.map((o) => <li key={o} className="flex gap-2 rounded-lg bg-ink-900/50 px-3 py-2 text-sm text-slate-300"><Target className="mt-0.5 size-4 shrink-0 text-brand-300" />{o}</li>)}
        </ul>
        <p className="relative mt-3 text-sm text-slate-400">Yakunlash uchun: vazifalar <b className="text-white">{s.tasksDone}/{s.tasksTotal}</b>, viktorina <b className={s.quizPassed ? 'text-mint-400' : 'text-white'}>{s.quizPassed ? "o'tilgan" : "o'tilmagan"}</b></p>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'theory', label: 'Nazariya', icon: <BookOpen className="size-3.5" /> },
          ...(m.tools.length ? [{ value: 'workspace' as Tab, label: 'Ish stoli', icon: <FlaskConical className="size-3.5" /> }] : []),
          { value: 'tasks', label: `Vazifalar ${s.tasksDone}/${s.tasksTotal}`, icon: <Target className="size-3.5" /> },
          { value: 'quiz', label: 'Viktorina', icon: <ListChecks className="size-3.5" /> },
          { value: 'defense', label: 'Himoya', icon: <ShieldCheck className="size-3.5" /> },
        ]}
      />

      <Card key={round}>
        {tab === 'theory' && (
          <div className="space-y-4">
            {m.theory.map((p) => <p key={p.slice(0, 40)} className="max-w-4xl leading-relaxed text-slate-300">{p}</p>)}
            <div><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Jarayon</p><FlowView steps={m.flow} /></div>
            <Button onClick={() => setTab(m.tools.length ? 'workspace' : 'tasks')}>{m.tools.length ? 'Ish stoliga o\'tish' : 'Vazifalarga o\'tish'} <ArrowRight className="size-4" /></Button>
          </div>
        )}
        {tab === 'workspace' && (
          <div className="space-y-4">
            <p className="text-sm text-slate-400">Erkin tajriba maydoni: bu yerdagi amallar baholanmaydi. Barcha rasmlar sintetik.</p>
            <Workspace tools={m.tools} samples={m.samples} />
          </div>
        )}
        {tab === 'tasks' && <div className="space-y-5">{t.tasks.map((x, i) => <Task key={x.key} moduleKey={m.key} task={x} index={i} onDone={reload} />)}</div>}
        {tab === 'quiz' && <Quiz moduleKey={m.key} questions={m.quiz} onDone={reload} />}
        {tab === 'defense' && <ol className="space-y-2">{m.remediation.map((r, i) => <li key={r} className="flex gap-3 rounded-xl bg-emerald-500/5 px-4 py-3 text-sm text-slate-200 ring-1 ring-emerald-500/15"><span className="font-bold text-emerald-300">{i + 1}.</span>{r}</li>)}</ol>}
      </Card>

      {d.exercises.length > 0 && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-400" /> Shu modul topshiriqlari</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {d.exercises.map((e) => (
              <Link key={e.slug} to={`/stego-lab/challenges/${e.slug}`} className="flex items-center gap-3 rounded-xl bg-ink-900/50 px-3 py-2.5 ring-1 ring-white/5 hover:ring-brand-500/30">
                <span className="min-w-0 flex-1 text-sm font-semibold text-white">{e.title}</span><DiffBadge d={e.difficulty} /><ArrowRight className="size-4 shrink-0 text-slate-500" />
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="flex justify-between gap-3">
        {d.prev ? <Link to={`/stego-lab/modules/${d.prev.key}`} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> {d.prev.title}</Link> : <span />}
        {d.next && <Link to={`/stego-lab/modules/${d.next.key}`} className="inline-flex items-center gap-1 text-right text-sm font-semibold text-brand-300 hover:text-brand-200">{d.next.title} <ArrowRight className="size-4 shrink-0" /></Link>}
      </div>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Modulni qayta boshlash">
        <p className="text-sm text-slate-300">«{m.title}» moduli bo'yicha vazifa va viktorina progressi o'chiriladi. Olingan XP va nishonlar saqlanadi, lekin qayta berilmaydi.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirm(false)}>Bekor qilish</Button><Button variant="danger" onClick={reset} loading={busy}>Progressni tozalash</Button></div>
      </Modal>
    </div>
  );
}
