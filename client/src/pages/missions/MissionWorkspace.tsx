import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Lightbulb, Lock, Target, Zap, ShieldCheck, Sparkles, ListChecks } from 'lucide-react';
import { useApi } from '../../lib/hooks';
import { api, errMsg } from '../../lib/api';
import { Badge, Button, Card, Spinner, cn } from '../../components/ui';
import { useToast } from '../../components/Toaster';
import { TaskCard, type SubmitResult } from './TaskViews';
import { CaseFile, MDIFF } from './MissionCenter';
import TerminalPanel from './TerminalPanel';

export default function MissionWorkspace() {
  const { id } = useParams();
  const { data, loading, error, reload, setData } = useApi<any>(`/missions/missions/${id}`, [id]);
  const [done, setDone] = useState<SubmitResult | null>(null);
  const [hintBusy, setHintBusy] = useState(false);
  const { toast } = useToast();

  if (loading && !data) return <Spinner />;
  if (!data)
    return (
      <Card className="mx-auto max-w-lg space-y-3 p-6 text-center">
        <Lock className="mx-auto size-8 text-slate-500" />
        <p className="text-white">{error}</p>
        <Link to="/missions" className="text-sm text-brand-300 hover:underline">Missiyalar markaziga qaytish</Link>
      </Card>
    );
  const { mission: m, campaign, caseFile, next, report, terminal } = data;
  const tasks = m.stages.flatMap((s: any) => s.tasks);
  const solved = tasks.filter((t: any) => t.solved).length;
  const completed = m.progress?.status === 'COMPLETED';

  const onResult = (r: SubmitResult) => {
    if (r.correct && !r.alreadySolved) toast(r.stageCompleted ? 'Bosqich yakunlandi!' : "To'g'ri javob", 'success');
    if (r.missionCompleted) setDone(r);
    if (r.correct || r.report) reload();
  };
  const unlockHint = async () => {
    setHintBusy(true);
    try {
      const r = await api<any>(`/missions/missions/${m.id}/hints/${m.hints.unlocked.length}/unlock`, { method: 'POST' });
      setData({ ...data, mission: { ...m, potentialXp: r.potentialXp, hints: { ...m.hints, unlocked: [...m.hints.unlocked, r.hint] } } });
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setHintBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Link to={`/missions/c/${campaign.slug}`} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white"><ArrowLeft className="size-4" /> {campaign.title}</Link>

      <Card className="relative overflow-hidden p-6">
        <div className="absolute -right-12 -top-12 size-48 rounded-full bg-brand-500/10 blur-3xl pointer-events-none" />
        <div className="relative space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="purple">{m.order}/{campaign.total}-missiya</Badge>
            <Badge tone={MDIFF[m.difficulty]?.tone}>{MDIFF[m.difficulty]?.label ?? m.difficulty}</Badge>
            <Badge tone="slate">{m.category}</Badge>
            <span className="inline-flex items-center gap-1 text-xs text-slate-400"><Clock className="size-3" /> ~{m.estimatedMin} daq</span>
            {completed && <Badge tone="green"><CheckCircle2 className="size-3" /> Yakunlangan · +{m.progress.xpAwarded} XP</Badge>}
          </div>
          <h1 className="text-2xl font-black text-white">{m.title}</h1>
          <p className="text-sm italic text-slate-300">{m.story}</p>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card className="space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-semibold text-white"><Target className="size-4 text-brand-300" /> Brifing</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">{m.briefing}</p>
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500"><ListChecks className="size-3.5" /> Maqsadlar</p>
              <ul className="list-inside list-disc space-y-0.5 text-sm text-slate-300">{m.objectives.map((o: string) => <li key={o}>{o}</li>)}</ul>
            </div>
          </Card>

          {terminal && <TerminalPanel missionId={m.id} info={terminal} onChange={reload} />}

          <div className="flex items-center gap-2">
            {m.stages.map((s: any, i: number) => (
              <div key={s.key} className="flex flex-1 items-center gap-2">
                <div className={cn('flex flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-xs', s.completed ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' : s.unlocked ? 'border-brand-400/40 bg-brand-500/10 text-white' : 'border-white/10 text-slate-500')}>
                  {s.completed ? <CheckCircle2 className="size-4" /> : s.unlocked ? <span className="grid size-4 place-items-center rounded-full bg-brand-500 text-[10px] font-bold">{i + 1}</span> : <Lock className="size-4" />}
                  <span className="truncate font-medium">{s.title}</span>
                </div>
              </div>
            ))}
          </div>

          {m.stages.map((s: any, i: number) => (
            <section key={s.key} className={cn('space-y-3', !s.unlocked && 'opacity-50')}>
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">{i + 1}-bosqich · {s.title}</h3>
                <p className="mt-1 text-sm text-slate-400">{s.intro}</p>
              </div>
              {s.unlocked ? (
                s.tasks.map((t: any) => <TaskCard key={t.key} task={t} missionId={m.id} onResult={onResult} report={t.type === 'report' ? report : undefined} />)
              ) : (
                <Card className="flex items-center gap-2 p-4 text-sm text-slate-500"><Lock className="size-4" /> Avvalgi bosqichni yakunlang.</Card>
              )}
            </section>
          ))}

          {completed && !done && (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-emerald-500/30 p-4">
              <p className="text-sm text-emerald-200">Missiya yakunlangan. Topilmalar tergov dosyesiga qo'shildi.</p>
              {next ? <Link to={`/missions/m/${next.id}`}><Button size="sm">Keyingi missiya <ArrowRight className="size-4" /></Button></Link> : <Link to={`/missions/c/${campaign.slug}`}><Button size="sm">Kampaniya natijasi</Button></Link>}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Jarayon</p>
              <span className="text-xs text-slate-400">{solved}/{tasks.length} vazifa</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-all" style={{ width: `${tasks.length ? (solved / tasks.length) * 100 : 0}%` }} /></div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-400">{completed ? 'Olingan XP' : 'Mumkin bo\'lgan XP'}</span>
              <span className="inline-flex items-center gap-1 font-bold text-amber-300"><Zap className="size-4" /> {completed ? m.progress.xpAwarded : m.potentialXp}/{m.xpReward}</span>
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-white"><Lightbulb className="size-4 text-amber-300" /> Maslahatlar</p>
              <span className="text-xs text-slate-400">{m.hints.unlocked.length}/{m.hints.total}</span>
            </div>
            <p className="text-xs text-slate-500">Har bir maslahat mukofotdan {m.hintPenaltyPct}% kamaytiradi (jami ko'pi bilan 50%).</p>
            {m.hints.unlocked.map((h: string, i: number) => (
              <motion.p key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-sm text-amber-100">
                <b className="text-amber-300">{i + 1}.</b> {h}
              </motion.p>
            ))}
            {m.hints.unlocked.length < m.hints.total && !completed && (
              <Button size="sm" variant="secondary" loading={hintBusy} onClick={unlockHint} className="w-full">
                {m.hints.unlocked.length + 1}-maslahatni ochish (−{m.hintPenaltyPct}%)
              </Button>
            )}
          </Card>

          <CaseFile items={caseFile} title="Oldingi topilmalar" />
        </div>
      </div>

      <AnimatePresence>
        {done && (
          <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div initial={{ scale: 0.9, y: 10 }} animate={{ scale: 1, y: 0 }} className="w-full max-w-lg">
              <Card className="space-y-4 p-6 text-center ring-1 ring-emerald-500/30">
                <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-300">{done.campaignCompleted ? <ShieldCheck className="size-9" /> : <Sparkles className="size-9" />}</div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-emerald-300">{done.campaignCompleted ? 'Kampaniya yakunlandi' : 'Missiya yakunlandi'}</p>
                  <h2 className="mt-1 text-xl font-black text-white">{m.title}</h2>
                  <p className="mt-2 text-2xl font-black text-amber-300">+{done.xpAwarded} XP</p>
                  {done.campaignCompleted && <p className="mt-2 text-sm text-slate-300">SecureTech hodisasi yopildi. «Cyber Shield tergovchisi» nishoni yutuqlaringizga qo'shildi.</p>}
                </div>
                {!!done.discoveries?.length && (
                  <div className="space-y-1.5 text-left">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Yangi topilmalar</p>
                    {done.discoveries.map((d) => (
                      <div key={d.key} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5"><p className="text-sm font-medium text-white">{d.title}</p><p className="text-xs text-slate-400">{d.detail}</p></div>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="secondary" onClick={() => setDone(null)}>Yopish</Button>
                  {done.next ? (
                    <Link to={`/missions/m/${done.next.id}`} onClick={() => setDone(null)}><Button>Keyingi missiya <ArrowRight className="size-4" /></Button></Link>
                  ) : (
                    <Link to={`/missions/c/${campaign.slug}`}><Button>Kampaniya natijasi</Button></Link>
                  )}
                </div>
              </Card>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
