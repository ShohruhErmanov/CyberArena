import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, GitCompare, Database, FlaskConical, Wrench, ListChecks, CheckCircle2, XCircle, Target, Monitor } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, DiffBadge, Spinner, Tabs, cn } from '../../components/ui';
import { CompareView, FlowView } from '../../components/sqllab/CodeView';
import { Workbench, TOOL_INFO } from '../../components/csrflab/Workbench';
import { DatasetView } from '../../components/xsslab/DatasetView';
import { useToast } from '../../components/Toaster';

type Tab = 'theory' | 'code' | 'workbench' | 'data' | 'tests' | 'fix' | 'quiz';

function Quiz({ moduleKey, questions, onDone }: { moduleKey: string; questions: { q: string; options: string[] }[]; onDone: () => void }) {
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  useEffect(() => {
    setAnswers(questions.map(() => null));
    setResult(null);
  }, [moduleKey, questions]);

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api(`/csrf-lab/modules/${moduleKey}/quiz`, { method: 'POST', body: { answers } });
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
          <div key={i} className="rounded-xl bg-ink-900/50 p-4 ring-1 ring-white/5">
            <p className="font-semibold text-white">{i + 1}. {qq.q}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {qq.options.map((o, j) => {
                const chosen = answers[i] === j;
                const isCorrect = res && res.correctIndex === j;
                return (
                  <button key={j} type="button" disabled={!!result} onClick={() => setAnswers(answers.map((a, k) => (k === i ? j : a)))}
                    className={cn('rounded-xl px-3 py-2 text-left text-sm ring-1 transition cursor-pointer disabled:cursor-default',
                      isCorrect ? 'bg-mint-500/15 text-mint-200 ring-mint-500/40' : res && chosen ? 'bg-rose-500/15 text-rose-200 ring-rose-500/40' : chosen ? 'bg-brand-600/25 text-white ring-brand-500/50' : 'bg-ink-950/60 text-slate-300 ring-white/10 hover:ring-white/20')}>
                    {o}
                  </button>
                );
              })}
            </div>
            {res && <p className={cn('mt-3 flex gap-2 text-sm', res.correct ? 'text-mint-300' : 'text-rose-200')}>{res.correct ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}{res.explanation}</p>}
          </div>
        );
      })}
      {result ? (
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={result.passed ? 'green' : 'amber'} className="text-sm">{result.score}/{result.total} {result.passed ? "— o'tdingiz" : "— qayta urinib ko'ring"}</Badge>
          <Button variant="secondary" onClick={() => { setResult(null); setAnswers(questions.map(() => null)); }}>Qaytadan yechish</Button>
        </div>
      ) : (
        <Button onClick={submit} loading={busy} disabled={answers.some((a) => a === null)}>Javoblarni tekshirish</Button>
      )}
    </div>
  );
}

