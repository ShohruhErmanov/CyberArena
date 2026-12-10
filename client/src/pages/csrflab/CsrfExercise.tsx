import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Target, CheckCircle2, XCircle, Flag, Lightbulb, Wrench, Send } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Badge, Button, Card, DiffBadge, Spinner, cn } from '../../components/ui';
import { CodeView } from '../../components/sqllab/CodeView';
import { DynamicHints } from '../../components/DynamicHints';
import { useToast } from '../../components/Toaster';

/** Mashq ochilgan vaqtdan boshlab qolgan tavsiya etilgan vaqt (faqat ma'lumot uchun). */
function useCountdown(slug: string, minutes: number) {
  const [now, setNow] = useState(Date.now());
  const [start] = useState(() => {
    const k = `csrflab-start-${slug}`;
    try {
      const v = Number(localStorage.getItem(k));
      if (v) return v;
      localStorage.setItem(k, String(Date.now()));
    } catch {
      /* brauzer xotirasi mavjud bo'lmasa ham ishlaydi */
    }
    return Date.now();
  });
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, start + minutes * 60_000 - now);
  return `${String(Math.floor(left / 60000)).padStart(2, '0')}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;
}

export default function CsrfExercise() {
  const { slug } = useParams();
  const { me, refresh } = useAuth();
  const { toast } = useToast();
  const { data, loading, error, reload } = useApi<any>(`/csrf-lab/exercises/${slug}`, [slug]);
  const ch = useApi<any>(data ? `/challenges/${data.challengeId}` : null, [data?.challengeId]);
  const [choice, setChoice] = useState<number | null>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState<any>(null);
  const timer = useCountdown(slug ?? '', data?.exercise.timeLimitMin ?? 10);
  useEffect(() => {
    setChoice(null);
    setResult(null);
    setSubmitted(null);
  }, [slug]);

  if (loading && !data) return <Spinner />;
  if (!data) return <p className="text-rose-300">{error}</p>;
  const e = data.exercise;
  const isStudent = me?.user.role === 'STUDENT';
  const reviewCorrect = data.review?.correct;

  const answer = async () => {
    if (choice === null) return;
    setBusy(true);
    try {
      const r = await api(`/csrf-lab/exercises/${slug}/answer`, { method: 'POST', body: { choice } });
      setResult(r);
      if (!r.correct) toast("Javob noto'g'ri", 'error');
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const submitFlag = async () => {
    setBusy(true);
    try {
      const r = await api(`/challenges/${data.challengeId}/submit`, { method: 'POST', body: { flag: result.flag } });
      setSubmitted(r);
      toast(r.alreadySolved ? 'Allaqachon yechilgan' : `Flag qabul qilindi: +${r.xpAwarded} XP`);
      await refresh();
      reload();
      ch.reload();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Link to="/csrf-lab" className="inline-flex items-center gap-1 text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> VulnCSRF</Link>
        <span className="text-slate-600">/</span>
        <Link to={`/csrf-lab/modules/${data.module.key}`} className="text-slate-400 hover:text-white">{data.module.title}</Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <DiffBadge d={e.difficulty} />
              <Badge tone="slate">Kod tahlili</Badge>
              {data.solved && <Badge tone="green"><CheckCircle2 className="size-3" /> Yechilgan</Badge>}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-white">{e.title}</h1>
            <p className="mt-2 text-slate-300">{e.description}</p>
            <p className="mt-3 flex gap-2 rounded-lg bg-brand-500/10 px-3 py-2 text-sm text-brand-100 ring-1 ring-brand-500/20"><Target className="mt-0.5 size-4 shrink-0" /> {e.objective}</p>
          </Card>

          {e.code && <CodeView block={e.code} />}

          <Card>
            <h3 className="mb-3 font-semibold text-white">{e.prompt}</h3>
            <div className="space-y-2">
              {e.options.map((o: any, i: number) => {
                const locked = !!result?.correct || data.solved;
                const right = (result?.correct && i === choice) || (data.solved && i === reviewCorrect);
                const wrong = result && !result.correct && i === choice;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={locked}
                    onClick={() => { setChoice(i); setResult(null); }}
                    className={cn(
                      'block w-full rounded-xl p-3 text-left ring-1 transition cursor-pointer disabled:cursor-default',
                      right ? 'bg-mint-500/10 ring-mint-500/40' : wrong ? 'bg-rose-500/10 ring-rose-500/40' : choice === i ? 'bg-brand-600/20 ring-brand-500/50' : 'bg-ink-950/50 ring-white/10 hover:ring-white/20',
                    )}
                  >
                    <span className="text-sm font-semibold text-slate-100">{o.code ? `${o.label} variant` : o.label}</span>
                    {o.code && <pre className="mt-2 overflow-x-auto rounded-lg bg-ink-950 p-2.5 font-mono text-[12px] leading-5 text-amber-100/90">{o.code}</pre>}
                  </button>
                );
              })}
            </div>
            {!data.solved && !result?.correct && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Button onClick={answer} loading={busy} disabled={choice === null}>Javobni tekshirish</Button>
                {result && !result.correct && <p className="flex items-center gap-1.5 text-sm text-rose-300"><XCircle className="size-4" /> {result.message}</p>}
              </div>
            )}
          </Card>

          {(result?.correct || data.review) && (
            <Card className="ring-1 ring-mint-500/25">
              <h3 className="mb-2 flex items-center gap-2 font-semibold text-mint-400"><CheckCircle2 className="size-4" /> To'g'ri! Tushuntirish</h3>
              <p className="text-sm text-slate-300">{result?.explanation ?? data.review.explanation}</p>
              <h4 className="mb-1 mt-4 flex items-center gap-2 text-sm font-semibold text-emerald-300"><Wrench className="size-4" /> Tuzatish</h4>
              <p className="text-sm text-slate-300">{result?.remediation ?? data.review.remediation}</p>
              {result?.flag && isStudent && !data.solved && (
                <div className="mt-4 rounded-xl bg-ink-950 p-4 ring-1 ring-white/10">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Sizning shaxsiy flagingiz</p>
                  <code className="mt-1 block break-all font-mono text-sm text-mint-300">{result.flag}</code>
                  <Button className="mt-3" variant="success" onClick={submitFlag} loading={busy}><Send className="size-4" /> Flagni yuborish va XP olish</Button>
                </div>
              )}
              {submitted && <p className="mt-3 text-sm font-semibold text-mint-400">{submitted.alreadySolved ? 'Allaqachon yechilgan — XP qayta berilmaydi' : `+${submitted.xpAwarded} XP qo'shildi`}</p>}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card className="space-y-3 lg:sticky lg:top-20">
            <div className="flex items-center justify-between text-sm"><span className="text-slate-400">Qiyinlik</span><DiffBadge d={e.difficulty} /></div>
            <div className="flex items-center justify-between text-sm"><span className="text-slate-400">XP mukofoti</span><span className="font-bold text-brand-300">{data.xpReward} XP</span></div>
            <div className="flex items-center justify-between text-sm"><span className="text-slate-400">Hozirgi potensial</span><span className="font-bold text-white">{data.potentialXp} XP</span></div>
            <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-1 text-slate-400"><Clock className="size-3.5" /> Tavsiya etilgan vaqt</span><span className="font-mono text-white">{data.solved ? '—' : timer}</span></div>
            <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-1 text-slate-400"><Lightbulb className="size-3.5" /> Maslahatlar</span><span className="text-white">{data.hintsUnlocked}/{data.hintsTotal}</span></div>
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1 text-slate-400"><Flag className="size-3.5" /> Holat</span>
              <Badge tone={data.solved ? 'green' : result?.correct ? 'amber' : 'slate'}>{data.solved ? 'Yechilgan' : result?.correct ? 'Flag yuborilmagan' : 'Jarayonda'}</Badge>
            </div>
          </Card>
          {!data.solved && ch.data?.hints && (
            <Card>
              <h3 className="mb-3 flex items-center gap-2 font-semibold text-white"><Lightbulb className="size-4 text-amber-300" /> Maslahatlar</h3>
              <DynamicHints targetType="CHALLENGE" targetId={data.challengeId} hints={ch.data.hints} onUnlocked={() => { ch.reload(); reload(); }} />
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
