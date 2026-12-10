import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ClipboardCheck, Clock, Flag, Lightbulb, Lock, RotateCcw, Send, Target, Wrench, XCircle } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { useAuth } from '../../lib/auth';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, DiffBadge, Label, Textarea, cn, fmtDate } from '../../components/ui';
import { DynamicHints, type HintItem } from '../../components/DynamicHints';
import { useToast } from '../../components/Toaster';
import { Loadable } from '../../components/stegolab/SampleTools';
import { AnswerForm, isComplete, Options, Workspace } from '../../components/stegolab/Activity';
import { FINAL_REPORT_SLUG, type Answers, type ChallengeView, type CheckResult, type ExerciseResponse, type Pixel, type ReportForm, type ReportResult, type ReportState } from '../../lib/stego';

const REPORT_STATUS: Record<string, [string, string]> = { SUBMITTED: ["Mentor ko'rib chiqishini kutmoqda", 'amber'], REVIEWED: ["Ko'rib chiqildi", 'blue'], APPROVED: ['Tasdiqlandi', 'green'], REJECTED: ['Qayta ishlashga qaytarildi', 'red'] };

function PixelTable({ pixels }: { pixels: Pixel[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] text-center font-mono text-sm">
        <caption className="pb-2 text-left font-sans text-sm text-slate-400">Sizga berilgan 8 ta piksel (o'qish tartibi: 1-piksel R, G, B, keyin 2-piksel)</caption>
        <thead><tr className="border-b border-white/10 text-xs text-slate-500"><th className="py-2">Piksel</th><th>Rang</th><th className="text-rose-300">R</th><th className="text-emerald-300">G</th><th className="text-sky-300">B</th></tr></thead>
        <tbody>
          {pixels.map((p, i) => (
            <tr key={i} className="border-b border-white/5 last:border-0"><th scope="row" className="py-2 font-normal text-slate-400">{i + 1}</th><td><span className="inline-block h-5 w-10 rounded ring-1 ring-white/20" style={{ background: `rgb(${p.join(',')})` }} /></td>{p.map((v, k) => <td key={k} className="text-slate-100">{v}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActivityBody({ slug, solved, onResult }: { slug: string; solved: boolean; onResult: (r: CheckResult) => void }) {
  const st = useApi<ChallengeView>(`/stego-lab/challenges/${slug}`);
  const [answers, setAnswers] = useState<Answers>({});
  const [fail, setFail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (id: string, v: Answers[string]) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    setFail(null);
  };
  const check = async () => {
    setBusy(true);
    setFail(null);
    try {
      const r = await api<CheckResult>(`/stego-lab/challenges/${slug}/check`, { method: 'POST', body: { answers } });
      if (r.correct) onResult(r);
      else setFail(r.message ?? "Javob noto'g'ri");
    } catch (e) {
      setFail(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Loadable state={st}>
      {(a) => {
        const image = a.fields.find((f) => f.kind === 'image');
        return (
          <>
            <Card className="space-y-4">
              <div>
                <h2 className="font-semibold text-white">Ish stoli</h2>
                <p className="mt-1 text-sm text-slate-300">{a.intro}</p>
                <ol className="mt-2 space-y-1 text-sm text-slate-400">{a.instructions.map((s, i) => <li key={s}>{i + 1}. {s}</li>)}</ol>
              </div>
              {a.phrase && <p className="rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-100 ring-1 ring-amber-500/25">Yashirish uchun sizga berilgan ibora: <code className="select-all rounded bg-ink-950 px-2 py-0.5 font-mono font-bold text-amber-200">{a.phrase}</code></p>}
              {a.pixels && <PixelTable pixels={a.pixels} />}
              <Workspace tools={a.tools} samples={a.samples} onAttach={image ? (img) => set(image.id, img) : undefined} />
            </Card>
            <Card className="space-y-4">
              <h2 className="font-semibold text-white">Javobingiz</h2>
              <AnswerForm idPrefix={slug} fields={a.fields} answers={answers} onChange={set} />
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={check} loading={busy} disabled={!isComplete(a.fields, answers)}>{solved ? 'Qayta tekshirish' : 'Javobni tekshirish'}</Button>
                <Button variant="ghost" onClick={() => { setAnswers({}); setFail(null); }}><RotateCcw className="size-3.5" /> Tozalash</Button>
              </div>
              {fail && <p role="alert" className="flex gap-2 text-sm text-rose-300"><XCircle className="mt-0.5 size-4 shrink-0" /> {fail}</p>}
            </Card>
          </>
        );
      }}
    </Loadable>
  );
}

const EMPTY = { file: -1, observations: '', evidence: [] as number[], message: '', verdict: -1, conclusion: '', measures: [] as number[], recommendations: '' };

function Prose({ label, min, max, value, onChange, placeholder }: { label: string; min: number; max: number; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div>
      <Label hint={`kamida ${min} belgi · ${value.trim().length}/${max}`}>{label}</Label>
      <Textarea aria-label={label} value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => <fieldset><legend className="mb-2 text-sm font-semibold text-white">{title}</legend>{children}</fieldset>;

function ReportBody({ onResult }: { onResult: (r: CheckResult) => void }) {
  const st = useApi<ReportState>('/stego-lab/report');
  return (
    <Loadable state={st}>
      {(d) =>
        !d.unlocked || !d.form ? (
          <Card className="flex flex-col items-center gap-3 py-12 text-center">
            <Lock className="size-8 text-slate-500" />
            <p className="font-semibold text-white">Hisobot hali yopiq</p>
            <p className="max-w-md text-sm text-slate-400">Hisobot dalillarga tayanadi. Avval SecureTech ekspertizasini yakunlang va flagini yuboring.</p>
            <Link to="/stego-lab/challenges/stego-investigation" className="text-sm font-semibold text-brand-300 underline">Ekspertizaga o'tish</Link>
          </Card>
        ) : (
          <>
            {d.submitted && (
              <Card className="space-y-2">
                <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-white">Yuborilgan hisobot</h2><Badge tone={REPORT_STATUS[d.submitted.status]?.[1]}>{REPORT_STATUS[d.submitted.status]?.[0] ?? d.submitted.status}</Badge><span className="text-xs text-slate-500">{fmtDate(d.submitted.updatedAt)}</span></div>
                {d.submitted.feedback && <p className="rounded-xl bg-sky-500/10 px-4 py-3 text-sm text-sky-100 ring-1 ring-sky-500/25">Mentor fikri: {d.submitted.feedback}</p>}
                <details><summary className="cursor-pointer text-sm text-brand-300">Hisobot matnini ko'rish</summary><pre className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-ink-950 p-4 font-sans text-sm text-slate-200 ring-1 ring-white/10">{d.submitted.explanation}</pre></details>
              </Card>
            )}
            {d.submitted?.status !== 'APPROVED' && <ReportEditor form={d.form} passScore={d.passScore} onResult={onResult} onSent={st.reload} />}
          </>
        )
      }
    </Loadable>
  );
}

function ReportEditor({ form, passScore, onResult, onSent }: { form: ReportForm; passScore: number; onResult: (r: CheckResult) => void; onSent: () => void }) {
  const [f, setF] = useState(EMPTY);
  const [res, setRes] = useState<ReportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const up = (p: Partial<typeof EMPTY>) => setF((x) => ({ ...x, ...p }));
  const ready = f.file >= 0 && f.verdict >= 0 && f.evidence.length > 0 && f.measures.length > 0 && f.observations.trim().length >= 40 && f.message.trim().length >= 3 && f.conclusion.trim().length >= 30 && f.recommendations.trim().length >= 20;
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<ReportResult>('/stego-lab/report', { method: 'POST', body: f });
      setRes(r);
      if (r.passed) onResult({ ...r, correct: true });
      onSent();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-white"><ClipboardCheck className="size-4 text-amber-300" /> Ekspertiza hisoboti</h2>
        <p className="mt-1 text-sm text-slate-400">O'tish bali {passScore}/100. Hisobot mentorga ham yuboriladi; tasdiqlanmaguncha uni yangilash mumkin.</p>
      </div>
      <Group title={"1. Tahlil qilingan fayl"}><Options name="rep-file" options={form.files} value={f.file < 0 ? [] : [f.file]} onChange={(v) => up({ file: v[0] })} /></Group>
      <Prose label="2. Kuzatuvlar" min={40} max={2000} value={f.observations} onChange={(v) => up({ observations: v })} placeholder="Nima ko'rindi? Metadata qiymatlari, LSB tekisligi, qolgan fayllardagi holat…" />
      <Group title={"3. Topilgan dalillar (faqat xulosani qo'llaydiganlari)"}><Options multi name="rep-ev" options={form.evidence} value={f.evidence} onChange={(v) => up({ evidence: v })} /></Group>
      <Prose label="4. Ajratilgan xabar" min={3} max={400} value={f.message} onChange={(v) => up({ message: v })} placeholder="Ajratgich ko'rsatgan matnni kiriting" />
      <div className="space-y-3">
        <Group title={"5. Tahlil xulosasi"}><Options name="rep-verdict" options={form.verdicts} value={f.verdict < 0 ? [] : [f.verdict]} onChange={(v) => up({ verdict: v[0] })} /></Group>
        <Prose label="Xulosa asosi" min={30} max={1500} value={f.conclusion} onChange={(v) => up({ conclusion: v })} placeholder="Xulosangizni qaysi dalillar qo'llaydi? Ishonch darajasi qanday?" />
      </div>
      <div className="space-y-3">
        <Group title={"6. Tavsiya etilgan himoya choralari"}><Options multi name="rep-ms" options={form.measures} value={f.measures} onChange={(v) => up({ measures: v })} /></Group>
        <Prose label="Tavsiyalar izohi" min={20} max={1500} value={f.recommendations} onChange={(v) => up({ recommendations: v })} placeholder="Choralar qanday joriy qilinadi va nimani to'xtatadi?" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={send} loading={busy} disabled={!ready}><Send className="size-4" /> Hisobotni yuborish</Button>
        <Button variant="ghost" onClick={() => { setF(EMPTY); setRes(null); setErr(null); }}><RotateCcw className="size-3.5" /> Tozalash</Button>
      </div>
      {err && <p role="alert" className="text-sm text-rose-300">{err}</p>}
      {res && (
        <div aria-live="polite" className={cn('rounded-xl p-4 ring-1', res.passed ? 'bg-mint-500/10 ring-mint-500/30' : 'bg-amber-500/10 ring-amber-500/30')}>
          <p className="font-bold text-white">{res.total}/100 — {res.message}</p>
          <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">{res.rubric.map((r) => <div key={r.label} className="flex justify-between gap-3"><dt className="text-slate-300">{r.label}</dt><dd className="font-mono text-white">{r.score}/{r.max}</dd></div>)}</dl>
        </div>
      )}
    </Card>
  );
}

export default function StegoChallenge() {
  const { slug = '' } = useParams();
  return <View key={slug} slug={slug} />;
}

function View({ slug }: { slug: string }) {
  const { me, refresh } = useAuth();
  const { toast } = useToast();
  const st = useApi<ExerciseResponse>(`/stego-lab/exercises/${slug}`);
  const ch = useApi<{ hints: HintItem[] }>(st.data ? `/challenges/${st.data.challengeId}` : null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [awarded, setAwarded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isStudent = me?.user.role === 'STUDENT';

  const submitFlag = async () => {
    if (!st.data || !result?.flag) return;
    setBusy(true);
    try {
      const r = await api<{ alreadySolved?: boolean; xpAwarded: number }>(`/challenges/${st.data.challengeId}/submit`, { method: 'POST', body: { flag: result.flag } });
      setAwarded(r.alreadySolved ? 'Allaqachon yechilgan — XP qayta berilmaydi' : `+${r.xpAwarded} XP qo'shildi`);
      toast(r.alreadySolved ? 'Allaqachon yechilgan' : `Flag qabul qilindi: +${r.xpAwarded} XP`);
      await refresh();
      st.reload();
      ch.reload();
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Loadable state={st}>
      {(d) => {
        const e = d.exercise;
        const explanation = result?.explanation ?? d.review?.explanation;
        const remediation = result?.remediation ?? d.review?.remediation;
        return (
          <div className="space-y-5">
            <nav aria-label="Yo'l" className="flex flex-wrap items-center gap-3 text-sm">
              <Link to="/stego-lab" className="inline-flex items-center gap-1 text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> Steganography Lab</Link>
              <span className="text-slate-600">/</span>
              <Link to={`/stego-lab/modules/${d.module.key}`} className="text-slate-400 hover:text-white">{d.module.title}</Link>
            </nav>
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
              <div className="min-w-0 space-y-4">
                <Card>
                  <div className="flex flex-wrap items-center gap-2"><DiffBadge d={e.difficulty} />{d.solved && <Badge tone="green"><CheckCircle2 className="size-3" /> Yechilgan</Badge>}{!isStudent && <Badge tone="amber">Namoyish rejimi</Badge>}</div>
                  <h1 className="mt-2 text-2xl font-extrabold text-white">{e.title}</h1>
                  <p className="mt-2 text-slate-300">{e.description}</p>
                  <p className="mt-3 flex gap-2 rounded-lg bg-brand-500/10 px-3 py-2 text-sm text-brand-100 ring-1 ring-brand-500/20"><Target className="mt-0.5 size-4 shrink-0" /> {e.objective}</p>
                  <p className="mt-2 flex gap-2 px-3 text-sm text-slate-400"><ClipboardCheck className="mt-0.5 size-4 shrink-0" /> {e.criteria}</p>
                </Card>

                {slug === FINAL_REPORT_SLUG ? <ReportBody onResult={setResult} /> : <ActivityBody slug={slug} solved={d.solved} onResult={setResult} />}

                {explanation && (
                  <Card className="ring-1 ring-mint-500/25">
                    <div aria-live="polite">
                      <h2 className="mb-2 flex items-center gap-2 font-semibold text-mint-400"><CheckCircle2 className="size-4" /> To'g'ri! Tushuntirish</h2>
                      <p className="text-sm text-slate-300">{explanation}</p>
                      <h3 className="mb-1 mt-4 flex items-center gap-2 text-sm font-semibold text-emerald-300"><Wrench className="size-4" /> Himoya uchun xulosa</h3>
                      <p className="text-sm text-slate-300">{remediation}</p>
                      {result?.flag && isStudent && !d.solved && (
                        <div className="mt-4 rounded-xl bg-ink-950 p-4 ring-1 ring-white/10">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Sizning shaxsiy flagingiz</p>
                          <code className="mt-1 block break-all font-mono text-sm text-mint-300">{result.flag}</code>
                          <Button className="mt-3" variant="success" onClick={submitFlag} loading={busy}><Send className="size-4" /> Flagni yuborish va XP olish</Button>
                        </div>
                      )}
                      {awarded && <p className="mt-3 text-sm font-semibold text-mint-400">{awarded}</p>}
                    </div>
                  </Card>
                )}
              </div>

              <div className="space-y-4">
                <Card className="space-y-3">
                  {(
                    [
                      ['XP mukofoti', <b key="x" className="text-brand-300">{d.xpReward} XP</b>],
                      ['Hozirgi potensial', <b key="p" className="text-white">{d.potentialXp} XP</b>],
                      [<span key="t" className="inline-flex items-center gap-1"><Clock className="size-3.5" /> Tavsiya etilgan vaqt</span>, `${e.timeLimitMin} daq`],
                      [<span key="h" className="inline-flex items-center gap-1"><Lightbulb className="size-3.5" /> Maslahatlar</span>, `${d.hintsUnlocked}/${d.hintsTotal}`],
                      [<span key="s" className="inline-flex items-center gap-1"><Flag className="size-3.5" /> Holat</span>, <Badge key="b" tone={d.solved ? 'green' : result?.flag ? 'amber' : 'slate'}>{d.solved ? 'Yechilgan' : result?.flag ? 'Flag yuborilmagan' : 'Jarayonda'}</Badge>],
                    ] as const
                  ).map(([k, v], i) => <div key={i} className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-400">{k}</span><span className="text-white">{v}</span></div>)}
                </Card>
                {isStudent && !d.solved && ch.data?.hints && (
                  <Card>
                    <h2 className="mb-3 flex items-center gap-2 font-semibold text-white"><Lightbulb className="size-4 text-amber-300" /> Maslahatlar</h2>
                    <DynamicHints targetType="CHALLENGE" targetId={d.challengeId} hints={ch.data.hints} onUnlocked={() => { ch.reload(); st.reload(); }} />
                  </Card>
                )}
              </div>
            </div>
          </div>
        );
      }}
    </Loadable>
  );
}