export default function CsrfModule() {
  const { key } = useParams();
  const { data, loading, error, reload } = useApi<any>(`/csrf-lab/modules/${key}`, [key]);
  const [tab, setTab] = useState<Tab>('theory');
  useEffect(() => setTab('theory'), [key]);
  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;
  const m = data.module;
  const tool = TOOL_INFO[m.tool] ?? TOOL_INFO.requests;

  return (
    <div className="space-y-5">
      <Link to="/csrf-lab" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnCSRF</Link>
      <Card className="relative overflow-hidden p-6">
        <div className="absolute -right-12 -top-12 size-48 rounded-full bg-brand-600/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-4">
          <div className="grid size-12 place-items-center rounded-2xl bg-brand-500/20 text-lg font-extrabold text-brand-200">{m.order}</div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-mint-400">{m.order}-modul / 10</p>
            <h1 className="text-2xl font-extrabold text-white">{m.title}</h1>
            <p className="mt-1 text-sm text-slate-300">{m.summary}</p>
          </div>
          {data.progress?.passed && <Badge tone="green" className="text-sm"><CheckCircle2 className="size-3.5" /> Viktorinadan o'tilgan</Badge>}
        </div>
        <div className="relative mt-4">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">O'quv maqsadlari</p>
          <ul className="grid gap-1.5 sm:grid-cols-3">
            {m.objectives.map((o: string) => <li key={o} className="flex gap-2 rounded-lg bg-ink-900/50 px-3 py-2 text-sm text-slate-300"><Target className="mt-0.5 size-4 shrink-0 text-brand-300" />{o}</li>)}
          </ul>
        </div>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'theory', label: 'Nazariya', icon: <BookOpen className="size-3.5" /> },
          { value: 'code', label: 'Kod taqqoslash', icon: <GitCompare className="size-3.5" /> },
          { value: 'workbench', label: tool.label, icon: <Monitor className="size-3.5" /> },
          ...(data.datasets.length ? [{ value: 'data' as Tab, label: "Ma'lumotlar", icon: <Database className="size-3.5" /> }] : []),
          { value: 'tests', label: 'Test holatlari', icon: <FlaskConical className="size-3.5" /> },
          { value: 'fix', label: 'Tuzatish', icon: <Wrench className="size-3.5" /> },
          { value: 'quiz', label: 'Viktorina', icon: <ListChecks className="size-3.5" /> },
        ]}
      />

      <Card>
        {tab === 'theory' && (
          <div className="space-y-4">
            {m.theory.map((p: string, i: number) => <p key={i} className="leading-relaxed text-slate-300">{p}</p>)}
            <div><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Jarayon</p><FlowView steps={m.flow} /></div>
          </div>
        )}
        {tab === 'code' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-400">Chapda zaif, o'ngda xavfsiz konfiguratsiya. Raqamlangan qatorlar ostidagi izohlar nima uchun ekanligini tushuntiradi.</p>
            <CompareView vulnerable={m.vulnerable} secure={m.secure} />
          </div>
        )}
        {tab === 'workbench' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-400">{tool.intro} <b className="text-slate-300">Hammasi sintetik VulnBank o'quv muhitida</b> — tashqi saytga so'rov yuborilmaydi, platformaning haqiqiy cookie va tokenlari ishlatilmaydi.</p>
            <Workbench tool={m.tool} />
          </div>
        )}
        {tab === 'data' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-400">Bu modul misollarida ishlatiladigan sintetik VulnBank ma'lumotlari. <Link to="/csrf-lab/data" className="text-brand-300 underline">Barchasi</Link></p>
            <div className="grid gap-4">{data.datasets.map((d: any) => <DatasetView key={d.name} d={d} />)}</div>
          </div>
        )}
        {tab === 'tests' && (
          <div className="space-y-3">
            <p className="text-sm text-slate-400">Bir xil so'rov zaif va xavfsiz konfiguratsiyada qanday natija berishi.</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-3">Holat</th><th className="pr-3">Kiritish</th><th className="pr-3 text-rose-300">Zaif</th><th className="text-emerald-300">Xavfsiz</th>
                  </tr>
                </thead>
                <tbody>
                  {m.testCases.map((t: any, i: number) => (
                    <tr key={i} className="border-b border-white/5 align-top last:border-0">
                      <td className="py-2.5 pr-3 font-semibold text-white">{t.label}</td>
                      <td className="pr-3"><code className="rounded bg-ink-950 px-1.5 py-0.5 font-mono text-xs text-amber-200">{t.input}</code></td>
                      <td className="pr-3 text-rose-200/90">{t.vulnerable}</td>
                      <td className="text-emerald-200/90">{t.secure}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {tab === 'fix' && (
          <ol className="space-y-2">
            {m.remediation.map((r: string, i: number) => <li key={i} className="flex gap-3 rounded-xl bg-emerald-500/5 px-4 py-3 text-sm text-slate-200 ring-1 ring-emerald-500/15"><span className="font-bold text-emerald-300">{i + 1}.</span>{r}</li>)}
          </ol>
        )}
        {tab === 'quiz' && <Quiz moduleKey={m.key} questions={m.quiz} onDone={reload} />}
      </Card>

      {data.exercises.length > 0 && (
        <Card>
          <h3 className="mb-3 flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-400" /> Shu modul bo'yicha mashqlar</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.exercises.map((e: any) => (
              <Link key={e.slug} to={`/csrf-lab/exercises/${e.slug}`} className="flex items-center gap-3 rounded-xl bg-ink-900/50 px-3 py-2.5 ring-1 ring-white/5 hover:ring-brand-500/30">
                <span className="flex-1 text-sm font-semibold text-white">{e.title}</span>
                <DiffBadge d={e.difficulty} />
                <ArrowRight className="size-4 text-slate-500" />
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="flex justify-between gap-3">
        {data.prev ? <Link to={`/csrf-lab/modules/${data.prev.key}`} className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> {data.prev.title}</Link> : <span />}
        {data.next && <Link to={`/csrf-lab/modules/${data.next.key}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-300 hover:text-brand-200">{data.next.title} <ArrowRight className="size-4" /></Link>}
      </div>
    </div>
  );
}
